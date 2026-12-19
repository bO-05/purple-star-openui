// Server-side chart computation. Facts come from the engine, never from a model.
// Engine: Renhuai123/ziwei-doushu (MIT), copied under src/engine with its licence.
// Entry point is generateTrueSolarChart, which applies longitude and clock time.
// Plain generateChart ignores longitude, so nothing here calls it directly.
import { generateTrueSolarChart } from "@/engine/ziwei/chart-entry";
import { detectPatterns } from "@/engine/ziwei/patterns";
import { getCurrentDingZa } from "@/engine/ziwei/patterns-dingza";
import { boshiShenName, jiangQianShenName, suiQianShenName, shierShenLabel } from "@/engine/ziwei/shier-shen";
import type { ZiweiChart, Palace } from "@/engine/ziwei/types";
import {
  calculateTrueSolarTime,
  isValidGregorianDate,
  shiftGregorianDate,
  type GregorianDate,
} from "@/engine/ziwei/true-solar-time";
import type { HoroscopeItem } from "iztro/lib/data/types/astro";
import { Solar } from "lunar-javascript";
import { palaceEn, starEn, starZh, BRIGHTNESS_EN, SIHUA_EN, BRANCH_ZH, STEM_ZH } from "./terms";
import { DOUBLE_HOURS, doubleHourForClock } from "./double-hours";
import { patternEnglish, conditionEnglish } from "./pattern-en";

export interface BirthInput {
  name: string;
  year: number;
  month: number;
  day: number;
  clockHour: number; // 0-23 clock reading, or -1 when the birth time is unknown
  clockMinute: number;
  timeUnknown?: boolean; // Keeps the uncertainty label during double-hour previews.
  longitude: number;
  utcOffsetMinutes: number;
  city: string;
  gender: "male" | "female";
}

export interface StarFact {
  name: string; // English
  zh: string;
  type: string;
  brightness: string;
  brightnessZh: string;
  siHua: string; // English, empty when none
  siHuaZh: string;
}

export interface PalaceFact {
  branch: number;
  branchZh: string;
  stemZh: string;
  name: string; // English palace name
  zh: string;
  area: string;
  stars: StarFact[];
  major: StarFact[];
  daXianAge: [number, number] | null;
  isLife: boolean;
  isBody: boolean;
  isCurrentDecade: boolean;
  empty: boolean;
  borrowedFrom: string;
  opposite: string;
  triad: string[]; // san-fang-si-zheng: this palace, its two triad palaces, opposite
  shierShen: { boshi: string; jiangQian: string; suiQian: string };
}

export interface PatternFact {
  name: string; // classical pattern name, Chinese source label
  nameEn: string;
  meaningEn: string;
  level: "excellent" | "good" | "neutral" | "caution";
  descriptionZh: string;
  palaces: string[];
  required: string[];
  bonus: string[];
  breaking: string[];
  source: string;
}

export interface DingZaFact {
  name: string;
  note: string;
  status: string;
  unit: string;
  startAge?: number;
  endAge?: number;
  palace: string;
  detail: string;
}

export interface TransformationFact {
  key: "Lu" | "Quan" | "Ke" | "Ji";
  star: string;
  zh: string;
  meaning: string;
}

export interface TransitFact {
  index: number;
  branch: number;
  branchZh: string;
  stemBranch: string;
  palace: string;
  palaceZh: string;
  transitPalace: string;
  transitPalaceZh: string;
  transformations: TransformationFact[];
}

export interface DailyStripItem {
  date: string;
  weekday: string;
  lunarLine: string;
  palace: string;
  palaceZh: string;
  branch: number;
  branchZh: string;
  stemBranch: string;
  current: boolean;
}

export interface DailyAlmanacFact {
  targetDate: string;
  solarDate: string;
  lunarDate: string;
  lunarLine: string;
  daily: TransitFact;
  monthly: TransitFact;
  yearly: TransitFact;
  transformations: TransformationFact[];
  strip: DailyStripItem[];
  evidence: string[];
}

export interface MonthlyHoroscopeFact extends TransitFact {
  year: number;
  month: number;
  monthLabel: string;
  targetDate: string;
  lunarDate: string;
  focus: string;
  action: string;
  evidence: string;
}

