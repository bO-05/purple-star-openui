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
  const triadPalaces = p.triad.map((name) => palaceByName(chart, name));
  paragraphs.push(
    `San-fang-si-zheng linkage: the ${p.name} Palace is read with ${triadPalaces.slice(1).map((q) => `the ${q.name} Palace (${q.major.length ? q.major.map((star) => star.name).join(" + ") : `empty, borrows ${q.borrowedFrom}`})`).join(", ")}. A practitioner weighs those four together, so strength or friction there changes how this palace lands. Twelve-spirits labels here: Boshi ${p.shierShen.boshi}, Jiang-qian ${p.shierShen.jiangQian}, Sui-qian ${p.shierShen.suiQian}.`,
  );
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
export type CustomQuestionTopic = "career" | "wealth" | "love" | "timing" | "health" | "property" | "children" | "family" | "friends" | "travel" | "study" | "fortune" | "general";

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
  property: "Home and property in your chart",
  children: "Children in your chart",
  family: "Family and parents in your chart",
  friends: "Friends and your social circle in your chart",
  travel: "Moving and life elsewhere in your chart",
  study: "Study and qualifications in your chart",
  fortune: "Luck and fortune in your chart",
  general: "Your chart, through this question",
};

export function customQuestionTopic(question: string): CustomQuestionTopic {
  const q = question.toLowerCase();
  // Specific life areas first: "buy a house this month" is property, not
  // timing; "move abroad for work" is travel, not generic career. The old
  // order answered house questions through Travel and study through Life
  // (audit 2026-12-19, 12 custom prompts).
  // Indonesian keywords alongside English: "membeli rumah" and
  // "kesehatan saya" routed to general (Life) before this, so an
  // Indonesian Ask got a misaligned palace (QA 2026-12-19 18:14).
  // Career idioms containing property words: "work from home" and
  // "land a job" routed to Property before this (QA 2026-12-19 18:44).
  if (/\b(work(?:ing)? from home|home office|land (?:a|the|my) (?:job|role|offer|position))\b/.test(q)) return "career";
  // Indonesian compounds whose head noun misroutes (QA 2026-12-19 19:14):
  // rumah sakit = hospital (not property), rumah tangga = household/
  // marriage (not property), pindah kerja/kantor = change jobs (not
  // travel), anak perusahaan = subsidiary (not children).
  if (/\brumah sakit\b/.test(q)) return "health";
  if (/\brumah tangga\b/.test(q)) return "love";
  if (/\b(pindah (?:kerja|kantor)|anak perusahaan)\b/.test(q)) return "career";
  // QA 2026-12-19 20:14: "hubungan dengan atasan" / "relationship with
  // my boss" routed to love (hubungan/relationship) before career.
  if (/\b(?:hubungan|relationships?)\b[^.?!]*\b(?:atasan|boss(?:es)?|managers?)\b/.test(q)) return "career";
  // QA 2026-12-19 20:44: bulan madu/honeymoon is love, not timing (bulan)
  // or travel; lamaran kerja is a job application, not a proposal.
  if (/\b(bulan madu|honeymoons?)\b/.test(q)) return "love";
  if (/\blamaran (?:kerja|pekerjaan)\b/.test(q)) return "career";
  // Indonesian possessive suffixes -ku/-mu/-nya attach to the noun
  // (kesehatanku, rumahku, anakku, uangku) and broke the trailing
  // word boundary, dropping those Asks to general (QA 2026-12-19 18:44).
  // QA 2026-12-19 19:44: common EN/ID words missing entirely (breakup,
  // engaged, retirement, interview, passport, landlord, dokter, obat,
  // penyakit, hutang, putus, tunangan, pensiun, paspor, kontrakan)
  // dropped to general/timing; kontrakan lost to pindah=travel.
  // QA 2026-12-19 21:14 (global priority): English plurals/inflections
  // broke the trailing word boundary the same way (jobs, relationships,
  // businesses, debts, houses, brothers, exams, surgeries all fell to
  // general Life). English keywords carry plural/verb forms below.
  const id = "(?:ku|mu|nya)?";
  if (new RegExp(`\\b(houses?|homes?|propert(?:y|ies)|apartments?|flats?|mortgages?|rent(?:s|ing|ed)?|landlords?|land|real estate|cars?|vehicles?|motorcycles?|motorbikes?|(?:rumah|apartemen|properti|tanah|sewa|kos|kontrakan)${id}|kpr)\\b`).test(q)) return "property";
  if (new RegExp(`\\b(child(?:ren)?|kids?|bab(?:y|ies)|pregnan\\w*|fertility|sons?|daughters?|(?:anak|bayi|kehamilan)${id}|hamil|keguguran|miscarriage)\\b`).test(q)) return "children";
  if (new RegExp(`\\b(parents?|mothers?|fathers?|moms?|mums?|dads?|grandmothers?|grandfathers?|grandmas?|grandpas?|aunts?|uncles?|cousins?|famil(?:y|ies)|siblings?|brothers?|sisters?|orang tua|(?:ibu|ayah|keluarga|kakak|adik|saudara)${id})\\b`).test(q)) return "family";
  // QA 2026-12-19 21:44 (global): "Can I trust my best friend?" and
  // "I feel lonely" fell to general Life; Friends palace had no topic.
  if (/\b(friends?|friendships?|lonely|loneliness|social (?:life|circle))\b/.test(q)) return "friends";
  if (new RegExp(`\\b(move abroad|moving abroad|relocat\\w*|emigrat\\w*|abroad|overseas|travel(?:s|ing|ling|led)?|visas?|passports?|migrat\\w*|pindah|luar negeri|merantau|paspor|liburan|mudik|vacations?|holidays?|(?:perjalanan|wisata)${id})\\b`).test(q)) return "travel";
  if (new RegExp(`\\b(stud(?:y|ying|ies)|schools?|universit(?:y|ies)|degrees?|masters?|phd|exams?|learn\\w*|courses?|scholarships?|(?:kuliah|sekolah|ujian|beasiswa|jurusan|wisuda|skripsi|tesis|disertasi)${id}|belajar|thesis)\\b`).test(q)) return "study";
  if (new RegExp(`\\b(health|energy|stress|bod(?:y|ies)|sleep\\w*|recover\\w*|sick\\w*|ill|unwell|illness(?:es)?|burn(?:ed|t) out|exhaust\\w*|tired|pains?|anxiety|burnout|doctors?|hospitals?|treatments?|surger(?:y|ies)|depress\\w*|accidents?|exercises?|workouts?|yoga|meditation|(?:kesehatan|badan|energi|nyeri|penyakit|obat)${id}|sehat|sakit|tidur|lelah|stres|cemas|dokter|operasi|depresi|olahraga|kecelakaan|meditasi)\\b`).test(q)) return "health";
  if (new RegExp(`\\b(love|relationships?|partners?|romance|romantic|marr(?:y|ied|ying|iages?)|spouses?|dating|boyfriends?|girlfriends?|husbands?|wif(?:e|es)|wives|weddings?|divorc\\w*|breakups?|break up|engaged|engagements?|affairs?|cheat\\w*|crush(?:es)?|patterns?|repeat(?:ing|s)?|meet (?:my|a) (?:partner|wife|husband)|meet someone|someone serious|(?:cinta|pasangan|pacar|pernikahan|jodoh|hubungan|suami|istri|tunangan|cerai|perceraian|mantan|gebetan)${id}|menikah|putus|bercerai|kencan|selingkuh|perselingkuhan)\\b`).test(q)) return "love";
  if (new RegExp(`\\b(wealth|money|incomes?|salar(?:y|ies)|financ\\w*|savings?|save|saving|debts?|loans?|invest\\w*|rich|retire\\w*|business profit|crypto|bitcoin|stocks?|inheritance|lottery|gambl\\w*|(?:uang|gaji|penghasilan|tabungan|utang|hutang|pinjaman|investasi|rezeki|rejeki|keuangan|pensiun|saham|kredit|warisan|cicilan)${id}|kaya)\\b`).test(q)) return "wealth";
  if (new RegExp(`\\b(careers?|jobs?|work(?:s|ing|ed)?|workplaces?|promot\\w*|boss(?:es)?|business(?:es)?|professions?|roles?|quit\\w*|resign\\w*|startups?|freelanc\\w*|hir\\w*|fir(?:ed|ing)|interviews?|offers?|offered|unemployed|resumes?|fame|famous|celebrity|writ(?:e|ing|er|ers)|authors?|novels?|publish\\w*|(?:karier|pekerjaan|bos|atasan|promosi|usaha|bisnis|kantor|jabatan)${id}|kerja|bekerja|dipecat|wawancara|pengangguran|wirausaha|wiraswasta)\\b`).test(q)) return "career";
  // Freeze regression 2026-12-20: "How is my luck and fortune this year?"
  // fell to timing (the word "year") and led with the decade palace, while
  // the Fortune Palace sat unasked. Luck/fortune is its own topic, checked
  // before timing so a timeframe cannot steal it.
  if (new RegExp(`\\b(luck|lucky|unlucky|fortunes?|fortunate|(?:keberuntungan)${id})\\b`).test(q)) return "fortune";
  if (new RegExp(`\\b(when|timing|months?|years?|decades?|turns?|periods?|soon|forecasts?|kapan|(?:waktu|tahun|bulan)${id})\\b`).test(q)) return "timing";
  return "general";
}

