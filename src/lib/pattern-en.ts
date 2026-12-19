import { STAR_EN, PALACE_EN } from "./terms";

// English names and plain meanings for classical patterns. Chinese names stay
// as source labels; global users read English first (Gilang 2026-12-19).
export const PATTERN_EN: Record<string, { name: string; meaning: string }> = {
  "一生孤贫": { name: "Lifelong Solitude and Scarcity", meaning: "Classical caution pattern: support and resources are thin, so self-reliance and careful reserves matter." },
  "七杀朝斗": { name: "Qi Sha Facing the Dipper", meaning: "Qi Sha links to Life with authority stars: decisive command, rank through responsibility, pressure handled head-on." },
  "三奇加会": { name: "Three Wonders Gather", meaning: "Lu, Quan and Ke gather around Life: resources, authority and reputation reinforce each other." },
  "两重华盖": { name: "Double Canopy", meaning: "Repeated canopy signs: contemplative, unconventional, often drawn to study, craft or spiritual questions." },
  "刑囚夹印": { name: "Punishment and Prison Flank the Seal", meaning: "Hard stars flank the seal: rules, contracts and authority need exact handling; disputes are the classical risk." },
  "化权入官": { name: "Quan Enters Career", meaning: "Authority transformation lands in Career: visibility and decision rights grow through work." },
  "化禄入财": { name: "Lu Enters Wealth", meaning: "Resource transformation lands in Wealth: income routes open more easily when the work is concrete." },
  "双禄朝垣": { name: "Double Lu Facing the Court", meaning: "Two resource signs support Life: money and help arrive through more than one channel." },
  "吉凶相伴": { name: "Fortune Beside Trouble", meaning: "Helpful and hard signs travel together: gains come with a cost to manage, not a clean win." },
  "君子在野": { name: "Gentleman in the Wilds", meaning: "Talent sits outside the usual ladder: independent work fits better than waiting for recognition." },
  "君臣庆会": { name: "Ruler and Ministers in Council", meaning: "Zi Wei is supported by Zuo Fu and You Bi: leadership works when capable deputies are close." },
  "坐贵向贵": { name: "Seated with Nobles, Facing Nobles", meaning: "Noble stars flank Life: mentors, introductions and institutional help are recurring assets." },
  "天同天梁格": { name: "Tian Tong and Tian Liang", meaning: "Ease and protection combine: recovery, service and elder support soften hard periods." },
  "巨日同宫": { name: "Ju Men with Tai Yang", meaning: "Speech meets visibility: public words carry weight; clarity prevents reputation damage." },
  "巨机居卯": { name: "Ju Men and Tian Ji in Mao", meaning: "Analysis and speech sharpen each other: research, negotiation and technical explanation are strengths." },
  "巨火羊": { name: "Ju Men, Fire and Yang", meaning: "Sharp speech under heat: arguments escalate fast unless facts and timing are controlled." },
  "府相朝垣": { name: "Tian Fu and Tian Xiang Facing the Court", meaning: "Storehouse and seal support Life: administration, finance and stewardship build durable status." },
  "廉杀羊": { name: "Lian Zhen, Qi Sha and Yang", meaning: "Intensity plus blade signs: ambition is strong; conflict and injury risks rise when rushed." },
  "廉贞天相格": { name: "Lian Zhen with Tian Xiang", meaning: "Desire disciplined by the seal: public trust, law, administration and fair process suit this chart." },
  "文星暗拱": { name: "Literary Stars Support in Secret", meaning: "Wen Chang and Wen Qu support from hidden positions: writing and study help behind the scenes." },
  "日出扶桑": { name: "Sun Rising over Fusang", meaning: "Tai Yang in a strong dawn position: visibility, vitality and public role increase with age and effort." },
  "日月同临": { name: "Sun and Moon Together", meaning: "Tai Yang and Tai Yin both reach Life: public drive and private judgement must be balanced." },
  "日月同宫": { name: "Sun and Moon in One Palace", meaning: "Visibility and reflection share one house: reputation and inner life strongly affect each other." },
  "日月夹命": { name: "Sun and Moon Flank Life", meaning: "Both luminaries flank Life: recognition and support from senior or public figures are classical signs." },
  "日月夹财": { name: "Sun and Moon Flank Wealth", meaning: "Both luminaries flank Wealth: income benefits from visibility plus careful private management." },
  "日月并明": { name: "Sun and Moon Both Bright", meaning: "Both luminaries are bright: clear judgement, public credibility and steady advancement." },
  "日月照璧": { name: "Sun and Moon Shine on Jade", meaning: "Luminaries illuminate a refined structure: reputation grows through quality work and presentation." },
  "日月藏辉": { name: "Sun and Moon Hide Their Light", meaning: "Both luminaries are dimmed: talent is real but recognition is delayed; timing and place matter." },
  "昌曲夹命": { name: "Wen Chang and Wen Qu Flank Life", meaning: "Literary stars flank Life: language, exams, documents and presentation are advantages." },
  "明珠出海": { name: "Bright Pearl Leaves the Sea", meaning: "Tai Yin rises from a water position: quiet talent becomes visible, often away from birthplace." },
  "明禄暗禄": { name: "Visible Lu and Hidden Lu", meaning: "Resources show openly and through a second hidden channel: keep both income routes documented." },
  "月生沧海": { name: "Moon Born over the Sea", meaning: "Tai Yin in a deep water position: intuition, savings and private work compound slowly." },
  "月落亥宫": { name: "Moon Sets in Hai", meaning: "Tai Yin in Hai: reflective strength, night work, research and behind-the-scenes roles fit." },
  "机月同梁": { name: "Tian Ji, Tai Yin, Tian Tong and Tian Liang", meaning: "Planning, care and protection dominate: stable institutions, medicine, education and service fit better than speculation." },
  "机月同梁三星会": { name: "Three of Ji-Yue-Tong-Liang Gather", meaning: "A partial planner-protector pattern: steady expertise beats high-risk bets." },
  "杀破狼": { name: "Qi Sha, Po Jun and Tan Lang", meaning: "The breaker pattern: change, enterprise and appetite drive the life; stability is built after disruption." },
  "权禄生逢": { name: "Quan and Lu Born Together", meaning: "Authority and resources arrive together: promotion carries budget or ownership." },
  "枯木逢春": { name: "Withered Tree Meets Spring", meaning: "A late revival pattern: recovery after a dry period, especially through a new environment." },
  "步数无依": { name: "Steps Without Support", meaning: "Decade steps lack support: plan transitions carefully and do not rely on one patron or employer." },
  "武曲七杀": { name: "Wu Qu with Qi Sha", meaning: "Finance meets command: decisive money decisions, military or operational leadership; conflict over resources is the risk." },
  "武曲守垣": { name: "Wu Qu Guards the Court", meaning: "Wu Qu holds a key position: disciplined earning and asset control are central strengths." },
  "武贪格": { name: "Wu Qu with Tan Lang", meaning: "Money meets appetite and networks: wealth often builds after thirty through people-facing work." },
  "水上驾星": { name: "Star Riding the Water", meaning: "Movement over water signs: travel, trade or work across distance changes fortune." },
  "火铃夹命": { name: "Fire and Bell Flank Life", meaning: "Huo Xing and Ling Xing flank Life: urgency and sudden events; pause before irreversible moves." },
  "生不逢时": { name: "Born Out of Season", meaning: "Classical timing caution: effort may not meet opportunity early; later decades matter more." },
  "石中隐玉": { name: "Jade Hidden in Stone", meaning: "Ju Men in a strong position: talent is concealed at first, then recognised through speech, law or expertise." },
  "禄衰马困": { name: "Lu Fades and the Horse Is Trapped", meaning: "Resources and movement are both constrained: avoid debt-funded expansion in weak periods." },
  "禄逢两杀": { name: "Lu Meets Two Killers", meaning: "Resources meet hard stars: money arrives under pressure; contracts and partners need scrutiny." },
  "禄马佩印": { name: "Lu and Horse Carry the Seal", meaning: "Resources, movement and authority combine: mobile work with official backing builds wealth." },
  "科明暗禄": { name: "Visible Ke, Hidden Lu", meaning: "Reputation shows openly while resources stay private: credentials unlock quiet income." },
  "科权双会": { name: "Ke and Quan Gather", meaning: "Reputation and authority gather: credentials convert into decision power." },
  "科权禄拱": { name: "Ke, Quan and Lu Support", meaning: "Reputation, authority and resources support Life together: a strong career-wealth structure." },
  "空劫夹命": { name: "Void and Robbery Flank Life", meaning: "Di Kong and Di Jie flank Life: plans leak or reset; keep reserves and written backups." },
  "紫府同宫": { name: "Zi Wei with Tian Fu", meaning: "Emperor and storehouse together: authority plus reserves; management and ownership suit this chart." },
  "紫府朝垣": { name: "Zi Wei and Tian Fu Facing the Court", meaning: "Authority and storehouse support Life: status backed by assets or institutions." },
  "紫微入命": { name: "Zi Wei in Life", meaning: "The emperor star sits in Life: dignity, leadership and the need to set direction personally." },
  "羊刃入庙": { name: "Yang Blade in Temple", meaning: "Qing Yang at full strength: sharp execution and authority; temper and haste are the costs." },
  "羊陀夹忌": { name: "Yang and Tuo Flank Ji", meaning: "Hard stars flank obstruction: delays and friction concentrate; simplify commitments in hit periods." },
  "荫印拱身": { name: "Shade and Seal Support the Body", meaning: "Protection and seal support the Body Palace: elders, institutions or credentials stabilise direction." },
  "衣锦还乡": { name: "Return Home in Brocade", meaning: "Success recognised after leaving: reputation is earned away, then brought back." },
  "财与囚仇": { name: "Wealth at Odds with Prison", meaning: "Money signs conflict with confinement signs: avoid guarantees, hidden debt and rigid contracts." },
  "财印夹禄": { name: "Wealth and Seal Flank Lu", meaning: "Assets and authority flank resources: documented ownership protects income." },
  "财禄夹马": { name: "Wealth and Lu Flank the Horse", meaning: "Money signs flank movement: travel, logistics or remote work carries income." },
  "财荫夹印": { name: "Wealth and Shade Flank the Seal", meaning: "Resources and protection flank authority: family or institutional backing supports status." },
  "贪火相逢": { name: "Tan Lang Meets Fire", meaning: "Appetite meets sudden fire: windfalls and rapid opportunities; take profits before heat fades." },
  "辅弼同会": { name: "Zuo Fu and You Bi Gather", meaning: "Both assistant stars gather: teamwork, deputies and loyal support are major assets." },
  "辅弼夹命": { name: "Assistants Flank Life", meaning: "Zuo Fu and You Bi flank Life: help arrives from both sides; do not work alone by pride." },
  "辅弼拱主": { name: "Assistants Support the Ruler", meaning: "Assistant stars support Zi Wei: leadership succeeds through a strong second line." },
  "金灿光辉": { name: "Golden Light Shining", meaning: "Tai Yang bright with support: public honour, visibility and senior recognition." },
  "金舆扶驾": { name: "Golden Carriage Supports the Ride", meaning: "Comfort and status support movement: vehicles, housing or presentation raise opportunities." },
  "铃昌陀武": { name: "Bell, Wen Chang, Tuo and Wu Qu", meaning: "A classical caution cluster: documents, money and delay collide; verify figures twice." },
  "锦上添花": { name: "Flowers Added to Brocade", meaning: "Good signs stack on good signs: momentum compounds; use strong periods to lock gains." },
  "阳梁昌禄": { name: "Tai Yang, Tian Liang, Wen Chang and Lu", meaning: "The examination pattern: study, credentials, public service and reputation advance together." },
  "风云际会": { name: "Wind and Clouds Meet", meaning: "Timing and people align suddenly: a meeting or move can change the decade." },
  "马头带剑": { name: "Sword at the Horse's Head", meaning: "Movement carries a blade: travel and competition bring rank, with conflict risk." },
  "马头带箭": { name: "Arrow at the Horse's Head", meaning: "Movement carries an arrow: fast advancement away from home; guard against haste." },
  "马落空亡": { name: "Horse Falls into Void", meaning: "Movement meets void signs: relocation or travel plans need backup routes and cash reserves." },
  "魁钺同会": { name: "Tian Kui and Tian Yue Gather", meaning: "Both noble stars gather: mentors and timely introductions open doors." },
  "魁钺夹命": { name: "Noble Stars Flank Life", meaning: "Tian Kui and Tian Yue flank Life: help from senior people is a recurring pattern." },
  "火贪格": { name: "Tan Lang Meets Huo Xing", meaning: "Sudden opportunity pattern: windfalls arrive fast and leave fast; bank gains early." },
  "铃贪格": { name: "Tan Lang Meets Ling Xing", meaning: "Sudden opportunity through Ling Xing: sharp timing matters; avoid chasing after the first surge." },
};

