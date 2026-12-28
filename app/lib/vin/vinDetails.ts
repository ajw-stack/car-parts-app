import { supabaseAdmin } from "../billing/entitlement";
import type { VinDetails } from "./types";

type Row = {
  description: string | null; model_code: string | null; colour: string | null; paint_code: string | null;
  build_date: string | null; compliance_date: string | null; warranty_start: string | null;
  engine_number: string | null; extra: unknown;
};

/**
 * Server only. Looks up "Additional VIN details" saved for this exact VIN.
 * Returns undefined when nothing is saved (or nothing in the record has a value).
 * Admin-only fields (source, notes) are never returned.
 */
export async function getVinDetails(vin: string): Promise<VinDetails | undefined> {
  // Must never affect the decoder: any error, missing table or slow reply simply means "no extra details".
  try {
    return await Promise.race([lookup(vin), new Promise<undefined>((r) => setTimeout(() => r(undefined), 1500))]);
  } catch {
    return undefined;
  }
}

async function lookup(vin: string): Promise<VinDetails | undefined> {
  const { data, error } = await supabaseAdmin
    .from("vin_details")
    .select("description, model_code, colour, paint_code, build_date, compliance_date, warranty_start, engine_number, extra")
    .eq("vin", vin)
    .maybeSingle<Row>();
  if (error || !data) return undefined;

  const extra = Array.isArray(data.extra)
    ? data.extra
        .filter((e): e is { label: unknown; value: unknown } => !!e && typeof e === "object")
        .map((e) => ({ label: String(e.label ?? "").trim(), value: String(e.value ?? "").trim() }))
        .filter((e) => e.label && e.value)
    : [];

  const d: VinDetails = {
    description: data.description,
    modelCode: data.model_code,
    colour: data.colour,
    paintCode: data.paint_code,
    buildDate: data.build_date,
    complianceDate: data.compliance_date,
    warrantyStart: data.warranty_start,
    engineNumber: data.engine_number,
    extra,
  };
  const hasAny = extra.length > 0 || Object.entries(d).some(([k, v]) => k !== "extra" && v != null && String(v).trim() !== "");
  return hasAny ? d : undefined;
}
