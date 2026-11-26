"use client";

import { useEffect, useState } from "react";
import {
  loadYouTubePlaylistProgress,
  setYouTubePlaylistVideoWatched,
  type YouTubePlaylistSnapshot,
} from "../lib/youtubePlaylistProgress";

type Props = {
  contentId: string;
  playlistId: string;
  playlistTitle: string;
};

function formatTime(seconds: number): string {
  const totalMinutes = Math.floor(Math.max(0, seconds) / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export default function YouTubePlaylistTracker({ contentId, playlistId, playlistTitle }: Props) {
  const [snapshot, setSnapshot] = useState<YouTubePlaylistSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingVideoId, setSavingVideoId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    loadYouTubePlaylistProgress(contentId, playlistId)
      .then((result) => {
        if (active) setSnapshot(result);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load playlist progress.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [contentId, playlistId]);

  async function toggleVideo(videoId: string, watched: boolean) {
    if (savingVideoId) return;
    setSavingVideoId(videoId);
    setError("");
    try {
      const next = await setYouTubePlaylistVideoWatched(
        contentId,
        playlistId,
        playlistTitle,
        videoId,
        watched,
      );
      setSnapshot(next);
      window.dispatchEvent(new CustomEvent("universal-browser-status-changed", {
        detail: { contentId, type: "YouTube", title: playlistTitle, status: next.completed ? "completed" : "watching" },
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update video progress.");
    } finally {
      setSavingVideoId(null);
    }
  }

  const progress = snapshot?.totalCount
    ? Math.round((snapshot.watchedCount / snapshot.totalCount) * 100)
    : 0;

  return (
    <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/40">YouTube playlist tracker</p>
          <h3 className="mt-1 text-lg font-bold text-white">Video progress</h3>
          {snapshot && (
            <p className="mt-1 text-sm text-white/55">
              {snapshot.watchedCount} of {snapshot.totalCount} videos watched · {formatTime(snapshot.watchedSeconds)} credited
            </p>
          )}
        </div>
        {snapshot && (
          <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold text-white/70">
            {progress}%
          </span>
        )}
      </div>

      {snapshot && (
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-gradient-to-r from-purple-400 to-cyan-300 transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}

      {loading && <p className="mt-4 text-sm text-white/50">Loading playlist videos…</p>}
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-400/20 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}

      {!loading && snapshot && snapshot.videos.length === 0 && (
        <p className="mt-4 text-sm text-white/50">No accessible videos were found in this playlist.</p>
      )}

      {!loading && snapshot && snapshot.videos.length > 0 && (
        <div className="mt-4 max-h-[420px] space-y-2 overflow-y-auto pr-1">
          {snapshot.videos.map((video) => (
            <div key={video.videoId} className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-2.5">
              <span className="w-7 shrink-0 text-center text-xs font-semibold text-white/35">{video.position}</span>
              {video.thumbnail ? (
                <img src={video.thumbnail} alt="" className="h-12 w-20 shrink-0 rounded-lg object-cover" loading="lazy" />
              ) : (
                <div className="flex h-12 w-20 shrink-0 items-center justify-center rounded-lg bg-white/5 text-xs text-white/30">YouTube</div>
              )}
              <div className="min-w-0 flex-1">
                <a href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}&list=${encodeURIComponent(playlistId)}`} target="_blank" rel="noreferrer" className="line-clamp-2 text-sm font-medium text-white/85 hover:text-white">
                  {video.title}
                </a>
                <p className="mt-1 text-xs text-white/40">{video.durationLabel || "Runtime unavailable"}</p>
              </div>
              <button
                type="button"
                disabled={savingVideoId === video.videoId}
                onClick={() => toggleVideo(video.videoId, !video.watched)}
                className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition disabled:opacity-50 ${video.watched ? "border border-emerald-400/30 bg-emerald-500/10 text-emerald-300" : "bg-white text-black hover:bg-white/90"}`}
              >
                {savingVideoId === video.videoId ? "Saving…" : video.watched ? "✓ Watched" : "Mark Watched"}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
