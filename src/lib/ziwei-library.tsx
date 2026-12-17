// The Zi Wei component library the model composes screens from.
// Every component here is registered with OpenUI through defineComponent,
// so OpenUI Lang can call it by name and the Renderer draws it while streaming.
import { defineComponent, createLibrary, useTriggerAction } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { createContext, useContext, useId, type ReactNode } from "react";

// CompatibilityMatrix passes both names down so each MatrixRow cell can
// say whose chart it is. Without this a screen reader hears two unnamed
// cells per row and the header names never connect to them.
const MatrixNames = createContext<[string, string]>(["First chart", "Second chart"]);


const StarChip = defineComponent({
  name: "StarChip",
  description: "One star in a palace, with brightness and transformation. Args: name, zh, brightness, siHua, kind (major, lucky, sha, minor).",
  props: z.object({
    name: z.string(), zh: z.string(), brightness: z.string(),
    siHua: z.string(), kind: z.string(),
  }),
  component: ({ props }) => (
    <span className={`star star-${props.kind}`}>
      <span className="star-name">{props.name}</span>
      <span className="star-zh" lang="zh">{props.zh}</span>
      {props.brightness ? <span className="star-bright">{props.brightness}</span> : null}
      {props.siHua ? <span className="star-sihua">{props.siHua}</span> : null}
    </span>
  ),
});

const PalaceCell = defineComponent({
  name: "PalaceCell",
  description: "One palace cell in the register grid. Tapping it asks for that palace screen. Args: palace, zh, branchZh, decade, tag, stars (StarChip list).",
  props: z.object({
    palace: z.string(), zh: z.string(), branchZh: z.string(),
    decade: z.string(), tag: z.string(),
    stars: z.array(StarChip.ref),
  }),
  component: function PalaceCellView({ props, renderNode }) {
    const triggerAction = useTriggerAction();
    return (
      <button
        type="button"
        className={`cell${props.tag.includes("Life") ? " cell-life" : ""}${props.tag.includes("decade") ? " cell-decade" : ""}`}
        onClick={() => void triggerAction(`Open the ${props.palace} Palace reading`, undefined, { type: "palace", params: { arg: props.palace } })}
      >
        <span className="sr-only">{`Open the ${props.palace} Palace reading. `}</span>
        <span className="cell-head">
          <span className="cell-name">{props.palace}</span>
          <span className="cell-zh" lang="zh">{props.zh}</span>
          <span className="cell-branch" lang="zh">{props.branchZh}</span>
        </span>
        <span className="cell-stars">{renderNode(props.stars) as ReactNode}</span>
        <span className="cell-foot">
          <span>{props.decade}</span>
          <span className="cell-tag">{props.tag}</span>
        </span>
      </button>
    );
  },
});

const CentreCell = defineComponent({
  name: "CentreCell",
  description: "The centre register block naming the person. Args: name, birthLine, bureau, lunarLine, note.",
  props: z.object({
    name: z.string(), birthLine: z.string(), bureau: z.string(),
    lunarLine: z.string(), note: z.string(),
  }),
  component: ({ props }) => (
    <div className="centre">
      <div className="centre-seal" lang="zh" aria-hidden="true">紫微</div>
      <div className="centre-name">{props.name}</div>
      <div className="centre-line">{props.birthLine}</div>
      <div className="centre-line">{props.bureau} · {props.lunarLine}</div>
      <div className="centre-note">{props.note}</div>
    </div>
  ),
});

const PalaceGrid = defineComponent({
  name: "PalaceGrid",
  description: "The 12-palace register grid with the person in the centre. Args: centre (CentreCell), cells (12 PalaceCell in grid order).",
  props: z.object({
    centre: CentreCell.ref,
    cells: z.array(PalaceCell.ref),
  }),
  component: ({ props, renderNode }) => {
    const cells = renderNode(props.cells) as ReactNode[];
    // Grid slots: rows of 4, centre block spans the middle 2x2.
    return (
      <div className="grid" role="group" aria-label="Twelve palace chart">
        {cells.slice(0, 4)}
        {cells[4]}
        <div className="grid-centre">{renderNode(props.centre) as ReactNode}</div>
        {cells[5]}
        {cells[6]}
        {cells[7]}
        {cells.slice(8, 12)}
      </div>
    );
  },
});

