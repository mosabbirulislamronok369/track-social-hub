"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import BangladeshLocationPicker from "./BangladeshLocationPicker";
import { BANGLADESH_DISTRICTS, BANGLADESH_DIVISIONS } from "../lib/bangladeshDistricts";
import { loadBangladeshUpazilas, type BangladeshUpazila } from "../lib/bangladeshUpazilas";

export type WeatherLocation = {
  id?: number;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  admin1?: string;
  admin2?: string;
  admin3?: string;
  admin4?: string;
  timezone?: string;
  division?: string;
  district?: string;
  upazila?: string;
  thana?: string;
  locality?: string;
  source?: "gps" | "manual" | "search";
  isCurrentLocation?: boolean;
  postcode?: string;
  accuracyMeters?: number;
};

type GeocodingResponse = { results?: WeatherLocation[] };
type CurrentWeather = {
  time: string;
  interval?: number;
  temperature_2m: number;
  relative_humidity_2m: number;
  apparent_temperature: number;
  is_day: number;
  precipitation: number;
  weather_code: number;
  wind_speed_10m: number;
  wind_direction_10m: number;
};
type HourlyWeather = {
  time: string[];
  temperature_2m: number[];
  precipitation_probability: number[];
  weather_code: number[];
  wind_speed_10m: number[];
};
type DailyWeather = {
  time: string[];
  weather_code: number[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
  sunrise: string[];
  sunset: string[];
  uv_index_max: number[];
  precipitation_probability_max: number[];
};
type ForecastResponse = {
  timezone: string;
  current: CurrentWeather;
  hourly: HourlyWeather;
  daily: DailyWeather;
};

type WeatherDescription = { label: string; icon: string; detail: string };

const DEFAULT_LOCATION: WeatherLocation = {
  name: "Dhaka",
  admin1: "Dhaka Division",
  country: "Bangladesh",
  latitude: 23.8103,
  longitude: 90.4125,
  timezone: "Asia/Dhaka",
};

const WEATHER_STORAGE_KEY = "tsh-weather-location-v2";
const WEATHER_GPS_SESSION_KEY = "tsh-weather-gps-session-v1";

function describeWeather(code: number, isDay = 1): WeatherDescription {
  if (code === 0) return { label: "Clear sky", icon: isDay ? "☀️" : "🌙", detail: "আকাশ পরিষ্কার" };
  if (code === 1) return { label: "Mainly clear", icon: isDay ? "🌤️" : "🌙", detail: "বেশিরভাগ আকাশ পরিষ্কার" };
  if (code === 2) return { label: "Partly cloudy", icon: "⛅", detail: "আংশিক মেঘলা" };
  if (code === 3) return { label: "Overcast", icon: "☁️", detail: "মেঘাচ্ছন্ন" };
  if (code === 45 || code === 48) return { label: "Fog", icon: "🌫️", detail: "কুয়াশা" };
  if ([51, 53, 55, 56, 57].includes(code)) return { label: "Drizzle", icon: "🌦️", detail: "গুঁড়ি গুঁড়ি বৃষ্টি" };
  if ([61, 63, 65, 66, 67].includes(code)) return { label: "Rain", icon: "🌧️", detail: "বৃষ্টি" };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: "Snow", icon: "🌨️", detail: "তুষারপাত" };
  if ([80, 81, 82].includes(code)) return { label: "Rain showers", icon: "🌧️", detail: "বৃষ্টির ঝাপটা" };
  if ([95, 96, 99].includes(code)) return { label: "Thunderstorm", icon: "⛈️", detail: "বজ্রসহ বৃষ্টি" };
  return { label: "Changing conditions", icon: "🌡️", detail: "আবহাওয়া পরিবর্তনশীল" };
}

