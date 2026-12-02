// Elroco VIN Decoding Code — Code Rules 16, 33, 34 (docs/vin-decoder-rules.md).
// Holden (Korean-built, KL3), BMW, Renault.
// Sources: Elroco VIN research 2026-09-29 gap round — NHTSA "Amendment to VIN System Codes"
// (Daewoo Motor America) and GM Korea plant pages for KL plant letters; Australian parts-trade
// listings (MMM Auto Centre, CarFacts, allgoodparts, jcsparts) for KL3 model letters;
// BMWBlog and real Australian Pickles listings for BMW; motorinsel.uk for Renault RFB.

import { seg, type MakeRule, type VinSummary } from "../engine";
import { resolveModelYear } from "../modelYear";

// ── Holden, Korean-built (KL3: GM Korea / GM Daewoo rest-of-world layout) ─────────
const KL3_LINE: Record<string, [model: string, series: string]> = {
  J: ["Cruze", "JG/JH (J300)"],
  M: ["Barina Spark", "MJ (M300)"],
  D: ["Captiva", "CG (C100/C140)"],
  C: ["Captiva", "CG (C100/C140) — Captiva 7 / Series I"],   // Supercharge catalogue + listings (2026-11-12)
  T: ["Barina", "TM (T300)"],
  S: ["Barina", "TK (T200/T250)"],   // added 2026-12-02: Pickles ×5 + Grays + Carlins, all F16D3 1.6
};
// KL3 B is shared: Trax TJ = KL3BA76…, position 9 always 9 (Pickles ×9 + dealer listings); Astra BL sedan = KL3B[D/J]5EM
// with a real check digit — not decoded yet, so only the Trax signature is matched (round 2, 2026-12-02).
const TRAX: [string, string] = ["Trax", "TJ"];
const KL3_OTHER_ENGINE: Record<string, Record<string, { name: string; litres: string; cyl: string; fuel: string }>> = {
  S: { "6": { name: "1.6L petrol (F16D3)", litres: "1.6", cyl: "4", fuel: "Petrol" } },
  B: { "8": { name: "1.4L turbo petrol", litres: "1.4", cyl: "4", fuel: "Petrol" } },
};
// KL3J (Korean-built Cruze) engine letter, position 8. Two sources agree: Cruze recall VIN
// ranges (diesel R: "KL3JA69RJAK501774 to KL3JF69RJAK774710") and donor VIN + engine pairs
// (PartsClub / JCS: KL3JA695JAK759650 1.8, KL3JA35MJFK040015 1.8 F18D4, KL3JA69RJAK771962
// diesel Z20S1). Y is not confirmed on Korean-built Cruzes, so it is left undecoded.
const KL3_CRUZE_ENGINE: Record<string, { name: string; litres: string; cyl: string; fuel: string }> = {
  "5": { name: "1.8L petrol (F18D4)", litres: "1.8", cyl: "4", fuel: "Petrol" },
  M: { name: "1.8L petrol (F18D4)", litres: "1.8", cyl: "4", fuel: "Petrol" },
  R: { name: "2.0L turbo diesel (Z20S1)", litres: "2.0", cyl: "4", fuel: "Diesel" },
};
const GM_KOREA_PLANT: Record<string, string> = { B: "Bupyeong, Korea", K: "Gunsan, Korea", C: "Changwon, Korea" };

