// Elroco VIN Decoding Code — Code Rules 17–19 (docs/vin-decoder-rules.md).
// Ford Australia (6FP), Ford Thailand (MNA/MNB), and North-American FCA (Jeep, Chrysler).
// Sources: Elroco VIN research 2026-09-29 — AU-series Falcon VIN table (digi-ron "AU Falcon SPUD"
// project), BA Falcon workshop manual (Elroco folder) body-style codes, classic.com listings with
// VIN (2008 FG XR8 ute, 2002 AU III XR6), NHTSA vPIC decodes of the Jeep and Chrysler VINs.

import { filler, seg, type MakeRule, type VinSummary } from "../engine";
import { resolveModelYear, yearCandidates } from "../modelYear";

// ── Ford Australia 6FP (Falcon, Fairlane, LTD, Territory; built Broadmeadows / Geelong) ──
// 4–6 AAA filler · 7 product source (J) · 8 plant (G = Broadmeadows) · 9–10 body style ·
// 11 build-year code · 12 build-month code · 13–17 serial. No check digit, no model-year field.
const FORD_BODY: Record<string, [body: string, model: string]> = {
  SW: ["Sedan (short wheelbase)", "Falcon"],
  WA: ["Wagon", "Falcon"],
  CM: ["Utility / cab chassis", "Falcon"],
  LW: ["Sedan (long wheelbase)", "Fairlane / LTD"],
  // AT = Territory SX/SY/SZ (added 2026-11-12: Venus & Mars Autos 2016 Territory 6FPAAAJGATGG99756,
  // Got It Motors 2010 Territory 6FPAAAJGATAR59602, Machter fitment "6FPAAAJGAT … Territory").
  AT: ["Wagon / SUV", "Territory"],
};
// Position 8 plant: G Broadmeadows main line, L Broadmeadows secondary line (Wikibooks Ford "Australian
// production location" + the archived Capri VIN page "always L = Broadmeadows").
const FORD_AU_PLANT: Record<string, string> = { G: "Broadmeadows, Victoria", L: "Broadmeadows, Victoria (secondary line)" };
// Build-month letter (position 12). Corrected 2026-11-12: Ford uses one 16-letter cycle
// (C K D E L Y S T J U M P B R A G) that shifts by four letters each year and repeats every 4 years.
// Sources: Wikibooks Ford "month codes" table (linked from its Ford Australia section) and the
// digi-ron AU Falcon SPUD project per-year tables 1998–2002 (agree cell for cell). Checked on 7 dated
// Australian VINs: 5 exact, 2 one month off (the VIN month can differ from the build plate by ~1 month).
const FORD_MONTH_CYCLE = "CKDELYSTJUMPBRAG";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function fordMonth(letter: string, year: number | null): string | null {
  if (!year) return null;
  // Offset of January's letter in the cycle: years ≡ 0 mod 4 start at B (index 12), 1 → J (8), 2 → L (4), 3 → C (0).
  const start = [12, 8, 4, 0][((year % 4) + 4) % 4];
  for (let m = 0; m < 12; m++) if (FORD_MONTH_CYCLE[(start + m) % 16] === letter) return MONTHS[m];
  return null;
}

