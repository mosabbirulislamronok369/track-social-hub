"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type HadithCategory = {
  id: string;
  title: string;
  hadeeths_count?: string;
  parent_id?: string | null;
};

type HadithListItem = {
  id: string;
  title: string;
  translations?: string[];
};

type HadithListResponse = {
  data?: HadithListItem[];
  meta?: {
    current_page?: string;
    last_page?: number;
    total_items?: number;
  };
};

type HadithDetail = {
  id: string;
  title?: string;
  hadeeth?: string;
  attribution?: string;
  grade?: string;
  explanation?: string;
  hints?: string[];
  reference?: string;
  referenceLanguage?: "bn" | "ar";
  translations?: string[];
};

const API = "https://hadeethenc.com/api/v1";
const READ_KEY = "track-social-hub:hadith-read:v1";

async function requestJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal,
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Hadith API request failed (${response.status}).`);
  }
  return (await response.json()) as T;
}

function readLocalCounts(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(READ_KEY);
    if (!raw) return {};
    const value = JSON.parse(raw) as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key, count]) => /^\d+$/.test(key) && Number.isFinite(Number(count)) && Number(count) > 0)
        .slice(-500)
        .map(([key, count]) => [key, Math.floor(Number(count))]),
    );
  } catch {
    return {};
  }
}

function errorText(error: unknown) {
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return "হাদিস লোড করা যায়নি। আবার চেষ্টা করুন।";
}

export default function HadithReader() {
  const [categories, setCategories] = useState<HadithCategory[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [items, setItems] = useState<HadithListItem[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [selected, setSelected] = useState<HadithDetail | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [search, setSearch] = useState("");
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setCounts(readLocalCounts());
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function loadCategories() {
      setLoadingCategories(true);
      setError("");
      try {
        const rows = await requestJson<HadithCategory[]>(
          `${API}/categories/list/?language=bn`,
          controller.signal,
        );
        if (!Array.isArray(rows) || rows.length === 0) {
          throw new Error("বাংলা হাদিসের category পাওয়া যায়নি।");
        }
        setCategories(rows);
        const initial = rows.find((row) => /ইবাদত|সিয়াম|সিয়াম|রোজা|রমজান/i.test(row.title)) || rows[0];
        setCategoryId(initial.id);
      } catch (loadError) {
        if (!controller.signal.aborted) setError(errorText(loadError));
      } finally {
        if (!controller.signal.aborted) setLoadingCategories(false);
      }
    }
    void loadCategories();
    return () => controller.abort();
  }, []);

  const loadList = useCallback(async (nextPage: number, nextCategoryId = categoryId) => {
    if (!nextCategoryId) return;
    const controller = new AbortController();
    setLoadingList(true);
    setError("");
    setNotice("");
    try {
      const query = new URLSearchParams({
        language: "bn",
        category_id: nextCategoryId,
        page: String(nextPage),
        per_page: "20",
      });
      const response = await requestJson<HadithListResponse>(
        `${API}/hadeeths/list/?${query.toString()}`,
        controller.signal,
      );
      if (!Array.isArray(response.data)) {
        throw new Error("এই category-র হাদিসের তালিকা পাওয়া যায়নি।");
      }
      setItems(response.data);
      setPage(Number(response.meta?.current_page || nextPage));
      setLastPage(Math.max(1, Number(response.meta?.last_page || 1)));
      setSelected(null);
    } catch (loadError) {
      setError(errorText(loadError));
      setItems([]);
    } finally {
      setLoadingList(false);
    }
  }, [categoryId]);

  useEffect(() => {
    if (categoryId) void loadList(1, categoryId);
  }, [categoryId, loadList]);

  async function openHadith(item: HadithListItem) {
    setSelected(null);
    setLoadingDetailId(item.id);
    setError("");
    try {
      const bnQuery = new URLSearchParams({ language: "bn", id: item.id });
      const arQuery = new URLSearchParams({ language: "ar", id: item.id });
      // HadeethEnc's non-Arabic response may omit the takhrij/reference field.
      // Fetch Arabic metadata for the same API record and pair it with the Bengali text.
      const [bengaliDetail, arabicDetail] = await Promise.all([
        requestJson<HadithDetail>(`${API}/hadeeths/one/?${bnQuery.toString()}`),
        requestJson<HadithDetail>(`${API}/hadeeths/one/?${arQuery.toString()}`).catch(() => null),
      ]);
      const bengaliReference = bengaliDetail.reference?.trim();
      const arabicReference = arabicDetail?.reference?.trim();
      setSelected({
        ...bengaliDetail,
        reference: bengaliReference || arabicReference || undefined,
        referenceLanguage: bengaliReference ? "bn" : arabicReference ? "ar" : undefined,
        attribution: bengaliDetail.attribution?.trim() || arabicDetail?.attribution?.trim() || undefined,
      });
    } catch (loadError) {
      setError(errorText(loadError));
    } finally {
      setLoadingDetailId(null);
    }
  }

  function markRead(id: string) {
    const next = { ...counts, [id]: (counts[id] || 0) + 1 };
    // A compact browser-only progress map; no hadith body or files are saved to Supabase.
    const compact = Object.fromEntries(Object.entries(next).slice(-500));
    setCounts(compact);
    try {
      window.localStorage.setItem(READ_KEY, JSON.stringify(compact));
    } catch {
      setNotice("এই browser-এ local progress save করা যায়নি। হাদিসের লেখা API থেকেই পড়তে পারবেন।");
    }
    setNotice("পড়ার অগ্রগতি এই browser-এ সংরক্ষণ হয়েছে।");
    window.dispatchEvent(new CustomEvent("hadith-progress-updated"));
  }

  const filteredItems = useMemo(() => {
    const value = search.trim().toLocaleLowerCase("bn-BD");
    if (!value) return items;
    return items.filter((item) => item.title.toLocaleLowerCase("bn-BD").includes(value));
  }, [items, search]);

  const selectedCategory = categories.find((item) => item.id === categoryId);
  const selectedCount = selected ? counts[selected.id] || 0 : 0;
  const selectedSourceUrl = selected ? `https://hadeethenc.com/bn/browse/hadith/${encodeURIComponent(selected.id)}` : "https://hadeethenc.com/bn";

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-3xl border border-amber-300/15 bg-gradient-to-br from-amber-500/[0.13] via-white/[0.025] to-orange-500/[0.07] p-5 sm:p-7">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-amber-200/65">Hadith Library · বাংলা</p>
            <h2 className="mt-1 text-2xl font-black text-white sm:text-3xl">হাদিস পড়ুন ও অগ্রগতি রাখুন</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-white/55">বাংলা ভাষায় category অনুযায়ী হাদিস পড়ুন। API যে গ্রেড/মান দেখায়, সেটিই দেখানো হবে; কোনো গ্রেড না থাকলে নিজে থেকে সহিহ বলা হবে না।</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/20 px-4 py-3">
            <p className="text-[10px] uppercase tracking-wider text-white/40">পড়া হাদিস · এই browser</p>
            <p className="mt-1 text-2xl font-black text-amber-100">{Object.keys(counts).length.toLocaleString("bn-BD")}</p>
          </div>
        </div>
      </section>

      {error && <div role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-200">{error}</div>}
      {notice && <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3 text-xs text-emerald-200">{notice}</div>}

      <div className="grid gap-4 lg:grid-cols-[minmax(220px,0.78fr)_minmax(0,1.5fr)]">
        <aside className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
          <label className="mb-2 block text-xs font-semibold text-white/55" htmlFor="hadith-category">হাদিসের বিষয় / Category</label>
          {loadingCategories ? (
            <div className="h-11 animate-pulse rounded-xl bg-white/[0.07]" />
          ) : (
            <select id="hadith-category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#11101b] px-3 py-3 text-sm text-white outline-none focus:border-amber-300/40">
              {categories.map((category) => <option key={category.id} value={category.id}>{category.title} {category.hadeeths_count ? `· ${category.hadeeths_count}` : ""}</option>)}
            </select>
          )}
          <div className="mt-4 rounded-xl border border-white/[0.07] bg-black/15 p-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-amber-200/60">Selected topic</p>
            <p className="mt-1 text-sm font-bold text-white">{selectedCategory?.title || "বাংলা হাদিস"}</p>
            <p className="mt-1 text-xs leading-5 text-white/40">{selectedCategory?.hadeeths_count || "—"}টি হাদিস · প্রতি পৃষ্ঠায় ২০টি</p>
          </div>
          <p className="mt-4 text-[11px] leading-5 text-white/35">হাদিসের মূল লেখা, ব্যাখ্যা ও গ্রেড HadeethEnc API থেকে আসে। মূল উৎসের লেখা পরিবর্তন না করে দেখানো হয়।</p>
          <a href="https://hadeethenc.com/bn" target="_blank" rel="noreferrer" className="mt-2 inline-flex text-xs font-semibold text-amber-200/75 underline underline-offset-4">HadeethEnc উৎস</a>
        </aside>

        <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.035] p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row">
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="এই পৃষ্ঠার হাদিস খুঁজুন…" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-amber-300/40" />
            <button type="button" onClick={() => void loadList(1)} disabled={loadingList || !categoryId} className="rounded-xl border border-white/10 px-4 py-3 text-xs font-bold text-white/70 transition hover:bg-white/5 disabled:opacity-40">Refresh</button>
          </div>
          {loadingList ? (
            <div className="mt-4 space-y-2">{Array.from({ length: 5 }, (_, index) => <div key={index} className="h-[68px] animate-pulse rounded-xl bg-white/[0.05]" />)}</div>
          ) : filteredItems.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-white/40">এই পৃষ্ঠায় কোনো হাদিস পাওয়া যায়নি।</div>
          ) : (
            <div className="mt-4 space-y-2">
              {filteredItems.map((item) => (
                <div key={item.id} className="space-y-2">
                  <button key={item.id} type="button" onClick={() => void openHadith(item)} className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-300/25 hover:bg-amber-300/[0.04] ${selected?.id === item.id || loadingDetailId === item.id ? "border-amber-300/30 bg-amber-300/[0.06]" : "border-white/[0.07] bg-black/10"}`}>
                    <span className="min-w-0"><span className="block text-sm font-semibold leading-6 text-white/85">{item.title}</span><span className="mt-1 block text-[10px] text-white/35">ID: {item.id}{counts[item.id] ? ` · পড়েছেন ${counts[item.id]} বার` : ""}</span></span>
                    <span className="shrink-0 text-amber-200/60">{selected?.id === item.id ? "⌃" : "→"}</span>
                  </button>
                  {loadingDetailId === item.id && (
                    <section aria-live="polite" className="rounded-2xl border border-amber-300/15 bg-gradient-to-br from-amber-500/[0.06] to-white/[0.025] p-4 sm:p-5">
                      <p className="text-xs font-bold text-amber-100/70">হাদিসের বিস্তারিত লোড হচ্ছে…</p>
                      <div className="mt-3 h-4 w-2/3 animate-pulse rounded bg-white/10" />
                      <div className="mt-2 h-24 animate-pulse rounded bg-white/[0.06]" />
                    </section>
                  )}
                  {selected?.id === item.id && (
                    <section id={`hadith-detail-${item.id}`} className="scroll-mt-5 rounded-2xl border border-amber-300/15 bg-gradient-to-br from-amber-500/[0.07] to-white/[0.025] p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-200/60">Hadith detail · #{selected.id}</p><h3 className="mt-1 text-lg font-black text-white">{selected.title || "হাদিস"}</h3></div>
                        <button type="button" onClick={() => setSelected(null)} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/55 hover:bg-white/5">বন্ধ করুন</button>
                      </div>
                      {selected.grade && <span className="mt-3 inline-flex rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1 text-[11px] font-bold text-emerald-100">API grade: {selected.grade}</span>}
                      {!selected.grade && <span className="mt-3 inline-flex rounded-full border border-amber-300/20 bg-amber-300/10 px-3 py-1 text-[11px] text-amber-100">এই response-এ grade দেওয়া নেই</span>}
                      {selected.attribution && <div className="mt-3 rounded-xl border border-emerald-200/10 bg-emerald-200/[0.04] p-3"><p className="text-[10px] font-bold uppercase tracking-[0.15em] text-emerald-100/55">বর্ণনাকারী / API attribution</p><p className="mt-1 text-sm leading-6 text-white/75">{selected.attribution}</p></div>}
                      {selected.hadeeth && <div className="mt-3 rounded-xl border border-white/[0.07] bg-black/15 p-4 text-[15px] leading-8 text-white/85">{selected.hadeeth}</div>}
                      {selected.reference && <div className="mt-3 rounded-xl border border-amber-200/15 bg-amber-200/[0.045] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-[10px] font-bold uppercase tracking-[0.17em] text-amber-100/75">মূল উৎস ও বিস্তারিত রেফারেন্স · Takhrij</p><span className="rounded-full border border-white/10 px-2 py-1 text-[9px] text-white/40">{selected.referenceLanguage === "ar" ? "Arabic source metadata" : "Bengali API metadata"}</span></div><p dir="auto" className="mt-2 whitespace-pre-line break-words text-sm leading-7 text-white/75">{selected.reference}</p></div>}
                      {!selected.reference && <div className="mt-3 rounded-xl border border-amber-200/10 bg-amber-200/[0.035] p-3 text-xs leading-6 text-amber-100/65">এই রেকর্ডের API response-এ বিস্তারিত takhrij/reference পাওয়া যায়নি। নিচের মূল HadeethEnc রেকর্ডে উৎসের তথ্য দেখুন; কোনো গ্রন্থ বা নম্বর অনুমান করে যোগ করা হয়নি।</div>}
                      {selected.explanation && <div className="mt-3"><p className="text-[10px] font-bold uppercase tracking-[0.17em] text-amber-200/60">ব্যাখ্যা</p><p className="mt-2 whitespace-pre-line text-sm leading-7 text-white/65">{selected.explanation}</p></div>}
                      {Array.isArray(selected.hints) && selected.hints.length > 0 && <div className="mt-3"><p className="text-[10px] font-bold uppercase tracking-[0.17em] text-amber-200/60">উপকারিতা / Points</p><ul className="mt-2 list-inside list-disc space-y-1 text-sm leading-6 text-white/65">{selected.hints.map((hint, index) => <li key={`${index}-${hint}`}>{hint}</li>)}</ul></div>}
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
                        <span className="text-xs text-white/40">HadeethEnc ID: {selected.id} · পড়েছেন {selectedCount.toLocaleString("bn-BD")} বার</span>
                        <div className="flex flex-wrap gap-2"><a href={selectedSourceUrl} target="_blank" rel="noreferrer" className="rounded-xl border border-white/10 px-4 py-2.5 text-xs font-bold text-white/65 hover:bg-white/5">মূল উৎস ↗</a><button type="button" onClick={() => markRead(selected.id)} className="rounded-xl bg-amber-300 px-4 py-2.5 text-xs font-black text-[#211606] transition hover:bg-amber-200">পড়া শেষ · Mark Read</button></div>
                      </div>
                    </section>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className="mt-4 flex items-center justify-between border-t border-white/[0.07] pt-4">
            <span className="text-[11px] text-white/40">পৃষ্ঠা {page.toLocaleString("bn-BD")} / {lastPage.toLocaleString("bn-BD")}</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => void loadList(Math.max(1, page - 1))} disabled={page <= 1 || loadingList} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white/60 disabled:opacity-30">আগের</button>
              <button type="button" onClick={() => void loadList(Math.min(lastPage, page + 1))} disabled={page >= lastPage || loadingList} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white/60 disabled:opacity-30">পরের</button>
            </div>
          </div>
        </section>
      </div>

      <p className="text-[10px] leading-5 text-white/30">হাদিসের বাংলা লেখা ও ব্যাখ্যা HadeethEnc থেকে সরাসরি দেখানো হয়। অনুবাদ/ব্যাখ্যা প্রকাশকের; API-তে প্রদর্শিত গ্রেডই অনুসরণ করুন। এটি কোনো ফতোয়া বা ব্যক্তিগত ধর্মীয় পরামর্শ নয়।</p>
    </div>
  );
}
