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
  return body ? dropBrokenMatrix(dropDuplicateEvidence(body)) + "\n" : "";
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
  // Interpretive text anywhere, statement or inline: Nebius sometimes emits
  // the whole screen as one root statement with inline components, so a
  // line-statement-only pass misses its duplicates entirely (QA 2026-12-19,
  // live Ask showed every EvidenceLine twice with "1 statement" telemetry).
  const interpretive: Set<string>[] = [];
  const interpretiveText = new Set<string>();
  // Only short, placement-only interpretive lines make the citation a
  // repeat; a longer reading paragraph keeps its evidence line beneath it.
  const shortLine = (text: string) => text.trim().split(/\s+/).length <= 14;
  for (const m of body.matchAll(/TextBlock\("((?:[^"\\]|\\.)*)"\)/g)) {
    if (shortLine(m[1])) interpretive.push(evidenceTokens(m[1]));
    interpretiveText.add(m[1].trim().toLowerCase());
  }
  for (const m of body.matchAll(/VerdictCard\(([^)]*)\)/g)) {
    for (const quoted of m[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
      if (shortLine(quoted[1])) interpretive.push(evidenceTokens(quoted[1]));
    }
  }
  const isDuplicate = (text: string, seen: Set<string>): boolean => {
    const key = text.trim().toLowerCase();
    if (!key || interpretiveText.has(key) || seen.has(key)) return Boolean(key);
    const tokens = evidenceTokens(text);
    return (
      tokens.size >= 3 &&
      interpretive.some((other) => {
        let shared = 0;
        for (const token of tokens) if (other.has(token)) shared += 1;
        return shared / tokens.size >= 0.6;
      })
    );
  };
  // Walk every EvidenceLine occurrence in order. Statement occurrences drop
  // their whole line plus child-list references; inline occurrences drop
  // just the call and one adjacent comma.
  const seen = new Set<string>();
  const droppedNames: string[] = [];
  const removals: [number, number][] = [];
  for (const m of body.matchAll(/EvidenceLine\("((?:[^"\\]|\\.)*)"\)/g)) {
    const at = m.index ?? 0;
    const duplicate = isDuplicate(m[1], seen);
    if (!duplicate) {
      seen.add(m[1].trim().toLowerCase());
      continue;
    }
    const lineStart = body.lastIndexOf("\n", at - 1) + 1;
    const lineEnd = body.indexOf("\n", at);
    const line = body.slice(lineStart, lineEnd < 0 ? body.length : lineEnd);
    const stmt = line.match(/^\s*([A-Za-z_]\w*)\s*=\s*EvidenceLine\(/);
    if (stmt && line.trimEnd().endsWith(")")) {
      droppedNames.push(stmt[1]);
      removals.push([lineStart, lineEnd < 0 ? body.length : lineEnd + 1]);
    } else {
      let from = at;
      let to = at + m[0].length;
      if (body[to] === ",") {
        to += 1;
        while (body[to] === " ") to += 1;
      } else if (body[from - 1] === "," || (body[from - 2] === "," && body[from - 1] === " ")) {
        from = body[from - 1] === "," ? from - 1 : from - 2;
      }
      removals.push([from, to]);
    }
  }
  let out = body;
  for (const [from, to] of removals.sort((a, b) => b[0] - a[0])) {
    out = out.slice(0, from) + out.slice(to);
  }
  for (const name of droppedNames) {
    out = out
      .replace(new RegExp(`\\[\\s*${name}\\s*\\]`, "g"), "[]")
      .replace(new RegExp(`,\\s*${name}(?=[,\\]])`, "g"), "")
      .replace(new RegExp(`(?<=[\\[,])\\s*${name}\\s*,`, "g"), "");
  }
  return out.trim();
}

