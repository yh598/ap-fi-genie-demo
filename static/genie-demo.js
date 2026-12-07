const WOS_TARGETS = { national: 10, store: 6 };

/** Demo catalog — division → category → mid-level (not full UC assortment). */
const DEMO_CATALOG = [
  {
    division: "Nike Running",
    categories: [
      {
        category: "Footwear",
        midlevels: [
          { id: "vomero", label: "Vomero", view: "vomero", full: true },
          { id: "nmp_run", label: "Nike Running (mid-level rollup)", view: "nmp", full: true },
          { id: "pegasus", label: "Pegasus", view: "vomero", stubTitle: "Pegasus · United States · NMP" },
        ],
      },
      {
        category: "Apparel",
        midlevels: [
          {
            id: "fleece_tops",
            label: "Fleece Tops",
            view: "vomero",
            stubTitle: "Fleece Tops · United States · NMP",
          },
        ],
      },
    ],
  },
  {
    division: "Training",
    categories: [
      {
        category: "Footwear",
        midlevels: [{ id: "metcon", label: "Metcon", view: "vomero", stubTitle: "Metcon · United States · NDDC" }],
      },
    ],
  },
  {
    division: "Sportswear",
    categories: [
      {
        category: "Footwear",
        midlevels: [{ id: "dunk", label: "Dunk", view: "nmp", stubTitle: "Dunk · United States · NMP" }],
      },
      {
        category: "Apparel",
        midlevels: [{ id: "club_fleece", label: "Club Fleece", view: "vomero", stubTitle: "Club Fleece · United States · NDDC" }],
      },
    ],
  },
];

function findMidlevel(division, category, midId) {
  const div = DEMO_CATALOG.find((d) => d.division === division);
  const cat = div?.categories.find((c) => c.category === category);
  return cat?.midlevels.find((m) => m.id === midId) || null;
}

function catalogPaths() {
  return DEMO_CATALOG.flatMap((d) =>
    d.categories.flatMap((c) => c.midlevels.map((m) => ({ division: d.division, category: c.category, mid: m }))),
  );
}

let catalogDivision = "Nike Running";
let catalogCategory = "Footwear";
let catalogMidId = "vomero";

const DEMO_MARKETS = ["United States"];
const DEMO_CHANNELS = [
  {
    id: "nddc",
    label: "NDDC",
    measure: "Net demand units",
    basis: "Direct",
    midView: "vomero",
    catalogMidId: "vomero",
  },
  {
    id: "nmp",
    label: "NMP · MCCF",
    measure: "Net sales units",
    basis: "MCCF gross-up",
    midView: "nmp",
    catalogMidId: "nmp_run",
  },
  { id: "nso", label: "NSO", measure: "Net demand units", basis: "Direct", midView: "vomero", catalogMidId: "vomero" },
  { id: "nvs", label: "NVS", measure: "Net sales units", basis: "POS", midView: "vomero", catalogMidId: "vomero", demoOnly: true },
];

let scopeMarket = "United States";
let scopeChannel = "nddc";
/** National AP: supply + assignment at DC (not broad region). */
const DEMO_DCS = [
  { id: "all", label: "All DCs" },
  { id: "Dayton DC", label: "Dayton DC" },
  { id: "Memphis DC", label: "Memphis DC" },
  { id: "Los Angeles DC", label: "Los Angeles DC" },
  { id: "El Paso DC", label: "El Paso DC" },
  { id: "New Jersey DC", label: "New Jersey DC" },
];
let scopeSupplyDc = "all";
/** National Vomero: DC rows vs planning-region rollup (DPP demo). */
let supplyGeoBreakdown = "dc";
const VOMERO_DC_REGION = {
  "Dayton DC": "Central",
  "Memphis DC": "Southeast",
  "Los Angeles DC": "West",
  "El Paso DC": "South",
  "New Jersey DC": "Northeast",
};
const VOMERO_SUPPLY_REGION_OPTS = [
  { id: "all", label: "All regions" },
  { id: "Northeast", label: "Northeast" },
  { id: "Southeast", label: "Southeast" },
  { id: "West", label: "West" },
  { id: "Central", label: "Central" },
  { id: "South", label: "South" },
];
const ASSIGNMENT_HORIZON_LABEL = "Next 8 weeks · HO2026";

const DEMO_PROMPTS = [
  "What is store-level inventory for Vomero doors (switch Store lens)?",
  "For Vomero, is the forward run rate continuing the recent band or reverting toward season average?",
  "What is weeks of supply for Vomero and which geos are below target?",
  "What share of division and national does Vomero represent?",
  "Which style-colors drive Vomero mid-level, and what model path do they use?",
  "Where does assignment not match demand (high need, low or zero allocation)?",
  "Where does assignment not match demand at Dayton DC?",
  "What is unconstrained consumer demand, and how is it different from inventory or receipts?",
  "For NDDC versus NMP, should I use net demand or net sales units?",
  "How has the weekly trend changed for Nike Running at NMP mid-level this season?",
  "Should we increase the forecast for Nike Running next month?",
];

const SERIES_WEEKS = 164;
const FORECAST_HORIZON = 16;

function seasonMultiplier(isoWeek) {
  if (isoWeek >= 45 || isoWeek <= 2) return 1.38;
  if (isoWeek >= 38) return 1.18;
  if (isoWeek >= 20 && isoWeek <= 32) return 0.92;
  return 1.0;
}

/** Synthetic weekly actuals + forward forecast, ~3+ years (2023 W20 → 2026 forward). */
function buildWeeklySeries(baseLevel, growthPerWeek, forecastWeeks) {
  let year = 2023;
  let isoWeek = 20;
  const total = SERIES_WEEKS;
  const forecastStart = total - forecastWeeks;
  const out = [];
  for (let i = 0; i < total; i++) {
    const label = `${year}-W${String(isoWeek).padStart(2, "0")}`;
    const trend = 1 + growthPerWeek * i;
    const wave = 0.98 + (i % 11) * 0.004;
    const level = baseLevel * seasonMultiplier(isoWeek) * trend * wave;
    const isForecast = i >= forecastStart;
    if (isForecast) {
      const uplift = isoWeek >= 38 && isoWeek <= 43 ? 1.06 : 1.02;
      out.push({ week: label, year, isoWeek, season: year >= 2026 ? "HO2026" : year === 2025 ? "HO2025" : "HO2024", a: 0, f: level * uplift });
    } else {
      out.push({ week: label, year, isoWeek, season: year >= 2026 ? "HO2026" : year === 2025 ? "HO2025" : "HO2024", a: level, f: 0 });
    }
    isoWeek += 1;
    if (isoWeek > 52) {
      isoWeek = 1;
      year += 1;
    }
  }
  return out;
}

const VOMERO_WEEKLY = buildWeeklySeries(38.5, 0.00055, FORECAST_HORIZON);
const NMP_WEEKLY = buildWeeklySeries(268, 0.00085, FORECAST_HORIZON);

function lyHistoryFromSeries(series) {
  const byYearWeek = new Map();
  series.forEach((p) => {
    const v = p.a > 0 ? p.a : p.f;
    byYearWeek.set(`${p.year}-${p.isoWeek}`, v);
  });
  return series.map((p) => {
    const ly = byYearWeek.get(`${p.year - 1}-${p.isoWeek}`);
    const self = p.a > 0 ? p.a : p.f;
    return { week: p.week, ly: ly ?? self * 0.91 };
  });
}

function vomeroLyHistory() {
  return lyHistoryFromSeries(VOMERO_WEEKLY);
}

function nmpLyHistory() {
  return lyHistoryFromSeries(NMP_WEEKLY);
}

const VOMERO_META = {
  title: "Vomero · United States · NDDC",
  subtitle: "Mid-level · HO2026 · NET_DEMAND_UNITS · DIRECT",
  demand_profile: "Stable",
  confidence: "High data sufficiency",
  division_pct: 4.2,
  national_pct: 1.1,
  hierarchy: "4.2% of Nike Running division · 1.1% of NA footwear (synthetic)",
  model_path: [
    { step: "Star DP", detail: "Mid-level model (demand prior at mid-level grain)" },
    { step: "TSAP", detail: "Style-color level model · weekly trajectory (gold path)" },
    { step: "Disaggregation", detail: "Style-color share & size-curve split × mid-level" },
  ],
  filters: ["Persona: NDDC", "Measure: Net demand units", "Basis: Direct", "Horizon: HO2026"],
  kpis: [
    { label: "Season actualized (HO2026 · units)", value: "287K", delta: "+4.2% vs LY" },
    { label: "Forward 8-wk forecast (units)", value: "448K", delta: "Run rate ↑" },
    { label: "Demand profile", value: "Stable", delta: "Low volatility" },
  ],
};

const NMP_META = {
  title: "Nike Running · United States · Nike Marketplace Partners",
  subtitle: "Mid-level · HO2026 · NET_SALES_UNITS · MCCF",
  demand_profile: "Volatile",
  confidence: "Moderate — wholesale lumpiness",
  division_pct: 18.6,
  national_pct: 6.8,
  hierarchy: "18.6% of Nike Running division · 6.8% of NA wholesale (synthetic)",
  model_path: [
    { step: "Star DP", detail: "Mid-level wholesale prior" },
    { step: "Regression", detail: "Silver path · partner mix" },
    { step: "MCCF gross-up", detail: "Partner receipts alignment" },
  ],
  filters: ["Persona: NMP", "Measure: Net sales units", "Basis: MCCF gross-up", "Horizon: HO2026"],
  kpis: [
    { label: "Season actualized (HO2026 · units)", value: "2.09M", delta: "+1.1% vs LY" },
    { label: "Peak week (forward)", value: "522K", delta: "W40 seasonal lift" },
    { label: "Demand profile", value: "Volatile", delta: "Partner mix shifts" },
  ],
};

const VOMERO_SC = [
  { sc: "554724-136", name: "Vomero 17 · Black", share: 28, tier: "gold", path: "Star DP → TSAP → SC", fwd: 15.2, allocated: 12 },
  { sc: "554724-401", name: "Vomero 17 · Photon", share: 22, tier: "gold", path: "Star DP → TSAP → SC", fwd: 11.9, allocated: 14 },
  { sc: "554724-102", name: "Vomero 17 · White", share: 18, tier: "silver", path: "Regression → SC fallback", fwd: 9.8, allocated: 9 },
  { sc: "554724-800", name: "Vomero 17 · Grey", share: 14, tier: "silver", path: "Regression → SC fallback", fwd: 7.6, allocated: 4 },
  { sc: "554724-048", name: "Vomero 17 · Navy", share: 10, tier: "bronze", path: "Legacy SC prior", fwd: 5.4, allocated: 8 },
  { sc: "554724-291", name: "Vomero 17 · Olive", share: 8, tier: "bronze", path: "Legacy SC prior", fwd: 4.3, allocated: 0 },
];

const NMP_SC = [
  { sc: "DV1742-100", name: "Pegasus · White", share: 35, tier: "gold", path: "Star DP → TSAP", fwd: 145, allocated: 150 },
  { sc: "DV1742-001", name: "Pegasus · Black", share: 30, tier: "gold", path: "Star DP → TSAP", fwd: 124, allocated: 118 },
  { sc: "DV1742-401", name: "Pegasus · Blue", share: 20, tier: "silver", path: "Regression", fwd: 83, allocated: 90 },
  { sc: "DV1742-600", name: "Pegasus · Red", share: 15, tier: "bronze", path: "Legacy SC", fwd: 62, allocated: 55 },
];

const VOMERO_SUPPLY = {
  total_inventory: 186,
  geo: [
    { geo: "Dayton DC", inventory: 52, allocated: 22 },
    { geo: "Memphis DC", inventory: 48, allocated: 35 },
    { geo: "Los Angeles DC", inventory: 62, allocated: 55 },
    { geo: "El Paso DC", inventory: 28, allocated: 12 },
    { geo: "New Jersey DC", inventory: 44, allocated: 41 },
  ],
};

