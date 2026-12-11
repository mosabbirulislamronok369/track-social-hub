"use client";

import { useEffect, useMemo, useState } from "react";

type City = { value: string; label: string };
type Timings = { Fajr: string; Maghrib: string; Sunrise?: string; Isha?: string };

const TARGET_KEY = "track-social-hub:ramadan-start-bd:v1";
const CHECKLIST_PREFIX = "track-social-hub:ramadan-checklist:v1:";
const DEFAULT_RAMADAN_START = "2027-02-09"; // Expected first fasting day in Bangladesh; moon-sighting dependent.
const BD_TIME_ZONE = "Asia/Dhaka";

const CITIES: City[] = [
  { value: "Dhaka", label: "ঢাকা" },
  { value: "Rajshahi", label: "রাজশাহী" },
  { value: "Chittagong", label: "চট্টগ্রাম" },
  { value: "Sylhet", label: "সিলেট" },
  { value: "Khulna", label: "খুলনা" },
  { value: "Barisal", label: "বরিশাল" },
  { value: "Rangpur", label: "রংপুর" },
  { value: "Mymensingh", label: "ময়মনসিংহ" },
];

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
  const bn = (number: number) => String(number).replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
  return `${period} ${bn(displayHour)}:${bn(String(minute).padStart(2, "0"))}`;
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
  const [remaining, setRemaining] = useState<number>(0);
  const [city, setCity] = useState("Dhaka");
  const [timings, setTimings] = useState<Timings | null>(null);
  const [timingsDate, setTimingsDate] = useState("");
  const [timingsLoading, setTimingsLoading] = useState(true);
  const [timingsError, setTimingsError] = useState("");
  const [timingsReload, setTimingsReload] = useState(0);
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [checklistReady, setChecklistReady] = useState(false);
  const [showDateSettings, setShowDateSettings] = useState(false);
  const todayKey = dhakaDateKey();

  useEffect(() => {
    try {
      const savedDate = window.localStorage.getItem(TARGET_KEY);
      if (savedDate && /^\d{4}-\d{2}-\d{2}$/.test(savedDate)) setTargetDate(savedDate);
      setChecklist(readChecklist(dhakaDateKey()));
    } catch {
      setChecklist({});
    }
    setChecklistReady(true);
  }, []);

  useEffect(() => {
    const update = () => setRemaining(countdownTarget(targetDate) - Date.now());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [targetDate]);

  useEffect(() => {
    if (!checklistReady) return;
    try {
      window.localStorage.setItem(`${CHECKLIST_PREFIX}${todayKey}`, JSON.stringify(checklist));
    } catch {
      // Checklist is intentionally browser-local to avoid Supabase database/storage usage.
    }
  }, [checklist, checklistReady, todayKey]);

  useEffect(() => {
    const dateParts = dhakaDateParts();
    const dateForApi = `${dateParts.day}-${dateParts.month}-${dateParts.year}`;
    const controller = new AbortController();
    async function loadTimes() {
      setTimingsLoading(true);
      setTimingsError("");
      setTimings(null);
      try {
        const params = new URLSearchParams({ city, country: "Bangladesh", method: "1", school: "1" });
        const url = `https://api.aladhan.com/v1/timingsByCity/${dateForApi}?${params.toString()}`;
        const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error(`Prayer time API returned ${response.status}.`);
        const payload = await response.json() as { code?: number; data?: { timings?: Timings; date?: { readable?: string } } };
        if (payload.code !== 200 || !payload.data?.timings?.Fajr || !payload.data.timings.Maghrib) {
          throw new Error("এই শহরের ফজর/মাগরিবের সময় পাওয়া যায়নি।");
        }
        if (!controller.signal.aborted) {
          setTimings(payload.data.timings);
          setTimingsDate(payload.data.date?.readable || formatDhakaDate());
        }
      } catch (loadError) {
        if (!controller.signal.aborted) setTimingsError(errorMessage(loadError));
      } finally {
        if (!controller.signal.aborted) setTimingsLoading(false);
      }
    }
    void loadTimes();
    return () => controller.abort();
  }, [city, timingsReload]);

  const countdown = useMemo(() => remainingText(remaining), [remaining]);
  const checkedCount = HABITS.filter((habit) => checklist[habit.id]).length;
  const progressPercent = Math.round((checkedCount / HABITS.length) * 100);
  const estimatedDateLabel = new Date(`${targetDate}T12:00:00+06:00`).toLocaleDateString("bn-BD", {
    timeZone: BD_TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  function saveTargetDate(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    setTargetDate(value);
    setRemaining(countdownTarget(value) - Date.now());
    setShowDateSettings(false);
    try { window.localStorage.setItem(TARGET_KEY, value); } catch { /* optional local setting */ }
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
            <p className="mt-2 max-w-2xl text-sm leading-6 text-white/60">বাংলাদেশ সময় (Asia/Dhaka) অনুযায়ী কাউন্টডাউন, শহরভিত্তিক সাহরি/ইফতারের আনুমানিক সময়, দৈনিক অভ্যাস এবং সহিহ হাদিসের নির্দেশনা।</p>
            <p className="mt-4 text-sm font-semibold text-emerald-100/80">সম্ভাব্য প্রথম রোজা · {estimatedDateLabel}</p>
            <p className="mt-1 text-[11px] text-white/40">বাংলাদেশের অনলাইন ক্যালেন্ডারে ৮–৯ ফেব্রুয়ারি ২০২৭—দুই ধরনের পূর্বাভাস আছে। এখানে ৯ ফেব্রুয়ারি default; চাঁদ দেখা ও জাতীয় চাঁদ দেখা কমিটির ঘোষণাই চূড়ান্ত। প্রয়োজনে “তারিখ ঠিক করুন” থেকে বদলান।</p>
          </div>
          <div className="min-w-0 rounded-2xl border border-white/10 bg-black/20 p-4 backdrop-blur-xl sm:min-w-[310px] sm:p-5">
            <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-100/55">Countdown · Bangladesh</span><button type="button" onClick={() => setShowDateSettings((value) => !value)} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] font-bold text-white/60 hover:bg-white/5">তারিখ ঠিক করুন</button></div>
            {countdown ? (
              <div className="mt-4 grid grid-cols-4 gap-2">
                {[{ label: "দিন", value: countdown.days }, { label: "ঘণ্টা", value: countdown.hours }, { label: "মিনিট", value: countdown.minutes }, { label: "সেকেন্ড", value: countdown.seconds }].map((item) => (
                  <div key={item.label} className="rounded-xl border border-amber-100/10 bg-white/[0.045] px-2 py-3 text-center"><p className="text-2xl font-black tabular-nums text-white sm:text-3xl">{item.value.toLocaleString("bn-BD", { minimumIntegerDigits: item.label === "দিন" ? 1 : 2 })}</p><p className="mt-1 text-[10px] text-amber-100/45">{item.label}</p></div>
                ))}
              </div>
            ) : <p className="mt-4 rounded-xl bg-emerald-300/10 px-3 py-4 text-center text-sm font-bold text-emerald-100">নির্ধারিত তারিখ এসে গেছে বা পেরিয়ে গেছে।</p>}
            {showDateSettings && <form className="mt-3 flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); const input = event.currentTarget.elements.namedItem("ramadanDate") as HTMLInputElement | null; if (input?.value) saveTargetDate(input.value); }}><input name="ramadanDate" type="date" defaultValue={targetDate} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#10221d] px-3 py-2 text-xs text-white"/><button type="submit" className="rounded-lg bg-amber-200 px-3 py-2 text-xs font-black text-[#172016]">Save</button></form>}
          </div>
        </div>
        <div className="relative mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4 text-[11px] text-white/45"><span className="rounded-full border border-emerald-100/15 bg-emerald-200/[0.06] px-3 py-1.5">{formatDhakaDate()}</span><span>বাংলাদেশ সময় · UTC+6</span></div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-sky-200/55">Prayer time reference</p><h2 className="mt-1 text-xl font-black text-white">সাহরি ও ইফতারের সময়</h2></div><select value={city} onChange={(event) => setCity(event.target.value)} className="rounded-xl border border-white/10 bg-[#10101a] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-300/40">{CITIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div>
          {timingsLoading ? <div className="mt-5 grid grid-cols-2 gap-3"><div className="h-28 animate-pulse rounded-2xl bg-white/[0.06]"/><div className="h-28 animate-pulse rounded-2xl bg-white/[0.06]"/></div> : timingsError ? <div className="mt-5 rounded-xl border border-amber-200/15 bg-amber-200/[0.05] p-4 text-sm text-amber-100/75">{timingsError}<button type="button" onClick={() => setTimingsReload((value) => value + 1)} className="ml-2 underline">আবার চেষ্টা</button></div> : timings && <div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-2xl border border-sky-300/15 bg-gradient-to-br from-sky-400/[0.10] to-white/[0.025] p-4"><p className="text-xs font-semibold text-sky-100/60">সেহরির শেষ সময় · ফজর</p><p className="mt-2 text-2xl font-black text-white sm:text-3xl">{formatTime(timings.Fajr)}</p><p className="mt-1 text-[10px] text-white/35">{CITIES.find((item) => item.value === city)?.label} · {timingsDate}</p></div><div className="rounded-2xl border border-orange-300/15 bg-gradient-to-br from-orange-400/[0.10] to-white/[0.025] p-4"><p className="text-xs font-semibold text-orange-100/60">ইফতার · মাগরিব</p><p className="mt-2 text-2xl font-black text-white sm:text-3xl">{formatTime(timings.Maghrib)}</p><p className="mt-1 text-[10px] text-white/35">{CITIES.find((item) => item.value === city)?.label} · {timingsDate}</p></div></div>}
          <p className="mt-4 text-[10px] leading-5 text-white/35">AlAdhan · Karachi calculation method, Hanafi Asr setting. সময়গুলো আনুমানিক; স্থানীয় মসজিদ ও ইসলামিক ফাউন্ডেশন বাংলাদেশের ঘোষিত সময়সূচি অগ্রাধিকার পাবে।</p>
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