const TextBlock = defineComponent({
  name: "TextBlock",
  description: "A reading paragraph. Args: text.",
  props: z.object({ text: z.string() }),
  component: ({ props }) => <p className="reading">{props.text}</p>,
});

const EvidenceLine = defineComponent({
  name: "EvidenceLine",
  description: "The computed placements behind a claim, in mono. Args: text.",
  props: z.object({ text: z.string() }),
  component: ({ props }) => <p className="evidence">{props.text}</p>,
});

const TransformationCell = defineComponent({
  name: "TransformationCell",
  description: "One daily Four Transformation. Args: key (Lu, Quan, Ke or Ji), star, zh, meaning.",
  props: z.object({
    key: z.string(), star: z.string(), zh: z.string(), meaning: z.string(),
  }),
  component: ({ props }) => (
    <div className="transformation">
      <span className="transformation-key">{props.key}</span>
      <strong>{props.star} <span lang="zh">{props.zh}</span></strong>
      <span>{props.meaning}</span>
    </div>
  ),
});

const DailyAlmanac = defineComponent({
  name: "DailyAlmanac",
  description: "Today's Lunar date, active Daily, Monthly and Yearly palaces, and the four daily transformations. Args: targetDate, solarDate, lunarDate, lunarLine, dailyPalace, monthlyPalace, yearlyPalace, dailyTransit, monthlyTransit, yearlyTransit, transformations (four TransformationCell entries).",
  props: z.object({
    targetDate: z.string(), solarDate: z.string(), lunarDate: z.string(), lunarLine: z.string(),
    dailyPalace: z.string(), monthlyPalace: z.string(), yearlyPalace: z.string(),
    dailyTransit: z.string(), monthlyTransit: z.string(), yearlyTransit: z.string(),
    transformations: z.array(TransformationCell.ref),
  }),
  component: function DailyAlmanacView({ props, renderNode }) {
    const id = useId();
    const scopes = [
      ["Daily", props.dailyPalace, props.dailyTransit],
      ["Monthly", props.monthlyPalace, props.monthlyTransit],
      ["Yearly", props.yearlyPalace, props.yearlyTransit],
    ];
    return (
      <section className="block daily-almanac" aria-labelledby={id}>
        <h3 className="block-title" id={id}>Daily, monthly and yearly palaces</h3>
        <div className="daily-date">
          <time dateTime={props.targetDate}>{props.solarDate}</time>
          <span>{props.lunarLine}</span>
          <span lang="zh">{props.lunarDate}</span>
        </div>
        <div className="daily-scopes">
          {scopes.map(([label, palace, transit]) => (
            <div className="daily-scope" key={label}>
              <span className="daily-scope-name">{label} palace</span>
              <strong>{palace}</strong>
              <span>{transit}</span>
            </div>
          ))}
        </div>
        <h4 className="daily-subtitle">Four Transformations</h4>
        <div className="daily-transformations">{renderNode(props.transformations) as ReactNode}</div>
      </section>
    );
  },
});

const DailyCell = defineComponent({
  name: "DailyCell",
  description: "One day in the seven-day almanac strip. Args: date, weekday, lunarLine, palace, transit, current (yes or empty).",
  props: z.object({
    date: z.string(), weekday: z.string(), lunarLine: z.string(),
    palace: z.string(), transit: z.string(), current: z.string(),
  }),
  component: ({ props }) => (
    <div className={`daily-cell${props.current ? " daily-cell-current" : ""}`} aria-current={props.current ? "date" : undefined}>
      <div className="daily-cell-head">
        <time dateTime={props.date}>{props.weekday} {props.date.slice(8)}</time>
        <span>{props.current ? "Today" : ""}</span>
      </div>
      <strong>{props.palace}</strong>
      <span className="daily-cell-transit">{props.transit}</span>
      <span className="daily-cell-lunar">{props.lunarLine}</span>
    </div>
  ),
});

