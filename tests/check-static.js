#!/usr/bin/env node
'use strict';

/**
 * Static compliance checks for the site files (no network, no browser).
 * Usage: node tests/check-static.js
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));

const failures = [];
const passes = [];
function check(label, cond, detail) {
  if (cond) passes.push(label);
  else failures.push(label + (detail ? ' — ' + detail : ''));
}

const index = read('index.html');
const privacy = read('privacy.html');
const notFound = read('404.html');
const app = read('assets/js/app.js');
const tools = read('assets/js/tools.js');
const css = read('assets/css/style.css');

// 1. Legal / policy safety
check('no ads.txt file', !exists('ads.txt'));
const adPattern = /adsbygoogle|pagead2\.googlesyndication|googlesyndication\.com|google_ad_client|ca-pub-/i;
check('no AdSense/ad code in index.html', !adPattern.test(index));
check('no AdSense/ad code in privacy.html', !adPattern.test(privacy));
check('no AdSense/ad code in JS', !adPattern.test(app) && !adPattern.test(tools));
check('no localStorage/sessionStorage API use in app.js', !/localStorage|sessionStorage/.test(app));
check('no localStorage/sessionStorage API use in tools.js', !/localStorage|sessionStorage/.test(tools));
check('no document.cookie use in JS', !/document\.cookie/.test(app) && !/document\.cookie/.test(tools));
check('no analytics/tracking scripts', !/google-analytics|googletagmanager|gtag\(|plausible|umami|clarity\.ms|hotjar/i.test(index));
check('privacy page states no server storage', /localStorage/.test(privacy) && /never sent|never transmitted|never stored/i.test(privacy));

// 2. SEO / discovery meta
const required = [
  ['<title>', /<title>[^<]+<\/title>/],
  ['meta description', /<meta name="description" content="[^"]{80,175}">/],
  ['canonical', /<link rel="canonical" href="https:\/\/tlschs10038\.github\.io\/global-format-web\/">/],
  ['og:title', /<meta property="og:title" content="[^"]+">/],
  ['og:description', /<meta property="og:description" content="[^"]+">/],
  ['og:image', /<meta property="og:image" content="https:\/\/tlschs10038\.github\.io\/global-format-web\/assets\/img\/og-cover\.png">/],
  ['og:url', /<meta property="og:url" content="https:\/\/tlschs10038\.github\.io\/global-format-web\/">/],
  ['twitter:card', /<meta name="twitter:card" content="summary_large_image">/],
  ['twitter:title', /<meta name="twitter:title" content="[^"]+">/],
  ['twitter:image', /<meta name="twitter:image" content="[^"]+">/],
  ['favicon link', /<link rel="icon" href="favicon\.svg" type="image\/svg\+xml">/],
  ['viewport', /<meta name="viewport" content="width=device-width, initial-scale=1">/],
  ['lang=en', /<html lang="en">/]
];
for (const [label, re] of required) check('index meta: ' + label, re.test(index));

// 3. JSON-LD
const ldBlocks = [];
index.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (_, body) => {
  ldBlocks.push(body);
  return '';
});
check('two JSON-LD blocks', ldBlocks.length === 2, 'found ' + ldBlocks.length);
let ldTypes = [];
let faqCount = 0;
try {
  ldBlocks.forEach((b) => {
    const obj = JSON.parse(b);
    ldTypes.push(obj['@type']);
    if (obj['@type'] === 'FAQPage') faqCount = (obj.mainEntity || []).length;
  });
  check('JSON-LD parses as valid JSON', true);
} catch (e) {
  check('JSON-LD parses as valid JSON', false, e.message);
}
check('JSON-LD has WebApplication', ldTypes.includes('WebApplication'));
check('JSON-LD has FAQPage with 8 questions', ldTypes.includes('FAQPage') && faqCount === 8, String(faqCount));
const faqSummaries = (index.match(/<details>\s*<summary>[^<]+<\/summary>/g) || []).length;
check('visible FAQ has 8 items', faqSummaries === 8, String(faqSummaries));

// 4. Files exist
['favicon.svg', 'sitemap.xml', 'robots.txt', 'llms.txt', 'README.md', 'privacy.html', '404.html',
 'assets/css/style.css', 'assets/js/tools.js', 'assets/js/app.js', 'assets/img/og-cover.png',
 'assets/fonts/inter-var.woff2', 'assets/fonts/OFL.txt', 'tests/run-tests.js', 'tests/e2e.js'
].forEach((f) => check('file exists: ' + f, exists(f)));

// OG cover dimensions from PNG IHDR (big-endian)
const png = fs.readFileSync(path.join(ROOT, 'assets/img/og-cover.png'));
const w = png.readUInt32BE(16);
const h = png.readUInt32BE(20);
check('og-cover.png is 1200x630', w === 1200 && h === 630, w + 'x' + h);

// 5. Local asset references in HTML resolve
for (const [name, html] of [['index.html', index], ['privacy.html', privacy]]) {
  const refs = [];
  html.replace(/(?:href|src)="([^"#][^"]*)"/g, (_, u) => {
    if (!/^(https?:|mailto:|data:)/.test(u) && !u.startsWith('./#') && !u.startsWith('#')) refs.push(u);
    return '';
  });
  for (const ref of refs) {
    const clean = ref.split('#')[0].split('?')[0];
    if (!clean) continue;
    check(name + ' ref exists: ' + clean, exists(clean));
  }
}

// 6. No third-party resource loads in index.html (scripts/styles/iframes/images)
function externalResourceLoads(html) {
  const found = [];
  const tagRe = /<(script|link|img|iframe)\b[^>]*>/g;
  let m;
  while ((m = tagRe.exec(html))) {
    const tag = m[0];
    const isLink = m[1] === 'link';
    if (isLink && /rel="(canonical|alternate|author|license)"/.test(tag)) continue;
    const url = tag.match(/(?:src|href)="(https?:\/\/[^"]+)"/);
    if (url) found.push(url[1]);
  }
  return found;
}
const ext = externalResourceLoads(index);
check('no third-party script/style/img loads on index', ext.length === 0, ext.join(', '));
const appExt = externalResourceLoads(privacy);
check('no third-party script/style/img loads on privacy', appExt.length === 0, appExt.join(', '));

// 7. Accessibility structure
check('skip link to #main', /<a class="skip-link" href="#main">/.test(index));
check('main has id="main"', /<main id="main"/.test(index));
const labelCount = (index.match(/<label [^>]*for="/g) || []).length;
const inputIds = [];
index.replace(/<input\b[^>]*>/g, (tag) => {
  const idm = tag.match(/\bid="([^"]+)"/);
  if (idm && /type="(?:text|tel|email|date|number|search)"/.test(tag)) inputIds.push(idm[1]);
  return '';
});
const labelled = inputIds.filter((id) => new RegExp('<label[^>]+for="' + id + '"').test(index));
check('every text/date/number/search input has a label', labelled.length === inputIds.length, labelled.length + '/' + inputIds.length);
check('buttons have accessible names', !/<button[^>]*>\s*<svg[^>]*>(?![\s\S]*?<span)/.test(index));
check('selector helper present (labels check)', labelCount >= 7, String(labelCount));

// 8. MCP documentation present
check('MCP endpoint documented', index.includes('https://global-format-tools.tlschs10038.workers.dev/mcp'));
check('Claude Code config section', /claude mcp add --transport http global-format-tools/.test(index));
check('Cursor config section', /"mcpServers"/.test(index) && /cfg-cursor/.test(index));
check('VS Code config section', /"servers"/.test(index) && /\.vscode\/mcp\.json/.test(index));
check('all 7 MCP tool names listed', ['iban_format_validate', 'phone_format_validate', 'postal_format_validate', 'email_format_validate', 'identifier_checksum_validate', 'country_facts', 'business_days'].every((n) => index.includes(n)));

// 9. sitemap / robots / llms
const sitemap = read('sitemap.xml');
check('sitemap lists home', sitemap.includes('https://tlschs10038.github.io/global-format-web/'));
check('sitemap lists privacy', sitemap.includes('https://tlschs10038.github.io/global-format-web/privacy.html'));
check('sitemap is well-formed at a glance', /^<\?xml/.test(sitemap) && sitemap.trim().endsWith('</urlset>'));
const robots = read('robots.txt');
check('robots points to sitemap', robots.includes('Sitemap: https://tlschs10038.github.io/global-format-web/sitemap.xml'));
const llms = read('llms.txt');
check('llms.txt mentions all tools', ['iban_format_validate', 'phone_format_validate', 'postal_format_validate', 'email_format_validate', 'identifier_checksum_validate', 'country_facts', 'business_days'].every((n) => llms.includes(n)));

// 10. tools.js has no fetch/XMLHttpRequest (100% local)
check('tools.js makes no network calls', !/fetch\(|XMLHttpRequest|navigator\.sendBeacon/.test(tools));
check('app.js makes no network calls', !/fetch\(|XMLHttpRequest|navigator\.sendBeacon/.test(app));

console.log(`Static checks: ${passes.length} passed, ${failures.length} failed`);
if (failures.length) {
  failures.forEach((f) => console.log('  FAIL', f));
  process.exit(1);
}
console.log('PASS — static compliance checks');
