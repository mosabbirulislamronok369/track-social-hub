"use client";

import { useMemo, useState, type FormEvent } from "react";

type Polynomial = [number, number, number]; // constant, x, x²

type AlgebraStep = { title: string; detail: string };
type SolveResult = {
  steps: AlgebraStep[];
  answer: string;
  summary: string;
};

const EXAMPLES = [
  { label: "Linear", value: "2x + 3 = 11" },
  { label: "Brackets", value: "3(x + 2) = 18" },
  { label: "Quadratic", value: "x^2 - 5x + 6 = 0" },
  { label: "Both sides", value: "4x + 7 = 2x + 15" },
];

const EPSILON = 1e-10;

function clean(value: number): number {
  if (Math.abs(value) < EPSILON) return 0;
  return Number(value.toFixed(10));
}

function formatNumber(value: number): string {
  const n = clean(value);
  if (Number.isInteger(n)) return String(n);
  return String(Number(n.toFixed(8)));
}

function addPoly(a: Polynomial, b: Polynomial): Polynomial {
  return [clean(a[0] + b[0]), clean(a[1] + b[1]), clean(a[2] + b[2])];
}

function subPoly(a: Polynomial, b: Polynomial): Polynomial {
  return [clean(a[0] - b[0]), clean(a[1] - b[1]), clean(a[2] - b[2])];
}

function scalePoly(a: Polynomial, scalar: number): Polynomial {
  return [clean(a[0] * scalar), clean(a[1] * scalar), clean(a[2] * scalar)];
}

function multiplyPoly(a: Polynomial, b: Polynomial): Polynomial {
  const result = [0, 0, 0, 0, 0];
  for (let i = 0; i <= 2; i += 1) {
    for (let j = 0; j <= 2; j += 1) {
      if (Math.abs(a[i]) < EPSILON || Math.abs(b[j]) < EPSILON) continue;
      if (i + j > 2) throw new Error("এই ক্যালকুলেটর সর্বোচ্চ x² পর্যন্ত সমীকরণ সমাধান করে।");
      result[i + j] += a[i] * b[j];
    }
  }
  return [clean(result[0]), clean(result[1]), clean(result[2])];
}

function polynomialDegree(poly: Polynomial): number {
  if (Math.abs(poly[2]) > EPSILON) return 2;
  if (Math.abs(poly[1]) > EPSILON) return 1;
  return 0;
}

function formatPolynomial(poly: Polynomial): string {
  const parts: string[] = [];
  const terms: Array<{ coefficient: number; symbol: string }> = [
    { coefficient: poly[2], symbol: "x²" },
    { coefficient: poly[1], symbol: "x" },
    { coefficient: poly[0], symbol: "" },
  ];

  for (const { coefficient: raw, symbol } of terms) {
    const coefficient = clean(raw);
    if (coefficient === 0) continue;
    const abs = Math.abs(coefficient);
    const magnitude = symbol && abs === 1 ? "" : formatNumber(abs);
    const term = `${magnitude}${symbol}`;
    if (!parts.length) parts.push(coefficient < 0 ? `-${term}` : term);
    else parts.push(coefficient < 0 ? ` - ${term}` : ` + ${term}`);
  }

  return parts.join("") || "0";
}

function tokenize(source: string): string[] {
  const input = source.replace(/[−–]/g, "-").replace(/[×·]/g, "*").replace(/÷/g, "/").replace(/²/g, "^2").trim();
  if (!input) throw new Error("একটি সমীকরণ লিখো।");

  const tokens: string[] = [];
  const pattern = /\s*(?:(\d+(?:\.\d*)?|\.\d+)|([a-zA-Z]+)|([()+\-*/^=]))/y;
  let position = 0;
  while (position < input.length) {
    pattern.lastIndex = position;
    const match = pattern.exec(input);
    if (!match) throw new Error(`এই চিহ্নটি বুঝতে পারিনি: “${input[position]}”`);
    const token = match[1] ?? match[2] ?? match[3];
    if (match[2] && match[2].toLowerCase() !== "x") {
      throw new Error("এখন শুধু x variable সমর্থিত। যেমন: 2x + 3 = 11");
    }
    tokens.push(match[2] ? "x" : token);
    position = pattern.lastIndex;
  }

  // Allow common algebra notation such as 2x, 3(x + 1), and (x + 1)(x - 1).
  const expanded: string[] = [];
  const canEnd = (token: string) => /^\d/.test(token) || token === "x" || token === ")";
  const canStartImplicit = (token: string) => token === "x" || token === "(";
  for (const token of tokens) {
    const previous = expanded[expanded.length - 1];
    if (previous && canEnd(previous) && canStartImplicit(token)) expanded.push("*");
    expanded.push(token);
  }
  return expanded;
}

