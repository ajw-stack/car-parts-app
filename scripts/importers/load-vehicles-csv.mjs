// Load the master catalogue CSV into public.vehicles (first load into an EMPTY table).
// Usage:  node scripts/importers/load-vehicles-csv.mjs "<csv path>"          (dry run: validate only)
//         node scripts/importers/load-vehicles-csv.mjs "<csv path>" --write  (insert)
// Reads NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY from .env.local (never printed).
// Needs migration 005 applied first. Refuses to run if the table already has rows.
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const [csvPath, flag] = process.argv.slice(2);
const WRITE = flag === "--write";
if (!csvPath) { console.error("CSV path required"); process.exit(1); }

for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

// --- RFC4180 CSV parser (handles quoted commas, quotes and newlines) ---
function parseCsv(text) {
  text = text.replace(/^﻿/, "");
  const rows = []; let row = []; let field = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => !(r.length === 1 && r[0] === ""));
}

const INT = ["month_from", "year_from", "month_to", "year_to", "doors", "engine_valves", "carb_count", "transmission_speed"];
const NUM = ["engine_litres", "battery_kwh", "engine_kw", "front_motor_kw", "rear_motor_kw"];
const NULLISH = new Set(["", "N/A"]);

const [header, ...data] = parseCsv(fs.readFileSync(csvPath, "utf8"));
const problems = [];
const records = data.map((cells, n) => {
  if (cells.length !== header.length) problems.push(`line ${n + 2}: ${cells.length} cells, expected ${header.length}`);
  const r = {};
  header.forEach((h, i) => {
    const raw = (cells[i] ?? "").trim();
    if (h === "created_at") { if (raw) r.created_at = raw; return; }
    if (INT.includes(h)) {
      if (NULLISH.has(raw)) r[h] = null;
      else if (/^-?\d+$/.test(raw)) r[h] = Number(raw);
      else { problems.push(`line ${n + 2}: ${h}="${raw}" not an integer`); r[h] = null; }
    } else if (NUM.includes(h)) {
      if (NULLISH.has(raw)) r[h] = null;
      else if (/^-?\d+(\.\d+)?$/.test(raw)) r[h] = Number(raw);
      else { problems.push(`line ${n + 2}: ${h}="${raw}" not a number`); r[h] = null; }
    } else if (h === "specs") {
      if (NULLISH.has(raw)) r.specs = null;
      else { try { r.specs = JSON.parse(raw); } catch { r.specs = raw; } } // plain text kept as a JSON string
    } else if (h === "image_urls") {
      if (NULLISH.has(raw)) r.image_urls = null;
      else { try { r.image_urls = JSON.parse(raw); } catch { problems.push(`line ${n + 2}: image_urls not JSON`); r.image_urls = null; } }
    } else {
      r[h] = raw === "" ? null : raw; // text columns keep "N/A" as written
    }
  });
  if (!r.make || !r.model) problems.push(`line ${n + 2}: missing make/model`);
  return r;
});

console.log(`rows parsed: ${records.length}, columns: ${header.length}`);
console.log(`problems: ${problems.length}`);
problems.slice(0, 20).forEach(p => console.log("  " + p));
if (problems.length) process.exit(1);
if (!WRITE) { console.log("dry run OK (add --write to insert)"); process.exit(0); }

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { count, error: cErr } = await sb.from("vehicles").select("id", { count: "exact", head: true });
if (cErr) { console.error("count failed:", cErr.message); process.exit(1); }
if (count !== 0) { console.error(`vehicles already has ${count} rows - refusing (first-load script only)`); process.exit(1); }

const BATCH = 500;
for (let i = 0; i < records.length; i += BATCH) {
  const { error } = await sb.from("vehicles").insert(records.slice(i, i + BATCH));
  if (error) { console.error(`batch at row ${i}: ${error.message}`); process.exit(1); }
  process.stdout.write(`\rinserted ${Math.min(i + BATCH, records.length)} / ${records.length}`);
}
const { count: after } = await sb.from("vehicles").select("id", { count: "exact", head: true });
console.log(`\nvehicles now: ${after}`);