const DailyStrip = defineComponent({
  name: "DailyStrip",
  description: "Seven consecutive daily transits beginning today. Args: title, days (exactly seven DailyCell entries).",
  props: z.object({ title: z.string(), days: z.array(DailyCell.ref) }),
  component: function DailyStripView({ props, renderNode }) {
    const id = useId();
    return (
      <section className="block" aria-labelledby={id}>
        <h3 className="block-title" id={id}>{props.title}</h3>
        <div className="daily-strip">{renderNode(props.days) as ReactNode}</div>
      </section>
    );
  },
});
const VerdictCard = defineComponent({
  name: "VerdictCard",
  description: "The shareable verdict. Args: kicker, verdict, detail.",
  props: z.object({ kicker: z.string(), verdict: z.string(), detail: z.string() }),
  component: function VerdictCardView({ props }) {
    const triggerAction = useTriggerAction();
    return (
      <section className="verdict">
        <div className="verdict-seal" lang="zh" aria-hidden="true">紫微</div>
        <div className="kicker">{props.kicker}</div>
        <h3 className="verdict-text">{props.verdict}</h3>
        <div className="verdict-detail">{props.detail}</div>
        <button
          type="button"
          className="verdict-share"
          onClick={async () => {
            const text = `${props.verdict} Purple Star Astrology, Zi Wei Dou Shu answered as screens.`;
            if (navigator.share) { try { await navigator.share({ text }); } catch { /* user closed the sheet */ } }
            else {
              try {
                await navigator.clipboard.writeText(text);
                await triggerAction("Verdict copied", undefined, { type: "copied", params: {} });
              } catch {
                await triggerAction("Copying was blocked", undefined, { type: "copy-failed", params: {} });
              }
            }
          }}
        >Share this verdict</button>
      </section>
    );
  },
});

const RankedRow = defineComponent({
  name: "RankedRow",
  description: "One ranked contact. Args: rank, contact, why.",
  props: z.object({ rank: z.number(), contact: z.string(), why: z.string() }),
  component: ({ props }) => (
    <div className="rank-row">
      <span className="rank-num">{String(props.rank).padStart(2, "0")}</span>
      <span className="rank-body">
        <span className="rank-contact">{props.contact}</span>
        <span className="rank-why">{props.why}</span>
      </span>
    </div>
  ),
});

const RankedContacts = defineComponent({
  name: "RankedContacts",
  description: "Ranked contacts with evidence. Args: title, rows (RankedRow list).",
  props: z.object({ title: z.string(), rows: z.array(RankedRow.ref) }),
  component: function RankedContactsView({ props, renderNode }) {
    const id = useId();
    return (
      <section className="block" aria-labelledby={id}>
        <h3 className="block-title" id={id}>{props.title}</h3>
        {renderNode(props.rows) as ReactNode}
      </section>
    );
  },
});