const VOMERO_STORE_DOORS = [
  { door: "0001234 · Boston · NSO", region: "Northeast", climate: "Cold", sizeRun: "M9–13", inventory: 6.2, allocated: 4, demandIdx: 1.08 },
  { door: "0001456 · New York · NSO", region: "Northeast", climate: "Cold", sizeRun: "M8–14", inventory: 8.1, allocated: 7, demandIdx: 1.12 },
  { door: "0002101 · Chicago · NSO", region: "Central", climate: "Cold", sizeRun: "M9–13", inventory: 5.4, allocated: 3, demandIdx: 1.05 },
  { door: "0002888 · Atlanta · NVS", region: "Southeast", climate: "Mild", sizeRun: "M7–12", inventory: 3.8, allocated: 9, demandIdx: 0.98 },
  { door: "0003012 · Miami · NVS", region: "Southeast", climate: "Warm", sizeRun: "M7–11", inventory: 4.2, allocated: 5, demandIdx: 1.15 },
  { door: "0004020 · LA · NSO", region: "West", climate: "Mild", sizeRun: "M8–13", inventory: 7.5, allocated: 8, demandIdx: 1.02 },
  { door: "0004155 · Portland · NSO", region: "West", climate: "Cold/Wet", sizeRun: "M9–13", inventory: 6.8, allocated: 6, demandIdx: 1.01 },
  { door: "0005100 · Dallas · NVS", region: "South", climate: "Warm", sizeRun: "M8–12", inventory: 4.9, allocated: 6, demandIdx: 0.96 },
  { door: "0005222 · Denver · NSO", region: "West", climate: "Cold", sizeRun: "M9–14", inventory: 5.1, allocated: 4, demandIdx: 1.07 },
  { door: "0006011 · Seattle · NSO", region: "West", climate: "Cold/Wet", sizeRun: "M9–13", inventory: 6.0, allocated: 5, demandIdx: 1.04 },
];

const NMP_SUPPLY = {
  total_inventory: 4320,
  geo: [
    { geo: "Northeast", inventory: 980, allocated: 920 },
    { geo: "Southeast", inventory: 1050, allocated: 1010 },
    { geo: "West", inventory: 1180, allocated: 1100 },
    { geo: "Central / Midwest", inventory: 910, allocated: 880 },
  ],
};

const VOMERO_ASSIGNMENT = [
  { dc: "Dayton DC", demand_rank: 1, signal: 98, allocated: 22, gap: "high" },
  { dc: "El Paso DC", demand_rank: 2, signal: 85, allocated: 0, gap: "critical" },
  { dc: "Memphis DC", demand_rank: 3, signal: 88, allocated: 35, gap: "ok" },
  { dc: "Los Angeles DC", demand_rank: 4, signal: 92, allocated: 95, gap: "low" },
  { dc: "New Jersey DC", demand_rank: 5, signal: 81, allocated: 8, gap: "high" },
];

const NMP_ASSIGNMENT = [
  { geo: "Northeast wholesale", demand_rank: 1, signal: 95, allocated: 210, gap: "ok", note: "" },
  { geo: "Southeast wholesale", demand_rank: 2, signal: 90, allocated: 195, gap: "ok", note: "" },
];


const SEASON_MONTHS = [
  { name: "Jul", idx: "0.92" },
  { name: "Aug", idx: "0.88" },
  { name: "Sep", idx: "0.95" },
  { name: "Oct", idx: "1.02" },
  { name: "Nov", idx: "1.95", peak: true },
  { name: "Dec", idx: "2.05", peak: true },
];

let tab = "midlevel";
let midView = "vomero";
let planningLens = "national";
let selectedStoreDoor = "0001456";
const demoStoreRecApproved = new Set();

const STORE_MAP_ZONES = [
  { id: "Northeast", label: "NE", stores: ["0001234", "0001456"] },
  { id: "Southeast", label: "SE", stores: ["0002888", "0003012", "0005100"] },
  { id: "West", label: "West", stores: ["0004020", "0004155", "0005222", "0006011"] },
  { id: "Central", label: "Central", stores: ["0002101"] },
];

/** Per-store recommendation rows (DC → door). */
function storeRecommendationsFor(doorRow) {
  const trend = doorRow.demandIdx >= 1.05 ? "Historical sales trending up" : "Stable sales band";
  const supply =
    doorRow.allocated < doorRow.inventory * 0.9 ? "Supply below demand at door" : "On-hand above forward run rate";
  return [
    {
      id: `${doorRow.door}-inc`,
      sc: "554724-136",
      name: "Vomero 17 · Black",
      verb: "increase",
      delta: "+12%",
      units: "1.1K",
      why: doorRow.demandIdx >= 1.05 ? `${supply}; ${trend}` : supply,
    },
    {
      id: `${doorRow.door}-dec`,
      sc: "554724-102",
      name: "Vomero 17 · White",
      verb: "decrease",
      delta: "-6%",
      units: "0.4K",
      why: doorRow.climate === "Warm" || doorRow.climate === "Mild"
        ? "On-hand above 6-wk forward (warm climate)"
        : "On-hand above forward at this door",
    },
    {
      id: `${doorRow.door}-add`,
      sc: "554724-291",
      name: "Vomero 17 · Olive",
      verb: "add",
      delta: "new",
      units: "0.5K",
      why: trend,
    },
    {
      id: `${doorRow.door}-rm`,
      sc: "554724-048",
      name: "Vomero 17 · Navy",
      verb: "remove",
      delta: "exclude",
      units: "—",
      why: "Low sell-through vs peer SCs (demo)",
    },
  ];
}
let historyRange = "3y";
let selectedSc = "554724-136";
const demoApprovedAssignments = new Set();
/** After Approve: show allocation matched to signal (demo only). */
const demoAssignmentAllocOverrides = {};
const demoScPlanOverrides = {};
const demoDcProductAllocOverrides = {};
const demoDcProductApproved = new Set();

const DC_PRODUCT_WEIGHT = {
  "Dayton DC": 1.0,
  "Memphis DC": 0.88,
  "Los Angeles DC": 1.05,
  "El Paso DC": 0.72,
  "New Jersey DC": 0.94,
};
let thread = [
  {
    role: "bot",
    text:
      "Ask about demand, supply, WOS, assignment, and style-color disaggregation on this dashboard.",
  },
];
let agentChatMode = "unknown";
let chatBusy = false;

const REFUSAL_FORECAST_OVERRIDE =
  "I cannot recommend or apply a forecast override from this workspace. I can explain the sourced curve, run-rate band, and planning insights shown on the dashboard.";

function wosTarget() {
  return WOS_TARGETS[planningLens] ?? WOS_TARGETS.national;
}

function norm(q) {
  return q.toLowerCase().replace(/\s+/g, " ").trim();
}

function demoAnswerLocal(question, ctx) {
  const q = norm(question);
  const ctab = ctx?.tab || tab;
  const mv = ctx?.mid_view || midView;
  const meta = mv === "nmp" ? NMP_META : VOMERO_META;
  const series = mv === "nmp" ? NMP_WEEKLY : VOMERO_WEEKLY;
  const scaleK = mv === "nmp";

  if (/\b(override|increase|decrease|should we ).*forecast\b/.test(q) && !q.includes("inventory")) {
    return REFUSAL_FORECAST_OVERRIDE;
  }
  if (q.includes("unconstrained") && (q.includes("supply") || q.includes("receipt") || q.includes("inventory") || q.includes("different"))) {
    return (
      "Unconstrained consumer demand is the demand-first planning signal (what customers want), shown in the demand curve. " +
      "It is not inventory on hand, receipts, or o9 allocation. This workspace juxtaposes demand with supply for insights; it does not execute replenishment."
    );
  }
  if (q.includes("nddc") && q.includes("nmp") && (q.includes("net demand") || q.includes("net sales") || q.includes("measure"))) {
    return (
      "NDDC: use net demand units on the direct basis. NMP / store personas: net sales units (NMP wholesale: specify MCCF or POS). Do not blend measures in one total."
    );
  }
  if (q.includes("data sufficiency") || q.includes("confidence") || q.includes("demand profile")) {
    const meta = mv === "nmp" ? NMP_META : VOMERO_META;
    return `Demand profile: ${meta.demand_profile}. Data sufficiency: ${meta.confidence} (synthetic UAT labels — same fields as Forecast Intelligence Genie).`;
  }
  if (q.includes("model path") || q.includes("model onion") || (q.includes("which model") && q.includes("vomero"))) {
    const steps = meta.model_path.map((s) => `${s.step}: ${s.detail}`).join(" → ");
    return `Model path (synthetic, explain-only): ${steps}. SC-level tiers (gold / silver / bronze) are on the Style colors tab.`;
  }
  if (q.includes("continu") && q.includes("revert") || (q.includes("run rate") && q.includes("vomero"))) {
    const adj = plannerAdjustment(series, scaleK);
    return (
      `Recent settled run rate ~${adj.recentDisplay}/wk vs this-season average ~${adj.seasonAvgDisplay}/wk; forward ~${adj.forwardDisplay}/wk. ` +
      `Insight: ${adj.message} (does not apply overrides).`
    );
  }
  if (q.includes("weeks of supply") || q.includes("wos") || (q.includes("inventory") && q.includes("vomero"))) {
    const supply = mv === "nmp" ? NMP_SUPPLY : VOMERO_SUPPLY;
    const w = supplySnapshot(series, supply, scaleK);
    const tgt = ctx?.wos_target_weeks ?? wosTarget();
    const lowGeos = w.geo.filter((g) => g.wos < tgt).map((g) => g.geo);
    return (
      `On-hand ~${w.totalInventoryDisplay} vs forward ~${w.runRateDisplay}/wk → ~${w.wosWeeks.toFixed(1)} weeks of supply (target ${tgt}). ` +
      (lowGeos.length ? `Geos below target: ${lowGeos.join(", ")}. Consider more allocation vs holding other SC/mid-levels.` : "At/above target at rollup.") +
      " o9 execution not changed here."
    );
  }
  if (q.includes("assignment") || q.includes("allocate") && q.includes("gap")) {
    const rows = mv === "nmp" ? NMP_ASSIGNMENT : VOMERO_ASSIGNMENT;
    const bad = rows.filter((r) => r.gap === "critical" || r.gap === "high");
  return (
      `Assignment gaps (synthetic DC): ${bad.map((r) => assignmentActionCopy(r).text).join("; ") || "none flagged"}. ` +
      "Approve in the Assignment tab to demo match-to-signal."
    );
  }
  if (q.includes("disagg") || q.includes("sc share") || ((q.includes("style-color") || q.includes("style color")) && q.includes("drive"))) {
    const sc = mv === "nmp" ? NMP_SC : VOMERO_SC;
    const top = sc.slice(0, 3).map((r) => `${r.sc} ${r.share}%`).join(", ");
    return `Top SC shares of mid-level (synthetic): ${top}. Implied SC forward = mid run rate × share% — see Style colors tab.`;
  }
  if (q.includes("assortment")) {
    return "Assortment depth is not on this demo build — use the Assignment tab (demand vs o9 allocation by geo) or ask here for narrative only.";
  }
  if (q.includes("approve") && (q.includes("snle") || q.includes("assignment") || q.includes("allocation"))) {
    return (
      "Demo approve sends a simulated SNLE payload only (logged in this browser). " +
      "Open the Assignment tab, approve flagged rows, or use batch Approve — no o9/SAP writes."
    );
  }
  if (q.includes("store") && (q.includes("inventory") || q.includes("door"))) {
    return (
      `Store grid (synthetic): ${VOMERO_STORE_DOORS.length} doors — toggle Store & retailer lens to see door-level WOS. ` +
      "Use the Store lens for door-level supply vs demand."
    );
  }
  if (q.includes("share") && (q.includes("division") || q.includes("national") || q.includes("market"))) {
    return (
      `Hierarchy (synthetic): ${meta.division_pct}% of division · ${meta.national_pct}% of NA ${mv === "nmp" ? "wholesale" : "footwear"} rollup. ` +
      "Use with inventory panel when prioritizing mid-levels."
    );
  }
  if (q.includes("below") && (q.includes("target") || q.includes("geo"))) {
    const supply = mv === "nmp" ? NMP_SUPPLY : VOMERO_SUPPLY;
    const w = supplySnapshot(series, supply, scaleK);
    const tgt = wosTarget();
    const lows = w.geo.filter((g) => g.wos < tgt);
    if (!lows.length) return `No geos below ${tgt}-week WOS target.`;
    return lows.map((g) => `${g.geo}: ~${g.wos.toFixed(1)} wks`).join("; ");
  }
  if (q.includes("mccf") || (q.includes("nike running") && q.includes("trend"))) {
    return (
      "Nike Running · NMP · mid-level · net sales · MCCF: settled ~267K–318K; forward peaks W40 ~522K. Supply WOS healthy on synthetic slice."
    );
  }
  if (q.includes("vomero") && q.includes("trend")) {
    return (
      "Vomero · NDDC · mid-level: settled ~42–46K/wk; forward high-50Ks. WOS below national 10-wk target — see supply panel."
    );
  }
  if (q.includes("554724") && (q.includes("season") || q.includes("seasonal"))) {
    return "554724-136 seasonality: Nov index 1.95, Dec 2.05 peak (synthetic). Model path: Star DP → TSAP → SC (gold).";
  }
  return null;
}