// A single-chart Ask sometimes invents a CompatibilityMatrix comparing the
// user with themselves ("You / You", empty rows, 1 parse error, QA
// 2026-12-19). Drop a matrix whose two names match, whose row list is empty,
// or whose rows were never defined; the rest of the answer stands.
function dropBrokenMatrix(body: string): string {
  const defined = new Set([...body.matchAll(/^([A-Za-z_]\w*)\s*=/gm)].map((m) => m[1]));
  const dropped: string[] = [];
  const kept = body.split("\n").filter((line) => {
    const m = line.match(/^\s*([A-Za-z_]\w*)\s*=\s*CompatibilityMatrix\("((?:[^"\\]|\\.)*)",\s*"((?:[^"\\]|\\.)*)",\s*"((?:[^"\\]|\\.)*)",\s*\[([^\]]*)\]\)\s*$/);
    if (!m) return true;
    const rows = m[5].split(",").map((x) => x.trim()).filter(Boolean);
    const broken = m[3].trim().toLowerCase() === m[4].trim().toLowerCase() || rows.length === 0 || rows.some((r) => !defined.has(r));
    if (broken) dropped.push(m[1]);
    return !broken;
  });
  let out = kept.join("\n");
  for (const name of dropped) {
    out = out
      .replace(new RegExp(`\\[\\s*${name}\\s*\\]`, "g"), "[]")
      .replace(new RegExp(`,\\s*${name}(?=[,\\]])`, "g"), "")
      .replace(new RegExp(`(?<=[\\[,])\\s*${name}\\s*,`, "g"), "");
  }
  return out.trim();
}

export function isValidLang(lang: string): boolean {
  if (!/^root\s*=\s*Screen\(/m.test(lang)) return false;
  // Inline components inside root rendered as a blank screen in production
  // (Nebius "2027 forecast", 2026-12-19). Require defined statement ids:
  // root children must be ids, and every id must have its own statement.
  const rootLine = lang.split("\n").find((l) => /^root\s*=/.test(l)) ?? "";
  if (/\[\s*[A-Z]/.test(rootLine)) return false;
  const defined = new Set([...lang.matchAll(/^([A-Za-z_]\w*)\s*=/gm)].map((m) => m[1]));
  const childList = rootLine.match(/\[([^\]]*)\]/)?.[1] ?? "";
  const children = childList.split(",").map((x) => x.trim()).filter(Boolean);
  if (!(children.length > 0 && children.every((id) => defined.has(id)))) return false;
  // Any other child list referencing an undefined id renders a parse error
  // and an empty block (QA 2026-12-19); fall back to the local answer.
  const unquoted = lang.replace(/"((?:[^"\\]|\\.)*)"/g, '""');
  for (const list of unquoted.matchAll(/\[([^\]]*)\]/g)) {
    const refs = list[1].split(",").map((x) => x.trim()).filter((x) => /^[A-Za-z_]\w*$/.test(x));
    if (refs.some((id) => !defined.has(id))) return false;
  }
  return true;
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

// Repair model Lang instead of discarding the whole live screen: drop the
// statements the parser flags (e.g. a RankedRow with a string rank rendered
// an empty "Favoured allies" heading, QA 2026-12-19), then any container
// left with an empty child list, and re-check. Caller re-parses the result
// and only serves it when clean.
const CONTAINER_COMPONENTS = ["RankedContacts", "TimingCalendar", "DecadeTimeline", "CompatibilityMatrix", "PaywallLedger", "DailyStrip", "HourScrubber"];
export function repairBrokenLang(lang: string, errorStatementIds: (candidate: string) => string[]): string {
  let out = lang;
  for (let round = 0; round < 4; round += 1) {
    const bad = new Set(errorStatementIds(out));
    // Containers emptied by an earlier drop render as a bare heading.
    for (const line of out.split("\n")) {
      const m = line.match(/^\s*([A-Za-z_]\w*)\s*=\s*([A-Za-z_]\w*)\(.*\[\s*\]\)\s*$/);
      if (m && CONTAINER_COMPONENTS.includes(m[2])) bad.add(m[1]);
    }
    if (bad.size === 0) break;
    out = out.split("\n").filter((line) => {
      const m = line.match(/^\s*([A-Za-z_]\w*)\s*=/);
      return !(m && bad.has(m[1]) && m[1] !== "root");
    }).join("\n");
    for (const name of bad) {
      if (name === "root") continue;
      out = out
        .replace(new RegExp(`\\[\\s*${name}\\s*\\]`, "g"), "[]")
        .replace(new RegExp(`,\\s*${name}(?=[,\\]])`, "g"), "")
        .replace(new RegExp(`(?<=[\\[,])\\s*${name}\\s*,`, "g"), "");
    }
  }
  return out.trim() + "\n";
}
