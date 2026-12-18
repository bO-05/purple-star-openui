// Free-tier reading text, built from computed placements only.
// Every paragraph names its palace, star, brightness or transformation first,
// then says how it tends to show up in ordinary life. Free tier is
// substantive: every palace, love, timing and Ask answer in full here.
// Max holds only the complete 108-page report.
import type { ChartFact, PalaceFact, StarFact } from "./chart";
import { palaceByName, evidenceLine } from "./chart";

// One line per major star: what it does, in scenes. Used with the palace it sits in.
const STAR_SCENE: Record<string, string> = {
  "Zi Wei": "takes the chair at the table without being asked, and people let it happen",
  "Tian Ji": "re-plans the route while everyone else is still reading the map",
  "Tai Yang": "does the visible work and expects the room to notice",
  "Wu Qu": "asks what it costs, what it returns, and when",
  "Tian Tong": "keeps the mood in the room workable, often at personal expense",
  "Lian Zhen": "holds a line on principle long after the argument stopped being useful",
  "Tian Fu": "builds reserves first and spends from the surplus",
  "Tai Yin": "notices who went quiet at dinner and checks on them later",
  "Tan Lang": "walks toward the liveliest person in the room",
  "Ju Men": "asks the question everyone else was avoiding",
  "Tian Xiang": "reads the rules of the room before speaking in it",
  "Tian Liang": "gets called when something has already gone wrong",
  "Qi Sha": "would rather break a stale arrangement than maintain it",
  "Po Jun": "starts over in public and lets people watch",
};

const BRIGHTNESS_NOTE: Record<string, string> = {
  Temple: "At Temple brightness the star runs at full strength, so this pattern shows up early and often.",
  Prosperous: "At Prosperous brightness the pattern is strong and usually easy for other people to read.",
  Favoured: "At Favoured brightness the pattern works when the setting suits it.",
  Beneficial: "At Beneficial brightness the pattern helps in small, steady ways.",
  Level: "At Level brightness the pattern depends on the company it keeps in the palace.",
  Weak: "At Weak brightness the pattern takes effort and shows up late.",
  Idle: "At Idle brightness the pattern mostly rests until a decade or a year wakes it.",
  Fallen: "At Fallen brightness the pattern misfires first and teaches second. People with this placement usually learn it the expensive way, then handle it well.",
  Grounded: "At Grounded brightness the pattern is quiet and practical.",
};

const SIHUA_NOTE: Record<string, string> = {
  "Hua Lu": "Hua Lu sits on it, so appetite and flow gather here. This area gets fed first.",
  "Hua Quan": "Hua Quan sits on it, so control gathers here. This is where the person pushes.",
  "Hua Ke": "Hua Ke sits on it, so reputation gathers here. Other people hear about this part.",
  "Hua Ji": "Hua Ji sits on it, so friction gathers here. This topic gets revisited more than it deserves.",
};

function starParagraph(palace: PalaceFact, star: StarFact): string {
  const scene = STAR_SCENE[star.name] ?? "sets the tone for this palace";
  const parts = [
    `${star.name} ${star.zh} sits in the ${palace.name} Palace, which covers ${palace.area}. In ordinary life this person ${scene}.`,
  ];
  if (star.brightness && BRIGHTNESS_NOTE[star.brightness]) parts.push(BRIGHTNESS_NOTE[star.brightness]);
  if (star.siHua && SIHUA_NOTE[star.siHua]) parts.push(SIHUA_NOTE[star.siHua]);
  return parts.join(" ");
}

export interface PalaceReading {
  title: string;
  evidence: string;
  paragraphs: string[];
  boundary: string; // empty when the palace is fully open in the free tier
}