function compassDirection(degrees: number): string {
  const directions = ["উত্তর", "উত্তর-পূর্ব", "পূর্ব", "দক্ষিণ-পূর্ব", "দক্ষিণ", "দক্ষিণ-পশ্চিম", "পশ্চিম", "উত্তর-পশ্চিম"];
  return directions[Math.round(degrees / 45) % 8];
}

function formatHour(value: string): string {
  const time = value.split("T")[1] ?? value;
  const [hourText, minuteText = "00"] = time.split(":");
  const hour = Number(hourText);
  if (!Number.isFinite(hour)) return time;
  const suffix = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 || 12;
  return `${hour12}:${minuteText} ${suffix}`;
}

function formatWeekday(value: string, index: number): string {
  if (index === 0) return "আজ";
  if (index === 1) return "আগামীকাল";
  const date = new Date(`${value}T12:00:00Z`);
  return new Intl.DateTimeFormat("bn-BD", { weekday: "short", timeZone: "UTC" }).format(date);
}

function uvLabel(value: number): string {
  if (value < 3) return "কম";
  if (value < 6) return "মাঝারি";
  if (value < 8) return "উচ্চ";
  if (value < 11) return "খুব বেশি";
  return "অতি উচ্চ";
}

function formatLocation(location: WeatherLocation): string {
  const values = [location.locality, location.thana, location.upazila, location.district, location.division, location.name, location.admin1, location.country];
  const unique = values.filter((value): value is string => Boolean(value?.trim()))
    .filter((value, index, all) => all.findIndex((other) => other.toLocaleLowerCase() === value.toLocaleLowerCase()) === index);
  return unique.join(", ") || `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`;
}

function normalizeAdminName(value: string): string {
  return value.toLocaleLowerCase("en")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(district|division|upazila|zilla|zila)\b/g, "")
    .replace(/[^a-z0-9\u0980-\u09ff]/g, "");
}

type ReverseGeocodeResult = {
  countryName?: string;
  countryCode?: string;
  principalSubdivision?: string;
  city?: string;
  locality?: string;
  postcode?: string;
  plusCode?: string;
  localityInfo?: { administrative?: Array<{ name?: string; description?: string }> };
};

async function reverseGeocodeCurrentPosition(
  latitude: number,
  longitude: number,
  knownUpazilas: BangladeshUpazila[],
  accuracyMeters?: number,
): Promise<WeatherLocation> {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    localityLanguage: "bn",
  });
  // This client-side endpoint is called only after the user explicitly requests GPS location.
  const response = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?${params.toString()}`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Location name lookup failed (${response.status}).`);
  const data = (await response.json()) as ReverseGeocodeResult;
  const adminNames = [
    ...(data.localityInfo?.administrative ?? []).map((item) => item.name || item.description || ""),
    data.principalSubdivision || "",
    data.city || "",
    data.locality || "",
  ].filter(Boolean);
  const findName = (values: Array<{ en: string; bn: string }>) => {
    for (const adminName of adminNames) {
      const target = normalizeAdminName(adminName);
      const match = values.find((item) => {
        const en = normalizeAdminName(item.en);
        const bn = normalizeAdminName(item.bn);
        return target === en || target === bn || (en.length > 3 && target.includes(en)) || (bn.length > 3 && target.includes(bn));
      });
      if (match) return match;
    }
    return undefined;
  };
  const divisionMatch = findName(BANGLADESH_DIVISIONS);
  const districtMatch = findName(BANGLADESH_DISTRICTS);
  const upazilaMatch = knownUpazilas.find((item) => adminNames.some((adminName) => {
    const target = normalizeAdminName(adminName);
    return target === normalizeAdminName(item.en) || target === normalizeAdminName(item.bn);
  }));
  const knownAdminNames = new Set([
    ...BANGLADESH_DIVISIONS.flatMap((item) => [normalizeAdminName(item.en), normalizeAdminName(item.bn)]),
    ...BANGLADESH_DISTRICTS.flatMap((item) => [normalizeAdminName(item.en), normalizeAdminName(item.bn)]),
    ...knownUpazilas.flatMap((item) => [normalizeAdminName(item.en), normalizeAdminName(item.bn)]),
  ]);
  const lowerAdminName = (data.localityInfo?.administrative ?? [])
    .map((item) => item.name || item.description || "")
    .reverse()
    .find((name) => name && !knownAdminNames.has(normalizeAdminName(name))
      && normalizeAdminName(name) !== normalizeAdminName(data.locality || "")
      && normalizeAdminName(name) !== normalizeAdminName(data.city || ""));
  const locality = data.locality?.trim() || data.city?.trim() || "";
  const redundantLocality = [divisionMatch?.en, divisionMatch?.bn, districtMatch?.en, districtMatch?.bn, upazilaMatch?.en, upazilaMatch?.bn]
    .some((value) => value && normalizeAdminName(value) === normalizeAdminName(locality));
  return {
    name: locality || upazilaMatch?.bn || districtMatch?.bn || data.principalSubdivision || "GPS location",
    latitude,
    longitude,
    country: data.countryName || (data.countryCode === "BD" ? "বাংলাদেশ" : undefined),
    division: divisionMatch?.bn || data.principalSubdivision || undefined,
    district: districtMatch?.bn,
    upazila: upazilaMatch?.bn,
    thana: lowerAdminName,
    locality: locality && !redundantLocality ? locality : undefined,
    postcode: data.postcode,
    source: "gps",
    isCurrentLocation: true,
    accuracyMeters,
    timezone: "auto",
  };
}

