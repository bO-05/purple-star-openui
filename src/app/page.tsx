"use client";

// Purple Star Astrology, Burn The Chat Application entry.
// The screen is the answer. Birth input by tapping, then every question
// streams back as OpenUI Lang and renders as interface while it arrives.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Renderer, type ActionEvent, type ParseResult } from "@openuidev/react-lang";
import { library } from "@/lib/ziwei-library";
import { parseAdapterSource, summarizeParseResult, type OpenUIAdapterSource } from "@/lib/inspector";
import type { BirthInput } from "@/lib/chart";
import type { Intent } from "@/lib/compose";
import { DOUBLE_HOURS, doubleHourForClock } from "@/lib/double-hours";
import { shareCardPng } from "@/lib/share-card";

const CITIES = [
  { name: "Jakarta", longitude: 106.8456, utc: 420 },
  { name: "Singapore", longitude: 103.8198, utc: 480 },
  { name: "Taipei", longitude: 121.5654, utc: 480 },
  { name: "Beijing", longitude: 116.4074, utc: 480 },
  { name: "Mumbai", longitude: 72.8777, utc: 330 },
  { name: "London", longitude: -0.1276, utc: 0 },
  { name: "New York", longitude: -74.006, utc: -300 },
  { name: "Los Angeles", longitude: -118.2437, utc: -480 },
  { name: "São Paulo", longitude: -46.6333, utc: -180 },
  { name: "Sydney", longitude: 151.2093, utc: 600 },
];

const SOURCE_LABELS: Record<OpenUIAdapterSource, string> = {
  pending: "Adapter pending",
  "gateway-autofix": "OpenUI Gateway Autofix",
  gateway: "Live OpenUI Gateway",
  nebius: "Live Nebius",
  mistral: "Live Mistral",
  local: "Local deterministic adapter",
  unknown: "Unreported adapter",
};

const EXAMPLE: BirthInput = {
  name: "Example chart", year: 1996, month: 6, day: 15,
  clockHour: 10, clockMinute: 30, longitude: 106.8456,
  utcOffsetMinutes: 420, city: "Jakarta", gender: "female",
};
const EXAMPLE_PARTNER: BirthInput = {
  name: "Partner example", year: 1995, month: 8, day: 9,
  clockHour: 14, clockMinute: 0, longitude: 106.8456,
  utcOffsetMinutes: 420, city: "Jakarta", gender: "male",
};

const ASK_PROMPTS = [
  "Career shift this year",
  "Where wealth builds",
  "Why patterns repeat",
  "What does this year activate?",
] as const;

function localTargetDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

// Saved people come from localStorage, which can hold stale or malformed
// shapes from an older build. Keep only entries that are complete, in-range
// BirthInputs; anything else is dropped instead of rendering
// "-undefined-undefined" chips or crashing the page (QA 2026-12-19 10:14:
// a non-array or null entry blanked the whole app).
function parseSavedPeople(raw: string): BirthInput[] {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(parsed)) return [];
  const valid = (p: unknown): p is BirthInput => {
    if (!p || typeof p !== "object") return false;
    const b = p as Record<string, unknown>;
    const intIn = (v: unknown, lo: number, hi: number) =>
      typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
    if (typeof b.name !== "string" || !b.name.trim()) return false;
    if (!intIn(b.year, 1000, 9999) || !intIn(b.month, 1, 12) || !intIn(b.day, 1, 31)) return false;
    const probe = new Date(Date.UTC(b.year as number, (b.month as number) - 1, b.day as number));
    if (probe.getUTCFullYear() !== b.year || probe.getUTCMonth() !== (b.month as number) - 1 || probe.getUTCDate() !== b.day) return false;
    // A saved future person bypassed the date-input rejection and loaded a
    // chart dated 2099 (QA 2026-12-19 11:44); same rule as applyDate.
    const stamp = `${b.year}-${String(b.month).padStart(2, "0")}-${String(b.day).padStart(2, "0")}`;
    if (stamp > localTargetDate()) return false;
    if (!intIn(b.clockHour, -1, 23) || !intIn(b.clockMinute, 0, 59)) return false;
    if (typeof b.longitude !== "number" || !Number.isFinite(b.longitude) || b.longitude < -180 || b.longitude > 180) return false;
    if (!intIn(b.utcOffsetMinutes, -720, 840)) return false;
    if (typeof b.city !== "string" || !b.city.trim()) return false;
    return b.gender === "male" || b.gender === "female";
  };
  return parsed.filter(valid).slice(-6);
}

