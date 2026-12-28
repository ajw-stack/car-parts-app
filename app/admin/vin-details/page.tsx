"use client";

import { useCallback, useEffect, useState } from "react";
import Header from "../../components/Header";
import Footer from "../../components/Footer";
import { supabase } from "../../lib/supabaseClient";
import { useIsAdmin } from "../../lib/auth/useIsAdmin";

type Extra = { label: string; value: string };
type Row = {
  vin: string; description: string | null; model_code: string | null; colour: string | null; paint_code: string | null;
  build_date: string | null; compliance_date: string | null; warranty_start: string | null; engine_number: string | null;
  extra: Extra[]; source: string | null; notes: string | null; updated_at: string;
};

const TEXT_FIELDS = [
  ["description", "Description (maker's wording)", "JAECOO J5 EV Summit FWD"],
  ["model_code", "Model code", "J5BEVEX+0C"],
  ["colour", "Colour", "Stormy Blue"],
  ["paint_code", "Paint code", ""],
  ["engine_number", "Engine number", ""],
] as const;
const MONTH_FIELDS = [
  ["build_date", "Build date"],
  ["compliance_date", "Compliance date"],
] as const;
const DATE_FIELDS = [["warranty_start", "Warranty start"]] as const;
const CSV_COLUMNS = ["vin", "description", "model_code", "colour", "paint_code", "build_date", "compliance_date", "warranty_start", "engine_number", "source", "notes"] as const;

const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;
const empty = (): Record<string, string> => Object.fromEntries([...CSV_COLUMNS].map((c) => [c, ""]));
const orNull = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

/** Parse a date written as YYYY-MM-DD, DD/MM/YYYY or "Fri, 02 Oct 2026". Returns ISO or null; throws on junk. */
function toIsoDate(v: string): string | null {
  const s = v.trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return s;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  m = s.replace(/^[A-Za-z]{3},?\s*/, "").match(/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})$/);
  if (m && months.includes(m[2].toLowerCase())) {
    return `${m[3]}-${String(months.indexOf(m[2].toLowerCase()) + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  throw new Error(`Date not understood: "${s}" (use YYYY-MM-DD or DD/MM/YYYY)`);
}

/** Build/compliance: a month (MM/YYYY or YYYY-MM, as on a build plate) or a full date. Never invents a day. */
function toMonthOrDate(v: string): string | null {
  const s = v.trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[2]}-${m[1].padStart(2, "0")}`;
  return toIsoDate(s);
}

/** Minimal CSV parser (quoted fields, commas, newlines inside quotes). */
function parseCsv(text: string): string[][] {
  const out: string[][] = []; let row: string[] = []; let cell = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = ""; if (row.some((x) => x.trim())) out.push(row); row = [];
    } else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim())) out.push(row);
  return out;
}

function toRecord(f: Record<string, string>, extra: Extra[]) {
  const vin = f.vin.trim().toUpperCase();
  if (!VIN_RE.test(vin)) throw new Error(`"${f.vin}" is not a valid 17-character VIN`);
  return {
    vin,
    description: orNull(f.description), model_code: orNull(f.model_code), colour: orNull(f.colour),
    paint_code: orNull(f.paint_code), engine_number: orNull(f.engine_number),
    build_date: toMonthOrDate(f.build_date ?? ""), compliance_date: toMonthOrDate(f.compliance_date ?? ""),
    warranty_start: toIsoDate(f.warranty_start ?? ""),
    extra: extra.filter((e) => e.label.trim() && e.value.trim()).map((e) => ({ label: e.label.trim(), value: e.value.trim() })),
    source: orNull(f.source), notes: orNull(f.notes),
    updated_at: new Date().toISOString(),
  };
}

