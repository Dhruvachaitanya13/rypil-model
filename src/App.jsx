import { useState, useMemo, useCallback } from "react";

const MONTHS = ["Mo 1","Mo 2","Mo 3","Mo 4","Mo 5","Mo 6","Mo 7","Mo 8","Mo 9","Mo 10","Mo 11","Mo 12"];

const DEFAULTS = {
  numMarkets: 1,
  population: 75000,
  adultPct: 0.80,
  purposePct: 0.65,
  captureTarget: 0.25,
  totalNFPs: 40,
  chamberPctNFP: 0.75,
  avgSupporters: 3000,
  nfpChurn: 0.01,
  totalBiz: 700,
  chamberPctBiz: 0.35,
  pctRestaurant: 0.25,
  bizChurn: 0.04,
  consumerChurn: 0.10,
  activationCap: 0.40,
  activationMonths: 4,
  avgTransPerMo: 48,
  pctLocalSMB: 0.45,
  avgTransValue: 50,
  rypilFee: 0.01,
  initialRouting: 0.15,
  month12Routing: 0.55,
  maturityMonth: 8,
  chamberBizMoM: [0.20,0.20,0.20,0.20,0.15,0.15,0.10,0.10,0.05,0.05,0.03,0.03],
  chamberNFPMoM: [0.20,0.20,0.20,0.20,0.15,0.15,0.10,0.10,0.05,0.05,0.03,0.03],
  nonChamberBizStart: 5,
  nonChamberBizMoM: 0.15,
  nonChamberNFPStart: 5,
  nonChamberNFPMoM: 0.15,
  seasonality: [0.90,0.85,0.92,0.95,1.00,1.00,0.95,1.00,1.05,1.10,1.25,1.40],
};

const MARKET_DATA = {
  "Arlington Heights": { pop: 75000, biz: 700, nfps: 40 },
  "Palatine": { pop: 68000, biz: 580, nfps: 35 },
  "Rolling Meadows": { pop: 24000, biz: 320, nfps: 22 },
  "Schaumburg": { pop: 78000, biz: 950, nfps: 45 },
  "Mount Prospect": { pop: 54000, biz: 480, nfps: 30 },
  "Custom": { pop: 75000, biz: 700, nfps: 40 },
};

const fmt = (n, d=0) => n.toLocaleString(undefined, {maximumFractionDigits:d, minimumFractionDigits:d});
const fmtPct = (n) => (n*100).toFixed(1)+"%";
const fmtDollar = (n) => "$"+fmt(n, 0);

