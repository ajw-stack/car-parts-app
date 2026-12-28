import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "../../../lib/supabaseServer";
import { decodeVin, vehicleFromBreakdown } from "../../../lib/vinDecoder";
import { decodeVinPositions } from "../../../lib/vin/engine";
import { vinFingerprint } from "../../../lib/vinFingerprint";
import type { DecodeResult } from "../../../lib/vin/types";
import { getUserFromRequest, getBillingStatus, reasonMessage, recordDecode } from "../../../lib/billing/entitlement";
import { getVinDetails } from "../../../lib/vin/vinDetails";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const vin = req.nextUrl.searchParams.get("vin")?.trim().toUpperCase();
  if (!vin || vin.length !== 17) {
    return NextResponse.json<DecodeResult>({ ok: false, error: "A valid 17-character VIN is required." }, { status: 400 });
  }

  // Subscription gate: signed in, subscription active or trialing, and under the usage limits.
  const user = await getUserFromRequest(req);
  const billing = await getBillingStatus(user);
  if (!billing.entitled || !user) {
    const status = billing.reason === "not_signed_in" ? 401
      : billing.reason === "no_subscription" || billing.reason === "subscription_inactive" ? 402
      : 429;
    return NextResponse.json(
      { ok: false, error: reasonMessage(billing), billing: { reason: billing.reason, status: billing.status } },
      { status },
    );
  }

  const fp = vinFingerprint(vin);

  // "Additional VIN details" saved for this exact VIN (looked up alongside the decode).
  const additionalP = getVinDetails(vin);

  // Cache read
  const { data: cached } = await supabaseServer
    .from("vehicle_patterns")
    .select("raw_json, hit_count")
    .eq("fingerprint", fp)
    .maybeSingle();

  // The position breakdown is local and instant, so it is always recomputed (the cache
  // is keyed on positions 1–8 + 10 and cannot hold a VIN-specific serial).
  const breakdown = decodeVinPositions(vin);

  if (cached?.raw_json) {
    supabaseServer
      .from("vehicle_patterns")
      .update({ hit_count: (cached.hit_count ?? 1) + 1, updated_at: new Date().toISOString() })
      .eq("fingerprint", fp)
      .then(() => {});

    // Local rules win over whatever the cached vPIC-era record says.
    const local = vehicleFromBreakdown(breakdown);
    const merged = { ...cached.raw_json, ...Object.fromEntries(Object.entries(local).filter(([, v]) => v != null)), vin };
    const additional = await additionalP;
    await recordDecode(user.id, vin);
    return NextResponse.json<DecodeResult>({ ok: true, vehicle: merged, breakdown, additional });
  }

  // Cache miss — decode via NHTSA
  const result = await decodeVin(vin);
  const additional = await additionalP;
  if (!result.ok || !result.vehicle) {
    // The decoder could not place this VIN, but saved details are still worth showing.
    if (additional) await recordDecode(user.id, vin);
    return NextResponse.json<DecodeResult>({ ok: false, error: result.error, breakdown: result.breakdown, additional }, { status: 422 });
  }

  // Store in patterns cache (fire-and-forget)
  supabaseServer
    .from("vehicle_patterns")
    .upsert(
      { fingerprint: fp, vin_sample: vin, make: result.vehicle.make, model: result.vehicle.model, year: result.vehicle.year ? String(result.vehicle.year) : null, raw_json: result.vehicle },
      { onConflict: "fingerprint" },
    )
    .then(() => {});

  await recordDecode(user.id, vin);
  return NextResponse.json<DecodeResult>({ ...result, additional });
}