export const holdenKorea: MakeRule = {
  id: "holden-korea", make: "Holden", wmis: ["KL3"],
  checkDigit: "no", modelYear: "yes", years: [2002, 2020],
  decode(vin) {
    const s: Partial<VinSummary> = { make: "Holden" };
    const l = vin[3] === "B" ? (vin.slice(4, 7) === "A76" ? TRAX : undefined) : KL3_LINE[vin[3]];
    if (l) { s.model = l[0]; s.series = l[1]; }
    const y = resolveModelYear(vin[9], 2002, 2020); s.modelYear = y;
    const plant = GM_KOREA_PLANT[vin[10]] ?? null; s.plant = plant;
    // Captiva (D / C lines): U = 2.4 petrol LE9 (PartsClub donor VINs + Coastwide listing, 2026-11-09).
    // Captiva: 5 = 3.0 V6 LFW, 6 = 2.2 diesel (PartsClub donor VINs, second source 2026-11-09).
    const CAPTIVA_ENGINE: Record<string, { name: string; litres: string; cyl: string; fuel: string }> = {
      U: { name: "2.4L petrol (LE9)", litres: "2.4", cyl: "4", fuel: "Petrol" },
      "5": { name: "3.0L V6 petrol (LFW)", litres: "3.0", cyl: "6", fuel: "Petrol" },
      "6": { name: "2.2L turbo diesel", litres: "2.2", cyl: "4", fuel: "Diesel" },
      // Added 2026-11-12: Supercharge battery catalogue (engine per KL3 prefix) + VIN listings; R also
      // recall REC-000472 "Captiva 2.0L Diesel".
      F: { name: "2.4L petrol (Z24SED / LD9)", litres: "2.4", cyl: "4", fuel: "Petrol" },
      "4": { name: "2.4L petrol (LE5)", litres: "2.4", cyl: "4", fuel: "Petrol" },
      G: { name: "3.2L V6 petrol", litres: "3.2", cyl: "6", fuel: "Petrol" },
      C: { name: "3.0L V6 petrol (LFW)", litres: "3.0", cyl: "6", fuel: "Petrol" },
      R: { name: "2.0L turbo diesel", litres: "2.0", cyl: "4", fuel: "Diesel" },
    };
    // Position 5 = drive + transmission on KL3 (≈200 AU listings + Supercharge drive labels): A FWD auto,
    // F FWD manual, D AWD auto. Position 6 = 2 SUV on Captiva (same two sources).
    const KL3_DRIVE: Record<string, [string, string]> = { A: ["FWD", "Automatic"], F: ["FWD", "Manual"], D: ["AWD", "Automatic"] };
    // D = AWD only on the Captiva: on the Astra BL sedan (KL3BD5EM…) D is a front-drive car (round 2, 2026-12-02).
    const dt = vin[4] === "D" && vin[3] !== "D" && vin[3] !== "C" ? undefined : KL3_DRIVE[vin[4]];
    if (dt) { s.drive = dt[0]; s.transmission = dt[1]; }
    const captiva = vin[3] === "D" || vin[3] === "C";
    const kbody = captiva && vin[5] === "2" ? "SUV" : null; if (kbody) s.body = kbody;
    const ce = vin[3] === "J" ? KL3_CRUZE_ENGINE[vin[7]]
      : vin[3] === "D" || vin[3] === "C" ? CAPTIVA_ENGINE[vin[7]]
      : l ? KL3_OTHER_ENGINE[vin[3]]?.[vin[7]]
      : undefined;
    if (ce) Object.assign(s, { engine: ce.name, engineLitres: ce.litres, engineCylinders: ce.cyl, fuel: ce.fuel });
    const detail = [
      seg(5, 5, vin, "Drive / transmission", dt ? `${dt[0]}, ${dt[1]}` : null, dt ? {} : { note: "Not yet confirmed." }),
      seg(6, 6, vin, "Body", kbody, kbody ? {} : { note: "Not yet confirmed for this model." }),
      seg(7, 7, vin, "Descriptor", null, { note: "Varies by model; meaning not published — not decoded." }),
      seg(8, 8, vin, "Engine", ce?.name ?? null, ce ? {} : { note: "This engine letter is not yet confirmed." }),
    ];
    return {
      segments: [
        seg(4, 4, vin, "Model line", l ? `${l[0]} (${l[1]})` : null, {
          note: vin[3] === "M" || vin[3] === "T" ? "Single Australian parts-trade source; not yet two-sourced." : undefined,
        }),
        ...detail,
        seg(9, 9, vin, "Check digit", "Not the North-American check-digit algorithm on these VINs", { status: "standard" }),
        seg(10, 10, vin, "Model year", y ? String(y) : null),
        seg(11, 11, vin, "Assembly plant", plant),
      ],
      summary: s,
    };
  },
};