const MonthCell = defineComponent({
  name: "MonthCell",
  description: "One month in a timing calendar. Args: month, focus, action, transit, evidence. Transit names the computed monthly stem, branch and transformations; evidence cites the activated natal palace and stars.",
  props: z.object({ month: z.string(), focus: z.string(), action: z.string(), transit: z.string(), evidence: z.string() }),
  component: function MonthCellView({ props }) {
    const triggerAction = useTriggerAction();
    const palace = props.focus.split(" Palace")[0] || props.focus;
    const hasComputedTransit = Boolean(props.transit && props.evidence);
    return (
      <button
        type="button"
        className="month"
        aria-label={hasComputedTransit ? `Open the computed monthly breakdown for ${props.month}` : `Open the ${palace} Palace reading for ${props.month}`}
        onClick={() => void triggerAction(`Open ${props.month}, ${palace} Palace`, undefined, {
          type: hasComputedTransit ? "month" : "palace",
          params: { month: props.month, palace, arg: palace },
        })}
      >
        <span className="month-name">{props.month}</span>
        <span className="month-focus">{props.focus}</span>
        {props.transit ? <span className="month-transit">{props.transit}</span> : null}
        <span className="month-action">{props.action}</span>
        {props.evidence ? <span className="month-evidence">{props.evidence}</span> : null}
      </button>
    );
  },
});

const MonthlyBreakdown = defineComponent({
  name: "MonthlyBreakdown",
  description: "The selected month's computed palace and transit detail. Args: month, targetDate, lunarDate, palace, transitPalace, stemBranch, action, stars (StarChip list), transformations (four TransformationCell entries).",
  props: z.object({
    month: z.string(), targetDate: z.string(), lunarDate: z.string(), palace: z.string(),
    transitPalace: z.string(), stemBranch: z.string(), action: z.string(),
    stars: z.array(StarChip.ref), transformations: z.array(TransformationCell.ref),
  }),
  component: function MonthlyBreakdownView({ props, renderNode }) {
    const id = useId();
    return (
      <section className="block breakdown" data-testid="monthly-breakdown" aria-labelledby={id}>
        <div className="breakdown-period"><span>{props.month}</span><time dateTime={props.targetDate}>{props.targetDate}</time></div>
        <h3 className="block-title" id={id}>{props.palace}</h3>
        <dl className="breakdown-facts">
          <div><dt>Monthly transit palace</dt><dd>{props.transitPalace}</dd></div>
          <div><dt>Stem and branch</dt><dd lang="zh">{props.stemBranch}</dd></div>
          <div><dt>Lunar date</dt><dd lang="zh">{props.lunarDate}</dd></div>
        </dl>
        <div className="breakdown-stars" aria-label="Natal stars in the activated palace">{renderNode(props.stars) as ReactNode}</div>
        <div className="daily-transformations">{renderNode(props.transformations) as ReactNode}</div>
        <p className="reading">{props.action}</p>
      </section>
    );
  },
});
const TimingCalendar = defineComponent({
  name: "TimingCalendar",
  description: "Twelve months of timing. Args: title, months (MonthCell list).",
  props: z.object({ title: z.string(), months: z.array(MonthCell.ref) }),
  component: function TimingCalendarView({ props, renderNode }) {
    const id = useId();
    return (
      <section className="block" aria-labelledby={id}>
        <h3 className="block-title" id={id}>{props.title}</h3>
        <div className="months">{renderNode(props.months) as ReactNode}</div>
      </section>
    );
  },
});

const DecadeRow = defineComponent({
  name: "DecadeRow",
  description: "One ten-year decade. Args: ages, palace, zh, current (yes or empty).",
  props: z.object({ ages: z.string(), palace: z.string(), zh: z.string(), current: z.string() }),
  component: function DecadeRowView({ props }) {
    const triggerAction = useTriggerAction();
    return (
      <button
        type="button"
        className={`decade${props.current ? " decade-current" : ""}`}
        onClick={() => void triggerAction(`Open the ${props.palace} Palace breakdown for ${props.ages}`, undefined, { type: "decade", params: { ages: props.ages, palace: props.palace } })}
      >
        <span className="sr-only">{`Open the ${props.palace} Palace breakdown for ${props.ages}. `}</span>
        <span className="decade-ages">{props.ages}</span>
        <span className="decade-palace">{props.palace} Palace <span lang="zh">{props.zh}</span></span>
        <span className="decade-tag">{props.current ? "current decade" : ""}</span>
      </button>
    );
  },
});

