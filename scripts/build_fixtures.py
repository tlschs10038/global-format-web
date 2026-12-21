#!/usr/bin/env python3
"""Consolidate raw live-probe JSONL files into tests/fixtures/live-cases.json.

Raw probes live in ../_probe (not committed). Each fixture case is either:
  {"name", "arguments", "kind": "ok", "expected": <structuredContent>}
  {"name", "arguments", "kind": "error", "expected": "<isError text>"}
Run from the site root:  python3 scripts/build_fixtures.py
"""
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROBE = os.path.join(ROOT, "_probe")
OUT = os.path.join(ROOT, "tests", "fixtures", "live-cases.json")


def normalize(out):
    if isinstance(out, dict) and out.get("_isError"):
        return ("error", out["text"])
    if isinstance(out, dict) and "result" in out and out["result"].get("isError"):
        return ("error", out["result"]["content"][0]["text"])
    if isinstance(out, dict) and "result" in out and "structuredContent" in out["result"]:
        return ("ok", out["result"]["structuredContent"])
    if isinstance(out, dict) and out.get("_rpcError"):
        return ("rpcerr", out["_rpcError"])
    return ("ok", out)


def main():
    rows = []
    for fn in sorted(glob.glob(os.path.join(PROBE, "*.jsonl"))):
        base = os.path.basename(fn)
        for line in open(fn, encoding="utf-8"):
            line = line.strip()
            if not line:
                continue
            r = json.loads(line)
            if "name" in r:
                name, args, out = r["name"], r["arguments"], r["out"]
            elif base == "out_cf_all.jsonl":
                name, args, out = "country_facts", {"country_code": r["in"]}, r["out"]
            elif base == "out_postal_all.jsonl":
                name, args, out = (
                    "postal_format_validate",
                    {"country_code": r["in"], "postal_code": "12345"},
                    r["out"],
                )
            elif base == "out_iban_all.jsonl":
                name, args, out = (
                    "iban_format_validate",
                    {"iban": r["in"] + "89370400440532013000"},
                    r["out"],
                )
            elif base == "out_phone_codes.jsonl":
                name, args, out = (
                    "phone_format_validate",
                    {"phone": "+" + r["in"] + "1234567"},
                    r["out"],
                )
            else:
                continue
            kind, val = normalize(out)
            if kind == "rpcerr":
                continue
            rows.append({"name": name, "arguments": args, "kind": kind, "expected": val})

    seen = {}
    for r in rows:
        key = (r["name"], json.dumps(r["arguments"], sort_keys=True, ensure_ascii=False))
        seen[key] = r
    rows = sorted(
        seen.values(),
        key=lambda r: (r["name"], json.dumps(r["arguments"], sort_keys=True, ensure_ascii=False)),
    )
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False, separators=(",", ":"))
    counts = {}
    for r in rows:
        c = counts.setdefault(r["name"], [0, 0])
        c[0] += 1
        if r["kind"] == "error":
            c[1] += 1
    print("wrote", OUT, len(rows), "cases")
    for k in sorted(counts):
        print(" ", k, counts[k][0], "(errors", counts[k][1], ")")


if __name__ == "__main__":
    sys.exit(main())
