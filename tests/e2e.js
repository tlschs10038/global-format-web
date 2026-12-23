#!/usr/bin/env node
'use strict';

/**
 * End-to-end browser verification for Global Format Tools.
 *
 * Default: serves the repository on 127.0.0.1 and tests it.
 * Live:    BASE_URL=https://tlschs10038.github.io/global-format-web/ node tests/e2e.js
 *
 * Run with the bundled Chrome headless shell:
 *   LD_LIBRARY_PATH=/workspace/.tools/sysroot/usr/lib/x86_64-linux-gnu:/workspace/.tools/sysroot/lib/x86_64-linux-gnu \
 *   NODE_PATH=/workspace/.tools/node_modules \
 *   /workspace/.tools/node-v26.15.0-linux-x64/bin/node tests/e2e.js
 *
 * Env:
 *   BASE_URL   optional live base URL (must end with /)
 *   SHOTS      optional directory for screenshots
 */

const fs = require('fs');
const http = require('http');
const path = require('path');
const puppeteer = require('puppeteer');

const ROOT = path.resolve(__dirname, '..');
const EXE =
  process.env.CHROME_BIN ||
  '/workspace/.tools/browsers/chrome-headless-shell/linux-131.0.6778.204/chrome-headless-shell-linux64/chrome-headless-shell';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(ROOT, p);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('not found');
        return;
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(fs.readFileSync(file));
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, base: `http://127.0.0.1:${port}/` });
    });
  });
}

const problems = [];
const consoleErrors = [];
const failedRequests = [];

function note(msg) {
  problems.push(msg);
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function measure(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const sel =
      'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="tab"], [tabindex]';
    const bad = [];
    for (const el of Array.from(document.querySelectorAll(sel))) {
      if (el.closest('[hidden]')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // Skip elements wholly off-screen (e.g. the skip link while docked off-canvas).
      if (r.bottom < 0 || r.top > window.innerHeight + 20000) continue;
      if (r.width < 32 || r.height < 32) {
        bad.push({
          tag: el.tagName,
          type: el.type || '',
          id: el.id || '',
          cls: String(el.className || '').slice(0, 48),
          text: (el.getAttribute('aria-label') || el.textContent || el.placeholder || '').trim().slice(0, 36),
          w: Math.round(r.width),
          h: Math.round(r.height)
        });
      }
    }
    return {
      overflow: doc.scrollWidth > doc.clientWidth + 1 ? doc.scrollWidth - doc.clientWidth : 0,
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      badTargets: bad
    };
  });
}

async function waitBadge(page, panelSel, expected, timeout) {
  const start = Date.now();
  let last = '';
  while (Date.now() - start < (timeout || 4000)) {
    last = await page.$eval(panelSel + ' [data-badge-text]', (el) => el.textContent.trim());
    if (last === expected) return true;
    await sleep(80);
  }
  note(`badge ${panelSel} expected "${expected}" got "${last}"`);
  return false;
}

