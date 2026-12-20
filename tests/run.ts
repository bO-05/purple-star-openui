// Measured proof, run with: npm test
// 1. Engine computes a real chart through generateTrueSolarChart.
// 2. Every intent composes OpenUI Lang that the real OpenUI parser accepts
//    with zero errors and zero unresolved references.
// 3. Streaming parse: pushing the Lang line by line never throws and the
//    final result has a root.
// 4. Free-tier boundary: Spouse reading stops, paid depth is not in the Lang.
import assert from "node:assert";
import { starZh } from "../src/lib/terms";
import { AskRateLimiter, cleanOpenUiLang, isValidLang, repairBrokenLang, resolveAskProvider } from "../src/lib/llm-provider";
import { createParser, createStreamingParser } from "@openuidev/react-lang";
import { computeChart, computeDailyAlmanac, computeMonthlyHoroscopes, type BirthInput } from "../src/lib/chart";
import { composeLang, type Intent } from "../src/lib/compose";
import { calculateTrueSolarTime, resolveZiweiDayOffset, shiftGregorianDate } from "../src/engine/ziwei/true-solar-time";
import { palaceEn, BRANCH_ZH } from "../src/lib/terms";
import { astro } from "iztro";
import { library } from "../src/lib/ziwei-library";
import { gatewayContent, GatewayStreamError } from "../src/lib/gateway-stream";
import { parseGeocodeOutput, utcOffsetForTimeZone } from "../src/lib/geocode";
import { extractShareCard, wrapText } from "../src/lib/share-card";

const birth = { name: "Example chart", year: 1996, month: 6, day: 15, clockHour: 10, clockMinute: 30, longitude: 106.8456, utcOffsetMinutes: 420, city: "Jakarta", gender: "female" as const };
const partner = { name: "Partner example", year: 1995, month: 8, day: 9, clockHour: 14, clockMinute: 0, longitude: 106.8456, utcOffsetMinutes: 420, city: "Jakarta", gender: "male" as const };
const chart = computeChart(birth);
const other = computeChart(partner);
assert.equal(chart.palaces.length, 12, "12 palaces");
assert.equal(chart.palaces.filter((p) => p.isLife).length, 1, "one Life Palace");
assert.ok(chart.bureau.includes("Bureau"), "bureau computed");
assert.deepEqual(chart.fourPillars, ["丙子", "甲午", "癸未", "丁巳"], "four pillars from Renhuai engine");
assert.ok(chart.patterns.some((pattern) => pattern.name === "石中隐玉" && pattern.level === "excellent"), "strict classical pattern detected");
assert.ok(chart.patterns.every((pattern) => pattern.required.length > 0 && pattern.source), "patterns carry conditions and source");
  assert.ok(chart.patterns.every((pattern) => [...pattern.required, ...pattern.bonus, ...pattern.breaking].every((c) => /[A-Za-z]{3}/.test(c))), "pattern conditions carry an English gloss (QA 21:44)");
const lifePalace = chart.palaces.find((palace) => palace.isLife)!;
assert.equal(lifePalace.triad.length, 4, "san-fang-si-zheng has four palaces");
assert.equal(lifePalace.triad[0], "Life", "triad starts at own palace");
assert.equal(lifePalace.opposite, "Travel", "Life opposite is Travel");
assert.ok(lifePalace.shierShen.boshi && lifePalace.shierShen.jiangQian && lifePalace.shierShen.suiQian, "twelve-spirits labels computed");
assert.ok(chart.patterns.every((pattern) => pattern.nameEn && pattern.meaningEn.length > 30), "patterns carry English name and meaning for global users");
assert.ok(composeLang("chart", chart, "").includes("Jade Hidden in Stone"), "chart screen leads patterns in English");
assert.ok(composeLang("chart", chart, "").includes("石中隐玉"), "chart screen keeps Chinese source label");
assert.ok(composeLang("palace", chart, "Life").includes("San-fang-si-zheng"), "palace reading surfaces triad linkage");
console.log(`patterns ok: ${chart.patterns.map((pattern) => pattern.name).join(", ")}; triad ${lifePalace.triad.join("/")}`);
console.log(`chart ok: ${chart.bureau}, Life at branch ${chart.palaces.find((p) => p.isLife)?.branchZh}, age ${chart.age}`);

function referenceAstrolabe(input: BirthInput) {
  const clockHour = input.clockHour >= 0 ? input.clockHour : 12;
  const clockMinute = input.clockHour >= 0 ? input.clockMinute : 0;
  const solar = calculateTrueSolarTime({
    year: input.year, month: input.month, day: input.day,
    clockHour, clockMinute, longitude: input.longitude,
    utcOffsetMinutes: input.utcOffsetMinutes,
  });
  const chartDate = shiftGregorianDate(
    { year: input.year, month: input.month, day: input.day },
    resolveZiweiDayOffset(solar),
  );
  return astro.bySolar(
    `${chartDate.year}-${chartDate.month}-${chartDate.day}`,
    solar.branch,
    input.gender === "male" ? "男" : "女",
    true,
    "zh-CN",
  );
}

const expectedSolar = calculateTrueSolarTime({
  year: birth.year, month: birth.month, day: birth.day,
  clockHour: birth.clockHour, clockMinute: birth.clockMinute,
  longitude: birth.longitude, utcOffsetMinutes: birth.utcOffsetMinutes,
});
assert.equal(chart.longitudeCorrectionMinutes, expectedSolar.longitudeCorrectionMinutes, "longitude correction preserved");
assert.equal(chart.equationOfTimeMinutes, expectedSolar.equationOfTimeMinutes, "equation of time preserved");
assert.equal(chart.totalCorrectionMinutes, expectedSolar.totalCorrectionMinutes, "total correction preserved");

const targetDate = "2026-12-16";
const reference = referenceAstrolabe(birth);
const expectedToday = reference.horoscope(targetDate, 6);
const daily = computeDailyAlmanac(birth, new Date(`${targetDate}T12:00:00Z`));
assert.equal(daily.targetDate, targetDate, "daily target normalized");
assert.equal(daily.lunarDate, expectedToday.lunarDate, "daily lunar date comes from iztro");
for (const scope of ["daily", "monthly", "yearly"] as const) {
  const expected = expectedToday[scope];
  assert.equal(daily[scope].index, expected.index, `${scope} active palace index`);
  assert.equal(daily[scope].branch, BRANCH_ZH.indexOf(reference.palaces[expected.index].earthlyBranch), `${scope} earthly branch index`);
  assert.equal(daily[scope].branchZh, reference.palaces[expected.index].earthlyBranch, `${scope} earthly branch label`);
  assert.equal(daily[scope].transitPalace, palaceEn(expected.palaceNames[expected.index]).en, `${scope} transit palace`);
  assert.equal(daily[scope].palace, palaceEn(reference.palaces[expected.index].name).en, `${scope} natal palace`);
  assert.equal(daily[scope].stemBranch, `${expected.heavenlyStem}${expected.earthlyBranch}`, `${scope} stem and branch`);
}
assert.deepEqual(daily.transformations.map((t) => t.zh), expectedToday.daily.mutagen.map(starZh), "daily Lu/Quan/Ke/Ji stars");
assert.deepEqual(daily.transformations.map((t) => t.key), ["Lu", "Quan", "Ke", "Ji"], "four transformations labelled");
assert.equal(daily.strip.length, 7, "seven daily strip entries");
assert.equal(daily.strip[0].date, targetDate, "strip starts today");
assert.equal(daily.strip[0].palace, daily.daily.palace, "strip reuses today's computed transit");
const expectedTomorrow = reference.horoscope("2026-12-17", 6);
assert.equal(daily.strip[1].palace, palaceEn(reference.palaces[expectedTomorrow.daily.index].name).en, "next day uses its own iztro transit");
assert.deepEqual(computeDailyAlmanac(birth, targetDate), daily, "daily computation deterministic");
assert.ok(daily.evidence.some((line) => line.includes("brightness")), "daily evidence cites a computed star and brightness");
console.log(`daily almanac ok: ${daily.lunarDate}, Daily ${daily.daily.palace}, Monthly ${daily.monthly.palace}, Yearly ${daily.yearly.palace}, 4 transformations, 7 days`);