function activeCatalogMid() {
  return findMidlevel(catalogDivision, catalogCategory, catalogMidId) || findMidlevel("Nike Running", "Footwear", "vomero");
}

function activeViewMeta() {
  const base = midView === "vomero" ? { ...VOMERO_META } : { ...NMP_META };
  const ch = activeChannel();
  const pick = activeCatalogMid();
  const midLabel = pick?.label || (midView === "vomero" ? "Vomero" : "Nike Running");
  base.title = `${midLabel} · ${scopeMarket} · ${ch.label.replace(" · demo", "").split(" · ")[0]}`;
  if (pick?.stubTitle) {
    base.title = pick.stubTitle;
    base.subtitle = `Mid-level · HO2026 · demo re-label · ${catalogDivision} › ${catalogCategory}`;
    base.hierarchy = `${catalogDivision} › ${catalogCategory} › ${pick.label} (synthetic slice — not full catalog data)`;
  } else if (pick) {
    base.hierarchy = `${catalogDivision} › ${catalogCategory} › ${pick.label} · ${base.division_pct}% division · ${base.national_pct}% national (synthetic)`;
  }
  return base;
}

function syncMidViewFromCatalog() {
  const pick = activeCatalogMid();
  if (pick?.view) midView = pick.view;
  if (midView !== "vomero") {
    supplyGeoBreakdown = "dc";
    scopeSupplyDc = "all";
  }
}

function renderCatalogNav() {
  const el = document.getElementById("catalog-nav");
  const note = document.getElementById("catalog-demo-note");
  if (!el) return;
  const divisions = DEMO_CATALOG.map((d) => d.division);
  const div = DEMO_CATALOG.find((d) => d.division === catalogDivision) || DEMO_CATALOG[0];
  const categories = div.categories.map((c) => c.category);
  const cat = div.categories.find((c) => c.category === catalogCategory) || div.categories[0];
  const mids = cat.midlevels;

  const opts = (items, selected) =>
    items.map((v) => `<option value="${escapeHtml(v)}"${v === selected ? " selected" : ""}>${escapeHtml(v)}</option>`).join("");

  const midOpts = mids
    .map(
      (m) =>
        `<option value="${escapeHtml(m.id)}"${m.id === catalogMidId ? " selected" : ""}>${escapeHtml(m.label)}${
          m.full ? "" : " · demo"
        }</option>`,
    )
    .join("");

  el.className = "catalog-nav fi-filter-row";
  el.innerHTML = [
    scopePillSelect("Division", "catalog-division", opts(divisions, catalogDivision)),
    scopePillSelect("Category", "catalog-category", opts(categories, catalogCategory)),
    scopePillSelect("Mid-level", "catalog-midlevel", midOpts),
  ].join("");

  const pick = activeCatalogMid();
  if (note) note.hidden = !!(pick?.full);

  el.querySelector("#catalog-division")?.addEventListener("change", (e) => {
    catalogDivision = e.target.value;
    const d = DEMO_CATALOG.find((x) => x.division === catalogDivision);
    catalogCategory = d?.categories[0]?.category || catalogCategory;
    catalogMidId = d?.categories[0]?.midlevels[0]?.id || catalogMidId;
    syncMidViewFromCatalog();
    renderCatalogNav();
    renderDashboard();
  });
  el.querySelector("#catalog-category")?.addEventListener("change", (e) => {
    catalogCategory = e.target.value;
    const d = DEMO_CATALOG.find((x) => x.division === catalogDivision);
    const c = d?.categories.find((x) => x.category === catalogCategory);
    catalogMidId = c?.midlevels[0]?.id || catalogMidId;
    syncMidViewFromCatalog();
    renderCatalogNav();
    renderDashboard();
  });
  el.querySelector("#catalog-midlevel")?.addEventListener("change", (e) => {
    catalogMidId = e.target.value;
    syncMidViewFromCatalog();
    renderCatalogNav();
    renderDashboard();
  });
}

function activeWeeklySeries() {
  if (tab === "assignment") return midView === "vomero" ? VOMERO_WEEKLY : NMP_WEEKLY;
  if (tab !== "midlevel" && tab !== "style_colors") return [];
  return midView === "vomero" ? VOMERO_WEEKLY : NMP_WEEKLY;
}

function activeSupply() {
  return midView === "vomero" ? VOMERO_SUPPLY : NMP_SUPPLY;
}

function rollupVomeroSupplyByRegion(supply) {
  const byRegion = new Map();
  for (const row of supply.geo) {
    const region = VOMERO_DC_REGION[row.geo] || "Other";
    const cur = byRegion.get(region) || { geo: region, inventory: 0, allocated: 0 };
    cur.inventory += row.inventory;
    cur.allocated += row.allocated;
    byRegion.set(region, cur);
  }
  const geo = [...byRegion.values()].sort((a, b) => b.inventory - a.inventory);
  return { total_inventory: supply.total_inventory, geo };
}

function activeScList() {
  return midView === "vomero" ? VOMERO_SC : NMP_SC;
}

function activeAssignment() {
  return midView === "vomero" ? VOMERO_ASSIGNMENT : NMP_ASSIGNMENT;
}

function dcProductRowId(dc, sc) {
  return `dc-prod-${dc.replace(/\s+/g, "-")}-${sc}`;
}

/** Synthetic style-color inventory + signal at a DC (disagg × DC weight). */
function dcProductRows(dcName, series, scaleK) {
  const w = DC_PRODUCT_WEIGHT[dcName] ?? 1;
  const runRate = forwardRunRate(series);
  const fmt = (v) => (scaleK ? Math.round(v) : Math.round(v * 10) / 10);
  return activeScList().map((row, i) => {
    const implied = scaleK ? row.fwd * w : ((runRate * row.share) / 100) * w;
    const signal = fmt(implied * (1 + (i % 2) * 0.06));
    let onHand = fmt(row.allocated * w * 0.75);
    let alloc = fmt(row.allocated * w * 0.35);
    if (dcName === "Dayton DC" && row.sc === "554724-291") alloc = 0;
    if (dcName === "El Paso DC" && row.sc === "554724-136") alloc = fmt(alloc * 0.5);
    const id = dcProductRowId(dcName, row.sc);
    if (demoDcProductAllocOverrides[id] != null) alloc = demoDcProductAllocOverrides[id];
    const gap = alloc < signal * 0.85;
    return { id, dc: dcName, sc: row.sc, name: row.name, onHand, signal, allocated: alloc, gap };
  });
}

function dcProductActionCopy(row) {
  if (!row.gap || demoDcProductApproved.has(row.id)) {
    return { text: "No change", canApprove: false };
  }
  return {
    text: `Match allocation (${row.allocated} → ${row.signal}${midView === "nmp" ? "K" : ""})`,
    canApprove: true,
  };
}

function activeLy() {
  return midView === "vomero" ? vomeroLyHistory() : nmpLyHistory();
}

function forwardRunRate(series) {
  const fwd = series.filter((w) => w.f > 0);
  if (!fwd.length) return 0;
  return fwd.reduce((s, w) => s + w.f, 0) / fwd.length;
}

function recentActualRunRate(series) {
  const act = series.filter((w) => w.a > 0);
  if (!act.length) return 0;
  const tail = act.slice(-4);
  return tail.reduce((s, w) => s + w.a, 0) / tail.length;
}

function seasonAvgRunRate(series) {
  const ho = series.filter((w) => w.a > 0 && w.season === "HO2026");
  const act = ho.length ? ho : series.filter((w) => w.a > 0).slice(-52);
  if (!act.length) return 0;
  return act.reduce((s, w) => s + w.a, 0) / act.length;
}

function seriesForChart(series) {
  if (historyRange === "1y") return series.slice(-52);
  if (historyRange === "season") return series.filter((w) => w.season === "HO2026");
  return series;
}

function lyForChartSlice(fullSeries, slice) {
  const lyFull = lyHistoryFromSeries(fullSeries);
  const start = fullSeries.length - slice.length;
  return lyFull.slice(start);
}

function rangeCaption() {
  if (historyRange === "1y") return "1 year · scroll for detail";
  if (historyRange === "season") return "HO2026 season";
  return "3+ years (2023–2026)";
}

function plannerAdjustment(series, scaleK) {
  const recent = recentActualRunRate(series);
  const seasonAvg = seasonAvgRunRate(series);
  const forward = forwardRunRate(series);
  const fmt = (v) => (scaleK ? `${Math.round(v)}K` : `${v.toFixed(1)}K`);
  let message;
  if (forward > recent * 1.05 && forward > seasonAvg) {
    message = "Forward band is above recent actuals and season average — panel suggests continuing the elevated trajectory unless inventory constrains.";
  } else if (forward < seasonAvg * 0.98) {
    message = "Forward sits below season average — insight frame is revert-toward-mean; validate with demand profile.";
  } else {
    message = "Forward is in line with recent run rate (~continue band).";
  }
  return {
    recent,
    seasonAvg,
    forward,
    recentDisplay: fmt(recent),
    seasonAvgDisplay: fmt(seasonAvg),
    forwardDisplay: fmt(forward),
    message,
  };
}

function supplySnapshot(series, supply, scaleK) {
  const runRate = forwardRunRate(series);
  const scoped = scopedSupplyInventory(supply);
  const totalInv = scoped.total;
  const wosWeeks = runRate > 0 ? totalInv / runRate : 0;
  const fmt = (v) => (scaleK ? `${Math.round(v)}K` : `${Number(v).toFixed(0)}K`);
  const geo = scoped.geo.map((row) => {
    const wos = runRate > 0 ? row.inventory / runRate : 0;
    return { ...row, wos, inventoryDisplay: fmt(row.inventory), allocatedDisplay: fmt(row.allocated) };
  });
  return {
    runRate,
    runRateDisplay: fmt(runRate),
    totalInventory: totalInv,
    totalInventoryDisplay: fmt(totalInv),
    wosWeeks,
    geo,
  };
}

