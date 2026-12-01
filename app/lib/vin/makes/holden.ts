// Elroco VIN Decoding Code — Code Rules 13–15 (docs/vin-decoder-rules.md).
// Holden — WMIs 6H8 (Elizabeth, 1988–Nov 2002), 6G1 (Nov 2002–2017), W0V + Z (ZB Commodore, Rüsselsheim).
// Sources: Holden Commodore VIN guide VB–ZB (Elroco folder, JustCommodores 2020, compiled from vlturbo.com
// and uniquecarsandparts.com.au); Holden Service Techline Feb 2000 (VT Series II start serial);
// GM VIN cards (Elroco folder: plant L = Elizabeth, Australia).
// Entries the guide itself marks as uncertain ("?", "possibly") are left out.

import { seg, type MakeRule, type VinSegment, type VinSummary } from "../engine";
import { resolveModelYear } from "../modelYear";

// ── 6H8 (VN–VX, VQ–WH, 1988–2002) ────────────────────────────────────────────
const SERIES_6H8: Record<string, { series: string; model: string }> = {
  VN: { series: "VN", model: "Commodore" },
  VP: { series: "VP", model: "Commodore" },
  VG: { series: "VG", model: "Utility" },
  VR: { series: "VR", model: "Commodore" },
  VS: { series: "VS", model: "Commodore" },
  VT: { series: "VT", model: "Commodore" },
  VX: { series: "VX", model: "Commodore" },
  VU: { series: "VU", model: "Utility" },
  VQ: { series: "VQ", model: "Statesman / Caprice" },
  WH: { series: "WH", model: "Statesman / Caprice" },
  V2: { series: "V2", model: "Monaro" },
};
const LUXURY_6H8: Record<string, string> = {
  K: "Executive / S / SS (shared code)", L: "Berlina", X: "Calais", S: "SS", Y: "Statesman", Z: "Caprice",
};
// "37" (coupe) is documented for the 1978–88 layout and reused on the V2 Monaro (two real VINs).
const BODY_6H8: Record<string, string> = { "19": "Sedan", "69": "Sedan", "35": "Wagon", "80": "Utility", "37": "Coupe" };
const ENGINE_6H8: Record<string, { name: string; litres: string; cyl: string }> = {
  H: { name: "3.8L V6", litres: "3.8", cyl: "6" },
  A: { name: "3.8L Ecotec V6 (L36)", litres: "3.8", cyl: "6" },
  S: { name: "3.8L supercharged V6 (L67)", litres: "3.8", cyl: "6" },
  // R = supercharged Ecotec, as in the 6G1 table; seen on a 2002 V2 Monaro CV6 (supercharged 3.8).
  R: { name: "3.8L supercharged V6 (L67)", litres: "3.8", cyl: "6" },
  U: { name: "5.0L V8 (5000i)", litres: "5.0", cyl: "8" },
  M: { name: "5.0L V8 (5000i)", litres: "5.0", cyl: "8" },
  F: { name: "5.7L Gen III V8 (LS1)", litres: "5.7", cyl: "8" },
};
const YEAR_6H8: Record<string, number> = {
  J: 1988, K: 1989, L: 1990, M: 1991, N: 1992, P: 1993, R: 1994, S: 1995,
  T: 1996, V: 1997, W: 1998, X: 1999, Y: 2000, "1": 2001, "2": 2002,
};
// Holden Service Techline Feb 2000: VT Series II introduced at serial L464495 (31/05/1999).
const VT_SERIES_II_FIRST_SERIAL = 464495;

