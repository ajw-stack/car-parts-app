import type { VinBreakdown } from "./engine";

export type DataSource = "nhtsa" | "redbook" | "manual";

export interface DecodedVehicle {
  vin: string;
  year: number | null;
  make: string | null;
  model: string | null;
  trim: string | null;
  bodyClass: string | null;
  engineCylinders: string | null;
  engineDisplacementL: string | null;
  fuelType: string | null;
  transmission: string | null;
  driveType: string | null;
  manufacturer: string | null;
  plantCountry: string | null;
  countryOfManufacture: string | null;
  serialNumber: string | null;
  modelSeries: string | null;
  trimLevel: string | null;
  assemblyPlant: string | null;
  source: DataSource;
  confidence: "high" | "partial" | "low";
  rawErrors: string | null;
}

/** "Additional VIN details": precise facts saved for one exact VIN (every field optional). */
export interface VinDetails {
  description: string | null;
  modelCode: string | null;
  colour: string | null;
  paintCode: string | null;
  buildDate: string | null;      // 'YYYY-MM' or 'YYYY-MM-DD'
  complianceDate: string | null; // 'YYYY-MM' or 'YYYY-MM-DD'
  warrantyStart: string | null;  // ISO date
  engineNumber: string | null;
  extra: { label: string; value: string }[];
}

export interface DecodeResult {
  ok: boolean;
  vehicle?: DecodedVehicle;
  /** Saved details for this exact VIN, if we hold any. */
  additional?: VinDetails;
  /** Position-by-position breakdown (WMI first, then positions 4–17). */
  breakdown?: VinBreakdown;
  error?: string;
}

export interface GarageVehicle extends DecodedVehicle {
  id: string;
  userId: string;
  nickname?: string | null;
  rego?: string | null;
  regoState?: string | null;
  createdAt: string;
}