/** Store lens rolls doors to regions; national uses DC (or NMP region) rows from synthetic supply. */
function resolvedSupply() {
  if (planningLens === "store" && midView === "vomero") {
    const byRegion = new Map();
    for (const d of VOMERO_STORE_DOORS) {
      const cur = byRegion.get(d.region) || { geo: d.region, inventory: 0, allocated: 0 };
      cur.inventory += d.inventory;
      cur.allocated += d.allocated;
      byRegion.set(d.region, cur);
    }
    const geo = [...byRegion.values()];
    return { total_inventory: geo.reduce((s, g) => s + g.inventory, 0), geo };
  }
  let supply = activeSupply();
  if (planningLens === "national" && midView === "vomero" && supplyGeoBreakdown === "region") {
    supply = rollupVomeroSupplyByRegion(supply);
  }
  return supply;
}

function supplyScopeFactor(supply) {
  if (planningLens === "national" && scopeSupplyDc !== "all") {
    const row = supply.geo.find((g) => g.geo === scopeSupplyDc);
    if (row && supply.total_inventory > 0) return row.inventory / supply.total_inventory;
  }
  if (planningLens === "store" && midView === "vomero") {
    const door = activeStoreDoor();
    const total = supply.total_inventory || 1;
    return door.inventory / total;
  }
  return 1;
}

function scopedSupplyInventory(supply) {
  const factor = supplyScopeFactor(supply);
  const geo = supply.geo.map((row) => ({
    ...row,
    inventory: row.inventory * factor,
    allocated: row.allocated * factor,
  }));
  return { total: supply.total_inventory * factor, geo };
}

function supplyScopeLabel(supply) {
  if (planningLens === "national" && scopeSupplyDc !== "all") return scopeSupplyDc;
  if (planningLens === "store" && midView === "vomero") {
    const door = activeStoreDoor();
    return door.region || door.door;
  }
  if (planningLens === "national" && midView === "vomero" && supplyGeoBreakdown === "region") {
    return scopeSupplyDc !== "all" ? scopeSupplyDc : "all regions";
  }
  return planningLens === "store" ? "all regions" : "all DCs";
}

function supplyScopeFilterOptions() {
  if (planningLens === "national" && midView === "vomero" && supplyGeoBreakdown === "region") {
    return VOMERO_SUPPLY_REGION_OPTS;
  }
  return DEMO_DCS;
}

function supplyScopeFilterLabel() {
  if (planningLens === "national" && midView === "vomero" && supplyGeoBreakdown === "region") {
    return "Region";
  }
  return "DC";
}

function scInventoryDcRows(scRow, series, scaleK) {
  const unit = scaleK ? "K" : "";
  return DEMO_DCS.filter((d) => d.id !== "all").map((d) => {
    const pr = dcProductRows(d.id, series, scaleK).find((r) => r.sc === scRow.sc);
    if (!pr) return null;
    return {
      dc: d.label,
      onHand: pr.onHand,
      allocated: pr.allocated,
      signal: pr.signal,
      gap: pr.gap,
    };
  }).filter(Boolean);
}

/** Synthetic on-hand trajectory: receipts vs implied sell-through from demand curve. */
function buildWeeklyInventorySeries(demandSeries, startInventory, share = 1) {
  let inv = startInventory * share * 0.9;
  return demandSeries.map((p, i) => {
    const demand = (p.a > 0 ? p.a : p.f) || 0;
    const receipt = demand * (0.32 + (i % 9) * 0.02);
    const target = demand * (wosTarget() + (i % 5) * 0.15);
    inv = Math.max(demand * 3, inv + receipt - demand * 0.88 + (target - inv) * 0.06);
    return { week: p.week, isoWeek: p.isoWeek, year: p.year, inv, demand };
  });
}

