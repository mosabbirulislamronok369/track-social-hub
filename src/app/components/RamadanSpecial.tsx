"use client";

import { useEffect, useMemo, useState } from "react";
import { BANGLADESH_DISTRICTS, BANGLADESH_DIVISIONS } from "../lib/bangladeshDistricts";
import { getUpazilasForDistrict, loadBangladeshUpazilas, type BangladeshUpazila } from "../lib/bangladeshUpazilas";

type Timings = { Fajr: string; Dhuhr: string; Asr: string; Maghrib: string; Isha: string; Sunrise?: string };
type PrayerDay = { dateKey: string; timings: Timings; readable?: string };
type PrayerBundle = { yesterday: PrayerDay; today: PrayerDay; tomorrow: PrayerDay };
type SavedLocation = { divisionId?: string; districtEn?: string; upazilaId?: string };
type PrayerSchool = "ahle-hadith" | "shafi" | "maliki" | "hanbali" | "hanafi";

const PRAYER_SCHOOLS: { id: PrayerSchool; label: string; apiSchool: "0" | "1" }[] = [
  { id: "ahle-hadith", label: "আহলে হাদিস", apiSchool: "0" },
  { id: "shafi", label: "শাফিঈ", apiSchool: "0" },
  { id: "maliki", label: "মালিকি", apiSchool: "0" },
  { id: "hanbali", label: "হাম্বলি", apiSchool: "0" },
  { id: "hanafi", label: "হানাফি", apiSchool: "1" },
];

const TARGET_KEY = "track-social-hub:ramadan-start-bd:v1";
const RAMADAN_DAYS_KEY = "track-social-hub:ramadan-length-bd:v1";
const CHECKLIST_PREFIX = "track-social-hub:ramadan-checklist:v1:";
const LOCATION_KEY = "track-social-hub:ramadan-location-bd:v3";
const PRAYER_SCHOOL_KEY = "track-social-hub:ramadan-prayer-school:v1";
const DEFAULT_RAMADAN_START = "2027-02-09"; // Expected first fasting day in Bangladesh; moon-sighting dependent.
const BD_TIME_ZONE = "Asia/Dhaka";

const HADITHS = [
  {
    title: "সেহরির বরকত",
    summary: "সেহরি গ্রহণে বরকত রয়েছে—তাই সম্ভব হলে সেহরি বাদ না দেওয়ার আমলটি মনে রাখুন।",
    reference: "সহিহ আল-বুখারি ১৯২৩",
    url: "https://sunnah.com/bukhari/30/32",
    topic: "Suhoor",
  },
  {
    title: "সময় হলে ইফতার",
    summary: "সূর্যাস্তের পর ইফতার দ্রুত করার কথা হাদিসে এসেছে।",
    reference: "সহিহ আল-বুখারি ১৯৫৭",
    url: "https://sunnah.com/bukhari/30/64",
    topic: "Iftar",
  },
  {
    title: "রোজায় কথা ও আচরণ সংযত রাখা",
    summary: "রোজার সময়ে মিথ্যা কথা ও মন্দ কাজ পরিহারের ওপর বিশেষ গুরুত্ব দেওয়া হয়েছে।",
    reference: "সহিহ আল-বুখারি ১৯০৩",
    url: "https://sunnah.com/bukhari/30/13",
    topic: "Character",
  },
  {
    title: "রমজানের রাতের ইবাদত",
    summary: "ঈমান ও সওয়াবের আশায় রমজানে রাতের নামাজ আদায়ের ফজিলত বর্ণিত হয়েছে।",
    reference: "সহিহ আল-বুখারি ২০০৮",
    url: "https://sunnah.com/bukhari/31/1",
    topic: "Night prayer",
  },
  {
    title: "লাইলাতুল কদর অনুসন্ধান",
    summary: "লাইলাতুল কদরকে রমজানের শেষ দশ রাতে অনুসন্ধান করতে বলা হয়েছে।",
    reference: "সহিহ মুসলিম ১১৬৫e",
    url: "https://sunnah.com/muslim/13/271",
    topic: "Last ten nights",
  },
  {
    title: "শেষ দশকে ইতিকাফ",
    summary: "রাসূল ﷺ রমজানের শেষ দশকে ইতিকাফ করতেন—সহিহ বুখারিতে এ আমল বর্ণিত।",
    reference: "সহিহ আল-বুখারি ২০২৫",
    url: "https://sunnah.com/bukhari/33/1",
    topic: "I'tikaf",
  },
  {
    title: "রমজানে কুরআন ও দানশীলতা",
    summary: "রমজানে জিবরীল (আ.)-এর সঙ্গে কুরআন অধ্যয়ন এবং বেশি দানশীল হওয়ার বর্ণনা এসেছে।",
    reference: "সহিহ আল-বুখারি ৬",
    url: "https://sunnah.com/bukhari/1/6",
    topic: "Quran & charity",
  },
  {
    title: "রোজা আত্মসংযমের ঢাল",
    summary: "রোজাদারকে অশালীন কথা ও ঝগড়া থেকে বিরত থাকতে বলা হয়েছে।",
    reference: "সহিহ মুসলিম ১১৫১d",
    url: "https://sunnah.com/muslim/13/212",
    topic: "Fasting manners",
  },
] as const;

