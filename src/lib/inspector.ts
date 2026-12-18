import type { ParseResult } from "@openuidev/react-lang";

export type OpenUIAdapterSource = "pending" | "gateway-autofix" | "gateway" | "nebius" | "mistral" | "local" | "unknown";

export interface InspectorTelemetry {
  statements: number;
  components: number;
  errors: number;
  root: string | null;
}

function isElement(value: unknown): value is { type: "element"; props: Record<string, unknown> } {
  return typeof value === "object" && value !== null && (value as { type?: unknown }).type === "element";
}

function countElements(value: unknown): number {
  if (Array.isArray(value)) return value.reduce((total, item) => total + countElements(item), 0);
  if (isElement(value)) return 1 + countElements(Object.values(value.props));
  return 0;
}

export function summarizeParseResult(result: ParseResult | null): InspectorTelemetry {
  return {
    statements: result?.meta.statementCount ?? 0,
    components: result?.root ? countElements(result.root) : 0,
    errors: result?.meta.errors.length ?? 0,
    root: result?.root?.typeName ?? null,
  };
}

export function parseAdapterSource(value: string | null): OpenUIAdapterSource {
  if (value === "gateway-autofix" || value === "gateway" || value === "nebius" || value === "mistral" || value === "local") return value;
  return value ? "unknown" : "pending";
}
