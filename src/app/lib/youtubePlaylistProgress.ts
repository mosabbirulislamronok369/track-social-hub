import { supabase } from "./supabase";
import { recordWatchActivity } from "./watchActivity";

export type YouTubePlaylistVideo = {
  videoId: string;
  title: string;
  thumbnail: string | null;
  publishedAt: string | null;
  channelTitle: string | null;
  position: number;
  runtimeSeconds: number;
  durationLabel: string | null;
};

export type YouTubePlaylistProgressVideo = YouTubePlaylistVideo & {
  watched: boolean;
  watchedAt: string | null;
};

type PlaylistProgressRow = {
  video_id: string;
  video_title: string;
  thumbnail_url: string | null;
  video_position: number;
  runtime_seconds: number | null;
  watched: boolean | null;
  watched_at: string | null;
};

export type YouTubePlaylistSnapshot = {
  videos: YouTubePlaylistProgressVideo[];
  watchedCount: number;
  totalCount: number;
  watchedSeconds: number;
  totalSeconds: number;
  completed: boolean;
};


export async function fetchYouTubePlaylistVideos(playlistId: string): Promise<YouTubePlaylistVideo[]> {
  const response = await fetch(
    `/api/youtube/playlist-videos?playlistId=${encodeURIComponent(playlistId)}`,
    { cache: "no-store" },
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || `Failed to load playlist videos (${response.status}).`);
  }
  if (!Array.isArray(data?.items)) return [];
  return data.items.map((item: any, index: number) => ({
    videoId: String(item.videoId || ""),
    title: String(item.title || `Video ${index + 1}`),
    thumbnail: typeof item.thumbnail === "string" ? item.thumbnail : null,
    publishedAt: typeof item.publishedAt === "string" ? item.publishedAt : null,
    channelTitle: typeof item.channelTitle === "string" ? item.channelTitle : null,
    position: Math.max(1, Number(item.position) || index + 1),
    runtimeSeconds: Math.max(0, Number(item.runtimeSeconds) || 0),
    durationLabel: typeof item.durationLabel === "string" ? item.durationLabel : null,
  })).filter((item: YouTubePlaylistVideo) => item.videoId);
}

async function requireUser() {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!user) throw new Error("Please login before tracking a YouTube playlist.");
  return user;
}

export async function syncYouTubePlaylistVideosToDatabase(
  contentId: string,
  playlistId: string,
  videos: YouTubePlaylistVideo[],
): Promise<void> {
  if (!videos.length) throw new Error("This playlist has no accessible videos to track.");
  const user = await requireUser();
  const rows = videos.map((video) => ({
    user_id: user.id,
    content_id: contentId,
    playlist_id: playlistId,
    video_id: video.videoId,
    video_title: video.title,
    thumbnail_url: video.thumbnail,
    video_position: video.position,
    runtime_seconds: video.runtimeSeconds,
    watched: false,
  }));

  const { error } = await supabase
    .from("youtube_playlist_progress")
    .upsert(rows, {
      onConflict: "user_id,content_id,video_id",
      ignoreDuplicates: true,
    });
  if (error) throw error;
}

async function readPlaylistRows(contentId: string, userId: string): Promise<PlaylistProgressRow[]> {
  const { data, error } = await supabase
    .from("youtube_playlist_progress")
    .select("video_id,video_title,thumbnail_url,video_position,runtime_seconds,watched,watched_at")
    .eq("user_id", userId)
    .eq("content_id", contentId)
    .order("video_position", { ascending: true });
  if (error) throw error;
  return (data ?? []) as PlaylistProgressRow[];
}

async function snapshotFromRows(
  rows: PlaylistProgressRow[],
  userId: string,
  contentId: string,
): Promise<YouTubePlaylistSnapshot> {
  const videos: YouTubePlaylistProgressVideo[] = rows.map((row) => {
    const runtimeSeconds = Math.max(0, Number(row.runtime_seconds) || 0);
    const hours = Math.floor(runtimeSeconds / 3600);
    const minutes = Math.floor((runtimeSeconds % 3600) / 60);
    const seconds = runtimeSeconds % 60;
    const durationLabel = runtimeSeconds > 0
      ? hours > 0
        ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
        : `${minutes}:${String(seconds).padStart(2, "0")}`
      : null;
    return {
      videoId: row.video_id,
      title: row.video_title,
      thumbnail: row.thumbnail_url,
      publishedAt: null,
      channelTitle: null,
      position: Number(row.video_position) || 0,
      runtimeSeconds,
      durationLabel,
      watched: Boolean(row.watched),
      watchedAt: row.watched_at,
    };
  });

  const watchedVideos = videos.filter((video) => video.watched);
  const watchedSeconds = watchedVideos.reduce((sum, video) => sum + video.runtimeSeconds, 0);
  const totalSeconds = videos.reduce((sum, video) => sum + video.runtimeSeconds, 0);
  const watchedCount = watchedVideos.length;
  const totalCount = videos.length;
  const completed = totalCount > 0 && watchedCount >= totalCount;
  const now = new Date().toISOString();

  const { error: watchlistError } = await supabase
    .from("watchlist_items")
    .update({
      current_episode: watchedCount,
      total_episodes: totalCount,
      estimated_seconds: totalSeconds,
      status: completed ? "completed" : watchedCount > 0 ? "watching" : "watchlist",
      updated_at: now,
    })
    .eq("user_id", userId)
    .eq("content_id", contentId);
  if (watchlistError) throw watchlistError;

  const { data: existingSessions, error: sessionFindError } = await supabase
    .from("watch_sessions")
    .select("id")
    .eq("user_id", userId)
    .eq("content_id", contentId)
    .order("created_at", { ascending: false })
    .limit(1);
  if (sessionFindError) throw sessionFindError;

  const existingSession = existingSessions?.[0];
  if (existingSession) {
    const { error } = await supabase
      .from("watch_sessions")
      .update({
        total_seconds: watchedSeconds,
        category: "YouTube",
        is_active: false,
        last_heartbeat: now,
      })
      .eq("id", existingSession.id)
      .eq("user_id", userId);
    if (error) throw error;
  } else if (watchedSeconds > 0) {
    const { error } = await supabase.from("watch_sessions").insert({
      user_id: userId,
      content_id: contentId,
      category: "YouTube",
      started_at: now,
      last_heartbeat: now,
      is_active: false,
      total_seconds: watchedSeconds,
    });
    if (error) throw error;
  }

  return { videos, watchedCount, totalCount, watchedSeconds, totalSeconds, completed };
}