const HABITS = [
  { id: "prayer", label: "আজকের ফরজ সালাতগুলো আদায় করেছি" },
  { id: "suhoor", label: "সেহরি গ্রহণ করেছি (সম্ভব হলে)" },
  { id: "fast", label: "আজকের রোজা / রোজার দায়িত্ব পালন করেছি" },
  { id: "quran", label: "কুরআন তিলাওয়াত বা অধ্যয়ন করেছি" },
  { id: "tongue", label: "কথা ও আচরণ সংযত রাখার চেষ্টা করেছি" },
  { id: "iftar", label: "সময় হলে ইফতার করেছি" },
  { id: "night", label: "রাতের নফল নামাজ / কিয়াম আদায় করেছি" },
  { id: "charity", label: "সদকা / কারও উপকার করেছি" },
];

function dhakaDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BD_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value || "00";
  return { year: get("year"), month: get("month"), day: get("day") };
}

function dhakaDateKey(date = new Date()) {
  const parts = dhakaDateParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function addDaysToDateKey(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days, 12));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function alAdhanDate(dateKey: string) {
  const [year, month, day] = dateKey.split("-");
  return `${day}-${month}-${year}`;
}

function prayerTimestamp(dateKey: string, time?: string) {
  if (!time) return Number.NaN;
  const clean = time.split(" ")[0];
  const match = /^(\d{1,2}):(\d{2})/.exec(clean);
  if (!match) return Number.NaN;
  return new Date(`${dateKey}T${match[1].padStart(2, "0")}:${match[2]}:00+06:00`).getTime();
}

function nextPrayerTimestamp(bundle: PrayerBundle | null, prayer: "Fajr" | "Maghrib", now: number) {
  if (!bundle) return null;
  const todayTime = prayerTimestamp(bundle.today.dateKey, bundle.today.timings[prayer]);
  const tomorrowTime = prayerTimestamp(bundle.tomorrow.dateKey, bundle.tomorrow.timings[prayer]);
  if (!Number.isFinite(todayTime) || !Number.isFinite(tomorrowTime)) return null;
  return todayTime > now ? todayTime : tomorrowTime;
}

type PrayerEvent = { key: "Fajr" | "Dhuhr" | "Asr" | "Maghrib" | "Isha"; label: string; at: number };
type PrayerState = { current: PrayerEvent | null; next: PrayerEvent | null };
type ForbiddenPrayerWindow = { title: string; detail: string; endsAt: number };

const PRAYER_LABELS: Record<PrayerEvent["key"], string> = {
  Fajr: "ফজর",
  Dhuhr: "যোহর",
  Asr: "আসর",
  Maghrib: "মাগরিব",
  Isha: "ইশা",
};

function getPrayerState(bundle: PrayerBundle | null, now: number): PrayerState {
  if (!bundle || !now) return { current: null, next: null };
  const days = [bundle.yesterday, bundle.today, bundle.tomorrow];
  const events: PrayerEvent[] = [];
  for (const day of days) {
    for (const key of ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"] as const) {
      const at = prayerTimestamp(day.dateKey, day.timings[key]);
      if (Number.isFinite(at)) events.push({ key, label: PRAYER_LABELS[key], at });
    }
  }
  events.sort((a, b) => a.at - b.at);
  let current: PrayerEvent | null = null;
  let next: PrayerEvent | null = null;
  for (const event of events) {
    if (event.at <= now) current = event;
    else if (!next) next = event;
  }
  return { current, next };
}

function getForbiddenPrayerWindow(bundle: PrayerBundle | null, now: number): ForbiddenPrayerWindow | null {
  if (!bundle || !now) return null;
  const dateKey = bundle.today.dateKey;
  const sunrise = prayerTimestamp(dateKey, bundle.today.timings.Sunrise);
  const dhuhr = prayerTimestamp(dateKey, bundle.today.timings.Dhuhr);
  const asr = prayerTimestamp(dateKey, bundle.today.timings.Asr);
  const maghrib = prayerTimestamp(dateKey, bundle.today.timings.Maghrib);

  // Approximate astronomical windows. The app cannot know the exact moment a user
  // completed Fajr/Asr, so the Asr alert is intentionally labelled as schedule-based.
  if (Number.isFinite(sunrise) && now >= sunrise && now < sunrise + 15 * 60_000) {
    return {
      title: "সূর্যোদয়ের নিষিদ্ধ সময়",
      detail: "সূর্য ওঠার পর প্রায় ১৫ মিনিট নফল সালাত থেকে বিরত থাকুন।",
      endsAt: sunrise + 15 * 60_000,
    };
  }
  if (Number.isFinite(dhuhr) && now >= dhuhr - 5 * 60_000 && now < dhuhr + 2 * 60_000) {
    return {
      title: "যাওয়ালের সতর্ক সময়",
      detail: "মধ্যাহ্নে সূর্য ঢলে পড়ার সংক্ষিপ্ত সময়ে সালাত স্থগিত রাখুন।",
      endsAt: dhuhr + 2 * 60_000,
    };
  }
  if (Number.isFinite(asr) && Number.isFinite(maghrib) && now >= asr && now < maghrib) {
    return {
      title: "আসর–মাগরিব সতর্ক সময়",
      detail: "আসর ফরজ আদায়ের পর সূর্যাস্ত পর্যন্ত নফল সালাত থেকে বিরত থাকার সময়। লাল সতর্কতা আসরের সময়সূচি ধরে দেখানো হচ্ছে।",
      endsAt: maghrib,
    };
  }
  return null;
}