function parsePolynomial(source: string): Polynomial {
  const tokens = tokenize(source);
  let index = 0;

  const peek = () => tokens[index];
  const consume = () => tokens[index++];

  const parseExpression = (): Polynomial => {
    let value = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const operator = consume();
      const right = parseTerm();
      value = operator === "+" ? addPoly(value, right) : subPoly(value, right);
    }
    return value;
  };

  const parseTerm = (): Polynomial => {
    let value = parseUnary();
    while (peek() === "*" || peek() === "/") {
      const operator = consume();
      const right = parseUnary();
      if (operator === "*") {
        value = multiplyPoly(value, right);
      } else {
        if (polynomialDegree(right) !== 0) throw new Error("variable দিয়ে ভাগ করা এখন সমর্থিত নয়।");
        if (Math.abs(right[0]) < EPSILON) throw new Error("শূন্য দিয়ে ভাগ করা যায় না।");
        value = scalePoly(value, 1 / right[0]);
      }
    }
    return value;
  };

  const parseUnary = (): Polynomial => {
    if (peek() === "+") {
      consume();
      return parseUnary();
    }
    if (peek() === "-") {
      consume();
      return scalePoly(parseUnary(), -1);
    }

    let value = parsePrimary();
    if (peek() === "^") {
      consume();
      const exponentToken = consume();
      if (exponentToken !== "0" && exponentToken !== "1" && exponentToken !== "2") {
        throw new Error("শুধু power 0, 1 অথবা 2 সমর্থিত।");
      }
      const exponent = Number(exponentToken);
      if (exponent === 0) value = [1, 0, 0];
      else if (exponent === 2) value = multiplyPoly(value, value);
    }
    return value;
  };

  const parsePrimary = (): Polynomial => {
    const token = consume();
    if (!token) throw new Error("সমীকরণের একটি অংশ অসম্পূর্ণ।");
    if (token === "x") return [0, 1, 0];
    if (/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(token)) return [Number(token), 0, 0];
    if (token === "(") {
      const inner = parseExpression();
      if (consume() !== ")") throw new Error("বন্ধনী ) অনুপস্থিত।");
      return inner;
    }
    throw new Error(`“${token}” অংশটি সমীকরণে ব্যবহার করা যাচ্ছে না।`);
  };

  const result = parseExpression();
  if (index < tokens.length) throw new Error(`“${tokens[index]}” অংশটি অতিরিক্ত বা ভুল জায়গায় আছে।`);
  return result;
}

