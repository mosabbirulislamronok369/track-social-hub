"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import QuranReader from "./QuranReader";
import HadithReader from "./HadithReader";

type BookStatus = "to_read" | "reading" | "completed" | "on_hold";

type Book = {
  id: string;
  user_id: string;
  title: string;
  author: string;
  total_pages: number;
  current_page: number;
  cover_url: string | null;
  status: BookStatus;
  created_at: string;
  updated_at: string;
};

type ReadingSession = {
  id: string;
  pages_read: number;
  from_page: number;
  to_page: number;
  note: string | null;
  read_at: string;
};

const STATUS_LABELS: Record<BookStatus, string> = {
  to_read: "To Read",
  reading: "Reading",
  completed: "Completed",
  on_hold: "On Hold",
};

const STATUS_STYLES: Record<BookStatus, string> = {
  to_read: "border-sky-400/20 bg-sky-400/10 text-sky-200",
  reading: "border-violet-400/20 bg-violet-400/10 text-violet-200",
  completed: "border-emerald-400/20 bg-emerald-400/10 text-emerald-200",
  on_hold: "border-amber-400/20 bg-amber-400/10 text-amber-200",
};

const MAX_COVER_BYTES = 5 * 1024 * 1024;

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatError(error: unknown) {
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return "Something went wrong. Please try again.";
}

