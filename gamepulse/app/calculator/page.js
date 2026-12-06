'use client';

import React, { useState, useMemo } from 'react';
import { 
  Calculator, 
  DollarSign, 
  TrendingUp, 
  Users, 
  Tv, 
  ShoppingBag, 
  Target, 
  Sparkles, 
  Download, 
  Check, 
  ArrowRight,
  ShieldCheck,
  Percent,
  Layers,
  HelpCircle
} from 'lucide-react';
import styles from './Calculator.module.css';

const GENRE_PRESETS = [
  {
    id: 'hypercasual',
    name: 'Hyper-Casual',
    icon: '⚡',
    dau: 120000,
    monthlyDownloads: 250000,
    d1: 38,
    d7: 12,
    d30: 3,
    adShare: 85,
    ecpm: 12.0,
    adImpressions: 4.5,
    payerConversion: 0.8,
    arppu: 2.99,
    cpi: 0.45,
    platformFee: 15
  },
  {
    id: 'casual',
    name: 'Casual / Puzzle',
    icon: '🧩',
    dau: 65000,
    monthlyDownloads: 90000,
    d1: 42,
    d7: 20,
    d30: 8,
    adShare: 45,
    ecpm: 16.5,
    adImpressions: 2.8,
    payerConversion: 3.2,
    arppu: 8.5,
    cpi: 1.25,
    platformFee: 15
  },
  {
    id: 'midcore',
    name: 'Midcore / RPG',
    icon: '⚔️',
    dau: 35000,
    monthlyDownloads: 45000,
    d1: 36,
    d7: 18,
    d30: 9,
    adShare: 15,
    ecpm: 22.0,
    adImpressions: 1.2,
    payerConversion: 5.5,
    arppu: 28.0,
    cpi: 3.20,
    platformFee: 30
  },
  {
    id: 'strategy',
    name: '4X Strategy',
    icon: '🏰',
    dau: 20000,
    monthlyDownloads: 22000,
    d1: 32,
    d7: 17,
    d30: 12,
    adShare: 5,
    ecpm: 25.0,
    adImpressions: 0.8,
    payerConversion: 7.2,
    arppu: 65.0,
    cpi: 7.50,
    platformFee: 30
  },
  {
    id: 'casino',
    name: 'Social Casino',
    icon: '🎰',
    dau: 28000,
    monthlyDownloads: 35000,
    d1: 35,
    d7: 16,
    d30: 8,
    adShare: 10,
    ecpm: 24.0,
    adImpressions: 1.0,
    payerConversion: 6.0,
    arppu: 45.0,
    cpi: 4.80,
    platformFee: 30
  }
];