function MetricCard({ label, value, hint, icon }: { label: string; value: string; hint: string; icon: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.045] p-4 shadow-[0_14px_35px_-25px_rgba(0,0,0,.8)]">
      <div className="flex items-center justify-between gap-2 text-sm text-white/55">
        <span>{label}</span><span className="text-xl" aria-hidden="true">{icon}</span>
      </div>
      <div className="mt-2 text-2xl font-bold tracking-tight text-white">{value}</div>
      <div className="mt-1 text-xs text-white/40">{hint}</div>
    </div>
  );
}

export default function WeatherDashboard() {
  const [location, setLocation] = useState<WeatherLocation>(DEFAULT_LOCATION);
  const [weather, setWeather] = useState<ForecastResponse | null>(null);
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<WeatherLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const weatherAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  const loadWeather = useCallback(async (place: WeatherLocation, quiet = false) => {
    weatherAbortRef.current?.abort();
    const controller = new AbortController();
    weatherAbortRef.current = controller;
    if (!quiet) setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        latitude: String(place.latitude),
        longitude: String(place.longitude),
        current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m",
        hourly: "temperature_2m,precipitation_probability,weather_code,wind_speed_10m",
        daily: "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max",
        timezone: "auto",
        forecast_days: "7",
        temperature_unit: "celsius",
        wind_speed_unit: "kmh",
      });
      const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`Weather service returned ${response.status}.`);
      const data = (await response.json()) as ForecastResponse;
      if (!data.current || !data.hourly || !data.daily) throw new Error("Weather data is incomplete. Please refresh.");
      setWeather(data);
      setLocation(place);
      setLastUpdated(new Date());
      try {
        if (place.source === "gps" || place.isCurrentLocation) {
          window.sessionStorage.setItem(WEATHER_GPS_SESSION_KEY, JSON.stringify(place));
          window.localStorage.removeItem(WEATHER_STORAGE_KEY);
        } else {
          window.localStorage.setItem(WEATHER_STORAGE_KEY, JSON.stringify(place));
          window.sessionStorage.removeItem(WEATHER_GPS_SESSION_KEY);
        }
      } catch { /* Browser storage is optional. */ }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "আবহাওয়ার তথ্য লোড করা যায়নি। আবার চেষ্টা করো।");
    } finally {
      if (weatherAbortRef.current === controller && !controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let initial = DEFAULT_LOCATION;
    try {
      const gpsSaved = window.sessionStorage.getItem(WEATHER_GPS_SESSION_KEY);
      const manualSaved = window.localStorage.getItem(WEATHER_STORAGE_KEY);
      const legacySaved = window.localStorage.getItem("tsh-weather-location-v1");
      const saved = gpsSaved || manualSaved || legacySaved;
      if (saved) {
        const parsed = JSON.parse(saved) as WeatherLocation;
        if (parsed && Number.isFinite(parsed.latitude) && Number.isFinite(parsed.longitude) && parsed.name) {
          initial = parsed;
          if (!gpsSaved && !manualSaved) {
            window.localStorage.setItem(WEATHER_STORAGE_KEY, JSON.stringify(parsed));
          }
        }
      }
    } catch { /* Use the default city when saved data is unavailable. */ }
    void loadWeather(initial);
    return () => weatherAbortRef.current?.abort();
  }, [loadWeather]);

  useEffect(() => {
    const timer = window.setInterval(() => void loadWeather(location, true), 15 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [location, loadWeather]);

  const searchLocation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setError("কমপক্ষে ২ অক্ষরের কোনো শহর বা এলাকার নাম লিখো।");
      return;
    }
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setSearching(true);
    setError(null);
    setSuggestions([]);
    try {
      const params = new URLSearchParams({ name: trimmed, count: "7", language: "en", format: "json" });
      const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`, { signal: controller.signal });
      if (!response.ok) throw new Error("Location search is temporarily unavailable.");
      const data = (await response.json()) as GeocodingResponse;
      const results = (data.results ?? []).filter((item) => Number.isFinite(item.latitude) && Number.isFinite(item.longitude));
      if (!results.length) {
        setError("এই নামে কোনো জায়গা পাওয়া যায়নি। অন্য বানানে চেষ্টা করো।");
      } else if (results.length === 1) {
        await loadWeather(results[0]);
        setSuggestions([]);
        setQuery("");
      } else {
        setSuggestions(results);
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Location search করা যায়নি।");
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setError("এই browser-এ GPS location support নেই। HTTPS page থেকে চেষ্টা করো অথবা জায়গা Search করো।");
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        void (async () => {
          let place: WeatherLocation = {
            name: "GPS location",
            latitude,
            longitude,
            country: "বাংলাদেশ",
            source: "gps",
            isCurrentLocation: true,
            accuracyMeters: position.coords.accuracy,
            timezone: "auto",
          };
          let knownUpazilas: BangladeshUpazila[] = [];
          try { knownUpazilas = await loadBangladeshUpazilas(); } catch { /* Reverse lookup can still show locality and division. */ }
          try {
            place = await reverseGeocodeCurrentPosition(latitude, longitude, knownUpazilas, position.coords.accuracy);
          } catch {
            // Keep the exact GPS coordinates even when the reverse-geocoding provider is unavailable.
            place.name = `GPS location (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
          }
          await loadWeather(place);
        })().catch((err: unknown) => {
          setError(err instanceof Error ? err.message : "GPS weather data could not be loaded.");
        }).finally(() => setLocating(false));
      },
      (geoError) => {
        setLocating(false);
        setError(geoError.code === geoError.PERMISSION_DENIED
          ? "Location permission দেওয়া হয়নি। Browser-এর address bar থেকে Location permission Allow করে আবার চেষ্টা করো।"
          : geoError.code === geoError.TIMEOUT
            ? "GPS location পেতে সময় বেশি লাগছে। আবার চেষ্টা করো বা নিচের Division/District/Upazila নির্বাচন করো।"
            : "তোমার GPS location পাওয়া যায়নি। HTTPS connection ও device location চালু আছে কি না দেখো।");
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  };

  const currentDescription = useMemo(
    () => weather ? describeWeather(weather.current.weather_code, weather.current.is_day) : null,
    [weather],
  );

  const upcomingHours = useMemo(() => {
    if (!weather) return [];
    const currentHour = weather.current.time.slice(0, 13);
    let startIndex = weather.hourly.time.findIndex((time) => time >= currentHour);
    if (startIndex < 0) startIndex = 0;
    return weather.hourly.time.slice(startIndex, startIndex + 24).map((time, offset) => {
      const index = startIndex + offset;
      return {
        time,
        temperature: weather.hourly.temperature_2m[index],
        precipitation: weather.hourly.precipitation_probability[index],
        code: weather.hourly.weather_code[index],
      };
    });
  }, [weather]);

  const dailyForecast = weather?.daily.time.map((date, index) => ({
    date,
    code: weather.daily.weather_code[index],
    max: weather.daily.temperature_2m_max[index],
    min: weather.daily.temperature_2m_min[index],
    rain: weather.daily.precipitation_probability_max[index],
    uv: weather.daily.uv_index_max[index],
  })) ?? [];

  return (
    <div className="min-h-screen bg-[#070711] px-4 py-6 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-sky-300/75">Track Social Hub</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Weather</h1>
            <p className="mt-2 text-sm text-white/50">তোমার পছন্দের জায়গার বর্তমান আবহাওয়া ও ৭ দিনের পূর্বাভাস।</p>
          </div>
          <button
            type="button"
            onClick={() => void loadWeather(location)}
            disabled={loading}
            className="inline-flex h-11 items-center justify-center gap-2 self-start rounded-xl border border-white/10 bg-white/[0.06] px-4 text-sm font-semibold text-white/80 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto"
          >
            <span className={loading ? "animate-spin" : ""}>↻</span> Refresh
          </button>
        </header>

        <section className="rounded-3xl border border-white/[0.09] bg-[radial-gradient(circle_at_85%_10%,rgba(56,189,248,.19),transparent_35%),linear-gradient(135deg,rgba(15,23,42,.94),rgba(17,24,39,.72))] p-4 shadow-[0_25px_80px_-45px_rgba(56,189,248,.5)] sm:p-6">
          <form onSubmit={searchLocation} className="flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor="weather-location-search">Search city</label>
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-white/40">⌕</span>
              <input
                id="weather-location-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="শহর বা এলাকার নাম লিখো — যেমন Dhaka, Rajshahi"
                className="h-12 w-full rounded-xl border border-white/10 bg-black/25 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-sky-300/50 focus:ring-2 focus:ring-sky-300/10"
              />
            </div>
            <button type="submit" disabled={searching} className="h-12 rounded-xl bg-sky-400 px-5 text-sm font-bold text-slate-950 transition hover:bg-sky-300 disabled:opacity-50">
              {searching ? "Searching…" : "Search location"}
            </button>
            <button type="button" onClick={useMyLocation} disabled={locating} className="h-12 rounded-xl border border-white/10 bg-white/[0.06] px-4 text-sm font-semibold text-white/80 transition hover:bg-white/10 disabled:opacity-50">
              {locating ? "Locating…" : "◎ My location"}
            </button>
          </form>

          {suggestions.length > 0 && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {suggestions.map((place) => (
                <button
                  type="button"
                  key={`${place.id ?? place.name}-${place.latitude}-${place.longitude}`}
                  onClick={() => { void loadWeather({ ...place, locality: place.name, source: "search" }); setSuggestions([]); setQuery(""); }}
                  className="rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-left transition hover:border-sky-300/40 hover:bg-sky-300/[0.07]"
                >
                  <span className="block text-sm font-semibold text-white">{place.name}</span>
                  <span className="mt-1 block text-xs text-white/45">{[place.admin4, place.admin3, place.admin2, place.admin1, place.country].filter(Boolean).join(", ")}</span>
                </button>
              ))}
            </div>
          )}
          <BangladeshLocationPicker onSelectLocation={(place) => {
            setSuggestions([]);
            setQuery("");
            void loadWeather(place);
          }} />
          {location.isCurrentLocation && (
            <div className="mt-3 rounded-xl border border-emerald-300/20 bg-emerald-300/[0.07] px-4 py-3 text-xs text-emerald-100/80">
              <span className="font-bold text-emerald-200">✓ GPS location detected</span>
              <span className="ml-2">আবহাওয়া তোমার ডিভাইসের GPS coordinates অনুযায়ী দেখানো হচ্ছে। নামের নির্ভুলতা map data-এর ওপর নির্ভর করে।</span>
              {location.postcode && <span className="ml-2">Postcode: {location.postcode}</span>}
            </div>
          )}
          {error && <p role="alert" className="mt-3 rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{error}</p>}
        </section>

        {loading && !weather ? (
          <div className="grid min-h-72 place-items-center rounded-3xl border border-white/[0.08] bg-white/[0.025]">
            <div className="text-center">
              <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-white/15 border-t-sky-300" />
              <p className="mt-4 text-sm text-white/50">আবহাওয়ার তথ্য লোড হচ্ছে…</p>
            </div>
          </div>
        ) : weather && currentDescription ? (
          <>
            <section className="grid gap-4 lg:grid-cols-[1.35fr_.9fr]">
              <div className="relative overflow-hidden rounded-3xl border border-sky-200/15 bg-[linear-gradient(125deg,rgba(14,116,144,.3),rgba(30,41,59,.82)_62%,rgba(15,23,42,.95))] p-5 sm:p-7">
                <div className="pointer-events-none absolute -right-10 -top-12 h-64 w-64 rounded-full bg-sky-300/10 blur-3xl" />
                <div className="relative flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-100/60">Current weather</p>
                    <h2 className="mt-2 truncate text-xl font-bold text-white sm:text-2xl">{formatLocation(location)}</h2>
                    <p className="mt-1 text-sm text-white/45">{weather.current.time.replace("T", "  •  ")} · Local time zone: {weather.timezone}</p>
                    {location.source === "gps" && <p className="mt-1 text-xs text-emerald-200/65">Device GPS location · estimated accuracy ±{Math.max(1, Math.round(location.accuracyMeters ?? 0))} m</p>}
                  </div>
                  <span className="text-5xl drop-shadow sm:text-6xl" role="img" aria-label={currentDescription.label}>{currentDescription.icon}</span>
                </div>
                <div className="relative mt-7 flex flex-wrap items-end gap-x-5 gap-y-2">
                  <div className="text-6xl font-black tracking-[-0.07em] sm:text-7xl">{Math.round(weather.current.temperature_2m)}°</div>
                  <div className="pb-2">
                    <div className="text-lg font-semibold text-white">{currentDescription.label}</div>
                    <div className="mt-1 text-sm text-white/55">অনুভূত হচ্ছে {Math.round(weather.current.apparent_temperature)}°C</div>
                  </div>
                </div>
                <div className="relative mt-7 flex flex-wrap items-center gap-2 text-xs text-white/45">
                  <span className="rounded-full border border-white/10 bg-black/15 px-3 py-1.5">{currentDescription.detail}</span>
                  <span className="rounded-full border border-white/10 bg-black/15 px-3 py-1.5">{weather.current.is_day ? "দিন" : "রাত"}</span>
                  {lastUpdated && <span className="px-1">Updated {lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <MetricCard label="Humidity" value={`${Math.round(weather.current.relative_humidity_2m)}%`} hint="বাতাসের আর্দ্রতা" icon="💧" />
                <MetricCard label="Wind" value={`${Math.round(weather.current.wind_speed_10m)} km/h`} hint={compassDirection(weather.current.wind_direction_10m)} icon="🌬️" />
                <MetricCard label="Rain" value={`${Math.round(upcomingHours[0]?.precipitation ?? 0)}%`} hint="পরবর্তী ঘণ্টার বৃষ্টির সম্ভাবনা" icon="🌧️" />
                <MetricCard label="UV index" value={`${Math.round(dailyForecast[0]?.uv ?? 0)}`} hint={uvLabel(dailyForecast[0]?.uv ?? 0)} icon="🕶️" />
              </div>
            </section>

            <section className="rounded-3xl border border-white/[0.08] bg-white/[0.035] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold">পরবর্তী ২৪ ঘণ্টা</h2>
                  <p className="mt-1 text-xs text-white/40">ঘণ্টাভিত্তিক তাপমাত্রা ও বৃষ্টির সম্ভাবনা</p>
                </div>
                <span className="text-xs text-white/35">{weather.timezone}</span>
              </div>
              <div className="mt-4 flex gap-3 overflow-x-auto pb-2 [scrollbar-width:thin]">
                {upcomingHours.map((hour, index) => {
                  const description = describeWeather(hour.code, 1);
                  return (
                    <div key={`${hour.time}-${index}`} className="min-w-[82px] rounded-2xl border border-white/[0.06] bg-black/15 px-3 py-3 text-center">
                      <div className="text-xs text-white/45">{index === 0 ? "এখন" : formatHour(hour.time)}</div>
                      <div className="my-3 text-2xl">{description.icon}</div>
                      <div className="text-lg font-bold">{Math.round(hour.temperature)}°</div>
                      <div className="mt-1 text-[11px] text-sky-200/65">💧 {Math.round(hour.precipitation ?? 0)}%</div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-3xl border border-white/[0.08] bg-white/[0.035] p-4 sm:p-5">
              <div>
                <h2 className="text-lg font-bold">৭ দিনের পূর্বাভাস</h2>
                <p className="mt-1 text-xs text-white/40">প্রতিদিনের সর্বোচ্চ ও সর্বনিম্ন তাপমাত্রা</p>
              </div>
              <div className="mt-4 divide-y divide-white/[0.06]">
                {dailyForecast.map((day, index) => {
                  const description = describeWeather(day.code);
                  return (
                    <div key={day.date} className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-3 py-3 first:pt-1 last:pb-1">
                      <div className="text-sm font-semibold text-white/80">{formatWeekday(day.date, index)}</div>
                      <div className="text-xl" title={description.label}>{description.icon}</div>
                      <div className="flex items-center justify-end gap-3 text-xs text-white/45"><span>💧 {Math.round(day.rain ?? 0)}%</span><span>UV {Math.round(day.uv ?? 0)}</span></div>
                      <div className="min-w-[88px] text-right text-sm font-semibold"><span className="text-white">{Math.round(day.max)}°</span><span className="ml-2 text-white/40">{Math.round(day.min)}°</span></div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-4">
                <div className="text-sm text-white/50">সূর্যোদয়</div>
                <div className="mt-2 flex items-center gap-3"><span className="text-2xl">🌅</span><span className="text-xl font-bold">{formatHour(weather.daily.sunrise[0])}</span></div>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-4">
                <div className="text-sm text-white/50">সূর্যাস্ত</div>
                <div className="mt-2 flex items-center gap-3"><span className="text-2xl">🌇</span><span className="text-xl font-bold">{formatHour(weather.daily.sunset[0])}</span></div>
              </div>
            </section>
          </>
        ) : null}

        <footer className="pb-5 text-center text-xs text-white/35">
          আবহাওয়ার তথ্য Open-Meteo থেকে। Forecast মডেলভিত্তিক, তাই স্থানীয় পরিস্থিতির সঙ্গে কিছু পার্থক্য হতে পারে।{" "}
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="text-sky-200/65 underline decoration-white/20 underline-offset-4 hover:text-sky-100">Weather data by Open-Meteo</a>
          {lastUpdated && <span> · Last updated {lastUpdated.toLocaleString()}</span>}
        </footer>
      </div>
    </div>
  );
}