export default function BookLibrary() {
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [activeTab, setActiveTab] = useState<"books" | "quran" | "hadith">("books");

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [totalPages, setTotalPages] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState("");

  const [progressBook, setProgressBook] = useState<Book | null>(null);
  const [pagesRead, setPagesRead] = useState("");
  const [sessionNote, setSessionNote] = useState("");
  const [sessions, setSessions] = useState<ReadingSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  const refreshBooks = useCallback(async () => {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError) throw userError;
    if (!user) {
      setBooks([]);
      return;
    }

    const { data, error: queryError } = await supabase
      .from("books")
      .select("*")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });

    if (queryError) throw queryError;
    setBooks((data ?? []) as Book[]);
  }, []);

  useEffect(() => {
    let mounted = true;

    async function load() {
      try {
        setLoading(true);
        setError("");
        await refreshBooks();
      } catch (loadError) {
        if (mounted) setError(formatError(loadError));
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void load();
    return () => {
      mounted = false;
    };
  }, [refreshBooks]);

  useEffect(() => {
    return () => {
      if (coverPreview.startsWith("blob:")) URL.revokeObjectURL(coverPreview);
    };
  }, [coverPreview]);

  const filteredBooks = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return books.filter((book) => {
      const matchesSearch =
        !normalized ||
        book.title.toLowerCase().includes(normalized) ||
        book.author.toLowerCase().includes(normalized);
      const matchesStatus = statusFilter === "all" || book.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [books, search, statusFilter]);

  const stats = useMemo(() => {
    return {
      total: books.length,
      reading: books.filter((book) => book.status === "reading").length,
      completed: books.filter((book) => book.status === "completed").length,
      pages: books.reduce((sum, book) => sum + Number(book.current_page || 0), 0),
    };
  }, [books]);

  function resetEditor() {
    setEditorOpen(false);
    setEditingBook(null);
    setTitle("");
    setAuthor("");
    setTotalPages("");
    setCoverUrl("");
    setCoverFile(null);
    setCoverPreview("");
    if (coverInputRef.current) coverInputRef.current.value = "";
  }

  function openCreateEditor() {
    setError("");
    setNotice("");
    setEditingBook(null);
    setTitle("");
    setAuthor("");
    setTotalPages("");
    setCoverUrl("");
    setCoverFile(null);
    setCoverPreview("");
    setEditorOpen(true);
  }

  function openEditEditor(book: Book) {
    setError("");
    setNotice("");
    setEditingBook(book);
    setTitle(book.title);
    setAuthor(book.author);
    setTotalPages(String(book.total_pages));
    setCoverUrl(book.cover_url ?? "");
    setCoverFile(null);
    setCoverPreview(book.cover_url ?? "");
    setEditorOpen(true);
  }

  function handleCoverChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file for the book cover.");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      setError("Book cover image must be 5 MB or smaller.");
      event.target.value = "";
      return;
    }

    setError("");
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  }

  async function uploadCover(file: File, userId: string) {
    const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const safeExtension = /^[a-z0-9]{1,8}$/.test(extension) ? extension : "jpg";
    const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${safeExtension}`;
    const { error: uploadError } = await supabase.storage
      .from("book-covers")
      .upload(path, file, {
        cacheControl: "3600",
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) throw uploadError;
    const { data } = supabase.storage.from("book-covers").getPublicUrl(path);
    return data.publicUrl;
  }

  async function saveBook(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    const pageCount = Number(totalPages);
    if (!title.trim() || !author.trim()) {
      setError("Book name and author name are required.");
      return;
    }
    if (!Number.isInteger(pageCount) || pageCount < 1) {
      setError("Total pages must be a whole number greater than zero.");
      return;
    }
    if (editingBook && pageCount < editingBook.current_page) {
      setError(`Total pages cannot be less than your current progress (${editingBook.current_page}).`);
      return;
    }

    setSaving(true);
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error("Please sign in again to save your book.");

      let nextCoverUrl: string | null = coverUrl.trim() || null;
      if (coverFile) nextCoverUrl = await uploadCover(coverFile, user.id);

      const values = {
        title: title.trim(),
        author: author.trim(),
        total_pages: pageCount,
        cover_url: nextCoverUrl,
        updated_at: new Date().toISOString(),
      };

      if (editingBook) {
        const { error: updateError } = await supabase
          .from("books")
          .update(values)
          .eq("id", editingBook.id)
          .eq("user_id", user.id);
        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase.from("books").insert({
          ...values,
          user_id: user.id,
          current_page: 0,
          status: "to_read",
        });
        if (insertError) throw insertError;
      }

      await refreshBooks();
      resetEditor();
      setNotice(editingBook ? "Book details updated." : "Book added to your library.");
    } catch (saveError) {
      setError(formatError(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function deleteBook(book: Book) {
    const confirmed = window.confirm(`Delete “${book.title}” and its reading history?`);
    if (!confirmed) return;

    setError("");
    setNotice("");
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error("Please sign in again.");

      const { error: deleteError } = await supabase
        .from("books")
        .delete()
        .eq("id", book.id)
        .eq("user_id", userData.user.id);
      if (deleteError) throw deleteError;

      setBooks((current) => current.filter((item) => item.id !== book.id));
      setNotice("Book and its reading history deleted.");
      if (progressBook?.id === book.id) setProgressBook(null);
    } catch (deleteError) {
      setError(formatError(deleteError));
    }
  }

  async function setBookStatus(book: Book, status: BookStatus) {
    setError("");
    setNotice("");
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error("Please sign in again.");

      const { error: updateError } = await supabase
        .from("books")
        .update({ status, updated_at: new Date().toISOString() })
        .eq("id", book.id)
        .eq("user_id", userData.user.id);
      if (updateError) throw updateError;
      await refreshBooks();
      setNotice(status === "reading" ? "Book moved to Currently Reading." : `Book moved to ${STATUS_LABELS[status]}.`);
    } catch (statusError) {
      setError(formatError(statusError));
    }
  }

  async function loadSessions(bookId: string) {
    setSessionsLoading(true);
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error("Please sign in again.");

      const { data, error: queryError } = await supabase
        .from("book_reading_sessions")
        .select("id, pages_read, from_page, to_page, note, read_at")
        .eq("book_id", bookId)
        .eq("user_id", userData.user.id)
        .order("read_at", { ascending: false })
        .limit(8);
      if (queryError) throw queryError;
      setSessions((data ?? []) as ReadingSession[]);
    } catch (sessionError) {
      setError(formatError(sessionError));
      setSessions([]);
    } finally {
      setSessionsLoading(false);
    }
  }

  function openProgress(book: Book) {
    setProgressBook(book);
    setPagesRead("");
    setSessionNote("");
    setSessions([]);
    void loadSessions(book.id);
  }

  async function saveReadingSession(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!progressBook) return;

    const count = Number(pagesRead);
    const remaining = progressBook.total_pages - progressBook.current_page;
    if (!Number.isInteger(count) || count < 1) {
      setError("Enter how many pages you read in this session.");
      return;
    }
    if (count > remaining) {
      setError(`Only ${remaining} pages remain in this book.`);
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { data, error: rpcError } = await supabase.rpc("record_book_reading", {
        p_book_id: progressBook.id,
        p_pages_read: count,
        p_note: sessionNote.trim() || null,
      });
      if (rpcError) throw rpcError;

      await refreshBooks();
      await loadSessions(progressBook.id);
      const resultRow = Array.isArray(data) ? data[0] : data;
      const newPage = Number(resultRow?.current_page ?? progressBook.current_page + count);
      setProgressBook({ ...progressBook, current_page: newPage, status: newPage >= progressBook.total_pages ? "completed" : "reading" });
      setPagesRead("");
      setSessionNote("");
      setNotice(`Saved ${count} pages of reading progress.`);
    } catch (progressError) {
      setError(formatError(progressError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-7 px-4 py-7 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.24em] text-violet-300/70">Personal Library</p>
          <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">Book Reading</h1>
          <p className="mt-2 max-w-2xl text-sm text-white/45">Add your books, record every reading session, and follow your page-by-page progress.</p>
        </div>
        {activeTab === "books" && (
          <button
            type="button"
            onClick={openCreateEditor}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-violet-950/30 transition hover:brightness-110"
          >
            <span className="text-lg leading-none">＋</span> Add Book
          </button>
        )}
      </div>

      <div className="inline-flex flex-wrap gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-1">
        <button type="button" onClick={() => setActiveTab("books")} className={`rounded-lg px-5 py-2.5 text-sm font-bold transition ${activeTab === "books" ? "bg-violet-500 text-white shadow-lg shadow-violet-950/30" : "text-white/50 hover:bg-white/5 hover:text-white"}`}>
          📚 My Books
        </button>
        <button type="button" onClick={() => setActiveTab("quran")} className={`rounded-lg px-5 py-2.5 text-sm font-bold transition ${activeTab === "quran" ? "bg-emerald-500 text-[#06130e] shadow-lg shadow-emerald-950/30" : "text-white/50 hover:bg-white/5 hover:text-white"}`}>
          ۞ Read Quran
        </button>
        <button type="button" onClick={() => setActiveTab("hadith")} className={`rounded-lg px-5 py-2.5 text-sm font-bold transition ${activeTab === "hadith" ? "bg-amber-300 text-[#201606] shadow-lg shadow-amber-950/20" : "text-white/50 hover:bg-white/5 hover:text-white"}`}>
          📜 Hadith
        </button>
      </div>

      {activeTab === "books" ? (
        <>
      {(error || notice) && (
        <div className={`rounded-xl border px-4 py-3 text-sm ${error ? "border-red-400/20 bg-red-400/10 text-red-200" : "border-emerald-400/20 bg-emerald-400/10 text-emerald-200"}`}>
          {error || notice}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Books in Library", value: stats.total, icon: "▤" },
          { label: "Currently Reading", value: stats.reading, icon: "◷" },
          { label: "Books Completed", value: stats.completed, icon: "✓" },
          { label: "Pages Read", value: stats.pages.toLocaleString(), icon: "↗" },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-4 shadow-[0_14px_35px_-28px_rgba(0,0,0,0.9)]">
            <div className="flex items-center justify-between text-white/40">
              <span className="text-xs font-medium">{stat.label}</span>
              <span className="text-lg text-violet-300">{stat.icon}</span>
            </div>
            <p className="mt-2 text-2xl font-black tabular-nums text-white">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search book or author..."
          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-violet-400/50"
        />
        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-xl border border-white/10 bg-[#12111d] px-4 py-3 text-sm text-white outline-none focus:border-violet-400/50"
        >
          <option value="all">All Books</option>
          <option value="to_read">To Read</option>
          <option value="reading">Reading</option>
          <option value="completed">Completed</option>
          <option value="on_hold">On Hold</option>
        </select>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-12 text-center text-sm text-white/45">Loading your library…</div>
      ) : filteredBooks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-16 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-400/10 text-3xl">📚</div>
          <h2 className="text-lg font-bold text-white">{books.length ? "No matching books" : "Your reading shelf is empty"}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-white/40">{books.length ? "Try a different search or status filter." : "Add a book with its author and total page count to start tracking your reading."}</p>
          {!books.length && <button type="button" onClick={openCreateEditor} className="mt-5 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-violet-500">Add your first book</button>}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filteredBooks.map((book) => {
            const percent = Math.min(100, Math.round((book.current_page / book.total_pages) * 100));
            return (
              <article key={book.id} className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11101b]/85 p-4 shadow-[0_18px_45px_-35px_rgba(0,0,0,0.95)] transition hover:border-violet-400/25">
                <div className="flex gap-4">
                  <div className="h-36 w-24 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-violet-500/20 to-fuchsia-500/10">
                    {book.cover_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={book.cover_url} alt={`${book.title} cover`} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center gap-2 text-violet-200/75"><span className="text-4xl">📖</span><span className="px-2 text-center text-[10px] font-semibold">BOOK COVER</span></div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold ${STATUS_STYLES[book.status]}`}>{STATUS_LABELS[book.status]}</span>
                    <h2 className="mt-2 line-clamp-2 text-base font-bold leading-snug text-white">{book.title}</h2>
                    <p className="mt-1 truncate text-xs text-white/45">by {book.author}</p>
                    <p className="mt-3 text-xs text-white/45">{book.current_page.toLocaleString()} / {book.total_pages.toLocaleString()} pages</p>
                    <p className="mt-0.5 text-xl font-black text-white">{percent}%</p>
                  </div>
                </div>

                <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400 transition-all" style={{ width: `${percent}%` }} />
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {book.current_page < book.total_pages ? (
                    <button type="button" onClick={() => openProgress(book)} className="flex-1 rounded-lg bg-violet-600 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-violet-500">Update Pages</button>
                  ) : (
                    <span className="flex-1 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 py-2.5 text-center text-xs font-bold text-emerald-200">All pages completed ✓</span>
                  )}
                  {book.status === "to_read" && book.current_page < book.total_pages && (
                    <button type="button" onClick={() => void setBookStatus(book, "reading")} className="rounded-lg border border-white/10 px-3 py-2.5 text-xs font-semibold text-white/65 hover:bg-white/5">Start</button>
                  )}
                  {book.status === "reading" && book.current_page < book.total_pages && (
                    <button type="button" onClick={() => void setBookStatus(book, "on_hold")} className="rounded-lg border border-amber-400/15 px-3 py-2.5 text-xs font-semibold text-amber-200/80 hover:bg-amber-400/10">Hold</button>
                  )}
                  {book.status === "on_hold" && book.current_page < book.total_pages && (
                    <button type="button" onClick={() => void setBookStatus(book, "reading")} className="rounded-lg border border-violet-400/20 px-3 py-2.5 text-xs font-semibold text-violet-200 hover:bg-violet-400/10">Resume</button>
                  )}
                  <button type="button" onClick={() => openEditEditor(book)} className="rounded-lg border border-white/10 px-3 py-2.5 text-xs font-semibold text-white/65 hover:bg-white/5">Edit</button>
                  <button type="button" onClick={() => void deleteBook(book)} aria-label={`Delete ${book.title}`} className="rounded-lg border border-red-400/15 px-3 py-2.5 text-xs font-semibold text-red-300/75 hover:bg-red-400/10">Delete</button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editorOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) resetEditor(); }}>
          <form onSubmit={saveBook} className="my-6 w-full max-w-xl rounded-2xl border border-white/10 bg-[#11101b] p-5 shadow-2xl sm:p-7">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-300/70">My Library</p><h2 className="mt-1 text-2xl font-black text-white">{editingBook ? "Edit Book" : "Add a Book"}</h2></div>
              <button type="button" onClick={resetEditor} className="rounded-lg px-3 py-1 text-xl text-white/45 hover:bg-white/5 hover:text-white" aria-label="Close">×</button>
            </div>
            <div className="space-y-4">
              <label className="block"><span className="mb-1.5 block text-xs font-semibold text-white/65">Book Name *</span><input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Enter book title" className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-violet-400/50" /></label>
              <label className="block"><span className="mb-1.5 block text-xs font-semibold text-white/65">Author Name *</span><input required value={author} onChange={(event) => setAuthor(event.target.value)} placeholder="Enter writer / author name" className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-violet-400/50" /></label>
              <label className="block"><span className="mb-1.5 block text-xs font-semibold text-white/65">Total Pages *</span><input required type="number" min="1" step="1" value={totalPages} onChange={(event) => setTotalPages(event.target.value)} placeholder="e.g. 320" className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-violet-400/50" /></label>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-white/65">Book Cover (Optional)</span>
                <div className="flex items-center gap-4 rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-3">
                  <div className="h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-violet-400/10">
                    {coverPreview ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={coverPreview} alt="Book cover preview" className="h-full w-full object-cover" />
                    ) : <div className="flex h-full items-center justify-center text-2xl">📖</div>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-white/45">Upload JPG, PNG, WEBP or another image format. Maximum 5 MB.</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" onClick={() => coverInputRef.current?.click()} className="rounded-lg border border-violet-400/25 bg-violet-400/10 px-3 py-2 text-xs font-bold text-violet-200 hover:bg-violet-400/15">Choose Image</button>
                      {coverPreview && <button type="button" onClick={() => { setCoverFile(null); setCoverUrl(""); setCoverPreview(""); if (coverInputRef.current) coverInputRef.current.value = ""; }} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white/50 hover:bg-white/5">Remove</button>}
                    </div>
                    <input ref={coverInputRef} type="file" accept="image/*" onChange={handleCoverChange} className="hidden" />
                  </div>
                </div>
              </div>
            </div>
            {error && <p className="mt-4 rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-200">{error}</p>}
            <div className="mt-6 flex justify-end gap-2"><button type="button" onClick={resetEditor} className="rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-white/60 hover:bg-white/5">Cancel</button><button disabled={saving} type="submit" className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-60">{saving ? "Saving…" : editingBook ? "Save Changes" : "Add Book"}</button></div>
          </form>
        </div>
      )}

      {progressBook && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setProgressBook(null); }}>
          <div className="my-6 w-full max-w-lg rounded-2xl border border-white/10 bg-[#11101b] p-5 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-300/70">Reading Session</p><h2 className="mt-1 text-xl font-black text-white">{progressBook.title}</h2><p className="mt-1 text-xs text-white/45">{progressBook.current_page} of {progressBook.total_pages} pages read</p></div>
              <button type="button" onClick={() => setProgressBook(null)} className="rounded-lg px-3 py-1 text-xl text-white/45 hover:bg-white/5 hover:text-white" aria-label="Close">×</button>
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400" style={{ width: `${Math.min(100, (progressBook.current_page / progressBook.total_pages) * 100)}%` }} /></div>
            <form onSubmit={saveReadingSession} className="mt-5 space-y-3">
              <label className="block"><span className="mb-1.5 block text-xs font-semibold text-white/65">How many pages did you read now?</span><input required type="number" min="1" max={progressBook.total_pages - progressBook.current_page} step="1" value={pagesRead} onChange={(event) => setPagesRead(event.target.value)} placeholder={`Pages read (up to ${progressBook.total_pages - progressBook.current_page})`} className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-violet-400/50" /></label>
              <label className="block"><span className="mb-1.5 block text-xs font-semibold text-white/65">Session note (Optional)</span><input value={sessionNote} onChange={(event) => setSessionNote(event.target.value)} placeholder="e.g. Read chapter 4" className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-violet-400/50" /></label>
              {error && <p className="rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-200">{error}</p>}
              <button disabled={saving} type="submit" className="w-full rounded-xl bg-violet-600 px-5 py-3 text-sm font-bold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-60">{saving ? "Saving Progress…" : "Save Reading Progress"}</button>
            </form>
            <div className="mt-6 border-t border-white/[0.08] pt-4">
              <h3 className="text-sm font-bold text-white">Recent Reading Sessions</h3>
              {sessionsLoading ? <p className="mt-3 text-xs text-white/40">Loading history…</p> : sessions.length === 0 ? <p className="mt-3 text-xs text-white/40">No reading sessions recorded yet.</p> : (
                <div className="mt-3 space-y-2">
                  {sessions.map((session) => (
                    <div key={session.id} className="flex items-start justify-between gap-3 rounded-lg bg-white/[0.035] px-3 py-2.5">
                      <div className="min-w-0"><p className="text-xs font-semibold text-white">Pages {session.from_page + 1}–{session.to_page} <span className="text-emerald-300">(+{session.pages_read})</span></p>{session.note && <p className="mt-1 truncate text-[11px] text-white/40">{session.note}</p>}</div>
                      <time className="shrink-0 text-[10px] text-white/35">{formatDate(session.read_at)}</time>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
        </>
      ) : activeTab === "quran" ? (
        <QuranReader />
      ) : (
        <HadithReader />
      )}
    </div>
  );
}