function solveEquation(rawEquation: string): SolveResult {
  const equation = rawEquation.replace(/[−–]/g, "-").replace(/[×·]/g, "*").replace(/÷/g, "/");
  const equalPositions = [...equation].reduce<number[]>((all, char, index) => (char === "=" ? [...all, index] : all), []);
  if (equalPositions.length !== 1) throw new Error("একটি সমীকরণে ঠিক একটি = চিহ্ন থাকতে হবে।");

  const splitAt = equalPositions[0];
  const leftSource = equation.slice(0, splitAt).trim();
  const rightSource = equation.slice(splitAt + 1).trim();
  if (!leftSource || !rightSource) throw new Error("= চিহ্নের দুই পাশে সমীকরণ লিখো।");

  const left = parsePolynomial(leftSource);
  const right = parsePolynomial(rightSource);
  const normalized = subPoly(left, right);
  const degree = polynomialDegree(normalized);
  const [c, b, a] = normalized;
  const steps: AlgebraStep[] = [
    { title: "সমীকরণটি বুঝে নিই", detail: `${leftSource} = ${rightSource}` },
    { title: "দুই পাশ সরল করি", detail: `বাম পাশ: ${formatPolynomial(left)}\nডান পাশ: ${formatPolynomial(right)}` },
    { title: "সব পদ বাম পাশে আনি", detail: `${formatPolynomial(normalized)} = 0` },
  ];

  if (degree === 0) {
    if (Math.abs(c) < EPSILON) {
      return { steps: [...steps, { title: "ফলাফল", detail: "দুই পাশ একই রাশি। তাই x-এর সব বাস্তব মান সমাধান।" }], answer: "অসীম সংখ্যক সমাধান", summary: "সমীকরণটি সব x-এর জন্য সত্য।" };
    }
    return { steps: [...steps, { title: "ফলাফল", detail: `${formatNumber(c)} = 0 অসম্ভব।` }], answer: "কোনো সমাধান নেই", summary: "এই সমীকরণের কোনো মান নেই যা শর্ত পূরণ করে।" };
  }

  if (degree === 1) {
    steps.push({ title: "x-যুক্ত পদ আলাদা করি", detail: `${formatNumber(b)}x ${c < 0 ? "-" : "+"} ${formatNumber(Math.abs(c))} = 0\n${formatNumber(b)}x = ${formatNumber(-c)}` });
    const root = clean(-c / b);
    steps.push({ title: "দুই পাশকে x-এর সহগ দিয়ে ভাগ করি", detail: `x = ${formatNumber(-c)} ÷ ${formatNumber(b)}\nx = ${formatNumber(root)}` });
    return { steps, answer: `x = ${formatNumber(root)}`, summary: "একটি বাস্তব সমাধান পাওয়া গেছে।" };
  }

  const discriminant = clean(b * b - 4 * a * c);
  steps.push({ title: "Quadratic Formula ব্যবহার করি", detail: `a = ${formatNumber(a)}, b = ${formatNumber(b)}, c = ${formatNumber(c)}\nx = (−b ± √(b² − 4ac)) ÷ 2a` });
  steps.push({ title: "Discriminant (D) বের করি", detail: `D = b² − 4ac\nD = (${formatNumber(b)})² − 4 × ${formatNumber(a)} × ${formatNumber(c)}\nD = ${formatNumber(discriminant)}` });

  if (discriminant > EPSILON) {
    const sqrtD = Math.sqrt(discriminant);
    const root1 = clean((-b + sqrtD) / (2 * a));
    const root2 = clean((-b - sqrtD) / (2 * a));
    steps.push({ title: "দুটি মান বের করি", detail: `x₁ = (−${formatNumber(b)} + √${formatNumber(discriminant)}) ÷ ${formatNumber(2 * a)} = ${formatNumber(root1)}\nx₂ = (−${formatNumber(b)} − √${formatNumber(discriminant)}) ÷ ${formatNumber(2 * a)} = ${formatNumber(root2)}` });
    return { steps, answer: `x = ${formatNumber(root1)} অথবা x = ${formatNumber(root2)}`, summary: "দুটি বাস্তব সমাধান পাওয়া গেছে।" };
  }

  if (Math.abs(discriminant) <= EPSILON) {
    const root = clean(-b / (2 * a));
    steps.push({ title: "একটি পুনরাবৃত্ত সমাধান", detail: `D = 0, তাই x = −b ÷ 2a\nx = ${formatNumber(root)}` });
    return { steps, answer: `x = ${formatNumber(root)}`, summary: "একটি বাস্তব সমাধান (double root) পাওয়া গেছে।" };
  }

  const real = clean(-b / (2 * a));
  const imaginary = clean(Math.sqrt(-discriminant) / Math.abs(2 * a));
  const sign = (value: number) => (value < 0 ? "-" : "+");
  const complexAnswer = `x = ${formatNumber(real)} ${sign(1)} ${formatNumber(imaginary)}i অথবা x = ${formatNumber(real)} - ${formatNumber(imaginary)}i`;
  steps.push({ title: "বাস্তব সমাধান নেই", detail: `D < 0, তাই দুটি জটিল সমাধান।\nবাস্তব অংশ = ${formatNumber(real)}\nকাল্পনিক অংশের মান = ${formatNumber(imaginary)}` });
  return { steps, answer: complexAnswer, summary: "বাস্তব সংখ্যায় সমাধান নেই; জটিল সমাধান দেখানো হয়েছে।" };
}

