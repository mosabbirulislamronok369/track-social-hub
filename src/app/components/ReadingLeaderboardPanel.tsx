"use client";

import { useCallback, useEffect, useState } from "react";
import { listFriends } from "../lib/friends";
import { supabase } from "../lib/supabase";

type Scope = "global" | "friends";

type ReadingLeader = {
  user_id: string;
  display_name: string;
  total_books: number | string;
  pages_read: number | string;
  unique_ayahs_read: number | string;
  total_ayah_reads: number | string;
  current_surah_number: number | null;
  current_ayah_number: number | null;
  current_juz_number: number | null;
  current_surah_name_bn: string | null;
  current_ayah_read_at: string | null;
};

export default function ReadingLeaderboardPanel({ scope }: { scope: Scope }) {
  const [rows, setRows] = useState<ReadingLeader[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      const user = authData.user;
      setCurrentUserId(user?.id ?? null);

      let userIds: string[] | null = null;
      if (scope === "friends") {
        const friends = await listFriends();
        userIds = Array.from(new Set([...(user ? [user.id] : []), ...friends.map((friend) => friend.id)]));
        if (!userIds.length) {
          setRows([]);
          return;
        }
      }

      const { data, error: rpcError } = await supabase.rpc("get_reading_leaderboard", {
        p_user_ids: userIds,
      });
      if (rpcError) throw rpcError;

      const ranked = ((data ?? []) as ReadingLeader[]).sort(
        (a, b) => Number(b.pages_read || 0) - Number(a.pages_read || 0)
          || Number(b.unique_ayahs_read || 0) - Number(a.unique_ayahs_read || 0)
          || String(a.display_name).localeCompare(String(b.display_name)),
      );
      setRows(ranked);
    } catch (loadError) {
      console.error("Failed to load reading leaderboard:", loadError);
      setError(loadError instanceof Error ? loadError.message : "Could not load the reading leaderboard.");
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    void load();
    const interval = window.setInterval(load, 5 * 60 * 1000);
    const handleUpdate = () => void load();
    window.addEventListener("reading-progress-updated", handleUpdate);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("reading-progress-updated", handleUpdate);
    };
  }, [load]);

  return (
    <section className="mb-8 overflow-hidden rounded-2xl border border-emerald-400/15 bg-gradient-to-br from-emerald-500/[0.07] to-white/[0.025] p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-300/60">Reading leaderboard</p>
          <h2 className="mt-1 text-xl font-black text-white">📚 Books & Quran Progress</h2>
          <p className="mt-1 text-xs text-white/40">Books, pages read, unique ayahs and each reader’s latest Quran position.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white/55 hover:bg-white/5 disabled:opacity-40">Refresh</button>
      </div>

      {loading ? (
        <div className="rounded-xl bg-black/10 p-6 text-center text-sm text-white/40">Loading reading rankings…</div>
      ) : error ? (
        <div className="rounded-xl border border-red-400/15 bg-red-400/5 p-4 text-xs text-red-200">{error}<p className="mt-1 text-white/40">Run the Quran reading tracker SQL migration first.</p></div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl bg-black/10 p-6 text-center text-sm text-white/40">No book or Quran reading progress yet.</div>
      ) : (
        <div className="space-y-2">
          {rows.map((row, index) => {
            const isMe = row.user_id === currentUserId;
            const position = row.current_surah_number && row.current_ayah_number
              ? `${row.current_surah_name_bn || `সুরা ${row.current_surah_number}`} · আয়াত ${row.current_ayah_number}${row.current_juz_number ? ` · পারা ${row.current_juz_number}` : ""}`
              : "এখনো শুরু হয়নি";
            return (
              <div key={row.user_id} className={`grid gap-3 rounded-xl border p-3 sm:grid-cols-[36px_minmax(130px,1fr)_110px_110px_minmax(150px,1.2fr)] sm:items-center ${isMe ? "border-emerald-300/30 bg-emerald-300/[0.06]" : "border-white/[0.07] bg-black/10"}`}>
                <div className="text-center text-sm font-black text-white/45">{index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : `#${index + 1}`}</div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-white">{row.display_name || "Reader"}{isMe && <span className="ml-2 text-[10px] text-emerald-200">(you)</span>}</p>
                  <p className="mt-0.5 text-[10px] text-white/35">{Number(row.total_books || 0).toLocaleString()} books</p>
                </div>
                <div><p className="text-[10px] text-white/35">Pages read</p><p className="mt-0.5 text-sm font-black tabular-nums text-white">{Number(row.pages_read || 0).toLocaleString()}</p></div>
                <div><p className="text-[10px] text-white/35">Unique ayahs</p><p className="mt-0.5 text-sm font-black tabular-nums text-emerald-200">{Number(row.unique_ayahs_read || 0).toLocaleString()}</p><p className="text-[9px] text-white/30">{Number(row.total_ayah_reads || 0).toLocaleString()} total reads</p></div>
                <div className="min-w-0"><p className="text-[10px] text-white/35">Last Quran position</p><p className="mt-0.5 truncate text-xs font-semibold text-white/75">{position}</p></div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