function decode6H8(vin: string) {
  const s: Partial<VinSummary> = { make: "Holden" };
  const out: VinSegment[] = [];
  const ser = SERIES_6H8[vin.slice(3, 5)];
  let series = ser?.series ?? null;
  if (series === "VT") {
    const n = parseInt(vin.slice(11), 10);
    if (!Number.isNaN(n)) series = n >= VT_SERIES_II_FIRST_SERIAL ? "VT Series II" : "VT Series I";
  }
  s.series = series; s.model = ser?.model ?? null;
  out.push(seg(4, 5, vin, "Model series", series ? `${series} ${ser!.model}` : null));
  const monaro = vin.slice(3, 5) === "V2";
  const lux = monaro ? (vin[5] === "K" ? "CV6 (K code)" : vin[5] === "X" ? "CV8 (X code)" : null) : LUXURY_6H8[vin[5]] ?? null;
  s.trim = lux;
  out.push(seg(6, 6, vin, "Luxury level", lux, monaro ? { note: "Monaro tier codes K and X follow the engine fitted (supercharged V6 = CV6, V8 = CV8)." } : {}));
  const body = BODY_6H8[vin.slice(6, 8)] ?? null; s.body = body;
  out.push(seg(7, 8, vin, "Body style", body));
  const eng = ENGINE_6H8[vin[8]];
  if (eng) Object.assign(s, { engine: eng.name, engineLitres: eng.litres, engineCylinders: eng.cyl });
  out.push(seg(9, 9, vin, "Engine", eng?.name ?? null, { note: "6H8 VINs use position 9 for the engine, not a check digit." }));
  const yr = YEAR_6H8[vin[9]] ?? null; s.modelYear = yr;
  out.push(seg(10, 10, vin, "Model year", yr ? String(yr) : null));
  const plant = vin[10] === "L" ? "Elizabeth, South Australia" : null; s.plant = plant;
  out.push(seg(11, 11, vin, "Assembly plant", plant));
  return { segments: out, summary: s };
}

// ── 6G1 (VY–VF, WK–WN, Cruze; Nov 2002–2017) ─────────────────────────────────
const MODEL_6G1: Record<string, { series: string; model: string }> = {
  Y: { series: "VY", model: "Commodore" },
  Z: { series: "VZ", model: "Commodore" },
  E: { series: "VE", model: "Commodore" },
  F: { series: "VF", model: "Commodore" },
  K: { series: "WK", model: "Statesman / Caprice" },
  L: { series: "WL", model: "Statesman / Caprice" },
  M: { series: "WM", model: "Statesman / Caprice" },
  N: { series: "WN", model: "Caprice" },
  P: { series: "JG/JH", model: "Cruze" },
};
const LUXURY_6G1: Record<string, string> = {
  K: "Executive / Omega / SV6 / SV8 / SS (shared code)", L: "Berlina", X: "Calais", Z: "Caprice",
  Y: "Statesman", P: "SS V", C: "SS", B: "SV6", J: "Calais V", E: "SS V Redline", A: "International",
};
const CRUZE_TRIM_6G1: Record<string, string> = { D: "Equipe / CD", E: "CDX / SRi / SRi-V / Z-Series (shared code)" };
// Cruze engine letters (position 8). Two independent sources agree (2026-11-09):
// (1) Takata recall VIN list PRA 2018/16856 + engine-specific Cruze recall VIN ranges
//     (PRA 2013/13702, 2012/13189, 2014/14199, 2013/13753, 2011/12941);
// (2) 817 donor VIN + engine pairs from PartsClub, JCS Parts and Gumtree listings
//     (e.g. "JH (8TH VIN = M)" on PartsClub ECU listings).
// 5 = 1.8 only on model years 2011-13 (A-D); M = 1.8 from model year 2014 (E-G).
const CRUZE_ENGINE: Record<string, { name: string; litres: string; cyl: string; fuel: string }> = {
  "5": { name: "1.8L petrol (F18D4)", litres: "1.8", cyl: "4", fuel: "Petrol" },
  M: { name: "1.8L petrol (F18D4)", litres: "1.8", cyl: "4", fuel: "Petrol" },
  "8": { name: "1.4L turbo petrol (A14NET)", litres: "1.4", cyl: "4", fuel: "Petrol" },
  N: { name: "1.6L turbo petrol (A16LET), SRi / SRi-V", litres: "1.6", cyl: "4", fuel: "Petrol" },
  Y: { name: "2.0L turbo diesel (Z20S1)", litres: "2.0", cyl: "4", fuel: "Diesel" },
};