function formatPrayerCountdown(target: number | null, now: number) {
  if (!target) return "—";
  const seconds = Math.max(0, Math.floor((target - now) / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  const clock = [hours, minutes, remainder].map((value) => String(value).padStart(2, "0")).join(":");
  const bnClock = clock.replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
  if (days > 0) return `${days.toLocaleString("bn-BD")} দিন ${bnClock}`;
  return bnClock;
}

function formatDhakaDate(date = new Date()) {
  return new Intl.DateTimeFormat("bn-BD", {
    timeZone: BD_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatTime(value?: string) {
  if (!value) return "—";
  const clean = value.split(" ")[0];
  const [hour, minute] = clean.split(":").map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return clean;
  const period = hour < 12 ? "সকাল" : hour < 15 ? "দুপুর" : hour < 18 ? "বিকাল" : "রাত";
  const displayHour = hour % 12 || 12;
  const bn = (number: number | string) => String(number).replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
  return `${period} ${bn(displayHour)}:${bn(String(minute).padStart(2, "0"))}`;
}

function dateKeyDifference(fromDateKey: string, toDateKey: string) {
  const parse = (value: string) => {
    const [year, month, day] = value.split("-").map(Number);
    return Date.UTC(year, month - 1, day);
  };
  return Math.floor((parse(toDateKey) - parse(fromDateKey)) / 86400000);
}

function banglaNumber(value: number) {
  return String(value).replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
}

function countdownTarget(dateText: string) {
  // Construct midnight in Bangladesh regardless of the visitor's browser timezone.
  return new Date(`${dateText}T00:00:00+06:00`).getTime();
}

function readChecklist(dateKey: string): Record<string, boolean> {
  try {
    const value = JSON.parse(window.localStorage.getItem(`${CHECKLIST_PREFIX}${dateKey}`) || "{}") as Record<string, unknown>;
    return Object.fromEntries(HABITS.map((habit) => [habit.id, value[habit.id] === true]));
  } catch {
    return {};
  }
}

function remainingText(milliseconds: number) {
  if (milliseconds <= 0) return null;
  const totalSeconds = Math.floor(milliseconds / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds };
}

function errorMessage(error: unknown) {
  if (error && typeof error === "object" && "message" in error) return String((error as { message: unknown }).message);
  return "সময় পাওয়া যায়নি। পরে আবার চেষ্টা করুন।";
}

export default function RamadanSpecial() {
  const [targetDate, setTargetDate] = useState(DEFAULT_RAMADAN_START);
  const [ramadanDays, setRamadanDays] = useState<29 | 30>(30);
  const [now, setNow] = useState(0);
  const [divisionId, setDivisionId] = useState("6");
  const [districtEn, setDistrictEn] = useState("Dhaka");
  const [upazilaId, setUpazilaId] = useState("");
  const [upazilas, setUpazilas] = useState<BangladeshUpazila[]>([]);
  const [upazilasLoading, setUpazilasLoading] = useState(true);
  const [upazilasError, setUpazilasError] = useState("");
  const [upazilaReload, setUpazilaReload] = useState(0);
  const [prayerSchool, setPrayerSchool] = useState<PrayerSchool>("hanafi");
  const [locationReady, setLocationReady] = useState(false);
  const [timings, setTimings] = useState<PrayerBundle | null>(null);
  const [timingsLoading, setTimingsLoading] = useState(true);
  const [timingsError, setTimingsError] = useState("");
  const [timingsReload, setTimingsReload] = useState(0);
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [checklistReady, setChecklistReady] = useState(false);
  const [showDateSettings, setShowDateSettings] = useState(false);
  const todayKey = dhakaDateKey();
  const districtOptions = BANGLADESH_DISTRICTS.filter((item) => item.divisionId === divisionId);
  const selectedDistrict = districtOptions.find((item) => item.en === districtEn) || districtOptions[0] || null;
  const upazilaOptions = useMemo(() => getUpazilasForDistrict(upazilas, selectedDistrict), [upazilas, selectedDistrict?.en, selectedDistrict?.bn]);
  const selectedUpazila = upazilaOptions.find((item) => item.id === upazilaId) || null;
  const prayerLocation = selectedUpazila || selectedDistrict;
  const prayerSchoolApiValue = PRAYER_SCHOOLS.find((item) => item.id === prayerSchool)?.apiSchool || "1";
  const remaining = targetDate ? countdownTarget(targetDate) - now : 0;
  const ramadanElapsedDays = targetDate ? dateKeyDifference(targetDate, todayKey) : -1;
  const currentRamadanDay = ramadanElapsedDays >= 0 && ramadanElapsedDays < ramadanDays ? ramadanElapsedDays + 1 : null;
  const nextFajrAt = nextPrayerTimestamp(timings, "Fajr", now);
  const nextMaghribAt = nextPrayerTimestamp(timings, "Maghrib", now);
  const prayerState = useMemo(() => getPrayerState(timings, now), [timings, now]);
  const forbiddenPrayerWindow = useMemo(() => getForbiddenPrayerWindow(timings, now), [timings, now]);

  useEffect(() => {
    try {
      const savedDate = window.localStorage.getItem(TARGET_KEY);
      if (savedDate && /^\d{4}-\d{2}-\d{2}$/.test(savedDate)) setTargetDate(savedDate);
      const savedRamadanDays = Number(window.localStorage.getItem(RAMADAN_DAYS_KEY));
      if (savedRamadanDays === 29 || savedRamadanDays === 30) setRamadanDays(savedRamadanDays);
      const savedLocation = JSON.parse(window.localStorage.getItem(LOCATION_KEY) || window.localStorage.getItem("track-social-hub:ramadan-location-bd:v2") || "null") as SavedLocation | null;
      if (savedLocation?.divisionId && BANGLADESH_DIVISIONS.some((item) => item.id === savedLocation.divisionId)) {
        setDivisionId(savedLocation.divisionId);
        const savedDistrictExists = BANGLADESH_DISTRICTS.some((item) => item.divisionId === savedLocation.divisionId && item.en === savedLocation.districtEn);
        if (savedDistrictExists && savedLocation.districtEn) setDistrictEn(savedLocation.districtEn);
        else setDistrictEn(BANGLADESH_DISTRICTS.find((item) => item.divisionId === savedLocation.divisionId)?.en || "");
        if (savedLocation.upazilaId) setUpazilaId(savedLocation.upazilaId);
      }
      const savedSchool = window.localStorage.getItem(PRAYER_SCHOOL_KEY) as PrayerSchool | null;
      if (savedSchool && PRAYER_SCHOOLS.some((item) => item.id === savedSchool)) setPrayerSchool(savedSchool);
      setChecklist(readChecklist(dhakaDateKey()));
    } catch {
      setChecklist({});
    }
    setChecklistReady(true);
    setLocationReady(true);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setUpazilasLoading(true);
    setUpazilasError("");
    void loadBangladeshUpazilas({ signal: controller.signal, forceRefresh: upazilaReload > 0 })
      .then((rows) => { if (!controller.signal.aborted) setUpazilas(rows); })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          setUpazilasError(errorMessage(loadError));
          setUpazilas([]);
        }
      })
      .finally(() => { if (!controller.signal.aborted) setUpazilasLoading(false); });
    return () => controller.abort();
  }, [upazilaReload]);

  useEffect(() => {
    if (upazilasLoading || upazilaOptions.length === 0) return;
    if (!upazilaOptions.some((item) => item.id === upazilaId)) setUpazilaId(upazilaOptions[0].id);
  }, [upazilasLoading, upazilaOptions, upazilaId]);

  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!locationReady || !selectedDistrict) return;
    try {
      window.localStorage.setItem(LOCATION_KEY, JSON.stringify({ divisionId, districtEn: selectedDistrict.en, upazilaId }));
    } catch {
      // Location preference is optional and remains local to this browser.
    }
  }, [divisionId, districtEn, upazilaId, selectedDistrict, locationReady]);

  useEffect(() => {
    try { window.localStorage.setItem(PRAYER_SCHOOL_KEY, prayerSchool); } catch { /* optional local preference */ }
  }, [prayerSchool]);

  useEffect(() => {
    if (!checklistReady) return;
    try {
      window.localStorage.setItem(`${CHECKLIST_PREFIX}${todayKey}`, JSON.stringify(checklist));
    } catch {
      // Checklist is intentionally browser-local to avoid Supabase database/storage usage.
    }
  }, [checklist, checklistReady, todayKey]);

  useEffect(() => {
    if (!prayerLocation) return;
    const today = dhakaDateKey();
    const yesterday = addDaysToDateKey(today, -1);
    const tomorrow = addDaysToDateKey(today, 1);
    const controller = new AbortController();

    async function getDay(dateKey: string): Promise<PrayerDay> {
      const params = new URLSearchParams({
        latitude: String(prayerLocation.latitude),
        longitude: String(prayerLocation.longitude),
        method: "1",
        school: prayerSchoolApiValue,
        timezonestring: BD_TIME_ZONE,
      });
      const url = `https://api.aladhan.com/v1/timings/${alAdhanDate(dateKey)}?${params.toString()}`;
      const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
      if (!response.ok) throw new Error(`Prayer time API returned ${response.status}.`);
      const payload = await response.json() as {
        code?: number;
        data?: { timings?: Timings; date?: { readable?: string } };
      };
      if (payload.code !== 200 || !payload.data?.timings?.Fajr || !payload.data.timings.Dhuhr || !payload.data.timings.Asr || !payload.data.timings.Maghrib || !payload.data.timings.Isha) {
        throw new Error("নির্বাচিত এলাকার পূর্ণ নামাজের সময় পাওয়া যায়নি।");
      }
      return { dateKey, timings: payload.data.timings, readable: payload.data.date?.readable };
    }

    async function loadTimes() {
      setTimingsLoading(true);
      setTimingsError("");
      setTimings(null);
      try {
        const [yesterdayData, todayData, tomorrowData] = await Promise.all([
          getDay(yesterday),
          getDay(today),
          getDay(tomorrow),
        ]);
        if (!controller.signal.aborted) setTimings({ yesterday: yesterdayData, today: todayData, tomorrow: tomorrowData });
      } catch (loadError) {
        if (!controller.signal.aborted) setTimingsError(errorMessage(loadError));
      } finally {
        if (!controller.signal.aborted) setTimingsLoading(false);
      }
    }

    void loadTimes();
    return () => controller.abort();
  }, [prayerLocation?.latitude, prayerLocation?.longitude, prayerSchoolApiValue, timingsReload, todayKey]);

  const countdown = useMemo(() => (now > 0 ? remainingText(remaining) : null), [remaining, now]);
  const checkedCount = HABITS.filter((habit) => checklist[habit.id]).length;
  const progressPercent = Math.round((checkedCount / HABITS.length) * 100);
  const estimatedDateLabel = new Date(`${targetDate}T12:00:00+06:00`).toLocaleDateString("bn-BD", {
    timeZone: BD_TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  function saveTargetDate(value: string, days: 29 | 30) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    setTargetDate(value);
    setRamadanDays(days);
    setNow(Date.now());
    setShowDateSettings(false);
    try {
      window.localStorage.setItem(TARGET_KEY, value);
      window.localStorage.setItem(RAMADAN_DAYS_KEY, String(days));
    } catch { /* optional local setting */ }
  }

  function toggleHabit(id: string) {
    setChecklist((current) => ({ ...current, [id]: !current[id] }));
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6 lg:px-8">
      <section className="relative isolate overflow-hidden rounded-[28px] border border-emerald-200/15 bg-[radial-gradient(ellipse_at_82%_10%,rgba(251,191,36,0.18),transparent_34%),linear-gradient(135deg,rgba(5,46,35,0.96),rgba(8,18,23,0.98)_62%,rgba(20,33,34,0.96))] p-5 shadow-2xl shadow-black/20 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full border border-amber-100/10" />
        <div className="pointer-events-none absolute -right-7 -top-10 h-44 w-44 rounded-full border border-amber-100/[0.07]" />
        <div className="relative grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.25em] text-amber-200/70">Track Social Hub · Ramadan Special</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-white sm:text-4xl">রমজানের প্রস্তুতি ও আমল</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-white/60">বাংলাদেশ সময় (Asia/Dhaka) অনুযায়ী রমজান স্ট্যাটাস, বিভাগ–জেলা–উপজেলা অনুযায়ী নামাজ, সাহরি ও ইফতারের আনুমানিক সময়, দৈনিক অভ্যাস এবং সহিহ হাদিসের নির্দেশনা।</p>
            <p className="mt-4 text-sm font-semibold text-emerald-100/80">{currentRamadanDay ? `রমজানের ${banglaNumber(currentRamadanDay)}তম দিন` : "সম্ভাব্য প্রথম রোজা"} · {estimatedDateLabel}</p>
            <p className="mt-1 text-[11px] text-white/40">বাংলাদেশের অনলাইন ক্যালেন্ডারে ৮–৯ ফেব্রুয়ারি ২০২৭—দুই ধরনের পূর্বাভাস আছে। এখানে ৯ ফেব্রুয়ারি default; চাঁদ দেখা ও জাতীয় চাঁদ দেখা কমিটির ঘোষণাই চূড়ান্ত। প্রয়োজনে “তারিখ ঠিক করুন” থেকে বদলান।</p>
          </div>
          <div className="min-w-0 rounded-2xl border border-white/10 bg-black/20 p-4 backdrop-blur-xl sm:min-w-[310px] sm:p-5">
            <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-100/55">Ramadan Status · Bangladesh</span><button type="button" onClick={() => setShowDateSettings((value) => !value)} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] font-bold text-white/60 hover:bg-white/5">তারিখ ঠিক করুন</button></div>
            {currentRamadanDay ? (
              <div className="mt-4 rounded-2xl border border-emerald-200/15 bg-emerald-200/[0.08] px-4 py-5 text-center">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-100/60">Ramadan Day</p>
                <p className="mt-2 text-3xl font-black text-white sm:text-4xl">আজ {banglaNumber(currentRamadanDay)} রমজান</p>
                <p className="mt-1 text-[11px] text-emerald-100/55">প্রথম রোজার তারিখ থেকে বাংলাদেশ সময় অনুযায়ী গণনা</p>
              </div>
            ) : ramadanElapsedDays >= ramadanDays ? (
              <p className="mt-4 rounded-xl bg-emerald-300/10 px-3 py-4 text-center text-sm font-bold text-emerald-100">নির্ধারিত রমজান সময়কাল পার হয়েছে। ঈদের তারিখ স্থানীয় চাঁদ দেখা অনুযায়ী নির্ধারিত হবে।</p>
            ) : countdown ? (
              <div className="mt-4 grid grid-cols-4 gap-2">
                {[{ label: "দিন", value: countdown.days }, { label: "ঘণ্টা", value: countdown.hours }, { label: "মিনিট", value: countdown.minutes }, { label: "সেকেন্ড", value: countdown.seconds }].map((item) => (
                  <div key={item.label} className="rounded-xl border border-amber-100/10 bg-white/[0.045] px-2 py-3 text-center"><p className="text-2xl font-black tabular-nums text-white sm:text-3xl">{item.value.toLocaleString("bn-BD", { minimumIntegerDigits: item.label === "দিন" ? 1 : 2 })}</p><p className="mt-1 text-[10px] text-amber-100/45">{item.label}</p></div>
                ))}
              </div>
            ) : <p className="mt-4 rounded-xl bg-emerald-300/10 px-3 py-4 text-center text-sm font-bold text-emerald-100">রমজানের তারিখ যাচাই করুন।</p>}
            {showDateSettings && <form className="mt-3 flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); const input = event.currentTarget.elements.namedItem("ramadanDate") as HTMLInputElement | null; const length = event.currentTarget.elements.namedItem("ramadanDays") as HTMLSelectElement | null; if (input?.value && length) saveTargetDate(input.value, Number(length.value) === 29 ? 29 : 30); }}><input name="ramadanDate" type="date" defaultValue={targetDate} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#10221d] px-3 py-2 text-xs text-white"/><select name="ramadanDays" defaultValue={String(ramadanDays)} aria-label="রমজানের দিনসংখ্যা" className="rounded-lg border border-white/10 bg-[#10221d] px-3 py-2 text-xs text-white"><option value="29">২৯ দিন</option><option value="30">৩০ দিন</option></select><button type="submit" className="rounded-lg bg-amber-200 px-3 py-2 text-xs font-black text-[#172016]">Save</button></form>}
          </div>
        </div>
        <div className="relative mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4 text-[11px] text-white/45"><span className="rounded-full border border-emerald-100/15 bg-emerald-200/[0.06] px-3 py-1.5">{formatDhakaDate()}</span><span>বাংলাদেশ সময় · UTC+6</span></div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-5 sm:p-6">
          <div className="flex flex-col gap-3">
            <div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-sky-200/55">Bangladesh prayer timings</p><h2 className="mt-1 text-xl font-black text-white">নামাজ, সাহরি ও ইফতারের সময়</h2></div>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              <label className="text-xs text-white/55">বিভাগ<select value={divisionId} onChange={(event) => { const nextDivision = event.target.value; setDivisionId(nextDivision); const firstDistrict = BANGLADESH_DISTRICTS.find((item) => item.divisionId === nextDivision); setDistrictEn(firstDistrict?.en || ""); setUpazilaId(""); }} className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#10101a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40">{BANGLADESH_DIVISIONS.map((item) => <option key={item.id} value={item.id}>{item.bn} · {item.en}</option>)}</select></label>
              <label className="text-xs text-white/55">জেলা<select value={selectedDistrict?.en || ""} onChange={(event) => { setDistrictEn(event.target.value); setUpazilaId(""); }} className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#10101a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40">{districtOptions.map((item) => <option key={item.en} value={item.en}>{item.bn} · {item.en}</option>)}</select></label>
              <label className="text-xs text-white/55">উপজেলা<select value={selectedUpazila?.id || ""} onChange={(event) => setUpazilaId(event.target.value)} disabled={upazilasLoading || upazilaOptions.length === 0} className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#10101a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40 disabled:opacity-50"><option value="">{upazilasLoading ? "উপজেলার তালিকা লোড হচ্ছে…" : "উপজেলা নির্বাচন করুন"}</option>{upazilaOptions.map((item) => <option key={item.id} value={item.id}>{item.bn} · {item.en}</option>)}</select></label>
            </div>
            {upazilasError && <p className="text-[11px] text-amber-100/70">উপজেলার তালিকা লোড হয়নি। <button type="button" onClick={() => setUpazilaReload((value) => value + 1)} className="underline underline-offset-2">আবার চেষ্টা</button></p>}
            <label className="max-w-xl text-xs text-white/55">নামাজের হিসাব / Madhhab<select value={prayerSchool} onChange={(event) => setPrayerSchool(event.target.value as PrayerSchool)} className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#10101a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40">{PRAYER_SCHOOLS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
            <p className="text-[10px] leading-5 text-white/40">নির্বাচিত এলাকা: {selectedUpazila ? `${selectedUpazila.bn}, ${selectedDistrict?.bn}` : selectedDistrict?.bn || "—"}। উপজেলায় কেন্দ্র-স্থানাঙ্ক ব্যবহার করা হয়।</p>
          </div>
          {timingsLoading ? (
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="h-28 animate-pulse rounded-2xl bg-white/[0.06]" />
              <div className="h-28 animate-pulse rounded-2xl bg-white/[0.06]" />
            </div>
          ) : timingsError ? (
            <div className="mt-5 rounded-xl border border-amber-200/15 bg-amber-200/[0.05] p-4 text-sm text-amber-100/75">
              {timingsError}
              <button type="button" onClick={() => setTimingsReload((value) => value + 1)} className="ml-2 underline">আবার চেষ্টা</button>
            </div>
          ) : timings && (
            <>
              <div className="mt-5 rounded-2xl border border-indigo-200/15 bg-gradient-to-r from-indigo-400/[0.10] via-white/[0.025] to-emerald-400/[0.08] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-indigo-100/60">Current prayer · এখন চলছে</p>
                    <p className="mt-1 text-2xl font-black text-white sm:text-3xl">
                      {prayerState.current ? `${prayerState.current.label} ওয়াক্ত` : "ওয়াক্ত নির্ধারণ হচ্ছে"}
                    </p>
                    <p className="mt-1 text-[11px] text-white/45">
                      {prayerState.next ? `পরবর্তী ওয়াক্ত: ${prayerState.next.label} · ${formatTime(timings.today.timings[prayerState.next.key])}` : "পরবর্তী ওয়াক্তের সময় পাওয়া যাচ্ছে না"}
                    </p>
                  </div>
                  <div className="min-w-[150px] rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-center">
                    <p className="text-[10px] font-semibold text-white/45">পরবর্তী ওয়াক্ত শুরু হতে বাকি</p>
                    <p className="mt-1 text-2xl font-black tabular-nums text-white">
                      {formatPrayerCountdown(prayerState.next?.at ?? null, now)}
                    </p>
                  </div>
                </div>
              </div>

              {forbiddenPrayerWindow ? (
                <div role="status" aria-live="polite" className="mt-3 flex items-start gap-3 rounded-2xl border border-red-400/40 bg-red-500/15 p-4 text-red-100 shadow-lg shadow-red-950/20">
                  <span className="mt-1 h-3 w-3 shrink-0 animate-pulse rounded-full bg-red-500 shadow-[0_0_14px_rgba(239,68,68,0.9)]" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-black">এখন নামাজের নিষিদ্ধ / সতর্ক সময়: {forbiddenPrayerWindow.title}</p>
                    <p className="mt-1 text-xs leading-5 text-red-100/75">{forbiddenPrayerWindow.detail}</p>
                    <p className="mt-1 text-[10px] font-semibold text-red-100/65">সময়সীমা শেষ হতে বাকি: {formatPrayerCountdown(forbiddenPrayerWindow.endsAt, now)}</p>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-300/15 bg-emerald-300/[0.045] px-3 py-2.5 text-xs text-emerald-100/75">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.65)]" />
                  বর্তমানে গণনা করা নিষিদ্ধ সময় চলছে না।
                </div>
              )}

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-sky-300/15 bg-gradient-to-br from-sky-400/[0.10] to-white/[0.025] p-4">
                  <p className="text-xs font-semibold text-sky-100/60">সাহরির শেষ সময় · ফজর</p>
                  <p className="mt-2 text-2xl font-black text-white sm:text-3xl">{formatTime(timings.today.timings.Fajr)}</p>
                  <p className="mt-1 text-[10px] text-white/35">{selectedUpazila?.bn || selectedDistrict?.bn} · {timings.today.readable || formatDhakaDate()}</p>
                </div>
                <div className="rounded-2xl border border-orange-300/15 bg-gradient-to-br from-orange-400/[0.10] to-white/[0.025] p-4">
                  <p className="text-xs font-semibold text-orange-100/60">ইফতারের সময় · মাগরিব</p>
                  <p className="mt-2 text-2xl font-black text-white sm:text-3xl">{formatTime(timings.today.timings.Maghrib)}</p>
                  <p className="mt-1 text-[10px] text-white/35">{selectedUpazila?.bn || selectedDistrict?.bn} · {timings.today.readable || formatDhakaDate()}</p>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {[{ key: "Fajr", label: "ফজর" }, { key: "Dhuhr", label: "যোহর" }, { key: "Asr", label: "আসর" }, { key: "Maghrib", label: "মাগরিব" }, { key: "Isha", label: "ইশা" }].map((prayer) => {
                  const isCurrentPrayer = prayerState.current?.key === prayer.key;
                  return (
                    <div key={prayer.key} className={`rounded-xl border px-3 py-3 transition-colors ${isCurrentPrayer ? "border-emerald-300/35 bg-emerald-300/[0.09]" : "border-white/[0.07] bg-black/15"}`}>
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-[10px] text-white/55">{prayer.label}</p>
                        {isCurrentPrayer && <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />}
                      </div>
                      <p className="mt-1 text-sm font-black tabular-nums text-white">{formatTime(timings.today.timings[prayer.key as keyof Timings])}</p>
                      {isCurrentPrayer && <p className="mt-1 text-[9px] font-bold text-emerald-200">চলছে</p>}
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-sky-200/10 bg-sky-200/[0.045] p-4">
                  <div className="flex items-center justify-between gap-2"><p className="text-xs font-bold text-sky-100/75">পরবর্তী সাহরির শেষ সময়</p><span className="text-[10px] text-white/35">ফজর</span></div>
                  <p className="mt-2 text-2xl font-black tabular-nums text-white">{formatPrayerCountdown(nextFajrAt, now)}</p>
                  <p className="mt-1 text-[10px] text-white/40">{nextFajrAt ? new Intl.DateTimeFormat("bn-BD", { timeZone: BD_TIME_ZONE, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(nextFajrAt) : "সময় পাওয়া যাচ্ছে না"}</p>
                </div>
                <div className="rounded-2xl border border-orange-200/10 bg-orange-200/[0.045] p-4">
                  <div className="flex items-center justify-between gap-2"><p className="text-xs font-bold text-orange-100/75">পরবর্তী ইফতার</p><span className="text-[10px] text-white/35">মাগরিব</span></div>
                  <p className="mt-2 text-2xl font-black tabular-nums text-white">{formatPrayerCountdown(nextMaghribAt, now)}</p>
                  <p className="mt-1 text-[10px] text-white/40">{nextMaghribAt ? new Intl.DateTimeFormat("bn-BD", { timeZone: BD_TIME_ZONE, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(nextMaghribAt) : "সময় পাওয়া যাচ্ছে না"}</p>
                </div>
              </div>
            </>
          )}
          <p className="mt-4 text-[10px] leading-5 text-white/35">AlAdhan · Karachi calculation method (Fajr/Isha angles)। School parameter শুধু Asr-এর হিসাব বদলায়: Hanafi = 1; Ahle Hadith/Shafi/Maliki/Hanbali = standard = 0। সূর্যোদয়ের পর ১৫ মিনিট, যাওয়ালের আশপাশে ৭ মিনিট এবং আসর সময় থেকে মাগরিব পর্যন্ত সতর্কতা লাল দেখায়। আসর-সংক্রান্ত নিষেধাজ্ঞা প্রকৃতপক্ষে আসরের ফরজ আদায়ের পর; অ্যাপটি নামাজ আদায়ের মুহূর্ত জানে না বলে আসরের সময়সূচিকে আনুমানিক শুরু ধরে সতর্ক করে। উপজেলা কেন্দ্রের স্থানাঙ্কে গণনা করা সময় আনুমানিক; স্থানীয় মসজিদ ও ইসলামিক ফাউন্ডেশন বাংলাদেশের সময়সূচি অগ্রাধিকার পাবে।</p>
          <p className="mt-1 text-[10px] text-white/25">উপজেলার নাম ও স্থানাঙ্ক: Open Admin Data · CC BY 4.0 · api.openadmindata.org</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-5 sm:p-6">
          <div className="flex items-end justify-between gap-2"><div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-200/55">Daily habits · device only</p><h2 className="mt-1 text-xl font-black text-white">দৈনিক আমল চেকলিস্ট</h2></div><span className="text-sm font-black text-emerald-200">{checkedCount}/{HABITS.length}</span></div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-lime-300 transition-[width] duration-500" style={{ width: `${progressPercent}%` }}/></div>
          <div className="mt-4 space-y-2">{HABITS.map((habit) => <label key={habit.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/[0.06] bg-black/10 px-3 py-2.5 transition hover:border-emerald-200/20 hover:bg-emerald-200/[0.035]"><input type="checkbox" checked={!!checklist[habit.id]} onChange={() => toggleHabit(habit.id)} className="h-4 w-4 accent-emerald-400"/><span className={`text-xs ${checklist[habit.id] ? "text-emerald-100/75 line-through" : "text-white/65"}`}>{habit.label}</span></label>)}</div>
          <p className="mt-3 text-[10px] leading-5 text-white/30">চেকলিস্ট প্রতিদিন আলাদা হবে এবং শুধু এই browser-এর localStorage-এ থাকবে—Supabase Storage/Database ব্যবহার করে না।</p>
        </div>
      </section>

      <section className="space-y-4">
        <div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200/55">Sahih hadith guidance</p><h2 className="mt-1 text-2xl font-black text-white">সহিহ হাদিসে রমজানের নির্দেশনা</h2><p className="mt-1 text-xs text-white/40">প্রতিটি কার্ডে সংক্ষিপ্ত বাংলা সারমর্ম দেওয়া হয়েছে; মূল হাদিস ও পূর্ণ প্রেক্ষাপট উৎসে দেখুন।</p></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{HADITHS.map((hadith) => <article key={hadith.reference} className="group rounded-2xl border border-white/[0.08] bg-gradient-to-br from-white/[0.045] to-white/[0.015] p-4 transition duration-300 hover:-translate-y-1 hover:border-amber-200/20 hover:shadow-xl hover:shadow-black/20"><div className="flex items-center justify-between gap-2"><span className="rounded-full border border-emerald-200/15 bg-emerald-200/[0.06] px-2.5 py-1 text-[9px] font-bold text-emerald-100/75">সহিহ</span><span className="text-[9px] text-white/30">{hadith.topic}</span></div><h3 className="mt-3 text-sm font-black text-white">{hadith.title}</h3><p className="mt-2 min-h-[66px] text-xs leading-6 text-white/55">{hadith.summary}</p><div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.07] pt-3"><span className="text-[10px] font-semibold text-amber-100/65">{hadith.reference}</span><a href={hadith.url} target="_blank" rel="noreferrer" className="shrink-0 text-[10px] font-bold text-white/45 underline underline-offset-4 transition group-hover:text-amber-100">উৎস ↗</a></div></article>)}</div>
      </section>

      <section className="rounded-2xl border border-amber-200/10 bg-gradient-to-r from-amber-400/[0.07] via-white/[0.02] to-emerald-400/[0.06] p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-100/55">Source & accuracy</p><h2 className="mt-1 text-lg font-black text-white">প্রমাণভিত্তিক কনটেন্ট</h2><p className="mt-1 max-w-3xl text-xs leading-6 text-white/45">রমজানের আমল সংক্রান্ত কার্ডগুলো সহিহ বুখারি ও সহিহ মুসলিমের নির্দিষ্ট রেফারেন্সে যুক্ত। কোনো নির্দিষ্ট দোয়া বা ফিকহি মাসআলা এখানে সহিহ বলে অনুমান করে যোগ করা হয়নি।</p></div><a href="https://sunnah.com/ramadan" target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center justify-center rounded-xl border border-amber-100/15 px-4 py-2.5 text-xs font-bold text-amber-100/75 transition hover:bg-amber-100/[0.06]">Sunnah.com Ramadan ↗</a></div>
      </section>
    </div>
  );
}