export function patternEnglish(name: string): { name: string; meaning: string } {
  return PATTERN_EN[name] ?? {
    name: "Classical pattern",
    meaning: "A named classical configuration detected by strict conditions in this chart. Read it with the palaces and conditions shown, not as a standalone prediction.",
  };
}


// English gloss for detector condition strings (Required/Supporting/Breaking).
// Conditions are short star-placement phrases; translate star and palace
// names plus the structural vocabulary, keep the Chinese as source label.
// QA 2026-12-19 21:44: these values were Chinese-only for global users.

const CONDITION_FRAGMENTS: [string, string][] = [
  ["三方四正", "the triad and opposite palace"], ["分居命宫前后两宫", "flanking the Life Palace on both sides"],
  ["命宫三方", "the Life triad"], ["命宫", "the Life Palace"], ["身宫", "the Body Palace"],
  ["迁移宫", "the Travel Palace"], ["财帛宫", "the Wealth Palace"], ["官禄宫", "the Career Palace"],
  ["夫妻宫", "the Spouse Palace"], ["福德宫", "the Fortune Palace"], ["田宅宫", "the Property Palace"],
  ["疾厄宫", "the Health Palace"], ["交友宫", "the Friends Palace"], ["父母宫", "the Parents Palace"],
  ["子女宫", "the Children Palace"], ["兄弟宫", "the Siblings Palace"],
  ["化禄", "Hua Lu"], ["化权", "Hua Quan"], ["化科", "Hua Ke"], ["化忌", "Hua Ji"],
  ["三吉化", "three favourable transformations"], ["齐会", "gather together in"],
  ["同会", "gather together in"], ["会照", "shine into"], ["同宫", "in the same palace"],
  ["不同宫", "in different palaces"], ["双夹", "flank from both sides"], ["夹", "flank"],
  ["煞星过多", "too many hard stars"], ["煞星", "hard stars"], ["双煞", "two hard stars"],
  ["煞重", "heavy hard stars"], ["空劫", "void and robbery stars"], ["羊陀", "Qing Yang and Tuo Luo"],
  ["武杀", "Wu Qu and Qi Sha"], ["紫府", "Zi Wei and Tian Fu"], ["阳梁", "Tai Yang and Tian Liang"],
  ["巨日", "Ju Men and Tai Yang"], ["武贪", "Wu Qu and Tan Lang"], ["火贪", "Huo Xing and Tan Lang"],
  ["铃贪", "Ling Xing and Tan Lang"], ["魁钺", "Tian Kui and Tian Yue"], ["昌曲", "Wen Chang and Wen Qu"], ["辅弼", "Zuo Fu and You Bi"],
  ["贵人加照", "noble-star support"], ["庙旺", "at Temple or Prosperous brightness"],
  ["落陷", "at Fallen brightness"], ["再会", "also gathers"], ["再遇", "also meets"],
  ["三星", "three stars"], ["四星", "four stars"], ["两星", "two stars"],
  ["入", "enters"], ["坐", "sits in"], ["守", "holds"], ["见", "meets"], ["遇", "meets"],
  ["朝", "faces"], ["拱", "supports"], ["照", "shines on"], ["宫", "palace"], ["命", "Life"],
  ["、", ", "], ["（", " ("], ["）", ")"],
];

export function conditionEnglish(zh: string): string {
  let out = zh;
  const names: [string, string][] = [
    ...Object.entries(STAR_EN),
    ...Object.entries(PALACE_EN).map(([k, v]) => [k, `the ${v.en} Palace`] as [string, string]),
    ...CONDITION_FRAGMENTS,
  ].sort((a, b) => b[0].length - a[0].length);
  for (const [from, to] of names) out = out.split(from).join(` ${to} `);
  out = out.replace(/\s+/g, " ").replace(/\s+([,)])/g, "$1").replace(/\(\s+/g, "(").trim();
  // English first, Chinese source after, when anything was translated.
  return out !== zh && /[A-Za-z]/.test(out) ? `${out} (${zh})` : zh;
}