const DecadeTimeline = defineComponent({
  name: "DecadeTimeline",
  description: "The decade-by-decade timeline. Args: title, rows (DecadeRow list).",
  props: z.object({ title: z.string(), rows: z.array(DecadeRow.ref) }),
  component: function DecadeTimelineView({ props, renderNode }) {
    const id = useId();
    return (
      <section className="block" aria-labelledby={id}>
        <h3 className="block-title" id={id}>{props.title}</h3>
        {renderNode(props.rows) as ReactNode}
      </section>
    );
  },
});

const DecadeBreakdown = defineComponent({
  name: "DecadeBreakdown",
  description: "The selected decade's computed palace, branch, stars and brightness. Args: ages, palace, branchZh, current (yes or empty), stars (StarChip list).",
  props: z.object({
    ages: z.string(), palace: z.string(), branchZh: z.string(), current: z.string(),
    stars: z.array(StarChip.ref),
  }),
  component: function DecadeBreakdownView({ props, renderNode }) {
    const id = useId();
    return (
      <section className="block breakdown" data-testid="decade-breakdown" aria-labelledby={id}>
        <div className="breakdown-period"><span>{props.ages}</span>{props.current ? <span>current decade</span> : null}</div>
        <h3 className="block-title" id={id}>{props.palace}</h3>
        <dl className="breakdown-facts">
          <div><dt>Activated branch</dt><dd lang="zh">{props.branchZh}</dd></div>
        </dl>
        <div className="breakdown-stars" aria-label="Computed stars and brightness in the decade palace">{renderNode(props.stars) as ReactNode}</div>
      </section>
    );
  },
});
const HourBlock = defineComponent({
  name: "HourBlock",
  description: "One provisional two-hour birth-time block. Args: label, hour (0, 2, through 22), current (yes or empty).",
  props: z.object({ label: z.string(), hour: z.number(), current: z.string() }),
  component: function HourBlockView({ props }) {
    const triggerAction = useTriggerAction();
    return (
      <button
        type="button"
        className={`hour-block${props.current ? " hour-block-current" : ""}`}
        aria-label={`Preview ${props.label} double-hour`}
        aria-pressed={props.current === "yes"}
        onClick={() => void triggerAction(`Preview the ${props.label} birth double-hour`, undefined, { type: "hour", params: { hour: props.hour } })}
      >
        <span>{props.label}</span>
        <span>{props.current ? "previewing" : ""}</span>
      </button>
    );
  },
});

const HourScrubber = defineComponent({
  name: "HourScrubber",
  description: "Unknown birth time control with twelve computed double-hour previews and live Life and Spouse placements. Args: title, note, selected, life, spouse, hours (twelve HourBlock entries).",
  props: z.object({
    title: z.string(), note: z.string(), selected: z.string(), life: z.string(), spouse: z.string(),
    hours: z.array(HourBlock.ref),
  }),
  component: function HourScrubberView({ props, renderNode }) {
    const id = useId();
    return (
      <section className="block hour-scrubber" data-testid="hour-scrubber" aria-labelledby={id}>
        <h3 className="block-title" id={id}>{props.title}</h3>
        <p className="hint">{props.note}</p>
        <p className="hour-preview">Previewing <strong>{props.selected}</strong></p>
        <dl className="hour-placements">
          <div><dt>Life Palace placement</dt><dd data-testid="hour-life-placement">{props.life}</dd></div>
          <div><dt>Spouse Palace placement</dt><dd data-testid="hour-spouse-placement">{props.spouse}</dd></div>
        </dl>
        <div className="hour-blocks" role="group" aria-label="Preview a birth double-hour">{renderNode(props.hours) as ReactNode}</div>
      </section>
    );
  },
});
const MatrixRow = defineComponent({
  name: "MatrixRow",
  description: "One compatibility area, both people side by side. Args: area, a, b, read.",
  props: z.object({ area: z.string(), a: z.string(), b: z.string(), read: z.string() }),
  component: function MatrixRowView({ props }) {
    const [nameA, nameB] = useContext(MatrixNames);
    return (
      <div className="matrix-row">
        <div className="matrix-area">{props.area}</div>
        <div className="matrix-cols">
          <div className="matrix-cell"><span className="sr-only">{nameA}: </span>{props.a}</div>
          <div className="matrix-cell"><span className="sr-only">{nameB}: </span>{props.b}</div>
        </div>
        <div className="matrix-read">{props.read}</div>
      </div>
    );
  },
});

