// Birth-city lookup parsing. The chart engine needs two numbers for a city:
// longitude (true-solar-time correction) and the UTC offset in force on the
// birth date (clock time to solar time). A geocoding provider returns the
// first directly and the second either as an offset or as an IANA timezone
// name, which we convert for the actual birth date so daylight saving and
// historical offset changes land correctly.
//
// Provider output shapes vary, so the parser walks the JSON and takes the
// first plausible longitude / timezone / offset it finds. It never invents
// a value: no longitude or no offset means the lookup fails and the caller
// keeps the built-in city list.

export interface GeocodeResult {
  city: string;
  longitude: number;
  latitude: number | null;
  utcOffsetMinutes: number;
  timezone: string | null;
}

const LONGITUDE_KEYS = ["longitude", "lng", "lon", "long"];
const LATITUDE_KEYS = ["latitude", "lat"];
const TIMEZONE_KEYS = ["timezone", "time_zone", "tz", "timezone_id", "timeZoneId"];
const OFFSET_KEYS = [
  "utc_offset_minutes",
  "utcOffsetMinutes",
  "offset_minutes",
  "gmt_offset_minutes",
];
const NAME_KEYS = ["formatted_address", "display_name", "name", "city", "label"];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function walk(value: unknown, visit: (rec: Record<string, unknown>) => void, depth = 0): void {
  if (depth > 8) return;
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 10)) walk(item, visit, depth + 1);
    return;
  }
  if (!isRecord(value)) return;
  visit(value);
  for (const child of Object.values(value)) walk(child, visit, depth + 1);
}

function firstNumber(root: unknown, keys: string[]): number | null {
  let found: number | null = null;
  walk(root, (rec) => {
    if (found !== null) return;
    for (const key of keys) {
      const v = rec[key];
      const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
      if (Number.isFinite(n)) {
        found = n;
        return;
      }
    }
  });
  return found;
}

function firstString(root: unknown, keys: string[]): string | null {
  let found: string | null = null;
  walk(root, (rec) => {
    if (found !== null) return;
    for (const key of keys) {
      const v = rec[key];
      if (typeof v === "string" && v.trim()) {
        found = v.trim();
        return;
      }
    }
  });
  return found;
}

/** UTC offset in minutes for an IANA timezone on a given date, or null. */
export function utcOffsetForTimeZone(timezone: string, date: Date): number | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(date);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const asUtc = Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour") % 24,
      get("minute"),
      get("second"),
    );
    return Math.round((asUtc - date.getTime()) / 60000);
  } catch {
    return null;
  }
}

/**
 * Parse a provider response into chart-ready city facts.
 * `birthDate` decides the offset when only a timezone name comes back.
 * Returns null when longitude or offset cannot be established.
 */
export function parseGeocodeOutput(
  output: unknown,
  fallbackCity: string,
  birthDate: Date,
): GeocodeResult | null {
  const longitude = firstNumber(output, LONGITUDE_KEYS);
  if (longitude === null || longitude < -180 || longitude > 180) return null;
  const latitude = firstNumber(output, LATITUDE_KEYS);
  const timezone = firstString(output, TIMEZONE_KEYS);
  let utcOffsetMinutes = firstNumber(output, OFFSET_KEYS);
  if (utcOffsetMinutes === null && timezone) {
    utcOffsetMinutes = utcOffsetForTimeZone(timezone, birthDate);
  }
  if (utcOffsetMinutes === null || utcOffsetMinutes < -840 || utcOffsetMinutes > 840) {
    return null;
  }
  return {
    city: firstString(output, NAME_KEYS) ?? fallbackCity,
    longitude,
    latitude: latitude !== null && latitude >= -90 && latitude <= 90 ? latitude : null,
    utcOffsetMinutes,
    timezone,
  };
}