export interface ChartFact {
  name: string;
  birthLine: string;
  timeKnown: boolean;
  doubleHour: number;
  bureau: string;
  bureauZh: string;
  lifeMaster: string;
  bodyMaster: string;
  lunarLine: string;
  age: number;
  targetDate: string;
  targetYear: number;
  longitudeCorrectionMinutes: number;
  equationOfTimeMinutes: number;
  totalCorrectionMinutes: number;
  fourPillars: string[];
  yinYangGender: string;
  patterns: PatternFact[];
  currentDingZa: DingZaFact[];
  palaces: PalaceFact[]; // branch order 0-11
  decades: { startAge: number; endAge: number; palace: string; zh: string; current: boolean }[];
  dailyAlmanac: DailyAlmanacFact;
  monthlyHoroscopes: MonthlyHoroscopeFact[];
}

const BUREAU_EN: Record<string, string> = {
  水二局: "Water 2 Bureau", 木三局: "Wood 3 Bureau", 金四局: "Metal 4 Bureau",
  土五局: "Earth 5 Bureau", 火六局: "Fire 6 Bureau",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const TRANSFORMATIONS = [
  ["Lu", "flow and opportunity"],
  ["Quan", "agency and direction"],
  ["Ke", "clarity and recognition"],
  ["Ji", "friction and review"],
] as const;

const MONTH_ACTION: Record<string, string> = {
  Life: "Choose one personal priority and protect a fixed block for it each week.",
  Siblings: "Schedule one practical check-in with a sibling or close peer and finish a shared task.",
  Spouse: "Renegotiate one shared commitment and agree who owns the next step.",
  Children: "Give a creative project or mentoring commitment one clear finish line.",
  Wealth: "Review income, recurring costs and one purchase before committing money.",
  Health: "Protect sleep, meals and recovery time before adding another obligation.",
  Travel: "Change one routine and make room for useful contacts outside your usual setting.",
  Friends: "Clarify roles with your team and ask one reliable person for specific help.",
  Career: "Pick the deliverable that changes your standing and set a date for finishing it.",
  Property: "Handle one home, lease, document or asset task that has waited too long.",
  Fortune: "Reserve quiet time before making a decision that needs a clear head.",
  Parents: "Organize one conversation with family or authority and bring the relevant documents.",
};

function starFact(s: Palace["stars"][number]): StarFact {
  return {
    name: starEn(s.name),
    zh: starZh(s.name),
    type: s.type,
    brightness: s.brightnessRaw ? BRIGHTNESS_EN[s.brightnessRaw] ?? s.brightnessRaw : "",
    brightnessZh: s.brightnessRaw ?? "",
    siHua: s.siHua ? SIHUA_EN[s.siHua].en : "",
    siHuaZh: s.siHua ? SIHUA_EN[s.siHua].zh : "",
  };
}

function palaceFacts(chart: ZiweiChart): PalaceFact[] {
  const nameAt = (branch: number) => {
    const found = chart.palaces.find((q) => q.branch === ((branch % 12) + 12) % 12);
    return found ? palaceEn(found.name).en : "";
  };
  return chart.palaces.map((p) => {
    const meta = palaceEn(p.name);
    const stars = p.stars.map(starFact);
    const shier = (zh: string) => `${shierShenLabel(zh, "en")} ${zh}`;
    return {
      branch: p.branch,
      branchZh: BRANCH_ZH[p.branch],
      stemZh: STEM_ZH[p.stem],
      name: meta.en, zh: meta.zh, area: meta.area,
      stars,
      major: stars.filter((s) => s.type === "major"),
      daXianAge: p.daXianAge ?? null,
      isLife: !!p.isMingGong,
      isBody: !!p.isShenGong,
      isCurrentDecade: !!p.isCurrentDaXian,
      empty: !!p.isEmpty,
      borrowedFrom: p.borrowedFromName ? palaceEn(p.borrowedFromName).en : "",
      opposite: nameAt(p.branch + 6),
      triad: [nameAt(p.branch), nameAt(p.branch + 4), nameAt(p.branch + 8), nameAt(p.branch + 6)],
      shierShen: {
        boshi: shier(boshiShenName(chart.lunarInfo.yearStem, chart.birthInfo.gender, p.branch)),
        jiangQian: shier(jiangQianShenName(chart.lunarInfo.yearBranch, p.branch)),
        suiQian: shier(suiQianShenName(chart.lunarInfo.yearBranch, p.branch)),
      },
    };
  });
}

function createEngineChart(input: BirthInput): ZiweiChart {
  const timeKnown = input.clockHour >= 0;
  const clockHour = timeKnown ? input.clockHour : 12;
  const clockMinute = timeKnown ? input.clockMinute : 0;
  return generateTrueSolarChart(
    {
      year: input.year, month: input.month, day: input.day,
      hour: Math.floor(((clockHour + 1) % 24) / 2),
      gender: input.gender, name: input.name,
      longitude: input.longitude, city: input.city,
      origInput: { year: input.year, month: input.month, day: input.day, clockHour, clockMinute },
    },
    { year: input.year, month: input.month, day: input.day, clockHour, clockMinute, utcOffsetMinutes: input.utcOffsetMinutes },
  );
}

function normalizeDate(targetDate: string | Date): GregorianDate {
  let parts: GregorianDate;
  if (targetDate instanceof Date) {
    if (!Number.isFinite(targetDate.getTime())) throw new RangeError("target date must be valid");
    parts = {
      year: targetDate.getUTCFullYear(),
      month: targetDate.getUTCMonth() + 1,
      day: targetDate.getUTCDate(),
    };
  } else {
    const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(targetDate);
    if (!match) throw new RangeError("target date must use YYYY-MM-DD");
    parts = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  }
  if (!isValidGregorianDate(parts.year, parts.month, parts.day)) {
    throw new RangeError(`target date does not exist: ${dateKey(parts)}`);
  }
  return parts;
}

function dateKey(parts: GregorianDate): string {
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

function longDate(parts: GregorianDate): string {
  return `${parts.day} ${MONTHS_LONG[parts.month - 1]} ${parts.year}`;
}

function lunarLine(parts: GregorianDate): string {
  const lunar = Solar.fromYmd(parts.year, parts.month, parts.day).getLunar();
  const month = lunar.getMonth();
  return `Lunar ${lunar.getYear()}, month ${Math.abs(month)}${month < 0 ? " (leap)" : ""}, day ${lunar.getDay()}`;
}

function horoscopeFor(chart: ZiweiChart, parts: GregorianDate) {
  if (!chart.astrolabe) throw new Error("iztro astrolabe missing from computed chart");
  // Fixed noon keeps the unused hourly scope deterministic as well.
  return chart.astrolabe.horoscope(dateKey(parts), 6);
}

function transformations(item: HoroscopeItem): TransformationFact[] {
  return TRANSFORMATIONS.map(([key, meaning], index) => {
    const zh = item.mutagen[index] ?? "";
    return { key, star: starEn(zh), zh: starZh(zh), meaning };
  });
}

function transitFact(item: HoroscopeItem, palaces: PalaceFact[]): TransitFact {
  const palace = palaces[item.index];
  if (!palace) throw new RangeError(`iztro returned invalid palace index ${item.index}`);
  const transitPalace = palaceEn(item.palaceNames[item.index] ?? "");
  return {
    index: item.index,
    branch: palace.branch,
    branchZh: palace.branchZh,
    stemBranch: `${item.heavenlyStem}${item.earthlyBranch}`,
    palace: palace.name,
    palaceZh: palace.zh,
    transitPalace: transitPalace.en,
    transitPalaceZh: transitPalace.zh,
    transformations: transformations(item),
  };
}

function transitEvidence(label: string, transit: TransitFact, palace: PalaceFact): string {
  return `${label} ${transit.transitPalace} Palace ${transit.stemBranch} at ${transit.branchZh}. ${evidenceLine(palace)}`;
}

function transformationEvidence(transit: TransitFact, palaces: PalaceFact[]): string[] {
  return transit.transformations.flatMap((transformation) => {
    for (const palace of palaces) {
      const star = palace.stars.find((candidate) => candidate.zh === transformation.zh && candidate.brightness);
      if (star) {
        return [`Daily ${transformation.key} is ${star.name} ${star.zh}, ${star.brightness} brightness in the ${palace.name} Palace ${palace.zh} at ${palace.branchZh}.`];
      }
    }
    return [];
  });
}

function dailyAlmanacForChart(chart: ZiweiChart, palaces: PalaceFact[], parts: GregorianDate): DailyAlmanacFact {
  const h = horoscopeFor(chart, parts);
  const daily = transitFact(h.daily, palaces);
  const monthly = transitFact(h.monthly, palaces);
  const yearly = transitFact(h.yearly, palaces);
  const strip = Array.from({ length: 7 }, (_, index) => {
    const date = shiftGregorianDate(parts, index);
    const dayHoroscope = index === 0 ? h : horoscopeFor(chart, date);
    const day = transitFact(dayHoroscope.daily, palaces);
    const timestamp = new Date(Date.UTC(date.year, date.month - 1, date.day));
    return {
      date: dateKey(date),
      weekday: WEEKDAYS[timestamp.getUTCDay()],
      lunarLine: lunarLine(date),
      palace: day.palace,
      palaceZh: day.palaceZh,
      branch: day.branch,
      branchZh: day.branchZh,
      stemBranch: day.stemBranch,
      current: index === 0,
    };
  });
  return {
    targetDate: dateKey(parts),
    solarDate: longDate(parts),
    lunarDate: h.lunarDate,
    lunarLine: lunarLine(parts),
    daily,
    monthly,
    yearly,
    transformations: daily.transformations,
    strip,
    evidence: [
      transitEvidence("Daily", daily, palaces[daily.index]),
      transitEvidence("Monthly", monthly, palaces[monthly.index]),
      transitEvidence("Yearly", yearly, palaces[yearly.index]),
      ...transformationEvidence(daily, palaces),
    ],
  };
}

function monthlyHoroscopesForChart(chart: ZiweiChart, palaces: PalaceFact[], year: number): MonthlyHoroscopeFact[] {
  if (!Number.isInteger(year)) throw new RangeError("year must be an integer");
  return MONTHS.map((monthLabel, index) => {
    // Mid-month sampling keeps Gregorian cells clear of lunar month boundaries.
    const parts = { year, month: index + 1, day: 15 };
    const h = horoscopeFor(chart, parts);
    const transit = transitFact(h.monthly, palaces);
    const palace = palaces[transit.index];
    return {
      ...transit,
      year,
      month: index + 1,
      monthLabel: `${monthLabel} ${year}`,
      targetDate: dateKey(parts),
      lunarDate: h.lunarDate,
      focus: `${palace.name} Palace ${palace.zh} at ${palace.branchZh}`,
      action: MONTH_ACTION[palace.name] ?? `Review ${palace.area} and choose one concrete next step.`,
      evidence: transitEvidence("Monthly", transit, palace),
    };
  });
}

export function computeDailyAlmanac(input: BirthInput, targetDate: string | Date): DailyAlmanacFact {
  const chart = createEngineChart(input);
  return dailyAlmanacForChart(chart, palaceFacts(chart), normalizeDate(targetDate));
}

export function computeMonthlyHoroscopes(input: BirthInput, year: number): MonthlyHoroscopeFact[] {
  const chart = createEngineChart(input);
  return monthlyHoroscopesForChart(chart, palaceFacts(chart), year);
}

export function computeChart(input: BirthInput, targetDate: string | Date = new Date(), partsNeeded: { daily?: boolean; monthly?: boolean } = {}): ChartFact {
  const hasClockTime = input.clockHour >= 0;
  const timeKnown = hasClockTime && !input.timeUnknown;
  const clockHour = hasClockTime ? input.clockHour : 12;
  const clockMinute = hasClockTime ? input.clockMinute : 0;
  const chart = createEngineChart(input);
  const palaces = palaceFacts(chart);
  const parts = normalizeDate(targetDate);
  const solar = chart.trueSolar ?? calculateTrueSolarTime({
    year: input.year, month: input.month, day: input.day,
    clockHour, clockMinute, longitude: input.longitude,
    utcOffsetMinutes: input.utcOffsetMinutes,
  });
  const hh = String(clockHour).padStart(2, "0");
  const mm = String(clockMinute).padStart(2, "0");
  const doubleHour = hasClockTime ? doubleHourForClock(clockHour) : -1;
  const previewLabel = DOUBLE_HOURS.find((block) => block.hour === doubleHour)?.label ?? DOUBLE_HOURS[6].label;
  return {
    name: input.name,
    birthLine: `${input.year}-${String(input.month).padStart(2, "0")}-${String(input.day).padStart(2, "0")} ${timeKnown ? `${hh}:${mm}` : `time unknown, ${previewLabel} preview`} · ${input.city} · ${input.gender}`,
    timeKnown,
    doubleHour,
    bureau: BUREAU_EN[chart.wuxingJuName] ?? chart.wuxingJuName,
    bureauZh: chart.wuxingJuName,
    lifeMaster: chart.mingZhu ? starEn(chart.mingZhu) : "",
    bodyMaster: chart.shenZhu ? starEn(chart.shenZhu) : "",
    lunarLine: `Lunar ${chart.lunarInfo.lunarYear}, month ${Math.abs(chart.lunarInfo.lunarMonth)}${chart.lunarInfo.isLeapMonth ? " (leap)" : ""}, day ${chart.lunarInfo.lunarDay}`,
    age: chart.currentAge,
    targetDate: dateKey(parts),
    targetYear: parts.year,
    longitudeCorrectionMinutes: solar.longitudeCorrectionMinutes,
    equationOfTimeMinutes: solar.equationOfTimeMinutes,
    totalCorrectionMinutes: solar.totalCorrectionMinutes,
    fourPillars: chart.lunarInfo.fourPillars ? [...chart.lunarInfo.fourPillars] : [],
    yinYangGender: chart.yinYangGender ?? "",
    patterns: detectPatterns(chart).map((pattern) => ({
      name: pattern.name,
      nameEn: patternEnglish(pattern.name).name,
      meaningEn: patternEnglish(pattern.name).meaning,
      level: pattern.level,
      descriptionZh: pattern.description,
      palaces: pattern.palaces.map((name) => palaceEn(name).en),
      required: (pattern.conditions?.required ?? []).map(conditionEnglish),
      bonus: (pattern.conditions?.bonus ?? []).map(conditionEnglish),
      breaking: (pattern.conditions?.breaking ?? []).map(conditionEnglish),
      source: pattern.source ?? "",
    })),
    currentDingZa: getCurrentDingZa(chart).map((hit) => ({
      name: hit.name,
      note: hit.note,
      status: hit.status,
      unit: hit.unit,
      startAge: hit.startAge,
      endAge: hit.endAge,
      palace: hit.palaceName ? palaceEn(hit.palaceName).en : "",
      detail: hit.detail ?? "",
    })),
    palaces,
    decades: chart.daXians.map((d, i) => ({
      startAge: d.startAge, endAge: d.endAge,
      palace: palaceEn(d.palaceName).en, zh: palaceEn(d.palaceName).zh,
      current: i === chart.currentDaXianIndex,
    })),
    // Lazy: horoscope transits cost ~300ms; most screens never read them.
    dailyAlmanac: partsNeeded.daily === false ? (null as unknown as DailyAlmanacFact) : dailyAlmanacForChart(chart, palaces, parts),
    monthlyHoroscopes: partsNeeded.monthly === false ? [] : monthlyHoroscopesForChart(chart, palaces, parts.year),
  };
}

export function palaceByName(chart: ChartFact, name: string): PalaceFact {
  const found = chart.palaces.find((p) => p.name === name);
  if (!found) throw new Error(`palace ${name} missing`);
  return found;
}

/** Grid order for the 4x4 register: branches placed as on a traditional chart. */
export const GRID_ORDER: (number | null)[] = [
  5, 6, 7, 8,
  4, null, null, 9,
  3, null, null, 10,
  2, 1, 0, 11,
];

export function evidenceLine(p: PalaceFact): string {
  const majors = p.major.length
    ? p.major.map((s) => `${s.name} ${s.zh}${s.brightness ? `, ${s.brightness} brightness` : ""}${s.siHua ? `, ${s.siHua}` : ""}`).join("; ")
    : `no major star, borrows from ${p.borrowedFrom || "the opposite palace"}`;
  return `${p.name} Palace ${p.zh} at ${p.branchZh}: ${majors}.`;
}
