// Chart facts always come from the deterministic engine. With a server key,
// one Gateway completion feeds Autofix first and a teed direct-SSE fallback.
// Autofix is buffered so a failed repair never leaks invalid Lang before the
// direct adapter takes over. With no usable Gateway Lang, compose locally.
import { computeChart, type BirthInput } from "@/lib/chart";
import { composeLang, type Intent } from "@/lib/compose";
import { chatCompletionContent, gatewayChunks, gatewayContent } from "@/lib/gateway-stream";
import { AskRateLimiter, cleanOpenUiLang, clientIp, isValidLang, repairBrokenLang, resolveAskProvider, type AskProvider } from "@/lib/llm-provider";
import { askAligned, customQuestionTopic, TOPIC_PALACES, questionYear } from "@/lib/reading";
import { createParser, generateSystemPrompt, type LibraryJSONSchema, type LibrarySpec } from "@openuidev/lang-core";
import { OpenUIClient, type ChatAutofix } from "@openuidev/server";
import spec from "@/generated/spec.json";

type AutofixLibrary = LibrarySpec & { schema: LibraryJSONSchema };
type AutofixStream = Parameters<ChatAutofix["stream"]>[0]["stream"];
const { promptOptions, ...librarySpec } = spec as unknown as { promptOptions: never } & AutofixLibrary;

export const runtime = "nodejs";

interface AnswerRequest {
  intent: Intent;
  arg?: string;
  question?: string;
  birth: BirthInput;
  otherBirth?: BirthInput;
  targetDate?: string;
}

const LOCAL_MODEL = "local-deterministic";
// Model Lang must parse clean against the real library schema before it
// reaches a user: a malformed RankedRow rendered an empty "Favoured allies"
// heading with 2 parse errors (QA 2026-12-19). Parse failure falls back to
// the local answer instead of a half-broken screen.
const langParser = createParser(librarySpec.schema, librarySpec.root);
function repairedLang(lang: string): string {
  return repairBrokenLang(lang, (candidate) => {
    try {
      return langParser.parse(candidate).meta.errors.map((e) => e.statementId).filter((id): id is string => Boolean(id));
    } catch {
      return [];
    }
  });
}
function parsesClean(lang: string): boolean {
  if (!isValidLang(lang)) return false;
  try {
    const result = langParser.parse(lang);
    return Boolean(result.root) && result.meta.errors.length === 0 && result.meta.unresolved.length === 0;
  } catch {
    return false;
  }
}
const BASE_HEADERS = { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" };

function requestedQuestion(req: AnswerRequest): string {
  if (typeof req.question === "string" && req.question.trim()) return req.question.trim() + "\n";
  return typeof req.arg === "string" ? req.arg.trim() : "";
}

type Source = "gateway-autofix" | "gateway" | "nebius" | "mistral" | "local";
export type FallbackReason = "no-key" | "http-401" | "http-403" | "http-404" | "http-429" | "http-error" | "invalid-lang" | "timeout" | "rate-limit" | "network" | "not-ask";
function adapterHeaders(source: Source, model: string, fallbackReason?: FallbackReason): HeadersInit {
  return { ...BASE_HEADERS, "x-openui-source": source, "x-openui-model": model, "x-openui-provider": resolveAskProvider().name, "x-openui-gateway": process.env.THESYS_API_KEY ? "configured" : "off", ...(fallbackReason ? { "x-openui-fallback-reason": fallbackReason } : {}) };
}

function streamLocal(lang: string, fallbackReason: FallbackReason = "not-ask"): Response {
  // One enqueue: artificial per-line delays added ~100ms to every tap.
  return new Response(lang, { headers: adapterHeaders("local", LOCAL_MODEL, fallbackReason) });
}

function bufferedResponse(lang: string, model: string, source: Source = "gateway-autofix"): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(lang));
      controller.close();
    },
  });
  return new Response(stream, { headers: adapterHeaders(source, model) });
}

