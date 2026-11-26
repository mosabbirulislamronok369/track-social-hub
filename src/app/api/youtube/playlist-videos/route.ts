import { NextResponse } from "next/server";

const YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3";

function isoDurationToSeconds(value?: string | null): number {
  if (!value) return 0;
  const match = value.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return 0;
  return Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0);
}

function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
    : `${minutes}:${String(remainder).padStart(2, "0")}`;
}

async function youtubeGet(path: string, params: Record<string, string>, apiKey: string) {
  const url = new URL(`${YOUTUBE_API_BASE}/${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  url.searchParams.set("key", apiKey);

  const response = await fetch(url.toString(), { cache: "no-store" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || `YouTube API request failed (${response.status}).`;
    throw new Error(message);
  }
  return data;
}

/** GET /api/youtube/playlist-videos?playlistId=...
 * Returns all accessible playlist videos, including their real runtimes.
 */
export async function GET(request: Request) {
  try {
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "YOUTUBE_API_KEY is not configured on the server." }, { status: 500 });
    }

    const { searchParams } = new URL(request.url);
    const playlistId = searchParams.get("playlistId")?.trim();
    if (!playlistId) {
      return NextResponse.json({ error: "playlistId is required." }, { status: 400 });
    }

    const rawItems: Array<{
      videoId: string;
      title: string;
      thumbnail: string | null;
      publishedAt: string | null;
      channelTitle: string | null;
      position: number;
    }> = [];

    let pageToken = "";
    const maxPages = 100;
    for (let page = 0; page < maxPages; page += 1) {
      // eslint-disable-next-line no-await-in-loop
      const data = await youtubeGet(
        "playlistItems",
        {
          part: "snippet,contentDetails",
          maxResults: "50",
          playlistId,
          ...(pageToken ? { pageToken } : {}),
        },
        apiKey,
      );

      for (const entry of data?.items ?? []) {
        const snippet = entry?.snippet ?? {};
        const videoId =
          entry?.contentDetails?.videoId || snippet?.resourceId?.videoId || "";
        if (!videoId) continue;
        const positionValue = Number(snippet?.position);
        rawItems.push({
          videoId,
          title: snippet?.title || "Untitled video",
          thumbnail:
            snippet?.thumbnails?.medium?.url ||
            snippet?.thumbnails?.default?.url ||
            null,
          publishedAt: snippet?.publishedAt || null,
          channelTitle: snippet?.videoOwnerChannelTitle || snippet?.channelTitle || null,
          position: Number.isFinite(positionValue) && positionValue >= 0
            ? positionValue + 1
            : rawItems.length + 1,
        });
      }

      pageToken = data?.nextPageToken || "";
      if (!pageToken) break;
    }

    const runtimeById = new Map<string, number>();
    for (let start = 0; start < rawItems.length; start += 50) {
      const ids = rawItems.slice(start, start + 50).map((item) => item.videoId).join(",");
      if (!ids) continue;
      // eslint-disable-next-line no-await-in-loop
      const details = await youtubeGet("videos", { part: "contentDetails", id: ids }, apiKey);
      for (const video of details?.items ?? []) {
        runtimeById.set(
          String(video.id),
          isoDurationToSeconds(video?.contentDetails?.duration),
        );
      }
    }

    const items = rawItems.map((item) => {
      const runtimeSeconds = runtimeById.get(item.videoId) ?? 0;
      return {
        ...item,
        runtimeSeconds,
        durationLabel: runtimeSeconds > 0 ? formatDuration(runtimeSeconds) : null,
      };
    });

    return NextResponse.json({ playlistId, totalItems: items.length, items });
  } catch (error) {
    console.error("YouTube playlist videos route error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load YouTube playlist videos." },
      { status: 500 },
    );
  }
}
