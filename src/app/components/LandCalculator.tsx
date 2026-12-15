"use client";

import { useMemo, useState } from "react";

type UnitKey = "sqft" | "decimal" | "katha" | "bigha" | "acre" | "sqm" | "hectare" | "sqyd";
type TabKey = "convert" | "plot" | "combine" | "price" | "share";
type ShapeKey = "rectangle" | "triangle" | "trapezoid" | "quadrilateral";
type LengthKey = "ft" | "m" | "yd";

const UNITS: { key: UnitKey; label: string; bn: string; sqft: number }[] = [
  { key: "decimal", label: "Decimal / Shotok", bn: "শতক / ডেসিমেল", sqft: 435.6 },
  { key: "katha", label: "Katha", bn: "কাঠা", sqft: 720 },
  { key: "bigha", label: "Bigha", bn: "বিঘা", sqft: 14400 },
  { key: "acre", label: "Acre", bn: "একর", sqft: 43560 },
  { key: "sqft", label: "Square feet", bn: "বর্গফুট", sqft: 1 },
  { key: "sqm", label: "Square metre", bn: "বর্গমিটার", sqft: 10.76391041671 },
  { key: "sqyd", label: "Square yard", bn: "বর্গগজ / বর্গইয়ার্ড", sqft: 9 },
  { key: "hectare", label: "Hectare", bn: "হেক্টর", sqft: 107639.104167 },
];

const LENGTH_TO_FT: Record<LengthKey, number> = { ft: 1, m: 3.280839895, yd: 3 };
const LENGTH_LABELS: Record<LengthKey, string> = { ft: "Feet", m: "Metre", yd: "Yard" };
const fmt = (n: number, max = 4) => Number.isFinite(n)
  ? new Intl.NumberFormat("en-US", { maximumFractionDigits: max }).format(n)
  : "—";
const money = (n: number) => Number.isFinite(n)
  ? new Intl.NumberFormat("en-BD", { style: "currency", currency: "BDT", maximumFractionDigits: 2 }).format(n)
  : "—";
const toSqFt = (value: string | number, unit: UnitKey) => Math.max(0, Number(value) || 0) * UNITS.find((u) => u.key === unit)!.sqft;
const fromSqFt = (sqft: number, unit: UnitKey) => sqft / UNITS.find((u) => u.key === unit)!.sqft;
const areaLabel = (sqft: number) => `${fmt(fromSqFt(sqft, "decimal"))} শতক`;
const triangleArea = (a: number, b: number, c: number) => {
  if (a <= 0 || b <= 0 || c <= 0 || a + b <= c || a + c <= b || b + c <= a) return NaN;
  const s = (a + b + c) / 2;
  return Math.sqrt(Math.max(0, s * (s - a) * (s - b) * (s - c)));
};

function NumberField({ label, value, onChange, placeholder = "0", suffix }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; suffix?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm text-slate-300">{label}</span>
      <div className="flex items-center rounded-xl border border-white/10 bg-slate-950/70 focus-within:border-emerald-400/60">
        <input
          type="number" inputMode="decimal" min="0" step="any" value={value}
          onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-white outline-none placeholder:text-slate-600"
        />
        {suffix ? <span className="px-3 text-xs text-slate-500">{suffix}</span> : null}
      </div>
    </label>
  );
}