const BODY_6G1: Record<string, string> = {
  "0": "Cab chassis (One Tonner)", "1": "Coupe", "3": "Crewman (4-door utility)", "4": "Utility", "5": "Sedan", "8": "Wagon",
};
const RESTRAINT_6G1: Record<string, string> = {
  E: "Active belts with load limiters, driver, passenger and side airbags",
  "1": "Active seat belts",
  "2": "Active belts, driver and passenger airbags",
  "3": "Active belts, driver airbag",
  "4": "Active belts, driver, passenger and side airbags",
  // Added 2026-11-09: '5' appears from MY09 VE, when six airbags became standard (Wikipedia VE
  // MY09; JCS listing 6G1EK85799L340095 lists driver, passenger, head rows 1-2 and side row 1).
  "5": "Active belts, driver and passenger airbags, front side and curtain airbags (six airbags)",
  // VF (added 2026-11-22): VF/WN factory workshop manual VIN table (Elroco folder, pp. 121–123) + NHTSA vPIC decodes
  // of Elizabeth-built 6G3 Chevrolet SS / Caprice VINs.
  R: "Front, side, knee and full-length curtain airbags (VF)",
  U: "Front, side, knee and front-row curtain airbags (VF)",
};
// VF position 5 (added 2026-11-22): only codes in the VF/WN workshop manual table AND seen on Australian listings.
// Other VF letters are not decoded (the older shared table gives wrong names on VF, e.g. A, L, P).
const LUXURY_VF: Record<string, string> = { A: "Evoke", C: "SS", E: "SS-V (incl. Redline)", H: "Calais" };
const ENGINE_6G1: Record<string, { name: string; litres: string; cyl: string }> = {
  A: { name: "3.8L Ecotec V6", litres: "3.8", cyl: "6" },
  R: { name: "3.8L supercharged Ecotec V6 (L67)", litres: "3.8", cyl: "6" },
  "7": { name: "3.6L Alloytec 190 V6 (LY7)", litres: "3.6", cyl: "6" },
  // Corrected 2026-11-22 (VF/WN workshop manual "3 RPO LFX", "5 RPO LFW"; vPIC 6G3…3 = LFX; Pickles engine
  // numbers: LFX on …E3… VE II/VF, LLT on …EV… VE, LFW on …E5… VE II/VF). 3 and V were swapped; 5 is LFW, not LF1.
  "5": { name: "3.0L SIDI V6 (LFW)", litres: "3.0", cyl: "6" },
  "3": { name: "3.6L SIDI V6 (LFX)", litres: "3.6", cyl: "6" },
  V: { name: "3.6L SIDI V6 (LLT)", litres: "3.6", cyl: "6" },
  // Added 2026-11-22: 4 = LWR 3.6 LPG (manual + "Evoke (LPG)" listings); 2 = 6.0 V8 (manual L77 + vPIC; on VE it
  // appears on manual SS too, so only "6.0 V8" is claimed); B = 3.6 Alloytec LE0 175 kW (VIN guide + Pickles LE0).
  "4": { name: "3.6L V6 LPG (LWR)", litres: "3.6", cyl: "6" },
  "2": { name: "6.0L V8", litres: "6.0", cyl: "8" },
  B: { name: "3.6L Alloytec V6 (LE0)", litres: "3.6", cyl: "6" },
  F: { name: "5.7L Gen III V8 (LS1)", litres: "5.7", cyl: "8" },
  U: { name: "6.0L V8 (LS2)", litres: "6.0", cyl: "8" },
  H: { name: "6.0L V8 (L98)", litres: "6.0", cyl: "8" },
  // Disputed 2026-11-22: the VIN guide says L77, GM's 6G2 NHTSA filing says L76 (the two differ in AFM hardware).
  Y: { name: "6.0L V8 (L76 or L77 — check the engine plate)", litres: "6.0", cyl: "8" },
  W: { name: "6.2L V8 (LS3)", litres: "6.2", cyl: "8" },
};