export async function loadYouTubePlaylistProgress(
  contentId: string,
  playlistId: string,
): Promise<YouTubePlaylistSnapshot> {
  const user = await requireUser();
  const remoteVideos = await fetchYouTubePlaylistVideos(playlistId);
  await syncYouTubePlaylistVideosToDatabase(contentId, playlistId, remoteVideos);
  const rows = await readPlaylistRows(contentId, user.id);
  return snapshotFromRows(rows, user.id, contentId);
}

export async function setYouTubePlaylistVideoWatched(
  contentId: string,
  playlistId: string,
  playlistTitle: string,
  videoId: string,
  watched: boolean,
): Promise<YouTubePlaylistSnapshot> {
  const user = await requireUser();
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("youtube_playlist_progress")
    .update({ watched, watched_at: watched ? now : null, updated_at: now })
    .eq("user_id", user.id)
    .eq("content_id", contentId)
    .eq("playlist_id", playlistId)
    .eq("video_id", videoId);
  if (error) throw error;

  const rows = await readPlaylistRows(contentId, user.id);
  const snapshot = await snapshotFromRows(rows, user.id, contentId);
  const video = rows.find((row) => row.video_id === videoId);
  if (watched && video) {
    await recordWatchActivity({
      eventType: "episode",
      contentId,
      category: "YouTube",
      title: playlistTitle,
      episodeNumber: Number(video.video_position),
      sourceKey: `youtube-playlist:${contentId}:${videoId}:${Date.now()}`,
    });
  }
  if (snapshot.completed) {
    await recordWatchActivity({
      eventType: "completed",
      contentId,
      category: "YouTube",
      title: playlistTitle,
      sourceKey: `youtube-playlist-completed:${contentId}:${Date.now()}`,
    });
  }
  return snapshot;
}

async function ensurePlaylistRows(contentId: string, playlistId: string): Promise<{ userId: string; rows: PlaylistProgressRow[] }> {
  const user = await requireUser();
  let rows = await readPlaylistRows(contentId, user.id);
  if (rows.length === 0) {
    const videos = await fetchYouTubePlaylistVideos(playlistId);
    await syncYouTubePlaylistVideosToDatabase(contentId, playlistId, videos);
    rows = await readPlaylistRows(contentId, user.id);
  }
  if (rows.length === 0) throw new Error("No accessible videos were found in this playlist.");
  return { userId: user.id, rows };
}

export async function markNextYouTubePlaylistVideo(
  contentId: string,
  playlistId: string,
  playlistTitle: string,
): Promise<{ video: YouTubePlaylistProgressVideo; snapshot: YouTubePlaylistSnapshot }> {
  const { rows } = await ensurePlaylistRows(contentId, playlistId);
  const next = rows.find((row) => !row.watched);
  if (!next) throw new Error("All videos in this playlist are already marked watched.");
  const snapshot = await setYouTubePlaylistVideoWatched(
    contentId,
    playlistId,
    playlistTitle,
    next.video_id,
    true,
  );
  const video = snapshot.videos.find((entry) => entry.videoId === next.video_id);
  if (!video) throw new Error("The next playlist video could not be found after saving.");
  return { video, snapshot };
}

export async function markAllYouTubePlaylistVideosWatched(
  contentId: string,
  playlistId: string,
  playlistTitle: string,
): Promise<YouTubePlaylistSnapshot> {
  const { userId } = await ensurePlaylistRows(contentId, playlistId);
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("youtube_playlist_progress")
    .update({ watched: true, watched_at: now, updated_at: now })
    .eq("user_id", userId)
    .eq("content_id", contentId)
    .eq("playlist_id", playlistId);
  if (error) throw error;
  const updatedRows = await readPlaylistRows(contentId, userId);
  const snapshot = await snapshotFromRows(updatedRows, userId, contentId);
  if (snapshot.totalCount > 0) {
    await recordWatchActivity({
      eventType: "completed",
      contentId,
      category: "YouTube",
      title: playlistTitle,
      sourceKey: `youtube-playlist-completed:${contentId}:${Date.now()}`,
    });
  }
  return snapshot;
}

export function getYouTubePlaylistIdFromContentId(contentId: string): string | null {
  const prefix = "youtube-";
  return contentId.startsWith(prefix) ? contentId.slice(prefix.length) : null;
}