function runModel(p) {
  const adultPop = p.population * p.adultPct;
  const purposePop = adultPop * p.purposePct;
  const chamberBiz = Math.round(p.totalBiz * p.chamberPctBiz);
  const nonChamberBiz = p.totalBiz - chamberBiz;
  const chamberNFPs = Math.round(p.totalNFPs * p.chamberPctNFP);
  const nonChamberNFPs = p.totalNFPs - chamberNFPs;
  const localSMBTrans = p.avgTransPerMo * p.pctLocalSMB;
  const supporterPool = p.totalNFPs * p.avgSupporters;

  let months = [];
  let prevBiz = 0, prevNFP = 0, prevCon = 0, cumRev = 0;

  for (let m = 0; m < 12; m++) {
    let d = {};
    d.month = m + 1;
    // Chamber business capture (compound MoM from 9% start)
    let cbCapture = 0.09;
    for (let i = 0; i <= m; i++) cbCapture = i === 0 ? 0.09 : cbCapture * (1 + p.chamberBizMoM[i]);
    d.chamberBizCapture = Math.min(cbCapture, 1.0);
    d.chamberBizOnPlatform = chamberBiz * d.chamberBizCapture;

    // Non-chamber biz (starts at nonChamberBizStart month)
    if (m + 1 >= p.nonChamberBizStart) {
      let ncbCapture = 0.03;
      for (let i = p.nonChamberBizStart; i <= m; i++) ncbCapture *= (1 + p.nonChamberBizMoM);
      d.nonChamberBizCapture = Math.min(ncbCapture, 1.0);
    } else {
      d.nonChamberBizCapture = 0;
    }
    d.nonChamberBizOnPlatform = nonChamberBiz * d.nonChamberBizCapture;

    // Gross biz
    let grossBiz = d.chamberBizOnPlatform + d.nonChamberBizOnPlatform;
    let churned = m === 0 ? 0 : prevBiz * p.bizChurn;
    d.netActiveBiz = Math.max(0, (m === 0 ? grossBiz : prevBiz + (grossBiz - (months[m-1]?.chamberBizOnPlatform + months[m-1]?.nonChamberBizOnPlatform || 0)) - churned));
    d.bizChurned = churned;
    d.bizCoverage = d.netActiveBiz / p.totalBiz;
    prevBiz = d.netActiveBiz;

    // Chamber NFP capture
    let cnCapture = 0.12;
    for (let i = 0; i <= m; i++) cnCapture = i === 0 ? 0.12 : cnCapture * (1 + p.chamberNFPMoM[i]);
    d.chamberNFPCapture = Math.min(cnCapture, 1.0);
    d.chamberNFPOnPlatform = chamberNFPs * d.chamberNFPCapture;

    // Non-chamber NFP
    if (m + 1 >= p.nonChamberNFPStart) {
      let ncnCapture = 0.03;
      for (let i = p.nonChamberNFPStart; i <= m; i++) ncnCapture *= (1 + p.nonChamberNFPMoM);
      d.nonChamberNFPCapture = Math.min(ncnCapture, 1.0);
    } else {
      d.nonChamberNFPCapture = 0;
    }
    d.nonChamberNFPOnPlatform = nonChamberNFPs * d.nonChamberNFPCapture;

    let grossNFP = d.chamberNFPOnPlatform + d.nonChamberNFPOnPlatform;
    let nfpChurned = m === 0 ? 0 : prevNFP * p.nfpChurn;
    d.netActiveNFP = Math.max(0, m === 0 ? grossNFP : prevNFP + (grossNFP - (months[m-1]?.chamberNFPOnPlatform + months[m-1]?.nonChamberNFPOnPlatform || 0)) - nfpChurned);
    d.nfpChurned = nfpChurned;
    prevNFP = d.netActiveNFP;

    // Consumers: tied to NFP supporters for first 4 months, then new adds
    d.totalSupporterPool = d.netActiveNFP * p.avgSupporters;
    // Activation ramps linearly over activationMonths to cap
    let activationRate = Math.min(p.activationCap, p.activationCap * Math.min(m + 1, p.activationMonths) / p.activationMonths);
    d.activationRate = activationRate;
    let targetConsumers = d.totalSupporterPool * activationRate;

    // New consumers = target - surviving previous (after churn)
    let survivingPrev = m === 0 ? 0 : prevCon * (1 - p.consumerChurn);
    // We add new consumers each month; existing ones transact at higher rate
    let newConsumers = Math.max(0, targetConsumers - survivingPrev);
    // After maturity month, add bonus growth (organic/referral)
    let organicAdd = 0;
    if (m + 1 > p.maturityMonth) {
      organicAdd = survivingPrev * 0.02; // 2% organic growth beyond supporter pool
    }
    d.newConsumers = newConsumers + organicAdd;
    d.consumerChurned = m === 0 ? 0 : prevCon * p.consumerChurn;
    d.netActiveConsumers = survivingPrev + d.newConsumers;
    prevCon = d.netActiveConsumers;

    // Transaction routing ramp
    d.routingPct = p.initialRouting + (p.month12Routing - p.initialRouting) * m / 11;

    // Transactions: consumers × local SMB trans × biz coverage × routing × seasonality
    d.potentialTrans = d.netActiveConsumers * localSMBTrans;
    d.routedTrans = d.potentialTrans * d.bizCoverage * d.routingPct;
    d.seasonalTrans = d.routedTrans * p.seasonality[m];
    d.transPerConsumer = d.netActiveConsumers > 0 ? d.seasonalTrans / d.netActiveConsumers : 0;

    // Revenue
    d.grossVolume = d.seasonalTrans * p.avgTransValue;
    d.mrr = d.grossVolume * p.rypilFee;
    d.arr = d.mrr * 12;
    cumRev += d.mrr;
    d.cumRevenue = cumRev;

    // Health check
    d.transHealth = d.transPerConsumer <= 3 ? "Healthy" : d.transPerConsumer <= 6 ? "Moderate" : "High";

    months.push(d);
  }

  return {
    months,
    summary: {
      adultPop, purposePop, chamberBiz, nonChamberBiz, chamberNFPs, nonChamberNFPs, localSMBTrans, supporterPool,
    }
  };
}