function renderDemandInventoryChart(containerId, demandSlice, supply, scaleK, share = 1) {
  const el = document.getElementById(containerId);
  if (!el || !demandSlice.length) return;
  const factor = supplyScopeFactor(supply) * share;
  const invSlice = buildWeeklyInventorySeries(demandSlice, supply.total_inventory, factor);
  const h = 148;
  const pad = { l: 12, r: 12, t: 8, b: 26 };
  const step = Math.max(4, Math.min(8, Math.floor(900 / Math.max(demandSlice.length, 1))));
  const w = Math.max(640, pad.l + pad.r + demandSlice.length * step);
  const max = Math.max(...demandSlice.map((p) => p.a || p.f || 0), ...invSlice.map((p) => p.inv), 1);
  const n = demandSlice.length;
  const x = (i) => pad.l + i * step;
  const y = (v) => pad.t + (1 - v / max) * (h - pad.t - pad.b);
  const barW = Math.max(1.5, step * 0.3);
  const bars = demandSlice
    .map((p, i) => {
      const v = p.a || p.f;
      if (!v) return "";
      const cx = x(i);
      const y0 = y(v);
      const bh = h - pad.b - y0;
      const cls = p.a ? "actual" : "forecast";
      return `<rect class="combo-bar ${cls}" x="${(cx - barW / 2).toFixed(1)}" y="${y0.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="0.5"/>`;
    })
    .join("");
  let invPath = "";
  invSlice.forEach((p, i) => {
    invPath += `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.inv).toFixed(1)} `;
  });
  const labelEvery = historyRange === "season" ? 2 : historyRange === "1y" ? 4 : 13;
  const labels = demandSlice
    .map((p, i) => {
      if (i % labelEvery !== 0 && i !== n - 1) return "";
      const short = p.isoWeek === 1 ? String(p.year) : `W${p.isoWeek}`;
      return `<text x="${x(i)}" y="${h - 4}" class="line-label" text-anchor="middle">${short}</text>`;
    })
    .join("");
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" class="line-svg" role="img" aria-label="Demand and inventory time series">
    <g class="combo-bars">${bars}</g>
    <path class="line-inventory" d="${invPath}" fill="none"/>
    ${labels}
  </svg>`;
  const scroll = el.closest(".chart-scroll");
  if (scroll) scroll.scrollLeft = scroll.scrollWidth;
}

function renderSupplyTimeSeries(demandSlice, supply, scaleK) {
  const cap = document.getElementById("supply-chart-caption");
  if (cap) {
    const unit = scaleK ? "K units" : "K units";
    cap.textContent = `Weekly demand vs on-hand inventory · ${supplyScopeLabel(supply)} · ${unit}`;
  }
  renderDemandInventoryChart("supply-chart-combined", demandSlice, supply, scaleK, 1);
}

function contextPayload() {
  const meta = activeViewMeta();
  const series = activeWeeklySeries().length ? activeWeeklySeries() : VOMERO_WEEKLY;
  const scaleK = midView === "nmp";
  return {
    tab,
    mid_view: midView,
    catalog: { division: catalogDivision, category: catalogCategory, midlevel_id: catalogMidId },
    planning_lens: planningLens,
    season: "HO2026",
    geo: "United States",
    region: "North America",
    wos_target_weeks: wosTarget(),
    dashboard: {
      title: meta.title,
      subtitle: meta.subtitle,
      filters: meta.filters,
      demand_profile: meta.demand_profile,
      confidence: meta.confidence,
      kpis: meta.kpis,
      division_pct: meta.division_pct,
      national_pct: meta.national_pct,
      model_path: meta.model_path,
      weekly: series,
      supply: supplySnapshot(series, resolvedSupply(), scaleK),
      style_colors: activeScList(),
      dc_products:
        planningLens === "national" && scopeSupplyDc !== "all"
          ? dcProductRows(scopeSupplyDc, series, scaleK)
          : [],
      assignment: activeAssignment(),
      planner_adjustment: plannerAdjustment(series, scaleK),
      store_doors: midView === "vomero" ? VOMERO_STORE_DOORS : [],
      demo_approvals: { assignments: [...demoApprovedAssignments] },
      hierarchy: meta.hierarchy,
    },
    mode: "ap_intelligence_synthetic_prototype",
  };
}

function chatEndpoints() {
  const fromMeta = document.querySelector('meta[name="ap-fi-chat-fallback"]')?.getAttribute("content");
  const fromGlobal = typeof window.__FI_CHAT_URL__ === "string" ? window.__FI_CHAT_URL__ : "";
  const list = ["/api/chat", fromMeta, fromGlobal].map((s) => (s || "").trim()).filter(Boolean);
  return [...new Set(list)];
}

async function parseResponse(res) {
  const text = await res.text();
  if (!text) return { ok: res.ok, data: {}, status: res.status };
  try {
    return { ok: res.ok, data: JSON.parse(text), status: res.status };
  } catch {
    return { ok: false, data: { error: text.slice(0, 200) }, status: res.status };
  }
}

async function requestChat(question, segment) {
  let lastErr = "No chat endpoint";
  for (const url of chatEndpoints()) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, segment }),
      });
      const { data, status } = await parseResponse(res);
      if (res.ok && data.answer) return { answer: data.answer, via: url, mode: data.mode || "unknown" };
      if (status === 405 || status === 404) {
        lastErr = data.error || `HTTP ${status} at ${url}`;
        continue;
      }
      lastErr = data.error || `HTTP ${status}`;
    } catch (err) {
      lastErr = String(err);
    }
  }
  return { error: lastErr };
}

function formatUnits(v, scaleK) {
  if (scaleK) return `${Math.round(v)}K`;
  return `${Number(v).toFixed(1)}K`;
}

function formatTotalK(v, scaleK) {
  if (scaleK && v >= 1000) return `${(v / 1000).toFixed(2)}M`;
  return formatUnits(v, scaleK);
}

function kpisFromSeries(series, scaleK, template) {
  const hoActuals = series.filter((w) => w.a > 0 && w.season === "HO2026");
  const actualPool = hoActuals.length ? hoActuals : series.filter((w) => w.a > 0).slice(-26);
  const actualSum = actualPool.reduce((s, w) => s + w.a, 0);
  const forward = series.filter((w) => w.f > 0);
  const forward8 = forward.slice(0, 8).reduce((s, w) => s + w.f, 0);
  const out = template.map((k) => ({ ...k }));
  out[0] = { ...out[0], value: formatTotalK(actualSum, scaleK) };
  if (out[1].label.toLowerCase().includes("forward 8")) {
    out[1] = { ...out[1], value: formatTotalK(forward8, scaleK) };
  } else if (out[1].label.toLowerCase().includes("peak week")) {
    const peak = forward.reduce((b, w) => (w.f > b.f ? w : b), forward[0]);
    out[1] = { ...out[1], value: formatUnits(peak.f, scaleK), delta: `${peak.week} seasonal lift` };
  }
  return out;
}

function escapeHtml(t) {
  return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderDemandScopeNote() {
  const el = document.getElementById("demand-scope-note");
  if (!el) return;
  if (tab !== "midlevel") {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  const supply =
    planningLens === "store"
      ? `store <strong>${escapeHtml(activeStoreDoor().door)}</strong>`
      : `DC <strong>${scopeSupplyDc === "all" ? "rollup" : escapeHtml(scopeSupplyDc)}</strong>`;
  el.innerHTML = `Demand chart = national mid-level aggregate. Supply &amp; assignment follow ${supply}.`;
}

function renderModelPath(meta) {
  const el = document.getElementById("model-path-mid");
  if (!el) return;
  el.innerHTML = meta.model_path
    .map(
      (s, i) =>
        `<li><span class="step-num">${i + 1}</span><strong>${escapeHtml(s.step)}</strong> — ${escapeHtml(s.detail)}</li>`,
    )
    .join("");
}

function renderCombinedChart(data, lyData, scaleK) {
  const el = document.getElementById("weekly-chart-combined");
  const scroll = document.getElementById("chart-scroll");
  if (!el) return;
  const h = 172;
  const pad = { l: 12, r: 12, t: 10, b: 28 };
  const step = Math.max(4, Math.min(8, Math.floor(900 / Math.max(data.length, 1))));
  const w = Math.max(640, pad.l + pad.r + data.length * step);
  const max = Math.max(...data.flatMap((p, i) => [p.a, p.f, lyData[i]?.ly || 0]), 1);
  const n = data.length;
  const x = (i) => pad.l + i * step;
  const y = (v) => pad.t + (1 - v / max) * (h - pad.t - pad.b);
  const barW = Math.max(1.5, step * 0.32);
  const bars = data
    .map((p, i) => {
      const cx = x(i);
      let out = "";
      if (p.a) {
        const y0 = y(p.a);
        const bh = h - pad.b - y0;
        out += `<rect class="combo-bar actual" x="${(cx - barW).toFixed(1)}" y="${y0.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="0.5"/>`;
      }
      if (p.f) {
        const y0 = y(p.f);
        const bh = h - pad.b - y0;
        out += `<rect class="combo-bar forecast" x="${cx.toFixed(1)}" y="${y0.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="0.5"/>`;
      }
      return out;
    })
    .join("");
  let lyPath = "";
  lyData.forEach((p, i) => {
    lyPath += `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.ly).toFixed(1)} `;
  });
  let actPath = "";
  let fcPath = "";
  data.forEach((p, i) => {
    if (p.a) actPath += `${actPath ? "L" : "M"}${x(i).toFixed(1)},${y(p.a).toFixed(1)} `;
    if (p.f) fcPath += `${fcPath ? "L" : "M"}${x(i).toFixed(1)},${y(p.f).toFixed(1)} `;
  });
  const labelEvery = historyRange === "season" ? 2 : historyRange === "1y" ? 4 : 13;
  const labels = data
    .map((p, i) => {
      if (i % labelEvery !== 0 && i !== n - 1) return "";
      const short = p.isoWeek === 1 ? String(p.year) : `W${p.isoWeek}`;
      return `<text x="${x(i)}" y="${h - 6}" class="line-label" text-anchor="middle">${short}</text>`;
    })
    .join("");
  const yearLines = data
    .map((p, i) => (p.isoWeek === 1 ? `<line x1="${x(i)}" x2="${x(i)}" y1="${pad.t}" y2="${h - pad.b}" class="year-line"/>` : ""))
    .join("");
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" class="line-svg" role="img" aria-label="Weekly demand bars and lines">
    ${yearLines}
  <g class="combo-bars">${bars}</g>
  <path class="line-ly" d="${lyPath}" fill="none"/>
  <path class="line-actual" d="${actPath}" fill="none"/>
  <path class="line-forecast" d="${fcPath}" fill="none"/>
  ${labels}
  </svg>`;
  if (scroll) scroll.scrollLeft = scroll.scrollWidth;
}

function renderPlannerInsight(series, scaleK) {
  const el = document.getElementById("planner-insight");
  if (!el) return;
  const adj = plannerAdjustment(series, scaleK);
  el.innerHTML = `
    <h3>Planner adjustment frame</h3>
    <p class="insight-line"><strong>Recent run rate</strong> ${escapeHtml(adj.recentDisplay)}/wk ·
    <strong>Season avg</strong> ${escapeHtml(adj.seasonAvgDisplay)}/wk ·
    <strong>Forward</strong> ${escapeHtml(adj.forwardDisplay)}/wk</p>
    <p class="insight-msg">${escapeHtml(adj.message)}</p>`;
}

function renderKpis(meta) {
  const row = document.getElementById("kpi-row");
  if (!row) return;
  const kpis = meta.kpis || [];
  row.className = "kpi-row fi-kpi-grid";
  row.innerHTML = kpis
    .map(
      (k, i) => `<article class="kpi card-surface fi-kpi-card ${FI_KPI_TONES[i % FI_KPI_TONES.length] || ""}">
        <p class="kpi-label">${escapeHtml(k.label)}</p>
        <p class="kpi-value">${escapeHtml(k.value)}</p>
        <p class="kpi-delta">${escapeHtml(k.delta)}</p>
      </article>`,
    )
    .join("");
}

function activeChannel() {
  return DEMO_CHANNELS.find((c) => c.id === scopeChannel) || DEMO_CHANNELS[0];
}

function applyScopeChannel(channelId) {
  scopeChannel = channelId;
  const ch = activeChannel();
  if (ch.catalogMidId) catalogMidId = ch.catalogMidId;
  if (ch.midView) midView = ch.midView;
  const pick = findMidlevel(catalogDivision, catalogCategory, catalogMidId);
  if (pick) {
    const div = DEMO_CATALOG.find((d) => d.categories.some((c) => c.midlevels.some((m) => m.id === ch.catalogMidId)));
    if (div) {
      catalogDivision = div.division;
      for (const cat of div.categories) {
        if (cat.midlevels.some((m) => m.id === ch.catalogMidId)) {
          catalogCategory = cat.category;
          break;
        }
      }
    }
  }
  syncMidViewFromCatalog();
}

function scopePillSelect(key, id, optionsHtml) {
  return `<div class="fi-filter-field">
    <label class="fi-filter-label" for="${escapeHtml(id)}">${escapeHtml(key)}</label>
    <select id="${escapeHtml(id)}" class="fi-filter-select" aria-label="${escapeHtml(key)}">${optionsHtml}</select>
  </div>`;
}

function scopePillStatic(key, value) {
  return `<div class="fi-filter-field">
    <span class="fi-filter-label">${escapeHtml(key)}</span>
    <span class="fi-filter-static">${escapeHtml(value)}</span>
  </div>`;
}

const FI_KPI_TONES = ["fi-kpi-tone-navy", "fi-kpi-tone-blue", "fi-kpi-tone-green"];

function renderExecutiveStrip() {
  const el = document.getElementById("fi-executive-strip");
  if (!el) return;
  const lens =
    planningLens === "national"
      ? "National AP at mid-level demand; o9 supply and Match/Approve at ~6 DCs."
      : "Store & retailer lens — door-level increase/decrease/add/remove vs national baseline.";
  el.innerHTML = `
    <article class="fi-exec-col"><h3>What is happening?</h3><p>${lens} <strong>Not</strong> ship-to-partner.</p></article>
    <article class="fi-exec-col"><h3>Where to focus</h3><p><strong>Demand &amp; supply</strong> tab for curves; <strong>DC table</strong> for wholesale pipeline; <strong>Assignment</strong> for gaps.</p></article>
    <article class="fi-exec-col"><h3>Which layer</h3><p>Tab 1 <strong>mid-level</strong> · Tab 2 <strong>style-color</strong> disagg · Tab 3 <strong>DC assignment</strong>.</p></article>
    <article class="fi-exec-col"><h3>Horizon</h3><p><strong>${escapeHtml(ASSIGNMENT_HORIZON_LABEL)}</strong> · demo approve → SNLE simulation only.</p></article>`;
}

function renderFilters(_meta) {
  const el = document.getElementById("filter-row");
  if (!el) return;
  const ch = activeChannel();
  const lensOpts = [
    { id: "national", label: "National AP" },
    { id: "store", label: "Store & retailer" },
  ]
    .map((o) => `<option value="${o.id}"${planningLens === o.id ? " selected" : ""}>${escapeHtml(o.label)}</option>`)
    .join("");
  const channels = DEMO_CHANNELS.map(
    (c) =>
      `<option value="${escapeHtml(c.id)}"${c.id === scopeChannel ? " selected" : ""}>${escapeHtml(c.label.replace(" · MCCF", ""))}${
        c.demoOnly ? "" : ""
      }</option>`,
  ).join("");
  const dcOpts = supplyScopeFilterOptions()
    .map(
      (g) =>
        `<option value="${escapeHtml(g.id)}"${g.id === scopeSupplyDc ? " selected" : ""}>${escapeHtml(g.label)}</option>`,
    )
    .join("");
  const storeOpts = VOMERO_STORE_DOORS.map((d) => {
    const id = d.door.split("·")[0].trim();
    const short = d.door.replace(/^\d+\s*·\s*/, "");
    return `<option value="${escapeHtml(id)}"${id === selectedStoreDoor ? " selected" : ""}>${escapeHtml(short)}</option>`;
  }).join("");
  el.className = "filters fi-filter-row";
  const marketOpts = DEMO_MARKETS.map(
    (m) => `<option value="${escapeHtml(m)}"${m === scopeMarket ? " selected" : ""}>${escapeHtml(m)}</option>`,
  ).join("");
  const pills = [
    scopePillSelect("Lens", "scope-lens", lensOpts),
    scopePillSelect("Market", "scope-market", marketOpts),
    scopePillSelect("Persona", "scope-channel", channels),
    scopePillStatic("Measure", ch.measure),
    scopePillStatic("Basis", ch.basis),
    scopePillStatic("Horizon", "HO2026"),
  ];
  if (planningLens === "national") {
    pills.push(scopePillSelect(supplyScopeFilterLabel(), "scope-dc", dcOpts));
  } else {
    pills.push(scopePillSelect("Store", "scope-store-pill", storeOpts));
  }
  el.innerHTML = pills.join("");

  el.querySelector("#scope-lens")?.addEventListener("change", (e) => {
    setLens(e.target.value);
  });
  el.querySelector("#scope-market")?.addEventListener("change", (e) => {
    scopeMarket = e.target.value;
    renderFilters();
    renderDashboard();
  });
  el.querySelector("#scope-channel")?.addEventListener("change", (e) => {
    applyScopeChannel(e.target.value);
    renderCatalogNav();
    renderFilters();
    renderDashboard();
  });
  el.querySelector("#scope-dc")?.addEventListener("change", (e) => {
    scopeSupplyDc = e.target.value;
    renderFilters();
    renderDashboard();
  });
  el.querySelector("#scope-store-pill")?.addEventListener("change", (e) => {
    selectedStoreDoor = e.target.value;
    renderStoreLensWorkspace();
    renderFilters();
    renderDashboard();
  });
}

function renderSupplyPanel(series, supply, scaleK) {
  const panel = document.getElementById("supply-panel");
  const kpisEl = document.getElementById("supply-kpis");
  const alertEl = document.getElementById("wos-alert");
  const allocEl = document.getElementById("alloc-by-geo");
  const threshEl = document.getElementById("wos-threshold-label");
  const lensHint = document.getElementById("wos-lens-hint");
  if (!panel || !supply || !series.length) {
    if (panel) panel.hidden = true;
    return;
  }
  panel.hidden = tab !== "midlevel";
  const allocWrap = document.getElementById("alloc-by-geo");
  if (allocWrap) allocWrap.hidden = false;
  const head = panel.querySelector(".supply-head");
  if (head) {
    const showToggle = planningLens === "national" && midView === "vomero";
    head.innerHTML = `<div class="supply-head-row">
      <div>
        <h3>Supply · inventory &amp; allocation</h3>
        <p class="meta supply-sub">Read-only · inventory qty &amp; weekly demand vs on-hand</p>
      </div>
      ${
        showToggle
          ? `<div class="supply-geo-toggle" role="group" aria-label="Supply breakdown">
        <button type="button" class="supply-geo-btn${supplyGeoBreakdown === "dc" ? " active" : ""}" data-supply-geo="dc">By DC</button>
        <button type="button" class="supply-geo-btn${supplyGeoBreakdown === "region" ? " active" : ""}" data-supply-geo="region">By region</button>
      </div>`
          : ""
      }
    </div>`;
    head.querySelectorAll("[data-supply-geo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        supplyGeoBreakdown = btn.dataset.supplyGeo;
        scopeSupplyDc = "all";
        renderFilters();
        renderDashboard();
      });
    });
  }
  const tgt = wosTarget();
  if (threshEl) threshEl.textContent = String(tgt);
  const lensSuffix =
    planningLens === "store"
      ? " (store · region)"
      : supplyGeoBreakdown === "region"
        ? " (national · region)"
        : " (national · DC)";
  if (lensHint) lensHint.textContent = lensSuffix;

  const snap = supplySnapshot(series, supply, scaleK);
  let geoRows = snap.geo;
  let focus = snap;
  if (scopeSupplyDc !== "all") {
    geoRows = snap.geo.filter((g) => g.geo === scopeSupplyDc);
    const row = geoRows[0];
    if (row) {
      focus = {
        ...snap,
        totalInventoryDisplay: row.inventoryDisplay,
        wosWeeks: row.wos,
        runRateDisplay: snap.runRateDisplay,
      };
    }
  }
  const wosLow = focus.wosWeeks < tgt;
  const scopeOpts = supplyScopeFilterOptions();
  const geoCap =
    scopeSupplyDc !== "all"
      ? ` · ${scopeOpts.find((g) => g.id === scopeSupplyDc)?.label || scopeSupplyDc}`
      : supplyGeoBreakdown === "region"
        ? " · all regions"
        : " · all DCs";
  kpisEl.innerHTML = `
    <article class="supply-kpi"><p class="supply-kpi-label">On-hand${escapeHtml(geoCap)}</p><p class="supply-kpi-value">${escapeHtml(focus.totalInventoryDisplay)}</p></article>
    <article class="supply-kpi"><p class="supply-kpi-label">Forward run rate</p><p class="supply-kpi-value">${escapeHtml(focus.runRateDisplay)}/wk</p></article>
    <article class="supply-kpi ${wosLow ? "alert" : "ok"}"><p class="supply-kpi-label">Weeks of supply</p><p class="supply-kpi-value">${focus.wosWeeks.toFixed(1)} wks</p></article>`;

  alertEl.hidden = false;
  alertEl.className = "wos-alert";
  alertEl.removeAttribute("style");
  if (wosLow) {
    alertEl.innerHTML = `<strong>Below ${tgt}-week target.</strong> ~${focus.wosWeeks.toFixed(1)} weeks on hand — demo: more o9 units into <strong>DC / wholesale pipeline</strong> for this geo (not direct ship to marketplace).`;
  } else {
    alertEl.style.background = "#ecfdf3";
    alertEl.style.borderColor = "#6ce9a6";
    alertEl.style.color = "#027a48";
    alertEl.innerHTML = `At/above ${tgt}-week target for selected scope.`;
  }

  const geoCol =
    planningLens === "store" || (planningLens === "national" && midView === "nmp")
      ? "Region"
      : supplyGeoBreakdown === "region"
        ? "Region"
        : "DC / geo";
  const rowClickable = planningLens === "national" && midView === "vomero";
  allocEl.innerHTML = `<table>
    <thead><tr><th>${geoCol}</th><th>Inventory (qty)</th><th>Allocated (o9)</th><th>WOS</th></tr></thead>
    <tbody>${geoRows
      .map((g) => {
        const cls = g.wos < tgt ? "row-alert" : "";
        const sel = scopeSupplyDc !== "all" && g.geo === scopeSupplyDc ? " row-selected" : "";
        const clickCls = rowClickable ? " dc-row-clickable" : "";
        const dcAttr = rowClickable ? ` data-dc="${escapeHtml(g.geo)}"` : "";
        const title = rowClickable
          ? supplyGeoBreakdown === "dc"
            ? ' title="Click to scope chart and drill products"'
            : ' title="Click to scope chart to this region"'
          : "";
        return `<tr class="${cls}${sel}${clickCls}"${dcAttr}${title}><td>${escapeHtml(g.geo)}</td><td class="num">${g.inventoryDisplay}</td><td class="num">${g.allocatedDisplay}</td><td class="num">${g.wos.toFixed(1)}</td></tr>`;
      })
      .join("")}</tbody></table>`;
  if (rowClickable) {
    allocEl.querySelectorAll("tr[data-dc]").forEach((tr) => {
      tr.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        scopeSupplyDc = tr.dataset.dc;
        renderFilters();
        renderDashboard();
      });
    });
  }
  const foot = panel.querySelector(".supply-foot");
  if (foot) {
    foot.innerHTML =
      `WOS target: <strong id="wos-threshold-label">${tgt}</strong> weeks` +
      `<span id="wos-lens-hint">${lensSuffix}</span>` +
      ` · Inventory qty by ${geoCol.toLowerCase()}. Compare demand vs on-hand in the chart above.`;
  }
  renderSupplyTimeSeries(seriesForChart(series), supply, scaleK);
  renderDcProductDrill(series, scaleK);
  renderStoreInventory(series, scaleK);
}

function renderDcProductDrill(series, scaleK) {
  const wrap = document.getElementById("dc-product-drill");
  const body = document.getElementById("dc-product-drill-body");
  if (!wrap || !body) return;
  const show =
    planningLens === "national" &&
    scopeSupplyDc !== "all" &&
    tab === "midlevel" &&
    supplyGeoBreakdown === "dc" &&
    DEMO_DCS.some((d) => d.id === scopeSupplyDc);
  wrap.hidden = !show;
  if (!show) return;
  const dc = scopeSupplyDc;
  const rows = dcProductRows(dc, series, scaleK);
  const unit = scaleK ? "K" : "";
  body.innerHTML = `
    <h3>Products at ${escapeHtml(dc)}</h3>
    <p class="meta">Style-color grain · ${escapeHtml(ASSIGNMENT_HORIZON_LABEL)} · click another DC row above to switch</p>
    <div class="alloc-table-wrap"><table>
      <thead><tr><th>Style-color</th><th>On-hand</th><th>Demand signal</th><th>o9 alloc</th><th>Action</th></tr></thead>
      <tbody>${rows
        .map((r) => {
          const act = dcProductActionCopy(r);
          const approved = demoDcProductApproved.has(r.id);
          const cls = act.canApprove && !approved ? "row-alert" : "";
          const alloc = approved ? r.signal : r.allocated;
          return `<tr class="${cls}">
            <td>${escapeHtml(r.sc)}<br><span class="sc-name">${escapeHtml(r.name)}</span></td>
            <td class="num">${r.onHand}${unit}</td>
            <td class="num">${r.signal}${unit}</td>
            <td class="num">${alloc}${unit}${approved ? " ✓" : ""}</td>
            <td class="action-cell">${
              act.canApprove && !approved
                ? `<span class="action-copy">${escapeHtml(act.text)}</span>
                   <button type="button" class="btn-approve-mini dc-prod-approve" data-id="${escapeHtml(r.id)}">Approve</button>`
                : `<span class="action-copy muted">${escapeHtml(approved ? "Matched" : act.text)}</span>`
            }</td>
          </tr>`;
        })
        .join("")}</tbody></table></div>`;
  body.querySelectorAll(".dc-prod-approve").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const row = rows.find((x) => x.id === btn.dataset.id);
      if (!row) return;
      openApproveDialog(
        "Approve DC product allocation (demo)",
        `${dc} · ${row.sc}: match o9 allocation to demand signal ${row.signal}${unit}. Demo only.`,
        () => {
          demoDcProductApproved.add(row.id);
          demoDcProductAllocOverrides[row.id] = row.signal;
          thread.push({
            role: "bot",
            text: `[Demo] ${dc}: matched ${row.sc} allocation to ${row.signal}${unit} signal.`,
          });
          renderThread();
          renderDcProductDrill(series, scaleK);
        },
      );
    });
  });
}

function renderStoreInventory(series, scaleK) {
  const block = document.getElementById("store-inventory-block");
  const table = document.getElementById("store-inventory-table");
  if (!block || !table) return;
  const show = planningLens === "store" && midView === "vomero";
  block.hidden = !show;
  if (show && table) {
    const door = activeStoreDoor();
    table.querySelectorAll("tr").forEach((tr) => {
      const txt = tr.textContent || "";
      tr.classList.toggle("row-selected", txt.includes(door.door.split("·")[0].trim()));
    });
  }
  if (!show) return;
  const runRate = forwardRunRate(series);
  const tgt = wosTarget();
  const fmt = (v) => (scaleK ? `${v.toFixed(0)}K` : `${v.toFixed(1)}K`);
  table.innerHTML = `<table>
    <thead><tr><th>Door</th><th>Climate</th><th>Size run</th><th>Inv</th><th>Plan</th><th>WOS</th></tr></thead>
    <tbody>${VOMERO_STORE_DOORS.map((d) => {
      const wos = runRate > 0 ? d.inventory / runRate : 0;
      const cls = wos < tgt ? "row-alert" : "";
      return `<tr class="${cls}">
        <td>${escapeHtml(d.door)}</td>
        <td>${escapeHtml(d.climate)}</td>
        <td>${escapeHtml(d.sizeRun)}</td>
        <td class="num">${fmt(d.inventory)}</td>
        <td class="num">${fmt(d.allocated)}</td>
        <td class="num">${wos.toFixed(1)}</td>
      </tr>`;
    }).join("")}</tbody></table>`;
}

function recClass(action) {
  if (action === "increase") return "rec-up";
  if (action === "decrease") return "rec-down";
  return "rec-hold";
}

function activeStoreDoor() {
  return (
    VOMERO_STORE_DOORS.find((d) => d.door.startsWith(selectedStoreDoor)) ||
    VOMERO_STORE_DOORS.find((d) => d.door.includes(selectedStoreDoor)) ||
    VOMERO_STORE_DOORS[1]
  );
}

function verbClass(verb) {
  if (verb === "increase" || verb === "add") return "rec-up";
  if (verb === "decrease" || verb === "remove") return "rec-down";
  return "rec-hold";
}

function renderStoreLensWorkspace() {
  const wrap = document.getElementById("store-lens-workspace");
  const mapEl = document.getElementById("store-map-mini");
  const panel = document.getElementById("store-rec-panel");
  if (!wrap) return;
  const show = planningLens === "store";
  wrap.hidden = !show;
  if (!show) return;

  if (mapEl) {
    mapEl.innerHTML = STORE_MAP_ZONES.map(
      (z) =>
        `<button type="button" class="map-zone-btn" data-zone="${escapeHtml(z.id)}" title="${escapeHtml(z.id)}">${escapeHtml(z.label)}</button>`,
    ).join("");
    mapEl.querySelectorAll(".map-zone-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const zone = STORE_MAP_ZONES.find((z) => z.id === btn.dataset.zone);
        if (zone?.stores[0]) {
          selectedStoreDoor = zone.stores[0];
          renderFilters();
          renderStoreLensWorkspace();
          renderDashboard();
        }
      });
    });
  }

  const door = activeStoreDoor();
  const recs = storeRecommendationsFor(door);
  if (panel) {
    panel.innerHTML = `
      <h3>Recommended changes · ${escapeHtml(door.door)}</h3>
      <p class="meta">Horizon: next 6 weeks · DC → store · demo units only</p>
      <div class="alloc-table-wrap"><table>
        <thead><tr><th>Action</th><th>Style-color</th><th>Change</th><th>Units</th><th>Why</th><th></th></tr></thead>
        <tbody>${recs
          .map((r) => {
            const ok = demoStoreRecApproved.has(r.id);
            return `<tr class="${ok ? "" : "row-alert"}">
              <td class="${verbClass(r.verb)}">${escapeHtml(r.verb)}</td>
              <td>${escapeHtml(r.sc)}<br><span class="sc-name">${escapeHtml(r.name)}</span></td>
              <td class="num">${escapeHtml(r.delta)}</td>
              <td class="num">${escapeHtml(r.units)}</td>
              <td>${escapeHtml(r.why)}</td>
              <td>${
                ok
                  ? '<span class="action-copy muted">Approved ✓</span>'
                  : `<button type="button" class="btn-approve-mini store-rec-approve" data-rec="${escapeHtml(r.id)}">Approve</button>`
              }</td>
            </tr>`;
          })
          .join("")}</tbody></table></div>`;
    panel.querySelectorAll(".store-rec-approve").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rec = recs.find((x) => x.id === btn.dataset.rec);
        if (!rec) return;
        openApproveDialog(
          "Approve store assignment (demo)",
          `${door.door}: ${rec.verb} ${rec.sc} by ${rec.delta} (${rec.units}) — ${rec.why}. Demo only.`,
          () => {
            demoStoreRecApproved.add(rec.id);
            thread.push({
              role: "bot",
              text: `[Demo] Approved ${rec.verb} for ${rec.sc} at ${door.door.split("·")[1]?.trim() || "store"}.`,
            });
            renderThread();
            renderStoreLensWorkspace();
          },
        );
      });
    });
  }
}

function renderStoreAssignmentTab() {
  const intro = document.getElementById("assignment-intro");
  const table = document.getElementById("assignment-table");
  const door = activeStoreDoor();
  const recs = storeRecommendationsFor(door).filter((r) => r.verb !== "remove" || demoStoreRecApproved.has(r.id));
  const pending = storeRecommendationsFor(door).filter((r) => !demoStoreRecApproved.has(r.id));
  if (intro) {
    intro.innerHTML =
      `<strong>Store lens.</strong> DC → door for <strong>${escapeHtml(door.door)}</strong>. ` +
      `${pending.length} open recommendation(s). Use <strong>Approve</strong> per row (same as Demand tab store panel).`;
  }
  if (!table) return;
  const all = storeRecommendationsFor(door);
  table.innerHTML = `<table>
    <thead><tr><th>Store</th><th>Action</th><th>Style-color</th><th>Change</th><th>Units</th><th>Why</th><th>Approve</th></tr></thead>
    <tbody>${all
      .map((r) => {
        const ok = demoStoreRecApproved.has(r.id);
        return `<tr class="${ok ? "" : "row-alert"}">
          <td>${escapeHtml(door.door.split("·").slice(1).join("·").trim() || door.door)}</td>
          <td class="${verbClass(r.verb)}">${escapeHtml(r.verb)}</td>
          <td>${escapeHtml(r.sc)}</td>
          <td class="num">${escapeHtml(r.delta)}</td>
          <td class="num">${escapeHtml(r.units)}</td>
          <td>${escapeHtml(r.why)}</td>
          <td>${
            ok
              ? "✓"
              : `<button type="button" class="btn-approve-mini store-asg-approve" data-rec="${escapeHtml(r.id)}">Approve</button>`
          }</td>
        </tr>`;
      })
      .join("")}</tbody></table>`;
  table.querySelectorAll(".store-asg-approve").forEach((btn) => {
    btn.addEventListener("click", () => {
      const rec = all.find((x) => x.id === btn.dataset.rec);
      if (!rec) return;
      openApproveDialog("Approve store change (demo)", `${rec.verb} ${rec.sc}: ${rec.why}`, () => {
        demoStoreRecApproved.add(rec.id);
        renderAssignmentTab();
        renderStoreLensWorkspace();
      });
    });
  });
}

function openApproveDialog(title, body, onConfirm) {
  const dlg = document.getElementById("approve-dialog");
  const bodyEl = document.getElementById("approve-dialog-body");
  const titleEl = document.getElementById("approve-dialog-title");
  if (!dlg || !bodyEl) return;
  if (titleEl) titleEl.textContent = title;
  bodyEl.textContent = body;
  dlg.onclose = () => {
    if (dlg.returnValue === "confirm") onConfirm();
  };
  dlg.showModal();
}

function renderWeeklyTable(data, scaleK) {
  const el = document.getElementById("weekly-table");
  if (!el) return;
  const rows = data
    .map((w) => `<tr><td>${w.week}</td><td class="num">${w.a ? formatUnits(w.a, scaleK) : "—"}</td><td class="num">${w.f ? formatUnits(w.f, scaleK) : "—"}</td></tr>`)
    .join("");
  const first = data[0]?.week ?? "";
  const last = data[data.length - 1]?.week ?? "";
  el.innerHTML = `<p class="weekly-table-caption">Weekly detail · ${data.length} weeks · ${escapeHtml(first)} → ${escapeHtml(last)}</p>
    <div class="weekly-table-scroll"><table>
      <thead><tr><th>Week</th><th>Actual</th><th>Forecast</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

