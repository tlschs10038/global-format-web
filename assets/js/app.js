/*!
 * Global Format Tools — interface controller
 * Runs every check locally through window.GlobalFormatTools. No storage APIs used.
 */
(function () {
  'use strict';

  var GF = window.GlobalFormatTools;
  if (!GF) return;

  var $ = function (sel, root) {
    return (root || document).querySelector(sel);
  };
  var $$ = function (root, sel) {
    return Array.prototype.slice.call(root.querySelectorAll(sel));
  };

  var TOOL_IDS = ['iban', 'phone', 'postal', 'email', 'identifier', 'country', 'business-days'];

  var REQUIRED = {
    iban: ['iban'],
    phone: ['phone'],
    postal: ['country_code', 'postal_code'],
    email: ['email'],
    identifier: ['kind', 'value'],
    country: ['country_code']
  };

  var SAMPLES = {
    iban: { iban: 'DE89370400440532013000' },
    phone: { phone: '+15550100123' },
    postal: { country_code: 'US', postal_code: '94105' },
    email: { email: 'name@example.com' },
    identifier: {
      isin: 'US0378331005',
      lei: 'HWUPKR0MPOU8FGXBT394',
      gtin: '036000291452',
      isbn: '978-0-306-40615-7'
    },
    country: { country_code: 'KR' },
    'business-days': {
      range: { start_date: '2026-12-21', end_date: '2026-12-31' },
      add: { start_date: '2026-12-21', add_days: 5 }
    }
  };

  var ID_META = {
    isin: {
      placeholder: 'US0378331005',
      hint: 'Spaces and hyphens are ignored. ISIN example: US0378331005 (Apple Inc.).'
    },
    lei: {
      placeholder: 'HWUPKR0MPOU8FGXBT394',
      hint: 'Spaces and hyphens are ignored. LEI example: HWUPKR0MPOU8FGXBT394 (Apple Inc.).'
    },
    gtin: {
      placeholder: '036000291452',
      hint: 'Spaces and hyphens are ignored. GTIN accepts 8, 12, 13 or 14 digits. Example: 036000291452.'
    },
    isbn: {
      placeholder: '978-0-306-40615-7',
      hint: 'Hyphens and spaces are ignored. ISBN-10 or 978/979 ISBN-13. Example: 978-0-306-40615-7.'
    }
  };

  var KIND_LABELS = { isin: 'ISIN', lei: 'LEI', gtin: 'GTIN', isbn: 'ISBN' };
  var STRUCT_DETAIL = {
    isin: '2-letter prefix, 9 alphanumeric, 1 check digit',
    lei: '20 alphanumeric characters, 2 check digits',
    gtin: '8, 12, 13 or 14 digits',
    isbn: 'ISBN-10 or 978/979 ISBN-13'
  };
  var CHECKSUM_DETAIL = {
    isin: 'Luhn check digit',
    lei: 'ISO 7064 mod 97-10',
    gtin: 'GS1 mod-10 check digit',
    isbn: 'Modulo 11 (ISBN-10) or modulo 10 (ISBN-13)'
  };

  var ICONS = {
    ok: '<svg class="ic ic-ok" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="9" fill="currentColor" opacity=".16"/><path d="M5.7 10.3l2.8 2.8 5.8-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    bad: '<svg class="ic ic-bad" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="9" fill="currentColor" opacity=".16"/><path d="M6.6 6.6l6.8 6.8M13.4 6.6l-6.8 6.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    skip: '<svg class="ic ic-skip" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="9" fill="currentColor" opacity=".14"/><path d="M6 10h8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
  };

  /* ------------------------------------------------------------------ *
   * Views — turn a structured result into badge, summary, checks, metrics
   * ------------------------------------------------------------------ */

  function plural(n, one, many) {
    return n === 1 ? one : many;
  }

  var VIEWS = {
    iban: function (res) {
      var tone;
      var badge;
      var summary;
      var checks = [];
      var metrics = [];

      if (res.valid_format) {
        tone = 'ok';
        badge = 'Valid format';
        summary =
          'Passes structure, length (' +
          res.expected_length +
          ' characters for ' +
          res.country_code +
          ') and mod-97 checksum checks.';
      } else if (res.status === 'unsupported_country') {
        tone = 'warn';
        badge = 'Unsupported country';
        summary = res.reason;
      } else if (res.reason) {
        tone = 'bad';
        badge = 'Invalid format';
        summary = res.reason;
      } else if (res.length_ok && !res.checksum_ok) {
        tone = 'bad';
        badge = 'Invalid format';
        summary =
          'Structure and length match ' +
          res.country_code +
          ' (' +
          res.expected_length +
          ' characters), but the mod-97 check digit is invalid.';
      } else if (!res.length_ok && res.checksum_ok) {
        tone = 'bad';
        badge = 'Invalid format';
        summary =
          'The mod-97 checksum passes, but the length is ' +
          res.actual_length +
          ' instead of ' +
          res.expected_length +
          ' for ' +
          res.country_code +
          '.';
      } else {
        tone = 'bad';
        badge = 'Invalid format';
        summary =
          'Length is ' +
          res.actual_length +
          ' (expected ' +
          res.expected_length +
          ' for ' +
          res.country_code +
          ') and the mod-97 checksum failed.';
      }

      if (res.reason) {
        checks = [
          { ok: false, label: 'Structure', detail: res.reason },
          { ok: null, label: 'Length', detail: 'Not evaluated' },
          { ok: null, label: 'Mod-97 checksum', detail: 'Not evaluated' }
        ];
      } else if (res.status === 'unsupported_country') {
        checks = [
          { ok: true, label: 'Structure', detail: '2-letter country code, 2 check digits, alphanumeric BBAN' },
          { ok: null, label: 'Country length table', detail: res.country_code + ' is not among the 40 supported countries' },
          { ok: null, label: 'Mod-97 checksum', detail: 'Not evaluated' }
        ];
      } else {
        checks = [
          { ok: true, label: 'Structure', detail: '2-letter country code, 2 check digits, alphanumeric BBAN' },
          {
            ok: res.length_ok,
            label: 'Country length',
            detail: res.actual_length + ' of ' + res.expected_length + ' characters expected for ' + res.country_code
          },
          { ok: res.checksum_ok, label: 'Mod-97 checksum', detail: 'ISO 7064 mod 97-10' }
        ];
      }

      if (res.country_code) metrics.push(['Country code', res.country_code]);
      if (res.expected_length) metrics.push(['Expected length', String(res.expected_length)]);
      if (res.actual_length) metrics.push(['Actual length', String(res.actual_length)]);
      if (res.masked) metrics.push(['Masked value', res.masked]);

      return { tone: tone, badge: badge, summary: summary, checks: checks, metrics: metrics };
    },

    phone: function (res) {
      var tone;
      var badge;
      var summary;
      var checks = [];
      var metrics = [];

      if (res.valid_format) {
        tone = 'ok';
        badge = 'Valid format';
        summary =
          'E.164 shape is valid. Calling code ' +
          res.calling_code +
          ' matches ' +
          res.calling_code_region +
          ' with ' +
          res.national_digits +
          ' national digits. Subscriber-length rules are not fully checked.';
        checks = [
          { ok: true, label: 'E.164 shape', detail: '+ followed by 7–15 digits, first non-zero' },
          { ok: true, label: 'Calling code', detail: res.calling_code + ' · ' + res.calling_code_region },
          { ok: null, label: 'Subscriber length', detail: 'Country-specific rules not fully checked' }
        ];
      } else if (res.status === 'unsupported_country') {
        tone = 'warn';
        badge = 'Unsupported calling code';
        summary = res.reason;
        checks = [
          { ok: true, label: 'E.164 shape', detail: '+ followed by 7–15 digits, first non-zero' },
          { ok: null, label: 'Calling code table', detail: 'Not among the 29 supported calling codes — the format was not judged' }
        ];
      } else {
        tone = 'bad';
        badge = 'Invalid format';
        summary = res.reason;
        checks = [{ ok: false, label: 'E.164 shape', detail: 'Expected + followed by 7–15 digits, first digit non-zero' }];
      }

      if (res.calling_code) metrics.push(['Calling code', res.calling_code]);
      if (res.calling_code_region) metrics.push(['Region', res.calling_code_region]);
      if (res.national_digits !== undefined) metrics.push(['National digits', String(res.national_digits)]);
      if (res.masked) metrics.push(['Masked value', res.masked]);

      return { tone: tone, badge: badge, summary: summary, checks: checks, metrics: metrics };
    },

    postal: function (res, args) {
      var pc = String(args.postal_code || '').trim().toUpperCase();
      var tone;
      var badge;
      var summary;
      var checks = [];
      var metrics = [];

      if (res.country_code && res.pattern) {
        tone = res.valid_format ? 'ok' : 'bad';
        badge = res.valid_format ? 'Valid format' : 'Invalid format';
        summary = res.valid_format
          ? 'Matches the ' + res.country_code + ' postal pattern.'
          : 'Does not match the ' + res.country_code + ' postal pattern.';
        checks = [
          { ok: true, label: 'Country code', detail: res.country_code },
          { ok: res.valid_format, label: 'Postal pattern match', detail: res.pattern }
        ];
        metrics = [
          ['Country code', res.country_code],
          ['Pattern', res.pattern],
          ['Postal code (normalized)', pc]
        ];
      } else if (res.status === 'not_applicable') {
        tone = 'warn';
        badge = 'Not applicable';
        summary = res.reason;
        checks = [
          { ok: true, label: 'Country code', detail: res.country_code },
          { ok: null, label: 'Domestic postal code', detail: 'Not used in this dataset' }
        ];
        metrics = [
          ['Country code', res.country_code],
          ['Postal code (normalized)', pc]
        ];
      } else if (res.status === 'unsupported_country') {
        tone = 'warn';
        badge = 'Unsupported country';
        summary = res.reason;
        checks = [
          { ok: true, label: 'Country code', detail: res.country_code },
          { ok: null, label: 'Supported postal table', detail: 'Not among the 26 supported countries — the format was not judged' }
        ];
        metrics = [['Country code', res.country_code]];
      } else {
        tone = 'bad';
        badge = 'Invalid format';
        summary = res.reason;
        checks = [{ ok: false, label: 'Country code', detail: res.reason }];
      }

      return { tone: tone, badge: badge, summary: summary, checks: checks, metrics: metrics };
    },

    email: function (res, args) {
      var info = GF.inspectEmail(args.email);
      var tone = res.valid_format ? 'ok' : 'bad';
      var badge = res.valid_format ? 'Valid format' : 'Invalid format';
      var summary = res.valid_format
        ? 'Address syntax is valid. Domain: ' + res.domain + '. Mailbox existence and deliverability are not verified.'
        : res.reason;
      var checks;
      if (!info.hasSingleAt) {
        checks = [
          { ok: false, label: 'Single @ separator', detail: 'Expected exactly one @' },
          { ok: null, label: 'Local part', detail: 'Not evaluated' },
          { ok: null, label: 'Domain labels', detail: 'Not evaluated' },
          { ok: null, label: 'Top-level domain', detail: 'Not evaluated' }
        ];
      } else {
        checks = [
          { ok: true, label: 'Single @ separator', detail: info.localLength + '-character local part' },
          {
            ok: info.localOk,
            label: 'Local part',
            detail: info.localLength + ' / 64 characters, no leading, trailing or doubled dots'
          },
          {
            ok: info.labelsOk,
            label: 'Domain labels',
            detail: '1–63 characters each, letters, digits or hyphens, no leading or trailing hyphen'
          },
          { ok: info.tldOk, label: 'Top-level domain', detail: 'At least 2 letters' }
        ];
      }
      var metrics = [
        ['Domain', res.domain || '—'],
        ['Local part length', String(info.localLength)],
        ['Total length', String(String(args.email || '').trim().length)]
      ];
      return { tone: tone, badge: badge, summary: summary, checks: checks, metrics: metrics };
    },

    identifier: function (res, args) {
      var k = String(res.kind || args.kind || '').toLowerCase();
      var kindLabel = KIND_LABELS[k] || k.toUpperCase();
      var structDetail = STRUCT_DETAIL[k] || '';
      var checksumDetail = CHECKSUM_DETAIL[k] || 'Check digit';
      var tone;
      var badge;
      var summary;
      var checks;

      if (res.valid_format) {
        tone = 'ok';
        badge = 'Valid format';
        summary =
          kindLabel +
          ' structure and checksum are valid.' +
          (res.country_prefix ? ' Country prefix: ' + res.country_prefix + '.' : '') +
          (res.form ? ' Form: ' + res.form + '.' : '');
        checks = [
          { ok: true, label: 'Structure', detail: structDetail },
          { ok: true, label: 'Checksum', detail: checksumDetail }
        ];
      } else if (res.reason) {
        tone = 'bad';
        badge = 'Invalid format';
        summary = res.reason;
        checks = [
          { ok: false, label: 'Structure', detail: res.reason },
          { ok: null, label: 'Checksum', detail: 'Not evaluated' }
        ];
      } else {
        tone = 'bad';
        badge = 'Invalid format';
        summary = 'Structure matches ' + kindLabel + ', but the ' + checksumDetail.toLowerCase() + ' failed.';
        checks = [
          { ok: true, label: 'Structure', detail: structDetail },
          { ok: false, label: 'Checksum', detail: checksumDetail }
        ];
      }

      var metrics = [['Kind', kindLabel]];
      if (res.country_prefix !== undefined) metrics.push(['Country prefix', res.country_prefix]);
      if (res.form !== undefined) metrics.push(['Form', res.form]);
      if (res.length !== undefined) metrics.push(['Length', String(res.length)]);
      if (res.masked) metrics.push(['Masked value', res.masked]);

      return { tone: tone, badge: badge, summary: summary, checks: checks, metrics: metrics };
    },

    country: function (res, args) {
      if (res.status === 'ok') {
        return {
          tone: 'ok',
          badge: 'Found',
          summary:
            res.name +
            ' — ISO ' +
            res.country_code +
            ' / ' +
            res.alpha3 +
            ', numeric ' +
            res.numeric +
            ', currency ' +
            res.currency +
            ', calling code ' +
            res.calling_code +
            '.',
          checks: [],
          metrics: [
            ['Country code', res.country_code],
            ['Name', res.name, true],
            ['Alpha-3', res.alpha3],
            ['Numeric', res.numeric],
            ['Currency', res.currency],
            ['Calling code', res.calling_code]
          ]
        };
      }
      return {
        tone: 'warn',
        badge: 'Not in table',
        summary: res.reason,
        checks: [{ ok: null, label: 'Supported country table', detail: 'Not among the 37 supported countries — the format was not judged' }],
        metrics: [['Input code', String(args.country_code || '').trim().toUpperCase()]]
      };
    },

    'business-days': function (res, args) {
      var isAdd = args.add_days !== undefined;
      var metrics;
      var summary;

      if (isAdd) {
        var n = res.add_business_days;
        summary =
          res.start_date +
          (n >= 0 ? ' + ' : ' − ') +
          Math.abs(n) +
          ' ' +
          plural(Math.abs(n), 'business day', 'business days') +
          ' → ' +
          res.result_date +
          '.';
        var wd = new Date(res.result_date + 'T00:00:00Z').toLocaleDateString('en-US', {
          weekday: 'long',
          timeZone: 'UTC'
        });
        metrics = [
          ['Start date', res.start_date],
          ['Business days added', String(res.add_business_days)],
          ['Result date', res.result_date],
          ['Result weekday', wd]
        ];
      } else {
        var count = res.business_days_inclusive;
        summary =
          count === 0
            ? 'No business days fall between ' + res.start_date + ' and ' + res.end_date + ' (weekends only).'
            : count +
              ' ' +
              plural(count, 'business day', 'business days') +
              ' from ' +
              res.start_date +
              ' to ' +
              res.end_date +
              ', both dates inclusive.';
        var startMs = Date.parse(res.start_date + 'T00:00:00Z');
        var endMs = Date.parse(res.end_date + 'T00:00:00Z');
        var calendarDays = Math.round((endMs - startMs) / 86400000) + 1;
        metrics = [
          ['Start date', res.start_date],
          ['End date', res.end_date],
          ['Business days (inclusive)', String(count)],
          ['Calendar days', String(calendarDays)],
          ['Weekend days skipped', String(calendarDays - count)]
        ];
      }

      return {
        tone: 'ok',
        badge: 'Calculated',
        summary: summary,
        checks: [],
        metrics: metrics
      };
    }
  };

  /* ------------------------------------------------------------------ *
   * Copy helper
   * ------------------------------------------------------------------ */

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function copyWithFeedback(text, btn) {
    if (!btn) return;
    if (!btn.dataset.label) btn.dataset.label = btn.textContent;
    var finish = function (ok) {
      btn.textContent = ok ? 'Copied ✓' : 'Copy failed';
      btn.classList.toggle('copied', !!ok);
      window.setTimeout(function () {
        btn.textContent = btn.dataset.label;
        btn.classList.remove('copied');
      }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () {
          finish(true);
        },
        function () {
          finish(fallbackCopy(text));
        }
      );
    } else {
      finish(fallbackCopy(text));
    }
  }

  /* ------------------------------------------------------------------ *
   * Panel wiring
   * ------------------------------------------------------------------ */

  var panels = {};
  var activeTool = null;

  function buildCheckItem(c) {
    var li = document.createElement('li');
    var state = c.ok === true ? 'ok' : c.ok === false ? 'bad' : 'skip';
    var icon = document.createElement('span');
    icon.innerHTML = ICONS[state];
    var text = document.createElement('span');
    var label = document.createElement('span');
    label.className = 'check-label';
    label.textContent = c.label;
    text.appendChild(label);
    if (c.detail) {
      var detail = document.createElement('span');
      detail.className = 'check-detail';
      detail.textContent = c.detail;
      text.appendChild(detail);
    }
    li.appendChild(icon.firstChild);
    li.appendChild(text);
    return li;
  }

  function renderOutcome(state, outcome, args) {
    var els = state.els;
    if (!outcome.ok) {
      var errText = outcome.error;
      var errJson = JSON.stringify({ isError: true, content: [{ type: 'text', text: errText }] }, null, 2);
      state.lastCopy = errJson;
      els.result.dataset.tone = 'bad';
      els.badgeText.textContent = 'Invalid input';
      els.summary.textContent = errText;
      hideHint(state);
      els.checks.hidden = true;
      els.metrics.hidden = true;
      els.disclaimer.hidden = true;
      els.rawDetails.hidden = false;
      els.rawDetails.open = false;
      els.raw.textContent = errJson;
      els.copyBtn.disabled = false;
      els.body.hidden = false;
      return;
    }

    var res = outcome.result;
    var view = VIEWS[state.tool](res, args);
    els.result.dataset.tone = view.tone;
    els.badgeText.textContent = view.badge;
    els.summary.textContent = view.summary;
    renderHint(state, res);

    els.checks.textContent = '';
    if (view.checks && view.checks.length) {
      view.checks.forEach(function (c) {
        els.checks.appendChild(buildCheckItem(c));
      });
      els.checks.hidden = false;
    } else {
      els.checks.hidden = true;
    }

    els.metrics.textContent = '';
    if (view.metrics && view.metrics.length) {
      view.metrics.forEach(function (m) {
        var cell = document.createElement('div');
        cell.className = 'metric' + (m[2] ? ' metric-wide' : '');
        var dt = document.createElement('dt');
        dt.textContent = m[0];
        var dd = document.createElement('dd');
        dd.textContent = m[1];
        cell.appendChild(dt);
        cell.appendChild(dd);
        els.metrics.appendChild(cell);
      });
      els.metrics.hidden = false;
    } else {
      els.metrics.hidden = true;
    }

    state.lastCopy = JSON.stringify(res, null, 2);
    els.raw.textContent = state.lastCopy;
    els.rawDetails.hidden = false;
    els.rawDetails.open = false;

    if (res.disclaimer) {
      els.disclaimer.textContent = res.disclaimer;
      els.disclaimer.hidden = false;
    } else {
      els.disclaimer.hidden = true;
    }

    els.copyBtn.disabled = false;
    els.body.hidden = false;
  }

  function hintText(res) {
    var parts = [];
    if (typeof res.hint === 'string' && res.hint.trim()) parts.push(res.hint.trim());
    if (Array.isArray(res.warnings)) {
      res.warnings.forEach(function (w) {
        if (typeof w === 'string' && w.trim()) parts.push(w.trim());
      });
    }
    return parts.join(' ');
  }

  function hideHint(state) {
    var hint = state.els.hint;
    if (!hint) return;
    hint.textContent = '';
    hint.hidden = true;
  }

  function renderHint(state, res) {
    var hint = state.els.hint;
    if (!hint) return;
    var text = hintText(res);
    if (text) {
      hint.textContent = text;
      hint.hidden = false;
    } else {
      hint.textContent = '';
      hint.hidden = true;
    }
  }

  function setIdle(state) {
    var els = state.els;
    state.lastCopy = null;
    els.result.dataset.tone = 'idle';
    els.badgeText.textContent = 'Waiting for input';
    els.summary.textContent = state.idleSummary;
    hideHint(state);
    els.checks.hidden = true;
    els.metrics.hidden = true;
    els.rawDetails.hidden = true;
    els.disclaimer.hidden = true;
    els.copyBtn.disabled = true;
    els.body.hidden = true;
  }

  function collectArgs(state) {
    var panel = state.panel;
    var tool = state.tool;

    if (tool === 'business-days') {
      var mode = $('input[name="bd-mode"]:checked', panel).value;
      var start = $('#bd-start', panel).value;
      if (!start) return null;
      if (mode === 'range') {
        var end = $('#bd-end', panel).value;
        if (!end) return null;
        return { start_date: start, end_date: end };
      }
      var addRaw = $('#bd-add', panel).value;
      if (addRaw === '' || addRaw === null) return null;
      var addNum = Number(addRaw);
      if (isNaN(addNum)) return null;
      return { start_date: start, add_days: addNum };
    }

    var args = {};
    var inputs = $$(panel, '[data-arg]');
    for (var i = 0; i < inputs.length; i++) {
      var input = inputs[i];
      if (input.type === 'radio') {
        if (input.checked) args[input.getAttribute('data-arg')] = input.value;
        continue;
      }
      var val = input.value;
      if (val.trim() === '') return null;
      args[input.getAttribute('data-arg')] = val;
    }
    var req = REQUIRED[tool] || [];
    for (var r = 0; r < req.length; r++) {
      if (args[req[r]] === undefined || args[req[r]] === '') return null;
    }
    if (tool === 'business-days') return null;
    return args;
  }

  function runPanel(state) {
    var args = collectArgs(state);
    if (!args) {
      setIdle(state);
      return;
    }
    var outcome = GF.execute(state.fn, args);
    renderOutcome(state, outcome, args);
  }

  var timers = {};
  function scheduleRun(state, delay) {
    window.clearTimeout(timers[state.tool]);
    timers[state.tool] = window.setTimeout(function () {
      runPanel(state);
    }, delay === undefined ? 130 : delay);
  }

  function applySample(state) {
    var panel = state.panel;
    var tool = state.tool;

    if (tool === 'business-days') {
      var mode = $('input[name="bd-mode"]:checked', panel).value;
      var s = SAMPLES['business-days'][mode];
      $('#bd-start', panel).value = s.start_date;
      if (mode === 'range') {
        $('#bd-end', panel).value = s.end_date;
      } else {
        $('#bd-add', panel).value = String(s.add_days);
      }
      return;
    }
    if (tool === 'identifier') {
      var kind = $('input[name="id-kind"]:checked', panel).value;
      $('#id-value', panel).value = SAMPLES.identifier[kind] || '';
      return;
    }
    Object.keys(SAMPLES[tool]).forEach(function (key) {
      var input = $('[data-arg="' + key + '"]', panel);
      if (input) input.value = SAMPLES[tool][key];
    });
  }

  function clearPanel(state) {
    var panel = state.panel;
    $$(panel, '[data-arg]').forEach(function (input) {
      if (input.type === 'radio') return;
      input.value = '';
    });
    window.clearTimeout(timers[state.tool]);
    setIdle(state);
  }

  function updateIdentifierMeta(state) {
    var panel = state.panel;
    var kind = $('input[name="id-kind"]:checked', panel).value;
    var meta = ID_META[kind] || ID_META.isin;
    var valueInput = $('#id-value', panel);
    var hint = $('#id-hint', panel);
    if (valueInput) valueInput.placeholder = meta.placeholder;
    if (hint) hint.textContent = meta.hint;
  }

  function initPanel(tool) {
    var panel = document.getElementById('panel-' + tool);
    if (!panel) return;
    var state = {
      tool: tool,
      fn: panel.getAttribute('data-fn'),
      panel: panel,
      lastCopy: null,
      idleSummary: $('[data-summary]', panel).textContent,
      els: {
        result: $('[data-result]', panel),
        badgeText: $('[data-badge-text]', panel),
        summary: $('[data-summary]', panel),
        hint: $('[data-hint]', panel),
        body: $('.result-body', panel),
        checks: $('[data-checks]', panel),
        metrics: $('[data-metrics]', panel),
        rawDetails: $('[data-raw-details]', panel),
        raw: $('[data-raw]', panel),
        disclaimer: $('[data-disclaimer]', panel),
        copyBtn: $('[data-copy-json]', panel)
      }
    };
    panels[tool] = state;

    var form = $('form', panel);
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        window.clearTimeout(timers[tool]);
        runPanel(state);
      });
    }

    $$(panel, 'input[data-arg]').forEach(function (input) {
      var evt = input.type === 'radio' ? 'change' : 'input';
      input.addEventListener(evt, function () {
        if (tool === 'identifier' && input.name === 'id-kind') {
          handleKindChange(state);
          return;
        }
        scheduleRun(state);
      });
    });

    if (tool === 'business-days') {
      $$(panel, 'input[name="bd-mode"]').forEach(function (radio) {
        radio.addEventListener('change', function () {
          handleModeChange(state);
        });
      });
      ['#bd-start', '#bd-end', '#bd-add'].forEach(function (sel) {
        var el = $(sel, panel);
        if (el) {
          el.addEventListener('input', function () {
            scheduleRun(state);
          });
          el.addEventListener('change', function () {
            scheduleRun(state, 0);
          });
        }
      });
    }

    $$(panel, '[data-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var action = btn.getAttribute('data-action');
        if (action === 'sample') {
          applySample(state);
          window.clearTimeout(timers[tool]);
          runPanel(state);
        } else if (action === 'clear') {
          clearPanel(state);
        }
      });
    });

    state.els.copyBtn.addEventListener('click', function () {
      if (state.lastCopy) copyWithFeedback(state.lastCopy, state.els.copyBtn);
    });

    setIdle(state);
  }

  function handleKindChange(state) {
    var panel = state.panel;
    updateIdentifierMeta(state);
    var valueInput = $('#id-value', panel);
    var current = valueInput.value.trim();
    var knownSamples = Object.keys(SAMPLES.identifier).map(function (k) {
      return SAMPLES.identifier[k];
    });
    var kind = $('input[name="id-kind"]:checked', panel).value;
    if (current === '' || knownSamples.indexOf(current) !== -1) {
      valueInput.value = SAMPLES.identifier[kind] || '';
    }
    window.clearTimeout(timers[state.tool]);
    runPanel(state);
  }

  function handleModeChange(state) {
    var panel = state.panel;
    var mode = $('input[name="bd-mode"]:checked', panel).value;
    var rangeField = $('[data-bd-range]', panel);
    var addField = $('[data-bd-add]', panel);
    if (rangeField) rangeField.hidden = mode !== 'range';
    if (addField) addField.hidden = mode !== 'add';
    var known = [
      SAMPLES['business-days'].range.start_date,
      SAMPLES['business-days'].range.end_date,
      String(SAMPLES['business-days'].add.add_days)
    ];
    var startVal = $('#bd-start', panel).value;
    var endVal = $('#bd-end', panel).value;
    var addVal = $('#bd-add', panel).value;
    var untouched =
      (startVal === '' || known.indexOf(startVal) !== -1) &&
      (endVal === '' || known.indexOf(endVal) !== -1) &&
      (addVal === '' || known.indexOf(addVal) !== -1);
    if (untouched) {
      applySample(state);
    }
    window.clearTimeout(timers[state.tool]);
    runPanel(state);
  }

  /* ------------------------------------------------------------------ *
   * Tabs, search, hash
   * ------------------------------------------------------------------ */

  var tabs = $$(document, '.tool-tab');

  function visibleTabs() {
    return tabs.filter(function (t) {
      return !t.hidden;
    });
  }

  function setActive(tool, opts) {
    opts = opts || {};
    if (TOOL_IDS.indexOf(tool) === -1) return;
    activeTool = tool;
    tabs.forEach(function (tab) {
      var on = tab.getAttribute('data-tool') === tool;
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
    });
    TOOL_IDS.forEach(function (id) {
      var panel = document.getElementById('panel-' + id);
      if (panel) panel.hidden = id !== tool;
    });
    if (opts.updateHash !== false) {
      try {
        history.replaceState(null, '', '#' + tool);
      } catch (e) {
        /* ignore */
      }
    }
    if (opts.focusTab) {
      var activeTab = tabs.filter(function (t) {
        return t.getAttribute('data-tool') === tool;
      })[0];
      if (activeTab) activeTab.focus();
    }
  }

  tabs.forEach(function (tab, index) {
    tab.addEventListener('click', function () {
      setActive(tab.getAttribute('data-tool'));
    });
    tab.addEventListener('keydown', function (e) {
      var list = visibleTabs();
      var pos = list.indexOf(tab);
      if (pos === -1) return;
      var next = null;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = list[(pos + 1) % list.length];
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = list[(pos - 1 + list.length) % list.length];
      else if (e.key === 'Home') next = list[0];
      else if (e.key === 'End') next = list[list.length - 1];
      if (next) {
        e.preventDefault();
        setActive(next.getAttribute('data-tool'), { focusTab: true });
      }
    });
  });

  var searchInput = document.getElementById('tool-search');
  var tabEmpty = document.getElementById('tab-empty');
  if (searchInput) {
    var filterTabs = function () {
      var q = searchInput.value.trim().toLowerCase();
      var shown = 0;
      tabs.forEach(function (tab) {
        var hay = (tab.textContent + ' ' + (tab.getAttribute('data-keywords') || '')).toLowerCase();
        var match = q === '' || hay.indexOf(q) !== -1;
        tab.hidden = !match;
        if (match) shown++;
      });
      if (tabEmpty) tabEmpty.hidden = shown !== 0;
    };
    searchInput.addEventListener('input', filterTabs);
    searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        searchInput.value = '';
        filterTabs();
      } else if (e.key === 'ArrowDown') {
        var list = visibleTabs();
        if (list.length) {
          e.preventDefault();
          list[0].focus();
        }
      }
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    var target = e.target;
    var tag = target && target.tagName ? target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (target && target.isContentEditable)) return;
    if (!searchInput) return;
    e.preventDefault();
    searchInput.focus();
    searchInput.select();
  });

  /* ------------------------------------------------------------------ *
   * Config tabs + copy buttons (MCP section)
   * ------------------------------------------------------------------ */

  var configTabs = $$(document, '.config-tab');
  var configPanels = $$(document, '.config-panel');
  function setConfig(name, focus) {
    configTabs.forEach(function (t) {
      var on = t.getAttribute('data-config') === name;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    });
    configPanels.forEach(function (p) {
      p.hidden = p.getAttribute('data-config') !== name;
    });
  }
  configTabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      setConfig(tab.getAttribute('data-config'));
    });
    tab.addEventListener('keydown', function (e) {
      var pos = configTabs.indexOf(tab);
      var next = null;
      if (e.key === 'ArrowRight') next = configTabs[(pos + 1) % configTabs.length];
      else if (e.key === 'ArrowLeft') next = configTabs[(pos - 1 + configTabs.length) % configTabs.length];
      if (next) {
        e.preventDefault();
        setConfig(next.getAttribute('data-config'), true);
      }
    });
  });

  $$(document, '[data-copy-text]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      copyWithFeedback(btn.getAttribute('data-copy-text'), btn);
    });
  });
  $$(document, '[data-copy-el]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var el = document.getElementById(btn.getAttribute('data-copy-el'));
      if (el) copyWithFeedback(el.textContent, btn);
    });
  });

  /* ------------------------------------------------------------------ *
   * Country browse grid
   * ------------------------------------------------------------------ */

  var countryGrid = document.getElementById('country-grid');
  if (countryGrid && GF.COUNTRY_FACTS) {
    GF.COUNTRY_FACTS.forEach(function (c) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'country-btn';
      btn.setAttribute('aria-label', 'Look up ' + c.code + ' — ' + c.name);
      var code = document.createElement('code');
      code.textContent = c.code;
      var name = document.createElement('span');
      name.textContent = c.name;
      btn.appendChild(code);
      btn.appendChild(name);
      btn.addEventListener('click', function () {
        var state = panels.country;
        if (!state) return;
        var input = $('#country-input', state.panel);
        input.value = c.code;
        window.clearTimeout(timers.country);
        runPanel(state);
        input.focus();
      });
      countryGrid.appendChild(btn);
    });
  }

  /* ------------------------------------------------------------------ *
   * Boot
   * ------------------------------------------------------------------ */

  TOOL_IDS.forEach(initPanel);

  var hash = (location.hash || '').replace('#', '');
  var initial = TOOL_IDS.indexOf(hash) !== -1 ? hash : 'iban';
  setActive(initial, { updateHash: false });

  if (initial === 'identifier') updateIdentifierMeta(panels.identifier);
  if (initial === 'business-days') {
    var bd = panels['business-days'];
    var mode = $('input[name="bd-mode"]:checked', bd.panel).value;
    $('[data-bd-range]', bd.panel).hidden = mode !== 'range';
    $('[data-bd-add]', bd.panel).hidden = mode !== 'add';
  }

  // Prefill the active tool with its sample so the page opens on a live result.
  if (panels[initial]) {
    applySample(panels[initial]);
    runPanel(panels[initial]);
  }
})();