// ── BMW (WBA/WBS/WBX/WBY) — positions 4–7 are a type code BMW has never published as a table.
// Only type codes seen on real Australian listings are named. Position 10 is "0" (not a year)
// on Australian and European BMWs; position 11 starts the 7-character short VIN (plant letter).
// Type codes confirmed 2026-11-09: shop.bmw.co.uk fitment pages (model + engine + type code) and
// Australian BMW recall VIN lists (REC-001588, REC-000138/140, REC-006035).
const BMW_TYPE: Record<string, [model: string, series: string]> = {
  FE42: ["X5", "E70 3.0si (N52)"],
  VC36: ["3 Series", "E90 320d (M47N2)"],
  VA76: ["3 Series", "E90 320i (N46)"],
  "3D36": ["3 Series", "F30 320d (N47)"],
  PN36: ["3 Series", "E90 LCI 320d (N47)"],
  // PP16 (added 2026-12-03): Grays WBAPP16060NM98163 '320d Lifestyle' + Carbids WBAPP16020NM67976 (N47) + BMW Fanatics
  // type-code decode 'PP16, 320D (EUR), N47T, prod 2010-10'.
  PP16: ["3 Series", "E90 LCI 320d (N47)"],
  JU42: ["X5", "X5 (listing; generation unconfirmed)"],
  // Added 2026-12-02 (round 2): each code on a Pickles/Grays listing AND a second source — bmwfans.info (BMW parts-catalogue
  // data, accepted only where its build month matched the listing), the Register of Approved Vehicles (series + kW) or a
  // recall list naming the variant. Evidence: scratchpad round2/bmw_findings.md.
  FB32: ["X5", "E53 4.4i (M62)"],
  FF02: ["X5", "E70 xDrive35d (M57N2)"],
  KT42: ["X5", "F15 sDrive25d (B47)"],
  KR62: ["X5", "F15 xDrive50i (N63N)"],
  CR62: ["X5", "G05 xDrive40i (250 kW, pre-facelift)"],
  TA62: ["X5", "G05 xDrive45e (plug-in hybrid)"],
  PE12: ["X3", "E83 LCI xDrive20d (N47)"],
  PA72: ["X3", "E83 2.5i (M54)"],
  WY32: ["X3", "F25 xDrive20d (N47N)"],
  WZ52: ["X3", "F25 LCI xDrive20d (B47)"],
  TY56: ["X3", "G01 xDrive30i (B48)"],
  "32GP": ["X3", "G45 20 xDrive (140 kW)"],
  "36GP": ["X3", "G45 20 xDrive (140 kW)"],
  VL92: ["X1", "E84 LCI sDrive20i (N20)"],
  "32AA": ["X1", "F48 LCI sDrive18i (103 kW)"],
  HT72: ["X1", "F48 sDrive18d (B47)"],
  HU32: ["X1", "F48 (variant not yet confirmed by two sources)"],
  "22EE": ["X1", "U11 sDrive18i (115 kW)"],
  "52EE": ["X1", "U11 xDrive20i (150 kW)"],
  VG76: ["3 Series", "E90 320i sedan (N46N)"],
  "5F30": ["3 Series", "G20 320i sedan (135 kW)"],
};
const BMW_PLANT: Record<string, string> = {
  A: "Munich, Germany", F: "Munich, Germany", G: "Munich, Germany", K: "Munich, Germany",
  B: "Dingolfing, Germany", C: "Dingolfing, Germany", D: "Dingolfing, Germany",
  E: "Regensburg, Germany", J: "Regensburg, Germany", P: "Regensburg, Germany",
  L: "Spartanburg, USA", N: "Rosslyn, South Africa",
};

export const bmw: MakeRule = {
  id: "bmw", make: "BMW", wmis: ["WBA", "WBS", "WBX", "WBY"],
  checkDigit: "mixed", modelYear: "no",
  decode(vin) {
    const s: Partial<VinSummary> = { make: "BMW" };
    const t = BMW_TYPE[vin.slice(3, 7)];
    if (t) { s.model = t[0]; s.series = t[1]; }
    const plant = BMW_PLANT[vin[10]] ?? null; s.plant = plant;
    return {
      segments: [
        seg(4, 7, vin, "Type code", t ? `${t[0]} (${t[1]})` : `Type ${vin.slice(3, 7)}`, {
          note: t ? "Type code seen on a real Australian listing." : "BMW does not publish its type-code table — look this code up in the BMW parts catalogue.",
          status: t ? "decoded" : "not-decoded",
        }),
        seg(8, 8, vin, "Type code extension", null, {
          status: "filler",
          note: "Always 0 on Australian and European BMWs (347,831 of 347,832 Australian recall VINs); only used on US-format VINs.",
        }),
        seg(10, 10, vin, "Model year", null, { status: "filler", note: "BMW does not encode the model year on Australian and European VINs (0)." }),
        seg(11, 11, vin, "Assembly plant (start of 7-character short VIN)", plant),
      ],
      summary: s,
    };
  },
};

// ── Renault (VF1) — positions 4–6 carry the Renault model code. ───────────────────
const RENAULT: Record<string, [model: string, series: string]> = {
  RFB: ["Megane", "RFB (Megane IV)"],
  // Added 2026-12-02: VY0 = Koleos H45 (Pickles + Russian dismantler VINs), RZG = Koleos HZG (Pickles + recall REC-005786,
  // 6,467 VINs all VF1RZG00).
  VY0: ["Koleos", "H45"], RZG: ["Koleos", "HZG"],
};

export const renault: MakeRule = {
  id: "renault", make: "Renault", wmis: ["VF1", "VF2"],
  checkDigit: "no", modelYear: "no",
  decode(vin) {
    const s: Partial<VinSummary> = { make: "Renault" };
    const m = RENAULT[vin.slice(3, 6)];
    if (m) { s.model = m[0]; s.series = m[1]; }
    return {
      segments: [seg(4, 6, vin, "Model code", m ? `${m[0]} (${m[1]})` : null, { note: m && vin.slice(3, 6) === "RFB" ? "Single source (parts catalogue); not yet two-sourced." : undefined })],
      summary: s,
    };
  },
};