// Series from the BUILD date (positions 11–12). Added 2026-12-03.
// Each entry = first build month of that series. Sources: published series start dates (Wikipedia Ford Falcon /
// Fairlane / LTD / Territory articles, recall build ranges REC-000300 SZ Territory and the AU/AUII and FG II recalls)
// cross-checked against the Elroco catalogue's own build-date bands and 66 real AU listings (Pickles/Grays: VIN +
// stated series + build plate). Because the VIN month can differ from the build plate by ~1 month and several
// start months are disputed by 1–3 months, any build date within WINDOW months of a changeover is shown as a
// two-way label ("BA / BF") instead of a guess. MkII/Series II updates are folded into the main series where the
// start month is not settled.
type SeriesBand = [startYm: number, label: string];
const ym = (y: number, m: number) => y * 12 + (m - 1);
const FORD_SERIES: Record<string, SeriesBand[]> = {
  // Falcon sedan (SW) and wagon (WA). The wagon stayed on BF until 2010 while sedans moved to FG in 2008.
  SW: [[ym(1988, 3), "EA"], [ym(1991, 7), "EB"], [ym(1993, 8), "ED"], [ym(1994, 8), "EF"], [ym(1996, 10), "EL"],
       [ym(1998, 8), "AU"], [ym(2002, 9), "BA"], [ym(2005, 10), "BF"], [ym(2008, 2), "FG"], [ym(2014, 10), "FG X"]],
  WA: [[ym(1988, 3), "EA"], [ym(1991, 7), "EB"], [ym(1993, 8), "ED"], [ym(1994, 8), "EF"], [ym(1996, 10), "EL"],
       [ym(1998, 8), "AU"], [ym(2002, 9), "BA"], [ym(2005, 10), "BF"]],
  // Falcon utility / cab chassis: own series names XF/XG/XH until the AU ute (mid-1999).
  CM: [[ym(1984, 10), "XF"], [ym(1993, 3), "XG"], [ym(1996, 4), "XH"], [ym(1999, 6), "AU"], [ym(2002, 10), "BA"],
       [ym(2005, 10), "BF"], [ym(2008, 4), "FG"], [ym(2014, 10), "FG X"]],
  // Long wheelbase: Fairlane (N-series) and LTD (D-series) share the body code, so both names are shown.
  LW: [[ym(1988, 6), "NA Fairlane / DA LTD"], [ym(1991, 8), "NC Fairlane / DC LTD"], [ym(1995, 3), "NF Fairlane / DF LTD"],
       [ym(1996, 9), "NL Fairlane / DL LTD"], [ym(1999, 3), "AU Fairlane / AU LTD"], [ym(2003, 7), "BA Fairlane / BA LTD"],
       [ym(2005, 10), "BF Fairlane / BF LTD"]],
  AT: [[ym(2004, 4), "SX"], [ym(2005, 10), "SY"], [ym(2009, 5), "SY MkII"], [ym(2011, 3), "SZ"], [ym(2014, 10), "SZ MkII"]],
};
const SERIES_WINDOW = 3;
function fordSeries(body: string, year: number | null, monthName: string | null): string | null {
  const bands = FORD_SERIES[body];
  if (!bands || !year || !monthName) return null;
  const t = ym(year, MONTHS.indexOf(monthName) + 1);
  if (t < bands[0][0] - SERIES_WINDOW) return null;
  let i = 0;
  while (i + 1 < bands.length && bands[i + 1][0] <= t) i++;
  // Near the next changeover, or near this series' own start: show both.
  if (i + 1 < bands.length && bands[i + 1][0] - t <= SERIES_WINDOW) return `${bands[i][1]} / ${bands[i + 1][1]}`;
  if (i > 0 && t - bands[i][0] < SERIES_WINDOW) return `${bands[i - 1][1]} / ${bands[i][1]}`;
  if (i === 0 && t < bands[0][0]) return null;
  return bands[i][1];
}