async function modelStream(req: AnswerRequest, facts: unknown, provider: AskProvider, signal?: AbortSignal, correction = ""): Promise<{ response: Response } | { reason: FallbackReason }> {
  const apiKey = provider.apiKey;
  if (!apiKey) return { reason: "no-key" };
  const model = provider.model;
  const question = requestedQuestion(req);
  const topic = customQuestionTopic(question);
  const askRules = req.intent === "ask"
    ? `\nQuestion: ${question}\nTopic: ${topic}. The verdict and first claim must rest on the ${TOPIC_PALACES[topic].join(" or ")} Palace and answer this exact question, not a neighbouring topic.${correction}\nReturn one bespoke screen for this question. Every interpretive VerdictCard and TextBlock must be immediately followed by EvidenceLine citing the exact computed palace, star and brightness from these facts. TextBlock interprets in its own words and never states the placement; EvidenceLine is the only place the placement sentence appears. Never repeat the same sentence in a TextBlock and its EvidenceLine. Each EvidenceLine must cite a distinct placement: never repeat the same palace and star twice, and vary palaces across the screen (for example Life, Career, Travel, Wealth, Fortune, or the current transit) so each claim rests on different computed evidence. Use only computed placements and never invent a palace, star, brightness or transit. Never use CompatibilityMatrix unless two different charts are in the facts; a single chart has no second person to compare. Keep the question visible as screen context, with no message history. Build a compact screen: 7 to 10 statements total, a VerdictCard, at least two TextBlocks each followed by its EvidenceLine, and one timing or ranked component only if it fits within 10 statements. Short lines, no padding. Output OpenUI Lang only, first line exactly root = Screen(...), no markdown, no explanation.`
    : "";
  const messages = [
    { role: "system" as const, content: generateSystemPrompt({ cloud: true, library: librarySpec, promptOptions }) },
    {
      role: "user" as const,
      content: `Intent: ${req.intent}${req.arg ? ` (${req.arg})` : ""}.${askRules}\nComputed chart facts, use only these:\n${JSON.stringify(facts)}`,
    },
  ];

  let res: Response;
  try {
    res = await fetch(provider.endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model, stream: true, messages, temperature: 0.1, max_tokens: 900,
        // Nebius reasoning models think by default; Lang needs the budget.
        ...(provider.name === "nebius" ? { chat_template_kwargs: { enable_thinking: false } } : {}),
      }),
      signal,
    });
  } catch (err) {
    return { reason: err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError") ? "timeout" : "network" };
  }
  if (!res.ok || !res.body) {
    const reason = res.status === 401 ? "http-401" : res.status === 403 ? "http-403" : res.status === 404 ? "http-404" : res.status === 429 ? "http-429" : "http-error";
    return { reason };
  }

  if (provider.name !== "gateway") {
    // No Autofix off Gateway: buffer the streamed completion, strip wrappers,
    // and only serve Lang with a valid Screen root. Else local fallback.
    let raw = "";
    try {
      for await (const chunk of gatewayContent(res.body)) raw += chunk;
    } catch (err) {
      return { reason: err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError") ? "timeout" : "network" };
    }
    const content = repairedLang(cleanOpenUiLang(raw));
    return parsesClean(content) && askAligned(content, question) ? { response: bufferedResponse(content, model, provider.name) } : { reason: "invalid-lang" };
  }

  const [autofixBody, directBody] = res.body.tee();
  try {
    const autofix = new OpenUIClient({ apiKey }).chat.createAutofix({ library: librarySpec });
    const fixed = autofix.stream({ stream: gatewayChunks(autofixBody) as AutofixStream, messages, signal });
    let streamed = "";
    for await (const chunk of chatCompletionContent(fixed.chunks)) streamed += chunk;
    const result = await fixed.result;
    const raw = result?.content ?? streamed;
    const content = repairedLang(cleanOpenUiLang(raw));
    if (parsesClean(content) && askAligned(content, question)) {
      void directBody.cancel().catch(() => undefined);
      return { response: bufferedResponse(content, model) };
    }
  } catch {
    // The untouched tee branch replays the same completion through direct SSE.
  }

  // Direct tee must pass the same alignment gate; streaming it unchecked
  // would serve the exact off-topic screen Autofix just rejected.
  let directRaw = "";
  try { for await (const chunk of gatewayContent(directBody)) directRaw += chunk; } catch { return { reason: "invalid-lang" }; }
  const directContent = repairedLang(cleanOpenUiLang(directRaw));
  return parsesClean(directContent) && askAligned(directContent, question)
    ? { response: bufferedResponse(directContent, model, "gateway") }
    : { reason: "invalid-lang" };
}

const askLimiter = new AskRateLimiter(Number(process.env.ASK_RATE_LIMIT_PER_MIN) || 10);

// Same birth inputs tap many screens; chart computation is the slow part.
const chartCache = new Map<string, ReturnType<typeof computeChart>>();
// Only today/ask read daily transits; only timing/month/love/ask read monthly.
function needsFor(intent: Intent) {
  return {
    daily: intent === "today" || intent === "ask",
    monthly: intent === "timing" || intent === "month" || intent === "love" || intent === "ask",
  };
}
function cachedChart(birth: BirthInput, targetDate: string | undefined, intent: Intent) {
  const needs = needsFor(intent);
  const key = JSON.stringify([birth, targetDate ?? "", needs.daily, needs.monthly]);
  const hit = chartCache.get(key);
  if (hit) return hit;
  const chart = computeChart(birth, targetDate, needs);
  if (chartCache.size > 64) chartCache.clear();
  chartCache.set(key, chart);
  return chart;
}

export async function POST(req: Request) {
  let body: AnswerRequest;
  try {
    body = (await req.json()) as AnswerRequest;
  } catch {
    return Response.json({ error: "JSON body required" }, { status: 400 });
  }
  const { intent, birth } = body;
  if (!intent || !birth || typeof birth.year !== "number") {
    return Response.json({ error: "intent and birth are required" }, { status: 400 });
  }
  const question = requestedQuestion(body);
  if (intent === "ask" && !question) {
    return Response.json({ error: "question is required for ask" }, { status: 400 });
  }
  try {
    // A named year ("2027 forecast") retargets computation to that year and
    // answers deterministically below: the model only had current-year facts
    // and invented 2027 months/palaces (2026-12-19).
    const askedYear = intent === "ask" ? questionYear(question) : null;
    const chart = cachedChart(birth, askedYear ? `${askedYear}-06-15` : body.targetDate, intent);
    const other = body.otherBirth ? cachedChart(body.otherBirth, body.targetDate, "chart") : undefined;
    // Direct manipulation must preserve the exact selected transit and provisional-time controls.
    // Tapped screens are computed facts: compose locally, instantly, with
    // exact action labels. Gateway latency (measured 3.6-11.8s buffered)
    // and model label drift ("35 - 44" vs "ages 35-44") broke taps.
    // Only free-text Ask goes to the model, with a hard timeout so a slow
    // Gateway falls back to the local answer instead of hanging the tap.
    let fallbackReason: FallbackReason = "not-ask";
    // Clear life-area topics answer deterministically: model attempts were
    // off-topic or timed out at 20s before falling back (audit 2026-12-19).
    // Model still writes general/timing questions, behind the alignment gate.
    const askTopic = intent === "ask" ? customQuestionTopic(question) : "general";
    if (intent === "ask" && !askedYear && (askTopic === "general" || askTopic === "timing")) {
      if (!askLimiter.allow(clientIp(req))) {
        fallbackReason = "rate-limit";
      } else {
        const provider = resolveAskProvider();
        // 900-token cap bounds generation; 20s tail falls back local instead
        // of holding the tap. Gateway keeps its tighter 12s.
        const timeout = AbortSignal.timeout(provider.name === "gateway" ? 12000 : 20000);
        const signal = req.signal ? AbortSignal.any([req.signal, timeout]) : timeout;
        // Evidence needs palace, star, brightness only. Star zh/type fields,
        // full decade list, and transit boilerplate only slow prefill.
        const slimTransit = (t: (typeof chart.monthlyHoroscopes)[number] | typeof chart.dailyAlmanac.daily | undefined) => t && ({
          palace: t.palace, transitPalace: t.transitPalace, stemBranch: t.stemBranch,
          transformations: t.transformations.map((x) => `${x.star} ${x.key}`),
          ...("focus" in t ? { focus: t.focus, monthLabel: t.monthLabel } : {}),
        });
        const slim = (c: typeof chart) => {
          const cur = c.decades.findIndex((d) => d.current);
          return {
            name: c.name, bureau: c.bureau, age: c.age, targetDate: c.targetDate, fourPillars: c.fourPillars, patterns: c.patterns.map((pattern) => ({ name: pattern.name, nameEn: pattern.nameEn, meaningEn: pattern.meaningEn, level: pattern.level, palaces: pattern.palaces, required: pattern.required, breaking: pattern.breaking, source: pattern.source })),
            palaces: c.palaces.map((p) => ({
              name: p.name, zh: p.zh, branchZh: p.branchZh, isLife: p.isLife, isCurrentDecade: p.isCurrentDecade,
              major: p.major.map((s) => ({ name: s.name, zh: s.zh, brightness: s.brightness, ...(s.siHua ? { siHua: s.siHua } : {}) })),
              ...(p.borrowedFrom ? { borrowedFrom: p.borrowedFrom } : {}), triad: p.triad,
            })),
            decades: c.decades.slice(Math.max(0, cur - 1), cur + 2),
            daily: slimTransit(c.dailyAlmanac?.daily),
            monthlyNow: slimTransit(c.monthlyHoroscopes[Number(c.targetDate.slice(5, 7)) - 1]),
          };
        };
        let result = await modelStream(body, { chart: slim(chart), other: other ? slim(other) : undefined }, provider, signal).catch(() => ({ reason: "network" as const }));
        // Malformed Lang is a coin flip per generation; one retry usually
        // lands a clean live screen instead of dropping to local (QA 2026-12-19).
        // Buffered providers only: a Gateway billing refusal also surfaces as
        // invalid-lang and must never be retried.
        if (!("response" in result) && result.reason === "invalid-lang" && provider.name !== "gateway" && !signal.aborted) {
          const topic = customQuestionTopic(question);
          result = await modelStream(body, { chart: slim(chart), other: other ? slim(other) : undefined }, provider, signal,
            ` Previous attempt was rejected: malformed Lang or off-topic. Answer only "${question.trim()}" through the ${TOPIC_PALACES[topic].join(" or ")} Palace, with at least two distinct EvidenceLines.`).catch(() => ({ reason: "network" as const }));
        }
        if ("response" in result) return result.response;
        fallbackReason = result.reason;
      }
    }
    return streamLocal(composeLang(intent, chart, intent === "ask" ? question : body.arg ?? "", other), fallbackReason);
  } catch (err) {
    const message = err instanceof Error ? err.message : "chart computation failed";
    return Response.json({ error: message }, { status: 422 });
  }
}
