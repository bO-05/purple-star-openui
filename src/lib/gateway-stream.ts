// Parses an OpenAI-compatible SSE stream from OpenUI Gateway and yields
// assistant content as it arrives. Error chunks retain Gateway's exact
// message and refusal type for the adapter that decides how to fall back.
interface ChatCompletionChunk {
  choices: { delta: { content?: string | null } }[];
}

interface GatewayErrorPayload {
  error?: { message?: string; type?: string; code?: number };
  choices?: ChatCompletionChunk["choices"];
}

export class GatewayStreamError extends Error {
  type?: string;
  code?: number;

  constructor(message: string, type?: string, code?: number) {
    super(message);
    this.name = "GatewayStreamError";
    this.type = type;
    this.code = code;
  }
}

function parseChunk(line: string): ChatCompletionChunk | "done" | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) return null;
  const data = trimmed.slice(5).trim();
  if (data === "[DONE]") return "done";
  let json: GatewayErrorPayload;
  try { json = JSON.parse(data) as GatewayErrorPayload; } catch { return null; }
  if (json.error) {
    throw new GatewayStreamError(
      json.error.message ?? "Gateway refused the request",
      json.error.type,
      json.error.code,
    );
  }
  return json.choices ? json as ChatCompletionChunk : null;
}

export async function* gatewayChunks(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatCompletionChunk> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let done = false;
  while (!done) {
    const { done: readDone, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !readDone });
    let newline: number;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline);
      buffer = buffer.slice(newline + 1);
      const chunk = parseChunk(line);
      if (chunk === "done") { done = true; break; }
      if (chunk) yield chunk;
    }
    if (readDone) break;
  }
  if (!done && buffer) {
    const chunk = parseChunk(buffer);
    if (chunk && chunk !== "done") yield chunk;
  }
}

export async function* chatCompletionContent(chunks: AsyncIterable<ChatCompletionChunk>): AsyncGenerator<string> {
  for await (const chunk of chunks) {
    const content = chunk.choices[0]?.delta?.content;
    if (content) yield content;
  }
}

export async function* gatewayContent(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  yield* chatCompletionContent(gatewayChunks(body));
}