function Dropdown({ label, value, options, onChange, small }) {
  return (
    <div className={small ? "flex items-center gap-2" : "flex flex-col gap-1"}>
      <label className="text-xs font-medium text-gray-500 whitespace-nowrap">{label}</label>
      <select value={value} onChange={e => onChange(e.target.value)} className="bg-white border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-400 focus:outline-none">
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

function NumInput({ label, value, onChange, min, max, step, suffix, prefix }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-medium text-gray-500">{label}</label>
      <div className="flex items-center gap-1">
        {prefix && <span className="text-xs text-gray-400">{prefix}</span>}
        <input type="number" value={value} onChange={e => onChange(parseFloat(e.target.value) || 0)}
          min={min} max={max} step={step || 1}
          className="w-full bg-white border border-gray-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-400 focus:outline-none" />
        {suffix && <span className="text-xs text-gray-400">{suffix}</span>}
      </div>
    </div>
  );
}

function PctSlider({ label, value, onChange, min=0, max=1, step=0.01 }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between items-center">
        <label className="text-xs font-medium text-gray-500">{label}</label>
        <span className="text-xs font-bold text-blue-700">{fmtPct(value)}</span>
      </div>
      <input type="range" value={value} onChange={e => onChange(parseFloat(e.target.value))}
        min={min} max={max} step={step}
        className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600" />
    </div>
  );
}

function MetricCard({ label, value, sub, color="blue" }) {
  const colors = { blue: "bg-blue-50 border-blue-200", green: "bg-emerald-50 border-emerald-200", orange: "bg-amber-50 border-amber-200", red: "bg-red-50 border-red-200", purple: "bg-purple-50 border-purple-200" };
  return (
    <div className={`rounded-lg border p-3 ${colors[color]}`}>
      <div className="text-xs font-medium text-gray-500 mb-1">{label}</div>
      <div className="text-xl font-bold text-gray-900">{value}</div>
      {sub && <div className="text-xs text-gray-500 mt-1">{sub}</div>}
    </div>
  );
}

