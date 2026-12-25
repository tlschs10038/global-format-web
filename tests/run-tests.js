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
  engine.execute('iban_format_validate', { iban: 'UK89370400440532013000' }).result.hint.indexOf('Use ISO alpha-2 GB instead of UK.') === 0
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

// v0.1.12 parity invariants (also covered by the live fixtures above).
check(
  'v0.1.12 country_facts accepts country name',
  engine.execute('country_facts', { country_code: 'South Korea' }).result.country_code === 'KR'
);
check(
  'v0.1.12 postal accepts country name',
  engine.execute('postal_format_validate', { country_code: 'Germany', postal_code: '10115' }).result.country_code === 'DE'
);
check(
  'v0.1.12 postal Korea ambiguity hint',
  (engine.execute('postal_format_validate', { country_code: 'Korea', postal_code: '12345' }).result.hint || '').indexOf('Korea is ambiguous') === 0
);
check(
  'v0.1.12 postal digit-only invalid hint',
  engine.execute('postal_format_validate', { country_code: 'US', postal_code: '9410' }).result.hint ===
    'Send postal_code as a string to preserve leading zeros (a JSON number drops them).'
);
check(
  'v0.1.12 phone trunk leading 0 rejected',
  engine.execute('phone_format_validate', { phone: '+490301234567' }).result.reason ===
    'National trunk leading 0 must be dropped in E.164.'
);
check(
  'v0.1.12 phone Italy leading 0 allowed',
  engine.execute('phone_format_validate', { phone: '+390612345678' }).result.valid_format === true
);
check(
  'v0.1.12 phone +1 area code 1 rejected',
  engine.execute('phone_format_validate', { phone: '+11234567' }).result.reason ===
    'North American area code cannot start with 0 or 1.'
);
check(
  'v0.1.12 business_days add 0 on weekend warns',
  Array.isArray(engine.execute('business_days', { start_date: '2026-12-19', add_days: 0 }).result.warnings) &&
    engine.execute('business_days', { start_date: '2026-12-19', add_days: 0 }).result.warnings.length === 1
);
check(
  'v0.1.12 country name input capped at 40 characters',
  /max 40 characters/.test(engine.execute('country_facts', { country_code: 'A'.repeat(41) }).error || '')
);

// v0.1.16 parity invariants (also covered by the live fixtures above).
const NULL_HINT = 'valid_format is null (not false): the format was not judged, so do not report this input as invalid.';
const v16 = {
  iban: engine.execute('iban_format_validate', { iban: 'AD89370400440532013000' }).result,
  phone: engine.execute('phone_format_validate', { phone: '+2121234567' }).result,
  postalUnsupported: engine.execute('postal_format_validate', { country_code: 'AD', postal_code: '12345' }).result,
  postalNA: engine.execute('postal_format_validate', { country_code: 'AE', postal_code: '12345' }).result,
  country: engine.execute('country_facts', { country_code: '0' }).result
};
check('v0.1.16 iban unsupported valid_format null + hint', v16.iban.status === 'unsupported_country' && v16.iban.valid_format === null && v16.iban.hint.endsWith(NULL_HINT));
check('v0.1.16 iban supported_country_codes 40', Array.isArray(v16.iban.supported_country_codes) && v16.iban.supported_country_codes.length === 40);
check('v0.1.16 phone unsupported valid_format null + hint', v16.phone.status === 'unsupported_country' && v16.phone.valid_format === null && v16.phone.hint === NULL_HINT);
check('v0.1.16 phone supported_calling_codes 29', Array.isArray(v16.phone.supported_calling_codes) && v16.phone.supported_calling_codes.length === 29);
check('v0.1.16 postal unsupported valid_format null + hint', v16.postalUnsupported.status === 'unsupported_country' && v16.postalUnsupported.valid_format === null && v16.postalUnsupported.hint.endsWith(NULL_HINT));
check('v0.1.16 postal supported_country_codes 24', Array.isArray(v16.postalUnsupported.supported_country_codes) && v16.postalUnsupported.supported_country_codes.length === 24);
check('v0.1.16 postal not_applicable valid_format null + hint', v16.postalNA.status === 'not_applicable' && v16.postalNA.valid_format === null && v16.postalNA.hint === NULL_HINT);
check('v0.1.16 country_facts unsupported valid_format null + hint', v16.country.status === 'unsupported_country' && v16.country.valid_format === null && v16.country.hint.endsWith(NULL_HINT));
check('v0.1.16 country_facts supported_country_codes 37', Array.isArray(v16.country.supported_country_codes) && v16.country.supported_country_codes.length === 37);