export const fordAustralia: MakeRule = {
  id: "ford-australia", make: "Ford", wmis: ["6FP"],
  // South African Rangers also use 6FP but in the Ford-of-Europe layout (XX at 5–6) — those go to fordEurope.
  match: (vin) => vin.slice(4, 6) !== "XX",
  checkDigit: "no", modelYear: "no",
  decode(vin) {
    const s: Partial<VinSummary> = { make: "Ford" };
    const body = FORD_BODY[vin.slice(8, 10)];
    if (body) { s.body = body[0]; s.model = body[1]; }
    const plant = FORD_AU_PLANT[vin[7]] ?? null;
    s.plant = plant;
    // Build year: the ISO year cycle; Ford Australia 17-digit VINs span 1989–2016.
    const cands = yearCandidates(vin[10]).filter((y) => y >= 1989 && y <= 2016);
    const year = cands.length === 1 ? cands[0] : null;
    s.modelYear = year;
    const month = fordMonth(vin[11], year);
    const series = fordSeries(vin.slice(8, 10), year, month);
    if (series) s.series = series;
    return {
      segments: [
        filler(4, 6, vin, "Filler (AAA) on every Ford Australia VIN."),
        seg(7, 7, vin, "Product source", vin[6] === "J" ? "Ford Australia" : null),
        seg(8, 8, vin, "Assembly plant", plant),
        seg(9, 10, vin, "Body style", body ? `${body[0]} — ${body[1]}` : null, {
          note: body ? "Ford Australia VINs use positions 9–10 for the body, so there is no check digit." : "Body code not in the confirmed table (SW, WA, CM, LW, AT).",
        }),
        seg(11, 11, vin, "Build year", year ? String(year) : null, { note: "Build year, not a model year." }),
        seg(12, 12, vin, "Build month", month, { note: "Ford's VIN month code; it can differ from the build plate by about one month." }),
        seg(11, 12, vin, "Series (from build date)", series, {
          note: series ? "Read from the build month and year. Near a series changeover both series are shown, because the VIN month can be a month off the build plate." : "Series not decoded for this body and build date.",
        }),
        seg(13, 17, vin, "Production sequence number", vin.slice(12), { status: "standard" }),
      ],
      summary: { ...s, serial: vin.slice(12) },
    };
  },
};

// ── Ford Thailand (MNA: Ranger / Everest built by AutoAlliance Thailand) ───────────
export const fordThailand: MakeRule = {
  id: "ford-thailand", make: "Ford", wmis: ["MNA", "MNB", "MPB"],
  checkDigit: "no", modelYear: "yes",
  decode(vin) {
    const s: Partial<VinSummary> = { make: "Ford" };
    // Ford-of-Europe layout (XX at positions 5–6): Everest, and Thai-built Focus / Fiesta. Position 10 is a
    // body letter and position 11 the year of build there (Ford Transit VM and Ranger 2011.5 workshop
    // manuals, section 100-01) — fixed 2026-11-13: this rule used to read position 10 as the year and
    // labelled these cars "Ranger / Everest".
    if (vin.slice(4, 6) === "XX") {
      const c = yearCandidates(vin[10]).filter((yy) => yy >= 2001 && yy <= 2035);
      const yb = c.length === 1 ? c[0] : null; s.modelYear = yb;
      return {
        segments: [
          seg(4, 9, vin, "Model / body / plant (Ford-of-Europe layout)", null, { note: "This Thai-built Ford's model code is not yet confirmed from two sources." }),
          seg(10, 10, vin, "Body / series letter", null, { note: "Not a year on this layout; not yet decoded." }),
          seg(11, 11, vin, "Year of build", yb ? String(yb) : null, { status: "standard" }),
        ],
        summary: s,
      };
    }
    const y = resolveModelYear(vin[9], 1998); s.modelYear = y;
    // The Thai-built ute was sold in Australia as the Courier (PH) until the PJ Ranger in 2006 (Pickles 'Courier PH'
    // MNALSFE4…6… listing, 2026-11-28), so 2006-and-earlier VINs name both.
    if (vin.startsWith("MNA") || vin.startsWith("MPB")) {
      s.model = y !== null && y <= 2006 ? "Courier / Ranger" : "Ranger / Everest";
      s.series = y !== null && y <= 2006 ? "Courier PH (to 2006) or Ranger PJ — Thai-built (AutoAlliance)" : "Thai-built (AutoAlliance / FTM)";
    }
    return {
      segments: [
        seg(4, 8, vin, "Model / cab / engine", s.model ? `${s.model} — detail not decoded` : null, {
          note: "MNA identifies Ford's Thai ute plant; the exact cab and engine block is not yet mapped.",
        }),
        seg(10, 10, vin, "Model year", y ? String(y) : null),
      ],
      summary: s,
    };
  },
};

