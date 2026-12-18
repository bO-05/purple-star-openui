// Chart facts always come from the deterministic engine. With a server key,
// one Gateway completion feeds Autofix first and a teed direct-SSE fallback.
// Autofix is buffered so a failed repair never leaks invalid Lang before the
// direct adapter takes over. With no usable Gateway Lang, compose locally.
import { computeChart, type BirthInput } from "@/lib/chart";
import { composeLang, type Intent } from "@/lib/compose";
import { chatCompletionContent, gatewayChunks, gatewayContent } from "@/lib/gateway-stream";
import { generateSystemPrompt, type LibraryJSONSchema, type LibrarySpec } from "@openuidev/lang-core";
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

const DEFAULT_MODEL = "google/gemini-3.6-flash-free";
const LOCAL_MODEL = "local-deterministic";
const BASE_HEADERS = { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" };

function requestedQuestion(req: AnswerRequest): string {
  if (typeof req.question === "string" && req.question.trim()) return req.question.trim() + "\n";
  return typeof req.arg === "string" ? req.arg.trim() : "";
}

function adapterHeaders(source: "gateway-autofix" | "gateway" | "local", model: string): HeadersInit {
  return { ...BASE_HEADERS, "x-openui-source": source, "x-openui-model": model, "x-openui-gateway": process.env.THESYS_API_KEY ? "configured" : "off" };
}

function streamLocal(lang: string): Response {
  const lines = lang.split("\n").filter(Boolean);
  const encoder = new TextEncoder();
  let cancelled = false;
  const stream = new ReadableStream({
    async start(controller) {
      for (let i = 0; i < lines.length; i += 6) {
        if (cancelled) return;
        controller.enqueue(encoder.encode(lines.slice(i, i + 6).join("\n") + "\n"));
        await new Promise((resolve) => setTimeout(resolve, 8));
      }
      controller.close();
    },
    cancel() { cancelled = true; },
  });
  return new Response(stream, { headers: adapterHeaders("local", LOCAL_MODEL) });
}

function bufferedResponse(lang: string, model: string): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(lang));
      controller.close();
    },
  });
  return new Response(stream, { headers: adapterHeaders("gateway-autofix", model) });
}

async function directGatewayResponse(body: ReadableStream<Uint8Array>, model: string): Promise<Response | null> {
  const content = gatewayContent(body);
  let first: IteratorResult<string>;
  try { first = await content.next(); } catch { return null; }
  if (first.done || !first.value) return null;

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      controller.enqueue(encoder.encode(first.value));
      try {
        for await (const chunk of content) controller.enqueue(encoder.encode(chunk));
      } catch {
        // A refusal after Lang reached the browser leaves the partial screen intact.
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: adapterHeaders("gateway", model) });
}

async function gatewayStream(req: AnswerRequest, facts: unknown, signal?: AbortSignal): Promise<Response | null> {
  const apiKey = process.env.THESYS_API_KEY;
  if (!apiKey) return null;
  const model = process.env.OPENUI_MODEL || DEFAULT_MODEL;
  const question = requestedQuestion(req);
  const askRules = req.intent === "ask"
    ? `\nQuestion: ${question}\nReturn one bespoke screen for this question. Every interpretive VerdictCard and TextBlock must be immediately followed by EvidenceLine citing the exact computed palace, star and brightness from these facts. Use only computed placements and never invent a palace, star, brightness or transit. Keep the question visible as screen context, with no message history.`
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
    res = await fetch("https://api.thesys.dev/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, stream: true, messages }),
      signal,
    });
  } catch {
    return null;
  }
  if (!res.ok || !res.body) return null;

  const [autofixBody, directBody] = res.body.tee();
  try {
    const autofix = new OpenUIClient({ apiKey }).chat.createAutofix({ library: librarySpec });
    const fixed = autofix.stream({ stream: gatewayChunks(autofixBody) as AutofixStream, messages, signal });
    let streamed = "";
    for await (const chunk of chatCompletionContent(fixed.chunks)) streamed += chunk;
    const result = await fixed.result;
    const raw = result?.content ?? streamed;
    const content = raw
      .replace(/^.*openui:content[^\n]*\n?/m, "")
      .replace(/```(?:openui-lang)?\n?/g, "")
      .trim() + "\n";
    if (content && /^root\s*=\s*Screen\(/m.test(content)) {
      void directBody.cancel().catch(() => undefined);
      return bufferedResponse(content, model);
    }
  } catch {
    // The untouched tee branch replays the same completion through direct SSE.
  }

  return directGatewayResponse(directBody, model);
}

// Same birth inputs tap many screens; chart computation is the slow part.
const chartCache = new Map<string, ReturnType<typeof computeChart>>();
function cachedChart(birth: BirthInput, targetDate?: string) {
  const key = JSON.stringify([birth, targetDate ?? ""]);
  const hit = chartCache.get(key);
  if (hit) return hit;
  const chart = computeChart(birth, targetDate);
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
    const chart = cachedChart(birth, body.targetDate);
    const other = body.otherBirth ? cachedChart(body.otherBirth, body.targetDate) : undefined;
    // Direct manipulation must preserve the exact selected transit and provisional-time controls.
    // Tapped screens are computed facts: compose locally, instantly, with
    // exact action labels. Gateway latency (measured 3.6-11.8s buffered)
    // and model label drift ("35 - 44" vs "ages 35-44") broke taps.
    // Only free-text Ask goes to the model, with a hard timeout so a slow
    // Gateway falls back to the local answer instead of hanging the tap.
    let fromModel: Response | null = null;
    if (intent === "ask") {
      const timeout = AbortSignal.timeout(12000);
      const signal = req.signal ? AbortSignal.any([req.signal, timeout]) : timeout;
      fromModel = await gatewayStream(body, { chart, other }, signal).catch(() => null);
    }
    if (fromModel) return fromModel;
    return streamLocal(composeLang(intent, chart, intent === "ask" ? question : body.arg ?? "", other));
  } catch (err) {
    const message = err instanceof Error ? err.message : "chart computation failed";
    return Response.json({ error: message }, { status: 422 });
  }
}
