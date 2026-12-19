// OpenUI Lang composition.
//
// Two adapters emit the same language into the same Renderer:
// 1. Local adapter (default, no key): deterministic composition from computed
//    chart facts. This keeps the demo alive with zero spend and zero signup.
// 2. Gateway adapter (THESYS_API_KEY set): the model receives the library
//    system prompt plus the computed facts and writes the Lang itself.
//    See src/app/api/answer/route.ts. Facts stay engine-computed either way.
import type { ChartFact, PalaceFact } from "./chart";
import { GRID_ORDER, evidenceLine, palaceByName } from "./chart";
import { DOUBLE_HOURS } from "./double-hours";
import { readPalace, loveAnswer, compatAnswer, customQuestionAnswer, customQuestionTopic, questionYear, yearForecast } from "./reading";

const q = (s: string) => JSON.stringify(s);

class Lang {
  lines: string[] = [];
  n = 0;
  add(expr: string): string {
    const id = `n${this.n++}`;
    this.lines.push(`${id} = ${expr}`);
    return id;
  }
  screen(kicker: string, title: string, children: string[]): string {
    const root = `root = Screen(${q(kicker)}, ${q(title)}, [${children.join(", ")}])`;
    return [root, ...this.lines].join("\n") + "\n";
  }
}

function starChips(lang: Lang, p: PalaceFact): string {
  const shown = [...p.major, ...p.stars.filter((s) => s.type !== "major")].slice(0, 6);
  const ids = shown.map((s) =>
    lang.add(`StarChip(${q(s.name)}, ${q(s.zh)}, ${q(s.brightness)}, ${q(s.siHua)}, ${q(s.type)})`),
  );
  return `[${ids.join(", ")}]`;
}

function grid(lang: Lang, chart: ChartFact): string {
  const signedMinutes = (value: number) => {
    const rounded = Math.round(value);
    return `${rounded > 0 ? "+" : ""}${rounded}`;
  };
  const correction = `True solar correction ${signedMinutes(chart.totalCorrectionMinutes)}m, longitude ${signedMinutes(chart.longitudeCorrectionMinutes)}m and equation of time ${signedMinutes(chart.equationOfTimeMinutes)}m.`;
  const previewLabel = DOUBLE_HOURS.find((block) => block.hour === chart.doubleHour)?.label ?? DOUBLE_HOURS[6].label;
  const centre = lang.add(
    `CentreCell(${q(chart.name)}, ${q(chart.birthLine)}, ${q(`${chart.bureau} ${chart.bureauZh}`)}, ${q(chart.lunarLine)}, ${q(
      chart.timeKnown
        ? `Life Master ${chart.lifeMaster}. Body Master ${chart.bodyMaster}. Four pillars ${chart.fourPillars.join(" ")}. ${correction} Tap any palace.`
        : `Birth time unknown. ${previewLabel} is a provisional preview, so palace and star placements can change with the birth double-hour. ${correction} Tap any palace.`,
    )})`,
  );
  const byBranch = new Map(chart.palaces.map((p) => [p.branch, p]));
  const cellIds = GRID_ORDER.filter((b): b is number => b !== null).map((branch) => {
    const p = byBranch.get(branch)!;
    const tag = p.isLife ? "Life · open" : p.isCurrentDecade ? "current decade" : "open · free";
    return lang.add(
      `PalaceCell(${q(p.name)}, ${q(p.zh)}, ${q(p.branchZh)}, ${q(p.daXianAge ? `ages ${p.daXianAge[0]}-${p.daXianAge[1]}` : "")}, ${q(tag)}, ${starChips(lang, p)})`,
    );
  });
  return lang.add(`PalaceGrid(${centre}, [${cellIds.join(", ")}])`);
}

function hourScrubber(lang: Lang, chart: ChartFact): string {
  const blocks = DOUBLE_HOURS.map((block) =>
    lang.add(`HourBlock(${q(block.label)}, ${block.hour}, ${q(block.hour === chart.doubleHour ? "yes" : "")})`),
  );
  const life = chart.palaces.find((palace) => palace.isLife);
  if (!life) throw new Error("Life Palace missing from computed chart");
  const spouse = palaceByName(chart, "Spouse");
  const selected = DOUBLE_HOURS.find((block) => block.hour === chart.doubleHour)?.label ?? "No block chosen yet. Noon preview shown below.";
  return lang.add(
    `HourScrubber(${q("Double-Hour Scrubber")}, ${q("Birth time unknown. Each block computes a provisional preview until a birth time is confirmed.")}, ${q(selected)}, ${q(evidenceLine(life))}, ${q(evidenceLine(spouse))}, [${blocks.join(", ")}])`,
  );
}