// ── Ford Brazil (9BF): F-250 sold in Australia 2001–2007 (added 2026-11-12) ────────────
// Sources: Grays auction lots with VIN + spec (9BFJW21F… 7.3 diesel dual cab 4WD; 9BFJX20Z… 5.4 V8),
// NHTSA vPIC ("Ford Motor Company Brasil"), Drive (Brazil-built F-250 sold 2001–07), Wikibooks Ford
// Super Duty tables (W2x crew cab, X2x Super Cab; F 7.3 Power Stroke, Z 5.4 Triton). Position 6 = 1
// is 4WD (Grays + Wikibooks); 0 = 2WD has the US table only, so it is not decoded.
const F250_ENGINE: Record<string, [name: string, litres: string, fuel: string]> = {
  F: ["7.3L V8 turbo diesel (Power Stroke)", "7.3", "Diesel"], Z: ["5.4L V8 petrol (Triton)", "5.4", "Petrol"],
};
export const fordBrazil: MakeRule = {
  id: "ford-brazil", make: "Ford", wmis: ["9BF"],
  checkDigit: "yes", modelYear: "yes",
  decode(vin) {
    const s: Partial<VinSummary> = { make: "Ford" };
    const f250 = vin[3] === "J" && (vin[4] === "W" || vin[4] === "X") && vin[5] === "2";
    if (f250) { s.model = "F-250"; s.series = "Brazil-built"; }
    const cab = f250 && vin[4] === "W" ? "Crew (dual) cab" : null;
    if (cab) s.body = cab;
    const drive = f250 && vin[6] === "1" ? "4WD" : null; if (drive) s.drive = drive;
    const e = f250 ? F250_ENGINE[vin[7]] : undefined;
    if (e) Object.assign(s, { engine: e[0], engineLitres: e[1], fuel: e[2] });
    const y = resolveModelYear(vin[9], 1998, 2012); s.modelYear = y;
    return {
      segments: [
        seg(4, 4, vin, "Vehicle line", f250 ? "Ford truck (Super Duty)" : null, f250 ? {} : { note: "Not yet confirmed." }),
        seg(5, 6, vin, "Model / cab", f250 ? (cab ? `F-250, ${cab}` : "F-250") : null, f250 ? {} : { note: "Not yet confirmed." }),
        seg(7, 7, vin, "Drive", drive, drive ? {} : { note: "Not yet confirmed." }),
        seg(8, 8, vin, "Engine", e?.[0] ?? null, e ? {} : { note: "Not yet confirmed." }),
        seg(10, 10, vin, "Model year", y ? String(y) : null),
        seg(11, 11, vin, "Assembly plant", null, { note: "Brazilian plant letter not yet confirmed." }),
      ],
      summary: s,
    };
  },
};

