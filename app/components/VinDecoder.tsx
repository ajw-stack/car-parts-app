"use client";

import { useState, useTransition } from "react";
import type { DecodedVehicle, DecodeResult, VinDetails } from "../lib/vin/types";
import type { VinBreakdown } from "../lib/vin/engine";
import { supabase } from "../lib/supabaseClient";
import { COMING_SOON, PLAN } from "../lib/billing/config";
import { useGated } from "../lib/auth/useIsAdmin";
import VinFeedback from "./VinFeedback";

interface Props {
  enableSave?: boolean;
  onSaved?: (vehicle: DecodedVehicle, nickname?: string) => void | Promise<void>;
}

type GateReason = "not_signed_in" | "no_subscription" | "subscription_inactive" | "trial_limit" | "daily_limit" | "monthly_limit";
type GatedResult = DecodeResult & { billing?: { reason: GateReason; status: string } };

export default function VinDecoder({ enableSave = false, onSaved }: Props) {
  const [vin, setVin] = useState("");
  const [vehicle, setVehicle] = useState<DecodedVehicle | null>(null);
  const [breakdown, setBreakdown] = useState<VinBreakdown | null>(null);
  const [additional, setAdditional] = useState<VinDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gate, setGate] = useState<GateReason | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [nickname, setNickname] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [decoding, startDecode] = useTransition();
  const [upgrading, setUpgrading] = useState(false);
  const gated = useGated(COMING_SOON);

  const handleDecode = () => {
    setError(null);
    setGate(null);
    setWarning(null);
    setVehicle(null);
    setBreakdown(null);
    setAdditional(null);
    setSaved(false);
    startDecode(async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: HeadersInit = session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
      const res = await fetch(`/api/vin/decode?vin=${encodeURIComponent(vin)}`, { headers });
      const data = (await res.json()) as GatedResult;
      if (data.breakdown?.valid) setBreakdown(data.breakdown);
      if (data.additional) setAdditional(data.additional);
      if (!data.ok || !data.vehicle) {
        if (data.billing?.reason) setGate(data.billing.reason);
        setError(data.error ?? "Decode failed.");
        return;
      }
      if (data.vehicle.rawErrors) setWarning(data.vehicle.rawErrors);
      setVehicle(data.vehicle);
    });
  };

  // End the trial early: charge the first month now, then decode again with the full allowance.
  const handleStartNow = async () => {
    setUpgrading(true);
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch("/api/billing/start-now", { method: "POST", headers: { Authorization: `Bearer ${session?.access_token ?? ""}` } });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    setUpgrading(false);
    if (!res.ok || !data.ok) { setError(data.error ?? "Could not start the subscription."); setGate(null); return; }
    handleDecode();
  };

  const handleSave = async () => {
    if (!vehicle || !onSaved) return;
    setSaving(true);
    try {
      await onSaved(vehicle, nickname || undefined);
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Input row */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1.5">
          VIN
        </label>
        <div className="flex gap-2">
          <input
            value={vin}
            onChange={(e) => setVin(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && vin.length === 17 && handleDecode()}
            placeholder="17-character VIN"
            maxLength={17}
            spellCheck={false}
            autoComplete="off"
            className="flex-1 rounded-xl border border-gray-200 bg-white px-4 py-3 font-mono tracking-widest text-sm text-[#111827] uppercase placeholder:font-sans placeholder:tracking-normal placeholder:text-gray-400 focus:border-[#CC0000] focus:outline-none"
          />
          <button
            onClick={handleDecode}
            disabled={decoding || vin.length !== 17}
            className="rounded-xl bg-[#CC0000] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#aa0000] disabled:opacity-40"
          >
            {decoding ? "Decoding…" : "Decode"}
          </button>
        </div>
        <p className="mt-1 text-xs text-gray-400">{vin.length}/17 — I, O, Q not valid</p>
      </div>

      {/* Warning */}
      {warning && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          {warning}
        </div>
      )}

      {/* Error / subscription gate */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 space-y-2">
          <p>{error}</p>
          {gate === "not_signed_in" && (
            <p>
              <a href={`/login?next=${encodeURIComponent("/decode")}`} className="font-semibold underline">Sign in</a>
              {" or "}
              <a href="/signup" className="font-semibold underline">create an account</a>
            </p>
          )}
          {(gate === "no_subscription" || gate === "subscription_inactive") && (
            <p><a href="/pricing" className="font-semibold underline">See the plan and start your trial</a></p>
          )}
          {gate === "trial_limit" && (
            <div className="pt-1 space-y-2">
              <button
                onClick={handleStartNow}
                disabled={upgrading}
                className="rounded-lg bg-[#02070d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1c2750] disabled:opacity-40 transition-colors"
              >
                {upgrading ? "Starting…" : `Start my subscription now (${PLAN.priceLabel})`}
              </button>
              <p className="text-xs text-red-700/80">
                Ends your trial today: {PLAN.priceLabel} is charged to your card now and your {PLAN.monthlyDecodes} decodes a month start straight away.
              </p>
            </div>
          )}
          {(gate === "trial_limit" || gate === "daily_limit" || gate === "monthly_limit") && (
            <p><a href="/account" className="font-semibold underline">View your account</a></p>
          )}
        </div>
      )}

      {/* Result */}
      {vehicle && (
        <div className="rounded-xl border border-gray-200 overflow-hidden">
          {/* Header */}
          <div className="bg-[#02070d] px-5 py-4 flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">
                {[vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" ")}
              </h3>
              {vehicle.trim && <p className="text-sm text-white/60 mt-0.5">{vehicle.trim}</p>}
            </div>
          </div>

          {/* Fields grid */}
          <div className="grid grid-cols-2 gap-px bg-gray-100">
            <Field label="Model/Series"  value={vehicle.modelSeries} />
            <Field label="Trim Level"     value={vehicle.trimLevel} />
            <Field label="Assembly Plant" value={vehicle.assemblyPlant} />
            <Field label="Body"         value={vehicle.bodyClass} />
            <Field label="Engine"       value={engineLabel(vehicle)} />
            <Field label="Fuel"         value={vehicle.fuelType} />
            <Field label="Drive"        value={vehicle.driveType} />
            <Field label="Transmission" value={vehicle.transmission} />
            <Field label="Country"      value={toTitleCase(vehicle.plantCountry ?? vehicle.countryOfManufacture)} />
          </div>

          {/* Save to garage */}
          {enableSave && (
            <div className="px-5 py-4 border-t border-gray-100 flex flex-col sm:flex-row gap-2">
              <input
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Nickname (e.g. Daily ute)"
                className="flex-1 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm focus:border-[#CC0000] focus:outline-none"
              />
              <button
                onClick={handleSave}
                disabled={saving || saved}
                className="shrink-0 rounded-xl border border-[#CC0000] px-5 py-2.5 text-sm font-semibold text-[#CC0000] hover:bg-[#CC0000] hover:text-white transition-colors disabled:opacity-50"
              >
                {saved ? "Saved ✓" : saving ? "Saving…" : "Save to My Garage"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Saved precise details for this exact VIN */}
      {additional && !gate && <AdditionalVinDetails details={additional} />}

      {/* Position-by-position breakdown */}
      {breakdown && <BreakdownTable breakdown={breakdown} />}

      {/* User report: wrong or incomplete decode (only once a decode was attempted and not blocked by billing) */}
      {(vehicle || breakdown) && !gate && <VinFeedback key={breakdown?.vin ?? vehicle?.vin} vin={breakdown?.vin ?? vin} />}

      {/* Find Parts CTA (parts catalogue is not public yet) */}
      {vehicle && gated && (
        <div className="rounded-xl bg-[#02070d] px-6 py-4">
          <p className="font-semibold text-white text-sm">Parts matching is coming soon</p>
          <p className="text-xs text-white/50 mt-0.5">
            The Elroco parts catalogue for this vehicle will open here when the full site launches.
          </p>
        </div>
      )}
      {vehicle && !gated && (
        <a
          href={`/?q=${encodeURIComponent([vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" "))}`}
          className="block rounded-xl bg-[#02070d] px-6 py-4 flex items-center justify-between gap-4"
        >
          <div>
            <p className="font-semibold text-white text-sm">Find compatible parts</p>
            <p className="text-xs text-white/50 mt-0.5">
              {[vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" ")}
            </p>
          </div>
          <span className="shrink-0 text-[#CC0000] font-semibold text-sm">Search Parts →</span>
        </a>
      )}
    </div>
  );
}

function toTitleCase(s: string | null): string | null {
  if (!s) return null;
  return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

function engineLabel(v: DecodedVehicle): string | null {
  return [
    v.engineDisplacementL && `${parseFloat(v.engineDisplacementL).toFixed(1)}L`,
    v.engineCylinders && `${v.engineCylinders}-cyl`,
  ].filter(Boolean).join(" ") || null;
}

function Field({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="bg-white px-5 py-3">
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-[#111827]">{value}</dd>
    </div>
  );
}

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const ym = iso.match(/^(\d{4})-(\d{2})$/); // month only, as on a build plate
  if (ym) return new Date(Number(ym[1]), Number(ym[2]) - 1, 1).toLocaleDateString("en-AU", { month: "short", year: "numeric" });
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-AU", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
}

function AdditionalVinDetails({ details }: { details: VinDetails }) {
  const rows: [string, string | null][] = [
    ["Description", details.description],
    ["Model Code", details.modelCode],
    ["Colour", details.colour],
    ["Paint Code", details.paintCode],
    ["Build Date", formatDate(details.buildDate)],
    ["Compliance Date", formatDate(details.complianceDate)],
    ["Warranty Start", formatDate(details.warrantyStart)],
    ["Engine Number", details.engineNumber],
    ...details.extra.map((e): [string, string] => [e.label, e.value]),
  ];
  return (
    <div className="rounded-xl border border-gray-200 overflow-hidden">
      <div className="bg-[#02070d] px-5 py-3">
        <h3 className="text-sm font-bold text-white">Additional VIN details</h3>
        <p className="text-xs text-white/50 mt-0.5">Details we hold on record for this exact VIN.</p>
      </div>
      <div className="grid grid-cols-2 gap-px bg-gray-100">
        {rows.map(([label, value]) => <Field key={label} label={label} value={value} />)}
      </div>
    </div>
  );
}

function BreakdownTable({ breakdown }: { breakdown: VinBreakdown }) {
  return (
    <div className="rounded-xl border border-gray-200 overflow-hidden">
      <div className="bg-gray-50 px-5 py-3 border-b border-gray-100">
        <h4 className="text-sm font-semibold text-[#111827]">How this VIN decodes</h4>
        <p className="mt-1 font-mono text-sm tracking-widest text-gray-500 break-all">{breakdown.vin}</p>
      </div>
      <ol className="divide-y divide-gray-100">
        {breakdown.segments.map((s, i) => (
          <li key={i} className="px-5 py-3 flex gap-3">
            <span className="shrink-0 w-14 text-[11px] font-semibold uppercase tracking-wider text-gray-400 pt-0.5">
              {s.from === s.to ? `Pos ${s.from}` : `${s.from}–${s.to}`}
            </span>
            <span className="shrink-0 w-16 font-mono text-sm font-semibold text-[#111827] break-all">{s.chars}</span>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-gray-500">{s.label}</p>
              <p className={`text-sm ${s.value ? "font-medium text-[#111827]" : "text-gray-400"}`}>
                {s.value ?? (s.status === "filler" ? "Filler" : "Not decoded")}
              </p>
              {s.note && <p className="mt-0.5 text-xs text-gray-400">{s.note}</p>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
