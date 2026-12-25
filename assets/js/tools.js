/*!
 * Global Format Tools — browser-local engine
 * Mirrors the live "Global Format Tools" MCP server (v0.1.20, data_version 2026-12-20).
 * Everything here runs in the browser. No input is ever transmitted or stored.
 * UMD wrapper: window.GlobalFormatTools in browsers, module.exports in Node (tests).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GlobalFormatTools = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DATA_VERSION = '2026-12-20';

  var VALIDATION_DISCLAIMER =
    'Format/checksum only; does not verify existence, issuance, ownership or usability. Inputs are not stored; identifier responses are masked.';
  var VALIDATION_HINT_COUNTRY = 'Use ISO alpha-2 (UK → GB).';
  var VALIDATION_HINT_COUNTRY_ALPHA3 = 'Use ISO alpha-2 (e.g. US, KR), a supported alpha-3, or an exact supported country name.';
  var VALIDATION_HINT_NUMERIC = 'Use ISO alpha-2 (e.g. US, KR) or a supported ISO numeric country code.';
  var POSTAL_REASON_INVALID_CC = 'country_code must be ISO alpha-2 (supported alpha-3 or exact country name also accepted).';
  var POSTAL_REASON_COUNTRY = 'Country is not in the supported postal table; the postal format was not judged.';
  var POSTAL_REASON_NUMERIC = 'Numeric country_code is not in the supported table; the postal format was not judged.';
  var IBAN_HINT_COUNTRY = 'Use ISO alpha-2 country codes.';
  var IBAN_HINT_UK = 'Use ISO alpha-2 GB instead of UK.';
  var PHONE_HINT_E164 =
    'E.164 needs + and country code; convert national numbers first (e.g., KR 010-0000-0000 → +82100000000).';
  var PHONE_HINT_TRUNK_ZERO =
    'Drop the leading 0 after the country code (e.g. KR 010-0000-0000 -> +82100000000).';
  var POSTAL_HINT_DIGITS =
    'Send postal_code as a string to preserve leading zeros (a JSON number drops them).';
  var KOREA_HINT_COUNTRY_FACTS =
    'Korea is ambiguous: use KR for South Korea (KP/North Korea is not in the supported table).';
  var KOREA_HINT_POSTAL =
    'Korea is ambiguous: use KR for South Korea (KP/North Korea is not supported).';
  var EMAIL_HINT_NAME = 'Extract the bare address before validating.';
  var COUNTRY_DISCLAIMER =
    'Static reference facts compiled from public standards (ISO country/currency codes, ITU calling codes); not affiliated with ISO or ITU. Verify before legal, tax, payment or shipping decisions.';
  var BUSINESS_DAYS_DISCLAIMER =
    'Weekday arithmetic only; not a legal or contractual deadline calculation.';
  var BUSINESS_DAYS_EXCLUDES = 'weekends only; public holidays not included';
  // v0.1.16: unsupported_country / not_applicable leave valid_format null (not judged) and say so in hint.
  var VALID_FORMAT_NULL_HINT =
    'valid_format is null (not false): the format was not judged, so do not report this input as invalid.';
  // v0.1.17: every successful response carries human_page — the human-facing page for the tool.
  var HUMAN_PAGE_BASE = 'https://tlschs10038.github.io/global-format-web/?utm_source=mcp&utm_medium=ai_agent&utm_campaign=';

  /* ------------------------------------------------------------------ *
   * Reference tables (extracted from live tools/call responses)
   * ------------------------------------------------------------------ */

  // 40 countries in the server's IBAN length table -> expected IBAN length
  var IBAN_LENGTHS = {
    AE: 23, AT: 20, BE: 16, BG: 22, BR: 29, CH: 21, CZ: 24, DE: 22, DK: 18,
    EE: 20, EG: 29, ES: 24, FI: 18, FR: 27, GB: 22, GR: 27, HR: 21, HU: 28,
    IE: 22, IL: 23, IT: 27, KW: 30, LT: 20, LU: 20, LV: 21, MT: 31, NL: 18,
    NO: 15, PK: 24, PL: 28, PT: 25, QA: 29, RO: 24, RU: 33, SA: 24, SE: 24,
    SI: 19, SK: 24, TR: 26, UA: 29
  };

  // 29 calling codes in the server's phone table -> region label
  var PHONE_CODES = {
    '1': 'North America (shared)',
    '7': 'Russia/Kazakhstan (shared)',
    '20': 'Egypt',
    '27': 'South Africa',
    '31': 'Netherlands',
    '32': 'Belgium',
    '33': 'France',
    '34': 'Spain',
    '39': 'Italy',
    '44': 'United Kingdom',
    '49': 'Germany',
    '52': 'Mexico',
    '55': 'Brazil',
    '61': 'Australia',
    '62': 'Indonesia',
    '63': 'Philippines',
    '65': 'Singapore',
    '81': 'Japan',
    '82': 'South Korea',
    '84': 'Vietnam',
    '86': 'China',
    '90': 'Türkiye',
    '91': 'India',
    '92': 'Pakistan',
    '852': 'Hong Kong',
    '886': 'Taiwan',
    '966': 'Saudi Arabia',
    '971': 'United Arab Emirates',
    '972': 'Israel'
  };

  // 26 countries in the server's postal table -> pattern (or null = no domestic postal codes)
  var POSTAL_PATTERNS = {
    AE: null,
    AT: '^\\d{4}$',
    AU: '^\\d{4}$',
    BE: '^\\d{4}$',
    BR: '^\\d{5}-?\\d{3}$',
    CA: '^[A-Z]\\d[A-Z][ -]?\\d[A-Z]\\d$',
    CH: '^\\d{4}$',
    CN: '^\\d{6}$',
    DE: '^\\d{5}$',
    ES: '^\\d{5}$',
    FR: '^\\d{5}$',
    GB: '^[A-Z]{1,2}\\d[A-Z\\d]? ?\\d[A-Z]{2}$',
    HK: null,
    IE: '^[A-Z0-9]{3} ?[A-Z0-9]{4}$',
    IN: '^[1-8]\\d{5}$',
    IT: '^\\d{5}$',
    JP: '^\\d{3}-?\\d{4}$',
    KR: '^\\d{5}$',
    MX: '^\\d{5}$',
    NL: '^\\d{4} ?[A-Z]{2}$',
    NZ: '^\\d{4}$',
    PL: '^\\d{2}-\\d{3}$',
    PT: '^\\d{4}-\\d{3}$',
    SE: '^\\d{3} ?\\d{2}$',
    SG: '^\\d{6}$',
    US: '^\\d{5}(-\\d{4})?$'
  };

  // The postal tool accepts alpha-3 only for countries in its own supported table.
  var POSTAL_ALPHA3 = {
    ARE: 'AE', AUT: 'AT', AUS: 'AU', BEL: 'BE', BRA: 'BR', CAN: 'CA', CHE: 'CH',
    CHN: 'CN', DEU: 'DE', ESP: 'ES', FRA: 'FR', GBR: 'GB', HKG: 'HK', IRL: 'IE',
    IND: 'IN', ITA: 'IT', JPN: 'JP', KOR: 'KR', MEX: 'MX', NLD: 'NL', NZL: 'NZ',
    POL: 'PL', PRT: 'PT', SWE: 'SE', SGP: 'SG', USA: 'US'
  };

  // 37 countries in the server's country_facts table
  var COUNTRY_FACTS = [
    { code: 'AE', name: 'United Arab Emirates', alpha3: 'ARE', numeric: '784', currency: 'AED', calling_code: '+971' },
    { code: 'AT', name: 'Austria', alpha3: 'AUT', numeric: '040', currency: 'EUR', calling_code: '+43' },
    { code: 'AU', name: 'Australia', alpha3: 'AUS', numeric: '036', currency: 'AUD', calling_code: '+61' },
    { code: 'BE', name: 'Belgium', alpha3: 'BEL', numeric: '056', currency: 'EUR', calling_code: '+32' },
    { code: 'BR', name: 'Brazil', alpha3: 'BRA', numeric: '076', currency: 'BRL', calling_code: '+55' },
    { code: 'CA', name: 'Canada', alpha3: 'CAN', numeric: '124', currency: 'CAD', calling_code: '+1' },
    { code: 'CH', name: 'Switzerland', alpha3: 'CHE', numeric: '756', currency: 'CHF', calling_code: '+41' },
    { code: 'CN', name: 'China', alpha3: 'CHN', numeric: '156', currency: 'CNY', calling_code: '+86' },
    { code: 'DE', name: 'Germany', alpha3: 'DEU', numeric: '276', currency: 'EUR', calling_code: '+49' },
    { code: 'DK', name: 'Denmark', alpha3: 'DNK', numeric: '208', currency: 'DKK', calling_code: '+45' },
    { code: 'EG', name: 'Egypt', alpha3: 'EGY', numeric: '818', currency: 'EGP', calling_code: '+20' },
    { code: 'ES', name: 'Spain', alpha3: 'ESP', numeric: '724', currency: 'EUR', calling_code: '+34' },
    { code: 'FI', name: 'Finland', alpha3: 'FIN', numeric: '246', currency: 'EUR', calling_code: '+358' },
    { code: 'FR', name: 'France', alpha3: 'FRA', numeric: '250', currency: 'EUR', calling_code: '+33' },
    { code: 'GB', name: 'United Kingdom', alpha3: 'GBR', numeric: '826', currency: 'GBP', calling_code: '+44' },
    { code: 'HK', name: 'Hong Kong', alpha3: 'HKG', numeric: '344', currency: 'HKD', calling_code: '+852' },
    { code: 'ID', name: 'Indonesia', alpha3: 'IDN', numeric: '360', currency: 'IDR', calling_code: '+62' },
    { code: 'IE', name: 'Ireland', alpha3: 'IRL', numeric: '372', currency: 'EUR', calling_code: '+353' },
    { code: 'IN', name: 'India', alpha3: 'IND', numeric: '356', currency: 'INR', calling_code: '+91' },
    { code: 'IT', name: 'Italy', alpha3: 'ITA', numeric: '380', currency: 'EUR', calling_code: '+39' },
    { code: 'JP', name: 'Japan', alpha3: 'JPN', numeric: '392', currency: 'JPY', calling_code: '+81' },
    { code: 'KR', name: 'South Korea', alpha3: 'KOR', numeric: '410', currency: 'KRW', calling_code: '+82' },
    { code: 'MX', name: 'Mexico', alpha3: 'MEX', numeric: '484', currency: 'MXN', calling_code: '+52' },
    { code: 'NL', name: 'Netherlands', alpha3: 'NLD', numeric: '528', currency: 'EUR', calling_code: '+31' },
    { code: 'NO', name: 'Norway', alpha3: 'NOR', numeric: '578', currency: 'NOK', calling_code: '+47' },
    { code: 'NZ', name: 'New Zealand', alpha3: 'NZL', numeric: '554', currency: 'NZD', calling_code: '+64' },
    { code: 'PH', name: 'Philippines', alpha3: 'PHL', numeric: '608', currency: 'PHP', calling_code: '+63' },
    { code: 'PL', name: 'Poland', alpha3: 'POL', numeric: '616', currency: 'PLN', calling_code: '+48' },
    { code: 'PT', name: 'Portugal', alpha3: 'PRT', numeric: '620', currency: 'EUR', calling_code: '+351' },
    { code: 'SA', name: 'Saudi Arabia', alpha3: 'SAU', numeric: '682', currency: 'SAR', calling_code: '+966' },
    { code: 'SE', name: 'Sweden', alpha3: 'SWE', numeric: '752', currency: 'SEK', calling_code: '+46' },
    { code: 'SG', name: 'Singapore', alpha3: 'SGP', numeric: '702', currency: 'SGD', calling_code: '+65' },
    { code: 'TR', name: 'Türkiye', alpha3: 'TUR', numeric: '792', currency: 'TRY', calling_code: '+90' },
    { code: 'TW', name: 'Taiwan', alpha3: 'TWN', numeric: '158', currency: 'TWD', calling_code: '+886' },
    { code: 'US', name: 'United States', alpha3: 'USA', numeric: '840', currency: 'USD', calling_code: '+1' },
    { code: 'VN', name: 'Vietnam', alpha3: 'VNM', numeric: '704', currency: 'VND', calling_code: '+84' },
    { code: 'ZA', name: 'South Africa', alpha3: 'ZAF', numeric: '710', currency: 'ZAR', calling_code: '+27' }
  ];

  var COUNTRY_BY_A2 = {};
  var COUNTRY_BY_A3 = {};
  var COUNTRY_BY_NAME = {};
  var COUNTRY_BY_NUMERIC = {};
  COUNTRY_FACTS.forEach(function (c) {
    COUNTRY_BY_A2[c.code] = c;
    COUNTRY_BY_A3[c.alpha3] = c;
    COUNTRY_BY_NAME[c.name.toLowerCase()] = c;
    COUNTRY_BY_NUMERIC[c.numeric] = c;
  });

  // v0.1.18: ISO 3166 numeric codes (1-3 digits, zero-padded to 3) resolve like alpha-2/alpha-3.
  function numericCountry(raw) {
    if (!/^\d{1,3}$/.test(raw)) return null;
    return COUNTRY_BY_NUMERIC[('000' + raw).slice(-3)] || null;
  }

  // Supported-code lists returned with unsupported_country responses (v0.1.16), in server order.
  var SUPPORTED_IBAN_CODES = Object.keys(IBAN_LENGTHS);
  var SUPPORTED_POSTAL_CODES = Object.keys(POSTAL_PATTERNS).filter(function (k) { return POSTAL_PATTERNS[k]; });
  var SUPPORTED_COUNTRY_CODES = COUNTRY_FACTS.map(function (c) { return c.code; });
  var SUPPORTED_CALLING_CODES = Object.keys(PHONE_CODES).map(function (c) { return '+' + c; }).sort();

  /* ------------------------------------------------------------------ *
   * Shared helpers
   * ------------------------------------------------------------------ */

  function mask(value) {
    var s = String(value);
    if (s.length <= 6) return '****';
    var stars = Math.min(12, s.length - 2);
    return new Array(stars + 1).join('*') + s.slice(-2);
  }

  // ISO 7064 mod 97-10 remainder for an uppercase alphanumeric string (A=10..Z=35).
  function mod97(str) {
    var rem = 0;
    for (var i = 0; i < str.length; i++) {
      var code = str.charCodeAt(i);
      var piece = code >= 65 && code <= 90 ? String(code - 55) : str.charAt(i);
      for (var k = 0; k < piece.length; k++) {
        var d = piece.charCodeAt(k) - 48;
        if (d < 0 || d > 9) return -1;
        rem = (rem * 10 + d) % 97;
      }
    }
    return rem;
  }

  function isinLuhnOk(isin) {
    var expanded = '';
    for (var i = 0; i < isin.length; i++) {
      var code = isin.charCodeAt(i);
      if (code >= 65 && code <= 90) expanded += String(code - 55);
      else expanded += isin.charAt(i);
    }
    var sum = 0;
    var dbl = false;
    for (var j = expanded.length - 1; j >= 0; j--) {
      var n = expanded.charCodeAt(j) - 48;
      if (dbl) {
        n *= 2;
        if (n > 9) n -= 9;
      }
      sum += n;
      dbl = !dbl;
    }
    return sum % 10 === 0;
  }

  function gtinChecksumOk(digits) {
    var sum = 0;
    var weight = 3;
    for (var i = digits.length - 2; i >= 0; i--) {
      sum += (digits.charCodeAt(i) - 48) * weight;
      weight = weight === 3 ? 1 : 3;
    }
    var check = (10 - (sum % 10)) % 10;
    return check === digits.charCodeAt(digits.length - 1) - 48;
  }

  function isbn10ChecksumOk(value) {
    var sum = 0;
    for (var i = 0; i < 10; i++) {
      var ch = value.charAt(i);
      var n = ch === 'X' ? 10 : ch.charCodeAt(0) - 48;
      sum += (10 - i) * n;
    }
    return sum % 11 === 0;
  }

  /* ------------------------------------------------------------------ *
   * Tool implementations — same outputs as the live MCP server
   * ------------------------------------------------------------------ */

  function validateIban(iban) {
    var clean = String(iban).trim().toUpperCase().replace(/[\s-]/g, '');
    var masked = mask(clean);

    if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(clean)) {
      return {
        status: 'invalid_format',
        valid_format: false,
        reason: 'Expected 2-letter country code, 2 check digits, then alphanumeric BBAN.',
        masked: masked,
        data_version: DATA_VERSION,
        disclaimer: VALIDATION_DISCLAIMER
      };
    }

    var country = clean.slice(0, 2);
    var expected = IBAN_LENGTHS[country];
    if (!expected) {
      return {
        status: 'unsupported_country',
        valid_format: null,
        country_code: country,
        hint: (country === 'UK' ? IBAN_HINT_UK : IBAN_HINT_COUNTRY) + ' ' + VALID_FORMAT_NULL_HINT,
        reason: 'Country is not in the supported IBAN length table; this is not a judgment that the IBAN is invalid.',
        supported_country_codes: SUPPORTED_IBAN_CODES,
        masked: masked,
        data_version: DATA_VERSION,
        disclaimer: VALIDATION_DISCLAIMER
      };
    }

    var lengthOk = clean.length === expected;
    var checksumOk = mod97(clean.slice(4) + clean.slice(0, 4)) === 1;
    var valid = lengthOk && checksumOk;
    return {
      status: valid ? 'valid_format' : 'invalid_format',
      valid_format: valid,
      country_code: country,
      expected_length: expected,
      actual_length: clean.length,
      length_ok: lengthOk,
      checksum_ok: checksumOk,
      masked: masked,
      note: 'BBAN internal national pattern was not checked.',
      data_version: DATA_VERSION,
      disclaimer: VALIDATION_DISCLAIMER
    };
  }

  // Longest calling codes first so +852 / +886 / +971 / +972 win over shorter prefixes.
  var PHONE_PREFIXES = Object.keys(PHONE_CODES).sort(function (a, b) {
    return b.length - a.length || (a < b ? -1 : 1);
  });

  function validatePhone(phone) {
    var clean = String(phone).trim().replace(/[\s\-().]/g, '');
    var masked = mask(clean);

    if (!/^\+\d{7,15}$/.test(clean) || clean.charAt(1) === '0') {
      return {
        status: 'invalid_format',
        valid_format: false,
        reason: 'Expected E.164 shape: + followed by 7-15 digits, first digit non-zero.',
        hint: PHONE_HINT_E164,
        masked: masked,
        data_version: DATA_VERSION,
        disclaimer: VALIDATION_DISCLAIMER
      };
    }

    var digits = clean.slice(1);
    var matched = null;
    for (var i = 0; i < PHONE_PREFIXES.length; i++) {
      if (digits.indexOf(PHONE_PREFIXES[i]) === 0) {
        matched = PHONE_PREFIXES[i];
        break;
      }
    }
    if (!matched) {
      return {
        status: 'unsupported_country',
        valid_format: null,
        reason: 'Calling code is not in the supported table; E.164 shape itself is valid.',
        e164_shape_ok: true,
        supported_calling_codes: SUPPORTED_CALLING_CODES,
        masked: masked,
        data_version: DATA_VERSION,
        disclaimer: VALIDATION_DISCLAIMER,
        hint: VALID_FORMAT_NULL_HINT
      };
    }

    var national = digits.slice(matched.length);
    // Italy (+39) keeps geographic numbers that start with 0; every other code rejects a trunk 0.
    if (national.charAt(0) === '0' && matched !== '39') {
      return {
        status: 'invalid_format',
        valid_format: false,
        calling_code: '+' + matched,
        reason: 'National trunk leading 0 must be dropped in E.164.',
        hint: PHONE_HINT_TRUNK_ZERO,
        masked: masked,
        data_version: DATA_VERSION,
        disclaimer: VALIDATION_DISCLAIMER
      };
    }
    if (matched === '1' && national.charAt(0) === '1') {
      return {
        status: 'invalid_format',
        valid_format: false,
        calling_code: '+' + matched,
        reason: 'North American area code cannot start with 0 or 1.',
        masked: masked,
        data_version: DATA_VERSION,
        disclaimer: VALIDATION_DISCLAIMER
      };
    }

    return {
      status: 'valid_format',
      valid_format: true,
      calling_code: '+' + matched,
      calling_code_region: PHONE_CODES[matched],
      national_digits: digits.length - matched.length,
      masked: masked,
      note: 'Subscriber-number length rules vary by country and were not fully checked.',
      data_version: DATA_VERSION,
      disclaimer: VALIDATION_DISCLAIMER
    };
  }

  function validatePostal(countryCode, postalCode) {
    var rawCc = String(countryCode).trim();
    var cc = rawCc.toUpperCase();
    var pc = String(postalCode).trim().toUpperCase();
    var resolved = null;
    var byName = COUNTRY_BY_NAME[rawCc.toLowerCase()];
    var byNumeric = numericCountry(rawCc);
    var alphaOnly = /^[A-Za-z]+$/.test(rawCc);

    if (byName) {
      resolved = byName.code;
    } else if (/^[A-Za-z]{2}$/.test(rawCc)) {
      resolved = cc === 'UK' ? 'GB' : cc;
    } else if (alphaOnly && rawCc.length >= 3) {
      // v0.1.20: alpha-3 (supported postal alpha-3 or a country in the facts table) or a longer alpha code.
      resolved = POSTAL_ALPHA3[cc] || (COUNTRY_BY_A3[cc] ? COUNTRY_BY_A3[cc].code : null);
      if (!resolved) {
        return {
          status: 'unsupported_country',
          valid_format: null,
          country_code: cc,
          hint: (cc === 'KOREA' ? KOREA_HINT_POSTAL : VALIDATION_HINT_COUNTRY_ALPHA3) + ' ' + VALID_FORMAT_NULL_HINT,
          reason: POSTAL_REASON_COUNTRY,
          supported_country_codes: SUPPORTED_POSTAL_CODES,
          data_version: DATA_VERSION,
          disclaimer: VALIDATION_DISCLAIMER
        };
      }
    } else if (/^\d{1,3}$/.test(rawCc)) {
      // v0.1.19: a numeric country code not in the table is unsupported_country with valid_format null.
      if (byNumeric) {
        resolved = byNumeric.code;
      } else {
        return {
          status: 'unsupported_country',
          valid_format: null,
          country_code: rawCc,
          hint: VALIDATION_HINT_NUMERIC + ' ' + VALID_FORMAT_NULL_HINT,
          reason: POSTAL_REASON_NUMERIC,
          supported_country_codes: SUPPORTED_POSTAL_CODES,
          data_version: DATA_VERSION,
          disclaimer: VALIDATION_DISCLAIMER
        };
      }
    } else {
      // v0.1.20: outside ISO alpha-2 / alpha-3 / exact name / 1-3 digit numeric form.
      return {
        status: 'invalid_format',
        valid_format: false,
        reason: POSTAL_REASON_INVALID_CC,
        data_version: DATA_VERSION,
        disclaimer: VALIDATION_DISCLAIMER
      };
    }

    if (!Object.prototype.hasOwnProperty.call(POSTAL_PATTERNS, resolved)) {
      return {
        status: 'unsupported_country',
        valid_format: null,
        country_code: resolved,
        hint: VALIDATION_HINT_COUNTRY + ' ' + VALID_FORMAT_NULL_HINT,
        reason: 'Postal pattern is not in the supported table.',
        supported_country_codes: SUPPORTED_POSTAL_CODES,
        data_version: DATA_VERSION,
        disclaimer: VALIDATION_DISCLAIMER
      };
    }

    var pattern = POSTAL_PATTERNS[resolved];
    if (pattern === null) {
      return {
        status: 'not_applicable',
        valid_format: null,
        country_code: resolved,
        reason: 'This country/territory does not use domestic postal codes in this dataset.',
        data_version: DATA_VERSION,
        disclaimer: VALIDATION_DISCLAIMER,
        hint: VALID_FORMAT_NULL_HINT
      };
    }

    var valid = new RegExp(pattern).test(pc);
    var out = {
      status: valid ? 'valid_format' : 'invalid_format',
      valid_format: valid,
      country_code: resolved,
      pattern: pattern
    };
    if (!valid && /^\d+$/.test(pc)) out.hint = POSTAL_HINT_DIGITS;
    out.data_version = DATA_VERSION;
    out.disclaimer = VALIDATION_DISCLAIMER;
    return out;
  }

  var EMAIL_ATOM = "[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+";
  var EMAIL_LOCAL_RE = new RegExp('^' + EMAIL_ATOM + '(?:\\.' + EMAIL_ATOM + ')*$');
  var EMAIL_LABEL_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/;
  var EMAIL_TLD_RE = /^[A-Za-z]{2,}$/;

  function emailDomainPart(rest) {
    // v0.1.18: the domain ends at the first '>' (display names like "Park <a@b.com>") and is trimmed.
    return rest.split('>')[0].trim();
  }

  function isValidEmail(s) {
    var parts = s.split('@');
    if (parts.length !== 2) return false;
    var local = parts[0];
    var domain = emailDomainPart(parts[1]);
    if (local.length < 1 || local.length > 64) return false;
    if (!EMAIL_LOCAL_RE.test(local)) return false;
    if (domain.length < 1 || domain.length > 253) return false;
    var labels = domain.split('.');
    if (labels.length < 2) return false;
    for (var i = 0; i < labels.length; i++) {
      if (labels[i].length < 1 || labels[i].length > 63) return false;
      if (!EMAIL_LABEL_RE.test(labels[i])) return false;
    }
    if (!EMAIL_TLD_RE.test(labels[labels.length - 1])) return false;
    return true;
  }

  function inspectEmail(email) {
    var s = String(email).trim();
    var parts = s.split('@');
    var hasSingleAt = parts.length === 2;
    var local = parts[0] || '';
    var domain = hasSingleAt ? emailDomainPart(parts[1]) : '';
    var localLength = local.length;
    var localOk = hasSingleAt && localLength >= 1 && localLength <= 64 && EMAIL_LOCAL_RE.test(local);
    var labels = domain.split('.');
    var labelsOk =
      hasSingleAt &&
      domain.length >= 1 &&
      domain.length <= 253 &&
      labels.length >= 2 &&
      labels.every(function (l) {
        return l.length >= 1 && l.length <= 63 && EMAIL_LABEL_RE.test(l);
      });
    var tldOk = hasSingleAt && labels.length >= 2 && EMAIL_TLD_RE.test(labels[labels.length - 1]);
    return {
      hasSingleAt: hasSingleAt,
      localLength: localLength,
      localOk: localOk,
      labelsOk: labelsOk,
      tldOk: tldOk,
      domain: hasSingleAt && domain !== '' ? domain.toLowerCase() : null,
      valid: isValidEmail(s)
    };
  }

  function validateEmail(email) {
    var s = String(email).trim();
    var parts = s.split('@');
    var domainPart = parts.length === 2 ? emailDomainPart(parts[1]) : '';
    var domain = parts.length === 2 && domainPart !== '' ? domainPart.toLowerCase() : null;
    var valid = isValidEmail(s);
    if (valid) {
      return {
        status: 'valid_format',
        valid_format: true,
        domain: domain,
        data_version: DATA_VERSION,
        disclaimer: VALIDATION_DISCLAIMER
      };
    }
    var suspectName = s.indexOf('<') !== -1 && s.indexOf('>') !== -1;
    var out = {
      status: 'invalid_format',
      valid_format: false,
      domain: domain,
      reason: 'Email syntax check failed.'
    };
    if (suspectName) out.hint = EMAIL_HINT_NAME;
    out.data_version = DATA_VERSION;
    out.disclaimer = VALIDATION_DISCLAIMER;
    return out;
  }

  function validateIdentifier(kind, value) {
    var k = String(kind).trim().toLowerCase();
    var v = String(value).trim().toUpperCase().replace(/[\s-]/g, '');
    var masked = mask(v);

    if (k === 'isin') {
      if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(v)) {
        return {
          status: 'invalid_format',
          valid_format: false,
          kind: 'isin',
          reason: 'ISIN must be 12 characters: 2-letter prefix, 9 alphanumeric, 1 check digit.',
          masked: masked,
          data_version: DATA_VERSION,
          disclaimer: VALIDATION_DISCLAIMER
        };
      }
      var isinValid = isinLuhnOk(v);
      return {
        status: isinValid ? 'valid_format' : 'invalid_format',
        valid_format: isinValid,
        kind: 'isin',
        country_prefix: v.slice(0, 2),
        masked: masked,
        data_version: DATA_VERSION,
        disclaimer: VALIDATION_DISCLAIMER
      };
    }

    if (k === 'lei') {
      if (!/^[A-Z0-9]{18}\d{2}$/.test(v)) {
        return {
          status: 'invalid_format',
          valid_format: false,
          kind: 'lei',
          reason: 'LEI must be 20 alphanumeric characters ending in 2 check digits.',
          masked: masked,
          data_version: DATA_VERSION,
          disclaimer: VALIDATION_DISCLAIMER
        };
      }
      var leiValid = mod97(v) === 1;
      return {
        status: leiValid ? 'valid_format' : 'invalid_format',
        valid_format: leiValid,
        kind: 'lei',
        masked: masked,
        data_version: DATA_VERSION,
        disclaimer: VALIDATION_DISCLAIMER
      };
    }

    if (k === 'gtin') {
      if (!/^\d+$/.test(v) || !(v.length === 8 || v.length === 12 || v.length === 13 || v.length === 14)) {
        return {
          status: 'invalid_format',
          valid_format: false,
          kind: 'gtin',
          reason: 'GTIN must be 8, 12, 13 or 14 digits.',
          masked: masked,
          data_version: DATA_VERSION,
          disclaimer: VALIDATION_DISCLAIMER
        };
      }
      var gtinValid = gtinChecksumOk(v);
      return {
        status: gtinValid ? 'valid_format' : 'invalid_format',
        valid_format: gtinValid,
        kind: 'gtin',
        length: v.length,
        masked: masked,
        data_version: DATA_VERSION,
        disclaimer: VALIDATION_DISCLAIMER
      };
    }

    // isbn
    if (/^\d{9}[\dX]$/.test(v)) {
      var isbn10 = isbn10ChecksumOk(v);
      return {
        status: isbn10 ? 'valid_format' : 'invalid_format',
        valid_format: isbn10,
        kind: 'isbn',
        form: 'ISBN-10',
        masked: masked,
        data_version: DATA_VERSION,
        disclaimer: VALIDATION_DISCLAIMER
      };
    }
    if (/^97[89]\d{10}$/.test(v)) {
      var isbn13 = gtinChecksumOk(v);
      return {
        status: isbn13 ? 'valid_format' : 'invalid_format',
        valid_format: isbn13,
        kind: 'isbn',
        form: 'ISBN-13',
        masked: masked,
        data_version: DATA_VERSION,
        disclaimer: VALIDATION_DISCLAIMER
      };
    }
    return {
      status: 'invalid_format',
      valid_format: false,
      kind: 'isbn',
      reason: 'ISBN must be ISBN-10 or ISBN-13 starting 978/979 (hyphens allowed).',
      masked: masked,
      data_version: DATA_VERSION,
      disclaimer: VALIDATION_DISCLAIMER
    };
  }

  function countryFacts(countryCode) {
    var raw = String(countryCode).trim();
    var cc = raw.toUpperCase();
    if (cc === 'UK') cc = 'GB';
    var row = COUNTRY_BY_A2[cc] || COUNTRY_BY_A3[cc] || COUNTRY_BY_NAME[raw.toLowerCase()] || numericCountry(raw);
    if (!row) {
      return {
        status: 'unsupported_country',
        valid_format: null,
        country_code: cc,
        hint: (cc === 'KOREA' ? KOREA_HINT_COUNTRY_FACTS : VALIDATION_HINT_COUNTRY) + ' ' + VALID_FORMAT_NULL_HINT,
        reason: 'Country is not in the supported static table.',
        supported_country_codes: SUPPORTED_COUNTRY_CODES,
        data_version: DATA_VERSION,
        disclaimer: VALIDATION_DISCLAIMER
      };
    }
    return {
      status: 'ok',
      country_code: row.code,
      name: row.name,
      alpha3: row.alpha3,
      numeric: row.numeric,
      currency: row.currency,
      calling_code: row.calling_code,
      data_version: DATA_VERSION,
      disclaimer: COUNTRY_DISCLAIMER
    };
  }

  function normalizeDateInput(value) {
    var s = String(value);
    var m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
    if (m) {
      var mm = m[2].length === 1 ? '0' + m[2] : m[2];
      var dd = m[3].length === 1 ? '0' + m[3] : m[3];
      return m[1] + '-' + mm + '-' + dd;
    }
    m = /^(\d{4})(\d{2})(\d{2})$/.exec(s);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    return s;
  }

  function parseDateField(value, field, example) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(normalizeDateInput(value))) {
      return { error: 'Error: ' + field + ' must be YYYY-MM-DD. Ex: ' + example };
    }
    value = normalizeDateInput(value);
    var ms = Date.parse(value + 'T00:00:00Z');
    if (isNaN(ms)) {
      return { error: 'Error: Invalid time value Ex: ' + example };
    }
    var iso = new Date(ms).toISOString().slice(0, 10);
    if (iso !== value) {
      return { error: 'Error: ' + field + ' is not a real calendar date. Ex: ' + example };
    }
    return { ms: ms, iso: iso };
  }

  var DAY_MS = 86400000;

  function businessDays(startDate, endDate, addDays, hasEnd, hasAdd) {
    var example = '{start_date:"2026-12-21",end_date:"2026-12-31"}';
    var start = parseDateField(startDate, 'start_date', example);
    if (start.error) return { error: start.error };

    if (hasAdd) {
      var n = addDays;
      if (n === 0) {
        var zeroOut = {
          status: 'ok',
          start_date: start.iso,
          add_business_days: 0,
          result_date: start.iso
        };
        var startWd = new Date(start.ms).getUTCDay();
        if (startWd === 0 || startWd === 6) {
          zeroOut.warnings = [
            'add_days is 0 so start_date is returned unchanged, but it falls on a weekend.'
          ];
        }
        zeroOut.excludes = BUSINESS_DAYS_EXCLUDES;
        zeroOut.data_version = DATA_VERSION;
        zeroOut.disclaimer = BUSINESS_DAYS_DISCLAIMER;
        return zeroOut;
      }
      var step = n > 0 ? 1 : -1;
      var left = Math.abs(n);
      var cur = start.ms;
      while (left > 0) {
        cur += step * DAY_MS;
        var wd = new Date(cur).getUTCDay();
        if (wd !== 0 && wd !== 6) left--;
      }
      return {
        status: 'ok',
        start_date: start.iso,
        add_business_days: n,
        result_date: new Date(cur).toISOString().slice(0, 10),
        excludes: BUSINESS_DAYS_EXCLUDES,
        data_version: DATA_VERSION,
        disclaimer: BUSINESS_DAYS_DISCLAIMER
      };
    }

    var end = parseDateField(endDate, 'end_date', example);
    if (end.error) return { error: end.error };

    if (end.ms < start.ms) {
      return { error: 'Error: end_date must be on or after start_date. Ex: ' + example };
    }
    var days = Math.round((end.ms - start.ms) / DAY_MS);
    if (days > 3660) {
      return { error: 'Error: Date range too large (max 3660 days). Ex: ' + example };
    }
    var count = 0;
    for (var i = 0; i <= days; i++) {
      var w = new Date(start.ms + i * DAY_MS).getUTCDay();
      if (w !== 0 && w !== 6) count++;
    }
    return {
      status: 'ok',
      start_date: start.iso,
      end_date: end.iso,
      business_days_inclusive: count,
      inclusive: true,
      counting: 'both_endpoints_included',
      excludes: BUSINESS_DAYS_EXCLUDES,
      data_version: DATA_VERSION,
      disclaimer: BUSINESS_DAYS_DISCLAIMER
    };
  }

  /* ------------------------------------------------------------------ *
   * Argument validation — mirrors the worker's validateArgs messages
   * ------------------------------------------------------------------ */

  var TOOL_SPECS = {
    iban_format_validate: {
      allowed: ['iban'],
      required: ['iban'],
      max: { iban: 64 },
      example: '{iban:"DE89370400440532013000"}'
    },
    phone_format_validate: {
      allowed: ['phone'],
      required: ['phone'],
      max: { phone: 32 },
      example: '{phone:"+15550100123"}'
    },
    postal_format_validate: {
      allowed: ['country_code', 'postal_code'],
      required: ['country_code', 'postal_code'],
      max: { country_code: 40, postal_code: 20 },
      example: '{country_code:"US",postal_code:"94105"}'
    },
    email_format_validate: {
      allowed: ['email'],
      required: ['email'],
      max: { email: 254 },
      example: '{email:"name@example.com"}'
    },
    identifier_checksum_validate: {
      allowed: ['kind', 'value'],
      required: ['kind', 'value'],
      max: { kind: 10, value: 40 },
      example: '{kind:"isin",value:"US0378331005"}'
    },
    country_facts: {
      allowed: ['country_code'],
      required: ['country_code'],
      max: { country_code: 40 },
      example: '{country_code:"KR"}'
    },
    business_days: {
      allowed: ['start_date', 'end_date', 'add_days'],
      required: ['start_date'],
      max: { start_date: 10, end_date: 10 },
      example: '{start_date:"2026-12-21",end_date:"2026-12-31"}'
    }
  };

  function isMissing(v) {
    return v === undefined || v === null || v === '';
  }

  function argError(msg, example) {
    return { ok: false, error: 'Error: ' + msg + ' Ex: ' + example };
  }

  function checkCommonArgs(spec, args) {
    for (var i = 0; i < spec.required.length; i++) {
      var req = spec.required[i];
      if (isMissing(args[req])) {
        return 'Missing required argument: ' + req + '.';
      }
    }
    var keys = Object.keys(args);
    var unknown = keys.filter(function (k) {
      return spec.allowed.indexOf(k) === -1;
    });
    if (unknown.length) {
      return (
        'Unknown argument(s) (' + unknown.length + '). Allowed: ' + spec.allowed.join(', ') + '.'
      );
    }
    for (var j = 0; j < spec.allowed.length; j++) {
      var field = spec.allowed[j];
      if (args[field] === undefined || args[field] === null) continue;
      var limit = spec.max[field];
      if (limit && String(args[field]).length > limit) {
        return field + ' is too long (max ' + limit + ' characters).';
      }
    }
    return null;
  }

  var TOOL_NAMES = [
    'iban_format_validate',
    'phone_format_validate',
    'postal_format_validate',
    'email_format_validate',
    'identifier_checksum_validate',
    'country_facts',
    'business_days'
  ];

  /**
   * Execute a tool with raw JSON-RPC style arguments.
   * Returns {ok:true, result:{...}} or {ok:false, error:"Error: ..."}.
   */
  function execute(name, args) {
    var out = executeRaw(name, args);
    if (out.ok && out.result && typeof out.result === 'object') {
      out.result.human_page = HUMAN_PAGE_BASE + name; // v0.1.17: human hand-off link, last field
    }
    return out;
  }

  function executeRaw(name, args) {
    var spec = TOOL_SPECS[name];
    if (!spec) return { ok: false, error: 'Error: Unknown tool: ' + name };
    args = args || {};
    var common = checkCommonArgs(spec, args);
    if (common) return argError(common, spec.example);

    switch (name) {
      case 'iban_format_validate':
        return { ok: true, result: validateIban(args.iban) };
      case 'phone_format_validate':
        return { ok: true, result: validatePhone(args.phone) };
      case 'postal_format_validate':
        return { ok: true, result: validatePostal(args.country_code, args.postal_code) };
      case 'email_format_validate':
        return { ok: true, result: validateEmail(args.email) };
      case 'identifier_checksum_validate': {
        var kind = String(args.kind).trim().toLowerCase();
        if (kind !== 'isin' && kind !== 'lei' && kind !== 'gtin' && kind !== 'isbn') {
          return argError('kind must be one of: isin, lei, gtin, isbn.', spec.example);
        }
        return { ok: true, result: validateIdentifier(kind, args.value) };
      }
      case 'country_facts':
        return { ok: true, result: countryFacts(args.country_code) };
      case 'business_days': {
        var hasEnd = args.end_date !== undefined;
        var hasAdd = args.add_days !== undefined;
        if (hasEnd && args.end_date !== null) {
          if (typeof args.end_date !== 'string' || args.end_date === '') {
            return argError('end_date is required and must be a non-empty string.', spec.example);
          }
        }
        var addDays = null;
        if (hasAdd) {
          var raw = args.add_days;
          var num = typeof raw === 'number' || typeof raw === 'string' ? Number(raw) : NaN;
          if (raw === '' || raw === null || typeof raw === 'boolean' || !isFinite(num) || Math.floor(num) !== num || num < -366 || num > 366) {
            return argError('add_days must be an integer between -366 and 366.', spec.example);
          }
          addDays = num;
        }
        if (hasEnd && hasAdd) {
          return argError('Provide either end_date or add_days, not both.', spec.example);
        }
        if (!hasEnd && !hasAdd) {
          return argError('Provide end_date or add_days.', spec.example);
        }
        var res = businessDays(String(args.start_date), hasEnd ? args.end_date : null, addDays, hasEnd, hasAdd);
        if (res.error) return { ok: false, error: res.error };
        return { ok: true, result: res };
      }
      default:
        return { ok: false, error: 'Error: Unknown tool: ' + name };
    }
  }

  return {
    DATA_VERSION: DATA_VERSION,
    HUMAN_PAGE_BASE: HUMAN_PAGE_BASE,
    VALIDATION_DISCLAIMER: VALIDATION_DISCLAIMER,
    COUNTRY_DISCLAIMER: COUNTRY_DISCLAIMER,
    BUSINESS_DAYS_DISCLAIMER: BUSINESS_DAYS_DISCLAIMER,
    IBAN_LENGTHS: IBAN_LENGTHS,
    PHONE_CODES: PHONE_CODES,
    POSTAL_PATTERNS: POSTAL_PATTERNS,
    POSTAL_ALPHA3: POSTAL_ALPHA3,
    COUNTRY_FACTS: COUNTRY_FACTS,
    SUPPORTED_IBAN_CODES: SUPPORTED_IBAN_CODES,
    SUPPORTED_POSTAL_CODES: SUPPORTED_POSTAL_CODES,
    SUPPORTED_COUNTRY_CODES: SUPPORTED_COUNTRY_CODES,
    SUPPORTED_CALLING_CODES: SUPPORTED_CALLING_CODES,
    TOOL_NAMES: TOOL_NAMES,
    TOOL_SPECS: TOOL_SPECS,
    execute: execute,
    inspectEmail: inspectEmail,
    mask: mask,
    mod97: mod97
  };
});