const monthly = computeMonthlyHoroscopes(birth, 2027);
const otherMonthly = computeMonthlyHoroscopes(partner, 2027);
assert.equal(monthly.length, 12, "twelve monthly horoscopes");
assert.ok(new Set(monthly.map((m) => m.branch)).size > 1, "monthly palaces genuinely vary");
assert.notDeepEqual(monthly.map((m) => m.branch), otherMonthly.map((m) => m.branch), "monthly transits vary by birth chart");
for (const [index, entry] of monthly.entries()) {
  const h = reference.horoscope(entry.targetDate, 6);
  assert.equal(entry.month, index + 1, "Gregorian calendar month");
  assert.equal(entry.index, h.monthly.index, `month ${index + 1} iztro palace index`);
  assert.equal(entry.branch, BRANCH_ZH.indexOf(reference.palaces[h.monthly.index].earthlyBranch), `month ${index + 1} earthly branch index`);
  assert.equal(entry.branchZh, reference.palaces[h.monthly.index].earthlyBranch, `month ${index + 1} earthly branch label`);
  assert.equal(entry.transitPalace, palaceEn(h.monthly.palaceNames[h.monthly.index]).en, `month ${index + 1} transit palace`);
  assert.equal(entry.palace, palaceEn(reference.palaces[h.monthly.index].name).en, `month ${index + 1} natal palace`);
  assert.equal(entry.stemBranch, `${h.monthly.heavenlyStem}${h.monthly.earthlyBranch}`, `month ${index + 1} stem and branch`);
  assert.deepEqual(entry.transformations.map((t) => t.zh), h.monthly.mutagen.map(starZh), `month ${index + 1} four transformations`);
  assert.ok(entry.action.length > 20 && !/relationship|partner|romance/i.test(entry.action), `month ${index + 1} general life-focus action`);
}
assert.deepEqual(computeMonthlyHoroscopes(birth, 2027), monthly, "monthly computation deterministic");
console.log(`monthly horoscopes ok: 12 direct iztro matches, ${new Set(monthly.map((m) => m.branch)).size} active palaces, chart and month variation`);