function tierClass(tier) {
  return `tier-${tier}`;
}

function renderDisaggTab() {
  const tableEl = document.getElementById("sc-disagg-table");
  const formula = document.getElementById("disagg-formula");
  const detail = document.getElementById("sc-detail-panel");
  const series = activeWeeklySeries();
  const scaleK = midView === "nmp";
  const runRate = forwardRunRate(series);
  const fmt = (v) => (scaleK ? `${Math.round(v)}K` : `${v.toFixed(1)}K`);
  if (formula) {
    formula.textContent = `Implied SC forward (units/wk) ≈ mid forward run rate (${fmt(runRate)}) × SC share%. Synthetic disaggregation — not an override control.`;
  }
  const sc = activeScList();
  tableEl.innerHTML = `<table>
    <thead><tr><th>Style-color</th><th>Share of mid</th><th>Impl. fwd /wk</th><th>Model</th><th>Plan alloc</th><th></th></tr></thead>
    <tbody>${sc
      .map((row) => {
        const implied = (runRate * row.share) / 100;
        const plan = demoScPlanOverrides[row.sc] ?? row.allocated;
        const gap = plan < implied * 0.85;
        const target = Math.round(implied * 10) / 10;
        return `<tr class="${gap ? "row-alert" : ""}" data-sc="${escapeHtml(row.sc)}">
          <td><button type="button" class="linkish sc-pick" data-sc="${escapeHtml(row.sc)}">${escapeHtml(row.sc)}</button><br><span class="sc-name">${escapeHtml(row.name)}</span></td>
          <td class="num">${row.share}%</td>
          <td class="num">${fmt(implied)}</td>
          <td><span class="model-badge ${tierClass(row.tier)}">${escapeHtml(row.tier)}</span> ${escapeHtml(row.path)}</td>
          <td class="num">${plan}${scaleK ? "K" : ""}</td>
          <td class="sc-action-cell">${
            gap
              ? `<span class="flag">Under plan</span>
                 <button type="button" class="btn-approve-mini sc-match" data-sc="${escapeHtml(row.sc)}" data-target="${target}">Match plan</button>`
              : demoScPlanOverrides[row.sc] != null
                ? "Matched ✓"
                : "—"
          }</td>
        </tr>`;
      })
      .join("")}</tbody></table>`;

  tableEl.querySelectorAll(".sc-match").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sc = btn.dataset.sc;
      const target = Number(btn.dataset.target);
      const row = activeScList().find((r) => r.sc === sc);
      if (!row) return;
      const cur = demoScPlanOverrides[sc] ?? row.allocated;
      openApproveDialog(
        "Match style-color plan to implied forward (demo)",
        `${sc}: increase o9 plan allocation from ${cur} → ${target} (mid-level disagg × share). Demo only.`,
        () => {
          demoScPlanOverrides[sc] = target;
          thread.push({ role: "bot", text: `[Demo] SC plan matched for ${sc} → ${target} (synthetic).` });
          renderThread();
          renderDisaggTab();
        },
      );
    });
  });

  tableEl.querySelectorAll(".sc-pick").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedSc = btn.dataset.sc;
      renderScDetail();
    });
  });
  renderScDetail();
}