// ── North-American FCA layout (Jeep, Chrysler, Dodge) — full ISO layout with real check digit ──
const FCA_LINE: Record<string, [make: string, model: string, series: string]> = {
  JW: ["Jeep", "Wrangler Unlimited", "JK"],
  JF: ["Jeep", "Grand Cherokee", "WK2"],
  CA: ["Chrysler", "300", "LX"],
  // Added 2026-12-02 (NHTSA vPIC + RAV + WL / JL recall lists + Pickles): positions 4–5 "RJ" are shared by WK2 and WL, so
  // only these position 5–6 pairs are read.
  JK: ["Jeep", "Grand Cherokee L", "WL (3-row, 7 seats)"],
  JH: ["Jeep", "Grand Cherokee", "WL (2-row)"],
  JY: ["Jeep", "Grand Cherokee 4xe", "WL (plug-in hybrid)"],
  JX: ["Jeep", "Wrangler", "JL"],
};
const FCA_PLANT: Record<string, string> = { L: "Toledo, Ohio", C: "Jefferson North, Detroit", H: "Brampton, Ontario" };
// Added 2026-11-09 from FCA / Chrysler Group NHTSA Part 565 VIN guides (2018 Truck/MPV, 2013 Truck/MPV,
// 2012 Passenger Car) + NHTSA vPIC decodes of the Australian VINs. Codes are model-year specific, so
// they are keyed by vehicle line and only cover the years those guides describe.
const FCA_RESTRAINT: Record<string, string> = {
  JW: "H: hydraulic brakes, GVWR 5,001–6,000 lb, front airbags and front-row side airbags",
  JF: "R: GVWR 6,001–7,000 lb, front airbags and side airbags all rows",
  CA: "C: front airbags and side airbags all rows",
};
const FCA_SERIES: Record<string, string> = {
  JWK: "Wrangler JK Unlimited Sport, 4WD, 4-door, right-hand drive",
  JFE: "Grand Cherokee WK2 Laredo, 4WD, right-hand drive",
  CAT: "300 Limited, RWD, right-hand drive",
  CAL: "300C (to March 2012), right-hand drive",
  CAN: "300 SRT8, right-hand drive",
  CAU: "300C (from March 2012), right-hand drive",
  CAV: "300C Luxury, right-hand drive",
};
const FCA_ENGINE: Record<string, Record<string, string>> = {
  JW: { G: "3.6L V6 petrol (Pentastar)" },
  JK: { G: "3.6L V6 petrol (Pentastar)" }, JH: { G: "3.6L V6 petrol (Pentastar)" },
  JX: { N: "2.0L turbo petrol", G: "3.6L V6 petrol (Pentastar)" },
  JF: { M: "3.0L V6 turbo diesel (EXF)" },
  CA: { G: "3.6L V6 petrol (Pentastar, ERB)" },
};

// 1999–2004 Chrysler layout (different from 2011 on): 5 = line, 6 = series / gearbox, 7 = body, 8 = engine.
// WG = Graz-built RHD export Grand Cherokee: jeepspecs WJ/WG VIN guide + recall REC-000721 (all 1J8G8 / 1J4G8) + vPIC (Graz).
// XJ = Cherokee RHD export 2000–2001: jeepfan XJ chart + Pickles + vPIC. 1J8G with position 5 M is the KJ Cherokee (not decoded).
function oldJeep(vin: string) {
  if (!/^1J[48]/.test(vin)) return null;
  const y = resolveModelYear(vin[9], 1990, 2006);
  const s: Partial<VinSummary> = { make: "Jeep", modelYear: y };
  let line: string | null = null, eng: [string, string, string] | null = null, extra: string | null = null;
  if (vin[3] === "G" && vin[4] === "8" && y && y >= 1999 && y <= 2004) {
    Object.assign(s, { model: "Grand Cherokee", series: "WG", drive: "4WD", body: "4-door SUV" });
    line = "Grand Cherokee WG (right-hand-drive export)";
    eng = ({ N: ["4.7L V8 petrol", "4.7", "Petrol"], J: ["4.7L V8 petrol (H.O.)", "4.7", "Petrol"], A: ["2.7L turbo diesel", "2.7", "Diesel"] } as Record<string, [string, string, string]>)[vin[7]] ?? null;
    if (vin[10] === "Y") s.plant = "Graz, Austria (Magna Steyr)";
  } else if (vin[3] === "F" && vin[4] === "J" && y && y >= 2000 && y <= 2001) {
    Object.assign(s, { model: "Cherokee", series: "XJ", drive: "4WD", body: "4-door SUV" });
    line = "Cherokee XJ 4x4 (right-hand-drive export)";
    if (vin[5] === "B") { s.transmission = "4-speed automatic"; extra = "4-speed automatic"; }
    eng = vin[7] === "S" ? ["4.0L 6-cyl petrol", "4.0", "Petrol"] : null;
    if (vin[10] === "L") s.plant = "Toledo, Ohio";
  } else return null;
  if (eng) Object.assign(s, { engine: eng[0], engineLitres: eng[1], fuel: eng[2] });
  return {
    segments: [
      seg(5, 5, vin, "Vehicle line", line, { note: "1999–2004 Chrysler layout." }),
      seg(6, 6, vin, "Series / transmission", extra, extra ? {} : { note: "Not decoded." }),
      seg(7, 7, vin, "Body", "4-door SUV"),
      seg(8, 8, vin, "Engine", eng?.[0] ?? null, eng ? {} : { note: "Not yet confirmed." }),
      seg(10, 10, vin, "Model year", y ? String(y) : null),
      seg(11, 11, vin, "Assembly plant", s.plant ?? null, s.plant ? {} : { note: "Not yet confirmed." }),
    ],
    summary: s,
  };
}

