/**
 * Bangladesh upazila locations, cached in this browser for 30 days.
 * Primary static JSON source: Open Admin Data GitHub dataset (CC BY 4.0).
 * Fallback: Open Admin Data API. No Supabase Storage is used.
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

type NameRecord = { local?: unknown; en?: unknown };
type ApiLocationRecord = {
  id?: unknown;
  level?: unknown;
  name?: NameRecord;
  name_local?: unknown;
  name_en?: unknown;
  parent?: { id?: unknown; name?: NameRecord };
  ancestors?: Array<{ level?: unknown; id?: unknown; name?: NameRecord }>;
  parent_id?: unknown;
  parent_name_local?: unknown;
  parent_name_en?: unknown;
  geo?: { lat?: unknown; lon?: unknown };
  lat?: unknown;
  lon?: unknown;
  postal_code?: unknown;
  zip_codes?: unknown;
};

const DATA_URLS = [
  // Known static JSON shape: a top-level array containing all 495 upazila rows.
  "https://raw.githubusercontent.com/open-admin-data/bangladesh-administrative-divisions/main/data/all-upazila.json",
  // API fallback in case raw GitHub is temporarily unavailable.
  "https://api.openadmindata.org/api/v1/bd/upazila.json",
] as const;
const CACHE_KEY = "track-social-hub:bd-upazilas:cc-by-4:v2";
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function asText(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

function normalizeName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en")
    .replace(/[’'`.-]/g, "")
    .replace(/[^a-z0-9\u0980-\u09ff]/g, "");
}

const DISTRICT_ALIASES: Record<string, string[]> = {
  barisal: ["barisal", "barishal"],
  barishal: ["barisal", "barishal"],
  jashore: ["jashore", "jessore"],
  jessore: ["jashore", "jessore"],
  cumilla: ["cumilla", "comilla"],
  comilla: ["cumilla", "comilla"],
  coxsbazar: ["coxsbazar", "coxs bazar", "cox's bazar"],
  chattogram: ["chattogram", "chittagong"],
  chittagong: ["chattogram", "chittagong"],
  bogura: ["bogura", "bogra"],
  bogra: ["bogura", "bogra"],
  jhalakathi: ["jhalakathi", "jhalokathi", "jhalokati"],
  khagrachhari: ["khagrachhari", "khagrachari"],
  netrokona: ["netrokona", "netrakona"],
  moulvibazar: ["moulvibazar", "moulvi bazar"],
  chapainawabganj: ["chapainawabganj", "chapai nawabganj"],
  brahmanbaria: ["brahmanbaria", "brahm anbaria"],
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
    // Caching is optional; this feature does not depend on browser storage.
  }
}

function extractRecords(payload: unknown): ApiLocationRecord[] {
  if (Array.isArray(payload)) return payload as ApiLocationRecord[];
  if (!payload || typeof payload !== "object") return [];
  const root = payload as Record<string, unknown>;
  const candidateKeys = ["upazila", "upazilas", "records", "items", "results", "features"];
  for (const key of candidateKeys) {
    if (Array.isArray(root[key])) return root[key] as ApiLocationRecord[];
  }
  const data = root.data;
  if (Array.isArray(data)) return data as ApiLocationRecord[];
  if (data && typeof data === "object") {
    const nested = data as Record<string, unknown>;
    for (const key of candidateKeys) {
      if (Array.isArray(nested[key])) return nested[key] as ApiLocationRecord[];
    }
  }
  return [];
}

function mapRecord(record: ApiLocationRecord): BangladeshUpazila | null {
  if (record.level !== undefined && Number(record.level) !== 3) return null;
  const id = asText(record.id);
  const en = asText(record.name?.en) || asText(record.name_en);
  const bn = asText(record.name?.local) || asText(record.name_local);
  const districtAncestor = Array.isArray(record.ancestors)
    ? record.ancestors.find((item) => Number(item.level) === 2)
    : undefined;
  const districtEn = asText(record.parent?.name?.en)
    || asText(districtAncestor?.name?.en)
    || asText(record.parent_name_en);
  const districtBn = asText(record.parent?.name?.local)
    || asText(districtAncestor?.name?.local)
    || asText(record.parent_name_local);
  const latitude = Number(record.geo?.lat ?? record.lat);
  const longitude = Number(record.geo?.lon ?? record.lon);
  if (!id || !en || !bn || !districtEn || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < 20 || latitude > 27 || longitude < 88 || longitude > 93) return null;
  const postalCode = Array.isArray(record.zip_codes)
    ? asText(record.zip_codes[0])
    : asText(record.postal_code);
  return { id, en, bn, districtEn, districtBn, latitude, longitude, postalCode: postalCode || undefined };
}

async function fetchRecords(url: string, signal?: AbortSignal): Promise<ApiLocationRecord[]> {
  const response = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal,
    cache: "force-cache",
  });
  if (!response.ok) throw new Error(`${url.includes("githubusercontent") ? "GitHub dataset" : "Open Admin Data API"}: HTTP ${response.status}`);
  const payload: unknown = await response.json();
  const records = extractRecords(payload);
  if (records.length < 400) throw new Error(`উপজেলার ডেটা অসম্পূর্ণ (${records.length} records)`);
  return records;
}

export async function loadBangladeshUpazilas(options: {
  signal?: AbortSignal;
  forceRefresh?: boolean;
} = {}): Promise< BangladeshUpazila[] > {
  if (!options.forceRefresh) {
    const cached = readCache();
    if (cached) return cached;
  }

  const errors: string[] = [];
  for (const url of DATA_URLS) {
    if (options.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    try {
      const rows = await fetchRecords(url, options.signal);
      const unique = Array.from(new Map(
        rows.map(mapRecord).filter((item): item is BangladeshUpazila => item !== null).map((item) => [item.id, item] as const),
      ).values());
      if (unique.length < 400) throw new Error(`উপজেলার ডেটা যাচাই করা যায়নি (${unique.length} records)`);
      unique.sort((a, b) => a.bn.localeCompare(b.bn, "bn-BD"));
      writeCache(unique);
      return unique;
    } catch (error) {
      if (options.signal?.aborted) throw error;
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  throw new Error(`উপজেলার তালিকা লোড হয়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন। ${errors.join(" · ")}`);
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
  const matched = upazilas.filter((item) =>
    variants.has(normalizeName(item.districtEn)) ||
    (!!item.districtBn && variants.has(normalizeName(item.districtBn))),
  );
  return matched.sort((a, b) => a.bn.localeCompare(b.bn, "bn-BD"));
}
