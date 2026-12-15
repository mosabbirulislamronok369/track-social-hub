"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BANGLADESH_DISTRICTS,
  BANGLADESH_DIVISIONS,
  type BangladeshDistrict,
} from "../lib/bangladeshDistricts";
import {
  getUpazilasForDistrict,
  loadBangladeshUpazilas,
  type BangladeshUpazila,
} from "../lib/bangladeshUpazilas";
import type { WeatherLocation } from "./WeatherDashboard";

type Props = {
  onSelectLocation: (location: WeatherLocation) => void;
};

type GeoResult = {
  id?: number;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  country_code?: string;
  admin1?: string;
  admin2?: string;
  admin3?: string;
  admin4?: string;
  timezone?: string;
  feature_code?: string;
};

type GeoResponse = { results?: GeoResult[] };

export default function BangladeshLocationPicker({ onSelectLocation }: Props) {
  const [upazilas, setUpazilas] = useState<BangladeshUpazila[]>([]);
  const [upazilaLoading, setUpazilaLoading] = useState(true);
  const [upazilaError, setUpazilaError] = useState<string | null>(null);
  const [divisionId, setDivisionId] = useState("");
  const [districtName, setDistrictName] = useState("");
  const [upazilaId, setUpazilaId] = useState("");
  const [areaQuery, setAreaQuery] = useState("");
  const [areaSearching, setAreaSearching] = useState(false);
  const [areaResults, setAreaResults] = useState<GeoResult[]>([]);
  const [areaError, setAreaError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setUpazilaLoading(true);
    loadBangladeshUpazilas()
      .then((rows) => {
        if (!active) return;
        setUpazilas(rows);
        setUpazilaError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setUpazilaError(error instanceof Error ? error.message : "উপজেলার তালিকা লোড করা যায়নি।");
      })
      .finally(() => {
        if (active) setUpazilaLoading(false);
      });
    return () => { active = false; };
  }, []);

  const selectedDivision = useMemo(
    () => BANGLADESH_DIVISIONS.find((item) => item.id === divisionId) ?? null,
    [divisionId],
  );

  const availableDistricts = useMemo(
    () => BANGLADESH_DISTRICTS.filter((item) => item.divisionId === divisionId),
    [divisionId],
  );

  const selectedDistrict = useMemo(
    () => availableDistricts.find((item) => item.en === districtName) ?? null,
    [availableDistricts, districtName],
  );

  const availableUpazilas = useMemo(
    () => getUpazilasForDistrict(upazilas, selectedDistrict),
    [upazilas, selectedDistrict],
  );

  const selectedUpazila = useMemo(
    () => availableUpazilas.find((item) => item.id === upazilaId) ?? null,
    [availableUpazilas, upazilaId],
  );

  const retryUpazilaLoad = async () => {
    setUpazilaLoading(true);
    setUpazilaError(null);
    try {
      const rows = await loadBangladeshUpazilas({ forceRefresh: true });
      setUpazilas(rows);
    } catch (error) {
      setUpazilaError(error instanceof Error ? error.message : "উপজেলার তালিকা লোড করা যায়নি।");
    } finally {
      setUpazilaLoading(false);
    }
  };

  const selectDistrict = (district: BangladeshDistrict) => {
    if (!selectedDivision) return;
    setDistrictName(district.en);
    setUpazilaId("");
    setAreaResults([]);
    setAreaError(null);
    onSelectLocation({
      name: `${district.bn} জেলা`,
      latitude: district.latitude,
      longitude: district.longitude,
      country: "বাংলাদেশ",
      division: selectedDivision.bn,
      district: district.bn,
      source: "manual",
      timezone: "Asia/Dhaka",
    });
  };

  const selectUpazila = (upazila: BangladeshUpazila) => {
    const district = BANGLADESH_DISTRICTS.find((item) => item.en === upazila.districtEn) || selectedDistrict;
    const division = district ? BANGLADESH_DIVISIONS.find((item) => item.id === district.divisionId) : selectedDivision;
    onSelectLocation({
      name: `${upazila.bn} উপজেলা`,
      latitude: upazila.latitude,
      longitude: upazila.longitude,
      country: "বাংলাদেশ",
      division: division?.bn,
      district: upazila.districtBn || district?.bn,
      upazila: upazila.bn,
      postcode: upazila.postalCode,
      source: "manual",
      timezone: "Asia/Dhaka",
    });
  };

  const searchArea = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const term = areaQuery.trim();
    if (term.length < 2) {
      setAreaError("এলাকা / থানা / গ্রাম খুঁজতে কমপক্ষে ২ অক্ষর লিখো।");
      return;
    }
    setAreaSearching(true);
    setAreaError(null);
    setAreaResults([]);
    try {
      const params = new URLSearchParams({
        name: term,
        count: "15",
        language: "bn",
        format: "json",
        countryCode: "BD",
      });
      const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`এলাকা Search service (${response.status})`);
      const data = (await response.json()) as GeoResponse;
      let results = (data.results ?? []).filter((item) =>
        Number.isFinite(item.latitude) && Number.isFinite(item.longitude) && item.country_code?.toUpperCase() === "BD",
      );
      if (selectedDivision) {
        const divisionResults = results.filter((item) =>
          (item.admin1 || "").toLocaleLowerCase("en").includes(selectedDivision.en.toLocaleLowerCase("en")),
        );
        if (divisionResults.length) results = divisionResults;
      }
      if (selectedDistrict) {
        const districtResults = results.filter((item) =>
          (item.admin2 || "").toLocaleLowerCase("en").includes(selectedDistrict.en.toLocaleLowerCase("en")),
        );
        if (districtResults.length) results = districtResults;
      }
      if (!results.length) {
        setAreaError("এই নামে কোনো স্থান পাওয়া যায়নি। GPS Location ব্যবহার করো অথবা অন্য বানানে Search করো।");
      } else {
        setAreaResults(results.slice(0, 8));
      }
    } catch (error) {
      setAreaError(error instanceof Error ? error.message : "এলাকা Search করা যায়নি।");
    } finally {
      setAreaSearching(false);
    }
  };

  const selectArea = (place: GeoResult) => {
    const division = place.admin1 || selectedDivision?.en;
    const district = place.admin2 || selectedDistrict?.en;
    const upazila = place.admin3 || selectedUpazila?.en;
    onSelectLocation({
      id: place.id,
      name: place.name,
      locality: place.name,
      latitude: place.latitude,
      longitude: place.longitude,
      country: "বাংলাদেশ",
      division,
      district,
      upazila,
      thana: place.admin4,
      admin1: division,
      admin2: district,
      admin3: upazila,
      admin4: place.admin4,
      timezone: place.timezone || "Asia/Dhaka",
      source: "search",
    });
    setAreaResults([]);
    setAreaQuery("");
  };

  return (
    <section className="mt-4 rounded-2xl border border-white/[0.08] bg-black/15 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white">বাংলাদেশের নির্দিষ্ট এলাকা নির্বাচন</h3>
          <p className="mt-1 text-xs text-white/45">বিভাগ → জেলা → উপজেলা → থানা / এলাকা / গ্রাম</p>
        </div>
        <span className="rounded-full border border-sky-300/15 bg-sky-300/[0.07] px-3 py-1 text-[10px] font-semibold text-sky-100/70">Manual location</span>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <label className="block text-xs text-white/55">
          বিভাগ
          <select
            value={divisionId}
            onChange={(event) => {
              setDivisionId(event.target.value);
              setDistrictName("");
              setUpazilaId("");
              setAreaResults([]);
            }}
            className="mt-1.5 h-11 w-full rounded-xl border border-white/10 bg-slate-900 px-3 text-sm text-white outline-none focus:border-sky-300/50"
          >
            <option value="">বিভাগ নির্বাচন</option>
            {BANGLADESH_DIVISIONS.map((division) => <option key={division.id} value={division.id}>{division.bn} ({division.en})</option>)}
          </select>
        </label>
        <label className="block text-xs text-white/55">
          জেলা
          <select
            value={districtName}
            disabled={!divisionId}
            onChange={(event) => {
              const district = availableDistricts.find((item) => item.en === event.target.value);
              if (district) selectDistrict(district);
              else { setDistrictName(""); setUpazilaId(""); }
            }}
            className="mt-1.5 h-11 w-full rounded-xl border border-white/10 bg-slate-900 px-3 text-sm text-white outline-none focus:border-sky-300/50 disabled:opacity-40"
          >
            <option value="">জেলা নির্বাচন</option>
            {availableDistricts.map((district) => <option key={district.en} value={district.en}>{district.bn} ({district.en})</option>)}
          </select>
        </label>
        <label className="block text-xs text-white/55">
          উপজেলা
          <select
            value={upazilaId}
            disabled={!selectedDistrict || upazilaLoading || availableUpazilas.length === 0}
            onChange={(event) => {
              const upazila = availableUpazilas.find((item) => item.id === event.target.value);
              setUpazilaId(event.target.value);
              if (upazila) selectUpazila(upazila);
            }}
            className="mt-1.5 h-11 w-full rounded-xl border border-white/10 bg-slate-900 px-3 text-sm text-white outline-none focus:border-sky-300/50 disabled:opacity-40"
          >
            <option value="">{upazilaLoading ? "উপজেলা লোড হচ্ছে…" : "উপজেলা নির্বাচন"}</option>
            {availableUpazilas.map((upazila) => <option key={upazila.id} value={upazila.id}>{upazila.bn} ({upazila.en})</option>)}
          </select>
        </label>
      </div>

      {upazilaError && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/15 bg-amber-300/[0.05] px-3 py-2">
          <p className="text-xs text-amber-100/75">উপজেলার তালিকা পাওয়া যায়নি। জেলা-স্তরের আবহাওয়া দেখা যাবে; এলাকার নাম নিচে Search করতে পারো।</p>
          <button type="button" onClick={() => void retryUpazilaLoad()} disabled={upazilaLoading} className="rounded-lg border border-amber-200/20 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-200/10 disabled:opacity-50">আবার লোড</button>
        </div>
      )}

      <form onSubmit={searchArea} className="mt-3 flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="weather-bd-area-search">থানা, ইউনিয়ন বা গ্রামের নাম</label>
        <input
          id="weather-bd-area-search"
          value={areaQuery}
          onChange={(event) => setAreaQuery(event.target.value)}
          placeholder="থানা / ইউনিয়ন / গ্রাম / এলাকার নাম লিখো"
          className="h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-slate-900/90 px-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-sky-300/50"
        />
        <button type="submit" disabled={areaSearching} className="h-11 rounded-xl border border-sky-300/20 bg-sky-300/10 px-4 text-sm font-semibold text-sky-100 transition hover:bg-sky-300/15 disabled:opacity-50">
          {areaSearching ? "খুঁজছে…" : "এলাকা Search"}
        </button>
      </form>

      {areaResults.length > 0 && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {areaResults.map((place) => (
            <button
              type="button"
              key={`${place.id ?? place.name}-${place.latitude}-${place.longitude}`}
              onClick={() => selectArea(place)}
              className="rounded-xl border border-white/10 bg-white/[0.035] px-3 py-3 text-left transition hover:border-sky-300/35 hover:bg-sky-300/[0.07]"
            >
              <span className="block text-sm font-semibold text-white">{place.name}</span>
              <span className="mt-1 block text-xs text-white/45">{[place.admin4, place.admin3, place.admin2, place.admin1, "বাংলাদেশ"].filter(Boolean).join(" · ")}</span>
            </button>
          ))}
        </div>
      )}
      {areaError && <p role="status" className="mt-2 text-xs text-amber-200/80">{areaError}</p>}
      <p className="mt-3 text-[10px] leading-relaxed text-white/30">স্থানীয় এলাকার Search Open-Meteo Geocoding এবং প্রশাসনিক তালিকা Open Admin Data (CC BY 4.0) থেকে। সব গ্রাম/মহল্লা Geocoding database-এ নাও থাকতে পারে।</p>
    </section>
  );
}