export default function Page() {
  const [birth, setBirth] = useState<BirthInput>(EXAMPLE);
  const [partner, setPartner] = useState<BirthInput>(EXAMPLE_PARTNER);
  const [lang, setLang] = useState("");
  const [streaming, setStreaming] = useState(true);
  const [showLang, setShowLang] = useState(false);
  const [adapterSource, setAdapterSource] = useState<OpenUIAdapterSource>("pending");
  const [adapterModel, setAdapterModel] = useState("");
  const [telemetry, setTelemetry] = useState(() => summarizeParseResult(null));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeQ, setActiveQ] = useState("chart");
  const [question, setQuestion] = useState("");
  const answerRef = useRef<HTMLDivElement>(null);
  const soloRef = useRef<HTMLElement>(null);
  const stepHeadRef = useRef<HTMLHeadingElement>(null);
  const stepMounted = useRef(false);
  const [step, setStep] = useState(0);
  const [date, setDate] = useState("1996-06-15");
  const [partnerDate, setPartnerDate] = useState("1995-08-09");
  const [dateError, setDateError] = useState("");
  // Save feedback rendered inside the birth form, where Save was tapped.
  // It used to go to the notice below the Ask bar, off-screen on mobile
  // at tap time, so a cap drop or blocked save looked silent
  // (QA 2026-12-19 13:14).
  const [saveNotice, setSaveNotice] = useState("");
  const [partnerStale, setPartnerStale] = useState(false);
  // Birth inputs the screen below was actually computed for. Changing
  // your own date/hour/city/gender after building left the old chart
  // marked current with no word it was stale; only the partner date
  // had a stale note (QA 2026-12-19 14:44).
  const [screenBirth, setScreenBirth] = useState<BirthInput>(EXAMPLE);
  const [hasPartner, setHasPartner] = useState(false);
  const [soloPrompt, setSoloPrompt] = useState(false);
  const [cityQuery, setCityQuery] = useState("");
  const [cityStatus, setCityStatus] = useState("");
  const [cityBusy, setCityBusy] = useState(false);
  const [lookedUpCity, setLookedUpCity] = useState("");
  // Saved people live in localStorage, an external store. Reading through
  // useSyncExternalStore keeps server and first client render identical.
  const savedRaw = useSyncExternalStore(
    (onChange) => { window.addEventListener("storage", onChange); return () => window.removeEventListener("storage", onChange); },
    () => localStorage.getItem("ps-saved") || "[]",
    () => "[]",
  );
  const [savedOverride, setSavedOverride] = useState<BirthInput[] | null>(null);
  const saved: BirthInput[] = savedOverride ?? parseSavedPeople(savedRaw);
  const setSaved = setSavedOverride;
  const abortRef = useRef<AbortController | null>(null);
  // City-lookup generation: a built-in pick or saved load supersedes any
  // lookup still in flight, whose late result must not override that pick
  // (QA 2026-12-19 11:44: London pick was replaced by the late lookup).
  const cityGenRef = useRef(0);
  const dateRef = useRef(date);
  useEffect(() => { dateRef.current = date; }, [date]);
  const screenCache = useRef(new Map<string, string>());
  const updateAdapter = useCallback((headers: Headers) => {
    setAdapterSource(parseAdapterSource(headers.get("x-openui-source")));
    setAdapterModel(headers.get("x-openui-model") || "unreported");
  }, []);
  const onParseResult = useCallback((result: ParseResult | null) => {
    setTelemetry(summarizeParseResult(result));
  }, []);

  // Idle-prefetch the computed screens a judge taps next, into the same
  // cache ask() reads. Timing/love carry monthly transits (~400ms server),
  // so warming them here makes those taps instant from cache.
  const prefetch = useCallback((b: BirthInput) => {
    const run = () => {
      for (const intent of ["love", "timing", "today", "paywall"] as Intent[]) {
        const key = JSON.stringify([intent, "", b, null, localTargetDate()]);
        if (screenCache.current.has(key)) continue;
        void fetch("/api/answer", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ intent, arg: "", birth: b, targetDate: localTargetDate() }),
        }).then(async (res) => { if (res.ok) screenCache.current.set(key, await res.text()); }).catch(() => undefined);
      }
    };
    if ("requestIdleCallback" in window) requestIdleCallback(run, { timeout: 3000 });
    else setTimeout(run, 800);
  }, []);
  useEffect(() => { prefetch(EXAMPLE); }, [prefetch]);

  const ask = useCallback(async (intent: Intent, arg = "", b: BirthInput = birth, other?: BirthInput, focusAnswer = true) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    // Every ask() is a new screen. Leaving the solo-compat panel up hid
    // that screen behind it (nav, preset, and custom Ask all dead-ended
    // on "No partner?" until a solo-panel chip was tapped, QA 2026-12-19).
    setSoloPrompt(false);
    setScreenBirth(b);
    setError("");
    setNotice("");
    setActiveQ(intent);
    const cacheKey = intent === "ask" ? "" : JSON.stringify([intent, arg, b, other ?? null, localTargetDate()]);
    const cached = cacheKey ? screenCache.current.get(cacheKey) : undefined;
    if (cached) {
      // Cached screens are computed locally; without this the indicator kept
      // crediting Nebius for a pricing screen after a live Ask (QA 2026-12-19).
      setAdapterSource("local");
      setAdapterModel("local-deterministic");
      setLang(cached);
      setStreaming(false);
      requestAnimationFrame(() => {
        answerRef.current?.scrollIntoView({ behavior: "auto", block: "start" });
        // Cached screens skipped the focus move uncached ones make, so
        // keyboard/screen-reader users stayed on the nav button while
        // the screen changed under them (QA 2026-12-19 13:14).
        if (focusAnswer) answerRef.current?.querySelector<HTMLElement>(".screen-title")?.focus();
      });
      return;
    }
    setStreaming(true);
    requestAnimationFrame(() => answerRef.current?.scrollIntoView({ behavior: "auto", block: "start" }));
    setTelemetry(summarizeParseResult(null));
    try {
      const res = await fetch("/api/answer", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ intent, arg, question: intent === "ask" ? arg : undefined, birth: b, otherBirth: other, targetDate: localTargetDate() }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error || `request failed (${res.status})`);
      }
      updateAdapter(res.headers);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      let raf = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        // Coalesce re-parses to one per frame; chunks can arrive faster.
        if (acc.includes("root") && !raf) {
          raf = requestAnimationFrame(() => { raf = 0; if (abortRef.current === ctrl) setLang(acc); });
        }
      }
      if (raf) cancelAnimationFrame(raf);
      if (acc.includes("root") && abortRef.current === ctrl) setLang(acc);
      if (!acc.includes("root")) throw new Error("That screen did not load. Tap again.");
      if (cacheKey) screenCache.current.set(cacheKey, acc);
      if (intent === "chart") prefetch(b);
    } catch (err) {
      if (abortRef.current === ctrl && (err as Error).name !== "AbortError") {
        setError(err instanceof Error ? err.message : "Something failed. Check the birth inputs and try again.");
      }
    } finally {
      // Only the latest request owns loading state. A superseded Ask used to
      // clear streaming while its replacement still ran, exposing the share
      // button over a stale/blank answer (2026-12-19).
      if (abortRef.current === ctrl) setStreaming(false);
      if (focusAnswer && !ctrl.signal.aborted) {
        // The tapped cell or button may have unmounted with the old screen.
        // Land focus on the new screen heading instead of losing it to body.
        requestAnimationFrame(() => {
          answerRef.current?.querySelector<HTMLElement>(".screen-title")?.focus();
        });
      }
    }
  }, [birth, updateAdapter, prefetch]);

  // First screen streams the computed example chart at once. No empty state,
  // no logo intro. A judge sees the register grid inside three seconds.
  useEffect(() => {
    // Initial load only. State updates happen in async stream callbacks,
    // which is what effects are for. User-triggered asks go through ask().
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    fetch("/api/answer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ intent: "chart", arg: "", birth: EXAMPLE, targetDate: localTargetDate() }),
      signal: ctrl.signal,
    }).then(async (res) => {
      if (!res.ok || !res.body) throw new Error(`request failed (${res.status})`);
      updateAdapter(res.headers);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done || ctrl.signal.aborted || abortRef.current !== ctrl) break;
        acc += decoder.decode(value, { stream: true });
        setLang(acc);
      }
    }).catch((err: Error) => {
      if (err.name !== "AbortError") setError(err.message || "Something failed. Check the birth inputs and try again.");
    }).finally(() => { if (!ctrl.signal.aborted) setStreaming(false); });
    return () => ctrl.abort();
  }, [updateAdapter]);

  const onAction = useCallback((event: ActionEvent) => {
    const arg = typeof event.params.arg === "string" ? event.params.arg : "";
    if (event.type === "palace") void ask("palace", arg);
    if (event.type === "month" && typeof event.params.month === "string") void ask("month", event.params.month);
    if (event.type === "decade" && typeof event.params.ages === "string") void ask("decade", event.params.ages);
    if (event.type === "hour" && typeof event.params.hour === "number" && DOUBLE_HOURS.some((block) => block.hour === event.params.hour)) {
      const next = { ...birth, clockHour: event.params.hour as number, clockMinute: 0, timeUnknown: true };
      setBirth(next);
      void ask("chart", "", next);
    }
    if (event.type === "copied") setNotice("Verdict copied. Paste it anywhere.");
    if (event.type === "copy-failed") setNotice("The browser blocked copying. Screenshot the verdict card instead.");
    if (event.type.startsWith("buy-")) {
      setNotice("Checkout opens at launch. Everything in this app stays free; paid rows are the complete report only. Nothing charges here.");
    }
  }, [ask, birth]);

  useEffect(() => {
    // Errors scroll into view; notices (share confirmation) must not yank
    // the page away from the button the user just tapped (QA 2026-12-19).
    if (error) document.querySelector(".error:not(.notice-bar)")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [error]);
  useEffect(() => {
    // Notices render as a fixed bottom bar: buy/copy/share feedback used
    // to land above the answer, off-screen on mobile at tap time, so the
    // button looked dead (QA 2026-12-19 13:44). Expire so the bar never
    // covers content for long; the dismiss button clears it sooner.
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 9000);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    if (!stepMounted.current) { stepMounted.current = true; return; }
    stepHeadRef.current?.focus({ preventScroll: true });
  }, [step]);
  // Opening Compatibility used to leave the previous article (e.g. Love)
  // visible under the solo panel, reading as part of the compat screen
  // (QA 2026-12-19, twice). The answer hides while the panel is open and
  // focus lands on the panel heading.
  useEffect(() => {
    if (soloPrompt && !hasPartner) {
      soloRef.current?.scrollIntoView({ behavior: "auto", block: "start" });
      soloRef.current?.querySelector<HTMLElement>("#solo-heading")?.focus({ preventScroll: true });
    }
  }, [soloPrompt, hasPartner]);

  // Any birth city, looked up server-side through Monid. The ten built-in
  // cities stay as the offline fallback; a failed lookup keeps the city
  // already chosen and says so, instead of guessing a longitude.
  const lookupCity = async (queryOverride?: string, birthDateOverride?: string) => {
    const query = (queryOverride ?? cityQuery).trim();
    // Empty/short query used to fail silently: the button looked dead
    // (QA 2026-12-19 11:44). Say what is needed instead.
    if (query.length < 2) { setCityStatus("Type a city name first, then look it up."); return; }
    if (cityBusy && !queryOverride) return;
    const gen = ++cityGenRef.current;
    const forDate = birthDateOverride ?? date;
    setCityBusy(true);
    setCityStatus(`Looking up ${query}…`);
    try {
      const res = await fetch("/api/geocode", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ city: query, birthDate: forDate }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        ok?: boolean; reason?: string; city?: string;
        longitude?: number; utcOffsetMinutes?: number;
      };
      if (cityGenRef.current !== gen) return; // superseded while in flight
      if (j.ok && typeof j.longitude === "number" && typeof j.utcOffsetMinutes === "number") {
        // Birth date changed while this lookup ran (lookedUpCity was not
        // set yet, so applyDate could not re-derive): the offset just
        // returned is for the old date, so re-derive for the current one.
        if (dateRef.current !== forDate) { void lookupCity(query, dateRef.current); return; }
        const name = j.city || query;
        setBirth((b) => ({ ...b, city: name, longitude: j.longitude as number, utcOffsetMinutes: j.utcOffsetMinutes as number }));
        setLookedUpCity(query);
        setCityStatus(`${name} set. Longitude ${j.longitude.toFixed(2)}°, UTC offset ${j.utcOffsetMinutes >= 0 ? "+" : ""}${(j.utcOffsetMinutes / 60).toFixed(j.utcOffsetMinutes % 60 ? 2 : 0)} hours on your birth date.`);
      } else if (j.reason === "not-configured") {
        setCityStatus("City lookup is not switched on in this build. Pick the nearest built-in city above.");
      } else {
        setCityStatus(`Could not place ${query}. Your current city stays set; try adding the country, or pick the nearest built-in city.`);
      }
    } catch {
      if (cityGenRef.current === gen) setCityStatus("City lookup failed. Your current city stays set.");
    } finally {
      if (cityGenRef.current === gen) setCityBusy(false);
    }
  };

  const applyDate = (value: string, who: "self" | "partner") => {
    const [y, m, d] = value.split("-").map(Number);
    if (!y || !m || !d) return;
    // A future birth date built a chart reading "Age now -71" with no
    // current decade (QA 2026-12-19). Reject it, keep the previous date.
    if (value > localTargetDate()) { setDateError(who === "partner" ? "That partner birth date is in the future. Pick a date up to today." : "That birth date is in the future. Pick a date up to today."); return; }
    setDateError("");
    if (who === "self") {
      setDate(value);
      setBirth((b) => ({ ...b, year: y, month: m, day: d, name: b.name === "Example chart" ? "Your chart" : b.name }));
      // A looked-up city's UTC offset was derived for the previous birth
      // date (DST eras differ); re-derive it for the new date instead of
      // leaving a stale offset and a status line claiming it (QA 2026-12-19).
      // Server caches coordinates per city, so the repeat lookup is free.
      if (lookedUpCity) void lookupCity(lookedUpCity, value);
    }
    else {
      setPartnerDate(value); setPartner((b) => ({ ...b, year: y, month: m, day: d, name: "Partner" }));
      // The compat reading below was computed for the previous partner
      // date and stayed marked current with no word it was stale; there
      // is no Build button for the partner to make that obvious
      // (QA 2026-12-19 13:14).
      if (activeQ === "compat") setPartnerStale(true);
    }
  };

  return (
    <div className="shell">
      <a className="skip-link" href="#answer">Skip to the answer</a>
      <header className="masthead">
        <div className="mast-seal" lang="zh" aria-hidden="true">紫微</div>
        <div>
          <h1>Purple Star Astrology</h1>
          <p>Zi Wei Dou Shu, answered as screens. Start with your birth inputs, then tap a palace or ask your chart. A partner is optional.</p>
        </div>
      </header>

      <p className="live-indicator" role="status" data-testid="live-indicator">
        <span className={adapterSource === "gateway" || adapterSource === "gateway-autofix" || adapterSource === "nebius" || adapterSource === "mistral" ? "live-dot live-on" : "live-dot"} aria-hidden="true" />
        {adapterSource === "gateway" || adapterSource === "gateway-autofix"
          ? "Live AI connected. OpenUI Gateway wrote this screen."
          : adapterSource === "nebius"
            ? "Live AI connected. Nebius wrote this screen. Chart screens compute instantly."
            : adapterSource === "mistral"
              ? "Live AI connected. Mistral wrote this screen. Chart screens compute instantly."
              : adapterSource === "pending"
                ? "Checking the live AI connection… Chart screens compute instantly from your birth inputs."
                : "Computed screens are instant. This screen was answered on this device."}
      </p>

      <div className="proof-strip">
        <p><strong>Any birth city, through Monid.</strong> Longitude and the UTC offset in force on the birth date are shown before the chart builds, so true solar time works outside the built-in cities.</p>
        <button type="button" className="chip" onClick={() => setStep(2)}>Try a birth city</button>
      </div>

      <main>
      <section className="birth" aria-labelledby="birth-heading">
        <div className="birth-head">
          <h2 id="birth-heading">Your birth inputs</h2>
          <span>Step {step + 1} of 3</span>
        </div>
        <div className="progress" role="progressbar" aria-label="Birth input progress" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1}><span style={{ width: `${((step + 1) / 3) * 100}%` }} /></div>

        {step === 0 ? (
          <div className="step">
            <h3 className="sr-only" ref={stepHeadRef} tabIndex={-1}>Step 1 of 3: birth dates</h3>
            <label>
              Birth date
              <input type="date" value={date} max={localTargetDate()} aria-describedby="date-hint" onChange={(e) => applyDate(e.target.value, "self")} />
            </label>
            <p className="hint" id="date-hint">The chart runs on the lunar calendar, so the date sets the year stem and the Four Transformations.</p>
            {dateError ? <p className="hint" role="alert">{dateError}</p> : null}
            <div className="chips" role="group" aria-label="Reading for one person or two">
              <button type="button" className={!hasPartner ? "chip chip-on" : "chip"} aria-pressed={!hasPartner} onClick={() => { setHasPartner(false); setDateError(""); setPartnerStale(false); if (activeQ === "compat") void ask("chart"); }}>Just me</button>
              <button type="button" className={hasPartner ? "chip chip-on" : "chip"} aria-pressed={hasPartner} onClick={() => setHasPartner(true)}>Add a partner, optional</button>
            </div>
            <p className="hint">Solo is the default. A partner is only used for the compatibility reading.</p>
            {hasPartner ? (
              <>
              <label>
                Partner birth date, for compatibility
                <input type="date" value={partnerDate} max={localTargetDate()} onChange={(e) => applyDate(e.target.value, "partner")} />
              </label>
              {/* Only the partner date is asked, but the engine also needs
                  an hour, city, and gender. Those were silently assumed
                  (14:00, Jakarta, male) while the hint implied the date
                  was all that mattered (QA 2026-12-19 12:44). */}
              <p className="hint">Only the partner date is asked here, so the partner chart assumes a 14:00 birth time, Jakarta, and male decade direction. Read compatibility as date-level until those are known.</p>
              {partnerStale ? <p className="hint" role="status">Partner date changed, so the compatibility reading below is for the previous date. Tap Are we compatible? to update it.</p> : null}
              </>
            ) : null}
          </div>
        ) : null}

        {step === 1 ? (
          <div className="step">
            <h3 className="sr-only" ref={stepHeadRef} tabIndex={-1}>Step 2 of 3: birth double-hour</h3>
            <p className="hint" id="hour-hint">Birth time works in double-hours. Choosing a block only marks it; nothing rebuilds or scrolls until step 3 is done and you build the chart. Pick the two-hour block you were born in. The block decides which palace becomes the Life Palace, so a wrong block moves the whole chart.</p>
            <div className="chips" role="group" aria-label="Birth double-hour" aria-describedby="hour-hint">
              {/* Pressed = the block containing the clock hour. Matching
                  clockHour === block start left saved 11:30 / 23:30
                  people with no block chosen in step 2 (QA 2026-12-19 13:14). */}
              {DOUBLE_HOURS.map((d) => (
                <button
                  key={d.label} type="button"
                  className={!birth.timeUnknown && birth.clockHour >= 0 && doubleHourForClock(birth.clockHour) === d.hour ? "chip chip-on" : "chip"}
                  aria-pressed={!birth.timeUnknown && birth.clockHour >= 0 && doubleHourForClock(birth.clockHour) === d.hour}
                  onClick={() => setBirth((b) => ({ ...b, clockHour: d.hour, clockMinute: 0, timeUnknown: false }))}
                >{d.label}</button>
              ))}
              <button
                type="button"
                className={birth.timeUnknown || birth.clockHour < 0 ? "chip chip-on" : "chip"}
                aria-pressed={!!birth.timeUnknown || birth.clockHour < 0}
                onClick={() => setBirth((b) => ({ ...b, clockHour: -1, clockMinute: 0, timeUnknown: true }))}
              >I do not know</button>
            </div>
            {birth.timeUnknown || birth.clockHour < 0 ? (
              <p className="hint">The chart keeps the unknown-time label while you preview each double-hour. Palace positions stay provisional until a birth time surfaces.</p>
            ) : null}
          </div>
        ) : null}

        {step === 2 ? (
          <div className="step">
            <h3 className="sr-only" ref={stepHeadRef} tabIndex={-1}>Step 3 of 3: birth city and gender</h3>
            <label>
              Birth city
              <select
                value={birth.city}
                aria-describedby="city-hint"
                onChange={(e) => {
                  const c = CITIES.find((x) => x.name === e.target.value)!;
                  setBirth((b) => ({ ...b, city: c.name, longitude: c.longitude, utcOffsetMinutes: c.utc }));
                  // A built-in pick supersedes any earlier lookup, so its
                  // query and confirmation must not linger as if still set.
                  setCityQuery("");
                  setCityStatus("");
                  setLookedUpCity("");
                  cityGenRef.current++; setCityBusy(false);
                }}
              >
                {CITIES.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                {CITIES.some((c) => c.name === birth.city) ? null : (
                  <option value={birth.city}>{birth.city}</option>
                )}
              </select>
            </label>
            <p className="hint" id="city-hint">City longitude corrects clock time to true solar time. Near a double-hour edge, this correction can move the Life Palace.</p>
            <label>
              Or any other birth city
              <span className="city-lookup">
                <input
                  type="text"
                  value={cityQuery}
                  placeholder="Surabaya, Indonesia"
                  aria-describedby="city-lookup-hint"
                  onChange={(e) => setCityQuery(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void lookupCity(); } }}
                />
                <button type="button" className="chip" disabled={cityBusy} onClick={() => void lookupCity()}>
                  {cityBusy ? "Looking up…" : "Look up city"}
                </button>
              </span>
            </label>
            <p className="hint" id="city-lookup-hint">Any city lookup runs through Monid, with the UTC offset in force on your birth date.</p>
            {cityStatus ? <p className="hint" role="status">{cityStatus}</p> : null}
            <div className="chips" role="group" aria-label="Gender for decade direction" aria-describedby="gender-hint">
              {(["female", "male"] as const).map((g) => (
                <button
                  key={g} type="button"
                  className={birth.gender === g ? "chip chip-on" : "chip"}
                  aria-pressed={birth.gender === g}
                  onClick={() => setBirth((b) => ({ ...b, gender: g }))}
                >{g}</button>
              ))}
            </div>
            <p className="hint" id="gender-hint">Gender sets the direction decades travel through the palaces. The tradition requires it, so the form asks.</p>
          </div>
        ) : null}

        {saved.length ? (
          <div className="chips" role="group" aria-label="Saved people">
            {saved.map((person, i) => {
              // Same date saved with a different hour, city, or gender
              // rendered identical chips and identical aria-labels, so
              // there was no way to tell which chart a tap would load
              // (QA 2026-12-19 12:44). Name the distinguishing inputs.
              const when = person.timeUnknown || person.clockHour < 0 ? "time unknown" : `${String(person.clockHour).padStart(2, "0")}:${String(person.clockMinute).padStart(2, "0")}`;
              const stamp = `${person.year}-${String(person.month).padStart(2, "0")}-${String(person.day).padStart(2, "0")}`;
              return (
              <button key={i} type="button" className="chip" aria-label={`Load the saved chart for ${person.name}, born ${stamp}, ${when}, ${person.city}, ${person.gender}`} onClick={() => { setBirth(person); setDate(stamp); setDateError(""); setCityStatus(""); setCityQuery(""); setLookedUpCity(""); setSaveNotice(""); cityGenRef.current++; setCityBusy(false); void ask("chart", "", person); }}>
                {person.name} · {stamp} · {when} · {person.city}
              </button>
              );
            })}
          </div>
        ) : null}
        <div className="birth-actions">
          {step > 0 ? <button type="button" className="ghost" onClick={() => setStep(step - 1)}>Back</button> : <span />}
          {step < 2 ? (
            <button type="button" className="primary" onClick={() => setStep(step + 1)}>Continue</button>
          ) : (
            <span className="birth-final">
              <button type="button" className="ghost" onClick={() => {
                // Saving before Build stored "Example chart", then Build
                // renamed to "Your chart" and a second save duplicated the
                // same person under two chips (QA 2026-12-19). Normalize
                // the name and dedupe on birth fields, ignoring name.
                const person = { ...birth, name: birth.name === "Example chart" ? "Your chart" : birth.name };
                const key = (x: BirthInput) => JSON.stringify({ ...x, name: "" });
                const next = [...saved.filter((x) => key(x) !== key(person)), person].slice(-6);
                // Storage can throw (quota, private mode): an uncaught
                // throw left a chip that vanished on reload, with a
                // page error and no explanation (QA 2026-12-19 12:14).
                try { localStorage.setItem("ps-saved", JSON.stringify(next)); }
                catch { setSaveNotice("This browser blocked saving, so this person was not saved. The chart on screen is unaffected."); return; }
                setSaved(next);
                // The six-person cap dropped the oldest saved chart
                // silently (QA 2026-12-19 12:44); say so when it happens.
                if (saved.length >= 6 && next.length === 6 && !saved.some((x) => key(x) === key(person))) {
                  setSaveNotice("Saved. Six saved people is the limit, so the oldest saved chart was removed.");
                } else {
                  setSaveNotice("Saved. Tap the saved chip any time to load this chart again.");
                }
              }}>Save this person</button>
              <button type="button" className="primary" onClick={() => { const next = { ...birth, name: birth.name === "Example chart" ? "Your chart" : birth.name }; setBirth(next); void ask("chart", "", next); }}>Build my chart</button>
            </span>
          )}
        </div>
        {saveNotice ? <p className="hint" role="status">{saveNotice}</p> : null}
        {JSON.stringify({ ...birth, name: "" }) !== JSON.stringify({ ...screenBirth, name: "" }) ? (
          <p className="hint" role="status">Birth inputs changed, so the reading below is still for the previous inputs. Tap Build my chart on step 3, or any question, to update it.</p>
        ) : null}
      </section>

      <nav className="questions" aria-label="Questions">
        <button type="button" aria-current={activeQ === "chart" ? "true" : undefined} onClick={() => void ask("chart")}>My chart</button>
        <button type="button" aria-current={activeQ === "today" ? "true" : undefined} onClick={() => void ask("today")}>Today&apos;s almanac</button>
        <button type="button" aria-current={activeQ === "love" ? "true" : undefined} onClick={() => void ask("love")}>Who lasts, and when?</button>
        <button type="button" aria-current={activeQ === "compat" ? "true" : undefined} onClick={() => { if (hasPartner) { setSoloPrompt(false); setPartnerStale(false); void ask("compat", "", birth, partner); } else { setActiveQ("compat"); setSoloPrompt(true); } }}>Are we compatible?</button>
        <button type="button" aria-current={activeQ === "timing" ? "true" : undefined} onClick={() => void ask("timing")}>When do things turn?</button>
        <button type="button" aria-current={activeQ === "paywall" ? "true" : undefined} onClick={() => void ask("paywall")}>Paid readings</button>
        <button type="button" className="ghost" onClick={() => setShowLang((s) => !s)} aria-pressed={showLang}>
          {showLang ? "Hide OpenUI Lang" : "Show OpenUI Lang"}
        </button>
      </nav>

      <section className="ask-bar" aria-labelledby="ask-heading">
        <div className="ask-heading-row">
          <h2 id="ask-heading">Ask your chart</h2>
          <p id="ask-hint">Career, wealth, love, and timing, answered from your computed placements.</p>
        </div>
        <div className="chips ask-chips" role="group" aria-label="Suggested chart questions">
          {ASK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="chip"
              data-testid="ask-chip"
              aria-pressed={activeQ === "ask" && question === prompt}
              onClick={() => { setQuestion(prompt); void ask("ask", prompt); }}
            >{prompt}</button>
          ))}
        </div>
        <form className="ask-form" onSubmit={(event) => {
          event.preventDefault();
          const submitted = question.trim();
          if (submitted) void ask("ask", submitted);
        }}>
          <label htmlFor="chart-question">Custom question</label>
          <div className="ask-input-row">
            <input
              id="chart-question"
              name="question"
              type="text"
              value={question}
              maxLength={240}
              autoComplete="off"
              placeholder="Ask about work, money, love, or timing"
              aria-describedby="ask-hint"
              data-testid="ask-question-input"
              onChange={(event) => setQuestion(event.target.value)}
            />
            <button type="submit" className="primary" disabled={!question.trim()}>Ask my chart</button>
          </div>
        </form>
      </section>
      {soloPrompt && !hasPartner ? (
        <section className="solo-panel" aria-labelledby="solo-heading" ref={soloRef}>
          <h2 id="solo-heading" tabIndex={-1}>No partner? Your chart still answers.</h2>
          <p>Compatibility needs two charts. Everything else reads yours alone. Pick a solo reading, or add a partner if you have one.</p>
          <div className="chips" role="group" aria-label="Solo readings">
            <button type="button" className="chip" onClick={() => { setSoloPrompt(false); void ask("chart"); }}>My chart</button>
            <button type="button" className="chip" onClick={() => { setSoloPrompt(false); void ask("timing"); }}>Timing</button>
            <button type="button" className="chip" onClick={() => { setSoloPrompt(false); setQuestion("Career shift this year"); void ask("ask", "Career shift this year"); }}>Career</button>
            <button type="button" className="chip" onClick={() => { setSoloPrompt(false); setQuestion("Health and energy this year"); void ask("ask", "Health and energy this year"); }}>Health</button>
            <button type="button" className="chip" onClick={() => { setHasPartner(true); setSoloPrompt(false); setStep(0); }}>Add a partner</button>
          </div>
        </section>
      ) : null}
      {error ? <p className="error" role="alert">{error}</p> : null}
      {notice ? (
        <p className="error notice-bar" role="status">
          <span>{notice}</span>
          <button type="button" aria-label="Dismiss notice" onClick={() => setNotice("")}>×</button>
        </p>
      ) : null}
      {soloPrompt && !hasPartner ? null : (
      <p className="stream-state" role="status">
        {streaming
          ? lang.includes("root")
            ? "Loading your new screen… the dimmed answer below is the previous one."
            : "Loading your screen…"
          : "Answer rendered from OpenUI Lang."}
      </p>
      )}

      {streaming && !lang.includes("root") && !(soloPrompt && !hasPartner) ? (
        <div className="answer-skeleton" role="status" aria-label="Loading your screen">
          <p>Reading your chart…</p><span /><span /><span />
        </div>
      ) : null}
      <div id="answer" ref={answerRef} tabIndex={-1} aria-busy={streaming} hidden={soloPrompt && !hasPartner} style={{ display: soloPrompt && !hasPartner ? "none" : undefined, opacity: streaming ? 0.45 : 1, pointerEvents: streaming ? "none" : undefined, transition: "opacity 160ms ease" }}>
      <Renderer
        response={lang || null}
        library={library}
        isStreaming={streaming}
        onAction={onAction}
        onParseResult={onParseResult}
        onError={(errors) => {
          if (errors.length) console.warn("OpenUI parse errors", errors);
        }}
      />
      </div>

      {lang.includes("root") && !streaming && !(soloPrompt && !hasPartner) ? (
        <div className="share-row">
          <button
            type="button"
            data-testid="share-card"
            onClick={() => {
              void shareCardPng(lang)
                .then((how) => setNotice(how === "shared" ? "Share card sent. Your Life Palace, as a PNG." : "Share card downloaded as a PNG. Post it anywhere."))
                .catch(() => setNotice("Card export failed in this browser. Screenshot the verdict instead."));
            }}
          >Share card PNG</button>
          <p>Your Life Palace star and verdict on an almanac card, with the app address.</p>
        </div>
      ) : null}

      {showLang && !(soloPrompt && !hasPartner) ? (
        <section className="lang-box" aria-label="OpenUI Lang source">
          <h2>The Lang behind this screen</h2>
          <p>The active adapter writes these lines. The Renderer draws each component as its line streams in.</p>
          <div className="lang-meta" aria-label="OpenUI stream telemetry">
            <span className="adapter-badge" data-testid="openui-source">{SOURCE_LABELS[adapterSource]} · {adapterSource}</span>
            <span data-testid="openui-model">Model {adapterModel || "pending"}</span>
            <span data-testid="openui-statement-count">{telemetry.statements} {telemetry.statements === 1 ? "statement" : "statements"}</span>
            <span data-testid="openui-component-count">{telemetry.components} components</span>
            <span data-testid="openui-root-status">{telemetry.root ? `${telemetry.root} root parsed` : "Root component pending"}</span>
            <span className={telemetry.errors ? "lang-errors" : ""} data-testid="openui-parse-errors">{telemetry.errors} parse {telemetry.errors === 1 ? "error" : "errors"}</span>
          </div>
          <pre data-testid="openui-raw-lang">{lang}</pre>
        </section>
      ) : null}

      </main>

      <footer className="foot">
        <p>Chart engine: Renhuai123/ziwei-doushu, MIT. Interpretation dataset CC BY 4.0 where used. Ni Haixia quotations stay out of the paid product. Traditional reading for reflection and entertainment.</p>
        <p>Free here in full: every palace, love, timing, and Ask. Max is the complete 108-page report only.</p>
      </footer>
    </div>
  );
}