export function readPalace(chart: ChartFact, palaceName: string): PalaceReading {
  const p = palaceByName(chart, palaceName);
  const paragraphs: string[] = [];
  if (p.major.length === 0) {
    paragraphs.push(
      `The ${p.name} Palace holds no major star, so it borrows the stars of the ${p.borrowedFrom} Palace across the chart. Readings for ${p.area} therefore swing with that opposite palace. People with an empty palace here often describe this part of life as borrowed weather. It changes with the people around them.`,
    );
  } else {
    for (const s of p.major) paragraphs.push(starParagraph(p, s));
  }
  const helpers = p.stars.filter((s) => s.type === "lucky");
  const sha = p.stars.filter((s) => s.type === "sha");
  if (helpers.length) {
    paragraphs.push(
      `Supporting stars here: ${helpers.map((s) => `${s.name} ${s.zh}`).join(", ")}. They soften the palace and usually mean help arrives through people rather than luck.`,
    );
  }
  if (sha.length) {
    paragraphs.push(
      `Harder stars here: ${sha.map((s) => `${s.name} ${s.zh}`).join(", ")}. They add friction and speed. The palace works, and it costs more effort than the same palace in a calmer chart.`,
    );
  }
  if (p.daXianAge) {
    paragraphs.push(
      `This palace runs the decade from age ${p.daXianAge[0]} to ${p.daXianAge[1]}. ${p.isCurrentDecade ? "That decade is the current one, so this palace is loud right now." : "Outside those years it stays in the background."}`,
    );
  }

  const boundary = palaceName === "Spouse"
    ? "That is the Spouse Palace in full, free. Max holds the complete 108-page report, every palace with decade and annual timing together."
    : `That is the ${p.name} Palace in full, free. Max holds the complete 108-page report, every palace with decade and annual timing together.`;
  return {
    title: `${p.name} Palace ${p.zh}`,
    evidence: evidenceLine(p),
    paragraphs,
    boundary,
  };
}

