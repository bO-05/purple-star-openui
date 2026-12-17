// Birth-city lookup through Monid. A free inspection must prove the price fits
// the cap before one paid run. There are no paid retries or status-poll loops.
// Cache coordinates per normalized city, then derive each requested birth
// date's UTC offset locally. Live verification stays blocked-on-owner-key.
import { parseGeocodeOutput, utcOffsetForTimeZone, type GeocodeResult } from "@/lib/geocode";
// @ts-expect-error tz-lookup ships no types
import tzlookup from "tz-lookup";

export const runtime = "nodejs";

const DEFAULT_MAX_COST_USD = 0.05;
const MONID_ORIGIN = "https://api.monid.ai";

interface CachedGeocode extends GeocodeResult {
  provider: string;
  endpoint: string;
  runId: string | null;
  costUsd: number;
}

interface MonidSuccess {
  output: Record<string, unknown>;
  provider: string;
  endpoint: string;
  runId: string | null;
  costUsd: number;
}

interface MonidFailure {
  reason: "lookup-failed" | "max-cost-exceeded";
  maxCost?: number;
}

const cache = new Map<string, CachedGeocode>();
const inFlight = new Map<string, Promise<MonidSuccess | MonidFailure>>();

interface GeocodeRequest {
  city?: string;
  birthDate?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function money(value: unknown): number | null {
  if (isRecord(value)) return money(value.value ?? value.amount ?? value.usd);
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(/[$,\s]/g, "")) : NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function maxCost(): number {
  const configured = Number(process.env.MONID_MAX_COST_USD ?? DEFAULT_MAX_COST_USD);
  return Number.isFinite(configured) && configured >= 0 ? configured : DEFAULT_MAX_COST_USD;
}

async function monidRun(city: string, apiKey: string): Promise<MonidSuccess | MonidFailure> {
  const provider = process.env.MONID_GEOCODE_PROVIDER || "api.strale.io";
  const endpoint = process.env.MONID_GEOCODE_ENDPOINT || "/x402/address-geocode";
  const field = process.env.MONID_GEOCODE_INPUT_FIELD || "address";
  const cap = maxCost();
  const headers = { "content-type": "application/json", authorization: `Bearer ${apiKey}` };

  const inspected = await fetch(`${MONID_ORIGIN}/v1/inspect`, {
    method: "POST",
    headers,
    body: JSON.stringify({ provider, endpoint }),
  });
  if (!inspected.ok) return { reason: "lookup-failed" };
  const inspection = await inspected.json().catch(() => null) as Record<string, unknown> | null;
  const price = inspection ? money(inspection.price ?? inspection.cost) : null;
  if (price === null || price > cap) return { reason: "max-cost-exceeded", maxCost: cap };

  const run = await fetch(`${MONID_ORIGIN}/v1/run`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      provider,
      endpoint,
      input: { queryParams: { [field]: city } },
      maxCost: cap,
    }),
  });
  if (!run.ok) return { reason: run.status === 402 ? "max-cost-exceeded" : "lookup-failed", maxCost: cap };
  const receipt = await run.json().catch(() => null) as Record<string, unknown> | null;
  if (!receipt) return { reason: "lookup-failed" };
  const status = String(receipt.status ?? "").toUpperCase();
  const controlCode = String(receipt.code ?? receipt.error ?? "").toUpperCase();
  if (status === "BLOCKED" || controlCode.includes("MAX_COST_EXCEEDED")) {
    return { reason: "max-cost-exceeded", maxCost: cap };
  }
  if (["FAILED", "STOPPED", "TIMED_OUT", "RUNNING", "PENDING"].includes(status)) {
    return { reason: "lookup-failed" };
  }

  const candidate = receipt.output ?? (receipt.longitude !== undefined || receipt.lng !== undefined ? receipt : null);
  if (!isRecord(candidate)) return { reason: "lookup-failed" };
  if (typeof candidate.latitude === "number" && typeof candidate.longitude === "number" && !candidate.timezone) {
    try { candidate.timezone = tzlookup(candidate.latitude, candidate.longitude); } catch { /* parser fails honestly */ }
  }
  return {
    output: candidate,
    provider,
    endpoint,
    runId: typeof receipt.runId === "string" ? receipt.runId : null,
    costUsd: money(receipt.cost) ?? money(receipt.price) ?? price,
  };
}

function forBirthDate(cached: CachedGeocode, birthDate: Date): CachedGeocode {
  if (!cached.timezone) return cached;
  const utcOffsetMinutes = utcOffsetForTimeZone(cached.timezone, birthDate);
  return utcOffsetMinutes === null ? cached : { ...cached, utcOffsetMinutes };
}

export async function POST(req: Request) {
  let body: GeocodeRequest;
  try {
    body = (await req.json()) as GeocodeRequest;
  } catch {
    return Response.json({ ok: false, reason: "bad-request" }, { status: 400 });
  }
  const city = (body.city ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  if (city.length < 2) {
    return Response.json({ ok: false, reason: "bad-request" }, { status: 400 });
  }
  const apiKey = process.env.MONID_API_KEY;
  if (!apiKey) {
    return Response.json({
      ok: false,
      reason: "not-configured",
      cached: false,
      costUsd: 0,
      liveVerification: "blocked-on-owner-key",
    });
  }

  const birthDate = body.birthDate ? new Date(`${body.birthDate}T12:00:00Z`) : new Date();
  if (Number.isNaN(birthDate.getTime())) {
    return Response.json({ ok: false, reason: "bad-request" }, { status: 400 });
  }
  const cacheKey = city.toLowerCase();
  const hit = cache.get(cacheKey);
  if (hit) {
    return Response.json({ ok: true, ...forBirthDate(hit, birthDate), cached: true, costUsd: 0 });
  }

  try {
    let pending = inFlight.get(cacheKey);
    if (!pending) {
      pending = monidRun(city, apiKey).finally(() => inFlight.delete(cacheKey));
      inFlight.set(cacheKey, pending);
    }
    const outcome = await pending;
    if ("reason" in outcome) {
      return Response.json({ ok: false, ...outcome });
    }
    const parsed = parseGeocodeOutput(outcome.output, city, birthDate);
    if (!parsed) return Response.json({ ok: false, reason: "lookup-failed" });
    const result: CachedGeocode = {
      ...parsed,
      provider: outcome.provider,
      endpoint: outcome.endpoint,
      runId: outcome.runId,
      costUsd: outcome.costUsd,
    };
    cache.set(cacheKey, result);
    return Response.json({ ok: true, ...result, cached: false });
  } catch {
    return Response.json({ ok: false, reason: "lookup-failed" });
  }
}