function SelectField<T extends string>({ label, value, onChange, options }: {
  label: string; value: T; onChange: (value: T) => void; options: { value: T; label: string }[];
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm text-slate-300">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-white outline-none focus:border-emerald-400/60">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

function ResultCard({ sqft, title = "Calculated land area" }: { sqft: number; title?: string }) {
  const valid = Number.isFinite(sqft) && sqft > 0;
  return (
    <div className="rounded-2xl border border-emerald-400/20 bg-gradient-to-br from-emerald-500/10 to-cyan-500/5 p-4">
      <p className="text-sm text-emerald-200/80">{title}</p>
      {valid ? (
        <>
          <p className="mt-1 text-3xl font-bold tracking-tight text-white">{fmt(fromSqFt(sqft, "decimal"))} <span className="text-base font-medium text-emerald-200">শতক</span></p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <div className="rounded-xl bg-black/20 p-2"><p className="text-xs text-slate-400">কাঠা</p><p className="font-semibold text-white">{fmt(fromSqFt(sqft, "katha"))}</p></div>
            <div className="rounded-xl bg-black/20 p-2"><p className="text-xs text-slate-400">বিঘা</p><p className="font-semibold text-white">{fmt(fromSqFt(sqft, "bigha"))}</p></div>
            <div className="rounded-xl bg-black/20 p-2"><p className="text-xs text-slate-400">বর্গফুট</p><p className="font-semibold text-white">{fmt(sqft, 2)}</p></div>
            <div className="rounded-xl bg-black/20 p-2"><p className="text-xs text-slate-400">বর্গমিটার</p><p className="font-semibold text-white">{fmt(fromSqft(sqft, "sqm"), 2)}</p></div>
          </div>
        </>
      ) : <p className="mt-2 text-sm text-slate-400">সঠিক মাপ দিলে ফলাফল এখানে দেখা যাবে।</p>}
    </div>
  );
}

export default function LandCalculator() {
  const [tab, setTab] = useState<TabKey>("convert");

  // Unit converter
  const [convertValue, setConvertValue] = useState("1");
  const [convertUnit, setConvertUnit] = useState<UnitKey>("decimal");
  const [customName, setCustomName] = useState("আমার স্থানীয় একক");
  const [customSqFt, setCustomSqFt] = useState("871.2");

  // Plot geometry
  const [shape, setShape] = useState<ShapeKey>("rectangle");
  const [lengthUnit, setLengthUnit] = useState<LengthKey>("ft");
  const [dims, setDims] = useState({ length: "60", width: "40", base: "30", height: "20", parallelA: "40", parallelB: "25", a: "30", b: "40", c: "35", d: "25", diagonal: "45" });
  const setDim = (key: keyof typeof dims, value: string) => setDims((old) => ({ ...old, [key]: value }));

  const plotResult = useMemo(() => {
    const f = LENGTH_TO_FT[lengthUnit];
    const n = (key: keyof typeof dims) => Number(dims[key]) * f;
    if (shape === "rectangle") {
      const l = n("length"), w = n("width");
      return { area: l > 0 && w > 0 ? l * w : NaN, perimeter: l > 0 && w > 0 ? 2 * (l + w) : NaN };
    }
    if (shape === "triangle") {
      const b = n("base"), h = n("height");
      return { area: b > 0 && h > 0 ? b * h / 2 : NaN, perimeter: NaN };
    }
    if (shape === "trapezoid") {
      const a = n("parallelA"), b = n("parallelB"), h = n("height");
      return { area: a > 0 && b > 0 && h > 0 ? ((a + b) / 2) * h : NaN, perimeter: NaN };
    }
    const a = n("a"), b = n("b"), c = n("c"), d = n("d"), diagonal = n("diagonal");
    const first = triangleArea(a, b, diagonal);
    const second = triangleArea(c, d, diagonal);
    return { area: Number.isFinite(first) && Number.isFinite(second) ? first + second : NaN, perimeter: [a, b, c, d].every((v) => v > 0) ? a + b + c + d : NaN };
  }, [dims, lengthUnit, shape]);

  // Combine multiple plots
  type PlotRow = { id: number; value: string; unit: UnitKey; op: "add" | "subtract" };
  const [plotRows, setPlotRows] = useState<PlotRow[]>([
    { id: 1, value: "5", unit: "decimal", op: "add" },
    { id: 2, value: "2", unit: "katha", op: "add" },
  ]);
  const combinedSqFt = useMemo(() => plotRows.reduce((sum, row, index) => {
    const amount = toSqFt(row.value, row.unit);
    return sum + (index === 0 || row.op === "add" ? amount : -amount);
  }, 0), [plotRows]);

  // Price calculator
  const [priceArea, setPriceArea] = useState("10");
  const [priceAreaUnit, setPriceAreaUnit] = useState<UnitKey>("decimal");
  const [rate, setRate] = useState("500000");
  const [rateUnit, setRateUnit] = useState<UnitKey>("decimal");
  const [extraCost, setExtraCost] = useState("0");
  const [discount, setDiscount] = useState("0");
  const priceResult = useMemo(() => {
    const areaSqFt = toSqFt(priceArea, priceAreaUnit);
    const base = areaSqFt / UNITS.find((u) => u.key === rateUnit)!.sqft * Math.max(0, Number(rate) || 0);
    return { base, total: Math.max(0, base + Math.max(0, Number(extraCost) || 0) - Math.max(0, Number(discount) || 0)) };
  }, [priceArea, priceAreaUnit, rate, rateUnit, extraCost, discount]);

  // Share calculator
  type Owner = { id: number; name: string; percent: string };
  const [shareArea, setShareArea] = useState("10");
  const [shareUnit, setShareUnit] = useState<UnitKey>("decimal");
  const [owners, setOwners] = useState<Owner[]>([
    { id: 1, name: "অংশীদার ১", percent: "50" },
    { id: 2, name: "অংশীদার ২", percent: "50" },
  ]);
  const percentTotal = owners.reduce((sum, o) => sum + (Number(o.percent) || 0), 0);
  const totalShareSqFt = toSqFt(shareArea, shareUnit);
  const shareValid = owners.length > 0 && Math.abs(percentTotal - 100) < 0.001 && owners.every((o) => Number(o.percent) >= 0);
  const equalShares = () => setOwners((old) => {
    if (old.length === 0) return old;
    const base = Math.floor((100 / old.length) * 10000) / 10000;
    return old.map((o, index) => ({
      ...o,
      percent: (index === old.length - 1 ? 100 - base * (old.length - 1) : base).toFixed(4).replace(/0+$/, "").replace(/\.$/, ""),
    }));
  });
  const tabs: { key: TabKey; label: string; icon: string }[] = [
    { key: "convert", label: "একক রূপান্তর", icon: "⇄" },
    { key: "plot", label: "জমির মাপ", icon: "⌗" },
    { key: "combine", label: "যোগ-বিয়োগ", icon: "＋" },
    { key: "price", label: "দাম হিসাব", icon: "৳" },
    { key: "share", label: "ভাগ-বণ্টন", icon: "◫" },
  ];

  return (
    <main className="min-h-screen bg-[#070711] px-3 py-6 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="relative overflow-hidden rounded-3xl border border-emerald-400/15 bg-gradient-to-br from-emerald-950/80 via-slate-900 to-cyan-950/50 p-5 sm:p-7">
          <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-emerald-400/10 blur-3xl" />
          <div className="relative flex flex-wrap items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-emerald-400/15 text-2xl text-emerald-200">⌂</div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-200/70">Track Social Hub · Utility</p>
              <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Land Calculator</h1>
              <p className="mt-1 text-sm text-slate-300">জমির মাপ, একক, দাম ও অংশীদারি হিসাব—এক জায়গায়</p>
            </div>
          </div>
          <div className="relative mt-5 grid grid-cols-2 gap-2 text-xs text-slate-300 sm:grid-cols-4">
            <div className="rounded-xl border border-white/10 bg-black/15 p-3">বাংলাদেশি একক</div>
            <div className="rounded-xl border border-white/10 bg-black/15 p-3">Live calculation</div>
            <div className="rounded-xl border border-white/10 bg-black/15 p-3">Offline usable</div>
            <div className="rounded-xl border border-white/10 bg-black/15 p-3">No storage needed</div>
          </div>
        </header>

        <nav className="flex gap-2 overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/60 p-2">
          {tabs.map((t) => (
            <button key={t.key} type="button" onClick={() => setTab(t.key)} className={`shrink-0 rounded-xl px-3 py-2.5 text-sm font-medium transition ${tab === t.key ? "bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-950/30" : "text-slate-300 hover:bg-white/5 hover:text-white"}`}>
              <span className="mr-2">{t.icon}</span>{t.label}
            </button>
          ))}
        </nav>

        {tab === "convert" && (
          <section className="grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
            <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 sm:p-5">
              <h2 className="text-lg font-semibold">জমির পরিমাণ রূপান্তর</h2>
              <p className="mt-1 text-sm text-slate-400">একটি এককে পরিমাণ লিখলেই অন্য এককগুলো একসঙ্গে দেখাবে।</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <NumberField label="পরিমাণ" value={convertValue} onChange={setConvertValue} />
                <SelectField label="যে একক থেকে রূপান্তর" value={convertUnit} onChange={setConvertUnit} options={UNITS.map((u) => ({ value: u.key, label: `${u.bn} · ${u.label}` }))} />
              </div>
              <div className="mt-4 rounded-xl border border-amber-400/15 bg-amber-500/5 p-3 text-xs leading-5 text-amber-100/80">
                স্থানীয় কাঠা/বিঘা/কানি এলাকার ভিত্তিতে ভিন্ন হতে পারে। এখানে ভূমি মন্ত্রণালয়ের প্রকাশিত প্রচলিত বাংলাদেশি মান ধরা হয়েছে। দলিল বা খতিয়ানের একক আলাদা হলে Custom Local Unit ব্যবহার করো।
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 sm:p-5">
              <h2 className="text-lg font-semibold">সমতুল্য পরিমাণ</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {UNITS.map((u) => {
                  const sqft = toSqFt(convertValue, convertUnit);
                  return <div key={u.key} className={`rounded-xl border p-3 ${u.key === convertUnit ? "border-emerald-400/30 bg-emerald-400/10" : "border-white/5 bg-slate-950/50"}`}>
                    <p className="text-xs text-slate-400">{u.bn} <span className="text-slate-600">· {u.label}</span></p>
                    <p className="mt-1 break-all text-xl font-semibold text-white">{fmt(fromSqFt(sqft, u.key), 6)}</p>
                  </div>;
                })}
              </div>
              <div className="mt-4 border-t border-white/10 pt-4">
                <h3 className="text-sm font-semibold text-emerald-200">Custom Local Unit</h3>
                <p className="mt-1 text-xs text-slate-400">আপনার এলাকার কানি/গণ্ডা বা অন্য এককের ১ একক কত বর্গফুট, তা দলিল/স্থানীয় জরিপ অনুযায়ী লিখুন।</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="block space-y-1"><span className="text-xs text-slate-400">এককের নাম</span><input value={customName} onChange={(e) => setCustomName(e.target.value)} className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-white outline-none" /></label>
                  <NumberField label="১ একক = কত বর্গফুট" value={customSqFt} onChange={setCustomSqFt} suffix="sq ft" />
                </div>
                <p className="mt-2 text-sm text-white">{customName || "Custom unit"}: <strong className="text-emerald-200">{Number(customSqFt) > 0 ? fmt(toSqFt(convertValue, convertUnit) / Number(customSqFt), 6) : "—"}</strong></p>
              </div>
            </div>
          </section>
        )}

        {tab === "plot" && (
          <section className="grid gap-4 lg:grid-cols-[1fr_0.9fr]">
            <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 sm:p-5">
              <h2 className="text-lg font-semibold">জমির আকৃতি অনুযায়ী আয়তন</h2>
              <p className="mt-1 text-sm text-slate-400">মাপগুলো একই দৈর্ঘ্য এককে দাও।</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <SelectField label="জমির আকৃতি" value={shape} onChange={setShape} options={[
                  { value: "rectangle", label: "আয়তক্ষেত্র (Rectangle)" },
                  { value: "triangle", label: "ত্রিভুজ (Triangle)" },
                  { value: "trapezoid", label: "ট্রাপিজিয়াম" },
                  { value: "quadrilateral", label: "চার বাহুর জমি + কর্ণ" },
                ]} />
                <SelectField label="দৈর্ঘ্যের একক" value={lengthUnit} onChange={setLengthUnit} options={Object.entries(LENGTH_LABELS).map(([value, label]) => ({ value: value as LengthKey, label }))} />
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {shape === "rectangle" && <>
                  <NumberField label="দৈর্ঘ্য" value={dims.length} onChange={(v) => setDim("length", v)} suffix={lengthUnit} />
                  <NumberField label="প্রস্থ" value={dims.width} onChange={(v) => setDim("width", v)} suffix={lengthUnit} />
                </>}
                {shape === "triangle" && <>
                  <NumberField label="ভূমি (Base)" value={dims.base} onChange={(v) => setDim("base", v)} suffix={lengthUnit} />
                  <NumberField label="উচ্চতা (Height)" value={dims.height} onChange={(v) => setDim("height", v)} suffix={lengthUnit} />
                </>}
                {shape === "trapezoid" && <>
                  <NumberField label="সমান্তরাল বাহু A" value={dims.parallelA} onChange={(v) => setDim("parallelA", v)} suffix={lengthUnit} />
                  <NumberField label="সমান্তরাল বাহু B" value={dims.parallelB} onChange={(v) => setDim("parallelB", v)} suffix={lengthUnit} />
                  <NumberField label="উচ্চতা" value={dims.height} onChange={(v) => setDim("height", v)} suffix={lengthUnit} />
                </>}
                {shape === "quadrilateral" && <>
                  <NumberField label="বাহু A" value={dims.a} onChange={(v) => setDim("a", v)} suffix={lengthUnit} />
                  <NumberField label="বাহু B" value={dims.b} onChange={(v) => setDim("b", v)} suffix={lengthUnit} />
                  <NumberField label="বাহু C" value={dims.c} onChange={(v) => setDim("c", v)} suffix={lengthUnit} />
                  <NumberField label="বাহু D" value={dims.d} onChange={(v) => setDim("d", v)} suffix={lengthUnit} />
                  <NumberField label="কর্ণ (Diagonal)" value={dims.diagonal} onChange={(v) => setDim("diagonal", v)} suffix={lengthUnit} />
                </>}
              </div>
              {shape === "quadrilateral" && <p className="mt-3 rounded-xl bg-amber-500/5 p-3 text-xs leading-5 text-amber-100/80">এই হিসাব কর্ণ দিয়ে জমিকে দুইটি ত্রিভুজ ধরে Heron’s formula ব্যবহার করে। বাহু ও কর্ণের মাপ বাস্তব জমির সঙ্গে মিলিয়ে দাও।</p>}
            </div>
            <div className="space-y-4">
              <ResultCard sqft={plotResult.area} title="জমির মোট আয়তন" />
              {Number.isFinite(plotResult.perimeter) && <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4"><p className="text-sm text-slate-400">চারপাশের মোট দৈর্ঘ্য (Perimeter)</p><p className="mt-1 text-2xl font-bold text-white">{fmt(plotResult.perimeter / LENGTH_TO_FT[lengthUnit], 3)} {LENGTH_LABELS[lengthUnit]}</p></div>}
              <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 text-sm leading-6 text-slate-300">এটি গাণিতিক হিসাব। বাঁকা সীমানা, অসম ঢাল, রাস্তা/খাল বা জরিপের জটিলতা থাকলে লাইসেন্সধারী সার্ভেয়ার দিয়ে পরিমাপ মিলিয়ে নাও।</div>
            </div>
          </section>
        )}

        {tab === "combine" && (
          <section className="grid gap-4 lg:grid-cols-[1fr_0.9fr]">
            <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-lg font-semibold">একাধিক জমি যোগ-বিয়োগ</h2><p className="mt-1 text-sm text-slate-400">ভিন্ন এককের একাধিক প্লট একসঙ্গে হিসাব করো।</p></div><button type="button" onClick={() => setPlotRows((r) => [...r, { id: Math.max(0, ...r.map((x) => x.id)) + 1, value: "", unit: "decimal", op: "add" }])} className="rounded-xl bg-emerald-400 px-3 py-2 text-sm font-semibold text-slate-950">＋ প্লট যোগ</button></div>
              <div className="mt-4 space-y-2">
                {plotRows.map((row, index) => <div key={row.id} className="grid grid-cols-[1fr_1fr] gap-2 rounded-xl border border-white/5 bg-slate-950/60 p-3 sm:grid-cols-[100px_1fr_1fr_40px]">
                  {index > 0 ? <SelectField label="হিসাব" value={row.op} onChange={(v) => setPlotRows((r) => r.map((x) => x.id === row.id ? { ...x, op: v } : x))} options={[{ value: "add", label: "+ যোগ" }, { value: "subtract", label: "− বিয়োগ" }]} /> : <div className="flex items-end pb-3 text-sm font-semibold text-emerald-200">প্রথম প্লট</div>}
                  <NumberField label={`প্লট ${index + 1}`} value={row.value} onChange={(v) => setPlotRows((r) => r.map((x) => x.id === row.id ? { ...x, value: v } : x))} />
                  <SelectField label="একক" value={row.unit} onChange={(v) => setPlotRows((r) => r.map((x) => x.id === row.id ? { ...x, unit: v } : x))} options={UNITS.map((u) => ({ value: u.key, label: u.bn }))} />
                  <div className="flex items-end"><button type="button" disabled={plotRows.length <= 1} onClick={() => setPlotRows((r) => r.filter((x) => x.id !== row.id))} className="h-10 w-10 rounded-lg text-rose-300 hover:bg-rose-400/10 disabled:opacity-30" aria-label="Remove plot">×</button></div>
                </div>)}
              </div>
            </div>
            <div className="space-y-3"><ResultCard sqft={combinedSqFt} title="যোগ-বিয়োগের পর মোট জমি" />{combinedSqFt < 0 && <p className="rounded-xl border border-rose-400/20 bg-rose-500/10 p-3 text-sm text-rose-200">বিয়োগের পর ফলাফল ঋণাত্মক হয়েছে। ইনপুটগুলো পরীক্ষা করো।</p>}</div>
          </section>
        )}

        {tab === "price" && (
          <section className="grid gap-4 lg:grid-cols-[1fr_0.9fr]">
            <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 sm:p-5">
              <h2 className="text-lg font-semibold">জমির দাম ও মোট মূল্য</h2>
              <p className="mt-1 text-sm text-slate-400">প্রতি এককের দাম দিলে মোট জমির আনুমানিক মূল্য বের হবে।</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <NumberField label="জমির পরিমাণ" value={priceArea} onChange={setPriceArea} />
                <SelectField label="জমির একক" value={priceAreaUnit} onChange={setPriceAreaUnit} options={UNITS.map((u) => ({ value: u.key, label: u.bn }))} />
                <NumberField label="প্রতি এককের দাম (৳)" value={rate} onChange={setRate} />
                <SelectField label="দাম যে একক অনুযায়ী" value={rateUnit} onChange={setRateUnit} options={UNITS.map((u) => ({ value: u.key, label: `প্রতি ${u.bn}` }))} />
                <NumberField label="অন্যান্য খরচ (ঐচ্ছিক)" value={extraCost} onChange={setExtraCost} suffix="৳" />
                <NumberField label="ছাড় / সমন্বয় (ঐচ্ছিক)" value={discount} onChange={setDiscount} suffix="৳" />
              </div>
            </div>
            <div className="space-y-3 rounded-2xl border border-white/10 bg-slate-900/60 p-4 sm:p-5">
              <p className="text-sm text-slate-400">জমির মূল দাম</p><p className="text-2xl font-bold text-white">{money(priceResult.base)}</p>
              <div className="rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-4"><p className="text-sm text-emerald-100/80">খরচ ও ছাড় সমন্বয়ের পর মোট</p><p className="mt-1 break-all text-3xl font-bold text-white">{money(priceResult.total)}</p></div>
              <p className="text-xs leading-5 text-slate-400">এটি শুধু তোমার দেওয়া rate ও খরচের গাণিতিক হিসাব। রেজিস্ট্রেশন, কর, ফি বা আইনি খরচ এতে স্বয়ংক্রিয়ভাবে ধরা হয়নি।</p>
            </div>
          </section>
        )}

        {tab === "share" && (
          <section className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 sm:p-5">
              <h2 className="text-lg font-semibold">অংশীদারদের মধ্যে জমি ভাগ</h2>
              <p className="mt-1 text-sm text-slate-400">প্রত্যেকের অংশ শতাংশে দাও; মোট ১০০% হতে হবে।</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-1"><NumberField label="মোট জমির পরিমাণ" value={shareArea} onChange={setShareArea} /><SelectField label="মোট জমির একক" value={shareUnit} onChange={setShareUnit} options={UNITS.map((u) => ({ value: u.key, label: u.bn }))} /></div>
              <div className="mt-4 flex items-center justify-between gap-2"><h3 className="font-semibold">অংশীদার</h3><button type="button" onClick={equalShares} className="rounded-lg border border-emerald-300/20 px-3 py-1.5 text-xs text-emerald-200 hover:bg-emerald-300/10">সমান ভাগ</button></div>
              <div className="mt-3 space-y-2">
                {owners.map((owner, index) => <div key={owner.id} className="grid grid-cols-[1fr_100px_36px] gap-2"><input value={owner.name} onChange={(e) => setOwners((r) => r.map((x) => x.id === owner.id ? { ...x, name: e.target.value } : x))} aria-label="Owner name" className="min-w-0 rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none" placeholder={`অংশীদার ${index + 1}`} /><div className="relative"><input type="number" min="0" max="100" step="any" value={owner.percent} onChange={(e) => setOwners((r) => r.map((x) => x.id === owner.id ? { ...x, percent: e.target.value } : x))} aria-label="Share percentage" className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 pr-7 text-sm text-white outline-none" /><span className="absolute right-2 top-2.5 text-xs text-slate-500">%</span></div><button type="button" disabled={owners.length <= 1} onClick={() => setOwners((r) => r.filter((x) => x.id !== owner.id))} className="rounded-lg text-rose-300 hover:bg-rose-400/10 disabled:opacity-30" aria-label="Remove owner">×</button></div>)}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p className={`text-sm font-semibold ${Math.abs(percentTotal - 100) < 0.001 ? "text-emerald-300" : "text-amber-300"}`}>মোট অংশ: {fmt(percentTotal, 3)}%</p><button type="button" disabled={owners.length >= 10} onClick={() => setOwners((r) => [...r, { id: Math.max(0, ...r.map((x) => x.id)) + 1, name: `অংশীদার ${r.length + 1}`, percent: "0" }])} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-30">＋ অংশীদার যোগ</button></div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 sm:p-5">
              <h3 className="font-semibold">প্রত্যেকের প্রাপ্য জমি</h3>
              {!shareValid && <p className="mt-2 rounded-xl border border-amber-400/20 bg-amber-500/5 p-3 text-sm text-amber-100">সঠিক ভাগ পেতে অংশের যোগফল ১০০% করো। এখন যোগফল {fmt(percentTotal, 3)}%।</p>}
              <div className="mt-3 space-y-2">
                {owners.map((owner) => {
                  const percent = Number(owner.percent) || 0;
                  const sqft = totalShareSqFt * percent / 100;
                  return <div key={owner.id} className="rounded-xl border border-white/5 bg-slate-950/50 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold text-white">{owner.name || "নাম দেওয়া হয়নি"}</p><p className="text-sm text-emerald-200">{fmt(percent, 3)}%</p></div>
                    <p className="mt-1 text-lg font-bold text-white">{fmt(fromSqFt(sqft, "decimal"))} শতক</p>
                    <p className="text-xs text-slate-400">{fmt(fromSqFt(sqft, "katha"))} কাঠা · {fmt(sqft, 2)} বর্গফুট</p>
                  </div>;
                })}
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-400">এটি কেবল শতাংশ অনুযায়ী গাণিতিক ভাগ। উত্তরাধিকার বা আইনি বণ্টনের হিসাব হিসেবে ব্যবহার করার আগে প্রযোজ্য আইন ও কাগজপত্র অনুযায়ী বিশেষজ্ঞের সঙ্গে যাচাই করো।</p>
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-white/10 bg-slate-900/40 p-4 text-sm leading-6 text-slate-300">
          <h2 className="font-semibold text-white">বাংলাদেশের প্রচলিত মান ও সতর্কতা</h2>
          <p className="mt-1">১ শতক/ডেসিমেল = ৪৩৫.৬ বর্গফুট; ১ কাঠা ≈ ৭২০ বর্গফুট; ১ বিঘা = ২০ কাঠা (প্রচলিত মান); ১ একর = ৪৩,৫৬০ বর্গফুট = ১০০ শতক। অঞ্চলভেদে বিঘা, কাঠা, কানি ও গণ্ডার ব্যবহার ভিন্ন হতে পারে।</p>
          <p className="mt-2 text-xs text-slate-400">চূড়ান্ত জমির পরিমাণ নির্ধারণে দলিল, খতিয়ান, মৌজা ম্যাপ ও সরকারি/লাইসেন্সধারী সার্ভেয়ারের মাপকে অগ্রাধিকার দাও। এই calculator আইনি মালিকানা বা জমির সীমানা যাচাই করে না।</p>
          <a className="mt-2 inline-flex text-xs font-medium text-emerald-300 underline underline-offset-4 hover:text-emerald-200" href="https://minland.gov.bd/pages/static-pages/694032ae35ce18e1c0560717" target="_blank" rel="noreferrer">ভূমি মন্ত্রণালয়ের ভূমি পরিমাপের এককসমূহ দেখো ↗</a>
        </section>
      </div>
    </main>
  );
}