async function runViewport(browser, base, name, width, height) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });

  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const loc = (m.location && m.location().url) || '';
    consoleErrors.push(`[${name}] ${m.text()} (${loc})`);
  });
  page.on('pageerror', (e) => consoleErrors.push(`[${name}] pageerror ${e.message}`));
  page.on('requestfailed', (r) => {
    if (r.url().startsWith(base) || r.url().startsWith('http://127.0.0.1')) {
      failedRequests.push(`[${name}] ${r.url()} ${r.failure() ? r.failure().errorText : ''}`);
    }
  });

  const res = await page.goto(base, { waitUntil: 'load', timeout: 45000 });
  if (!res || res.status() !== 200) note(`[${name}] home HTTP ${res && res.status()}`);
  await page.waitForSelector('#panel-iban [data-badge-text]');
  await sleep(250);

  const home = await measure(page);
  if (home.overflow) note(`[${name}] home horizontal overflow ${home.scrollWidth} > ${home.clientWidth}`);
  for (const b of home.badTargets) note(`[${name}] home small target ${JSON.stringify(b)}`);

  // Initial state: IBAN sample is prefilled and valid.
  await waitBadge(page, '#panel-iban', 'Valid format');

  const expectations = [
    ['iban', 'Valid format'],
    ['phone', 'Valid format'],
    ['postal', 'Valid format'],
    ['email', 'Valid format'],
    ['identifier', 'Valid format'],
    ['country', 'Found'],
    ['business-days', 'Calculated']
  ];

  for (const [tool, expected] of expectations) {
    await page.click(`#tab-${tool}`);
    const panel = `#panel-${tool}`;
    const visible = await page.$eval(panel, (el) => !el.hidden);
    if (!visible) note(`[${name}] panel ${tool} not visible after tab click`);
    if (tool !== 'iban') {
      await page.click(`${panel} [data-action="sample"]`);
    }
    await waitBadge(page, panel, expected);

    // Every panel must stay within the viewport width.
    const m = await measure(page);
    if (m.overflow) note(`[${name}] ${tool} horizontal overflow ${m.scrollWidth} > ${m.clientWidth}`);
    for (const b of m.badTargets) note(`[${name}] ${tool} small target ${JSON.stringify(b)}`);
  }

  // Invalid path: email syntax error.
  await page.click('#tab-email');
  await page.click('#email-input', { clickCount: 3 });
  await page.type('#email-input', 'name@example');
  await waitBadge(page, '#panel-email', 'Invalid format');

  // Recover with sample.
  await page.click('#panel-email [data-action="sample"]');
  await waitBadge(page, '#panel-email', 'Valid format');

  // Identifier kind switch auto-loads that kind's sample.
  await page.click('#tab-identifier');
  await page.click('#panel-identifier input[name="id-kind"][value="lei"]');
  await waitBadge(page, '#panel-identifier', 'Valid format');
  const idValue = await page.$eval('#id-value', (el) => el.value);
  if (idValue !== 'HWUPKR0MPOU8FGXBT394') note(`[${name}] LEI sample not loaded: ${idValue}`);
  await page.type('#id-value', '5');
  await waitBadge(page, '#panel-identifier', 'Invalid format');

  // Business days: add mode sample and result.
  await page.click('#tab-business-days');
  await page.click('#panel-business-days input[name="bd-mode"][value="add"]');
  await page.click('#panel-business-days [data-action="sample"]');
  await waitBadge(page, '#panel-business-days', 'Calculated');
  const bdSummary = await page.$eval('#panel-business-days [data-summary]', (el) => el.textContent);
  if (!/2026-12-28/.test(bdSummary)) note(`[${name}] business add summary unexpected: ${bdSummary}`);

  // Business days: zero-day add on a weekend exposes the server warning in the hint line.
  const setBd = async (sel, value) => {
    await page.$eval(sel, (el, v) => {
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
  };
  await setBd('#bd-start', '2026-12-26');
  await setBd('#bd-add', '0');
  await waitBadge(page, '#panel-business-days', 'Calculated');
  const bdHint = await page.$eval('#panel-business-days [data-hint]', (el) => ({ hidden: el.hidden, text: el.textContent }));
  if (bdHint.hidden || !/weekend/i.test(bdHint.text)) note(`[${name}] business zero-day warning hint missing: ${JSON.stringify(bdHint)}`);

  // Phone: national format shows the server hint (how to convert to E.164).
  await page.click('#tab-phone');
  await page.click('#phone-input', { clickCount: 3 });
  await page.type('#phone-input', '010-1234-5678');
  await waitBadge(page, '#panel-phone', 'Invalid format');
  const phoneHint = await page.$eval('#panel-phone [data-hint]', (el) => ({ hidden: el.hidden, text: el.textContent }));
  if (phoneHint.hidden || !/E\.164 needs \+ and country code/.test(phoneHint.text)) note(`[${name}] phone national hint missing: ${JSON.stringify(phoneHint)}`);
  await page.click('#panel-phone [data-action="sample"]');
  await waitBadge(page, '#panel-phone', 'Valid format');
  const phoneHintAfter = await page.$eval('#panel-phone [data-hint]', (el) => el.hidden);
  if (!phoneHintAfter) note(`[${name}] phone hint should hide for a valid result`);

  // Phone: unsupported calling code is "not judged" — null valid_format in hint, neutral check icon.
  await page.click('#phone-input', { clickCount: 3 });
  await page.type('#phone-input', '+9991234567');
  await waitBadge(page, '#panel-phone', 'Unsupported calling code');
  const phoneUnsupported = await page.$eval('#panel-phone [data-hint]', (el) => ({ hidden: el.hidden, text: el.textContent }));
  if (phoneUnsupported.hidden || !/valid_format is null \(not false\)/.test(phoneUnsupported.text)) note(`[${name}] phone unsupported hint missing: ${JSON.stringify(phoneUnsupported)}`);
  const neutralIcons = await page.$$eval('#panel-phone [data-checks] .ic-skip', (els) => els.length);
  if (neutralIcons < 1) note(`[${name}] phone unsupported check should use the neutral icon`);
  await page.click('#panel-phone [data-action="sample"]');
  await waitBadge(page, '#panel-phone', 'Valid format');

  // Postal not_applicable and unsupported country paths.
  await page.click('#tab-postal');
  await page.click('#postal-cc', { clickCount: 3 });
  await page.type('#postal-cc', 'AE');
  await page.click('#postal-code', { clickCount: 3 });
  await page.type('#postal-code', '00000');
  await waitBadge(page, '#panel-postal', 'Not applicable');
  const postalHint = await page.$eval('#panel-postal [data-hint]', (el) => ({ hidden: el.hidden, text: el.textContent }));
  if (postalHint.hidden || !/valid_format is null \(not false\)/.test(postalHint.text)) note(`[${name}] postal not_applicable hint missing: ${JSON.stringify(postalHint)}`);

  // Country browse grid.
  await page.click('#tab-country');
  const countryBtn = await page.$('#country-grid .country-btn');
  if (!countryBtn) note(`[${name}] country grid empty`);
  else {
    await countryBtn.click();
    await waitBadge(page, '#panel-country', 'Found');
  }

  // Search filter.
  await page.click('#tool-search');
  await page.type('#tool-search', 'postal');
  await sleep(120);
  const visibleTabs = await page.$$eval('.tool-tab', (els) => els.filter((e) => !e.hidden).length);
  if (visibleTabs !== 1) note(`[${name}] search filter expected 1 tab, got ${visibleTabs}`);
  await page.focus('#tool-search');
  await page.keyboard.press('Escape');
  await sleep(120);
  const visibleTabs2 = await page.$$eval('.tool-tab', (els) => els.filter((e) => !e.hidden).length);
  if (visibleTabs2 !== 7) note(`[${name}] search clear expected 7 tabs, got ${visibleTabs2}`);

  // MCP config tabs.
  await page.click('#cfg-tab-cursor');
  const cursorVisible = await page.$eval('#cfg-cursor', (el) => !el.hidden);
  if (!cursorVisible) note(`[${name}] cursor config panel not shown`);
  await page.click('#cfg-tab-claude-code');

  // Privacy page.
  const pres = await page.goto(base + 'privacy.html', { waitUntil: 'load', timeout: 45000 });
  if (!pres || pres.status() !== 200) note(`[${name}] privacy HTTP ${pres && pres.status()}`);
  await sleep(150);
  const pm = await measure(page);
  if (pm.overflow) note(`[${name}] privacy horizontal overflow ${pm.scrollWidth} > ${pm.clientWidth}`);
  for (const b of pm.badTargets) note(`[${name}] privacy small target ${JSON.stringify(b)}`);

  // Privacy page copy checks.
  const privacyText = await page.$eval('main', (el) => el.textContent);
  if (!/localStorage/.test(privacyText) || !/never transmitted|never sent/i.test(privacyText)) {
    note(`[${name}] privacy page missing no-storage statement`);
  }

  await context.close();
}

(async () => {
  let server = null;
  let base = process.env.BASE_URL || '';
  if (!base) {
    const s = await startServer();
    server = s.server;
    base = s.base;
  }
  if (!base.endsWith('/')) base += '/';
  const shots = process.env.SHOTS || '';

  const browser = await puppeteer.launch({
    executablePath: EXE,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb']
  });

  try {
    await runViewport(browser, base, 'pc-1280', 1280, 900);
    await runViewport(browser, base, 'mobile-390', 390, 844);

    // 320px narrow sanity check: no overflow on home.
    const ctx = await browser.createBrowserContext();
    const p = await ctx.newPage();
    await p.setViewport({ width: 320, height: 720, deviceScaleFactor: 1 });
    await p.goto(base, { waitUntil: 'load' });
    await sleep(200);
    const m320 = await measure(p);
    if (m320.overflow) note(`[320px] horizontal overflow ${m320.scrollWidth} > ${m320.clientWidth}`);
    for (const b of m320.badTargets) note(`[320px] small target ${JSON.stringify(b)}`);
    await ctx.close();

    // Screenshots for visual review
    if (shots) {
      fs.mkdirSync(shots, { recursive: true });
      const pc = await browser.createBrowserContext();
      const pg = await pc.newPage();
      await pg.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
      await pg.goto(base, { waitUntil: 'load' });
      await sleep(300);
      await pg.screenshot({ path: path.join(shots, 'pc-home.png') });
      await pg.evaluate(() => document.getElementById('toolkit').scrollIntoView());
      await sleep(200);
      await pg.screenshot({ path: path.join(shots, 'pc-toolkit-iban.png') });
      await pg.click('#tab-identifier');
      await pg.click('#panel-identifier [data-action="sample"]');
      await sleep(250);
      await pg.evaluate(() => window.scrollTo(0, document.getElementById('toolkit').offsetTop - 70));
      await sleep(150);
      await pg.screenshot({ path: path.join(shots, 'pc-toolkit-identifier.png') });
      await pg.click('#tab-business-days');
      await pg.evaluate(() => window.scrollTo(0, document.getElementById('toolkit').offsetTop - 70));
      await sleep(150);
      await pg.screenshot({ path: path.join(shots, 'pc-toolkit-business.png') });
      await pg.evaluate(() => document.getElementById('mcp').scrollIntoView());
      await sleep(200);
      await pg.screenshot({ path: path.join(shots, 'pc-mcp.png') });
      await pg.evaluate(() => document.getElementById('faq').scrollIntoView());
      await sleep(200);
      await pg.screenshot({ path: path.join(shots, 'pc-faq.png') });
      await pc.close();

      const mc = await browser.createBrowserContext();
      const mp = await mc.newPage();
      await mp.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
      await mp.goto(base, { waitUntil: 'load' });
      await sleep(300);
      await mp.screenshot({ path: path.join(shots, 'mobile-home.png') });
      await mp.evaluate(() => document.getElementById('toolkit').scrollIntoView());
      await sleep(200);
      await mp.screenshot({ path: path.join(shots, 'mobile-toolkit-iban.png') });
      await mp.click('#tab-identifier');
      await mp.click('#panel-identifier [data-action="sample"]');
      await sleep(250);
      await mp.evaluate(() => window.scrollTo(0, document.getElementById('toolkit').offsetTop - 40));
      await sleep(150);
      await mp.screenshot({ path: path.join(shots, 'mobile-toolkit-identifier.png') });
      await mc.close();
    }
  } finally {
    await browser.close();
    if (server) server.close();
  }

  if (consoleErrors.length) {
    console.log(`Console/page errors: ${consoleErrors.length}`);
    consoleErrors.slice(0, 10).forEach((e) => console.log('  -', e));
    problems.push('console errors');
  } else {
    console.log('Console errors: 0');
  }
  if (failedRequests.length) {
    console.log(`Failed requests: ${failedRequests.length}`);
    failedRequests.slice(0, 10).forEach((e) => console.log('  -', e));
    problems.push('failed requests');
  } else {
    console.log('Failed requests: 0');
  }

  if (problems.length) {
    console.log(`\nFAILED (${problems.length}):`);
    Array.from(new Set(problems)).slice(0, 40).forEach((p) => console.log(' -', p));
    process.exit(1);
  }
  console.log('PASS — PC 1280 + mobile 390 (+320 sanity): 0 console errors, 0 overflow, 0 targets <32px, all tool flows OK');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