function renderScDetail() {
  const detail = document.getElementById("sc-detail-panel");
  const row = activeScList().find((r) => r.sc === selectedSc) || activeScList()[0];
  if (!detail || !row) return;
  const series = activeWeeklySeries().length ? activeWeeklySeries() : VOMERO_WEEKLY;
  const scaleK = midView === "nmp";
  const unit = scaleK ? "K" : "";
  const supply = resolvedSupply();
  detail.innerHTML = `
    <h3>${escapeHtml(row.sc)} · ${escapeHtml(row.name)}</h3>
    <p class="meta">${row.share}% of mid-level · ${escapeHtml(row.path)}</p>
    <p class="meta">Monthly seasonality (554724 family pattern): Nov 1.95 · Dec 2.05 peak (synthetic).</p>
    <div class="season-grid" id="season-grid-inline"></div>
    <div class="supply-chart-panel sc-supply-chart">
      <p class="weekly-table-caption">Style-color demand vs on-hand · ${row.share}% of mid inventory (synthetic)</p>
      <div class="legend supply-legend">
        <span class="legend-item"><span class="legend-swatch actual" aria-hidden="true"></span> SC demand</span>
        <span class="legend-item"><span class="legend-swatch inventory" aria-hidden="true"></span> SC on-hand</span>
      </div>
      <div class="chart-scroll">
        <div class="chart-combined" id="sc-supply-chart-combined"></div>
      </div>
    </div>
    <div class="alloc-table-wrap sc-dc-inventory-wrap">
      <p class="weekly-table-caption">On-hand &amp; o9 allocation by DC (style-color qty)</p>
      <table>
        <thead><tr><th>DC</th><th>On-hand (qty)</th><th>Demand signal</th><th>o9 alloc</th></tr></thead>
        <tbody>${scInventoryDcRows(row, series, scaleK)
          .map(
            (r) =>
              `<tr class="${r.gap ? "row-alert" : ""}"><td>${escapeHtml(r.dc)}</td><td class="num">${r.onHand}${unit}</td><td class="num">${r.signal}${unit}</td><td class="num">${r.allocated}${unit}</td></tr>`,
          )
          .join("")}</tbody>
      </table>
    </div>`;
  const grid = detail.querySelector("#season-grid-inline");
  grid.innerHTML = SEASON_MONTHS.map(
    (m) => `<div class="month${m.peak ? " peak" : ""}"><div>${m.name}</div><strong>${m.idx}</strong></div>`,
  ).join("");
  const scDemandSlice = seriesForChart(series).map((p) => ({
    ...p,
    a: p.a ? (p.a * row.share) / 100 : 0,
    f: p.f ? (p.f * row.share) / 100 : 0,
  }));
  renderDemandInventoryChart("sc-supply-chart-combined", scDemandSlice, supply, scaleK, row.share / 100);
}

function assignmentRowId(r) {
  const key = r.dc || r.geo || "";
  return `asg-${r.demand_rank}-${key.replace(/\s+/g, "-").slice(0, 24)}`;
}

function assignmentAllocated(r) {
  const id = assignmentRowId(r);
  if (demoAssignmentAllocOverrides[id] != null) return demoAssignmentAllocOverrides[id];
  return r.allocated;
}

function assignmentActionCopy(r) {
  const alloc = assignmentAllocated(r);
  const matched = alloc >= r.signal;
  if (matched || r.gap === "ok" || r.gap === "low") {
    return { text: "No change", canApprove: false, matched };
  }
  return {
    text: `Match allocation to demand (${alloc} → ${r.signal} K)`,
    canApprove: true,
    matched: false,
    delta: r.signal - alloc,
  };
}

function assignmentRowsForScope(rows) {
  if (scopeSupplyDc === "all") return rows;
  return rows.filter((r) => (r.dc || r.geo) === scopeSupplyDc);
}

