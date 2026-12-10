"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type BookRow = { id: string; current_page: number | null };
type AyahRow = {
  surah_number: number;
  ayah_number: number;
  juz_number: number | null;
  surah_name_bn: string | null;
  read_count: number | null;
  last_read_at: string;
};

type ReadingStats = {
  totalBooks: number;
  pagesRead: number;
  uniqueAyahs: number;
  ayahReadSessions: number;
  currentPosition: string;
};

const EMPTY_STATS: ReadingStats = {
  totalBooks: 0,
  pagesRead: 0,
  uniqueAyahs: 0,
  ayahReadSessions: 0,
  currentPosition: "এখনো Quran reading শুরু হয়নি",
};

export default function ReadingDashboardStats() {
  const [stats, setStats] = useState<ReadingStats>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) {
        setStats(EMPTY_STATS);
        return;
      }

      const [booksResult, ayahsResult] = await Promise.all([
        supabase
          .from("books")
          .select("id,current_page")
          .eq("user_id", authData.user.id),
        supabase
          .from("quran_ayah_progress")
          .select("surah_number,ayah_number,juz_number,surah_name_bn,read_count,last_read_at")
          .eq("user_id", authData.user.id),
      ]);

      if (booksResult.error) throw booksResult.error;
      if (ayahsResult.error) throw ayahsResult.error;

      const books = (booksResult.data ?? []) as BookRow[];
      const ayahs = (ayahsResult.data ?? []) as AyahRow[];
      const latest = [...ayahs].sort(
        (a, b) => new Date(b.last_read_at).getTime() - new Date(a.last_read_at).getTime(),
      )[0];

      setStats({
        totalBooks: books.length,
        pagesRead: books.reduce((sum, book) => sum + Number(book.current_page ?? 0), 0),
        uniqueAyahs: ayahs.length,
        ayahReadSessions: ayahs.reduce((sum, row) => sum + Number(row.read_count ?? 0), 0),
        currentPosition: latest
          ? `${latest.surah_name_bn || `সুরা ${latest.surah_number}`} · আয়াত ${latest.ayah_number}${latest.juz_number ? ` · পারা ${latest.juz_number}` : ""}`
          : EMPTY_STATS.currentPosition,
      });
      setError("");
    } catch (loadError) {
      console.error("Failed to load reading dashboard stats:", loadError);
      setError(loadError instanceof Error ? loadError.message : "Reading stats unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const handleUpdate = () => void load();
    window.addEventListener("reading-progress-updated", handleUpdate);
    const interval = window.setInterval(load, 5 * 60 * 1000);
    return () => {
      window.removeEventListener("reading-progress-updated", handleUpdate);
      window.clearInterval(interval);
    };
  }, [load]);

  const cards = [
    { label: "Books in Library", value: stats.totalBooks.toLocaleString(), icon: "📚" },
    { label: "Total Pages Read", value: stats.pagesRead.toLocaleString(), icon: "📄" },
    { label: "Unique Quran Ayahs", value: stats.uniqueAyahs.toLocaleString(), icon: "۞" },
    { label: "All Ayah Readings", value: stats.ayahReadSessions.toLocaleString(), icon: "🔁" },
  ];

  return (
    <section className="mb-7 rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.045] via-white/[0.025] to-emerald-500/[0.045] p-5 shadow-xl shadow-black/10 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-300/60">Reading progress</p>
          <h3 className="mt-1 text-xl font-black text-white">Books & Quran</h3>
        </div>
        {loading && <span className="text-xs text-white/35">Updating…</span>}
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="rounded-2xl border border-white/[0.07] bg-black/15 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-white/45">{card.label}</p>
              <span className="text-lg text-emerald-200">{card.icon}</span>
            </div>
            <p className="mt-2 text-2xl font-black tabular-nums text-white">{loading ? "—" : card.value}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 rounded-xl border border-emerald-300/10 bg-emerald-300/[0.035] px-4 py-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-200/55">Quran last reading position</p>
        <p className="mt-1 text-sm font-semibold text-white/80">{loading ? "Loading…" : stats.currentPosition}</p>
      </div>
      {error && <p className="mt-2 text-[11px] text-amber-200/70">Reading stats: {error}</p>}
    </section>
  );
}
