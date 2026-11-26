import { supabase } from "./supabase";

export type TrackedCategory = "TV";

export type EpisodeInfo = {
  episodeNumber: number;
  name: string;
  runtimeSeconds: number;
  airDate?: string | null;
};

export type Arc = {
  id: string;
  contentId: string;
  category: TrackedCategory;
  seasonNumber: number;
  name: string;
  startEpisode: number;
  endEpisode: number;
  createdAt: string;
};

export type EpisodeGroup = {
  arc: Arc | null;
  episodes: EpisodeInfo[];
};

type EpisodeApiItem = {
  episodeNumber?: unknown;
  name?: unknown;
  runtimeSeconds?: unknown;
  airDate?: unknown;
};

export async function fetchTvSeasonEpisodes(
  tmdbId: string | number,
  seasonNumber: number,
  fallbackRuntimeMinutes: number | null,
): Promise<EpisodeInfo[]> {
  const fallbackSeconds =
    typeof fallbackRuntimeMinutes === "number" && fallbackRuntimeMinutes > 0
      ? Math.round(fallbackRuntimeMinutes * 60)
      : 0;

  // The project already exposes this route at src/app/api/tmdb/tv-season/route.ts.
  // Calling tv-season-episodes caused a 404 because that route does not exist.
  const res = await fetch(
    `/api/tmdb/tv-season?id=${encodeURIComponent(String(tmdbId))}&season=${encodeURIComponent(String(seasonNumber))}`,
    { cache: "no-store" },
  );

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Failed to load season episodes (${res.status})${text ? `: ${text}` : ""}`,
    );
  }

  const data = (await res.json()) as { episodes?: unknown };
  const raw: EpisodeApiItem[] = Array.isArray(data.episodes)
    ? data.episodes.filter(
        (episode): episode is EpisodeApiItem =>
          typeof episode === "object" && episode !== null,
      )
    : [];

  return raw
    .filter(
      (ep) =>
        typeof ep.episodeNumber === "number" && ep.episodeNumber > 0,
    )
    .map((ep) => {
      // Keep TMDB's actual episode number; do not renumber based on array position.
      const episodeNumber = Number(ep.episodeNumber);
      return {
        episodeNumber,
        name:
          typeof ep.name === "string" && ep.name.trim()
            ? ep.name
            : `Episode ${episodeNumber}`,
        runtimeSeconds:
          typeof ep.runtimeSeconds === "number" && ep.runtimeSeconds > 0
            ? ep.runtimeSeconds
            : fallbackSeconds,
        airDate: typeof ep.airDate === "string" ? ep.airDate : null,
      };
    });
}

export async function fetchWatchedEpisodes(
  contentId: string,
  seasonNumber: number,
): Promise<Set<number>> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Set();

  const { data, error } = await supabase
    .from("episode_progress")
    .select("episode_number")
    .eq("user_id", user.id)
    .eq("content_id", contentId)
    .eq("season_number", seasonNumber)
    .eq("watched", true);

  if (error) {
    console.error("Failed to load watched episodes:", error);
    throw error;
  }

  return new Set(
    (data ?? [])
    .map((row: { episode_number: number }) => Number(row.episode_number))
      .filter((n) => Number.isFinite(n) && n > 0),
  );
}

export async function setEpisodeWatched(
  contentId: string,
  category: TrackedCategory,
  seasonNumber: number,
  episode: EpisodeInfo,
  watched: boolean,
  options?: { sync?: boolean },
): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Please login before marking episodes.");

  if (watched) {
    const { error } = await supabase.from("episode_progress").upsert(
      {
        user_id: user.id,
        content_id: contentId,
        category,
        season_number: seasonNumber,
        episode_number: episode.episodeNumber,
        episode_name: episode.name,
        runtime_seconds: episode.runtimeSeconds,
        watched: true,
        watched_at: new Date().toISOString(),
      },
      { onConflict: "user_id,content_id,season_number,episode_number" },
    );
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from("episode_progress")
      .delete()
      .eq("user_id", user.id)
      .eq("content_id", contentId)
      .eq("season_number", seasonNumber)
      .eq("episode_number", episode.episodeNumber);
    if (error) throw error;
  }

  if (options?.sync !== false) {
    await syncTotalWatchTimeFromEpisodes(contentId, category);
    await syncWatchlistProgress(contentId);
  }
}

export async function syncTotalWatchTimeFromEpisodes(
  contentId: string,
  category: TrackedCategory,
): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const { data, error } = await supabase
    .from("episode_progress")
    .select("runtime_seconds")
    .eq("user_id", user.id)
    .eq("content_id", contentId)
    .eq("watched", true);

  if (error) {
    console.error("Failed to recompute total watch time:", error);
    return;
  }

  const totalSeconds = (data ?? []).reduce(
  (sum, row: { runtime_seconds: number | null }) =>
    sum + Number(row.runtime_seconds ?? 0),
    0,
  );

  const now = new Date().toISOString();
  const { data: existingSessions, error: findError } = await supabase
    .from("watch_sessions")
    .select("id")
    .eq("user_id", user.id)
    .eq("content_id", contentId)
    .order("created_at", { ascending: false })
    .limit(1);

  if (findError) {
    throw findError;
  }
  const existing = existingSessions?.[0];

  if (existing) {
    const { error: updateError } = await supabase
      .from("watch_sessions")
      .update({ total_seconds: totalSeconds, is_active: false, category, last_heartbeat: now })
      .eq("id", existing.id)
      .eq("user_id", user.id);

    if (updateError) {
      throw updateError;
    }
    return;
  }

  if (totalSeconds <= 0) return;

  const { error: insertError } = await supabase.from("watch_sessions").insert({
    user_id: user.id,
    content_id: contentId,
    started_at: now,
    last_heartbeat: now,
    is_active: false,
    total_seconds: totalSeconds,
    category,
  });

  if (insertError) {
    throw insertError;
  }
}

export async function syncWatchlistProgress(contentId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const { data, error } = await supabase
    .from("episode_progress")
    .select("season_number,episode_number")
    .eq("user_id", user.id)
    .eq("content_id", contentId)
    .eq("watched", true)
    .order("season_number", { ascending: true })
    .order("episode_number", { ascending: true });

  if (error) {
    throw error;
  }

  if (!data || data.length === 0) {
    const { error: resetError } = await supabase
      .from("watchlist_items")
      .update({ current_episode: 0, updated_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .eq("content_id", contentId);

    if (resetError) {
      throw resetError;
    }
    return;
  }

  const maxEpisodeNumber = data.reduce(
    (max, row: { episode_number: number }) =>
      Math.max(max, Number(row.episode_number ?? 0)),
    0,
  );

  const { error: progressUpdateError } = await supabase
    .from("watchlist_items")
    .update({ current_episode: maxEpisodeNumber, updated_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .eq("content_id", contentId);

  if (progressUpdateError) {
    throw progressUpdateError;
  }
}

export async function fetchArcs(
  contentId: string,
  seasonNumber: number,
): Promise<Arc[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from("episode_arcs")
    .select("*")
    .eq("user_id", user.id)
    .eq("content_id", contentId)
    .eq("season_number", seasonNumber)
    .order("start_episode", { ascending: true });

  if (error) return [];
  return (data ?? []).map((row: {
    id: string;
    content_id: string;
    category: string;
    season_number: number;
    name: string;
    start_episode: number;
    end_episode: number;
    created_at: string;
  }) => ({
    id: row.id,
    contentId: row.content_id,
    category: row.category as TrackedCategory,
    seasonNumber: Number(row.season_number),
    name: row.name,
    startEpisode: Number(row.start_episode),
    endEpisode: Number(row.end_episode),
    createdAt: row.created_at,
  }));
}

export async function createArc(
  contentId: string,
  category: TrackedCategory,
  seasonNumber: number,
  name: string,
  startEpisode: number,
  endEpisode: number,
): Promise<Arc> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Please login before creating an arc.");

  const { data, error } = await supabase
    .from("episode_arcs")
    .insert({
      user_id: user.id,
      content_id: contentId,
      category,
      season_number: seasonNumber,
      name,
      start_episode: startEpisode,
      end_episode: endEpisode,
    })
    .select()
    .single();

  if (error) throw error;

  return {
    id: data.id,
    contentId: data.content_id,
    category: data.category as TrackedCategory,
    seasonNumber: Number(data.season_number),
    name: data.name,
    startEpisode: Number(data.start_episode),
    endEpisode: Number(data.end_episode),
    createdAt: data.created_at,
  };
}

export function groupEpisodesByArc(
  episodes: EpisodeInfo[],
  arcs: Arc[],
): EpisodeGroup[] {
  if (arcs.length === 0) return [{ arc: null, episodes }];

  const groups: EpisodeGroup[] = [];
  const assignedEpisodeNumbers = new Set<number>();
  const sortedArcs = [...arcs].sort((a, b) => a.startEpisode - b.startEpisode);

  for (const arc of sortedArcs) {
    const arcEpisodes = episodes.filter(
      (ep) => ep.episodeNumber >= arc.startEpisode && ep.episodeNumber <= arc.endEpisode,
    );
    if (arcEpisodes.length > 0) {
      groups.push({ arc, episodes: arcEpisodes });
      arcEpisodes.forEach((ep) => assignedEpisodeNumbers.add(ep.episodeNumber));
    }
  }

  const unassignedEpisodes = episodes.filter(
    (ep) => !assignedEpisodeNumbers.has(ep.episodeNumber),
  );
  if (unassignedEpisodes.length > 0) groups.push({ arc: null, episodes: unassignedEpisodes });

  return groups;
}