function renderAssignmentTab() {
  if (planningLens === "store") {
    renderStoreAssignmentTab();
    return;
  }
  const intro = document.getElementById("assignment-intro");
  const table = document.getElementById("assignment-table");
  const rows = assignmentRowsForScope(activeAssignment());
  const flagged = rows.filter((r) => {
    const a = assignmentActionCopy(r);
    return a.canApprove && !a.matched;
  });
  intro.innerHTML =
    `<strong>National AP · long-term.</strong> Horizon: <strong>${escapeHtml(ASSIGNMENT_HORIZON_LABEL)}</strong> — ` +
    `model demand signal (K units) vs current o9 DC allocation. <strong>${flagged.length}</strong> rows need a match action. ` +
    `Store / retailer assignment (DC → door) is a separate persona — see partner GAP demo.`;
  table.innerHTML = `<table>
    <thead><tr><th>DC</th><th>Demand signal (K)</th><th>o9 allocation (K)</th><th>Action</th></tr></thead>
    <tbody>${rows
      .map((r) => {
        const id = assignmentRowId(r);
        const alloc = assignmentAllocated(r);
        const action = assignmentActionCopy(r);
        const cls = action.canApprove && !action.matched ? "row-alert" : "";
        const approved = demoApprovedAssignments.has(id);
        const dc = r.dc || r.geo;
        return `<tr class="${cls}" data-asg-id="${escapeHtml(id)}">
          <td>${escapeHtml(dc)}</td>
          <td class="num">${r.signal}</td>
          <td class="num">${alloc}${approved && action.matched ? " ✓" : ""}</td>
          <td class="action-cell">${
            action.canApprove && !approved
              ? `<span class="action-copy">${escapeHtml(action.text)}</span>
                 <button type="button" class="btn-approve-mini row-approve" data-asg-id="${escapeHtml(id)}">Approve</button>`
              : approved
                ? `<span class="action-copy muted">Matched to signal</span>`
                : `<span class="action-copy muted">${escapeHtml(action.text)}</span>`
          }</td>
        </tr>`;
      })
      .join("")}</tbody></table>`;
  table.querySelectorAll(".row-approve").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.asgId;
      const row = rows.find((r) => assignmentRowId(r) === id);
      if (!row) return;
      const action = assignmentActionCopy(row);
      openApproveDialog(
        "Approve allocation match (demo → o9 / SNLE)",
        `${row.dc || row.geo}: ${action.text} for ${ASSIGNMENT_HORIZON_LABEL}. Demo only — no production write.`,
        () => {
          demoApprovedAssignments.add(id);
          demoAssignmentAllocOverrides[id] = row.signal;
          thread.push({
            role: "bot",
            text: `[Demo SNLE] Approved match for ${row.dc || row.geo}: allocation now ${row.signal}K (signal) for ${ASSIGNMENT_HORIZON_LABEL}.`,
          });
          renderThread();
          renderAssignmentTab();
          renderDashboard();
        },
      );
    });
  });
}

function bindDemoApproveChrome() {
  document.getElementById("btn-approve-assignment-batch")?.addEventListener("click", () => {
    const rows = activeAssignment().filter((r) => assignmentActionCopy(r).canApprove);
    openApproveDialog(
      "Batch approve assignment match (SNLE demo)",
      `Match ${rows.length} DC rows to demand signal: ${rows.map((r) => r.dc || r.geo).join("; ")}.`,
      () => {
        rows.forEach((r) => {
          const id = assignmentRowId(r);
          demoApprovedAssignments.add(id);
          demoAssignmentAllocOverrides[id] = r.signal;
        });
        thread.push({
          role: "bot",
          text: `[Demo SNLE] Batch approved ${rows.length} assignment insights (simulation only).`,
        });
        renderThread();
        renderAssignmentTab();
      },
    );
  });
}

function renderDashboard() {
  const meta = activeViewMeta();
  const midBlock = document.getElementById("midlevel-block");
  const scBlock = document.getElementById("style-colors-block");
  const asgBlock = document.getElementById("assignment-block");
  const title = document.getElementById("dash-title");
  const sub = document.getElementById("dash-meta");
  const profile = document.getElementById("demand-profile");
  const lensLabel = document.getElementById("toolbar-lens-label");

  document.querySelectorAll(".tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  });
  document.querySelectorAll(".lens-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.lens === planningLens);
  });

  if (lensLabel) {
    lensLabel.textContent =
      planningLens === "national"
        ? "National assortment planning (long-term · procurement)"
        : "Store & retailer planning (mid-term · allocation)";
  }
  renderExecutiveStrip();
  const execSub = document.getElementById("fi-exec-page-sub");
  if (execSub) {
    execSub.textContent = `${meta.title} — ${meta.subtitle} (synthetic demo).`;
  }

  title.textContent = meta.title;
  sub.textContent = meta.subtitle;
  if (profile) {
    profile.textContent = meta.demand_profile;
    profile.dataset.tone = meta.demand_profile.toLowerCase().includes("volatile") ? "volatile" : "stable";
  }
  const conf = document.getElementById("confidence-badge");
  if (conf && meta.confidence) {
    conf.textContent = meta.confidence;
    conf.dataset.tone = meta.confidence.toLowerCase().includes("moderate") ? "volatile" : "stable";
  }

  const scaleK = midView === "nmp";
  const series = midView === "vomero" ? VOMERO_WEEKLY : NMP_WEEKLY;
  const kpis = kpisFromSeries(series, scaleK, meta.kpis);
  renderKpis({ ...meta, kpis });
  renderFilters(meta);
  renderModelPath(meta);

  midBlock.hidden = tab !== "midlevel";
  scBlock.hidden = tab !== "style_colors";
  asgBlock.hidden = tab !== "assignment";

  const cap = document.getElementById("chart-range-caption");
  if (cap) cap.textContent = `Weekly demand · ${rangeCaption()}`;
  document.querySelectorAll("[data-range]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.range === historyRange);
  });

  const chartSlice = seriesForChart(series);
  const lySlice = lyForChartSlice(series, chartSlice);
  const tableSlice = historyRange === "3y" ? series.slice(-52) : chartSlice;

  renderStoreLensWorkspace();
  renderDemandScopeNote();

  if (tab === "midlevel") {
    renderCombinedChart(chartSlice, lySlice, scaleK);
    renderPlannerInsight(series, scaleK);
    renderWeeklyTable(tableSlice, scaleK);
    renderSupplyPanel(series, resolvedSupply(), scaleK);
  }
  if (tab === "style_colors") renderDisaggTab();
  if (tab === "assignment") renderAssignmentTab();
}

function setTab(next) {
  tab = next;
  renderDashboard();
}

function setLens(lens) {
  planningLens = lens;
  if (lens === "store" && !VOMERO_STORE_DOORS.some((d) => d.door.startsWith(selectedStoreDoor))) {
    selectedStoreDoor = "0001456";
  }
  renderDashboard();
}

function setHistoryRange(r) {
  historyRange = r;
  document.querySelectorAll("[data-range]").forEach((b) => {
    b.classList.toggle("active", b.dataset.range === r);
  });
  renderDashboard();
}

function formatBot(text) {
  return escapeHtml(text).replace(/\n/g, "<br>");
}

function agentModeLabel(mode) {
  const labels = {
    serving: "Agent · Databricks LLM",
    "demo-fallback": "Agent · rules (LLM unavailable)",
    demo: "Agent · demo rules",
    "workers-ai": "Agent · Workers AI",
    "groq-oss": "Agent · Llama (Groq)",
    "browser-fallback": "Browser · rules fallback",
    "browser-static": "Browser · static demo",
    unknown: "Agent · unknown",
  };
  return labels[mode] || `Agent · ${mode}`;
}

function setAgentStatusLabel(mode) {
  agentChatMode = mode;
  const el = document.getElementById("agent-status");
  if (!el) return;
  el.textContent = agentModeLabel(mode);
  el.dataset.mode = mode;
}

async function refreshAgentStatus() {
  try {
    const res = await fetch("/api/agent/status");
    if (!res.ok) throw new Error("status");
    const st = await res.json();
    const mode = st.chat_mode || "unknown";
    const extra = st.databricks_configured ? "" : " (no Databricks creds on server)";
    setAgentStatusLabel(mode);
    const el = document.getElementById("agent-status");
    if (el) el.textContent = `${agentModeLabel(mode)}${extra}`;
  } catch {
    setAgentStatusLabel("unknown");
  }
}

function renderThread() {
  const el = document.getElementById("chat-thread");
  el.innerHTML = thread
    .map((m) => {
      const cls = `bubble ${m.role}${m.loading ? " loading" : ""}${m.error ? " error" : ""}`;
      const inner = m.role === "user" ? escapeHtml(m.text) : formatBot(m.text);
      const foot = m.mode && m.role === "bot" && !m.loading ? `<p class="msg-mode">${escapeHtml(agentModeLabel(m.mode))}</p>` : "";
      return `<div class="${cls}">${inner}${foot}</div>`;
    })
    .join("");
  el.scrollTop = el.scrollHeight;
}

function setComposer(on) {
  document.getElementById("chat-input").disabled = !on;
  document.querySelector(".composer button").disabled = !on;
  document.querySelectorAll(".chip-btn").forEach((b) => {
    b.disabled = !on;
  });
}

function applyPromptViewHints(q) {
  const lower = q.toLowerCase();
  if (lower.includes("nike running") || lower.includes("nmp")) {
    midView = "nmp";
    tab = "midlevel";
  }
  if (lower.includes("vomero")) midView = "vomero";
  if (lower.includes("assignment") || lower.includes("allocate")) tab = "assignment";
  if (lower.includes("style-color") || lower.includes("disagg") || lower.includes("model path")) tab = "style_colors";
  if (lower.includes("assortment") || lower.includes("store")) {
    if (lower.includes("store") || lower.includes("retailer")) planningLens = "store";
  }
  renderDashboard();
}

async function send(text) {
  const q = text.trim();
  if (!q || chatBusy) return;
  applyPromptViewHints(q);
  chatBusy = true;
  setComposer(false);
  thread.push({ role: "user", text: q });
  thread.push({ role: "bot", text: "Thinking…", loading: true });
  renderThread();

  const ctx = contextPayload();
  const local = demoAnswerLocal(q, ctx);
  const useStaticOnly =
    window.__FI_STATIC_DEMO__ === true || new URLSearchParams(location.search).get("static") === "1";

  const finish = (text, isError = false, mode = "") => {
    thread.pop();
    thread.push({ role: "bot", text, ...(isError ? { error: true } : {}), ...(mode ? { mode } : {}) });
    if (mode) setAgentStatusLabel(mode);
  };

  try {
    if (useStaticOnly && local) {
      await new Promise((r) => setTimeout(r, 400));
      finish(local, false, "browser-static");
    } else if (!useStaticOnly) {
      const llm = await requestChat(q, ctx);
      if (llm.answer) finish(llm.answer, false, llm.mode || "serving");
      else if (local) finish(`${local}\n\n(Server unreachable — browser rules.)`, false, "browser-fallback");
      else finish(llm.error || "Could not reach chat API.", true);
    } else {
      finish(local || "Try a planning chip on the right.");
    }
  } catch (_err) {
    finish(local ? `${local}\n\n(Server error — browser rules.)` : "Could not reach chat API.", !local, "browser-fallback");
  } finally {
    chatBusy = false;
    setComposer(true);
    renderThread();
  }
}

function init() {
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => setTab(btn.dataset.tab));
  });
  document.querySelectorAll(".lens-btn").forEach((btn) => {
    btn.addEventListener("click", () => setLens(btn.dataset.lens));
  });
  document.querySelectorAll("[data-range]").forEach((btn) => {
    btn.addEventListener("click", () => setHistoryRange(btn.dataset.range));
  });

  const chips = document.getElementById("prompt-chips");
  DEMO_PROMPTS.forEach((p) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip-btn";
    b.textContent = p.length > 72 ? `${p.slice(0, 69)}…` : p;
    b.title = p;
    b.addEventListener("click", () => void send(p));
    chips.appendChild(b);
  });

  document.getElementById("chat-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("chat-input");
    void send(input.value);
    input.value = "";
  });

  bindDemoApproveChrome();
  document.body.addEventListener("click", (e) => {
    const tabBtn = e.target.closest("[data-fi-tab]");
    if (!tabBtn) return;
    const dest = tabBtn.getAttribute("data-fi-tab");
    if (dest) setTab(dest);
  });
  syncMidViewFromCatalog();
  renderCatalogNav();
  void refreshAgentStatus();
  renderDashboard();
  renderThread();
}

init();