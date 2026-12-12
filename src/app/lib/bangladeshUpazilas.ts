/**
 * Bangladesh upazila locations loaded from Open Admin Data.
 * Dataset: 8 divisions, 64 districts and 495 upazilas; CC BY 4.0.
 * https://openadmindata.org/api/bd/  |  https://github.com/open-admin-data/bangladesh-administrative-divisions
 * A small browser cache avoids repeated downloads. No Supabase Storage is used.
 */

export type BangladeshUpazila = {
  id: string;
  en: string;
  bn: string;
  districtEn: string;
  districtBn: string;
  latitude: number;
  longitude: number;
  postalCode?: string;
};

type ApiLocationRecord = {
  id?: unknown;
  name?: { local?: unknown; en?: unknown };
  name_local?: unknown;
  name_en?: unknown;
  parent?: { id?: unknown; name?: { local?: unknown; en?: unknown } };
  parent_id?: unknown;
  parent_name_local?: unknown;
  parent_name_en?: unknown;
  geo?: { lat?: unknown; lon?: unknown };
  lat?: unknown;
  lon?: unknown;
  postal_code?: unknown;
  zip_codes?: unknown;
};

const API_URL = "https://api.openadmindata.org/api/v1/bd/upazila.json";
const CACHE_KEY = "track-social-hub:bd-upazilas:cc-by-4:v1";
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function asText(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

function normalizeName(value: string): string {
  return value
    .normalize("NFKD")
    .toLocaleLowerCase("en")
    .replace(/[’'`.-]/g, "")
    .replace(/[^a-z0-9\u0980-\u09ff]/g, "");
}

const DISTRICT_ALIASES: Record<string, string[]> = {
  barisal: ["barisal", "barishal"],
  jashore: ["jashore", "jessore"],
  cumilla: ["cumilla", "comilla"],
  coxsbazar: ["coxsbazar", "coxs bazar", "cox's bazar", "coxsbazar"],
  chattogram: ["chattogram", "chittagong"],
  bogura: ["bogura", "bogra"],
  jhalakathi: ["jhalakathi", "jhalokathi", "jhalokati"],
  khagrachhari: ["khagrachhari", "khagrachari"],
  netrokona: ["netrokona", "netrakona"],
  moulvibazar: ["moulvibazar", "moulvi bazar"],
  chapainawabganj: ["chapainawabganj", "chapai nawabganj"],
  chandpur: ["chandpur"],
  brahmanbaria: ["brahmanbaria"],
};

function getDistrictVariants(name: string): Set<string> {
  const key = normalizeName(name);
  const aliases = DISTRICT_ALIASES[key] || [name];
  return new Set([key, ...aliases.map(normalizeName)]);
}

function readCache(): BangladeshUpazila[] | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; data?: BangladeshUpazila[] };
    if (!parsed.savedAt || Date.now() - parsed.savedAt > CACHE_TTL_MS) return null;
    if (!Array.isArray(parsed.data) || parsed.data.length < 400) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCache(data: BangladeshUpazila[]) {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // The location cache is optional. The feature still works without local storage.
  }
}

function extractRecords(payload: unknown): ApiLocationRecord[] {
  if (Array.isArray(payload)) return payload as ApiLocationRecord[];
  if (!payload || typeof payload !== "object") return [];
  const root = payload as Record<string, unknown>;
  const data = root.data;
  if (Array.isArray(data)) return data as ApiLocationRecord[];
  if (data && typeof data === "object") {
    const nested = data as Record<string, unknown>;
    for (const key of ["upazila", "upazilas", "records", "items"]) {
      if (Array.isArray(nested[key])) return nested[key] as ApiLocationRecord[];
    }
  }
  for (const key of ["upazila", "upazilas", "records", "items"]) {
    if (Array.isArray(root[key])) return root[key] as ApiLocationRecord[];
  }
  return [];
}

function mapRecord(record: ApiLocationRecord): BangladeshUpazila | null {
  const id = asText(record.id);
  const en = asText(record.name?.en) || asText(record.name_en);
  const bn = asText(record.name?.local) || asText(record.name_local);
  const districtEn = asText(record.parent?.name?.en) || asText(record.parent_name_en);
  const districtBn = asText(record.parent?.name?.local) || asText(record.parent_name_local);
  const latitude = Number(record.geo?.lat ?? record.lat);
  const longitude = Number(record.geo?.lon ?? record.lon);
  if (!id || !en || !bn || !districtEn || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const postalCode = Array.isArray(record.zip_codes)
    ? asText(record.zip_codes[0])
    : asText(record.postal_code);
  return { id, en, bn, districtEn, districtBn, latitude, longitude, postalCode: postalCode || undefined };
}

export async function loadBangladeshUpazilas(options: {
  signal?: AbortSignal;
  forceRefresh?: boolean;
} = {}): Promise< BangladeshUpazila[] > {
  if (!options.forceRefresh) {
    const cached = readCache();
    if (cached) return cached;
  }

  const response = await fetch(API_URL, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: options.signal,
    cache: options.forceRefresh ? "no-store" : "force-cache",
  });
  if (!response.ok) throw new Error(`উপজেলার তালিকা পাওয়া যায়নি (${response.status})`);

  const payload: unknown = await response.json();
  const mapped = extractRecords(payload).map(mapRecord).filter((item): item is BangladeshUpazila => item !== null);
  const unique = Array.from(new Map(mapped.map((item) => [item.id, item])).values());
  if (unique.length < 400) {
    throw new Error("উপজেলার API থেকে সম্পূর্ণ তালিকা পাওয়া যায়নি। আবার চেষ্টা করুন।");
  }
  unique.sort((a, b) => a.bn.localeCompare(b.bn, "bn-BD"));
  writeCache(unique);
  return unique;
}

export function getUpazilasForDistrict(
  upazilas: BangladeshUpazila[],
  district: { en: string; bn?: string } | null | undefined,
): BangladeshUpazila[] {
  if (!district) return [];
  const variants = new Set([
    ...getDistrictVariants(district.en),
    ...(district.bn ? [normalizeName(district.bn)] : []),
  ]);
  return upazilas.filter((item) =>
    variants.has(normalizeName(item.districtEn)) ||
    (!!item.districtBn && variants.has(normalizeName(item.districtBn))),
  );
}