function decode6G1(vin: string) {
  const s: Partial<VinSummary> = { make: "Holden" };
  const out: VinSegment[] = [];
  const m = MODEL_6G1[vin[3]];
  s.series = m?.series ?? null; s.model = m?.model ?? null;
  out.push(seg(4, 4, vin, "Model", m ? `${m.series} ${m.model}` : null));
  const cruze = vin[3] === "P";
  const vf = vin[3] === "F";
  let lux: string | null = cruze ? CRUZE_TRIM_6G1[vin[4]] ?? null : vf ? LUXURY_VF[vin[4]] ?? null : LUXURY_6G1[vin[4]] ?? null;
  // A coupe (body 1) with luxury letter X is a Monaro, not a Calais (e.g. VZ Monaro CV8 6G1ZX14F…).
  if (!cruze && vin[5] === "1" && vin[4] === "X") lux = null;
  s.trim = lux;
  out.push(seg(5, 5, vin, cruze ? "Trim tier" : "Luxury level", lux));
  if (cruze) {
    // Cruze: 6 = body (5 sedan, 6 hatch — hatch production at Elizabeth began late 2011), 7 = restraint.
    const body = vin[5] === "5" ? "Sedan" : vin[5] === "6" ? "Hatch" : null; s.body = body;
    out.push(seg(6, 6, vin, "Body style", body));
    const rs = RESTRAINT_6G1[vin[6]] ?? null; s.restraint = rs;
    out.push(seg(7, 7, vin, "Restraint system", rs));
    const ce = CRUZE_ENGINE[vin[7]];
    if (ce) Object.assign(s, { engine: ce.name, engineLitres: ce.litres, engineCylinders: ce.cyl, fuel: ce.fuel });
    out.push(seg(8, 8, vin, "Engine", ce?.name ?? null, ce ? {} : { note: "This Cruze engine letter is not yet confirmed." }));
  }
  if (!cruze) {
    const body = BODY_6G1[vin[5]] ?? null; s.body = body;
    out.push(seg(6, 6, vin, "Body style", body));
    const rs = RESTRAINT_6G1[vin[6]] ?? null; s.restraint = rs;
    out.push(seg(7, 7, vin, "Restraint system", rs));
    // F = LS1 only on VY/VZ; on VE it has been seen on a 3.0 (one VIN), so it is not decoded there.
    const eng = vin[7] === "F" && !(vin[3] === "Y" || vin[3] === "Z") ? undefined : ENGINE_6G1[vin[7]];
    if (eng) Object.assign(s, { engine: eng.name, engineLitres: eng.litres, engineCylinders: eng.cyl });
    out.push(seg(8, 8, vin, "Engine", eng?.name ?? null));
  }
  const y = resolveModelYear(vin[9], 2002, 2017); s.modelYear = y;
  out.push(seg(10, 10, vin, "Model year", y ? String(y) : null, { note: "Holden model year: cars built Sept–Dec carry the following year's code." }));
  const plant = vin[10] === "L" ? "Elizabeth, South Australia" : null; s.plant = plant;
  out.push(seg(11, 11, vin, "Assembly plant", plant));
  return { segments: out, summary: s };
}

// ── W0V + Z: ZB Commodore (Opel Insignia B, Rüsselsheim, 2018–2020) ──────────
const ZB_TRIM: Record<string, string> = { M: "LT", S: "RS / RS-V", X: "VXR", T: "Calais / Calais-V" };
const ZB_BODY: Record<string, string> = { "6": "5-door liftback", "8": "Sportwagon" };
const ZB_ENGINE: Record<string, { name: string; litres: string; cyl: string }> = {
  C: { name: "2.0L turbo petrol (FWD)", litres: "2.0", cyl: "4" },
  D: { name: "3.6L V6 petrol (AWD)", litres: "3.6", cyl: "6" },
};

function decodeZB(vin: string) {
  const s: Partial<VinSummary> = { make: "Holden", model: "Commodore", series: "ZB" };
  const out: VinSegment[] = [seg(4, 4, vin, "Model", "ZB Commodore")];
  const t = ZB_TRIM[vin[4]] ?? null; s.trim = t;
  out.push(seg(5, 5, vin, "Trim", t));
  const b = ZB_BODY[vin[5]] ?? null; s.body = b;
  out.push(seg(6, 6, vin, "Body style", b));
  const e = ZB_ENGINE[vin[7]];
  if (e) Object.assign(s, { engine: e.name, engineLitres: e.litres, engineCylinders: e.cyl });
  out.push(seg(8, 8, vin, "Engine", e?.name ?? null));
  const y = resolveModelYear(vin[9], 2017, 2020); s.modelYear = y;
  out.push(seg(10, 10, vin, "Model year", y ? String(y) : null));
  return { segments: out, summary: s };
}

export const holden6H8: MakeRule = {
  id: "holden-6h8", make: "Holden", wmis: ["6H8"], checkDigit: "no", modelYear: "yes", years: [1988, 2002],
  decode: decode6H8,
};
export const holden6G1: MakeRule = {
  id: "holden-6g1", make: "Holden", wmis: ["6G1"], checkDigit: "yes", modelYear: "yes", years: [2002, 2017],
  decode: decode6G1,
};
export const holdenZB: MakeRule = {
  id: "holden-zb", make: "Holden", wmis: ["W0V"], match: (v) => v[3] === "Z",
  checkDigit: "yes", modelYear: "yes", years: [2017, 2020],
  decode: decodeZB,
};

