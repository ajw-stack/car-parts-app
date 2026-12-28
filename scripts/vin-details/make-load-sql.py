"""Write scripts/vin-details/load.sql from draft.json + manual.json. Existing records are never overwritten (ON CONFLICT DO NOTHING)."""
import json
cols = ["vin","description","model_code","colour","paint_code","build_date","compliance_date","warranty_start","engine_number","extra","source","notes"]
rows = json.load(open("scripts/vin-details/manual.json",encoding="utf-8")) + json.load(open("scripts/vin-details/draft.json",encoding="utf-8"))
def q(v):
    if v is None: return "null"
    if isinstance(v, list): return "'" + json.dumps(v, ensure_ascii=False).replace("'", "''") + "'::jsonb"
    return "'" + str(v).replace("'", "''") + "'"
vals = ",\n".join("(" + ", ".join(q(r.get(c, [] if c == "extra" else None)) for c in cols) + ")" for r in rows)
open("scripts/vin-details/load.sql","w",encoding="utf-8").write(
  f"-- Additional VIN details: {len(rows)} records. Run AFTER supabase/migrations/006_vin_details.sql.\n"
  f"insert into public.vin_details ({', '.join(cols)}) values\n{vals}\non conflict (vin) do nothing;\n")
print(len(rows), "records ->", "scripts/vin-details/load.sql")