function paywall(lang: Lang): string {
  const rows = [
    ["01", "Love Reading", "A written love report from this chart: who you choose, who lasts, first 90 days, conflict and repair, partnership timing.", "$19", "Buy on Whop", "buy-love"],
    ["02", "Compatibility Report", "A written report for two charts: ranked contacts with evidence, money and home fit, five years of pair timing, exercises.", "$29", "Buy on Whop", "buy-compat"],
    ["03", "Purple Star Pass", "The complete report, about 108 pages: every palace with decade and annual timing together, plus saved people.", "$14.99/mo", "Start on Whop", "buy-pass"],
  ].map((r) => lang.add(`LedgerRow(${r.map(q).join(", ")})`));
  return lang.add(
    `PaywallLedger(${q("Paid readings")}, ${q("One-time readings never start a subscription. The Pass renews monthly and cancels in two taps, keeping access to the end of the paid month. Checkout runs on Whop. Traditional reading for reflection and entertainment, not medical, financial or guaranteed advice.")}, [${rows.join(", ")}])`,
  );
}

export type Intent = "chart" | "palace" | "month" | "decade" | "today" | "love" | "compat" | "timing" | "paywall" | "ask";

export function composeLang(intent: Intent, chart: ChartFact, arg: string, other?: ChartFact): string {
  const lang = new Lang();
  const year = chart.targetYear;
  if (intent === "chart") {
    const g = grid(lang, chart);
    const life = readPalace(chart, "Life");
    const ev = lang.add(`EvidenceLine(${q(life.evidence)})`);
    const paras = life.paragraphs.slice(0, 2).map((t) => lang.add(`TextBlock(${q(t)})`));
    const children = [g];
    if (!chart.timeKnown) children.push(hourScrubber(lang, chart));
    children.push(ev, ...paras);
    if (chart.patterns.length) {
      const patternText = chart.patterns.map((pattern) =>
        `${pattern.nameEn} ${pattern.name} (${pattern.level}, ${pattern.palaces.join(", ")} Palace): ${pattern.meaningEn} Classical source text: ${pattern.descriptionZh} Required: ${pattern.required.join("; ") || "classical conditions met"}.${pattern.bonus.length ? ` Supporting: ${pattern.bonus.join("; ")}.` : ""}${pattern.breaking.length ? ` Breaking signs: ${pattern.breaking.join("; ")}.` : ""} Source: ${pattern.source || "classical pattern tables"}.`,
      ).join("\n\n");
      children.push(lang.add(`TextBlock(${q(`Classical patterns detected by strict conditions, ${chart.patterns.length}:\n\n${patternText}`)})`));
      children.push(lang.add(`EvidenceLine(${q(`Pattern detection: Renhuai123/ziwei-doushu strict classical tables (ding-gui, ding-fu, ding-pin) plus named patterns, MIT. Conditions shown are the detector's own required, supporting and breaking checks.`)})`));
    }
    if (chart.currentDingZa.length) {
      const dingZaText = chart.currentDingZa.map((hit) =>
        `${hit.name} (${hit.unit}, ages ${hit.startAge}-${hit.endAge}, ${hit.palace} Palace, status ${hit.status}): ${hit.note}. ${hit.detail}`,
      ).join("\n\n");
      children.push(lang.add(`TextBlock(${q(`Current-period miscellaneous patterns (ding-za):\n\n${dingZaText}`)})`));
    }
    return lang.screen(chart.name === "Example chart" ? "EXAMPLE CHART · COMPUTED, NOT SAMPLED" : "YOUR CHART · COMPUTED, NOT SAMPLED", `${chart.name}, twelve palaces`, children);
  }
  if (intent === "palace") {
    const r = readPalace(chart, chart.palaces.find((p) => p.name.toLowerCase() === (arg || "Life").replace(/ palace$/i, "").trim().toLowerCase())?.name ?? "Life");
    const ev = lang.add(`EvidenceLine(${q(r.evidence)})`);
    const paras = r.paragraphs.map((t) => lang.add(`TextBlock(${q(t)})`));
    const kids = [ev, ...paras];
    if (r.boundary) kids.push(lang.add(`BoundaryNote(${q(r.boundary)})`));
    kids.push(paywall(lang));
    return lang.screen("PALACE READING", r.title, kids);
  }
  if (intent === "month") {
    // Model-written MonthCells vary the label ("Dec 2026", "2026-12",
    // "December"). Match on month name or number, never throw on a tap.
    const names = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    const lower = arg.toLowerCase();
    const byName = names.findIndex((n) => lower.includes(n));
    const nums = lower.match(/\d+/g)?.map(Number) ?? [];
    const byNumber = nums.find((n) => n >= 1 && n <= 12);
    const monthIndex = byName >= 0 ? byName : byNumber ? byNumber - 1 : Number(chart.targetDate.slice(5, 7)) - 1;
    const month = chart.monthlyHoroscopes[monthIndex] ?? chart.monthlyHoroscopes[0];
    const palace = palaceByName(chart, month.palace);
    const transformations = month.transformations.map((transformation) =>
      lang.add(`TransformationCell(${q(transformation.key)}, ${q(transformation.star)}, ${q(transformation.zh)}, ${q(transformation.meaning)})`),
    );
    const detail = lang.add(
      `MonthlyBreakdown(${q(month.monthLabel)}, ${q(month.targetDate)}, ${q(month.lunarDate)}, ${q(month.focus)}, ${q(month.transitPalace)}, ${q(month.stemBranch)}, ${q(month.action)}, ${starChips(lang, palace)}, [${transformations.join(", ")}])`,
    );
    // month.evidence already ends with the palace evidence line; a second
    // EvidenceLine repeated that sentence verbatim (QA 2026-12-19).
    const transitEvidence = lang.add(`EvidenceLine(${q(month.evidence)})`);
    return lang.screen("MONTHLY TRANSIT · COMPUTED", `${month.monthLabel}, ${palace.name} Palace`, [detail, transitEvidence]);
  }
  if (intent === "decade") {
    // Model-written DecadeRows emit "35 - 44", local rows "ages 35-44".
    // Match on the first age number in the label, never throw on a tap.
    const firstAge = Number(arg.match(/\d+/)?.[0]);
    const decade =
      chart.decades.find((entry) => entry.startAge === firstAge) ??
      chart.decades.find((entry) => firstAge >= entry.startAge && firstAge <= entry.endAge) ??
      chart.decades.find((entry) => entry.current) ??
      chart.decades[0];
    const palace = palaceByName(chart, decade.palace);
    const ages = `ages ${decade.startAge}-${decade.endAge}`;
    const detail = lang.add(
      `DecadeBreakdown(${q(ages)}, ${q(`${palace.name} Palace ${palace.zh}`)}, ${q(palace.branchZh)}, ${q(decade.current ? "yes" : "")}, ${starChips(lang, palace)})`,
    );
    const decadeEvidence = lang.add(`EvidenceLine(${q(`Ages ${decade.startAge}-${decade.endAge} activate the ${palace.name} Palace ${palace.zh} at ${palace.branchZh}. ${decade.current ? `Current age ${chart.age} sits inside this decade.` : `Current age ${chart.age} sits outside this decade.`}`)})`);
    const palaceEvidence = lang.add(`EvidenceLine(${q(evidenceLine(palace))})`);
    const reading = readPalace(chart, decade.palace).paragraphs.slice(0, 2).map((text) => lang.add(`TextBlock(${q(text)})`));
    return lang.screen("DECADE PALACE · COMPUTED", `Ages ${decade.startAge} to ${decade.endAge}, ${palace.name} Palace`, [detail, decadeEvidence, palaceEvidence, ...reading]);
  }
  if (intent === "today") {
    const a = chart.dailyAlmanac;
    const palaceLabel = (scope: typeof a.daily) => `${scope.palace} Palace ${scope.palaceZh} at ${scope.branchZh}`;
    const transitLabel = (scope: typeof a.daily) => `${scope.transitPalace} Palace · ${scope.stemBranch}`;
    const transformations = a.transformations.map((t) =>
      lang.add(`TransformationCell(${q(t.key)}, ${q(t.star)}, ${q(t.zh)}, ${q(t.meaning)})`),
    );
    const almanac = lang.add(
      `DailyAlmanac(${q(a.targetDate)}, ${q(a.solarDate)}, ${q(a.lunarDate)}, ${q(a.lunarLine)}, ${q(palaceLabel(a.daily))}, ${q(palaceLabel(a.monthly))}, ${q(palaceLabel(a.yearly))}, ${q(transitLabel(a.daily))}, ${q(transitLabel(a.monthly))}, ${q(transitLabel(a.yearly))}, [${transformations.join(", ")}])`,
    );
    const days = a.strip.map((day) =>
      lang.add(`DailyCell(${q(day.date)}, ${q(day.weekday)}, ${q(day.lunarLine)}, ${q(`${day.palace} Palace ${day.palaceZh}`)}, ${q(`${day.stemBranch} · ${day.branchZh}`)}, ${q(day.current ? "yes" : "")})`),
    );
    const strip = lang.add(`DailyStrip(${q("Seven daily palaces")}, [${days.join(", ")}])`);
    const evidence = a.evidence.map((line) => lang.add(`EvidenceLine(${q(line)})`));
    return lang.screen("TODAY'S ALMANAC · COMPUTED TRANSITS", `Today, ${a.solarDate}`, [almanac, strip, ...evidence]);
  }
  if (intent === "love") {
    const a = loveAnswer(chart, year);
    const v = lang.add(`VerdictCard(${q("LOVE VERDICT · SPOUSE PALACE")}, ${q(a.verdict)}, ${q("Traditional reading for reflection and entertainment. Evidence below, computed from the birth inputs.")})`);
    const evs = a.evidence.map((e) => lang.add(`EvidenceLine(${q(e)})`));
    const rows = a.ranked.map((r) => lang.add(`RankedRow(${r.rank}, ${q(r.contact)}, ${q(r.why)})`));
    const ranked = lang.add(`RankedContacts(${q("Contacts that carry the weight, ranked")}, [${rows.join(", ")}])`);
    const months = a.months.map((m) => lang.add(`MonthCell(${q(m.month)}, ${q(m.focus)}, ${q(m.action)}, ${q(m.transit)}, ${q(m.evidence)})`));
    const cal = lang.add(`TimingCalendar(${q(`Love timing, ${year} month by month`)}, [${months.join(", ")}])`);
    const bound = lang.add(`BoundaryNote(${q("That is the full free love answer: verdict, ranked contacts, and the twelve-month calendar. Max holds the complete 108-page report.")})`);
    return lang.screen("LOVE QUESTION", "Who lasts, and when", [v, ...evs, ranked, cal, bound]);
  }
  if (intent === "compat" && other) {
    const c = compatAnswer(chart, other);
    const v = lang.add(`VerdictCard(${q(`COMPATIBILITY · ${chart.name} × ${other.name}`)}, ${q(c.verdict)}, ${q(c.scoreLine)})`);
    const rows = c.rows.map((r) => lang.add(`MatrixRow(${q(r.area)}, ${q(r.a)}, ${q(r.b)}, ${q(r.read)})`));
    const matrix = lang.add(`CompatibilityMatrix(${q("Five areas, both charts")}, ${q(chart.name)}, ${q(other.name)}, [${rows.join(", ")}])`);
    const evs = c.evidence.map((e) => lang.add(`EvidenceLine(${q(e)})`));
    const bound = lang.add(`BoundaryNote(${q("That is the full free compatibility answer across five areas, inputs shown. Max holds the complete 108-page report for both charts.")})`);
    return lang.screen("COMPATIBILITY", `${chart.name} and ${other.name}`, [v, matrix, ...evs, bound]);
  }
  if (intent === "timing") {
    const current = chart.decades.find((d) => d.current);
    const v = lang.add(`VerdictCard(${q("TIMING · DECADE IN CHARGE")}, ${q(current ? `Ages ${current.startAge} to ${current.endAge} run through the ${current.palace} Palace.` : "Decade timing below.")}, ${q(`Age now ${chart.age} by the traditional count. Traditional reading for reflection and entertainment.`)})`);
    const rows = chart.decades.map((d) =>
      lang.add(`DecadeRow(${q(`ages ${d.startAge}-${d.endAge}`)}, ${q(d.palace)}, ${q(d.zh)}, ${q(d.current ? "yes" : "")})`),
    );
    const tl = lang.add(`DecadeTimeline(${q("Decade by decade. Tap one to open its palace.")}, [${rows.join(", ")}])`);
    const months = chart.monthlyHoroscopes.map((m) => {
      const transit = `${m.stemBranch} · ${m.transformations.map((t) => `${t.key} ${t.star}`).join(" · ")}`;
      return lang.add(`MonthCell(${q(m.monthLabel)}, ${q(m.focus)}, ${q(m.action)}, ${q(transit)}, ${q(m.evidence)})`);
    });
    const cal = lang.add(`TimingCalendar(${q(`${year}, twelve computed monthly palaces`)}, [${months.join(", ")}])`);
    // Each MonthCell already shows its evidence; a trailing EvidenceLine for
    // the current month repeated that cell's line after the list.
    return lang.screen("TIMING QUESTION", "When things turn", [v, tl, cal]);
  }
  if (intent === "ask") {
    const askedYear = questionYear(arg);
    if (askedYear && chart.targetYear === askedYear && chart.monthlyHoroscopes.length === 12) {
      const f = yearForecast(chart, askedYear, customQuestionTopic(arg));
      const topicLabel = f.topic === "general" || f.topic === "timing" ? "" : `${f.topic.toUpperCase()} `;
      const verdict = lang.add(`VerdictCard(${q(`${askedYear} ${topicLabel}FORECAST · YOUR QUESTION: ${arg.trim()}`)}, ${q(f.verdict.text)}, ${q("Computed from the topic palace, yearly transformations landing on its stars, the decade covering this year, and all twelve monthly transits. Traditional reading for reflection and entertainment.")})`);
      const children = [verdict, lang.add(`EvidenceLine(${q(f.verdict.evidence)})`)];
      for (const claim of f.claims) {
        children.push(lang.add(`TextBlock(${q(claim.text)})`));
        children.push(lang.add(`EvidenceLine(${q(claim.evidence)})`));
      }
      const rows = f.rankedMonths.map((r) => lang.add(`RankedRow(${r.rank}, ${q(r.month)}, ${q(r.why)})`));
      if (f.cautionMonth) rows.push(lang.add(`RankedRow(${rows.length + 1}, ${q(`Caution: ${f.cautionMonth.month}`)}, ${q(f.cautionMonth.why)})`));
      children.push(lang.add(`RankedContacts(${q(f.topic === "general" || f.topic === "timing" ? `Strongest months of ${askedYear}, ranked by computed transits` : `Strongest ${f.topic} months of ${askedYear}, ranked by topic palace and its star transformations`)}, [${rows.join(", ")}])`));
      const months = chart.monthlyHoroscopes.map((m) => {
        const transit = `${m.stemBranch} · ${m.transformations.map((t) => `${t.key} ${t.star}`).join(" · ")}`;
        return lang.add(`MonthCell(${q(m.monthLabel)}, ${q(m.focus)}, ${q(m.action)}, ${q(transit)}, ${q(m.evidence)})`);
      });
      children.push(lang.add(`TimingCalendar(${q(`${askedYear}, twelve computed monthly palaces`)}, [${months.join(", ")}])`));
      children.push(lang.add(`BoundaryNote(${q("That is the full free year: yearly transit, decade, ranked months, and the twelve-month calendar. The Pass adds every palace in depth, the complete 108-page report, and timing for saved people. $14.99 a month on Whop at launch.")})`));
      return lang.screen(`ASK YOUR CHART · ${askedYear} ${topicLabel}FORECAST`, f.topic === "general" || f.topic === "timing" ? `${askedYear}, month by month` : `${askedYear} ${f.topic}, month by month`, children);
    }
    const answer = customQuestionAnswer(chart, arg);
    const verdict = lang.add(`VerdictCard(${q(`YOUR QUESTION · ${answer.question}`)}, ${q(answer.verdict.text)}, ${q("Each reading paragraph has its computed placement beneath it. Traditional reading for reflection and entertainment.")})`);
    const verdictEvidence = lang.add(`EvidenceLine(${q(answer.verdict.evidence)})`);
    const children = [verdict, verdictEvidence];
    for (const claim of answer.claims) {
      children.push(lang.add(`TextBlock(${q(claim.text)})`));
      children.push(lang.add(`EvidenceLine(${q(claim.evidence)})`));
    }
    return lang.screen(`ASK YOUR CHART · ${answer.topic.toUpperCase()}`, answer.title, children);
  }
  const pw = paywall(lang);
  const intro = lang.add(`TextBlock(${q("Everything in this app is substantive and free: every palace, love, timing, and Ask. Paid rows below are only the complete report and saved-people depth. Prices sit in the buttons. Nothing charges here.")})`);
  return lang.screen("PAID READINGS", "What the money buys", [intro, pw]);
}
