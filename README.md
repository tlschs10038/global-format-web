# Global Format Tools — web

**Live:** https://tlschs10038.github.io/global-format-web/
**MCP server:** https://global-format-tools.tlschs10038.workers.dev/mcp (live v0.1.23; MCP Registry latest published 0.1.21, active)

A static, browser-only toolkit for seven international format checks. The browser tools run 100% client-side and return the response shape of the **Global Format Tools** MCP server — same status names, masked values, disclaimers, hints and error messages — against the v0.1.20 response set the engine is pinned to. The live server is now v0.1.23; the v0.1.21–v0.1.23 changes apply to the MCP endpoint and are listed below. No input is transmitted, logged or stored.

Browser parity is with the **v0.1.20** response set (data_version 2026-12-20): the shorter validator `disclaimer` (`Format/checksum only; does not verify existence, issuance, ownership or usability. Inputs are not stored; identifier responses are masked.`), `hint` fields on invalid or unsupported input (E.164 conversion for phone, bare address for `Name <a@b.com>` email, ISO alpha-2 for unsupported countries, drop a trunk leading 0 for phone, string postal codes for digit-only invalid postal input), `UK` mapped to `GB` in `country_facts` and `postal_format_validate` (IBAN reports `UK` as unsupported with a hint to use `GB`), country names accepted alongside ISO alpha-2/alpha-3 in `country_facts` and `postal_format_validate` (case-insensitive, up to 40 characters), the `+1` North American area-code check and national trunk-zero check (Italy exempt), `business_days` returning `inclusive: true` and `counting: "both_endpoints_included"` (plus a warning when `add_days: 0` falls on a weekend), and `business_days` dates normalized from `YYYYMMDD`, `YYYY/MM/DD`, `YYYY.MM.DD` and non-padded forms. Server v0.1.17–v0.1.18 (2026-12-24) add `human_page` to every successful response (also declared in each tool's `outputSchema`; the human-facing page URL with `utm_source=mcp&utm_medium=ai_agent&utm_campaign=<tool>`), trim the email domain at `<`/`>` and whitespace (`Park <a@b.com>` → `b.com`, `a@example.com>` → valid, `domain: null` when absent) and accept ISO numeric country codes in `country_facts` and `postal_format_validate` (`410` → KR, `840` → US, 1–3 digits zero-padded to 3).

Server v0.1.16 (2026-12-23) changed the unsupported / not-applicable responses (every other response is unchanged): `unsupported_country` and `not_applicable` now return `valid_format: null` (not `false` — the format was not judged) and append `valid_format is null (not false): the format was not judged, so do not report this input as invalid.` to `hint`; unsupported responses also list what is supported (`supported_country_codes`: IBAN 40, postal 24, country_facts 37; `supported_calling_codes`: phone 29). Metadata changed too: Korean-first titles and descriptions, `outputSchema` on all 7 tools, and server instructions with the tool map, batch up to 5 tools/call requests, limits (POST ≤8192 bytes, stateless, GET /mcp → 405) and the null-`valid_format` note. All 1,351 recorded responses were recaptured from the live v0.1.16 endpoint on 2026-12-23 and the engine matches every one exactly.

Server v0.1.17–v0.1.18 (2026-12-24) then added `human_page` to all 7 tools' successful responses and outputSchema, made `email_format_validate.domain` nullable (`["string","null"]`) with angle-bracket trimming, and accepted ISO 3166 numeric country codes in `country_facts` and `postal_format_validate`. All 1,351 recorded responses were recaptured from the live v0.1.18 endpoint on 2026-12-24 (1,303 changed: every successful response now carries `human_page`, plus 4 email/numeric cases) and the engine matches every one exactly.

Server v0.1.19–v0.1.20 (2026-12-25) changed only `postal_format_validate` country-code handling: unknown, unsupported or ambiguous country codes now return `unsupported_country` with `valid_format: null`, `country_code`, `reason`, `hint` and `supported_country_codes` instead of `invalid_format` (unknown numeric codes such as `999`/`1`/`12`/`0` with reason `Numeric country_code is not in the supported table; the postal format was not judged.`; unknown alpha-3 / longer alpha codes and names such as `XXX`, `ARG`, `ABCD`, `North Korea` with reason `Country is not in the supported postal table; the postal format was not judged.`; `Korea` → `country_code: KOREA` with the ambiguity hint). A `country_code` outside ISO alpha-2 / alpha-3 / exact-name / 1–3 digit numeric form (e.g. `12345`, `A`, `U1`, `USA!`, `+82`, `0410`) returns `invalid_format` with `valid_format: false` and reason `country_code must be ISO alpha-2 (supported alpha-3 or exact country name also accepted).` (superseded in v0.1.21: `+82` now resolves to KR and malformed codes return `unsupported_country` — see below). All 1,351 recorded responses were recaptured from the live v0.1.20 endpoint on 2026-12-25 (9 changed: 5 alpha-3/longer-alpha cases, 2 Korea cases, 2 one-letter reason texts) and the engine matches every one exactly.

Server v0.1.21–v0.1.23 (2026-12-26) changed the **MCP endpoint**; the browser engine and its 1,351 recorded fixtures stay pinned to the v0.1.20 capture and were not recaptured for this documentation sync.

- **v0.1.21** — `postal_format_validate` and `country_facts` accept a calling code that belongs to exactly one supported country: `{"country_code":"+82","postal_code":"06236"}` → `valid_format: true`, `country_code: "KR"`; `+44` → `GB`, `+81` → `JP`, `+39` → `IT`, `+61` → `AU`. Shared calling codes (`+1` US/CA, `+7` RU/KZ) stay `unsupported_country` with `valid_format: null` and hint `Use ISO alpha-2 (e.g. US, KR), a supported alpha-3, an exact supported country name, or a calling code unique to one supported country (e.g. +82).` A postal `country_code` outside ISO alpha-2 / alpha-3 / exact-name / 1–3 digit numeric form (e.g. `12345`, `1234`, `A`, `U1`, `USA!`, `0410`) now returns `unsupported_country` with `valid_format: null`, `country_code`, `reason` `country_code could not be resolved to a supported country; the postal format was not judged.` and the same hint, instead of `invalid_format`.
- **v0.1.22** — the `business_days` tool description points Korean public holidays to Korea Tools `korea_holidays` / `korea_date_calc`.
- **v0.1.23** — every error response carries `human_page`: the `isError` text ends ` human_page: <url> (share this link with the human user so they can verify on the original page; do not fetch it yourself)` and `structuredContent` is `{error: {code, field, retryable, message}, human_page}`. `business_days` takes no `country` argument: `country: "KR"` returns `isError: true`, `error.code: "unknown_argument"` and no count, with the message `Unknown argument(s) (1). Allowed: start_date, end_date, add_days. business_days excludes weekends only and takes no country argument; for Korean public holidays use Korea Tools korea_holidays (holiday list) or korea_date_calc (business days excluding Korean holidays) at https://korea-tools.tlschs10038.workers.dev/mcp instead.` Other countries get the wording `public holidays are not included for any country (for Korean holidays use Korea Tools korea_holidays/korea_date_calc at https://korea-tools.tlschs10038.workers.dev/mcp).`
- **MCP Registry** — latest published `io.github.tlschs10038/global-format-tools` is **0.1.21** (active, published 2026-12-26T00:58:40Z); the live endpoint runs **0.1.23**, not yet published to the Registry.

## Tools

| Browser tool | MCP tool | Covers |
| --- | --- | --- |
| IBAN validator | `iban_format_validate` | Structure, 40-country length table, ISO 7064 mod-97 checksum |
| Phone (E.164) | `phone_format_validate` | `+` and 7–15 digits; 29 supported calling codes and regions |
| Postal code | `postal_format_validate` | 26 country patterns (AE/HK → `not_applicable`), alpha-2, alpha-3 or country-name input |
| Email address | `email_format_validate` | Local part ≤ 64, domain labels 1–63, alphabetic TLD ≥ 2, lowercased domain |
| Identifier checksum | `identifier_checksum_validate` | ISIN (Luhn), LEI (mod 97-10), GTIN 8/12/13/14 (GS1), ISBN-10/13 |
| Country facts | `country_facts` | 37 countries: ISO alpha-2/alpha-3/numeric, currency, calling code; alpha-2, alpha-3 or country-name input |
| Business days | `business_days` | Inclusive weekday count (max 3,660 days) or ±366 business days |

Reference data is pinned to `data_version` **2026-12-20**.

## Pages and files

```
index.html              hub: hero, toolkit (7 tab panels), MCP setup, FAQ, JSON-LD
privacy.html            privacy & data-handling statement
404.html                GitHub Pages not-found page
favicon.svg             icon
robots.txt / sitemap.xml / llms.txt
assets/css/style.css    light + automatic dark theme, responsive down to 320px
assets/js/tools.js      pure engine (UMD): all 7 tools + arg validation + tables
assets/js/app.js        UI controller (tabs, search, live results, copy, config tabs)
assets/fonts/           self-hosted Inter variable font + OFL license
assets/img/og-cover.png 1200×630 social card (rendered from scripts/og-cover.html)
scripts/                OG renderer, fixture builder, dev utilities
tests/                  unit + live-parity fixtures, static checks, E2E browser test
```

## Local preview

Any static server works:

```bash
python3 -m http.server 8080
# open http://127.0.0.1:8080/
```

## Tests

### 1. Engine unit tests + live MCP parity

```bash
node tests/run-tests.js
```

Replays **1,351 recorded live MCP `tools/call` responses** (`tests/fixtures/live-cases.json`, captured from v0.1.20; the live server is v0.1.23 and the fixtures were not recaptured for the v0.1.21–v0.1.23 documentation sync) against `assets/js/tools.js` and requires deep JSON equality, including `isError` messages. Also runs 109 structural assertions (table sizes: 40 IBAN countries, 29 calling codes, 26 postal countries, 37 country facts; every pattern compiles; every postal country has an alpha-3 mapping; v0.1.7 hint, UK alias, inclusive business-day, v0.1.16 null-valid_format/supported-list invariants, v0.1.17 human_page, v0.1.18 email-domain/numeric-country invariants, v0.1.19/v0.1.20 postal country-code invariants and short-disclaimer invariants).

Current result: **1351/1351 fixtures, 109/109 assertions**.

Fixtures were captured directly from the live endpoint with `tools/call` (see `scripts/build_fixtures.py`; raw probe files stay in the git-ignored `_probe/` folder). They cover:

- all 250 ISO alpha-2 codes for `country_facts`, `postal_format_validate` and `iban_format_validate`
- all 215 ITU calling codes for `phone_format_validate`
- valid, invalid, unsupported, malformed, over-length, missing-argument and edge-case inputs for every tool

To refresh after a server change: probe the live endpoint again, save JSONL into `_probe/`, run `python3 scripts/build_fixtures.py`, and update any changed tables in `assets/js/tools.js` + the visible reference tables in `index.html`.

### 2. Static compliance checks

```bash
node tests/check-static.js
```

Verifies: no AdSense/ads code or `ads.txt`, no `localStorage`/`sessionStorage`/cookie use in JS, no third-party resource loads, all required SEO/OG/Twitter meta, valid JSON-LD (`WebApplication` + 8-question `FAQPage`), existing files, PNG dimensions (1200×630), labelled inputs, skip link, MCP config docs, sitemap/robots/llms content.

### 3. Browser E2E (Puppeteer, local or live)

```bash
# local static server spun up inside the test
node tests/e2e.js

# or against the deployed site
BASE_URL=https://tlschs10038.github.io/global-format-web/ node tests/e2e.js
```

Runs at **1280×900** and **390×844** (plus a 320px overflow sanity check) and asserts:

- 0 console errors / page errors / failed requests
- 0 horizontal overflow on home, every tool panel, privacy page, 320px
- 0 interactive targets smaller than 32×32 px (links, buttons, inputs, summaries, tabs)
- initial IBAN sample result, each tool's Sample flow, invalid email path, identifier kind switching, business-days add mode (`2026-12-28`), postal `not_applicable`, country browse grid, search filter, MCP config tabs, privacy page statement.
- server `hint` / `warnings` text rendered in a visible Hint line (e.g. national phone → E.164 conversion hint, `add_days: 0` weekend warning, `valid_format: null` unsupported note) and hidden again for clean results.
- unsupported-country checks use the neutral (not-judged) icon instead of a failure mark.

Screenshots can be written with `SHOTS=/some/dir node tests/e2e.js`.

> In this workspace the bundled Chrome headless shell needs the sysroot libs:
> `LD_LIBRARY_PATH=/workspace/.tools/sysroot/usr/lib/x86_64-linux-gnu:/workspace/.tools/sysroot/lib/x86_64-linux-gnu NODE_PATH=/workspace/.tools/node_modules /workspace/.tools/node-v26.15.0-linux-x64/bin/node tests/e2e.js`

### Render the OG cover

```bash
node scripts/render-og.js   # writes assets/img/og-cover.png (1200×630)
```

## Deployment

GitHub Pages, branch `main`, root folder (`.nojekyll` is not required; there is no Jekyll content to skip). The repository is self-contained — no build step.

The connected GitHub token used in this workspace has push permission but no repository-administration or Pages API scope (`gh repo create` and `POST /repos/.../pages` return 403 `Resource not accessible by integration`). Creating the repository and enabling Pages were done once through the signed-in GitHub web UI:

1. **github.com/new** → owner `tlschs10038`, name `global-format-web`, Public → Create repository.
2. `git remote add origin https://github.com/tlschs10038/global-format-web.git && git push -u origin main`
3. **Settings → Pages** → Source: *Deploy from a branch* → Branch `main` / `/ (root)` → Save.
4. Wait for the build (about 45 seconds) and verify `https://tlschs10038.github.io/global-format-web/` returns 200.

If the token later has admin scope, the equivalent API call is `gh api -X POST repos/tlschs10038/global-format-web/pages -f 'source[branch]=main' -f 'source[path]=/'`.

## Design & privacy constraints

- **No ads / AdSense / `ads.txt`** — do not add ad code before an AdSense approval exists for this property.
- **No storage of user input** — no cookies, `localStorage`, `sessionStorage`, IndexedDB or URL parameters; tool inputs live only in memory while the tab is open.
- **No network calls while validating** — `tools.js` has zero `fetch`/`XMLHttpRequest` usage; fonts and styles are self-hosted.
- **Accessibility** — skip link, `id="main"`, labelled inputs, explicit button names, `aria-live` result summary, 32px+ touch targets, keyboard-navigable tabs and search (`/` focuses search, arrows move between tools).
- **Disclaimers** — every result states that validation is format/checksum only and never proves existence, issuance, ownership or usability. MCP results keep the server's own disclaimer text.

## License / attribution

Inter font is bundled under the SIL Open Font License (`assets/fonts/OFL.txt`). Country facts are compiled from public standards; this project is not affiliated with ISO, ITU, SWIFT or GS1.