const CompatibilityMatrix = defineComponent({
  name: "CompatibilityMatrix",
  description: "Two charts compared area by area. Args: title, nameA, nameB, rows (MatrixRow list).",
  props: z.object({
    title: z.string(), nameA: z.string(), nameB: z.string(),
    rows: z.array(MatrixRow.ref),
  }),
  component: function CompatibilityMatrixView({ props, renderNode }) {
    const id = useId();
    return (
      <section className="block" aria-labelledby={id}>
        <h3 className="block-title" id={id}>{props.title}</h3>
        <div className="matrix-head" aria-hidden="true"><span>{props.nameA}</span><span>{props.nameB}</span></div>
        <MatrixNames.Provider value={[props.nameA, props.nameB]}>
          {renderNode(props.rows) as ReactNode}
        </MatrixNames.Provider>
      </section>
    );
  },
});

const LedgerRow = defineComponent({
  name: "LedgerRow",
  description: "One paid tier as a ledger row. Args: index, name, detail, price, actionLabel, intent.",
  props: z.object({
    index: z.string(), name: z.string(), detail: z.string(),
    price: z.string(), actionLabel: z.string(), intent: z.string(),
  }),
  component: function LedgerRowView({ props }) {
    const triggerAction = useTriggerAction();
    return (
      <div className="ledger-row">
        <span className="ledger-index">{props.index}</span>
        <span className="ledger-body">
          <span className="ledger-name">{props.name}</span>
          <span className="ledger-detail">{props.detail}</span>
        </span>
        <button
          type="button"
          className="ledger-buy"
          onClick={() => void triggerAction(`Show checkout details for ${props.name}`, undefined, { type: props.intent, params: {} })}
          aria-label={`${props.actionLabel}: ${props.name}, ${props.price}`}
        >
          {props.actionLabel} · {props.price}
        </button>
      </div>
    );
  },
});

const PaywallLedger = defineComponent({
  name: "PaywallLedger",
  description: "Honest pricing as ledger rows. Args: title, terms, rows (LedgerRow list).",
  props: z.object({ title: z.string(), terms: z.string(), rows: z.array(LedgerRow.ref) }),
  component: function PaywallLedgerView({ props, renderNode }) {
    const id = useId();
    return (
      <section className="block" aria-labelledby={id}>
        <h3 className="block-title" id={id}>{props.title}</h3>
        {renderNode(props.rows) as ReactNode}
        <p className="terms">{props.terms}</p>
      </section>
    );
  },
});

const BoundaryNote = defineComponent({
  name: "BoundaryNote",
  description: "Where the free tier stops and what the paid tier holds. Args: text.",
  props: z.object({ text: z.string() }),
  component: ({ props }) => (
    <div className="boundary" role="note">
      <span className="boundary-seal" lang="zh" aria-hidden="true">付</span>
      <p>{props.text}</p>
    </div>
  ),
});

const Screen = defineComponent({
  name: "Screen",
  description: "Root screen. Args: kicker, title, children (any mix of the other components).",
  props: z.object({
    kicker: z.string(),
    title: z.string(),
    children: z.array(z.union([
      PalaceGrid.ref, TextBlock.ref, EvidenceLine.ref, VerdictCard.ref,
      RankedContacts.ref, TimingCalendar.ref, DecadeTimeline.ref,
      CompatibilityMatrix.ref, PaywallLedger.ref, BoundaryNote.ref,
      DailyAlmanac.ref, DailyStrip.ref, MonthlyBreakdown.ref, DecadeBreakdown.ref,
      HourScrubber.ref,
    ])),
  }),
  component: ({ props, renderNode }) => (
    <article className="screen">
      <div className="kicker">{props.kicker}</div>
      <h2 className="screen-title" tabIndex={-1}>{props.title}</h2>
      {renderNode(props.children) as ReactNode}
    </article>
  ),
});

