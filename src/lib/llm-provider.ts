// Alternate Ask providers. Gateway stays the default; Nebius and Mistral are
// OpenAI-compatible chat-completions endpoints selected only by server env.
export type AskProviderName = "gateway" | "nebius" | "mistral";

export interface AskProvider {
  name: AskProviderName;
  endpoint: string;
  apiKey?: string;
  model: string;
}

type Env = Record<string, string | undefined>;

const CONFIG: Record<Exclude<AskProviderName, "gateway">, { endpoint: string; key: string; modelEnv: string; defaultModel: string }> = {
  nebius: {
    endpoint: "https://api.tokenfactory.nebius.com/v1/chat/completions",
    key: "NEBIUS_API_KEY",
    modelEnv: "NEBIUS_MODEL",
    // Nemotron-3.5-Lightning: 314 tok/s listed on Nebius vs 70 for
    // Qwen3-30B-A3B-Instruct-2507, $0.06/$0.24 per M tokens. Reasoning is
    // disabled in the answer route so tokens go to Lang, not thinking.
    defaultModel: "nvidia/Nemotron-3_5-Lightning",
  },
  mistral: {
    endpoint: "https://api.mistral.ai/v1/chat/completions",
    key: "MISTRAL_API_KEY",
    modelEnv: "MISTRAL_MODEL",
    defaultModel: "mistral-small-latest",
  },
};

export function resolveAskProvider(env: Env = process.env): AskProvider {
  const wanted = (env.LLM_PROVIDER ?? "gateway").trim().toLowerCase();
  if (wanted === "nebius" || wanted === "mistral") {
    const config = CONFIG[wanted];
    return { name: wanted, endpoint: config.endpoint, apiKey: env[config.key], model: env[config.modelEnv] || config.defaultModel };
  }
  return {
    name: "gateway",
    endpoint: "https://api.thesys.dev/v1/chat/completions",
    apiKey: env.THESYS_API_KEY,
    model: env.OPENUI_MODEL || "google/gemini-3.6-flash-free",
  };
}

// Strip transport wrappers models add around Lang: markdown fences and the
// openui:content marker line. Anything before the root statement is dropped.
export function cleanOpenUiLang(raw: string): string {
  const unfenced = raw
    .replace(/^.*openui:content[^\n]*\n?/m, "")
    .replace(/```(?:openui-lang)?\n?/g, "");
  const rootAt = unfenced.search(/^root\s*=\s*Screen\(/m);
  const body = (rootAt >= 0 ? unfenced.slice(rootAt) : unfenced).trim();
  return body ? dropDuplicateEvidence(body) + "\n" : "";
}

// Models sometimes copy the same placement sentence into both a TextBlock
// and its EvidenceLine, so the answer reads every line twice (serif, then
// mono). Exact repeats and near-repeats both count: "Tan Lang in the Career
// Palace says do not leap" followed by "Career Palace ...: Tan Lang,
// Prosperous brightness" is the same placement stated twice (QA 2026-12-19).
// Drop such an EvidenceLine and remove its variable from child lists so no
// dangling reference reaches the Renderer. The placement stays visible in
// the interpretive text that already stated it.
const EVIDENCE_STOPWORDS = new Set(["palace", "brightness", "the", "and", "with", "this", "that"]);
function evidenceTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/\\"/g, '"')
      .split(/[^a-z]+/)
      .filter((word) => word.length >= 3 && !EVIDENCE_STOPWORDS.has(word)),
  );
}
function dropDuplicateEvidence(body: string): string {
  const lines = body.split("\n");
  const stmt = /^\s*([A-Za-z_]\w*)\s*=\s*(TextBlock|EvidenceLine)\("((?:[^"\\]|\\.)*)"\)\s*$/;
  const textBlocks = new Set<string>();
  const interpretive: Set<string>[] = [];
  for (const line of lines) {
    const m = line.match(stmt);
    if (m && m[2] === "TextBlock") {
      textBlocks.add(m[3].trim().toLowerCase());
      interpretive.push(evidenceTokens(m[3]));
    } else if (/^\s*[A-Za-z_]\w*\s*=\s*VerdictCard\(/.test(line)) {
      for (const quoted of line.matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
        interpretive.push(evidenceTokens(quoted[1]));
      }
    }
  }
  const seenEvidence = new Set<string>();
  const dropped: string[] = [];
  const kept = lines.filter((line) => {
    const m = line.match(stmt);
    if (!m || m[2] !== "EvidenceLine") return true;
    const key = m[3].trim().toLowerCase();
    const tokens = evidenceTokens(m[3]);
    const nearRepeat =
      tokens.size >= 3 &&
      interpretive.some((other) => {
        let shared = 0;
        for (const token of tokens) if (other.has(token)) shared += 1;
        return shared / tokens.size >= 0.6;
      });
    if (key && (textBlocks.has(key) || seenEvidence.has(key) || nearRepeat)) {
      dropped.push(m[1]);
      return false;
    }
    if (key) seenEvidence.add(key);
    return true;
  });
  let out = kept.join("\n");
  for (const name of dropped) {
    out = out
      .replace(new RegExp(`\\[\\s*${name}\\s*\\]`, "g"), "[]")
      .replace(new RegExp(`,\\s*${name}(?=[,\\]])`, "g"), "")
      .replace(new RegExp(`(?<=[\\[,])\\s*${name}\\s*,`, "g"), "");
  }
  return out;
}

export function isValidLang(lang: string): boolean {
  return /^root\s*=\s*Screen\(/m.test(lang);
}

// Simple in-memory per-IP fixed-window limiter for Ask model calls. Over the
// limit the caller serves the local answer instead of spending provider credit.
export class AskRateLimiter {
  private hits = new Map<string, { windowStart: number; count: number }>();
  constructor(private limitPerMinute = 10) {}

  allow(ip: string, now = Date.now()): boolean {
    const entry = this.hits.get(ip);
    if (!entry || now - entry.windowStart >= 60_000) {
      if (this.hits.size > 4096) this.hits.clear();
      this.hits.set(ip, { windowStart: now, count: 1 });
      return true;
    }
    entry.count += 1;
    return entry.count <= this.limitPerMinute;
  }
}

export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}