// Alignment contract for model-written Ask screens. The verdict/first claim
// must rest on the topic palace, and the screen must name the topic in its
// own words (not only echo the question in the title).
export const TOPIC_PALACES: Record<CustomQuestionTopic, string[]> = {
  career: ["Career"], wealth: ["Wealth"], love: ["Spouse"], timing: ["Life"],
  health: ["Health"], property: ["Property"], children: ["Children"],
  family: ["Parents"], friends: ["Friends"], travel: ["Travel"], study: ["Parents", "Career"], fortune: ["Fortune"], general: ["Life"],
};
const TOPIC_WORDS: Record<CustomQuestionTopic, RegExp> = {
  career: /career|job|work|business|role|promotion|interview|boss|fame|famous|writing|author|book|karier|kerja|pekerjaan|usaha|bisnis|atasan|jabatan|dipecat|wawancara/i,
  wealth: /wealth|money|income|salaries|savings|invest|retire|crypto|stock|inheritance|lottery|gambl|uang|gaji|tabungan|rezeki|rejeki|hutang|pensiun|saham|kredit|warisan/i,
  love: /love|partner|relationship|spouse|marriage|wives|wedding|divorce|breakup|engaged|affair|cheat|crush|honeymoon|meet someone|someone serious|cinta|pasangan|jodoh|menikah|rumah tangga|putus|tunangan|cerai|mantan|kencan|selingkuh|bulan madu/i,
  timing: /month|year|decade|timing|period|bulan|tahun|waktu/i,
  health: /health|energy|sleep|recovery|body|bodies|doctor|hospital|surgery|surgeries|depress|accident|exercise|burned out|exhaust|ill|tired|kesehatan|sehat|tidur|energi|rumah sakit|dokter|obat|penyakit|operasi|depresi|olahraga|kecelakaan/i,
  property: /house|home|property|mortgage|rent|landlord|car|vehicle|asset|rumah|properti|tanah|kontrakan/i,
  children: /child|children|kid|babies|miscarriage|anak|bayi|keguguran/i,
  family: /parent|family|families|mother|father|mum|grandma|grandpa|aunt|uncle|cousin|orang tua|ibu|ayah|keluarga/i,
  friends: /friend|lonely|loneliness|social/i,
  travel: /abroad|move|moving|travel|relocat|overseas|passport|vacation|holiday|pindah|merantau|perjalanan|paspor|liburan|mudik/i,
  study: /study|studies|degree|school|university|universities|exam|learn|thesis|kuliah|belajar|ujian|skripsi/i,
  fortune: /luck|fortune|fortunate|keberuntungan/i,
  general: /./,
};
export function askAligned(lang: string, question: string): boolean {
  const topic = customQuestionTopic(question);
  if (topic === "general") return true;
  const body = lang.split("\n").filter((l) => !l.startsWith("root =")).join("\n");
  const palaces = TOPIC_PALACES[topic];
  const palaceHit = palaces.some((name) => new RegExp(`${name} Palace`).test(body));
  const evidence = body.match(/EvidenceLine\("([^"]+)"/g) ?? [];
  const distinct = new Set(evidence).size;
  return palaceHit && TOPIC_WORDS[topic].test(body) && distinct >= 2;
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
  } else if (topic === "property") {
    verdict = groundedClaim(chart, "Property", "sets whether home and property settle or churn", "Judge a house by monthly cost and the decade you are in, not by a single month.");
    claims = [
      groundedClaim(chart, "Wealth", "shows whether money can carry the purchase without strain", "Keep reserves after any deposit; a house that empties savings turns timing into pressure."),
      groundedClaim(chart, "Fortune", "shows whether the home would actually feel restful", "Visit at the hour you would live there, not only at the viewing hour."),
    ];
  } else if (topic === "children") {
    verdict = groundedClaim(chart, "Children", "describes the bond with children and what they draw from you", "Read this as relationship weather, never as a verdict on a child.");
    claims = [
      groundedClaim(chart, "Life", "sets the parenting instinct you bring", "Notice which of your own patterns you hand over without deciding to."),
      groundedClaim(chart, "Fortune", "shows the inner reserves parenting spends", "Protect recovery time; children read exhaustion faster than words."),
    ];
  } else if (topic === "family") {
    verdict = groundedClaim(chart, "Parents", "describes the family pattern you inherited and still negotiate", "Separate the inherited pattern from the present person before answering.");
    claims = [
      groundedClaim(chart, "Life", "sets how you hold your own line inside the family", "State one boundary plainly and keep it boringly consistent."),
      groundedClaim(chart, "Siblings", "shows how peers and siblings carry family weight with you", "Do not let a sibling become the messenger for a parent conversation."),
    ];
  } else if (topic === "friends") {
    verdict = groundedClaim(chart, "Friends", "describes who you gather around you and what loyalty costs", "Judge a friend by repeated behaviour in ordinary weeks, not by intensity in a crisis.");
    claims = [
      groundedClaim(chart, "Life", "sets how quickly you trust and what you hide from the group", "Say the small true thing early instead of storing it up."),
      groundedClaim(chart, "Fortune", "shows whether company restores you or drains you", "Keep one regular low-effort meeting; loneliness rarely breaks through grand plans."),
    ];
  } else if (topic === "travel") {
    verdict = groundedClaim(chart, "Travel", "describes life away from the birthplace and what movement unlocks", "Test the move with a defined period and a return option before burning bridges.");
    claims = [
      groundedClaim(chart, "Career", "shows whether work travels with you or must be rebuilt there", "Line up the first income source before the flight, not after landing."),
      groundedClaim(chart, "Life", "sets how you adapt when the setting changes", "Keep one daily anchor from home while everything else changes."),
    ];
  } else if (topic === "study") {
    verdict = groundedClaim(chart, "Parents", "carries teachers, credentials and institutions in this tradition", "Pick the qualification employers actually screen for, not the longest one.");
    claims = [
      groundedClaim(chart, "Career", "shows what the study must convert into", "Name the role the degree unlocks before enrolling."),
      groundedClaim(chart, "Fortune", "shows the study rhythm you can sustain", "Short daily sessions beat weekend cramming for this chart."),
    ];
  } else if (topic === "fortune") {
    verdict = groundedClaim(chart, "Fortune", "describes luck, inner weather and what actually restores you", "Judge luck by what repeats when you are rested, not by one good or bad week.");
    claims = [
      groundedClaim(chart, "Life", "sets the instinct you bring to chance and opportunity", "Notice whether you act on openings or wait for certainty first."),
      groundedClaim(chart, "Travel", "shows whether movement and new settings change your fortune", "Test a new setting for a defined period before calling it luck."),
    ];
  } else {
    verdict = groundedClaim(chart, "Life", "sets the instinct behind this question", "Start with the pattern that repeats in ordinary situations, then choose one concrete response.");
    claims = [
      groundedClaim(chart, "Career", "shows how that instinct meets responsibility", "Use the next practical task as a test of the pattern."),
      groundedClaim(chart, "Fortune", "shows what happens beneath the visible situation", "Leave enough quiet to separate the present event from an older reaction."),
    ];
  }

  // A timeframe in the question ("career this year") must be answered, not
  // dropped for the natal pattern alone (QA 2026-12-19: Ask ignored
  // "this year"). Add the computed transit for that scope: the month that
  // activates the topic palace this year, or the current/next month.
  const scope = /\bthis year\b/i.test(question) ? "year"
    : /\bthis month\b/i.test(question) ? "month"
    : /\bnext month\b/i.test(question) ? "next-month"
    : null;
  if (scope && topic !== "timing" && chart.monthlyHoroscopes.length === 12) {
    const topicPalace = TOPIC_PALACES[topic][0];
    const currentMonth = Math.max(0, Math.min(11, Number(chart.targetDate.slice(5, 7)) - 1));
    const month = scope === "year"
      ? chart.monthlyHoroscopes.find((m) => m.palace === topicPalace) ?? chart.monthlyHoroscopes[currentMonth]
      : chart.monthlyHoroscopes[scope === "next-month" ? Math.min(11, currentMonth + 1) : currentMonth];
    const when = scope === "year" ? `in ${chart.targetYear}` : scope === "month" ? "this month" : "next month";
    claims = [...claims, groundedClaim(chart, month.palace,
      `is activated in ${month.monthLabel} by the ${month.transitPalace} Palace transit, which is where this question lands ${when}`,
      month.action, month.evidence)];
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
  topic: CustomQuestionTopic;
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

export function yearForecast(chart: ChartFact, year: number, topic: CustomQuestionTopic = "general"): YearForecast {
  const yearly = chart.dailyAlmanac.yearly;
  const birthYear = Number(chart.birthLine.slice(0, 4));
  const nominalAge = year - birthYear + 1;
  const decade = chart.decades.find((d) => nominalAge >= d.startAge && nominalAge <= d.endAge) ?? chart.decades.find((d) => d.current) ?? chart.decades[0];
  const trans = yearly.transformations.map((t) => `${t.star} ${t.key}`).join(", ");
  // A year plus a life area ("how's my 2027 love forecast") must answer
  // that area. The generic year screen led with the yearly palace, then
  // career/wealth/health, leaving love as one claim in four and ranking
  // months for the whole year, so a precise question read vague
  // (Gilang, 2026-12-19). Topic years lead with the topic palace, name
  // yearly transformations landing on its stars, use the decade covering
  // the year, and rank months by topic activation + those transformations.
  if (topic !== "general" && topic !== "timing") {
    const primaryName = TOPIC_PALACES[topic][0];
    const primary = palaceByName(chart, primaryName);
    const primaryStars = new Set(primary.major.map((st) => st.name));
    const yearlyHits = yearly.transformations.filter((t) => primaryStars.has(t.star));
    const support: Record<string, string[]> = {
      love: ["Life", "Fortune", "Travel"], career: ["Life", "Travel", "Wealth"],
      wealth: ["Career", "Property", "Fortune"], health: ["Fortune", "Life"],
      property: ["Wealth", "Fortune"], children: ["Life", "Fortune"],
      family: ["Life", "Siblings"], travel: ["Career", "Life"], study: ["Career", "Fortune"],
    };
    const topicLabel = topic === "love" ? "love and partnership" : topic;
    const hitText = yearlyHits.length
      ? ` The ${year} yearly transformations land directly on this palace: ${yearlyHits.map((t) => `${t.star} ${t.key}`).join(", ")}.`
      : ` No ${year} yearly transformation lands on its major stars, so the year works through timing below rather than rewriting the pattern.`;
    const decadeText = decade
      ? decade.palace === primaryName
        ? ` ${year} also sits inside the ages ${decade.startAge} to ${decade.endAge} decade through this same ${primaryName} Palace, which makes it a foreground year for ${topicLabel}, not background weather.`
        : ` ${year} sits inside the ages ${decade.startAge} to ${decade.endAge} decade through the ${decade.palace} Palace, so that decade colours how ${topicLabel} moves.`
      : "";
    const base = groundedClaim(chart, primaryName,
      `is where your ${year} ${topicLabel} question lands`,
      topic === "love"
        ? "Use the ranked months for the plain conversation, a first meeting, or naming the commitment. Keep the caution month for repair, not ultimatums."
        : `Use the ranked months below for the largest ${topicLabel} move, and keep the caution month for finishing and repair.`);
    const verdict: GroundedClaim = {
      text: `${base.text}${hitText}${decadeText} The yearly transit itself sits in the ${yearly.palace} Palace (${yearly.stemBranch}), which is the stage, not the answer to this question.`,
      evidence: `${base.evidence} ${chart.dailyAlmanac.evidence[2] ?? ""}`.trim(),
    };
    const claims: GroundedClaim[] = [];
    if (decade && decade.palace !== primaryName) {
      claims.push(groundedClaim(chart, decade.palace,
        `carries the ages ${decade.startAge} to ${decade.endAge} decade covering ${year}, so it sets the longer pressure around ${topicLabel}`,
        `Judge ${year} as one year inside that decade. A single month does not overturn it.`));
    }
    for (const name of support[topic] ?? ["Life", "Fortune"]) {
      if (name === primaryName || claims.some((c) => c.evidence.startsWith(`${name} Palace`))) continue;
      claims.push(groundedClaim(chart, name,
        topic === "love" && name === "Life" ? `sets how fast trust is offered or withheld through ${year}`
          : topic === "love" && name === "Fortune" ? `shows the private weather you bring into partnership through ${year}`
          : topic === "love" && name === "Travel" ? `shows who you meet when ${year} moves you out of the usual setting`
          : `colours ${topicLabel} through ${year}`,
        topic === "love" ? "Notice this pattern in the ranked months before calling a meeting or a conflict fate."
          : `Let this palace qualify the ${primaryName} reading rather than replace it.`));
    }
    const score = (m: ChartFact["monthlyHoroscopes"][number]) => {
      let sc = 0;
      if (m.palace === primaryName) sc += 6;
      else if ((support[topic] ?? []).includes(m.palace)) sc += 2;
      for (const t of m.transformations) {
        const weight = t.key.includes("Lu") ? 3 : t.key.includes("Ji") ? -3 : 2;
        sc += primaryStars.has(t.star) ? weight * 2 : weight / 2;
      }
      return sc;
    };
    const ranked = [...chart.monthlyHoroscopes].sort((a, b) => score(b) - score(a));
    const why = (m: ChartFact["monthlyHoroscopes"][number]) => {
      const hits = m.transformations.filter((t) => primaryStars.has(t.star));
      const loveAction: Record<string, string> = {
        Spouse: "Renegotiate one shared commitment and agree who owns the next step.",
        Fortune: "Rest first, then have the conversation. Tired readings of a partner are usually wrong.",
        Life: "Say what you actually want before expecting a partner to guess it.",
        Travel: "Change the setting. New rooms and new routes are where this chart meets people.",
        Property: "Shared space, rent, or living arrangements surface. Settle who carries what, in plain numbers.",
        Wealth: "Money shared or owed becomes the relationship topic. Put it on the table early.",
        Career: "Work hours and recognition compete with partnership. Protect one evening that work cannot take.",
        Health: "Energy is the limit this month. Repair and rest before ultimatums.",
      };
      const action = topic === "love" ? (loveAction[m.palace] ?? m.action) : m.action;
      return `${m.palace} Palace activated, ${m.stemBranch}, ${m.transformations.map((t) => `${t.star} ${t.key}`).join(", ")}.${hits.length ? ` ${hits.map((t) => `${t.star} ${t.key}`).join(", ")} lands on the ${primaryName} Palace star.` : ""} ${action}`;
    };
    const worst = ranked[ranked.length - 1];
    return {
      year, topic, verdict, claims,
      rankedMonths: ranked.slice(0, 3).map((m, i) => ({ rank: i + 1, month: m.monthLabel, why: why(m) })),
      cautionMonth: worst ? { month: worst.monthLabel, why: why(worst) } : null,
    };
  }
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
    year, topic, verdict, claims,
    rankedMonths: ranked.slice(0, 3).map((m, i) => ({ rank: i + 1, month: m.monthLabel, why: why(m) })),
    cautionMonth: worst && score(worst) < 0 ? { month: worst.monthLabel, why: why(worst) } : null,
  };
}