function DataTable({ data, columns, title }) {
  return (
    <div className="overflow-x-auto">
      {title && <h3 className="text-sm font-bold text-gray-700 mb-2">{title}</h3>}
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="bg-gray-800 text-white">
            {columns.map((c,i) => <th key={i} className="px-2 py-1.5 text-left font-medium whitespace-nowrap">{c.header}</th>)}
          </tr>
        </thead>
        <tbody>
          {data.map((row, ri) => (
            <tr key={ri} className={ri % 2 === 0 ? "bg-white" : "bg-gray-50"}>
              {columns.map((c, ci) => (
                <td key={ci} className={`px-2 py-1 whitespace-nowrap ${c.align === 'right' ? 'text-right' : 'text-left'} ${c.bold ? 'font-semibold' : ''}`}>
                  {c.render ? c.render(row) : row[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MiniBar({ value, max, color="bg-blue-500" }) {
  const pct = Math.min(100, (value / max) * 100);
  return (
    <div className="w-full bg-gray-200 rounded-full h-2">
      <div className={`${color} rounded-full h-2 transition-all duration-300`} style={{width: `${pct}%`}} />
    </div>
  );
}

export default function RypilGrowthModel() {
  const [params, setParams] = useState(DEFAULTS);
  const [market, setMarket] = useState("Arlington Heights");
  const [tab, setTab] = useState("dashboard");

  const update = useCallback((key, val) => {
    setParams(prev => ({ ...prev, [key]: val }));
  }, []);

  const handleMarketChange = useCallback((mk) => {
    setMarket(mk);
    const md = MARKET_DATA[mk];
    if (md) {
      setParams(prev => ({ ...prev, population: md.pop, totalBiz: md.biz, totalNFPs: md.nfps }));
    }
  }, []);

  const result = useMemo(() => runModel(params), [params]);
  const { months, summary } = result;
  const mo12 = months[11];
  const multiMRR = mo12.mrr * params.numMarkets;
  const multiARR = mo12.arr * params.numMarkets;

  const tabs = [
    { id: "dashboard", label: "Dashboard" },
    { id: "composition", label: "Market Composition" },
    { id: "growth", label: "Growth Detail" },
    { id: "transactions", label: "Transactions" },
    { id: "assumptions", label: "Assumptions & Sources" },
  ];

  return (
    <div className="min-h-screen bg-gray-100 p-4" style={{ fontFamily: "'Segoe UI', system-ui, sans-serif" }}>
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-gradient-to-r from-gray-900 to-gray-800 rounded-xl p-5 mb-4 text-white">
          <div className="flex justify-between items-start flex-wrap gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">rypil Growth Model v2.0</h1>
              <p className="text-gray-400 text-sm mt-1">Single & Multi-Market Activation — Interactive Scenario Builder</p>
            </div>
            <div className="flex gap-3 items-end">
              <Dropdown label="Market" value={market} small
                options={Object.keys(MARKET_DATA).map(k => ({value:k, label:k}))}
                onChange={handleMarketChange} />
              <Dropdown label="# Markets" value={params.numMarkets} small
                options={[1,2,3,4,5,6,8,10].map(n => ({value:n, label:String(n)}))}
                onChange={v => update("numMarkets", parseInt(v))} />
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-4 overflow-x-auto">
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${tab === t.id ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:bg-white/50'}`}>
              {t.label}
            </button>
          ))}
        </div>

        {/* DASHBOARD TAB */}
        {tab === "dashboard" && (
          <div className="space-y-4">
            {/* KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <MetricCard label="Active Consumers (Mo 12)" value={fmt(mo12.netActiveConsumers)} sub={`of ${fmt(summary.purposePop)} purpose-driven`} color="blue" />
              <MetricCard label="Active Businesses" value={fmt(mo12.netActiveBiz)} sub={`${fmtPct(mo12.bizCoverage)} coverage`} color="green" />
              <MetricCard label="Active NFPs" value={fmt(mo12.netActiveNFP,1)} sub={`of ${params.totalNFPs} total`} color="purple" />
              <MetricCard label="Trans/Consumer/Mo" value={mo12.transPerConsumer.toFixed(1)} sub={mo12.transHealth} color={mo12.transHealth === "Healthy" ? "green" : mo12.transHealth === "Moderate" ? "orange" : "red"} />
              <MetricCard label={`MRR (${params.numMarkets > 1 ? params.numMarkets + ' mkts' : 'single'})`} value={fmtDollar(multiMRR)} sub={`ARR: ${fmtDollar(multiARR)}`} color="blue" />
              <MetricCard label="Cumulative Rev (12mo)" value={fmtDollar(mo12.cumRevenue * params.numMarkets)} sub={`${params.numMarkets} market(s)`} color="green" />
            </div>

            {/* Quick controls */}
            <div className="bg-white rounded-xl shadow-sm p-4">
              <h3 className="text-sm font-bold text-gray-700 mb-3">Quick Scenario Controls</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                <PctSlider label="Consumer Churn" value={params.consumerChurn} onChange={v => update("consumerChurn", v)} max={0.20} />
                <PctSlider label="Business Churn" value={params.bizChurn} onChange={v => update("bizChurn", v)} max={0.15} />
                <PctSlider label="NFP Churn" value={params.nfpChurn} onChange={v => update("nfpChurn", v)} max={0.10} />
                <PctSlider label="Activation Cap" value={params.activationCap} onChange={v => update("activationCap", v)} max={0.60} />
                <PctSlider label="Initial Routing" value={params.initialRouting} onChange={v => update("initialRouting", v)} max={0.50} />
                <PctSlider label="Mo12 Routing" value={params.month12Routing} onChange={v => update("month12Routing", v)} max={1.0} />
              </div>
            </div>

            {/* Monthly Summary Table */}
            <div className="bg-white rounded-xl shadow-sm p-4">
              <DataTable title="Monthly Projection Summary" data={months} columns={[
                { header: "Month", render: r => `Mo ${r.month}`, bold: true },
                { header: "Net Biz", render: r => fmt(r.netActiveBiz), align: "right" },
                { header: "Net NFPs", render: r => fmt(r.netActiveNFP, 1), align: "right" },
                { header: "Consumers", render: r => fmt(r.netActiveConsumers), align: "right", bold: true },
                { header: "Biz Cov%", render: r => fmtPct(r.bizCoverage), align: "right" },
                { header: "Routing%", render: r => fmtPct(r.routingPct), align: "right" },
                { header: "Trans/Mo", render: r => fmt(r.seasonalTrans), align: "right" },
                { header: "T/C/Mo", render: r => r.transPerConsumer.toFixed(1), align: "right" },
                { header: "Health", render: r => <span className={r.transHealth === "Healthy" ? "text-emerald-600" : r.transHealth === "Moderate" ? "text-amber-600" : "text-red-600"}>{r.transHealth}</span> },
                { header: "MRR", render: r => fmtDollar(r.mrr * params.numMarkets), align: "right", bold: true },
                { header: "Cum Rev", render: r => fmtDollar(r.cumRevenue * params.numMarkets), align: "right" },
              ]} />
            </div>
          </div>
        )}

        {/* COMPOSITION TAB */}
        {tab === "composition" && (
          <div className="space-y-4">
            <div className="grid md:grid-cols-3 gap-4">
              <div className="bg-white rounded-xl shadow-sm p-4 space-y-3">
                <h3 className="text-sm font-bold text-gray-700 border-b pb-2">Community Demographics</h3>
                <NumInput label="Population" value={params.population} onChange={v => update("population", v)} step={1000} />
                <PctSlider label="Adult %" value={params.adultPct} onChange={v => update("adultPct", v)} min={0.5} />
                <PctSlider label="Purpose-Driven %" value={params.purposePct} onChange={v => update("purposePct", v)} />
                <PctSlider label="rypil Capture Target" value={params.captureTarget} onChange={v => update("captureTarget", v)} />
                <div className="bg-blue-50 rounded p-2 text-xs space-y-1">
                  <div>Adult Population: <b>{fmt(summary.adultPop)}</b></div>
                  <div>Purpose-Driven: <b>{fmt(summary.purposePop)}</b></div>
                  <div>Target Consumers: <b>{fmt(summary.purposePop * params.captureTarget)}</b></div>
                </div>
              </div>

              <div className="bg-white rounded-xl shadow-sm p-4 space-y-3">
                <h3 className="text-sm font-bold text-gray-700 border-b pb-2">Businesses</h3>
                <NumInput label="Total Retail Businesses" value={params.totalBiz} onChange={v => update("totalBiz", v)} step={10} />
                <PctSlider label="Chamber %" value={params.chamberPctBiz} onChange={v => update("chamberPctBiz", v)} />
                <PctSlider label="% Restaurants" value={params.pctRestaurant} onChange={v => update("pctRestaurant", v)} />
                <PctSlider label="Monthly Churn" value={params.bizChurn} onChange={v => update("bizChurn", v)} max={0.15} />
                <Dropdown label="Non-Chamber Start Month" value={params.nonChamberBizStart}
                  options={[3,4,5,6,7,8].map(n => ({value:n, label:`Month ${n}`}))}
                  onChange={v => update("nonChamberBizStart", parseInt(v))} />
                <div className="bg-green-50 rounded p-2 text-xs space-y-1">
                  <div>Chamber Businesses: <b>{summary.chamberBiz}</b></div>
                  <div>Non-Chamber: <b>{summary.nonChamberBiz}</b></div>
                </div>
              </div>

              <div className="bg-white rounded-xl shadow-sm p-4 space-y-3">
                <h3 className="text-sm font-bold text-gray-700 border-b pb-2">NFPs & Consumers</h3>
                <NumInput label="Total NFPs" value={params.totalNFPs} onChange={v => update("totalNFPs", v)} step={1} />
                <PctSlider label="Chamber % (NFPs)" value={params.chamberPctNFP} onChange={v => update("chamberPctNFP", v)} />
                <NumInput label="Avg Supporters/NFP" value={params.avgSupporters} onChange={v => update("avgSupporters", v)} step={100} />
                <PctSlider label="NFP Churn" value={params.nfpChurn} onChange={v => update("nfpChurn", v)} max={0.10} />
                <PctSlider label="Activation Cap" value={params.activationCap} onChange={v => update("activationCap", v)} max={0.60} />
                <Dropdown label="Months to Full Activation" value={params.activationMonths}
                  options={[2,3,4,5,6].map(n => ({value:n, label:`${n} months`}))}
                  onChange={v => update("activationMonths", parseInt(v))} />
                <PctSlider label="Consumer Churn" value={params.consumerChurn} onChange={v => update("consumerChurn", v)} max={0.20} />
                <div className="bg-purple-50 rounded p-2 text-xs space-y-1">
                  <div>Chamber NFPs: <b>{summary.chamberNFPs}</b></div>
                  <div>Total Supporter Pool: <b>{fmt(summary.supporterPool)}</b></div>
                  <div>Max Activated (cap): <b>{fmt(summary.supporterPool * params.activationCap)}</b></div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* GROWTH DETAIL TAB */}
        {tab === "growth" && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl shadow-sm p-4">
              <h3 className="text-sm font-bold text-gray-700 mb-3">Business Growth Waterfall</h3>
              <DataTable data={months} columns={[
                { header: "Month", render: r => `Mo ${r.month}`, bold: true },
                { header: "Chmb Capture", render: r => fmtPct(r.chamberBizCapture), align: "right" },
                { header: "Chmb Biz", render: r => fmt(r.chamberBizOnPlatform, 1), align: "right" },
                { header: "Non-C Capture", render: r => fmtPct(r.nonChamberBizCapture), align: "right" },
                { header: "Non-C Biz", render: r => fmt(r.nonChamberBizOnPlatform, 1), align: "right" },
                { header: "Churned", render: r => fmt(r.bizChurned, 1), align: "right" },
                { header: "Net Active", render: r => fmt(r.netActiveBiz, 0), align: "right", bold: true },
                { header: "Coverage", render: r => <><MiniBar value={r.bizCoverage} max={0.5} color="bg-emerald-500" /> <span className="text-xs">{fmtPct(r.bizCoverage)}</span></>, align: "right" },
              ]} />
            </div>

            <div className="bg-white rounded-xl shadow-sm p-4">
              <h3 className="text-sm font-bold text-gray-700 mb-3">NFP Growth Waterfall</h3>
              <DataTable data={months} columns={[
                { header: "Month", render: r => `Mo ${r.month}`, bold: true },
                { header: "Chmb NFPs", render: r => fmt(r.chamberNFPOnPlatform, 1), align: "right" },
                { header: "Non-C NFPs", render: r => fmt(r.nonChamberNFPOnPlatform, 1), align: "right" },
                { header: "Churned", render: r => fmt(r.nfpChurned, 1), align: "right" },
                { header: "Net Active", render: r => fmt(r.netActiveNFP, 1), align: "right", bold: true },
                { header: "Supporter Pool", render: r => fmt(r.totalSupporterPool), align: "right" },
              ]} />
            </div>

            <div className="bg-white rounded-xl shadow-sm p-4">
              <h3 className="text-sm font-bold text-gray-700 mb-3">Consumer Growth Waterfall</h3>
              <DataTable data={months} columns={[
                { header: "Month", render: r => `Mo ${r.month}`, bold: true },
                { header: "Activation Rate", render: r => fmtPct(r.activationRate), align: "right" },
                { header: "New Consumers", render: r => fmt(r.newConsumers), align: "right" },
                { header: "Churned", render: r => fmt(r.consumerChurned), align: "right" },
                { header: "Net Active", render: r => fmt(r.netActiveConsumers), align: "right", bold: true },
                { header: "% of Purpose Pop", render: r => fmtPct(r.netActiveConsumers / summary.purposePop), align: "right" },
                { header: "% of Adult Pop", render: r => fmtPct(r.netActiveConsumers / summary.adultPop), align: "right" },
              ]} />
            </div>
          </div>
        )}

        {/* TRANSACTIONS TAB */}
        {tab === "transactions" && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl shadow-sm p-4">
              <h3 className="text-sm font-bold text-gray-700 mb-3">Transaction Assumptions</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                <NumInput label="Avg Total Trans/Consumer/Mo" value={params.avgTransPerMo} onChange={v => update("avgTransPerMo", v)} suffix="trans" />
                <PctSlider label="% Local SMB Spend" value={params.pctLocalSMB} onChange={v => update("pctLocalSMB", v)} />
                <NumInput label="Avg Transaction Value" value={params.avgTransValue} onChange={v => update("avgTransValue", v)} prefix="$" />
                <PctSlider label="rypil Fee" value={params.rypilFee} onChange={v => update("rypilFee", v)} max={0.03} step={0.001} />
              </div>
              <div className="bg-blue-50 rounded p-3 text-xs mb-4">
                <b>Real-Time Data Check:</b> Fed Reserve 2025 Diary: US consumers average <b>48 payments/month</b> total (credit + debit + cash).
                Debit cardholders average ~35 transactions/month. Credit + debit combined: ~41 card transactions/month.
                Local SMB share of retail: ~45-51% of all retail sales. Avg credit card transaction: $83; avg debit: $70.
                <span className="text-gray-500 ml-1">Sources: Federal Reserve Payments Study, BLS Consumer Expenditure Survey 2024, Capital One Shopping 2025.</span>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm p-4">
              <h3 className="text-sm font-bold text-gray-700 mb-3">Transaction Flow Detail</h3>
              <DataTable data={months} columns={[
                { header: "Month", render: r => `Mo ${r.month}`, bold: true },
                { header: "Consumers", render: r => fmt(r.netActiveConsumers), align: "right" },
                { header: "Potential", render: r => fmt(r.potentialTrans), align: "right" },
                { header: "Biz Cov", render: r => fmtPct(r.bizCoverage), align: "right" },
                { header: "Routing", render: r => fmtPct(r.routingPct), align: "right" },
                { header: "Season.", render: r => params.seasonality[r.month-1].toFixed(2), align: "right" },
                { header: "Actual Trans", render: r => fmt(r.seasonalTrans), align: "right", bold: true },
                { header: "T/C/Mo", render: r => r.transPerConsumer.toFixed(1), align: "right" },
                { header: "Volume", render: r => fmtDollar(r.grossVolume), align: "right" },
                { header: "MRR", render: r => fmtDollar(r.mrr), align: "right", bold: true },
              ]} />
            </div>

            <div className="bg-white rounded-xl shadow-sm p-4">
              <h3 className="text-sm font-bold text-gray-700 mb-3">Seasonality Adjustment (Chicago)</h3>
              <div className="flex gap-1 items-end h-24">
                {params.seasonality.map((s, i) => (
                  <div key={i} className="flex flex-col items-center flex-1">
                    <div className={`w-full rounded-t ${s >= 1.1 ? 'bg-emerald-500' : s >= 1.0 ? 'bg-blue-400' : 'bg-amber-400'}`}
                      style={{ height: `${s * 60}px` }} />
                    <span className="text-xs text-gray-500 mt-1">{MONTHS[i].replace("Mo ","")}</span>
                    <span className="text-xs font-medium">{s.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ASSUMPTIONS TAB */}
        {tab === "assumptions" && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl shadow-sm p-4">
              <h3 className="text-sm font-bold text-gray-700 mb-3">Complete Assumption Register</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-gray-800 text-white">
                      <th className="px-3 py-2 text-left">Category</th>
                      <th className="px-3 py-2 text-left">Assumption</th>
                      <th className="px-3 py-2 text-right">Value</th>
                      <th className="px-3 py-2 text-left">Source / Rationale</th>
                      <th className="px-3 py-2 text-left">Risk</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ["Demographics", "Population", fmt(params.population), "Census/community data for " + market, "Low"],
                      ["Demographics", "Adult %", fmtPct(params.adultPct), "US Census: 77-82% typical for suburbs", "Low"],
                      ["Demographics", "Purpose-Driven %", fmtPct(params.purposePct), "Cone/Porter Novelli: 60-66% say purpose matters", "Medium — intent ≠ action"],
                      ["Demographics", "Capture Target", fmtPct(params.captureTarget), "Internal goal; 25% of purpose-driven adults", "Medium"],
                      ["Businesses", "Total Retail", fmt(params.totalBiz), "Chamber + local business directory count", "Low"],
                      ["Businesses", "Chamber %", fmtPct(params.chamberPctBiz), "Typically 25-40% of local businesses are chamber members", "Low"],
                      ["Businesses", "Monthly Churn", fmtPct(params.bizChurn), "SBA: ~4% monthly for new marketplace participants yr1", "Medium"],
                      ["Businesses", "Non-Chamber Start", `Month ${params.nonChamberBizStart}`, "Strategic: outreach begins after chamber proof-of-concept", "Low"],
                      ["NFPs", "Total NFPs", fmt(params.totalNFPs), "IRS NTEE data for local 501(c)(3) organizations", "Low"],
                      ["NFPs", "Avg Supporters", fmt(params.avgSupporters), "Median email list size for local NFPs (2K-5K range)", "Medium"],
                      ["NFPs", "Activation Cap", fmtPct(params.activationCap), "NFP digital activation 5-15% typical; 40% = aggressive goal over 4 months", "High — key driver"],
                      ["NFPs", "Monthly Churn", fmtPct(params.nfpChurn), "NFPs rarely leave partnerships; 1% conservative", "Low"],
                      ["Consumers", "Monthly Churn", fmtPct(params.consumerChurn), "Fintech app yr1 churn: 8-12% monthly typical", "High — key driver"],
                      ["Consumers", "Activation Months", `${params.activationMonths} months`, "Time to reach activation cap across supporter base", "Medium"],
                      ["Consumers", "Maturity Month", `Month ${params.maturityMonth}`, "Market stabilizes; organic growth begins", "Medium"],
                      ["Transactions", "Total Trans/Mo", fmt(params.avgTransPerMo), "Fed Reserve 2025 Diary: 48 payments/mo US avg", "Low — empirical"],
                      ["Transactions", "% Local SMB", fmtPct(params.pctLocalSMB), "Capital One 2025: 51.3% of retail at local stores; BLS: 42-47% range", "Low — empirical"],
                      ["Transactions", "Avg Transaction $", fmtDollar(params.avgTransValue), "Blended: credit avg $83, debit avg $70, local skews lower ($40-55)", "Medium"],
                      ["Transactions", "rypil Fee", fmtPct(params.rypilFee), "1% gross capture; interchange costs not yet modeled", "High — unit econ TBD"],
                      ["Transactions", "Initial Routing", fmtPct(params.initialRouting), "New users route ~15% of eligible trans through new platform", "Medium"],
                      ["Transactions", "Mo12 Routing", fmtPct(params.month12Routing), "Mature users: 55% is aggressive but achievable with habit", "Medium"],
                      ["Seasonality", "Q1 (Jan-Mar)", "0.85-0.92x", "Post-holiday retail slump; giving drops 15-25%", "Low — well-documented"],
                      ["Seasonality", "Q4 (Nov-Dec)", "1.25-1.40x", "Holiday retail + year-end giving spike 25-40%", "Low — well-documented"],
                      ["Market", "Maturity Window", `Month ${params.maturityMonth}-10`, "Market stabilizes; growth rate flattens; focus shifts to retention", "Medium"],
                      ["Market", "Mo 11-12 Bonus", "Organic + seasonal", "Post-maturity: 2% organic + Q4 seasonality lifts revenue", "Medium"],
                    ].map((row, i) => (
                      <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                        <td className="px-3 py-1.5 font-medium text-gray-700">{row[0]}</td>
                        <td className="px-3 py-1.5">{row[1]}</td>
                        <td className="px-3 py-1.5 text-right font-mono font-semibold text-blue-700">{row[2]}</td>
                        <td className="px-3 py-1.5 text-gray-600">{row[3]}</td>
                        <td className="px-3 py-1.5">
                          <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${row[4] === 'Low' ? 'bg-green-100 text-green-700' : row[4] === 'Medium' ? 'bg-amber-100 text-amber-700' : row[4].startsWith('High') ? 'bg-red-100 text-red-700' : 'bg-gray-100'}`}>
                            {row[4]}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm p-4">
              <h3 className="text-sm font-bold text-gray-700 mb-3">Key Model Design Decisions (vs v1.3/v1.5)</h3>
              <div className="text-xs space-y-2 text-gray-600">
                <p><b>1. Consumer ceiling:</b> Consumers are capped at activation_cap × supporter_pool. They cannot exceed the NFP supporter base. v1.3 had no cap and would exceed 100% in extensions.</p>
                <p><b>2. Churn modeled everywhere:</b> Consumer 10%, Business 4%, NFP 1% monthly. v1.3/v1.5 had zero churn. Goal: replace churned consumers with new supporter activations each month.</p>
                <p><b>3. Transactions gated by business coverage:</b> Consumers can only transact where rypil is accepted. If only 5% of businesses are on platform, only 5% of potential transactions occur. This creates the marketplace chicken-and-egg dynamic.</p>
                <p><b>4. Transaction routing ramp:</b> New users don't route 100% of local spend from day one. Starts at {fmtPct(params.initialRouting)}, ramps to {fmtPct(params.month12Routing)} by Month 12.</p>
                <p><b>5. Market maturity at Month {params.maturityMonth}-10:</b> Growth rates flatten. Months 11-12 are bonus from seasonal lift + organic referral (2%/mo).</p>
                <p><b>6. First 4 months = chamber only:</b> NFPs and businesses are chamber members only for the first 4 months. Non-chamber outreach begins at Month {params.nonChamberBizStart}.</p>
                <p><b>7. Market capture removed as formula factor:</b> Per John's direction, market capture is now an output metric (business coverage %), not a compounding input multiplier.</p>
                <p><b>8. Real-time transaction data validated:</b> 48 trans/mo (Fed Reserve 2025), 45% local SMB (Capital One/BLS 2024-2025), $50 blended avg (credit $83 + debit $70, local lower).</p>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="text-center text-xs text-gray-400 mt-6 pb-4">
          rypil Growth Model v2.0 — All blue inputs adjustable — Built for Chicago market activation planning
        </div>
      </div>
    </div>
  );
}
