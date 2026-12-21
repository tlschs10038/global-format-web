#!/usr/bin/env node
'use strict';

/**
 * Unit + live-parity test runner for the browser-local engine (assets/js/tools.js).
 *
 * 1. Replays every recorded live MCP tools/call response (tests/fixtures/live-cases.json)
 *    and requires byte-for-byte deep equality on parsed JSON, including isError messages.
 * 2. Runs additional hand-written assertions on tables and invariants.
 *
 * Usage: node tests/run-tests.js
 */

const path = require('path');
const fs = require('fs');

const engine = require(path.join(__dirname, '..', 'assets', 'js', 'tools.js'));
const fixtures = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'fixtures', 'live-cases.json'), 'utf8')
);

function sortDeep(value) {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value && typeof value === 'object') {
    const out = {};
    Object.keys(value)
      .sort()
      .forEach((k) => {
        out[k] = sortDeep(value[k]);
      });
    return out;
  }
  return value;
}

function stable(value) {
  return JSON.stringify(sortDeep(value));
}

let passed = 0;
const failures = [];
const perTool = {};

for (const tc of fixtures) {
  const stat = (perTool[tc.name] = perTool[tc.name] || { total: 0, pass: 0, fail: 0 });
  stat.total += 1;

  let res;
  try {
    res = engine.execute(tc.name, tc.arguments);
  } catch (err) {
    res = { ok: false, error: 'THREW: ' + err.message };
  }

  const actual = res.ok
    ? { kind: 'ok', value: res.result }
    : { kind: 'error', value: res.error };
  const expected = { kind: tc.kind, value: tc.expected };

  if (stable(actual) === stable(expected)) {
    passed += 1;
    stat.pass += 1;
  } else {
    stat.fail += 1;
    failures.push({
      name: tc.name,
      arguments: tc.arguments,
      expected,
      actual
    });
  }
}

// --- Structural invariants -------------------------------------------------
const assertions = [];
function check(label, cond, detail) {
  assertions.push({ label, ok: !!cond, detail: detail || '' });
}

check('IBAN table has 40 countries', Object.keys(engine.IBAN_LENGTHS).length === 40);
check('Phone table has 29 calling codes', Object.keys(engine.PHONE_CODES).length === 29);
check('Postal table has 26 countries', Object.keys(engine.POSTAL_PATTERNS).length === 26);
check('Postal alpha-3 map has 26 entries', Object.keys(engine.POSTAL_ALPHA3).length === 26);
check('Country facts table has 37 entries', engine.COUNTRY_FACTS.length === 37);
check('Tool list matches 7 MCP tools', engine.TOOL_NAMES.length === 7);

// Each country in the postal table has an alpha-3 mapping.
for (const cc of Object.keys(engine.POSTAL_PATTERNS)) {
  const has = Object.values(engine.POSTAL_ALPHA3).includes(cc);
  check('postal alpha-3 mapping for ' + cc, has);
}
// Every postal pattern compiles.
for (const [cc, pat] of Object.entries(engine.POSTAL_PATTERNS)) {
  if (pat === null) continue;
  let ok = true;
  try {
    new RegExp(pat);
  } catch (e) {
    ok = false;
  }
  check('postal pattern compiles for ' + cc, ok, String(pat));
}
// Known-good smoke checks that do not depend on fixtures alone.
check(
  'IBAN DE89 valid',
  engine.execute('iban_format_validate', { iban: 'DE89 3704 0044 0532 0130 00' }).result
    .valid_format === true
);
check(
  'email name@example.com valid',
  engine.execute('email_format_validate', { email: 'name@example.com' }).result.valid_format ===
    true
);
check(
  'business days +5 from 2026-12-21 = 2026-12-28',
  engine.execute('business_days', { start_date: '2026-12-21', add_days: 5 }).result.result_date ===
    '2026-12-28'
);

// v0.1.7 parity invariants (also covered by the live fixtures above).
const bdRes = engine.execute('business_days', { start_date: '2026-12-21', end_date: '2026-12-31' }).result;
check('v0.1.7 business_days inclusive + counting', bdRes.inclusive === true && bdRes.counting === 'both_endpoints_included' && bdRes.business_days_inclusive === 9);
check(
  'v0.1.7 country_facts UK maps to GB',
  engine.execute('country_facts', { country_code: 'UK' }).result.country_code === 'GB'
);
check(
  'v0.1.7 postal UK maps to GB',
  engine.execute('postal_format_validate', { country_code: 'UK', postal_code: 'SW1A 1AA' }).result.country_code === 'GB'
);
check(
  'v0.1.7 iban UK keeps UK with hint',
  engine.execute('iban_format_validate', { iban: 'UK89370400440532013000' }).result.hint === 'Use ISO alpha-2 GB instead of UK.'
);
check(
  'v0.1.7 phone national number hint',
  /E\.164 needs \+ and country code/.test(engine.execute('phone_format_validate', { phone: '010-0000-0000' }).result.hint || '')
);
check(
  'v0.1.7 email display-name hint',
  engine.execute('email_format_validate', { email: 'Name <a@example.com>' }).result.hint === 'Extract the bare address before validating.'
);
check(
  'v0.1.7 short disclaimer',
  engine.VALIDATION_DISCLAIMER.length <= 160 && engine.VALIDATION_DISCLAIMER.indexOf('Format/checksum only') === 0
);
check(
  'v0.1.7 business_days non-padded date normalized',
  engine.execute('business_days', { start_date: '2026-1-5', end_date: '2026-1-10' }).result.start_date === '2026-01-05'
);

let assertionFail = 0;
for (const a of assertions) {
  if (!a.ok) {
    assertionFail += 1;
    console.log('ASSERTION FAILED:', a.label, a.detail);
  }
}

console.log('Live MCP parity fixtures');
for (const name of Object.keys(perTool).sort()) {
  const s = perTool[name];
  console.log(`  ${name.padEnd(30)} ${s.pass}/${s.total}${s.fail ? '  FAIL ' + s.fail : ''}`);
}
console.log(`  ${'TOTAL'.padEnd(30)} ${passed}/${fixtures.length}`);
console.log(`Structural assertions: ${assertions.length - assertionFail}/${assertions.length}`);

if (failures.length) {
  console.log('\nFirst 12 mismatches:');
  for (const f of failures.slice(0, 12)) {
    console.log('\n-', f.name, JSON.stringify(f.arguments));
    console.log('  expected:', stable(f.expected).slice(0, 600));
    console.log('  actual:  ', stable(f.actual).slice(0, 600));
  }
}

if (failures.length || assertionFail) {
  console.log(`\nFAILED — ${failures.length} fixture mismatch(es), ${assertionFail} assertion(s)`);
  process.exit(1);
}
console.log('\nPASS — all live-parity fixtures and structural assertions match.');
