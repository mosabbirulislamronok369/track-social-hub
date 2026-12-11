"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import {
  fetchBanglaSurahNames,
  fetchBanglaTranslations,
  fetchJuzReadingContent,
  fetchQuranSurahs,
  fetchSurahReadingContent,
  sanitizeQuranTranslationHtml,
  type QuranSurah,
  type QuranTranslationOption,
  type QuranVerse,
} from "../lib/quranReading";

type ReaderMode = "surah" | "juz";

type AyahProgress = {
  surah_number: number;
  ayah_number: number;
  juz_number: number | null;
  surah_name_bn: string | null;
  read_count: number;
  first_read_at: string;
  last_read_at: string;
};

function progressKey(surahNumber: number, ayahNumber: number) {
  return `${surahNumber}:${ayahNumber}`;
}

function formatBanglaDate(value: string) {
  return new Date(value).toLocaleString("bn-BD", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function QuranReader() {
  const [mode, setMode] = useState<ReaderMode>("surah");
  const [surahs, setSurahs] = useState<QuranSurah[]>([]);
  const [banglaNames, setBanglaNames] = useState<Record<string, string>>({});
  const [translations, setTranslations] = useState<QuranTranslationOption[]>([]);
  const [translationKey, setTranslationKey] = useState("");
  const [selectedSurah, setSelectedSurah] = useState(1);
  const [selectedJuz, setSelectedJuz] = useState(1);
  const [verses, setVerses] = useState<QuranVerse[]>([]);
  const [progress, setProgress] = useState<Record<string, AyahProgress>>({});
  const [metadataLoading, setMetadataLoading] = useState(true);
  const [contentLoading, setContentLoading] = useState(false);
  const [contentReloadKey, setContentReloadKey] = useState(0);
  const [savingAyahKey, setSavingAyahKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadMetadata = useCallback(async () => {
    setMetadataLoading(true);
    setError("");
    try {
      const [surahRows, names, translationRows] = await Promise.all([
        fetchQuranSurahs(),
        fetchBanglaSurahNames(),
        fetchBanglaTranslations(),
      ]);
      setSurahs(surahRows);
      setBanglaNames(names);
      setTranslations(translationRows);
      const preferred = translationRows.find((item) => item.key === "bengali_rwwad")
        || translationRows.find((item) => item.key === "bengali_zakaria")
        || translationRows[0];
      setTranslationKey(preferred.key);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Quran data could not be loaded.");
    } finally {
      setMetadataLoading(false);
    }
  }, []);

  const loadProgress = useCallback(async () => {
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error("Sign in to save Quran reading progress.");

      const { data, error: queryError } = await supabase
        .from("quran_ayah_progress")
        .select("surah_number,ayah_number,juz_number,surah_name_bn,read_count,first_read_at,last_read_at")
        .eq("user_id", userData.user.id);
      if (queryError) throw queryError;

      const next: Record<string, AyahProgress> = {};
      for (const row of (data ?? []) as AyahProgress[]) {
        next[progressKey(Number(row.surah_number), Number(row.ayah_number))] = row;
      }
      setProgress(next);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load your Quran progress.");
    }
  }, []);

  useEffect(() => {
    void loadMetadata();
    void loadProgress();
  }, [loadMetadata, loadProgress]);

  useEffect(() => {
    if (!translationKey || metadataLoading) return;
    let active = true;

    async function loadContent() {
      setContentLoading(true);
      setError("");
      setNotice("");
      try {
        const data = mode === "surah"
          ? await fetchSurahReadingContent(selectedSurah, translationKey, banglaNames)
          : await fetchJuzReadingContent(selectedJuz, translationKey, banglaNames);
        if (active) setVerses(data);
      } catch (loadError) {
        if (active) {
          setVerses([]);
          setError(loadError instanceof Error ? loadError.message : "Could not load Quran verses.");
        }
      } finally {
        if (active) setContentLoading(false);
      }
    }

    void loadContent();
    return () => {
      active = false;
    };
  }, [mode, selectedSurah, selectedJuz, translationKey, banglaNames, metadataLoading, contentReloadKey]);

  const uniqueReadCount = Object.keys(progress).length;
  const totalReadSessions = Object.values(progress).reduce(
    (sum, row) => sum + Number(row.read_count || 0),
    0,
  );
  const selectedReadCount = verses.filter(
    (verse) => progress[verse.key],
  ).length;
  const selectedProgressPercent = verses.length
    ? Math.round((selectedReadCount / verses.length) * 100)
    : 0;

  const lastRead = useMemo(() => {
    return Object.values(progress).sort(
      (a, b) => new Date(b.last_read_at).getTime() - new Date(a.last_read_at).getTime(),
    )[0] || null;
  }, [progress]);

  async function markAyahRead(verse: QuranVerse) {
    if (savingAyahKey) return;
    setSavingAyahKey(verse.key);
    setError("");
    setNotice("");

    try {
      const { data, error: rpcError } = await supabase.rpc("record_quran_ayah_read", {
        p_surah_number: verse.surahNumber,
        p_ayah_number: verse.ayahNumber,
        p_juz_number: verse.juzNumber,
        p_surah_name_bn: verse.surahNameBangla,
      });
      if (rpcError) throw rpcError;

      const result = Array.isArray(data) ? data[0] : data;
      const key = verse.key;
      const previous = progress[key];
      const now = new Date().toISOString();
      const nextRow: AyahProgress = {
        surah_number: verse.surahNumber,
        ayah_number: verse.ayahNumber,
        juz_number: verse.juzNumber,
        surah_name_bn: verse.surahNameBangla,
        read_count: Number(result?.read_count ?? (previous?.read_count ?? 0) + 1),
        first_read_at: result?.first_read_at ?? previous?.first_read_at ?? now,
        last_read_at: result?.last_read_at ?? now,
      };

      setProgress((current) => ({ ...current, [key]: nextRow }));
      setNotice(`সুরা ${verse.surahNameBangla}, আয়াত ${verse.ayahNumber} — পড়ার তথ্য সংরক্ষণ হয়েছে।`);
      window.dispatchEvent(new CustomEvent("reading-progress-updated"));
    } catch (saveError) {
      const dbError = saveError as { message?: string; details?: string; code?: string };
      setError([dbError?.message, dbError?.details, dbError?.code ? `Code: ${dbError.code}` : ""]
        .filter(Boolean).join(" ") || "Ayah progress could not be saved.");
    } finally {
      setSavingAyahKey(null);
    }
  }

  const selectedSurahData = surahs.find((surah) => surah.number === selectedSurah);
  const selectedTranslation = translations.find((item) => item.key === translationKey);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-emerald-400/15 bg-gradient-to-br from-emerald-500/[0.10] via-white/[0.025] to-teal-500/[0.07] p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-300/70">Quran Reading</p>
            <h2 className="mt-1 text-2xl font-black text-white sm:text-3xl">আল-কুরআন পড়ুন ও অগ্রগতি রাখুন</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-white/55">সুরা অথবা পারা নির্বাচন করুন। প্রতিটি আয়াত পড়া হলে Mark Read চাপুন। একই আয়াত আবার পড়লে আবার চাপতে পারবেন—প্রতিবারের পাঠ আলাদাভাবে সংরক্ষিত হবে।</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:min-w-[300px]">
            <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-wider text-white/40">Unique Ayat Read</p>
              <p className="mt-1 text-xl font-black text-white">{uniqueReadCount.toLocaleString("bn-BD")}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-wider text-white/40">Total Read Sessions</p>
              <p className="mt-1 text-xl font-black text-white">{totalReadSessions.toLocaleString("bn-BD")}</p>
            </div>
          </div>
        </div>
        {lastRead && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300/10 bg-black/15 px-3 py-2.5 text-xs">
            <span className="text-white/50">সর্বশেষ পড়েছেন: <strong className="text-white">{lastRead.surah_name_bn || `সুরা ${lastRead.surah_number}`} · আয়াত {lastRead.ayah_number}</strong>{lastRead.juz_number ? ` · পারা ${lastRead.juz_number}` : ""}</span>
            <span className="text-white/30">{formatBanglaDate(lastRead.last_read_at)}</span>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-emerald-200/55">Reader navigation</p>
            <p className="mt-1 text-xs text-white/45">সুরা mode-এ একটি সুরা সম্পূর্ণ আলাদা করে পড়ুন; পারা mode-এ নির্বাচিত পারার আয়াতগুলো পড়ুন।</p>
          </div>
          <button type="button" onClick={() => { setError(""); setVerses([]); setContentReloadKey((value) => value + 1); }} className="rounded-lg border border-white/10 px-3 py-2 text-[10px] font-bold text-white/60 transition hover:bg-white/5">নির্বাচিত অংশ রিলোড</button>
        </div>
        {metadataLoading ? (
          <p className="py-6 text-center text-sm text-white/45">কুরআনের সূচি ও বাংলা অনুবাদ লোড হচ্ছে…</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setMode("surah")} className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${mode === "surah" ? "bg-emerald-500 text-[#06130e]" : "border border-white/10 bg-white/[0.03] text-white/65 hover:bg-white/[0.07]"}`}>সুরা অনুযায়ী</button>
              <button type="button" onClick={() => setMode("juz")} className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${mode === "juz" ? "bg-emerald-500 text-[#06130e]" : "border border-white/10 bg-white/[0.03] text-white/65 hover:bg-white/[0.07]"}`}>পারা অনুযায়ী</button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-white/55">বাংলা অনুবাদ</span>
                <select value={translationKey} onChange={(event) => setTranslationKey(event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#11101b] px-3 py-3 text-sm text-white outline-none focus:border-emerald-400/50">
                  {translations.map((item) => <option key={item.key} value={item.key}>{item.title}{item.version ? ` · ${item.version}` : ""}</option>)}
                </select>
              </label>
              {mode === "surah" ? (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-white/55">সুরা নির্বাচন</span>
                  <select value={selectedSurah} onChange={(event) => setSelectedSurah(Number(event.target.value))} className="w-full rounded-xl border border-white/10 bg-[#11101b] px-3 py-3 text-sm text-white outline-none focus:border-emerald-400/50">
                    {surahs.map((surah) => <option key={surah.number} value={surah.number}>{surah.number}. {banglaNames[String(surah.number)] || surah.englishName} — {surah.numberOfAyahs} আয়াত</option>)}
                  </select>
                </label>
              ) : (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-white/55">পারা নির্বাচন (১–৩০)</span>
                  <select value={selectedJuz} onChange={(event) => setSelectedJuz(Number(event.target.value))} className="w-full rounded-xl border border-white/10 bg-[#11101b] px-3 py-3 text-sm text-white outline-none focus:border-emerald-400/50">
                    {Array.from({ length: 30 }, (_, index) => index + 1).map((juz) => <option key={juz} value={juz}>পারা {juz}</option>)}
                  </select>
                </label>
              )}
            </div>
          </>
        )}
      </div>

      {error && <div className="rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-200">{error}</div>}
      {notice && <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200">{notice}</div>}

      {!metadataLoading && !contentLoading && verses.length > 0 && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300/65">Reading progress</p>
              <h3 className="mt-1 text-xl font-black text-white">{mode === "surah" ? `${selectedSurah}. ${banglaNames[String(selectedSurah)] || selectedSurahData?.englishName}` : `পারা ${selectedJuz}`}</h3>
              <p className="mt-1 text-xs text-white/40">{selectedReadCount} / {verses.length} unique ayat marked read</p>
            </div>
            <span className="text-lg font-black tabular-nums text-emerald-300">{selectedProgressPercent}%</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all" style={{ width: `${selectedProgressPercent}%` }} /></div>
        </div>
      )}

      {contentLoading ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center text-sm text-white/45">আয়াত ও বাংলা অনুবাদ লোড হচ্ছে…</div>
      ) : verses.length > 0 ? (
        <div className="space-y-3">
          {verses.map((verse) => {
            const read = progress[verse.key];
            const busy = savingAyahKey === verse.key;
            return (
              <article key={verse.key} className={`rounded-2xl border p-4 sm:p-5 ${read ? "border-emerald-400/20 bg-emerald-400/[0.045]" : "border-white/10 bg-[#11101b]/75"}`}>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 font-bold text-white/75">{verse.surahNumber}:{verse.ayahNumber}</span>
                    <span className="text-white/35">{verse.surahNameBangla} · পারা {verse.juzNumber}</span>
                  </div>
                  {read && <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold text-emerald-200">পড়া হয়েছে · {read.read_count} বার</span>}
                </div>
                <p dir="rtl" lang="ar" className="mt-5 text-right text-[26px] leading-[2.1] text-white sm:text-[32px]" style={{ fontFamily: "'Amiri', 'Noto Naskh Arabic', serif" }}>{verse.arabicText}</p>
                <div className="mt-4 border-t border-white/[0.07] pt-4">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-300/65">বাংলা অর্থ</p>
                  <div className="text-right text-[15px] leading-8 text-white/75" lang="bn" dir="ltr" dangerouslySetInnerHTML={{ __html: sanitizeQuranTranslationHtml(verse.translationText) }} />
                  {verse.footnotes && (
                    <details className="mt-3 rounded-lg bg-white/[0.035] px-3 py-2 text-xs text-white/45">
                      <summary className="cursor-pointer font-semibold text-white/55">অনুবাদের টীকা / Footnotes</summary>
                      <p className="mt-2 whitespace-pre-wrap leading-6">{verse.footnotes}</p>
                    </details>
                  )}
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  {read ? <span className="text-[11px] text-white/35">প্রথম পড়া: {formatBanglaDate(read.first_read_at)}</span> : <span className="text-[11px] text-white/30">এখনো পড়া হিসেবে mark করা হয়নি</span>}
                  <button type="button" disabled={!!savingAyahKey} onClick={() => void markAyahRead(verse)} className="rounded-xl border border-emerald-300/20 bg-emerald-400/10 px-4 py-2.5 text-xs font-bold text-emerald-100 transition hover:bg-emerald-400/15 disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Saving…" : read ? `আবার পড়লাম (${read.read_count + 1})` : "পড়া হয়েছে · Mark Read"}</button>
                </div>
              </article>
            );
          })}
        </div>
      ) : !metadataLoading && !error ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center text-sm text-white/45">এখানে এখনো কোনো আয়াত লোড হয়নি।</div>
      ) : null}

      <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-[11px] leading-5 text-white/35">
        Arabic Quran text and Surah/Para metadata: <a href="https://alquran.cloud/" target="_blank" rel="noreferrer" className="text-emerald-300/70 underline">AlQuran Cloud</a>. Bengali translation: {selectedTranslation?.title || "QuranEnc Bengali translation"}. {selectedTranslation?.description ? `Publisher / translator details: ${selectedTranslation.description}. ` : ""}Version: {selectedTranslation?.version || "API version"}. Translation source: <a href="https://quranenc.com/bn" target="_blank" rel="noreferrer" className="text-emerald-300/70 underline">QuranEnc.com</a>. Translation content is displayed as supplied by the publisher; a translation conveys meanings and is not the Arabic Quran itself.
      </div>
    </div>
  );
}