const parser = createParser(library.toJSONSchema(), library.root);
const askCases = [
  ["career", "Should I make a career shift this year?", "Career"],
  ["wealth", "Where does wealth build in my chart?", "Wealth"],
  ["love", "Why do my love patterns repeat?", "Spouse"],
  ["timing", "When does my timing turn next?", "Palace"],
] as const;
const cases: [Intent, string][] = [["chart", ""], ["palace", "Life"], ["palace", "Spouse"], ["today", ""], ["love", ""], ["compat", ""], ["timing", ""], ["paywall", ""], ...askCases.map(([, question]): [Intent, string] => ["ask", question])];
for (const [intent, arg] of cases) {
  const lang = composeLang(intent, chart, arg, other);
  const result = parser.parse(lang);
  assert.deepEqual(result.meta.errors, [], `${intent} parse errors: ${JSON.stringify(result.meta.errors)}`);
  assert.deepEqual(result.meta.unresolved, [], `${intent} unresolved: ${result.meta.unresolved}`);
  const streaming = createStreamingParser(library.toJSONSchema(), library.root);
  let last;
  for (const line of lang.split("\n")) last = streaming.push(line + "\n");
  assert.ok(last, `${intent} streaming produced a result`);
  assert.deepEqual(last.meta.errors, [], `${intent} streaming parse errors: ${JSON.stringify(last.meta.errors)}`);
  assert.deepEqual(last.meta.unresolved, [], `${intent} streaming unresolved: ${last.meta.unresolved}`);
  console.log(`${intent}${arg ? "/" + arg : ""} ok: ${lang.split("\n").filter(Boolean).length} Lang statements, 0 parse errors`);
}
const askLangs = askCases.map(([topic, question, palace]) => {
  const lang = composeLang("ask", chart, question);
  assert.ok(lang.includes(`ASK YOUR CHART · ${topic.toUpperCase()}`), `ask routes ${topic} to its own screen`);
  assert.ok(lang.includes(question), `ask screen names the ${topic} question`);
  assert.ok(lang.includes(palace), `ask ${topic} uses its topic palace`);
  assert.ok((lang.match(/EvidenceLine\(/g) ?? []).length >= 3, `ask ${topic} grounds every reading paragraph`);
  assert.ok(lang.includes("brightness"), `ask ${topic} evidence includes computed brightness`);
  assert.ok(!lang.includes("PaywallLedger"), `ask ${topic} stays on the answer screen`);
  assert.ok(!lang.includes("—"), `ask ${topic} copy has no em-dashes`);
  return lang;
});
assert.equal(new Set(askLangs).size, askCases.length, "distinct questions produce distinct topic screens");
assert.ok(askLangs[1].includes("borrows") && askLangs[1].includes("Tian Tong") && askLangs[1].includes("Beneficial brightness"), "empty Wealth Palace cites its computed borrowed star and brightness");
assert.ok(askLangs[1].includes("and this placement sets the instinct"), "borrowed-palace verdict reads as a complete sentence");
console.log("ask Lang ok: four topic routes, borrowed-palace evidence, no paywall or chat fallback");

const todayLang = composeLang("today", chart, "");
assert.ok(todayLang.includes("DailyAlmanac(") && todayLang.includes("DailyStrip("), "today uses dedicated almanac components");
assert.equal((todayLang.match(/DailyCell\(/g) ?? []).length, 7, "today Lang contains seven day cells");
assert.ok(todayLang.includes("EvidenceLine("), "today Lang contains computed evidence");
const timingLang = composeLang("timing", chart, "");
assert.equal((timingLang.match(/MonthCell\(/g) ?? []).length, 12, "timing Lang contains twelve months");
for (const month of chart.monthlyHoroscopes) {
  assert.ok(timingLang.includes(month.focus), `timing includes computed ${month.monthLabel} focus`);
  assert.ok(timingLang.includes(month.action), `timing includes computed ${month.monthLabel} action`);
  assert.ok(timingLang.includes(month.stemBranch), `timing includes computed ${month.monthLabel} transit`);
}
assert.ok(!/relationship|romance|Tired readings of a partner|Events there spill/i.test(timingLang), "timing screen has no relationship-only copy leak");
for (const month of chart.monthlyHoroscopes) {
  assert.equal(timingLang.split(month.evidence).length - 1, 1, `timing shows ${month.monthLabel} evidence once, no trailing repeat`);
}
// Regression (QA 2026-12-18): Love months must be the same computed monthly
// transits Timing shows, not a rotation from the decade palace.
const loveLang = composeLang("love", chart, "");
assert.equal((loveLang.match(/MonthCell\(/g) ?? []).length, 12, "love Lang contains twelve months");
for (const month of chart.monthlyHoroscopes) {
  assert.ok(loveLang.includes(month.focus), `love includes computed ${month.monthLabel} focus matching timing`);
  assert.ok(loveLang.includes(month.stemBranch), `love includes computed ${month.monthLabel} transit`);
}
console.log("today and timing Lang ok: dedicated components, real transits, general guidance");

function assertInteractiveLang(label: string, lang: string) {
  const result = parser.parse(lang);
  assert.deepEqual(result.meta.errors, [], `${label} parse errors: ${JSON.stringify(result.meta.errors)}`);
  assert.deepEqual(result.meta.unresolved, [], `${label} unresolved: ${result.meta.unresolved}`);
  const streaming = createStreamingParser(library.toJSONSchema(), library.root);
  let last;
  for (const line of lang.split("\n")) last = streaming.push(line + "\n");
  assert.ok(last, `${label} streaming produced a result`);
  assert.deepEqual(last.meta.errors, [], `${label} streaming parse errors: ${JSON.stringify(last.meta.errors)}`);
  assert.deepEqual(last.meta.unresolved, [], `${label} streaming unresolved: ${last.meta.unresolved}`);
}

const selectedMonth = chart.monthlyHoroscopes[0];
const nextMonth = chart.monthlyHoroscopes[1];
const monthLang = composeLang("month" as Intent, chart, selectedMonth.monthLabel);
const nextMonthLang = composeLang("month" as Intent, chart, nextMonth.monthLabel);
assertInteractiveLang("month drill-down", monthLang);
assertInteractiveLang("adjacent month drill-down", nextMonthLang);
assert.ok(monthLang.includes("MonthlyBreakdown("), "month action opens a dedicated monthly breakdown");
assert.ok(monthLang.includes(selectedMonth.targetDate) && monthLang.includes(selectedMonth.lunarDate), "month breakdown retains its computed sample date and lunar date");
assert.ok(monthLang.includes(selectedMonth.focus) && monthLang.includes(selectedMonth.action), "month breakdown matches the clicked palace and action");
assert.ok(monthLang.includes(selectedMonth.stemBranch), "month breakdown names its computed stem and branch");
for (const transformation of selectedMonth.transformations) {
  assert.ok(monthLang.includes(transformation.star) && monthLang.includes(transformation.key), `month breakdown includes ${transformation.key} transformation`);
}
assert.equal((monthLang.match(/EvidenceLine\(/g) ?? []).length, 1, "month drill-down carries one evidence line, not a verbatim repeat");
assert.equal(monthLang.split(selectedMonth.evidence).length - 1, 1, "month evidence sentence appears exactly once");
assert.notEqual(monthLang, nextMonthLang, "different months produce different computed breakdowns");
assert.ok(nextMonthLang.includes(nextMonth.focus) && !nextMonthLang.includes(selectedMonth.targetDate), "adjacent month uses its own transit facts");

const selectedDecade = chart.decades.find((decade) => {
  const palace = chart.palaces.find((entry) => entry.name === decade.palace);
  return palace && palace.major.length > 0;
});
assert.ok(selectedDecade, "fixture has a decade palace with major stars");
const decadePalace = chart.palaces.find((entry) => entry.name === selectedDecade.palace)!;
const decadeLang = composeLang("decade" as Intent, chart, `ages ${selectedDecade.startAge}-${selectedDecade.endAge}`);
assertInteractiveLang("decade drill-down", decadeLang);
assert.ok(decadeLang.includes("DecadeBreakdown("), "decade action opens a dedicated decade breakdown");
assert.ok(decadeLang.includes(`ages ${selectedDecade.startAge}-${selectedDecade.endAge}`), "decade breakdown matches the clicked age range");
assert.ok(decadeLang.includes(decadePalace.branchZh), "decade breakdown names the computed palace branch");
for (const star of decadePalace.major) {
  assert.ok(decadeLang.includes(star.name) && decadeLang.includes(star.brightness), `decade shows ${star.name} with matching brightness`);
}
assert.ok((decadeLang.match(/EvidenceLine\(/g) ?? []).length >= 2, "decade drill-down carries palace and decade evidence lines");
// Regression: model-written DecadeRows emit "35 - 44", not "ages 35-44".
for (const label of [`${selectedDecade.startAge} - ${selectedDecade.endAge}`, `Ages ${selectedDecade.startAge}–${selectedDecade.endAge}`, `${selectedDecade.startAge}`]) {
  const variant = composeLang("decade" as Intent, chart, label);
  assert.ok(variant.includes("DecadeBreakdown(") && variant.includes(`ages ${selectedDecade.startAge}-${selectedDecade.endAge}`), `decade label variant "${label}" resolves`);
}
for (const label of ["Dec 2026", "2026-12", "December", "garbage"]) {
  const variant = composeLang("month" as Intent, chart, label);
  assert.ok(variant.includes("MonthlyBreakdown("), `month label variant "${label}" resolves without throwing`);
}
console.log("label-variant regression ok: decade/month taps never throw on model label drift");

const unknownBirth: BirthInput = { ...birth, clockHour: -1, clockMinute: 0 };
const unknownChart = computeChart(unknownBirth, targetDate);
const unknownLang = composeLang("chart", unknownChart, "");
assertInteractiveLang("unknown-time chart", unknownLang);
assert.ok(unknownLang.includes("HourScrubber("), "unknown-time chart renders the Double-Hour Scrubber");
assert.equal((unknownLang.match(/HourBlock\(/g) ?? []).length, 12, "scrubber offers all twelve double-hours");
assert.ok(unknownLang.includes("Birth time unknown"), "unknown-time preview keeps its honesty label");
const unknownLife = unknownChart.palaces.find((palace) => palace.isLife)!;
const unknownSpouse = unknownChart.palaces.find((palace) => palace.name === "Spouse")!;
assert.ok(unknownLang.includes(unknownLife.branchZh) && unknownLang.includes(unknownSpouse.branchZh), "scrubber names current Life and Spouse branches");
const adjacentBirth = { ...birth, clockHour: 14, clockMinute: 0, timeUnknown: true } as BirthInput;
const adjacentChart = computeChart(adjacentBirth, targetDate);
assert.equal(adjacentChart.timeKnown, false, "double-hour preview remains explicitly unknown");
assert.ok(adjacentChart.birthLine.includes("time unknown") && adjacentChart.birthLine.includes("13:00-15:00"), "preview label identifies the selected double-hour");
const adjacentLife = adjacentChart.palaces.find((palace) => palace.isLife)!;
const adjacentSpouse = adjacentChart.palaces.find((palace) => palace.name === "Spouse")!;
assert.notDeepEqual(
  [adjacentLife.branch, adjacentSpouse.branch],
  [unknownLife.branch, unknownSpouse.branch],
  "selecting another double-hour recomputes Life and Spouse placements",
);
const adjacentLang = composeLang("chart", adjacentChart, "");
assertInteractiveLang("adjacent double-hour chart", adjacentLang);
assert.ok(adjacentLang.includes("HourScrubber(") && adjacentLang.includes(adjacentLife.branchZh), "adjacent preview retains the scrubber and updated Life placement");
console.log("interaction Lang ok: month and decade drill-downs, twelve unknown-time previews, clean parsers");

const spouse = composeLang("palace", chart, "Spouse");
assert.ok(spouse.includes("BoundaryNote"), "spouse boundary present");
assert.ok(!spouse.includes("first 90 days week by week"), "paid depth withheld");
const unknown = computeChart({ ...birth, clockHour: -1 });
assert.equal(unknown.timeKnown, false, "unknown time labelled");
console.log("boundary ok, unknown-time ok");
// Geocode parser fixtures (simulated provider shapes, not live Monid calls):
// nested result with an IANA timezone, offset resolved on the birth date.
const jakarta = parseGeocodeOutput(
  { output: { results: [{ formatted_address: "Surabaya, Indonesia", geometry: { location: { lat: -7.2575, lng: 112.7521 } }, timezone: "Asia/Jakarta" }] } },
  "Surabaya",
  new Date("1996-06-15T12:00:00Z"),
);
assert.ok(jakarta && jakarta.longitude === 112.7521 && jakarta.utcOffsetMinutes === 420, "geocode fixture: Surabaya longitude + WIB offset");
assert.equal(utcOffsetForTimeZone("America/New_York", new Date("1996-01-15T12:00:00Z")), -300, "NY winter offset");
assert.equal(utcOffsetForTimeZone("America/New_York", new Date("1996-07-15T12:00:00Z")), -240, "NY summer offset");
assert.equal(parseGeocodeOutput({ results: [{ name: "Nowhere" }] }, "Nowhere", new Date()), null, "no longitude, no guess");
assert.equal(parseGeocodeOutput({ lng: 999, utc_offset_minutes: 420 }, "Bad", new Date()), null, "out-of-range longitude rejected");
console.log("geocode fixture ok: longitude, birth-date offset, DST, no-guess rejection");
// Gateway SSE fixture: split chunks, split lines, [DONE], error chunk.
let asyncTestsPassed = false;
(async () => {
  const enc = new TextEncoder();
  const sse = [
    'data: {"choices":[{"delta":{"content":"root = Screen([a])\\n"}}]}',
    "",
    'data: {"choices":[{"delta":{"content":"a = VerdictCard(\"x\")\\n"}}]}',
    "",
    "data: [DONE]",
    "",
  ].join("\n");
  const bytes = enc.encode(sse);
  const body = new ReadableStream<Uint8Array>({
    start(c) { c.enqueue(bytes.slice(0, 17)); c.enqueue(bytes.slice(17, 61)); c.enqueue(bytes.slice(61)); c.close(); },
  });
  let out = "";
  for await (const chunk of gatewayContent(body)) out += chunk;
  assert.ok(out.includes("root = Screen"), "gateway fixture content reassembled");
  const errBody = new ReadableStream<Uint8Array>({
    start(c) { c.enqueue(enc.encode('data: {"error":{"message":"limit hit","type":"limit_exceeded","code":429}}\n')); c.close(); },
  });
  let threw = false;
  let gatewayErrorMessage = "";
  try { const g = gatewayContent(errBody); while (!(await g.next()).done) { /* drain */ } }
  catch (e) {
    threw = e instanceof GatewayStreamError && e.type === "limit_exceeded";
    if (e instanceof Error) gatewayErrorMessage = e.message;
  }
  assert.ok(threw, "gateway error chunk throws with type");
  assert.equal(gatewayErrorMessage, "limit hit", "gateway error message surfaces verbatim");
  console.log("gateway-stream fixture ok: content reassembled, error chunk typed");

  const { customQuestionAnswer, customQuestionTopic, askAligned } = await import("../src/lib/reading");
  for (const [topic, question] of askCases) {
    const answer = customQuestionAnswer(chart, question);
    assert.equal(answer.topic, topic, `reading routes ${topic} deterministically`);
    assert.equal(answer.question, question, `reading preserves the ${topic} question`);
    for (const claim of [answer.verdict, ...answer.claims]) {
      assert.ok(claim.text.length > 40, `${topic} claim contains a real reading`);
      assert.ok(claim.evidence.includes("Palace") && claim.evidence.includes("brightness"), `${topic} claim cites palace and brightness`);
      const cited = chart.palaces.some((palace) =>
        claim.evidence.includes(`${palace.name} Palace`) && palace.major.some((star) =>
          claim.evidence.includes(`${star.name} ${star.zh}`) && claim.evidence.includes(`${star.brightness} brightness`),
        ),
      );
      assert.ok(cited, `${topic} claim evidence matches an actual iztro placement`);
    }
  }
  assert.equal(customQuestionAnswer(chart, "What restores my energy?").topic, "health", "health questions get a dedicated route");
  assert.equal(customQuestionAnswer(chart, "What should I understand about myself?").topic, "general", "other questions get a grounded overview");
  for (let month = 1; month <= 12; month += 1) {
    const datedChart = computeChart(birth, `2026-${String(month).padStart(2, "0")}-16`);
    const timingAnswer = customQuestionAnswer(datedChart, "When does my timing turn next?");
    for (const claim of [timingAnswer.verdict, ...timingAnswer.claims]) {
      assert.ok(claim.evidence.includes("brightness"), `timing month ${month} retains star brightness even for an empty activated palace`);
    }
  }
  // Alignment audit 2026-12-19: specific areas beat neighbouring topics.
  for (const [q, topic] of [
    ["Is this a good month to buy a house?", "property"],
    ["Should I move abroad for work?", "travel"],
    ["Will my children do well?", "children"],
    ["How do I deal with my parents?", "family"],
    ["Should I study for a masters degree?", "study"],
    ["Should I quit my job and start a business?", "career"],
    ["When will I meet my partner?", "love"],
    // QA 2026-12-19 18:14: Indonesian Asks routed to general (Life).
    ["Apakah saya sebaiknya membeli rumah tahun ini?", "property"],
    ["Bagaimana karier saya tahun depan?", "career"],
    ["Bagaimana kesehatan saya?", "health"],
    ["Kapan saya bertemu jodoh?", "love"],
    ["Apakah uang saya cukup untuk investasi?", "wealth"],
    ["Jurusan kuliah apa yang cocok untuk saya?", "study"],
    ["Apakah saya sebaiknya merantau ke luar negeri?", "travel"],
    // QA 2026-12-19 18:44: career idioms with property words, and
    // Indonesian possessive suffixes (-ku/-mu/-nya) on topic nouns.
    ["Should I work from home or go back to the office for my job?", "career"],
    ["How do I land a job this year?", "career"],
    ["Bagaimana kesehatanku belakangan ini?", "health"],
    ["Apakah rumahku sebaiknya dijual?", "property"],
    ["Bagaimana masa depan anakku?", "children"],
    ["Kenapa uangku selalu habis?", "wealth"],
    ["Apakah kariernya akan naik?", "career"],
    ["Kapan jodohku datang?", "love"],
    // QA 2026-12-19 19:14: Indonesian compounds (rumah sakit/tangga,
    // pindah kerja, anak perusahaan) + wedding/divorce/doctor/hospital.
    ["Apakah saya perlu ke rumah sakit untuk keluhan ini?", "health"],
    ["Bagaimana rumah tangga saya ke depan?", "love"],
    ["Apakah sebaiknya saya pindah kerja sekarang?", "career"],
    ["Bagaimana prospek anak perusahaan tempat saya bekerja?", "career"],
    ["Will my wedding go well for us?", "love"],
    ["Should I get a divorce?", "love"],
    ["Should I see a doctor about this?", "health"],
    ["Will the hospital treatment help me?", "health"],
    ["Apakah sebaiknya pindah ke luar negeri?", "travel"],
    // QA 2026-12-19 19:44: missing common EN/ID keywords.
    ["Will I get over this breakup?", "love"],
    ["Should I get engaged this year?", "love"],
    ["When can I afford retirement?", "wealth"],
    ["Will my interview go well?", "career"],
    ["Will my passport application be approved?", "travel"],
    ["Is my landlord raising things unfairly?", "property"],
    ["Apakah saya perlu ke dokter?", "health"],
    ["Apakah obat ini cocok untuk saya?", "health"],
    ["Bagaimana penyakit saya ke depan?", "health"],
    ["Kapan hutang saya lunas?", "wealth"],
    ["Apakah kami akan putus?", "love"],
    ["Kapan tunangan saya dilangsungkan?", "love"],
    ["Bagaimana masa pensiun saya?", "wealth"],
    ["Apakah paspor saya akan disetujui?", "travel"],
    ["Apakah sebaiknya pindah kontrakan?", "property"],
    // QA 2026-12-19 20:14: cerai/operasi/surgery missing; boss-relationship to love.
    ["Apakah saya akan cerai?", "love"],
    ["Apakah perceraian ini jalan terbaik?", "love"],
    ["Apakah operasi saya akan lancar?", "health"],
    ["Will my surgery go well?", "health"],
    ["Bagaimana hubungan saya dengan atasan?", "career"],
    ["How is my relationship with my boss?", "career"],
    // QA 2026-12-19 20:44: mantan/kencan/saham/rejeki/kredit/warisan/
    // depresi/olahraga/kecelakaan/keguguran/crypto/skripsi/liburan/
    // mudik/dipecat/jabatan/wawancara dropped to general/timing.
    ["Apakah mantan saya akan kembali?", "love"],
    ["Bagaimana kencan pertama saya?", "love"],
    ["Apakah saham saya akan naik?", "wealth"],
    ["Bagaimana rejeki saya bulan ini?", "wealth"],
    ["Apakah kredit saya disetujui?", "wealth"],
    ["Apakah saya dapat warisan?", "wealth"],
    ["Apakah depresi saya membaik?", "health"],
    ["Will my depression get better?", "health"],
    ["Olahraga apa yang cocok untuk saya?", "health"],
    ["Apakah saya rawan kecelakaan?", "health"],
    ["Saya takut keguguran lagi", "children"],
    ["Should I buy crypto now?", "wealth"],
    ["Kapan skripsi saya selesai?", "study"],
    ["Kapan waktu liburan yang baik?", "travel"],
    ["Apakah mudik tahun ini lancar?", "travel"],
    ["Apakah saya akan dipecat?", "career"],
    ["Kapan saya naik jabatan?", "career"],
    ["Apakah wawancara kerja saya lancar?", "career"],
    ["Kapan bulan madu yang baik?", "love"],
    ["Apakah lamaran kerja saya diterima?", "career"],
    // QA 2026-12-19 21:14 (global priority): English plurals/inflections
    // broke the trailing word boundary; all fell to general Life.
    ["Should I change jobs this year or stay?", "career"],
    ["Are my relationships doomed?", "love"],
    ["Will my businesses grow?", "career"],
    ["What about my debts and loans?", "wealth"],
    ["Should I sell my houses?", "property"],
    ["How are my brothers and sisters doing?", "family"],
    ["When are my exams?", "study"],
    ["Will my surgeries go well?", "health"],
    ["Are my wives happy?", "love"],
    ["How are my babies doing?", "children"],
    ["Will our salaries rise?", "wealth"],
    ["Are my bosses fair?", "career"],
    ["How are my families coping?", "family"],
    ["Which universities fit me?", "study"],
    ["Will my travels be safe?", "travel"],
    ["How are my relationships with my bosses?", "career"],
    // QA 2026-12-19 21:44 (global): everyday phrasings fell to general Life.
    ["Can I trust my best friend?", "friends"],
    ["I feel lonely, will that change?", "friends"],
    ["I feel burned out and exhausted all the time", "health"],
    ["My mum is ill, will she get better?", "family"],
    ["Will I ever be famous?", "career"],
    ["Will I win the lottery?", "wealth"],
    ["Should I sell my car?", "property"],
    ["I want to write a book, does my chart support it?", "career"],
    // QA 2026-12-20 05:14 (judge question): "meet someone serious in 2027"
    // fell to the yearly-transit Health lead; it is a love question.
    ["Will I meet someone serious in 2027?", "love"],
    ["When will I meet someone?", "love"],
    // Freeze regression 2026-12-20: luck/fortune fell to timing via "year".
    ["How is my luck and fortune this year?", "fortune"],
    ["Am I a lucky person?", "fortune"],
    ["Will my fortune improve in 2027?", "fortune"],
  ] as const) assert.equal(customQuestionTopic(q), topic, `topic routes: ${q}`);
  assert.equal(askAligned('root = Screen("X","buy a house?",[v,e1,e2])\nv = VerdictCard("V","Travel Palace active, delay","n")\ne1 = EvidenceLine("Travel Palace: Tian Ji, Temple brightness")\ne2 = EvidenceLine("Career Palace: Tai Yang, Prosperous brightness")', "Is this a good month to buy a house?"), false, "house answer through Travel rejected");
  assert.equal(askAligned('root = Screen("X","buy a house?",[v,e1,e2])\nv = VerdictCard("V","Property Palace sets the house terms","n")\ne1 = EvidenceLine("Property Palace: Tian Fu, Prosperous brightness")\ne2 = EvidenceLine("Wealth Palace: Wu Qu, Level brightness")', "Is this a good month to buy a house?"), true, "house answer through Property accepted");
  // QA 2026-12-19 08:44: "career this year" must answer the timeframe.
  const yearAsk = customQuestionAnswer(chart, "What does my chart say about career this year?");
  assert.ok(yearAsk.claims.some((c) => c.text.includes(String(chart.targetYear)) && /activated in \w{3} \d{4}/.test(c.text)), "this-year Ask names the year and its activating month");
  assert.ok(!customQuestionAnswer(chart, "What does my chart say about career?").claims.some((c) => c.text.includes("where this question lands")), "no timeframe, no transit claim");
  // Gilang 2026-12-19: "how's my 2027 love forecast" got the generic
  // year screen (Health lead, career/wealth/health claims, generic ranked
  // months) and read vague. Year + topic must lead with the topic palace.
  const chart2027 = computeChart(birth, "2027-06-15");
  const love2027 = composeLang("ask", chart2027, "how's my 2027 love forecast");
  assert.ok(love2027.includes("2027 LOVE FORECAST"), "2027 love Ask is titled as a love forecast");
  assert.ok(love2027.includes("Spouse Palace") && love2027.includes("love and partnership"), "2027 love verdict rests on the Spouse Palace");
  assert.ok(love2027.includes("ages 25 to 34 decade through this same Spouse Palace"), "2027 love names the Spouse decade covering the year");
  assert.ok(love2027.includes("Tai Yin Lu"), "2027 love names the yearly transformation on the Spouse star");
  assert.ok(love2027.includes("Strongest love months of 2027"), "ranked months are ranked for love, not the whole year");
  assert.ok(!love2027.includes("shows how work and recognition move in 2027"), "2027 love drops the generic career claim");
  assert.ok(!love2027.includes("shows where money gathers or leaks in 2027"), "2027 love drops the generic wealth claim");
  assert.ok(decadeLang.includes(`Ages ${selectedDecade.startAge}-${selectedDecade.endAge} activate the`), "decade evidence is a capitalised sentence");
  console.log("custom reading ok: deterministic routes, topic alignment gate, computed claim-level evidence");

  const { readFileSync } = await import("node:fs");
  const componentSource = readFileSync("src/lib/ziwei-library.tsx", "utf8");
  const pageSource = readFileSync("src/app/page.tsx", "utf8");
  assert.ok(!componentSource.includes("ps-action") && !pageSource.includes("ps-action"), "native actions leave no custom event wiring");
  assert.match(componentSource, /useTriggerAction/, "OpenUI components use native trigger actions");
  assert.match(pageSource, /onAction={/, "Renderer handles native actions");
  assert.match(pageSource, /onParseResult={/, "Renderer feeds inspector parse telemetry");
  const initialStreamStart = pageSource.indexOf("// First screen streams");
  const initialStreamEnd = pageSource.indexOf("  const onAction", initialStreamStart);
  assert.ok(initialStreamStart >= 0 && initialStreamEnd > initialStreamStart, "initial chart stream source is identifiable");
  const initialStreamSource = pageSource.slice(initialStreamStart, initialStreamEnd);
  assert.ok(initialStreamSource.includes("abortRef.current = ctrl"), "early Ask submissions can cancel the initial chart through the shared abortRef");
  assert.ok(initialStreamSource.includes("abortRef.current !== ctrl"), "an aborted initial reader cannot overwrite the requested Ask screen");
  assert.ok(pageSource.includes('onClick={() => { setQuestion(prompt); void ask("ask", prompt); }}'), "Ask chips use the shared cancellation path");
  assert.ok(pageSource.includes('if (submitted) void ask("ask", submitted);'), "custom questions use the shared cancellation path");
  assert.ok(pageSource.includes('hidden={soloPrompt && !hasPartner}'), "solo compat panel hides the previous article instead of stacking above it");
  assert.ok(pageSource.includes("Any birth city, through Monid.") && pageSource.includes("Try a birth city") && pageSource.includes("onClick={() => setStep(2)}"), "Monid proof is visible on the first screen with a one-tap route to the city lookup");
  assert.ok(pageSource.includes("setSoloPrompt(false);\n    setScreenBirth(b);\n    setError(\"\");"), "every ask() clears the solo panel so nav/preset/custom screens are not hidden behind it");
  assert.ok(pageSource.includes('ref={soloRef}'), "solo compat panel takes scroll and focus when it opens");
  // QA 2026-12-19 09:44: future birth date read "Age now -71"; a long
  // unbroken Ask question echoed in the kicker overflowed the page 929px.
  assert.ok(pageSource.includes("value > localTargetDate()"), "future birth dates are rejected, previous date kept");
  // QA 2026-12-19 10:14: malformed ps-saved (non-array, null, bogus fields)
  // blanked the app or rendered "-undefined-undefined" chips.
  assert.ok(pageSource.includes("parseSavedPeople(savedRaw)"), "saved people are validated before rendering");
  assert.ok(!pageSource.includes("JSON.parse(savedRaw) as BirthInput[]"), "raw localStorage is never cast straight to BirthInput[]");
  // QA 2026-12-19 10:44: loading a saved person updated the chart but the
  // date input kept showing the previous person's birth date.
  assert.ok(pageSource.includes("setBirth(person); setDate("), "loading a saved person syncs the date input to that person");
  // QA 2026-12-19 11:14: save-before-Build duplicated the person under
  // "Example chart"/"Your chart"; a looked-up city's UTC offset went stale
  // after a birth-date change; saved load left the old city query typed.
  assert.ok(pageSource.includes('JSON.stringify({ ...x, name: "" })'), "saved people dedupe on birth fields, ignoring name");
  assert.ok(pageSource.includes("if (lookedUpCity) void lookupCity(lookedUpCity, value)"), "birth-date change re-derives a looked-up city's UTC offset");
  assert.ok(pageSource.includes('setCityQuery(""); setLookedUpCity(""); setSaveNotice(""); cityGenRef.current++; setCityBusy(false); void ask("chart", "", person)'), "loading a saved person clears the stale city query and supersedes an in-flight lookup");
  // QA 2026-12-19 11:44: saved future person loaded a 2099 chart; a long
  // unbroken saved name overflowed the page 1286px; empty city lookup was
  // silent; a late lookup overrode a built-in pick made while it ran; a
  // birth-date change during a lookup left the old date's UTC offset.
  assert.ok(pageSource.includes("if (stamp > localTargetDate()) return false;"), "saved future people are dropped, same rule as the date input");
  assert.ok(pageSource.includes('setCityStatus("Type a city name first, then look it up.")'), "empty city lookup explains itself instead of looking dead");
  assert.ok(pageSource.includes("if (cityGenRef.current !== gen) return;"), "a superseded city lookup cannot override a later pick");
  assert.ok(pageSource.includes("if (dateRef.current !== forDate) { void lookupCity(query, dateRef.current); return; }"), "date change during a lookup re-derives the offset for the new date");
  // QA 2026-12-19 12:14: unknown-time preview hour read as chosen in
  // step 2 after save/load; Save threw uncaught when storage blocked it;
  // compat screen stayed current after switching back to Just me.
  assert.ok(pageSource.includes("aria-pressed={!birth.timeUnknown && birth.clockHour >= 0 && doubleHourForClock(birth.clockHour) === d.hour}"), "unknown-time preview hour is not marked chosen in step 2, and a saved odd clock hour presses its containing block");
  assert.ok(pageSource.includes("aria-pressed={!!birth.timeUnknown || birth.clockHour < 0}"), "unknown-time chip stays pressed during previews");
  assert.ok(pageSource.includes("This browser blocked saving"), "blocked storage on Save explains itself instead of throwing");
  assert.ok(pageSource.includes('if (activeQ === "compat") void ask("chart")'), "switching to Just me leaves the two-person compat screen");
  // QA 2026-12-19 12:44: same-date saved people rendered identical
  // chips; partner hour/city/gender were silently assumed; the
  // six-person cap dropped the oldest saved chart without a word.
  assert.ok(pageSource.includes("{person.name} · {stamp} · {when} · {person.city}"), "saved chips name the hour and city that tell same-date people apart");
  assert.ok(pageSource.includes("assumes a 14:00 birth time, Jakarta, and male decade direction"), "partner assumed inputs are disclosed where the date is asked");
  assert.ok(pageSource.includes("the oldest saved chart was removed"), "hitting the six-person cap says the oldest chart was removed");
  // QA 2026-12-19 13:14: partner future-date error outlived the partner
  // field after Just me; partner date change left compat silently stale;
  // cached screens skipped the focus move; save feedback rendered
  // off-screen below the Ask bar.
  assert.ok(pageSource.includes('setHasPartner(false); setDateError(""); setPartnerStale(false);'), "Just me clears the partner date error and stale note");
  assert.ok(pageSource.includes("the compatibility reading below is for the previous date"), "changing the partner date marks the compat reading stale");
  // QA 2026-12-19 14:44: changing your own date/gender after building
  // left the old chart marked current; only the partner date was noted.
  assert.ok(pageSource.includes("setScreenBirth(b);"), "every ask() records the birth inputs its screen was computed for");
  assert.ok(pageSource.includes("the reading below is still for the previous inputs"), "changing your own birth inputs marks the reading stale until rebuilt");
  assert.ok(pageSource.includes('if (focusAnswer) answerRef.current?.querySelector<HTMLElement>(".screen-title")?.focus();'), "cached screens land focus on the new title like streamed ones");
  assert.ok(pageSource.includes("{saveNotice ?"), "save feedback renders inside the birth form where Save was tapped");
  // QA 2026-12-19 13:44: buy/copy/share notice rendered above the
  // answer, off-screen on mobile at tap time; the button looked dead.
  assert.ok(pageSource.includes('className="error notice-bar"'), "buy/copy/share feedback renders in the fixed notice bar, visible at tap time");
  assert.ok(pageSource.includes('aria-label="Dismiss notice"'), "notice bar can be dismissed instead of covering content");
  const cssSource = readFileSync("src/app/globals.css", "utf8");
  assert.match(cssSource, /\.notice-bar \{[^}]*position: fixed/, "notice bar stays in the viewport wherever the tap happened");
  assert.match(cssSource, /\.kicker \{[^}]*overflow-wrap: anywhere/, "kicker wraps long unbroken questions instead of overflowing");
  assert.match(cssSource, /\.chip \{[^}]*max-width: 100%; overflow-wrap: anywhere/, "chips wrap long unbroken saved names instead of overflowing");
  assert.match(cssSource, /\.step input, \.step select \{\n  \/\*[^*]*\*\/\n  width: 100%; min-width: 0;/, "long looked-up city names cannot widen the select past the viewport");
  console.log("early Ask wiring ok: initial chart and both submission controls share cancellation");
  console.log("native action source ok: no custom events, Renderer action and parse callbacks");

  const { summarizeParseResult, parseAdapterSource } = await import("../src/lib/inspector");
  assert.equal(parseAdapterSource("nebius"), "nebius", "inspector recognises Nebius source for honest indicator");
  const chartTelemetry = summarizeParseResult(parser.parse(composeLang("chart", chart, "")));
  const paywallTelemetry = summarizeParseResult(parser.parse(composeLang("paywall", chart, "")));
  assert.ok(chartTelemetry.statements > 0 && chartTelemetry.components > 1, "chart inspector counts live statements and components");
  assert.equal(chartTelemetry.errors, 0, "chart inspector parse error count");
  assert.equal(chartTelemetry.root, "Screen", "chart inspector root component");
  assert.ok(paywallTelemetry.statements > 0 && paywallTelemetry.statements !== chartTelemetry.statements, "telemetry changes across screens");
  assert.equal(paywallTelemetry.errors, 0, "paywall inspector parse error count");
  console.log("inspector telemetry ok: statement and component counts update with zero parse errors");

  const { POST: answerPOST } = await import("../src/app/api/answer/route");
  const { POST: geocodePOST } = await import("../src/app/api/geocode/route");
  const realFetch = globalThis.fetch;
  const savedThesysKey = process.env.THESYS_API_KEY;
  const savedMonidKey = process.env.MONID_API_KEY;
  const answerRequest = () => new Request("http://localhost/api/answer", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ intent: "paywall", birth }),
  });
  const askRequest = (question: string) => new Request("http://localhost/api/answer", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ intent: "ask", question, birth, targetDate }),
  });
  const geocodeRequest = (city: string, birthDate = "1996-06-15") => new Request("http://localhost/api/geocode", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ city, birthDate }),
  });
  const completionResponse = (content: string) => {
    const chunk = {
      id: "fixture-completion", object: "chat.completion.chunk", created: 0, model: "fixture-model",
      choices: [{ index: 0, delta: { content }, finish_reason: "stop" }],
    };
    return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
      status: 200, headers: { "content-type": "text/event-stream" },
    });
  };
  const errorResponse = () => new Response('data: {"error":{"message":"fixture plan limit reached","type":"limit_exceeded","code":429}}\n\n', {
    status: 200, headers: { "content-type": "text/event-stream" },
  });
  const fixtureLang = 'root = Screen("FIXTURE", "Career screen", [n0, n1, n2])\nn0 = TextBlock("Career direction from the Career Palace")\nn1 = EvidenceLine("Career Palace: Tai Yang, Prosperous brightness")\nn2 = EvidenceLine("Life Palace: Ju Men, Prosperous brightness")\n';

  try {
    delete process.env.THESYS_API_KEY;
    let gatewayCalls = 0;
    globalThis.fetch = async () => { gatewayCalls += 1; throw new Error("unconfigured route must not fetch"); };
    const local = await answerPOST(answerRequest());
    const localLang = await local.text();
    assert.equal(local.status, 200, "unconfigured answer status");
    assert.equal(local.headers.get("x-openui-source"), "local", "unconfigured answer source header");
    assert.equal(local.headers.get("x-openui-model"), "local-deterministic", "local model header is honest");
    assert.equal(gatewayCalls, 0, "unconfigured answer makes zero Gateway calls");
    assert.deepEqual(parser.parse(localLang).meta.errors, [], "local fallback emits valid OpenUI Lang");
    const localAsk = await answerPOST(askRequest("Where does wealth build in my chart?"));
    const localAskLang = await localAsk.text();
    assert.equal(localAsk.status, 200, "unconfigured ask status");
    assert.equal(localAsk.headers.get("x-openui-source"), "local", "unconfigured ask uses the honest local adapter");
    assert.equal(localAsk.headers.get("x-openui-fallback-reason"), "not-ask", "clear topics route deterministic, no model call");
    assert.ok(localAskLang.includes("ASK YOUR CHART · WEALTH"), "ask route passes the custom question to the topic composer");
    assert.deepEqual(parser.parse(localAskLang).meta.errors, [], "local ask route emits valid OpenUI Lang");

    process.env.THESYS_API_KEY = "fixture-only";
    gatewayCalls = 0;
    globalThis.fetch = async () => { gatewayCalls += 1; return completionResponse(fixtureLang); };
    const autofixed = await answerPOST(askRequest("What should I understand about myself?"));
    assert.equal(autofixed.headers.get("x-openui-source"), "gateway-autofix", "valid Gateway stream uses Autofix adapter");
    assert.equal(autofixed.headers.get("x-openui-model"), "google/gemini-3.6-flash-free", "Autofix model header");
    const autofixedLang = await autofixed.text();
    assert.equal(autofixedLang, fixtureLang, "Autofix emits authoritative Lang");
    assert.equal(gatewayCalls, 1, "Autofix success uses one completion request");

    gatewayCalls = 0;
    let autofixCalls = 0;
    const unrepairedLang = 'root = Screen("FIXTURE", "Gateway screen", [missing])\\n';
    globalThis.fetch = async (input) => {
      if (String(input).endsWith("/v1/autofix")) {
        autofixCalls += 1;
        return Response.json({ error: { message: "fixture Autofix unavailable", type: "api_error" } }, { status: 503 });
      }
      gatewayCalls += 1;
      return completionResponse(unrepairedLang);
    };
    const direct = await answerPOST(askRequest("What should I understand about myself?"));
    assert.equal(direct.headers.get("x-openui-source"), "local", "broken direct Lang fails alignment/parse gate, local answers");
    assert.ok((await direct.text()).includes("Life Palace"), "local fallback answers the general question");
    assert.equal(gatewayCalls, 1, "adapter fallback does not repeat the completion request");
    assert.equal(autofixCalls, 1, "failed repair makes one Autofix request");

    gatewayCalls = 0;
    globalThis.fetch = async () => { gatewayCalls += 1; return errorResponse(); };
    const refused = await answerPOST(askRequest("What should I understand about myself?"));
    assert.equal(refused.status, 200, "Gateway refusal keeps deterministic answer available");
    assert.equal(refused.headers.get("x-openui-source"), "local", "Gateway refusal falls back to local");
    assert.equal(refused.headers.get("x-openui-model"), "local-deterministic", "local fallback model header after refusal");
    assert.deepEqual(parser.parse(await refused.text()).meta.errors, [], "refusal fallback Lang parses");
    assert.equal(gatewayCalls, 1, "billing refusal is never retried");

    let askPayload = "";
    globalThis.fetch = async (_input, init) => {
      askPayload = String(init?.body);
      return completionResponse(fixtureLang);
    };
    const gatewayAsk = await answerPOST(askRequest("What should I understand about myself?"));
    assert.equal(gatewayAsk.headers.get("x-openui-source"), "gateway-autofix", "keyed ask still uses Gateway Autofix");
    assert.ok(askPayload.includes("What should I understand about myself?"), "Gateway receives the exact custom question");
    assert.ok(askPayload.includes("EvidenceLine") && askPayload.includes("computed palace, star and brightness"), "Gateway prompt requires claim-level computed evidence");
    assert.ok(askPayload.includes("Tai Yang") && askPayload.includes("Career"), "Gateway receives the full computed chart facts");
    console.log("answer adapters ok: Autofix, direct SSE fallback, typed refusal, local headers and valid Lang");
  } finally {
    globalThis.fetch = realFetch;
    if (savedThesysKey === undefined) delete process.env.THESYS_API_KEY;
    else process.env.THESYS_API_KEY = savedThesysKey;
  }

  try {
    delete process.env.MONID_API_KEY;
    let monidCalls: string[] = [];
    globalThis.fetch = async (input) => { monidCalls.push(String(input)); throw new Error("unconfigured geocode must not fetch"); };
    const unconfigured = await geocodePOST(geocodeRequest("Offlineville"));
    const unconfiguredBody = await unconfigured.json();
    assert.equal(unconfigured.status, 200, "unconfigured Monid response is non-500");
    assert.equal(unconfiguredBody.reason, "not-configured", "honest unconfigured reason");
    assert.equal(unconfiguredBody.costUsd, 0, "unconfigured lookup costs zero");
    assert.equal(monidCalls.length, 0, "unconfigured lookup has zero external spend");

    process.env.MONID_API_KEY = "fixture-only";
    monidCalls = [];
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      monidCalls.push(url);
      if (url.endsWith("/v1/inspect")) return Response.json({ price: 0.02 });
      if (url.endsWith("/v1/run")) {
        const payload = JSON.parse(String(init?.body));
        assert.equal(payload.maxCost, 0.05, "paid run carries the default cent-level maxCost");
        return Response.json({
          runId: "fixture-run", cost: { value: 0.02, currency: "USD" },
          output: { formatted_address: "Cacheville, USA", latitude: 40.7128, longitude: -74.006, timezone: "America/New_York" },
        });
      }
      throw new Error(`unexpected Monid call: ${url}`);
    };
    const first = await (await geocodePOST(geocodeRequest("Cacheville", "1996-01-15"))).json();
    const repeat = await (await geocodePOST(geocodeRequest("cacheville", "1996-07-15"))).json();
    assert.equal(first.cached, false, "first city lookup is uncached");
    assert.equal(first.costUsd, 0.02, "first lookup reports actual fixture cost");
    assert.equal(first.utcOffsetMinutes, -300, "first lookup uses winter birth-date offset");
    assert.equal(repeat.cached, true, "normalized per-city cache hits across birth dates");
    assert.equal(repeat.costUsd, 0, "repeat city lookup costs zero");
    assert.equal(repeat.utcOffsetMinutes, -240, "cached coordinates still derive the new birth-date offset");
    assert.deepEqual(monidCalls.map((url) => new URL(url).pathname), ["/v1/inspect", "/v1/run"], "one inspect and one paid run per city");

    monidCalls = [];
    globalThis.fetch = async (input) => {
      monidCalls.push(String(input));
      return Response.json({ price: 0.06 });
    };
    const capped = await (await geocodePOST(geocodeRequest("Capville"))).json();
    assert.equal(capped.reason, "max-cost-exceeded", "inspection price above cap is refused");
    assert.equal(capped.maxCost, 0.05, "budget refusal reports cap");
    assert.equal(monidCalls.length, 1, "over-cap inspection never reaches paid run");

    monidCalls = [];
    globalThis.fetch = async (input) => {
      const url = String(input);
      monidCalls.push(url);
      if (url.endsWith("/v1/inspect")) return Response.json({ price: 0.02 });
      if (url.endsWith("/v1/run")) return Response.json({ runId: "dropped-fixture", status: "RUNNING" }, { status: 202 });
      throw new Error(`unexpected polling or retry: ${url}`);
    };
    const dropped = await (await geocodePOST(geocodeRequest("Dropville"))).json();
    assert.equal(dropped.reason, "lookup-failed", "unfinished run fails honestly");
    assert.deepEqual(monidCalls.map((url) => new URL(url).pathname), ["/v1/inspect", "/v1/run"], "dropped run has no polling or paid retry loop");
    console.log("Monid guard ok: per-city cache, zero-cost repeats, maxCost cap, one run and no polling");
  } finally {
    globalThis.fetch = realFetch;
    if (savedMonidKey === undefined) delete process.env.MONID_API_KEY;
    else process.env.MONID_API_KEY = savedMonidKey;
  }
  // Alternate Ask providers: Gateway default, env selection, Lang cleaning, rate limit.
  assert.equal(resolveAskProvider({}).name, "gateway", "gateway is the default provider");
  assert.equal(resolveAskProvider({ LLM_PROVIDER: "bogus" }).name, "gateway", "unknown provider falls back to gateway");
  const nebius = resolveAskProvider({ LLM_PROVIDER: "nebius" });
  assert.equal(nebius.endpoint, "https://api.tokenfactory.nebius.com/v1/chat/completions");
  assert.ok(nebius.model.length > 0, "nebius has a default model");
  assert.equal(resolveAskProvider({ LLM_PROVIDER: "mistral", MISTRAL_MODEL: "custom" }).model, "custom");
  const cleaned = cleanOpenUiLang("junk\n```openui-lang\nroot = Screen(\"A\",\"B\",[t1])\nt1 = TextBlock(\"x\")\n```");
  assert.ok(isValidLang(cleaned) && !cleaned.includes("junk") && !cleaned.includes("```"), "fences and preamble stripped");
  assert.equal(isValidLang(cleanOpenUiLang("no lang here")), false, "invalid Lang rejected for local fallback");
  const deduped = cleanOpenUiLang([
    'root = Screen("ASK", "Career", [t1, e1, t2, e2])',
    't1 = TextBlock("Your Career Palace holds Tan Lang.")',
    'e1 = EvidenceLine("Your Career Palace holds Tan Lang.")',
    't2 = TextBlock("Wealth builds through steady work.")',
    'e2 = EvidenceLine("Wealth Palace: Wu Qu, Prosperous brightness.")',
  ].join("\n"));
  assert.ok(!deduped.includes("e1"), "EvidenceLine repeating its TextBlock is dropped with its reference");
  assert.ok(deduped.includes("e2") && deduped.includes("[t1, t2, e2]"), "distinct evidence kept, child list intact");
  const nearDuped = cleanOpenUiLang([
    'root = Screen("ASK", "Career", [v, e1, t1, e2])',
    'v = VerdictCard("VERDICT", "Tan Lang in the Career Palace says do not leap for novelty alone.", "note")',
    'e1 = EvidenceLine("Career Palace at noon: Tan Lang, Prosperous brightness.")',
    't1 = TextBlock("Work moves better through people than through waiting.")',
    'e2 = EvidenceLine("Travel Palace: Lian Zhen, Level brightness.")',
  ].join("\n"));
  assert.ok(!nearDuped.includes("e1"), "EvidenceLine near-repeating the verdict placement is dropped");
  assert.ok(nearDuped.includes("e2") && nearDuped.includes("[v, t1, e2]"), "evidence adding a new placement is kept");
  // Nebius emits one root statement with inline components; duplicates there
  // must drop too (live Ask 2026-12-19 showed every EvidenceLine twice).
  const inlineDuped = cleanOpenUiLang(
    'root = Screen("ASK", "Career", [VerdictCard("VERDICT", "Tan Lang in Career Palace sets the terms.", "note"), EvidenceLine("Career Palace at noon: Tan Lang, Temple brightness."), EvidenceLine("Career Palace at noon: Tan Lang, Temple brightness."), TextBlock("Travel opens doors."), EvidenceLine("Travel Palace: Lian Zhen, Level brightness."), EvidenceLine("Travel Palace: Lian Zhen, Level brightness.")])',
  );
  assert.equal((inlineDuped.match(/Career Palace at noon/g) ?? []).length, 0, "inline evidence near-repeating the verdict drops, both copies");
  assert.equal((inlineDuped.match(/Travel Palace: Lian Zhen/g) ?? []).length, 1, "inline duplicate evidence keeps exactly one copy");
  assert.ok(!/,\s*,|\[,|,\]/.test(inlineDuped), "inline removal leaves no dangling commas");
  // Single-chart Ask inventing a self-vs-self matrix (QA 2026-12-19: empty
  // "You / You" block, 1 parse error) drops the matrix, keeps the answer.
  const selfMatrix = cleanOpenUiLang([
    'root = Screen("ASK", "Career focus 2026", [v, m, t1])',
    'v = VerdictCard("VERDICT", "Career sets the terms.", "note")',
    'm = CompatibilityMatrix("Five areas", "You", "You", [r1])',
    't1 = TextBlock("Travel opens doors.")',
  ].join("\n"));
  assert.ok(!selfMatrix.includes("CompatibilityMatrix") && isValidLang(selfMatrix), "self-vs-self matrix dropped, answer stays valid");
  assert.equal(isValidLang('root = Screen("A", "B", [t1])\nt1 = RankedContacts("x", [missing])'), false, "undefined child reference rejected for local fallback");
  assert.ok(composeLang("chart", chart, "").includes("EXAMPLE CHART"), "example chart kicker does not claim your chart");
  const repaired = repairBrokenLang([
    'root = Screen("ASK", "Career", [v, r, t])',
    'v = VerdictCard("V", "text", "note")',
    'r = RankedContacts("Favoured allies", [r1])',
    'r1 = RankedRow("one", "Ally")',
    't = TextBlock("hello")',
  ].join("\n"), (candidate) => parser.parse(candidate).meta.errors.map((e) => e.statementId).filter((id): id is string => Boolean(id)));
  assert.ok(!repaired.includes("RankedContacts") && !repaired.includes("RankedRow"), "malformed row and its emptied container drop");
  assert.deepEqual(parser.parse(repaired).meta.errors, [], "repaired Lang parses clean");
  const limiter = new AskRateLimiter(2);
  assert.ok(limiter.allow("1.2.3.4", 0) && limiter.allow("1.2.3.4", 1000), "under limit allowed");
  assert.equal(limiter.allow("1.2.3.4", 2000), false, "over limit blocked");
  assert.ok(limiter.allow("1.2.3.4", 61000), "window resets after a minute");
  console.log("Ask provider ok: gateway default, nebius/mistral env, Lang cleaning, per-IP rate limit");
  // Share card: facts extracted from on-screen Lang, nothing invented.
  const card = extractShareCard(composeLang("chart", chart, ""));
  assert.equal(card.name, "Example chart", "card carries chart name");
  assert.ok(card.bureau.includes("Bureau"), "card carries bureau");
  assert.ok(card.lifeStar.length > 3 && !card.lifeStar.startsWith("Life Palace open"), "card carries computed Life Palace stars");
  assert.ok(card.evidence.startsWith("Life Palace"), "card evidence is the Life Palace line");
  assert.ok(card.verdict.length > 20, "card verdict from reading text");
  assert.equal(card.url, "purple-star-openui.vercel.app");
  const loveCard = extractShareCard(composeLang("love", chart, ""));
  assert.ok(loveCard.verdict.length > 10, "love screen verdict card feeds share card");
  assert.deepEqual(wrapText("one two three four", 7), ["one two", "three", "four"]);
  console.log(`share card ok: Life stars "${card.lifeStar}", verdict ${card.verdict.length} chars`);
  asyncTestsPassed = true;
  console.log("ALL TESTS PASS");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
process.on("beforeExit", () => {
  if (!asyncTestsPassed && process.exitCode !== 1) {
    console.error("Async fixtures exited before completion");
    process.exitCode = 1;
  }
});