// ── Added 2026-12-02 (round 2). Evidence: scratchpad round2/gm_mitsu_findings.md — Holden owner's handbooks (ISOVIN
// pages), GM VIN cards, Wikibooks WMI list, NHTSA vPIC, and Pickles / Grays / dealer listings with series + engine numbers.

// MMM = Colorado RC (GM Thailand). Positions 4–5 TF; 7–8 engine (27 = 3.6 V6 petrol, 85 = 3.0 4JJ1 diesel); no check
// digit; 10 = model year. Position 6 (drive) and 9 (wheelbase) are in the MY10 handbook only, so they are not decoded.
const RC_ENGINE: Record<string, { name: string; litres: string; cyl: string; fuel: string }> = {
  "27": { name: "3.6L V6 petrol", litres: "3.6", cyl: "6", fuel: "Petrol" },
  "85": { name: "3.0L turbo diesel (4JJ1)", litres: "3.0", cyl: "4", fuel: "Diesel" },
};
export const holdenColoradoRC: MakeRule = {
  id: "holden-colorado-rc", make: "Holden", wmis: ["MMM"], match: (v) => v.slice(3, 5) === "TF",
  checkDigit: "no", modelYear: "yes", years: [2008, 2012],
  decode(vin) {
    const s: Partial<VinSummary> = { make: "Holden", model: "Colorado", series: "RC" };
    const e = RC_ENGINE[vin.slice(6, 8)];
    if (e) Object.assign(s, { engine: e.name, engineLitres: e.litres, engineCylinders: e.cyl, fuel: e.fuel });
    const y = resolveModelYear(vin[9], 2008, 2012); s.modelYear = y;
    return {
      segments: [
        seg(4, 5, vin, "Model", "Colorado RC"),
        seg(6, 6, vin, "Drive", null, { note: "Holden's handbook lists R = 2WD, S = 4WD; not yet confirmed by a second source." }),
        seg(7, 8, vin, "Engine", e?.name ?? null, e ? {} : { note: "Not yet confirmed." }),
        seg(9, 9, vin, "Wheelbase", null, { note: "Not a check digit. Holden's handbook lists H = long, J = extra long; not yet confirmed by a second source." }),
        seg(10, 10, vin, "Model year", y ? String(y) : null),
      ],
      summary: s,
    };
  },
};

// MMU 14 = Colorado RG (GM Thailand). 6 = cab/body, 7 = trim (+ drive where confirmed), 8 not decoded, 9 always 0
// (no check digit), 10 = Holden model year (tracks the MY badge, not the build date).
const RG_BODY: Record<string, string> = { "8": "Crew cab pickup", "7": "Crew cab chassis" };
const RG_TRIM: Record<string, [trim: string, drive: string | null]> = {
  M: ["LTZ", "4x4"], D: ["LS", "4x4"], E: ["LT", "4x2"], P: ["Z71", null], L: ["LTZ", null],
  C: ["LS (MY15 on) / LX (MY13–14)", null],   // one dealer listing calls a C VIN 4x4, so drive is not decoded
};
export const holdenColoradoRG: MakeRule = {
  id: "holden-colorado-rg", make: "Holden", wmis: ["MMU"], match: (v) => v.slice(3, 5) === "14",
  checkDigit: "no", modelYear: "yes", years: [2012, 2020],
  decode(vin) {
    const s: Partial<VinSummary> = { make: "Holden", model: "Colorado", series: "RG" };
    const b = RG_BODY[vin[5]] ?? null; if (b) s.body = b;
    const t = RG_TRIM[vin[6]];
    if (t) { s.trim = t[0]; if (t[1]) s.drive = t[1]; }
    const y = resolveModelYear(vin[9], 2012, 2020); s.modelYear = y;
    return {
      segments: [
        seg(4, 5, vin, "Model", "Colorado RG"),
        seg(6, 6, vin, "Cab / body", b, b ? {} : { note: "Not yet confirmed by two sources." }),
        seg(7, 7, vin, "Trim / drive", t ? [t[0], t[1]].filter(Boolean).join(", ") : null, t ? {} : { note: "Not yet confirmed." }),
        seg(8, 8, vin, "Descriptor", null, { note: "Meaning not established — not decoded." }),
        seg(9, 9, vin, "Check digit", null, { status: "filler", note: "Always 0 on the RG — not a check digit." }),
        seg(10, 10, vin, "Model year", y ? String(y) : null, { note: "Holden model year (MY badge), not the build date." }),
      ],
      summary: s,
    };
  },
};

