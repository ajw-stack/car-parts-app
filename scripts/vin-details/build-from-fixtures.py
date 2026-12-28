"""Draft "Additional VIN details" records from VINs we already hold (scripts/vin/fixtures.json).
USER RULE 2026-12-28: only details DIRECT FROM THE MANUFACTURER, or given by the user.
Sale/auction/dealer listings are NOT used (they often list wrong details as fact).
  LOADED: recall number(s) - the VIN is on that recall's VIN list (the list is the maker's, published on
          vehiclerecalls.gov.au).
  HELD for a user ruling: RAV model code / type approval / power (government register, entered by the
          approval holder - maker or importer). Written to draft-rav-held.json, not loaded.
"""
import json, re, csv, os
FIX = "scripts/vin/fixtures.json"
OUT_CSV = os.path.expanduser("~/Desktop/Elroco/Additional VIN details - draft.csv")

def g(p, s):
    m = re.search(p, s)
    return m.group(1).strip() if m else None

rows, rav_held = [], []
for x in json.load(open(FIX, encoding="utf-8")):
    s = x["source"]
    recalls = sorted({"REC-" + r for r in re.findall(r"(?i)rec-?(\d{6})", s)})
    if recalls and "vehiclerecalls.gov.au" in s:
        urls = sorted(set(u for u in re.findall(r"https?://[^\s,;)\]']+", s) if "vehiclerecalls.gov.au" in u))
        rows.append({"vin": x["vin"], "extra": [{"label": "Recall", "value": ", ".join(recalls)}],
                     "source": " ; ".join(urls), "notes": "Maker recall VIN list (vehiclerecalls.gov.au); imported 2026-12-28"})
    if "rover.infrastructure.gov.au" in s:
        t = s[s.find("RAV"):] if "RAV" in s else s
        e = [(k, v) for k, v in (("RAV model code", g(r"\bmodel\s+([A-Z0-9]{2,})\b", t)), ("Vehicle type approval", g(r"(VTA-\d+)", t)),
             ("Build month (RAV)", g(r"\bbuild\s+(\d{1,2}/\d{4})", t)), ("Power (RAV)", (g(r"VTA-\d+[^)]*?\b(\d{2,4}) kW", t) or "") and g(r"VTA-\d+[^)]*?\b(\d{2,4}) kW", t) + " kW")) if v]
        if e: rav_held.append({"vin": x["vin"], "facts": dict(e), "source": g(r"(https://www\.rover\.infrastructure\.gov\.au\S+)", s)})

json.dump(rows, open("scripts/vin-details/draft.json", "w", encoding="utf-8"), indent=1, ensure_ascii=False)
json.dump(rav_held, open("scripts/vin-details/draft-rav-held.json", "w", encoding="utf-8"), indent=1, ensure_ascii=False)
with open(OUT_CSV, "w", newline="", encoding="utf-8-sig") as f:
    w = csv.writer(f); w.writerow(["vin", "status", "detail", "source"])
    for r in rows: w.writerow([r["vin"], "Ready (maker recall list)", "Recall " + r["extra"][0]["value"], r["source"]])
    for r in rav_held: w.writerow([r["vin"], "HELD - RAV, needs your ruling", "; ".join(f"{k}: {v}" for k, v in r["facts"].items()), r["source"]])
print(len(rows), "recall records ready;", len(rav_held), "RAV records held")