export const fcaNorthAmerica: MakeRule = {
  id: "fca-north-america", make: "Jeep", wmis: ["1C4", "1J4", "1J8", "2C3", "1C3", "1C6", "3C4"],
  checkDigit: "yes", modelYear: "yes",
  decode(vin) {
    const old = oldJeep(vin);
    if (old) return old;
    const key = vin.slice(4, 6);
    const l = ["JK", "JH", "JY", "JX"].includes(key) && !vin.startsWith("1C4") ? undefined : FCA_LINE[key];
    const s: Partial<VinSummary> = { make: l?.[0] ?? (vin.startsWith("2C3") || vin.startsWith("1C3") ? "Chrysler" : "Jeep") };
    if (l) { s.model = l[1]; s.series = l[2]; }
    // Wrangler JL position 7: J = 2-door, M = 4-door Unlimited (Pickles doors + vPIC doors + RAV seats).
    if (l && key === "JX") { const b = ({ J: "2-door", M: "4-door (Unlimited)" } as Record<string, string>)[vin[6]]; if (b) s.body = b; }
    if (l && key === "JY") s.fuel = "Plug-in hybrid";
    const plant = FCA_PLANT[vin[10]] ?? null; s.plant = plant;
    const fe = FCA_ENGINE[vin.slice(4, 6)]?.[vin[7]];
    if (fe) { s.engine = fe; s.fuel = /diesel/i.test(fe) ? "Diesel" : "Petrol"; s.engineLitres = fe.slice(0, 3); }
    return {
      segments: [
        seg(4, 4, vin, "Restraint / brake class", vin[3] === FCA_RESTRAINT[vin.slice(4, 6)]?.[0] ? FCA_RESTRAINT[vin.slice(4, 6)].slice(3) : null,
          vin[3] === FCA_RESTRAINT[vin.slice(4, 6)]?.[0] ? {} : { note: "Not yet confirmed for this vehicle line." }),
        seg(5, 6, vin, "Vehicle line", l ? `${l[0]} ${l[1]} (${l[2]})` : null, {
          note: "Line codes confirmed from NHTSA decodes of Australian-delivered VINs.",
        }),
        seg(7, 7, vin, "Series / drive / steering", FCA_SERIES[vin.slice(4, 7)] ?? null,
          FCA_SERIES[vin.slice(4, 7)] ? {} : { note: "Not yet confirmed for this vehicle line." }),
        seg(8, 8, vin, "Engine", FCA_ENGINE[vin.slice(4, 6)]?.[vin[7]] ?? null,
          FCA_ENGINE[vin.slice(4, 6)]?.[vin[7]] ? {} : { note: "Not yet confirmed for this vehicle line." }),
        seg(11, 11, vin, "Assembly plant", plant),
      ],
      summary: s,
    };
  },
};