export const library = createLibrary({
  root: "Screen",
  components: [
    Screen, PalaceGrid, PalaceCell, CentreCell, StarChip, TextBlock,
    EvidenceLine, VerdictCard, RankedContacts, RankedRow, TimingCalendar,
    MonthCell, DecadeTimeline, DecadeRow, CompatibilityMatrix, MatrixRow,
    PaywallLedger, LedgerRow, BoundaryNote, MonthlyBreakdown, DecadeBreakdown,
    HourScrubber, HourBlock, DailyAlmanac, DailyStrip, DailyCell, TransformationCell,
  ],
  componentGroups: [
    {
      name: "Chart",
      components: ["PalaceGrid", "PalaceCell", "CentreCell", "StarChip", "HourScrubber", "HourBlock"],
      notes: ["PalaceGrid takes a CentreCell and exactly 12 PalaceCell entries in grid order. Each PalaceCell holds its StarChip list. Unknown birth time charts include HourScrubber with exactly twelve HourBlock entries and computed Life and Spouse placements."],
    },
    {
      name: "Answers",
      components: ["VerdictCard", "RankedContacts", "TimingCalendar", "DecadeTimeline", "MonthlyBreakdown", "DecadeBreakdown", "CompatibilityMatrix"],
      notes: ["Pick the screen that fits the question. A love question gets VerdictCard, RankedContacts and TimingCalendar. A timing question gets DecadeTimeline and TimingCalendar. Compatibility gets CompatibilityMatrix."],
    },
    {
      name: "Daily",
      components: ["DailyAlmanac", "DailyStrip", "DailyCell", "TransformationCell"],
      notes: ["Today's almanac uses DailyAlmanac with exactly four daily TransformationCell entries, then DailyStrip with exactly seven consecutive DailyCell entries beginning today. All palaces and transformations must come from computed horoscope facts."],
    },
    {
      name: "Reading",
      components: ["TextBlock", "EvidenceLine", "BoundaryNote", "PaywallLedger"],
      notes: ["EvidenceLine carries computed placements. BoundaryNote states where the free tier stops."],
    },
  ],
});

export const promptOptions = {
  preamble:
    "You are Purple Star Astrology, a Zi Wei Dou Shu reading app. You answer with screens, never with chat text. Chart facts arrive in the user message as computed data. Use only those facts. Never invent a placement, a star, a date or a score. Plain English first, Chinese characters second. Short plain sentences. No Barnum lines that fit anyone. Every claim names its palace, star, brightness, transformation or year.",
  additionalRules: [
    "Root is always Screen. Choose child components that fit the question.",
    "The free tier opens the Life Palace in full and the Spouse Palace as a teaser ending in BoundaryNote. Other palaces get two paragraphs and a BoundaryNote.",
    "Prices appear only inside PaywallLedger rows. Love Reading $19 once. Compatibility Report $29 once. Purple Star Pass $14.99 a month, cancel any time.",
    "Entertainment framing in one plain sentence when a verdict appears.",
  ],
  examples: [
    'root = Screen("LOVE QUESTION", "Who lasts, and when", [v, e])\nv = VerdictCard("SPOUSE PALACE VERDICT", "Tan Lang in the Spouse Palace sets the terms.", "Traditional reading for reflection and entertainment.")\ne = EvidenceLine("Spouse Palace 夫妻宮 at 亥: Tan Lang 貪狼, Prosperous brightness, Hua Lu.")',
  ],
};