function StepNumber({ number }: { number: number }) {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-violet-300/20 bg-violet-400/10 text-sm font-bold text-violet-200">
      {number}
    </span>
  );
}

export default function AlgebraCalculator() {
  const [equation, setEquation] = useState("2x + 3 = 11");
  const [mode, setMode] = useState<"steps" | "normal">("steps");
  const [result, setResult] = useState<SolveResult | null>(null);
  const [error, setError] = useState("");

  const modeDescription = useMemo(
    () => mode === "steps" ? "প্রতিটি ধাপ ও নিয়মের ব্যাখ্যাসহ সমাধান দেখাবে।" : "সরাসরি চূড়ান্ত উত্তর দেখাবে।",
    [mode],
  );

  const solve = (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    try {
      const solved = solveEquation(equation);
      setResult(solved);
      setError("");
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : "সমীকরণটি সমাধান করা যায়নি।");
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-7 sm:px-6 lg:px-8">
      <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-violet-300/15 bg-violet-400/10 px-3 py-1 text-xs font-semibold text-violet-200">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-300" /> Math tools
          </div>
          <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">Algebra Calculator</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-white/50">সমীকরণ লিখে সমাধান করো—ধাপে ধাপে বুঝে অথবা সরাসরি উত্তর দেখে।</p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.035] px-4 py-3 text-xs text-white/45">
          Supported: Linear & Quadratic equations
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(300px,.9fr)]">
        <section className="rounded-3xl border border-white/[0.09] bg-[linear-gradient(145deg,rgba(139,92,246,.12),rgba(30,30,55,.25)_45%,rgba(255,255,255,.025))] p-4 shadow-[0_24px_70px_-42px_rgba(0,0,0,.9)] sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white">তোমার সমীকরণ</h2>
              <p className="mt-1 text-xs text-white/45">উদাহরণ: 2x + 3 = 11</p>
            </div>
            <div className="inline-flex rounded-xl border border-white/10 bg-black/20 p-1" role="group" aria-label="Calculator mode">
              <button type="button" onClick={() => setMode("steps")} aria-pressed={mode === "steps"} className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${mode === "steps" ? "bg-violet-400/20 text-violet-100 shadow" : "text-white/45 hover:text-white"}`}>
                Step-by-Step
              </button>
              <button type="button" onClick={() => setMode("normal")} aria-pressed={mode === "normal"} className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${mode === "normal" ? "bg-violet-400/20 text-violet-100 shadow" : "text-white/45 hover:text-white"}`}>
                Normal Mode
              </button>
            </div>
          </div>

          <form onSubmit={solve}>
            <label htmlFor="algebra-equation" className="mb-2 block text-xs font-semibold uppercase tracking-[.14em] text-white/45">Equation</label>
            <input
              id="algebra-equation"
              value={equation}
              onChange={(event) => setEquation(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              placeholder="যেমন: x² - 5x + 6 = 0"
              className="w-full rounded-2xl border border-violet-300/20 bg-[#090914]/80 px-4 py-4 font-mono text-lg text-white outline-none transition placeholder:text-white/20 focus:border-violet-300/60 focus:ring-4 focus:ring-violet-400/10 sm:text-2xl"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              {["x", "x^2", "+", "−", "(", ")", "="] .map((token) => (
                <button key={token} type="button" onClick={() => setEquation((current) => `${current}${token}`)} className="min-w-9 rounded-lg border border-white/10 bg-white/[0.045] px-3 py-2 font-mono text-sm text-white/65 transition hover:border-violet-300/30 hover:bg-violet-400/10 hover:text-white">
                  {token}
                </button>
              ))}
              <button type="button" onClick={() => setEquation("")} className="ml-auto rounded-lg border border-white/10 px-3 py-2 text-xs text-white/45 hover:bg-white/5 hover:text-white">Clear</button>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="submit" className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-5 py-3.5 text-sm font-bold text-white shadow-[0_12px_30px_-14px_rgba(139,92,246,.9)] transition hover:-translate-y-0.5 hover:shadow-[0_16px_35px_-14px_rgba(139,92,246,.75)] sm:flex-none sm:min-w-40">
                Solve Equation <span aria-hidden="true">→</span>
              </button>
              <button type="button" onClick={() => { setEquation("2x + 3 = 11"); setResult(null); setError(""); }} className="rounded-xl border border-white/10 px-5 py-3.5 text-sm font-semibold text-white/60 transition hover:bg-white/5 hover:text-white">
                Reset
              </button>
            </div>
          </form>
          <p className="mt-4 text-xs text-white/35">{modeDescription} বন্ধনী, 2x, x² এবং দুই পাশেই x থাকা সমীকরণ সমর্থিত।</p>
          {error && <div role="alert" className="mt-4 rounded-xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-sm leading-6 text-rose-200">{error}</div>}
        </section>

        <section className="rounded-3xl border border-white/[0.08] bg-white/[0.035] p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-white">Try an example</h2>
            <span className="text-xs text-white/35">Tap to use</span>
          </div>
          <div className="space-y-2.5">
            {EXAMPLES.map((example) => (
              <button key={example.value} type="button" onClick={() => { setEquation(example.value); setResult(null); setError(""); }} className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-black/15 px-4 py-3 text-left transition hover:border-violet-300/25 hover:bg-violet-400/[0.06]">
                <span>
                  <span className="block text-[10px] font-bold uppercase tracking-[.14em] text-white/35">{example.label}</span>
                  <span className="mt-1 block font-mono text-sm text-white/80">{example.value}</span>
                </span>
                <span className="text-white/25 transition group-hover:translate-x-1 group-hover:text-violet-200">→</span>
              </button>
            ))}
          </div>
          <div className="mt-5 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
            <h3 className="text-sm font-bold text-white/80">কীভাবে লিখবে?</h3>
            <ul className="mt-2 space-y-1.5 text-xs leading-5 text-white/45">
              <li>• গুণ: 2x অথবা 2*x</li>
              <li>• Power: x^2 অথবা x²</li>
              <li>• বন্ধনী: 3(x + 2) = 18</li>
              <li>• দুই পাশে সমীকরণ: 4x + 7 = 2x + 15</li>
            </ul>
          </div>
        </section>
      </div>

      {result && (
        <section aria-live="polite" className="mt-5 overflow-hidden rounded-3xl border border-emerald-300/15 bg-[linear-gradient(135deg,rgba(16,185,129,.09),rgba(255,255,255,.025))] shadow-[0_24px_70px_-50px_rgba(16,185,129,.55)]">
          <div className="border-b border-white/[0.07] p-5 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[.14em] text-emerald-200/60">{mode === "steps" ? "Step-by-step solution" : "Normal result"}</p>
                <h2 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">{result.answer}</h2>
                <p className="mt-1 text-sm text-white/45">{result.summary}</p>
              </div>
              <div className="rounded-2xl border border-emerald-200/15 bg-emerald-200/[0.07] px-4 py-3 text-center">
                <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-100/50">Solved</div>
                <div className="mt-1 text-xl">✓</div>
              </div>
            </div>
          </div>
          {mode === "steps" ? (
            <div className="space-y-3 p-4 sm:p-6">
              {result.steps.map((step, index) => (
                <div key={`${step.title}-${index}`} className="flex gap-3 rounded-2xl border border-white/[0.07] bg-black/15 p-4 sm:gap-4">
                  <StepNumber number={index + 1} />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-white">{step.title}</h3>
                    <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-sm leading-7 text-emerald-100/80">{step.detail}</pre>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-5 pb-5 text-sm text-white/55 sm:px-6">সমীকরণটির সমাধান উপরে দেখানো হয়েছে। ধাপ দেখতে Step-by-Step Mode নির্বাচন করো।</div>
          )}
        </section>
      )}

      <div className="mt-5 rounded-2xl border border-amber-200/10 bg-amber-200/[0.04] px-4 py-3 text-xs leading-5 text-amber-100/55">
        এই সংস্করণে এক চলকবিশিষ্ট linear ও quadratic polynomial equation (সর্বোচ্চ x²) সমর্থিত। Higher-degree equation, variable denominator ও একাধিক variable এখনো সমর্থিত নয়।
      </div>
    </div>
  );
}