// Opel-built Holdens (W0L / W0V).
// Pre-2010 layout (Holden Astra TS, AH and Barina XC handbooks): 4 = 0, 5 = series, 6 = variant, 7–9 = body code
// (no check digit), 10 = model year.
const OPEL_OLD: Record<string, { model: string; series: string; bodies: Record<string, string>; years: [number, number] }> = {
  TG: { model: "Astra", series: "TS", bodies: { F48: "5-door hatch", F69: "Sedan" }, years: [1998, 2006] },
  AH: { model: "Astra", series: "AH", bodies: { L08: "3-door hatch", L35: "Wagon", L48: "5-door hatch", L67: "Convertible (TwinTop)" }, years: [2004, 2010] },
  XC: { model: "Barina", series: "XC", bodies: { F08: "3-door hatch", F68: "5-door hatch" }, years: [2001, 2006] },
  SB: { model: "Barina", series: "SB", bodies: {}, years: [1994, 2001] },   // body code read from the XC convention only
};
export const holdenOpel: MakeRule = {
  id: "holden-opel", make: "Holden", wmis: ["W0L", "W0V"],
  match: (v) => (v.startsWith("W0L0") && !!OPEL_OLD[v.slice(4, 6)]) || (v.startsWith("W0LPF")) || /^W0[LV]BF/.test(v),
  checkDigit: "mixed", modelYear: "yes", years: [1994, 2020],
  decode(vin) {
    const s: Partial<VinSummary> = { make: "Holden" };
    if (vin[3] === "0") {
      const o = OPEL_OLD[vin.slice(4, 6)];
      s.model = o.model; s.series = o.series;
      const b = o.bodies[vin.slice(6, 9)] ?? null; if (b) s.body = b;
      const y = resolveModelYear(vin[9], o.years[0], o.years[1]); s.modelYear = y;
      return {
        segments: [
          seg(4, 4, vin, "Filler", null, { status: "filler" }),
          seg(5, 6, vin, "Model series / variant", `${o.model} ${o.series}`),
          seg(7, 9, vin, "Body style", b, { note: b ? "Positions 7–9 are the body code, so there is no check digit." : "Body code not yet confirmed for this model. Positions 7–9 are the body code (no check digit)." }),
          seg(10, 10, vin, "Model year", y ? String(y) : null),
          seg(11, 11, vin, "Assembly plant", null, { note: "Not yet confirmed." }),
        ],
        summary: s,
      };
    }
    // Post-2010 GM-Europe layout (GM VIN cards): 4–5 line, 6 body, 7 restraint, 8 engine, 9 check digit, 10 year, 11 plant.
    const y = resolveModelYear(vin[9], 2010, 2020); s.modelYear = y;
    const plant = vin[10] === "G" ? "Gliwice, Poland" : null; if (plant) s.plant = plant;
    let line: string | null = null, body: string | null = null, eng: string | null = null;
    if (vin[3] === "P") {
      // Astra J GTC: badged Holden Astra PJ from 2015 (earlier GTCs were sold here as Opels).
      if (y && y >= 2015) { s.model = "Astra"; s.series = "PJ GTC"; line = "Astra PJ (Opel Astra J)"; }
      else s.make = "Opel";
      body = vin[5] === "2" ? "3-door hatch (GTC)" : null;
    } else {
      s.model = "Astra"; s.series = "BK"; line = "Astra BK (Opel Astra K)";
      body = vin[5] === "6" ? "5-door hatch" : null;
      if (vin[7] === "H") { eng = "1.6L turbo petrol"; Object.assign(s, { engine: eng, engineLitres: "1.6", engineCylinders: "4", fuel: "Petrol" }); }
    }
    if (body) s.body = body;
    return {
      segments: [
        seg(4, 5, vin, "Vehicle line", line, line ? {} : { note: "Not decoded for this year." }),
        seg(6, 6, vin, "Body style", body, body ? {} : { note: "Not yet confirmed." }),
        seg(7, 7, vin, "Restraint system", null, { note: "Not decoded." }),
        seg(8, 8, vin, "Engine", eng, eng ? {} : { note: "Not yet confirmed." }),
        seg(10, 10, vin, "Model year", y ? String(y) : null),
        seg(11, 11, vin, "Assembly plant", plant, plant ? {} : { note: "Not yet confirmed." }),
      ],
      summary: s,
    };
  },
};