export default function CalculatorPage() {
  const [activePreset, setActivePreset] = useState('casual');

  // Input states
  const [dau, setDau] = useState(65000);
  const [monthlyDownloads, setMonthlyDownloads] = useState(90000);
  const [d1, setD1] = useState(42);
  const [d7, setD7] = useState(20);
  const [d30, setD30] = useState(8);
  const [adShare, setAdShare] = useState(45);
  const [ecpm, setEcpm] = useState(16.5);
  const [adImpressions, setAdImpressions] = useState(2.8);
  const [payerConversion, setPayerConversion] = useState(3.2);
  const [arppu, setArppu] = useState(8.5);
  const [cpi, setCpi] = useState(1.25);
  const [platformFee, setPlatformFee] = useState(15);
  const [copied, setCopied] = useState(false);

  const applyPreset = (preset) => {
    setActivePreset(preset.id);
    setDau(preset.dau);
    setMonthlyDownloads(preset.monthlyDownloads);
    setD1(preset.d1);
    setD7(preset.d7);
    setD30(preset.d30);
    setAdShare(preset.adShare);
    setEcpm(preset.ecpm);
    setAdImpressions(preset.adImpressions);
    setPayerConversion(preset.payerConversion);
    setArppu(preset.arppu);
    setCpi(preset.cpi);
    setPlatformFee(preset.platformFee);
  };

  // Financial calculations
  const calculations = useMemo(() => {
    // Ad Revenue
    const dailyAdRevenue = (dau * adImpressions * ecpm) / 1000;
    const monthlyAdRevenue = dailyAdRevenue * 30;

    // IAP Revenue
    const monthlyPayers = monthlyDownloads * (payerConversion / 100);
    const monthlyIapRevenue = monthlyPayers * arppu;

    // Gross & Net Totals
    const monthlyGrossRevenue = monthlyAdRevenue + monthlyIapRevenue;
    const netStoreRate = (100 - platformFee) / 100;
    const monthlyNetRevenue = (monthlyIapRevenue * netStoreRate) + monthlyAdRevenue;
    const annualGrossRevenue = monthlyGrossRevenue * 12;
    const annualNetRevenue = monthlyNetRevenue * 12;

    // User Acquisition (UA)
    const monthlyUaSpend = monthlyDownloads * cpi;
    const monthlyNetProfit = monthlyNetRevenue - monthlyUaSpend;
    const monthlyRoi = monthlyUaSpend > 0 ? ((monthlyNetProfit / monthlyUaSpend) * 100) : 0;

    // ARPU & Retention LTV Curve
    const effectiveMonthlyUsers = Math.max(1, monthlyDownloads);
    const monthlyArpu = monthlyNetRevenue / effectiveMonthlyUsers;
    const dailyArpu = monthlyArpu / 30;

    // Cumulative LTV Milestones (Power-law retention integral)
    // Area under the retention curve: sum of active days * daily ARPU
    const d1Ltv = parseFloat((dailyArpu * 1.0).toFixed(2));
    const d7Ltv = parseFloat((d1Ltv + (dailyArpu * 6 * (d1 / 100))).toFixed(2));
    const d30Ltv = parseFloat((d7Ltv + (dailyArpu * 23 * (d7 / 100))).toFixed(2));
    const d60Ltv = parseFloat((d30Ltv + (dailyArpu * 30 * (d30 / 100))).toFixed(2));
    const d90Ltv = parseFloat((d60Ltv + (dailyArpu * 30 * (d30 * 0.75 / 100))).toFixed(2));
    const d180Ltv = parseFloat((d90Ltv + (dailyArpu * 90 * (d30 * 0.5 / 100))).toFixed(2));

    const ltvCurve = [
      { day: 'D1', val: d1Ltv, days: 1 },
      { day: 'D7', val: d7Ltv, days: 7 },
      { day: 'D30', val: d30Ltv, days: 30 },
      { day: 'D60', val: d60Ltv, days: 60 },
      { day: 'D90', val: d90Ltv, days: 90 },
      { day: 'D180', val: d180Ltv, days: 180 }
    ];

    // Breakeven Day & Max Breakeven CPI
    let breakevenDay = 'D180+';
    if (d1Ltv >= cpi) breakevenDay = 'Day 1';
    else if (d7Ltv >= cpi) breakevenDay = 'Day 7';
    else if (d30Ltv >= cpi) breakevenDay = 'Day 30';
    else if (d60Ltv >= cpi) breakevenDay = 'Day 60';
    else if (d90Ltv >= cpi) breakevenDay = 'Day 90';
    else if (d180Ltv >= cpi) breakevenDay = 'Day 180';

    const maxBreakevenCpi = d180Ltv;

    return {
      monthlyAdRevenue: Math.round(monthlyAdRevenue),
      monthlyIapRevenue: Math.round(monthlyIapRevenue),
      monthlyGrossRevenue: Math.round(monthlyGrossRevenue),
      monthlyNetRevenue: Math.round(monthlyNetRevenue),
      annualGrossRevenue: Math.round(annualGrossRevenue),
      annualNetRevenue: Math.round(annualNetRevenue),
      monthlyUaSpend: Math.round(monthlyUaSpend),
      monthlyNetProfit: Math.round(monthlyNetProfit),
      monthlyRoi: Math.round(monthlyRoi),
      ltvCurve,
      breakevenDay,
      maxBreakevenCpi
    };
  }, [dau, monthlyDownloads, d1, d7, d30, ecpm, adImpressions, payerConversion, arppu, cpi, platformFee]);

  const formatCurrency = (val) => {
    if (val >= 1000000) return '$' + (val / 1000000).toFixed(2) + 'M';
    if (val >= 1000) return '$' + (val / 1000).toFixed(1) + 'K';
    return '$' + val.toLocaleString();
  };

  const exportModel = () => {
    const model = {
      preset: activePreset,
      inputs: {
        dau,
        monthlyDownloads,
        d1Retention: `${d1}%`,
        d7Retention: `${d7}%`,
        d30Retention: `${d30}%`,
        ecpm: `$${ecpm}`,
        adImpressionsPerDau: adImpressions,
        payerConversionRate: `${payerConversion}%`,
        arppu: `$${arppu}`,
        blendedCpi: `$${cpi}`,
        platformFee: `${platformFee}%`
      },
      projections: {
        monthlyGross: `$${calculations.monthlyGrossRevenue.toLocaleString()}`,
        monthlyNet: `$${calculations.monthlyNetRevenue.toLocaleString()}`,
        annualGross: `$${calculations.annualGrossRevenue.toLocaleString()}`,
        annualNet: `$${calculations.annualNetRevenue.toLocaleString()}`,
        monthlyUaSpend: `$${calculations.monthlyUaSpend.toLocaleString()}`,
        monthlyNetProfit: `$${calculations.monthlyNetProfit.toLocaleString()}`,
        monthlyRoiPct: `${calculations.monthlyRoi}%`,
        breakevenPayback: calculations.breakevenDay,
        maxBreakevenCpi: `$${calculations.maxBreakevenCpi.toFixed(2)}`,
        ltvMilestones: calculations.ltvCurve.reduce((acc, cur) => ({ ...acc, [cur.day]: `$${cur.val.toFixed(2)}` }), {})
      },
      timestamp: new Date().toISOString()
    };

    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(model, null, 2));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute('href', dataStr);
    dlAnchorElem.setAttribute('download', `financial_model_${activePreset}.json`);
    document.body.appendChild(dlAnchorElem);
    dlAnchorElem.click();
    dlAnchorElem.remove();

    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  // SVG Chart Geometry
  const maxLtvVal = Math.max(calculations.maxBreakevenCpi, cpi * 1.4, 2.0);
  const chartHeight = 180;
  const chartWidth = 520;
  const paddingX = 40;
  const paddingY = 20;

  const points = calculations.ltvCurve.map((pt, idx) => {
    const x = paddingX + (idx / (calculations.ltvCurve.length - 1)) * (chartWidth - paddingX * 2);
    const y = chartHeight - paddingY - (pt.val / maxLtvVal) * (chartHeight - paddingY * 2);
    return { x, y, ...pt };
  });

  const pathD = points.reduce((acc, pt, idx) => {
    return idx === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`;
  }, '');

  const cpiY = chartHeight - paddingY - (cpi / maxLtvVal) * (chartHeight - paddingY * 2);

  return (
    <div className={styles.container}>
      {/* Hero */}
      <header className={styles.hero}>
        <div className={styles.heroBadge}>
          <Calculator size={14} /> GamePulse Financial Studio
        </div>
        <h1 className={styles.heroTitle}>
          <Calculator size={38} color="#10b981" />
          Interactive Revenue & <span className="gradient-text">LTV Modeling Studio</span>
        </h1>
        <p className={styles.heroSubtitle}>
          Simulate monetization scenarios, calculate empirical cumulative Lifetime Value (LTV) curves, determine breakeven CPI thresholds, and forecast annual studio cash flow.
        </p>
      </header>

      {/* Genre Presets */}
      <div className={styles.presetsWrapper}>
        <div className={styles.presetsTitle}>
          <Sparkles size={14} color="#10b981" /> Select Genre Financial Benchmark Preset
        </div>
        <div className={styles.presetsList}>
          {GENRE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              onClick={() => applyPreset(preset)}
              className={`${styles.presetBtn} ${activePreset === preset.id ? styles.presetActive : ''}`}
            >
              <span>{preset.icon}</span>
              <span>{preset.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Interactive Studio Grid */}
      <div className={styles.studioLayout}>
        {/* Left Column: Sliders & Controls */}
        <div className={styles.inputColumn}>
          
          {/* Audience & Retention */}
          <div className={styles.cardSection}>
            <div className={styles.sectionHeader}>
              <Users size={18} color="#10b981" />
              <span className={styles.sectionTitle}>Audience & Retention Curves</span>
            </div>

            <div className={styles.formGroup}>
              <div className={styles.labelRow}>
                <span className={styles.inputLabel}>Daily Active Users (DAU)</span>
                <span className={styles.inputValueDisplay}>{dau.toLocaleString()}</span>
              </div>
              <input 
                type="range" 
                min="1000" 
                max="500000" 
                step="2000" 
                value={dau} 
                onChange={e => setDau(Number(e.target.value))}
                className={styles.slider}
              />
            </div>

            <div className={styles.formGroup}>
              <div className={styles.labelRow}>
                <span className={styles.inputLabel}>New Monthly Installs (Downloads)</span>
                <span className={styles.inputValueDisplay}>{monthlyDownloads.toLocaleString()}</span>
              </div>
              <input 
                type="range" 
                min="2000" 
                max="1000000" 
                step="5000" 
                value={monthlyDownloads} 
                onChange={e => setMonthlyDownloads(Number(e.target.value))}
                className={styles.slider}
              />
            </div>

            <div className={styles.threeCol}>
              <div className={styles.formGroup}>
                <div className={styles.labelRow}>
                  <span className={styles.inputLabel}>D1 Ret.</span>
                  <span className={styles.inputValueDisplay}>{d1}%</span>
                </div>
                <input 
                  type="range" 
                  min="10" 
                  max="65" 
                  value={d1} 
                  onChange={e => setD1(Number(e.target.value))}
                  className={styles.slider}
                />
              </div>

              <div className={styles.formGroup}>
                <div className={styles.labelRow}>
                  <span className={styles.inputLabel}>D7 Ret.</span>
                  <span className={styles.inputValueDisplay}>{d7}%</span>
                </div>
                <input 
                  type="range" 
                  min="4" 
                  max="40" 
                  value={d7} 
                  onChange={e => setD7(Number(e.target.value))}
                  className={styles.slider}
                />
              </div>

              <div className={styles.formGroup}>
                <div className={styles.labelRow}>
                  <span className={styles.inputLabel}>D30 Ret.</span>
                  <span className={styles.inputValueDisplay}>{d30}%</span>
                </div>
                <input 
                  type="range" 
                  min="1" 
                  max="25" 
                  value={d30} 
                  onChange={e => setD30(Number(e.target.value))}
                  className={styles.slider}
                />
              </div>
            </div>
          </div>

          {/* Ad Monetization */}
          <div className={styles.cardSection}>
            <div className={styles.sectionHeader}>
              <Tv size={18} color="#38bdf8" />
              <span className={styles.sectionTitle}>In-Game Ad Monetization</span>
            </div>

            <div className={styles.twoCol}>
              <div className={styles.formGroup}>
                <div className={styles.labelRow}>
                  <span className={styles.inputLabel}>Blended eCPM ($)</span>
                  <span className={styles.inputValueDisplay}>${ecpm.toFixed(2)}</span>
                </div>
                <input 
                  type="number" 
                  step="0.5" 
                  min="1" 
                  max="100" 
                  value={ecpm} 
                  onChange={e => setEcpm(parseFloat(e.target.value) || 1)}
                  className={styles.numberInput}
                />
              </div>

              <div className={styles.formGroup}>
                <div className={styles.labelRow}>
                  <span className={styles.inputLabel}>Ads / DAU / Day</span>
                  <span className={styles.inputValueDisplay}>{adImpressions.toFixed(1)}</span>
                </div>
                <input 
                  type="number" 
                  step="0.2" 
                  min="0.2" 
                  max="20" 
                  value={adImpressions} 
                  onChange={e => setAdImpressions(parseFloat(e.target.value) || 0.2)}
                  className={styles.numberInput}
                />
              </div>
            </div>
          </div>

          {/* IAP Monetization & Platform Fee */}
          <div className={styles.cardSection}>
            <div className={styles.sectionHeader}>
              <ShoppingBag size={18} color="#f59e0b" />
              <span className={styles.sectionTitle}>In-App Purchases (IAP)</span>
            </div>

            <div className={styles.twoCol}>
              <div className={styles.formGroup}>
                <div className={styles.labelRow}>
                  <span className={styles.inputLabel}>Payer Conversion</span>
                  <span className={styles.inputValueDisplay}>{payerConversion.toFixed(1)}%</span>
                </div>
                <input 
                  type="number" 
                  step="0.2" 
                  min="0.1" 
                  max="25" 
                  value={payerConversion} 
                  onChange={e => setPayerConversion(parseFloat(e.target.value) || 0.1)}
                  className={styles.numberInput}
                />
              </div>

              <div className={styles.formGroup}>
                <div className={styles.labelRow}>
                  <span className={styles.inputLabel}>ARPPU ($)</span>
                  <span className={styles.inputValueDisplay}>${arppu.toFixed(2)}</span>
                </div>
                <input 
                  type="number" 
                  step="1" 
                  min="1" 
                  max="500" 
                  value={arppu} 
                  onChange={e => setArppu(parseFloat(e.target.value) || 1)}
                  className={styles.numberInput}
                />
              </div>
            </div>

            <div className={styles.formGroup} style={{ marginTop: 12 }}>
              <div className={styles.labelRow}>
                <span className={styles.inputLabel}>Platform Store Fee Cut</span>
                <span className={styles.inputValueDisplay}>{platformFee}%</span>
              </div>
              <div className={styles.feeToggleWrapper}>
                <button 
                  onClick={() => setPlatformFee(15)} 
                  className={`${styles.feeToggleBtn} ${platformFee === 15 ? styles.feeToggleActive : ''}`}
                >
                  15% (Small Business / Subscriptions)
                </button>
                <button 
                  onClick={() => setPlatformFee(30)} 
                  className={`${styles.feeToggleBtn} ${platformFee === 30 ? styles.feeToggleActive : ''}`}
                >
                  30% (Standard Tier)
                </button>
              </div>
            </div>
          </div>

          {/* User Acquisition (UA) CPI */}
          <div className={styles.cardSection}>
            <div className={styles.sectionHeader}>
              <Target size={18} color="#ef4444" />
              <span className={styles.sectionTitle}>User Acquisition (UA)</span>
            </div>

            <div className={styles.formGroup}>
              <div className={styles.labelRow}>
                <span className={styles.inputLabel}>Blended Cost Per Install (CPI)</span>
                <span className={styles.inputValueDisplay} style={{ color: '#ef4444' }}>${cpi.toFixed(2)}</span>
              </div>
              <input 
                type="range" 
                min="0.1" 
                max="15.0" 
                step="0.05" 
                value={cpi} 
                onChange={e => setCpi(parseFloat(e.target.value))}
                className={styles.slider}
                style={{ accentColor: '#ef4444' }}
              />
            </div>
          </div>

        </div>

        {/* Right Column: Financial Forecast & LTV Engine */}
        <div className={styles.resultsColumn}>
          
          {/* Executive KPI Cards */}
          <div className={styles.kpiGrid}>
            <div className={styles.kpiCard}>
              <div className={styles.kpiCardGlow} style={{ background: 'rgba(16, 185, 129, 0.2)' }} />
              <div className={styles.kpiLabel}>Gross Monthly Revenue</div>
              <div className={styles.kpiValue} style={{ color: '#10b981' }}>
                {formatCurrency(calculations.monthlyGrossRevenue)}
              </div>
              <div className={styles.kpiSub}>
                Ads: {formatCurrency(calculations.monthlyAdRevenue)} · IAP: {formatCurrency(calculations.monthlyIapRevenue)}
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiCardGlow} style={{ background: 'rgba(56, 189, 248, 0.2)' }} />
              <div className={styles.kpiLabel}>Net Monthly Revenue</div>
              <div className={styles.kpiValue} style={{ color: '#38bdf8' }}>
                {formatCurrency(calculations.monthlyNetRevenue)}
              </div>
              <div className={styles.kpiSub}>
                Post {platformFee}% store platform deduction
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiCardGlow} style={{ background: 'rgba(245, 158, 11, 0.2)' }} />
              <div className={styles.kpiLabel}>Net Annual Runway</div>
              <div className={styles.kpiValue} style={{ color: '#fbbf24' }}>
                {formatCurrency(calculations.annualNetRevenue)}
              </div>
              <div className={styles.kpiSub}>
                Annual gross: {formatCurrency(calculations.annualGrossRevenue)}
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiCardGlow} style={{ background: 'rgba(139, 92, 246, 0.2)' }} />
              <div className={styles.kpiLabel}>Payback & Breakeven CPI</div>
              <div className={styles.kpiValue} style={{ color: '#c084fc' }}>
                {calculations.breakevenDay}
              </div>
              <div className={styles.kpiSub}>
                Max breakeven CPI: <strong style={{ color: '#fff' }}>${calculations.maxBreakevenCpi.toFixed(2)}</strong>
              </div>
            </div>
          </div>

          {/* Cumulative LTV Curve Chart */}
          <div className={styles.chartCard}>
            <div className={styles.chartHeader}>
              <div className={styles.chartTitle}>
                <TrendingUp size={18} color="#10b981" />
                Cumulative LTV Curve vs Blended CPI
              </div>
              <div className={styles.legend}>
                <div className={styles.legendItem}>
                  <div className={styles.legendDot} style={{ background: '#10b981' }} />
                  <span>Cumulative LTV</span>
                </div>
                <div className={styles.legendItem}>
                  <div className={styles.legendDot} style={{ background: '#ef4444' }} />
                  <span>CPI (${cpi.toFixed(2)})</span>
                </div>
              </div>
            </div>

            {/* Responsive SVG Chart */}
            <div style={{ width: '100%', overflowX: 'auto' }}>
              <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} style={{ width: '100%', height: 'auto', background: 'rgba(0,0,0,0.25)', borderRadius: '12px' }}>
                {/* Horizontal CPI line */}
                <line 
                  x1={paddingX} 
                  y1={cpiY} 
                  x2={chartWidth - paddingX} 
                  y2={cpiY} 
                  stroke="#ef4444" 
                  strokeWidth="2" 
                  strokeDasharray="4 4" 
                />
                <text x={chartWidth - paddingX - 60} y={cpiY - 6} fill="#ef4444" fontSize="10" fontWeight="bold">
                  CPI ${cpi.toFixed(2)}
                </text>

                {/* Curve path */}
                <path d={pathD} fill="none" stroke="#10b981" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />

                {/* Points */}
                {points.map((pt, idx) => (
                  <g key={idx}>
                    <circle cx={pt.x} cy={pt.y} r="5" fill="#10b981" stroke="#fff" strokeWidth="1.5" />
                    <text x={pt.x} y={pt.y - 10} fill="#fff" fontSize="10" fontWeight="bold" textAnchor="middle">
                      ${pt.val.toFixed(2)}
                    </text>
                    <text x={pt.x} y={chartHeight - 4} fill="#94a3b8" fontSize="10" textAnchor="middle">
                      {pt.day}
                    </text>
                  </g>
                ))}
              </svg>
            </div>

            {/* LTV Milestones Table */}
            <table className={styles.ltvTable}>
              <thead>
                <tr>
                  <th>Milestone</th>
                  <th>Cumulative LTV</th>
                  <th>CPI (${cpi.toFixed(2)})</th>
                  <th>Profit Margin / User</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {calculations.ltvCurve.map((m) => {
                  const diff = m.val - cpi;
                  const isProfitable = diff >= 0;
                  return (
                    <tr key={m.day}>
                      <td style={{ fontWeight: 700 }}>{m.day}</td>
                      <td style={{ fontWeight: 800, color: '#10b981' }}>${m.val.toFixed(2)}</td>
                      <td>${cpi.toFixed(2)}</td>
                      <td style={{ fontWeight: 700, color: isProfitable ? '#10b981' : '#ef4444' }}>
                        {isProfitable ? `+$${diff.toFixed(2)}` : `-$${Math.abs(diff).toFixed(2)}`}
                      </td>
                      <td>
                        <span className={isProfitable ? styles.breakevenBadgeGood : styles.breakevenBadgeBad}>
                          {isProfitable ? 'Profitable' : 'Payback Pending'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* UA Profitability Summary Card */}
          <div className={styles.cardSection}>
            <div className={styles.sectionHeader}>
              <DollarSign size={18} color="#10b981" />
              <span className={styles.sectionTitle}>Paid UA Profitability Engine</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, textAlign: 'center' }}>
              <div>
                <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase' }}>Monthly UA Spend</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#ef4444' }}>
                  {formatCurrency(calculations.monthlyUaSpend)}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase' }}>Monthly Net Profit</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: calculations.monthlyNetProfit >= 0 ? '#10b981' : '#ef4444' }}>
                  {formatCurrency(calculations.monthlyNetProfit)}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase' }}>UA ROI %</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: calculations.monthlyRoi >= 0 ? '#10b981' : '#ef4444' }}>
                  {calculations.monthlyRoi}%
                </div>
              </div>
            </div>
          </div>

          {/* Export Toolbar */}
          <div className={styles.exportToolbar}>
            <button onClick={exportModel} className={styles.btnExport}>
              {copied ? <Check size={16} color="#10b981" /> : <Download size={16} />}
              {copied ? 'Model Exported!' : 'Export Financial Model (JSON)'}
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}
