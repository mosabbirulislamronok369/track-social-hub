export type QuranSurah = {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  numberOfAyahs: number;
  revelationType?: string;
};

export type QuranTranslationOption = {
  key: string;
  title: string;
  description: string;
  version: string;
  lastUpdate: number | null;
};

export type QuranVerse = {
  key: string;
  surahNumber: number;
  surahNameArabic: string;
  surahNameEnglish: string;
  surahNameBangla: string;
  ayahNumber: number;
  juzNumber: number;
  arabicText: string;
  translationText: string;
  footnotes: string;
};

type ApiResponse<T> = {
  code?: number;
  status?: string;
  data?: T;
};

type QuranCloudAyah = {
  number: number;
  text: string;
  numberInSurah: number;
  juz: number;
  surah: {
    number: number;
    name: string;
    englishName: string;
  };
};

type QuranEncAyah = {
  id: string;
  sura: string;
  aya: string;
  translation: string;
  footnotes?: string;
};

const QURAN_CLOUD_BASE = "https://api.alquran.cloud/v1";
const QURAN_ENC_BASE = "https://quranenc.com/api/v1";

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "force-cache",
  });

  if (!response.ok) {
    throw new Error(`Quran data request failed (${response.status}).`);
  }

  return (await response.json()) as T;
}

export async function fetchQuranSurahs(): Promise<QuranSurah[]> {
  const response = await fetchJson<ApiResponse<QuranSurah[]>>(
    `${QURAN_CLOUD_BASE}/surah`,
  );
  if (!Array.isArray(response.data) || response.data.length !== 114) {
    throw new Error("Could not load the complete Surah list.");
  }
  return response.data;
}

export async function fetchBanglaSurahNames(): Promise<Record<string, string>> {
  const response = await fetchJson<Record<string, string>>(
    `${QURAN_ENC_BASE}/translations/sowar_names?iso_code=bn`,
  );
  return response && typeof response === "object" ? response : {};
}

export async function fetchBanglaTranslations(): Promise<QuranTranslationOption[]> {
  const response = await fetchJson<{
    translations?: Array<{
      key?: string;
      language_iso_code?: string;
      title?: string;
      description?: string;
      version?: string;
      last_update?: number;
    }>;
  }>(`${QURAN_ENC_BASE}/translations/list/bn/?localization=bn`);

  const options = (response.translations ?? [])
    .filter(
      (item) =>
        item.language_iso_code === "bn" &&
        typeof item.key === "string" &&
        item.key.length > 0,
    )
    .map((item) => ({
      key: item.key as string,
      title: item.title?.trim() || item.key as string,
      description: item.description?.trim() || "",
      version: item.version?.trim() || "Version not supplied by API",
      lastUpdate: typeof item.last_update === "number" ? item.last_update : null,
    }));

  if (!options.length) {
    throw new Error("QuranEnc did not return any Bengali translations.");
  }

  return options;
}

async function fetchSurahTranslation(
  translationKey: string,
  surahNumber: number,
): Promise<Map<number, QuranEncAyah>> {
  const response = await fetchJson<{ result?: QuranEncAyah[] }>(
    `${QURAN_ENC_BASE}/translation/sura/${encodeURIComponent(translationKey)}/${surahNumber}`,
  );

  const rows = response.result;
  if (!Array.isArray(rows)) {
    throw new Error(`Bengali translation unavailable for Surah ${surahNumber}.`);
  }

  return new Map(rows.map((row) => [Number(row.aya), row]));
}

function mergeAyahs(
  arabicAyahs: QuranCloudAyah[],
  translationBySurah: Map<number, Map<number, QuranEncAyah>>,
  banglaNames: Record<string, string>,
): QuranVerse[] {
  return arabicAyahs.map((ayah) => {
    const surahNumber = ayah.surah.number;
    const translated = translationBySurah.get(surahNumber)?.get(ayah.numberInSurah);

    if (!translated) {
      throw new Error(
        `Bengali translation missing for ${surahNumber}:${ayah.numberInSurah}.`,
      );
    }

    return {
      key: `${surahNumber}:${ayah.numberInSurah}`,
      surahNumber,
      surahNameArabic: ayah.surah.name,
      surahNameEnglish: ayah.surah.englishName,
      surahNameBangla: banglaNames[String(surahNumber)] || ayah.surah.englishName,
      ayahNumber: ayah.numberInSurah,
      juzNumber: ayah.juz,
      arabicText: ayah.text,
      translationText: translated.translation,
      footnotes: translated.footnotes || "",
    };
  });
}

export async function fetchSurahReadingContent(
  surahNumber: number,
  translationKey: string,
  banglaNames: Record<string, string>,
): Promise<QuranVerse[]> {
  const [arabicResponse, translationBySurah] = await Promise.all([
    fetchJson<ApiResponse<{ ayahs?: QuranCloudAyah[] }>>(
      `${QURAN_CLOUD_BASE}/surah/${surahNumber}/quran-uthmani`,
    ),
    fetchSurahTranslation(translationKey, surahNumber),
  ]);

  const ayahs = arabicResponse.data?.ayahs;
  if (!Array.isArray(ayahs)) {
    throw new Error(`Could not load Arabic text for Surah ${surahNumber}.`);
  }

  return mergeAyahs(
    ayahs,
    new Map([[surahNumber, translationBySurah]]),
    banglaNames,
  );
}

export async function fetchJuzReadingContent(
  juzNumber: number,
  translationKey: string,
  banglaNames: Record<string, string>,
): Promise<QuranVerse[]> {
  const arabicResponse = await fetchJson<
    ApiResponse<{ ayahs?: QuranCloudAyah[] }>
  >(`${QURAN_CLOUD_BASE}/juz/${juzNumber}/quran-uthmani`);

  const arabicAyahs = arabicResponse.data?.ayahs;
  if (!Array.isArray(arabicAyahs) || !arabicAyahs.length) {
    throw new Error(`Could not load Para ${juzNumber}.`);
  }

  const surahNumbers = Array.from(
    new Set(arabicAyahs.map((ayah) => ayah.surah.number)),
  );
  const translationBySurah = new Map<number, Map<number, QuranEncAyah>>();

  // Keep parallel requests in small batches to avoid overwhelming the translation API.
  for (let index = 0; index < surahNumbers.length; index += 4) {
    const batch = surahNumbers.slice(index, index + 4);
    const translated = await Promise.all(
      batch.map((surahNumber) =>
        fetchSurahTranslation(translationKey, surahNumber),
      ),
    );
    batch.forEach((surahNumber, batchIndex) => {
      translationBySurah.set(surahNumber, translated[batchIndex]);
    });
  }

  return mergeAyahs(arabicAyahs, translationBySurah, banglaNames);
}

export function sanitizeQuranTranslationHtml(value: string): string {
  // QuranEnc may wrap footnote markers in <sup> tags. Keep only harmless
  // formatting tags and all text; strip attributes and every other HTML tag.
  return value
    .replace(/<(\/?)(sup|sub)\b[^>]*>/gi, "<$1$2>")
    .replace(/<br\s*\/?>/gi, "<br/>")
    .replace(/<(?!\/?(?:sup|sub)\b|br\s*\/?>)[^>]*>/gi, "");
}