// v0.1.17 / v0.1.18 parity invariants (also covered by the live fixtures above).
const HP = 'https://tlschs10038.github.io/global-format-web/?utm_source=mcp&utm_medium=ai_agent&utm_campaign=';
const hpCalls = {
  iban_format_validate: { iban: 'DE89370400440532013000' },
  phone_format_validate: { phone: '+821012345678' },
  postal_format_validate: { country_code: 'US', postal_code: '94105' },
  email_format_validate: { email: 'name@example.com' },
  identifier_checksum_validate: { kind: 'isin', value: 'US0378331005' },
  country_facts: { country_code: 'KR' },
  business_days: { start_date: '2026-12-21', add_days: 3 }
};
for (const [name, args] of Object.entries(hpCalls)) {
  const out = engine.execute(name, args).result;
  check('v0.1.17 human_page on ' + name, out && out.human_page === HP + name);
}
check('v0.1.17 no human_page on error', engine.execute('country_facts', {}).ok === false);
const v18emailName = engine.execute('email_format_validate', { email: 'Park <a@b.com>' }).result;
check('v0.1.18 email display-name domain cleaned', v18emailName.valid_format === false && v18emailName.domain === 'b.com');
check('v0.1.18 email angle brackets dropped (<a@example.com>)', engine.execute('email_format_validate', { email: '<a@example.com>' }).result.domain === 'example.com');
check('v0.1.18 email trailing > valid (a@example.com>)', engine.execute('email_format_validate', { email: 'a@example.com>' }).result.valid_format === true && engine.execute('email_format_validate', { email: 'a@example.com>' }).result.domain === 'example.com');
check('v0.1.18 email no domain -> null', engine.execute('email_format_validate', { email: 'plainaddress' }).result.domain === null);
check('v0.1.18 country_facts numeric 410 -> KR', engine.execute('country_facts', { country_code: '410' }).result.country_code === 'KR');
check('v0.1.18 country_facts numeric 840 -> US', engine.execute('country_facts', { country_code: '840' }).result.country_code === 'US');
check('v0.1.18 country_facts numeric 36 -> AU', engine.execute('country_facts', { country_code: '36' }).result.country_code === 'AU');
check('v0.1.18 postal numeric 840 -> US', engine.execute('postal_format_validate', { country_code: '840', postal_code: '94105' }).result.country_code === 'US');
// v0.1.19 / v0.1.20 parity invariants (also covered by the live fixtures above).
const v120 = {
  numeric999: engine.execute('postal_format_validate', { country_code: '999', postal_code: '12345' }).result,
  numeric1: engine.execute('postal_format_validate', { country_code: '1', postal_code: '12345' }).result,
  numeric0: engine.execute('postal_format_validate', { country_code: '0', postal_code: '12345' }).result,
  alpha3: engine.execute('postal_format_validate', { country_code: 'ARG', postal_code: '12345' }).result,
  alpha4: engine.execute('postal_format_validate', { country_code: 'ABCD', postal_code: '12345' }).result,
  longAlpha: engine.execute('postal_format_validate', { country_code: 'A'.repeat(40), postal_code: '12345' }).result,
  korea: engine.execute('postal_format_validate', { country_code: 'Korea', postal_code: '12345' }).result,
  malformed: engine.execute('postal_format_validate', { country_code: '12345', postal_code: '12345' }).result,
  oneLetter: engine.execute('postal_format_validate', { country_code: 'Q', postal_code: '94105' }).result,
  idn: engine.execute('postal_format_validate', { country_code: 'IDN', postal_code: '12345' }).result,
  numeric410: engine.execute('postal_format_validate', { country_code: '410', postal_code: '04524' }).result
};
check('v0.1.19 postal unknown numeric 999 unsupported_country valid_format null', v120.numeric999.status === 'unsupported_country' && v120.numeric999.valid_format === null && v120.numeric999.country_code === '999' && v120.numeric999.reason.indexOf('Numeric country_code') === 0 && v120.numeric999.hint.endsWith(NULL_HINT));
check('v0.1.19 postal unknown numeric 1 / 0 unsupported_country', v120.numeric1.status === 'unsupported_country' && v120.numeric0.status === 'unsupported_country' && v120.numeric1.valid_format === null);
check('v0.1.20 postal unknown alpha-3/alpha codes unsupported_country valid_format null', v120.alpha3.status === 'unsupported_country' && v120.alpha3.valid_format === null && v120.alpha3.country_code === 'ARG' && v120.alpha4.status === 'unsupported_country' && v120.longAlpha.status === 'unsupported_country');
check('v0.1.20 postal Korea ambiguity unsupported_country with null hint', v120.korea.status === 'unsupported_country' && v120.korea.valid_format === null && v120.korea.country_code === 'KOREA' && v120.korea.hint.indexOf('Korea is ambiguous') === 0 && v120.korea.hint.endsWith(NULL_HINT));
check('v0.1.20 postal malformed country_code invalid_format with new reason', v120.malformed.status === 'invalid_format' && v120.malformed.valid_format === false && v120.malformed.reason === 'country_code must be ISO alpha-2 (supported alpha-3 or exact country name also accepted).' && v120.malformed.country_code === undefined);
check('v0.1.20 postal one-letter code invalid_format new reason', v120.oneLetter.status === 'invalid_format' && v120.oneLetter.reason === 'country_code must be ISO alpha-2 (supported alpha-3 or exact country name also accepted).');
check('v0.1.20 postal alpha-3 of non-postal country resolves then unsupported pattern', v120.idn.status === 'unsupported_country' && v120.idn.country_code === 'ID' && v120.idn.reason === 'Postal pattern is not in the supported table.');
check('v0.1.20 postal numeric 410 still resolves to KR', v120.numeric410.country_code === 'KR' && v120.numeric410.valid_format === true);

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