/** Admin: "Additional VIN details" — precise facts saved for one exact VIN. Access enforced by RLS (admin only). */
export default function VinDetailsAdmin() {
  const admin = useIsAdmin();
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<Record<string, string>>(empty());
  const [extra, setExtra] = useState<Extra[]>([]);
  const [editing, setEditing] = useState(false);
  const [csv, setCsv] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    let q = supabase.from("vin_details").select("*").order("updated_at", { ascending: false }).limit(300);
    const s = search.trim().toUpperCase().replace(/[^A-Z0-9 +\-]/g, "");
    if (s) q = q.or(`vin.ilike.%${s}%,description.ilike.%${s}%,model_code.ilike.%${s}%`);
    const { data, error } = await q;
    if (error) setError(error.message); else setRows((data ?? []) as Row[]);
  }, [search]);
  useEffect(() => { if (admin) load(); }, [admin, load]);

  const reset = () => { setForm(empty()); setExtra([]); setEditing(false); };

  const save = async () => {
    setError(null); setMsg(null);
    try {
      const rec = toRecord(form, extra);
      const { data: { session } } = await supabase.auth.getSession();
      const { error } = await supabase.from("vin_details")
        .upsert(editing ? rec : { ...rec, created_by: session?.user.id ?? null }, { onConflict: "vin" });
      if (error) throw new Error(error.message);
      setMsg(`Saved ${rec.vin}.`); reset(); load();
    } catch (e) { setError((e as Error).message); }
  };

  const edit = (r: Row) => {
    setForm({
      vin: r.vin, description: r.description ?? "", model_code: r.model_code ?? "", colour: r.colour ?? "",
      paint_code: r.paint_code ?? "", build_date: r.build_date ?? "", compliance_date: r.compliance_date ?? "",
      warranty_start: r.warranty_start ?? "", engine_number: r.engine_number ?? "", source: r.source ?? "", notes: r.notes ?? "",
    });
    setExtra(r.extra ?? []); setEditing(true); setMsg(null); setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const remove = async (vin: string) => {
    if (!window.confirm(`Delete the saved details for ${vin}? This cannot be undone.`)) return;
    const { error } = await supabase.from("vin_details").delete().eq("vin", vin);
    if (error) setError(error.message); else { setMsg(`Deleted ${vin}.`); load(); }
  };

  const importCsv = async () => {
    setError(null); setMsg(null);
    try {
      const table = parseCsv(csv);
      if (table.length < 2) throw new Error("Paste a header row and at least one data row.");
      const head = table[0].map((h) => h.trim().toLowerCase());
      if (!head.includes("vin")) throw new Error("The header row needs a 'vin' column.");
      const unknown = head.filter((h) => h && !(CSV_COLUMNS as readonly string[]).includes(h));
      if (unknown.length) throw new Error(`Unknown column(s): ${unknown.join(", ")}. Allowed: ${CSV_COLUMNS.join(", ")}`);
      const recs = table.slice(1).map((cells, i) => {
        const f = empty();
        head.forEach((h, j) => { if (h) f[h] = cells[j] ?? ""; });
        try { return toRecord(f, []); } catch (e) { throw new Error(`Row ${i + 2}: ${(e as Error).message}`); }
      });
      const vins = recs.map((r) => r.vin);
      if (new Set(vins).size !== vins.length) throw new Error("The same VIN appears more than once in the paste.");
      // Keep any "other details" already saved on those VINs (CSV has no column for them).
      const { data: existing } = await supabase.from("vin_details").select("vin, extra").in("vin", vins);
      const keep = new Map((existing ?? []).map((e: { vin: string; extra: Extra[] }) => [e.vin, e.extra]));
      const { error } = await supabase.from("vin_details")
        .upsert(recs.map((r) => ({ ...r, extra: keep.get(r.vin) ?? [] })), { onConflict: "vin" });
      if (error) throw new Error(error.message);
      setMsg(`Imported ${recs.length} VIN${recs.length === 1 ? "" : "s"} (existing records for the same VIN were updated).`);
      setCsv(""); load();
    } catch (e) { setError((e as Error).message); }
  };

  const input = "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-[#CC0000] focus:outline-none";

  return (
    <>
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#111827]">Additional VIN details</h1>
          <p className="text-sm text-gray-500 mt-1">
            Precise details saved for one exact VIN. When that VIN is decoded, these show under the decoder&apos;s result.
            Every field except the VIN is optional. Vehicle facts only, never owner details.
          </p>
        </div>
        {admin === false && <p className="text-sm text-gray-500">Admins only.</p>}
        {admin && (
          <>
            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            {msg && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">{msg}</p>}

            <section className="rounded-xl border border-gray-200 p-5 space-y-3">
              <h2 className="font-semibold text-[#111827]">{editing ? `Edit ${form.vin}` : "Add a VIN"}</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs text-gray-500 sm:col-span-2">VIN
                  <input value={form.vin} disabled={editing} maxLength={17}
                    onChange={(e) => setForm({ ...form, vin: e.target.value.toUpperCase() })}
                    className={`${input} font-mono tracking-wider`} placeholder="LVUGTBAD0TDL99020" />
                </label>
                {TEXT_FIELDS.map(([k, label, ph]) => (
                  <label key={k} className="text-xs text-gray-500">{label}
                    <input value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} className={input} placeholder={ph} />
                  </label>
                ))}
                {MONTH_FIELDS.map(([k, label]) => (
                  <label key={k} className="text-xs text-gray-500">{label}
                    <input value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} className={input} placeholder="MM/YYYY or DD/MM/YYYY" />
                  </label>
                ))}
                {DATE_FIELDS.map(([k, label]) => (
                  <label key={k} className="text-xs text-gray-500">{label}
                    <input type="date" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} className={input} />
                  </label>
                ))}
              </div>

              <div className="space-y-2">
                <p className="text-xs text-gray-500">Other precise details (label and value), shown as extra rows</p>
                {extra.map((e, i) => (
                  <div key={i} className="flex gap-2">
                    <input value={e.label} placeholder="Label (e.g. Trim colour)" className={input}
                      onChange={(ev) => setExtra(extra.map((x, j) => (j === i ? { ...x, label: ev.target.value } : x)))} />
                    <input value={e.value} placeholder="Value" className={input}
                      onChange={(ev) => setExtra(extra.map((x, j) => (j === i ? { ...x, value: ev.target.value } : x)))} />
                    <button onClick={() => setExtra(extra.filter((_, j) => j !== i))} className="shrink-0 text-xs text-gray-400 hover:text-red-600">Remove</button>
                  </div>
                ))}
                <button onClick={() => setExtra([...extra, { label: "", value: "" }])} className="text-xs font-semibold text-[#CC0000]">+ Add another detail</button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs text-gray-500">Source (admin only, not shown to customers)
                  <input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} className={input} placeholder="e.g. warranty record" />
                </label>
                <label className="text-xs text-gray-500">Notes (admin only)
                  <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={input} />
                </label>
              </div>

              <div className="flex gap-2">
                <button onClick={save} className="rounded-lg bg-[#CC0000] px-4 py-2 text-sm font-semibold text-white">{editing ? "Save changes" : "Save"}</button>
                {editing && <button onClick={reset} className="rounded-lg border border-gray-200 px-4 py-2 text-sm">Cancel</button>}
              </div>
            </section>

            <section className="rounded-xl border border-gray-200 p-5 space-y-3">
              <h2 className="font-semibold text-[#111827]">Import from CSV</h2>
              <p className="text-xs text-gray-500">
                Paste rows with a header line. Columns (any order, only <span className="font-mono">vin</span> required):{" "}
                <span className="font-mono">{CSV_COLUMNS.join(", ")}</span>. Dates as YYYY-MM-DD or DD/MM/YYYY.
                A VIN already saved is updated with the pasted values.
              </p>
              <textarea value={csv} onChange={(e) => setCsv(e.target.value)} rows={5} className={`${input} font-mono text-xs`}
                placeholder={"vin,description,model_code,colour,warranty_start\nLVUGTBAD0TDL99020,JAECOO J5 EV Summit FWD,J5BEVEX+0C,Stormy Blue,02/10/2026"} />
              <button onClick={importCsv} disabled={!csv.trim()} className="rounded-lg border border-[#CC0000] px-4 py-2 text-sm font-semibold text-[#CC0000] disabled:opacity-40">Import</button>
            </section>

            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search VIN, description or model code" className={input} />
              </div>
              {rows.length === 0 && <p className="text-sm text-gray-500">No saved VINs yet.</p>}
              <ul className="space-y-2">
                {rows.map((r) => (
                  <li key={r.vin} className="rounded-xl border border-gray-200 p-4 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold tracking-wider">{r.vin}</span>
                      <span className="flex gap-3 text-xs">
                        <button onClick={() => edit(r)} className="font-semibold text-[#CC0000]">Edit</button>
                        <button onClick={() => remove(r.vin)} className="text-gray-400 hover:text-red-600">Delete</button>
                      </span>
                    </div>
                    <p className="mt-1 text-gray-600">
                      {[r.description, r.model_code, r.colour, r.warranty_start && `warranty ${r.warranty_start}`, r.build_date && `built ${r.build_date}`]
                        .filter(Boolean).join(" · ") || "—"}
                      {r.extra?.length ? ` · +${r.extra.length} other` : ""}
                    </p>
                    {r.source && <p className="text-xs text-gray-400 mt-1">Source: {r.source}</p>}
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