export interface LoveAnswer {
  verdict: string;
  evidence: string[];
  ranked: { rank: number; contact: string; why: string }[];
  months: { month: string; focus: string; action: string; transit: string; evidence: string }[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function loveAnswer(chart: ChartFact, year: number): LoveAnswer {
  const spouse = palaceByName(chart, "Spouse");
  const life = palaceByName(chart, "Life");
  const fortune = palaceByName(chart, "Fortune");
  const travel = palaceByName(chart, "Travel");
  const spouseStar = spouse.major[0];
  const lifeStar = life.major[0];
  const verdict = spouseStar
    ? `${spouseStar.name} in the Spouse Palace sets the terms. ${lifeStar ? `${lifeStar.name} in the Life Palace decides how fast trust moves.` : ""}`.trim()
    : "An empty Spouse Palace borrows its terms from the Career Palace across the chart. Work settings decide who this person meets.";
  const axis = [spouse, life, fortune, travel];
  const ranked = axis.flatMap((p) =>
    p.major.map((s) => ({
      contact: `${s.name} ${s.zh} in ${p.name}`,
      why: `${s.brightness || "Level"} brightness${s.siHua ? `, ${s.siHua}` : ""}. ${STAR_SCENE[s.name] ? `This person ${STAR_SCENE[s.name]}.` : ""}`,
      weight: (s.brightness === "Temple" || s.brightness === "Prosperous" ? 2 : 1) + (s.siHua ? 2 : 0) + (p.name === "Spouse" ? 3 : 0),
    })),
  ).sort((a, b) => b.weight - a.weight).slice(0, 5)
    .map((r, i) => ({ rank: i + 1, contact: r.contact, why: r.why }));
  // Love months are the same computed monthly transits Timing shows.
  // (QA 2026-12-18: a decade-palace rotation here disagreed with Timing
  // on all twelve months for the sample chart.)
  const computed = chart.monthlyHoroscopes.filter((m) => m.year === year);
  const months = computed.length === 12
    ? computed.map((m) => {
        const p = palaceByName(chart, m.palace);
        return {
          month: m.monthLabel,
          focus: m.focus,
          action: m.palace === "Spouse"
            ? "Say the plain thing early. This month rewards direct answers."
            : m.palace === "Fortune"
              ? "Rest before deciding. Tired readings of a partner are usually wrong."
              : `Watch ${p.area}. Events there spill into the relationship this month.`,
          transit: `${m.stemBranch} · ${m.transformations.map((t) => `${t.key} ${t.star}`).join(" · ")}`,
          evidence: m.evidence,
        };
      })
    : MONTHS.map((m, i) => {
        const start = chart.palaces.findIndex((p) => p.isCurrentDecade);
        const p = chart.palaces[(start + i) % 12];
        return {
          month: `${m} ${year}`,
          focus: `${p.name} Palace ${p.zh}`,
          action: `Watch ${p.area}. Events there spill into the relationship this month.`,
          transit: "",
          evidence: "",
        };
      });
  return {
    verdict,
    evidence: [evidenceLine(spouse), evidenceLine(life), evidenceLine(fortune)],
    ranked,
    months,
  };
}

export interface CompatAnswer {
  verdict: string;
  scoreLine: string;
  rows: { area: string; a: string; b: string; read: string }[];
  evidence: string[];
}

function majorNames(p: PalaceFact): string {
  return p.major.length ? p.major.map((s) => `${s.name} ${s.zh}`).join(" + ") : `empty, borrows ${p.borrowedFrom}`;
}

export function compatAnswer(a: ChartFact, b: ChartFact): CompatAnswer {
  const areas = ["Life", "Spouse", "Fortune", "Wealth", "Career"];
  let points = 0;
  const inputs: string[] = [];
  const rows = areas.map((area) => {
    const pa = palaceByName(a, area);
    const pb = palaceByName(b, area);
    const shared = pa.major.filter((s) => pb.major.some((t) => t.zh === s.zh));
    if (shared.length) {
      points += 2;
      inputs.push(`${area}: both hold ${shared.map((s) => s.name).join(", ")} (+2)`);
    }
    const aJi = pa.stars.some((s) => s.siHua === "Hua Ji");
    const bJi = pb.stars.some((s) => s.siHua === "Hua Ji");
    if (aJi && bJi) {
      points -= 1;
      inputs.push(`${area}: Hua Ji on both sides (-1)`);
    }
    const read = shared.length
      ? `Both charts put ${shared.map((s) => s.name).join(" and ")} here, so this area runs on shared instincts.`
      : `${a.name} runs this area through ${majorNames(pa)}. ${b.name} runs it through ${majorNames(pb)}. Expect translation work, and expect it to be learnable.`;
    return { area, a: majorNames(pa), b: majorNames(pb), read };
  });
  // Cross check: does A's spouse star appear in B's Life palace, and back?
  const aSpouse = palaceByName(a, "Spouse").major;
  const bLife = palaceByName(b, "Life").major;
  const bSpouse = palaceByName(b, "Spouse").major;
  const aLife = palaceByName(a, "Life").major;
  if (aSpouse.some((s) => bLife.some((t) => t.zh === s.zh))) {
    points += 3;
    inputs.push(`${a.name}'s Spouse star sits in ${b.name}'s Life Palace (+3)`);
  }
  if (bSpouse.some((s) => aLife.some((t) => t.zh === s.zh))) {
    points += 3;
    inputs.push(`${b.name}'s Spouse star sits in ${a.name}'s Life Palace (+3)`);
  }
  const verdict =
    points >= 6
      ? "Strong fit on the placements that carry weight. The work sits in the areas where the two charts speak different languages."
      : points >= 2
        ? "Workable fit with named friction. The rows below show where translation is needed and where it is not."
        : "Thin overlap on the heavy placements. This pairing runs on effort and timing more than instinct.";
  return {
    verdict,
    scoreLine: `Fit points ${points}, from these inputs only: ${inputs.length ? inputs.join("; ") : "no shared major stars in the five areas checked, no spouse-to-life matches"}. Max holds the complete report for both charts.`,
    rows,
    evidence: [evidenceLine(palaceByName(a, "Spouse")), evidenceLine(palaceByName(b, "Spouse"))],
  };
}
export type CustomQuestionTopic = "career" | "wealth" | "love" | "timing" | "health" | "general";

export interface GroundedClaim {
  text: string;
  evidence: string;
}

export interface CustomQuestionAnswer {
  topic: CustomQuestionTopic;
  title: string;
  question: string;
  verdict: GroundedClaim;
  claims: GroundedClaim[];
}

const CUSTOM_TOPIC_TITLES: Record<CustomQuestionTopic, string> = {
  career: "Career direction, grounded in your chart",
  wealth: "Where wealth builds",
  love: "The pattern your relationships repeat",
  timing: "What this period activates",
  health: "Energy and recovery in your chart",
  general: "Your chart, through this question",
};

function customQuestionTopic(question: string): CustomQuestionTopic {
  if (/\b(career|job|work|workplace|promotion|boss|business|profession|role)\b/i.test(question)) return "career";
  if (/\b(wealth|money|income|finance|finances|financial|savings?|invest(?:ing|ment)?|rich)\b/i.test(question)) return "wealth";
  if (/\b(love|relationship|partner|romance|romantic|marriage|spouse|dating|patterns?|repeat(?:ing|s)?)\b/i.test(question)) return "love";
  if (/\b(health|energy|stress|body|sleep|recovery|recover)\b/i.test(question)) return "health";
  if (/\b(when|timing|month|year|decade|turns?|period|soon)\b/i.test(question)) return "timing";
  return "general";
}

function groundedClaim(
  chart: ChartFact,
  palaceName: string,
  focus: string,
  action: string,
  transitEvidence?: string,
): GroundedClaim {
  const requested = palaceByName(chart, palaceName);
  const borrowed = requested.borrowedFrom ? palaceByName(chart, requested.borrowedFrom) : null;
  const source = requested.major.length
    ? requested
    : borrowed?.major.length
      ? borrowed
      : chart.palaces.find((palace) => palace.major.length > 0) ?? requested;
  const star = source.major.find((candidate) => candidate.brightness) ?? source.major[0];
  if (!star) throw new Error("computed chart has no major star for a grounded answer");
  const placement = requested.name === source.name
    ? `${star.name} in the ${requested.name} Palace`
    : borrowed?.name === source.name
      ? `${requested.name} Palace borrows ${star.name} from the ${source.name} Palace, and this placement`
      : `${star.name} in the ${source.name} Palace`;
  const brightness = star.brightness ? `At ${star.brightness} brightness, ` : "";
  const behavior = `${brightness}this person ${STAR_SCENE[star.name] ?? "works through the pattern set by this palace"}.`;
  const computedEvidence = requested.name === source.name
    ? evidenceLine(source)
    : borrowed?.name === source.name
      ? `${requested.name} Palace ${requested.zh} has no major star and borrows from the ${source.name} Palace. ${evidenceLine(source)}`
      : evidenceLine(source);
  const evidence = transitEvidence
    ? transitEvidence.includes("brightness") ? transitEvidence : `${transitEvidence} ${computedEvidence}`
    : computedEvidence;
  return {
    text: `${placement} ${focus}. ${behavior} ${action}`,
    evidence,
  };
}

export function customQuestionAnswer(chart: ChartFact, rawQuestion: string): CustomQuestionAnswer {
  const question = rawQuestion.trim().replace(/\s+/g, " ").slice(0, 240);
  const topic = customQuestionTopic(question);
  let verdict: GroundedClaim;
  let claims: GroundedClaim[];

  if (topic === "career") {
    verdict = groundedClaim(chart, "Career", "sets the working style and the terms for recognition", "Give this pattern a defined responsibility before asking for a bigger title.");
    claims = [
      groundedClaim(chart, "Life", "shapes the way this person approaches work", "Choose the next role by the work it lets this pattern do each week."),
      groundedClaim(chart, "Travel", "shows what changes when work moves beyond the usual setting", "Test a new setting through one project with a visible result."),
    ];
  } else if (topic === "wealth") {
    verdict = groundedClaim(chart, "Wealth", "sets the instinct around money and reserves", "Keep a simple record of what comes in, what stays, and what demands attention.");
    claims = [
      // Property, not Fortune: an empty Wealth Palace borrows Fortune's
      // star, so a Fortune claim repeated the verdict evidence (QA 2026-12-19).
      groundedClaim(chart, "Property", "shows whether money settles into a base or leaks through the home front", "Give savings a fixed home before chasing a bigger income."),
      groundedClaim(chart, "Career", "links income to the way effort becomes visible", "Let the work produce a repeatable result before increasing spending."),
    ];
  } else if (topic === "love") {
    verdict = groundedClaim(chart, "Spouse", "describes the partnership dynamic that can repeat", "Name the recurring dynamic when it appears, then ask for one specific change.");
    claims = [
      groundedClaim(chart, "Life", "sets the pace of trust and self-protection", "Notice how quickly trust is offered or withheld before calling the pattern fate."),
      groundedClaim(chart, "Fortune", "shows the private weather brought into a relationship", "Rest before interpreting silence or conflict."),
    ];
  } else if (topic === "timing") {
    const decade = chart.decades.find((entry) => entry.current) ?? chart.decades[0];
    const monthIndex = Math.max(0, Math.min(11, Number(chart.targetDate.slice(5, 7)) - 1));
    const month = chart.monthlyHoroscopes[monthIndex];
    const daily = chart.dailyAlmanac.daily;
    verdict = decade
      ? groundedClaim(chart, decade.palace, `sets the background for ages ${decade.startAge} to ${decade.endAge}`, "Use this decade as the longer cycle, then judge each month by what actually happens.")
      : groundedClaim(chart, "Life", "sets the longer background for this timing question", "Use the monthly and daily transits below to narrow the period.");
    claims = [
      groundedClaim(chart, month.palace, `is activated in ${month.monthLabel} by the ${month.transitPalace} Palace transit`, month.action, month.evidence),
      groundedClaim(chart, daily.palace, `carries today's ${daily.transitPalace} Palace transit`, "Keep today's decision proportionate to one day, and let the longer cycles carry the larger choice.", chart.dailyAlmanac.evidence[0]),
    ];
  } else if (topic === "health") {
    verdict = groundedClaim(chart, "Health", "describes the traditional reading of energy and recovery", "Treat persistent symptoms as a matter for a qualified clinician.");
    claims = [
      groundedClaim(chart, "Fortune", "shows the inner conditions that affect rest", "Protect a regular period of quiet before adding another demand."),
      groundedClaim(chart, "Life", "describes the personal rhythm behind daily habits", "Change one repeatable habit and observe its effect."),
    ];
  } else {
    verdict = groundedClaim(chart, "Life", "sets the instinct behind this question", "Start with the pattern that repeats in ordinary situations, then choose one concrete response.");
    claims = [
      groundedClaim(chart, "Career", "shows how that instinct meets responsibility", "Use the next practical task as a test of the pattern."),
      groundedClaim(chart, "Fortune", "shows what happens beneath the visible situation", "Leave enough quiet to separate the present event from an older reaction."),
    ];
  }

  return { topic, title: CUSTOM_TOPIC_TITLES[topic], question, verdict, claims };
}

// Year forecast, computed not sampled. A model asked "2027 forecast" with
// only current-year facts invented months and palaces (2026-12-19). When the
// question names a year, route.ts retargets the chart to that year and this
// reads its yearly transit, the decade covering that year, and all twelve
// monthly transits, ranked. Free tier gets the full year; Max keeps the
// 108-page report, every palace in depth, and saved-people timing.
export interface YearForecast {
  year: number;
  verdict: GroundedClaim;
  claims: GroundedClaim[];
  rankedMonths: { rank: number; month: string; why: string }[];
  cautionMonth: { month: string; why: string } | null;
}

export function questionYear(question: string): number | null {
  const m = question.match(/\b(20\d{2})\b/);
  if (!m) return null;
  const year = Number(m[1]);
  return year >= 2025 && year <= 2035 ? year : null;
}

export function yearForecast(chart: ChartFact, year: number): YearForecast {
  const yearly = chart.dailyAlmanac.yearly;
  const birthYear = Number(chart.birthLine.slice(0, 4));
  const nominalAge = year - birthYear + 1;
  const decade = chart.decades.find((d) => nominalAge >= d.startAge && nominalAge <= d.endAge) ?? chart.decades.find((d) => d.current) ?? chart.decades[0];
  const trans = yearly.transformations.map((t) => `${t.star} ${t.key}`).join(", ");
  const verdict = groundedClaim(chart, yearly.palace,
    `carries the ${year} yearly transit (${yearly.stemBranch}), so this palace sets the year's main stage${trans ? `, with ${trans}` : ""}`,
    decade ? `It runs inside the ages ${decade.startAge} to ${decade.endAge} decade through the ${decade.palace} Palace, so judge ${year} as one year of that longer cycle, not a reset.` : `Judge ${year} against the longer decade cycle, not as a reset.`,
    chart.dailyAlmanac.evidence[2]);
  const claims = [
    groundedClaim(chart, "Career", `shows how work and recognition move in ${year}`, "Put the year's biggest deliverable in a ranked month below, and keep the caution month for finishing, not launching."),
    groundedClaim(chart, "Wealth", `shows where money gathers or leaks in ${year}`, "Review income and recurring costs in the strongest month, before committing to a larger purchase."),
    groundedClaim(chart, "Spouse", `shows the partnership pattern ${year} keeps testing`, "Name the recurring dynamic early in the year and agree one specific change, instead of renegotiating it every month."),
    groundedClaim(chart, "Health", `shows the energy budget ${year} runs on`, "Protect sleep and recovery in the caution month. Persistent symptoms belong with a qualified clinician, not a chart."),
  ];
  const score = (m: ChartFact["monthlyHoroscopes"][number]) => {
    let s = 0;
    for (const t of m.transformations) s += t.key.includes("Lu") ? 3 : t.key.includes("Ji") ? -3 : 2;
    if (["Career", "Wealth", "Life", "Spouse"].includes(m.palace)) s += 1;
    const palace = palaceByName(chart, m.palace);
    if (palace.major.some((st) => st.brightness === "Prosperous" || st.brightness === "Temple")) s += 1;
    return s;
  };
  const ranked = [...chart.monthlyHoroscopes].sort((a, b) => score(b) - score(a));
  const why = (m: ChartFact["monthlyHoroscopes"][number]) =>
    `${m.palace} Palace activated, ${m.stemBranch}${m.transformations.length ? `, ${m.transformations.map((t) => `${t.star} ${t.key}`).join(", ")}` : ""}. ${m.action}`;
  const worst = ranked[ranked.length - 1];
  return {
    year, verdict, claims,
    rankedMonths: ranked.slice(0, 3).map((m, i) => ({ rank: i + 1, month: m.monthLabel, why: why(m) })),
    cautionMonth: worst && score(worst) < 0 ? { month: worst.monthLabel, why: why(worst) } : null,
  };
}
