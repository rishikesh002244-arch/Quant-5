'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Copy,
  Crosshair,
  FileText,
  LogOut,
  Moon,
  Radio,
  RefreshCw,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  TrendingUp,
  Upload,
  User as UserIcon,
  PlayCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { generateHistoricalDataset, parseCustomCSV } from '@/lib/historicalData';
import { DEFAULT_FACTORS, DEFAULT_RISK_CONFIG, runBacktest } from '@/lib/quantEngine';
import { FactorConfig, OHLCVBar, PRIntelligence, PRState, RiskConfig } from '@/lib/types';
import type { UserSession } from '@/app/api/auth/route';
import TacticalOnboarding from './TacticalOnboarding';
import AuthModal from './AuthModal';

const TICKERS = [
  { symbol: 'AAPL', name: 'Apple Inc.' },
  { symbol: 'MSFT', name: 'Microsoft Corp.' },
  { symbol: 'NVDA', name: 'NVIDIA Corp.' },
  { symbol: 'TSLA', name: 'Tesla Inc.' },
];

export default function QuantTerminal() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [ticker, setTicker] = useState<string>('AAPL');
  const [bars, setBars] = useState<OHLCVBar[]>(() => generateHistoricalDataset('AAPL', 650));
  const [dataSource, setDataSource] = useState<'yahoo-finance' | 'offline-fallback' | 'custom-csv'>('offline-fallback');
  const [loadingData, setLoadingData] = useState(false);

  const [factors, setFactors] = useState<FactorConfig[]>(DEFAULT_FACTORS);
  const [risk, setRisk] = useState<RiskConfig>(DEFAULT_RISK_CONFIG);
  const [livePROverride, setLivePROverride] = useState<PRState | null>(null);
  const [prIntel, setPrIntel] = useState<PRIntelligence | null>(null);
  const [scanningPR, setScanningPR] = useState(false);

  const [activeTab, setActiveTab] = useState<'terminal' | 'trades' | 'report'>('terminal');
  const [showAblation, setShowAblation] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [user, setUser] = useState<UserSession | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);
  const [aiLog, setAiLog] = useState(
    `• Used Gemini 2.5 Flash with Google Search Grounding for live YouTube & News PR sentiment classification.\n• Used Antigravity AI for full-stack Next.js TypeScript architecture, Recharts visualization, and 5-factor backtest engine.\n• All quantitative formulas (EMA, RSI, ATR, Volume MA, Fractional Sizing, Circuit Breaker) were deterministic and verified.`
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Initialize theme, onboarding, and auth session
  useEffect(() => {
    const savedTheme = localStorage.getItem('vanguard_theme') as 'dark' | 'light' | null;
    const initialTheme = savedTheme || 'dark';
    setTheme(initialTheme);
    document.documentElement.classList.toggle('dark', initialTheme === 'dark');

    const seen = localStorage.getItem('vanguard_briefing_seen');
    if (!seen) {
      setShowOnboarding(true);
    }

    fetch('/api/auth')
      .then((r) => r.json())
      .then((d) => {
        if (d?.user) setUser(d.user);
      })
      .catch(() => {});
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('vanguard_theme', next);
    document.documentElement.classList.toggle('dark', next === 'dark');
  };

  // Fetch market data & PR intelligence when ticker changes
  useEffect(() => {
    let cancelled = false;
    setLoadingData(true);
    fetch(`/api/market-data?ticker=${encodeURIComponent(ticker)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && Array.isArray(d?.bars) && d.bars.length >= 60) {
          setBars(d.bars);
          setDataSource(d.source || 'offline-fallback');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBars(generateHistoricalDataset(ticker, 650));
          setDataSource('offline-fallback');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingData(false);
      });

    scanPRIntelligence(ticker);
    return () => {
      cancelled = true;
    };
  }, [ticker]);

  const scanPRIntelligence = async (targetTicker: string) => {
    setScanningPR(true);
    try {
      const res = await fetch('/api/pr-intelligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticker: targetTicker }),
      });
      const data: PRIntelligence = await res.json();
      setPrIntel(data);
    } catch {
      // ignore
    } finally {
      setScanningPR(false);
    }
  };

  const handleCSVUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseCustomCSV(String(reader.result || ''));
        setBars(parsed);
        setDataSource('custom-csv');
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Invalid CSV format');
      }
    };
    reader.readAsText(file);
  };

  const handleFactorWeightChange = (id: FactorConfig['id'], newWeight: number) => {
    setFactors((prev) => prev.map((f) => (f.id === id ? { ...f, weight: newWeight } : f)));
  };

  const handleFactorToggle = (id: FactorConfig['id']) => {
    setFactors((prev) => prev.map((f) => (f.id === id ? { ...f, enabled: !f.enabled } : f)));
  };

  const handleLogout = async () => {
    await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' }),
    });
    setUser(null);
  };

  const backtest = useMemo(
    () => runBacktest(bars, factors, risk, livePROverride),
    [bars, factors, risk, livePROverride]
  );

  const totalWeight = factors.filter((f) => f.enabled).reduce((s, f) => s + f.weight, 0);

  const signalColors = {
    BUY: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/40',
    SELL: 'bg-rose-500/15 text-rose-500 border-rose-500/40',
    'STAY OUT': 'bg-amber-500/15 text-amber-500 border-amber-500/40',
  };

  const prBadgeColors: Record<PRState, string> = {
    GOOD: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/40',
    MODERATE: 'bg-sky-500/15 text-sky-500 border-sky-500/40',
    NOTHING: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
    BAD: 'bg-rose-500/15 text-rose-500 border-rose-500/40',
  };

  const copyHackathonReport = () => {
    const md = `# Vanguard 5-Factor Quant Terminal — Hackathon Submission
**Ticker:** ${ticker} (${bars.length} trading days, 75% In-Sample / 25% Unseen Out-of-Sample)
**Net Return:** ${backtest.metrics.totalReturnPct}% ($${backtest.metrics.totalReturnDollar.toLocaleString()})
**Out-of-Sample Return:** ${backtest.metrics.outOfSampleReturnPct}%
**4-Factor Ablation (No Media PR):** ${backtest.metrics.ablationReturnPct}%
**Sharpe Ratio:** ${backtest.metrics.sharpeRatio} | **Max Drawdown:** ${backtest.metrics.maxDrawdownPct}% | **Win Rate:** ${backtest.metrics.winRatePct}%

## System Design
5-Factor weighted composite scoring (-1.00 to +1.00) with BUY (>= +0.30), SELL (<= -0.30), and STAY OUT (-0.30 to +0.30) cash preservation.

## AI Usage Log
${aiLog}`;
    navigator.clipboard.writeText(md);
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-300">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[var(--bg-card)]/85 border-b border-[var(--border-subtle)]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl ig-gradient-ring flex items-center justify-center text-white shadow-md">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-base sm:text-lg tracking-tight">Vanguard 5-Factor</h1>
                <span className="hidden md:inline-flex px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                  Quant Terminal
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] hidden sm:block">
                Dumroo.ai 5-Factor Trading Decision System
              </p>
            </div>
          </div>

          {/* Ticker & Data Controls */}
          <div data-tour="step-1" className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center rounded-xl bg-[var(--bg-elevated)] p-1 border border-[var(--border-subtle)]">
              {TICKERS.map((t) => (
                <button
                  key={t.symbol}
                  onClick={() => setTicker(t.symbol)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    ticker === t.symbol
                      ? 'ig-gradient-ring text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.symbol}
                </button>
              ))}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              onChange={handleCSVUpload}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-elevated)] hover:opacity-90 border border-[var(--border-subtle)] transition-all cursor-pointer"
              title="Upload custom daily OHLCV CSV"
            >
              <Upload className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>

          {/* Right Actions: Replay Briefing, Theme Toggle, Auth */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowOnboarding(true)}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 border border-emerald-500/30 transition-all cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5" />
              Replay Briefing
            </button>

            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:opacity-85 transition-all cursor-pointer"
              aria-label="Toggle Dark/Light Mode"
              title={theme === 'dark' ? 'Switch to Cheerful Light Mode' : 'Switch to Instagram Dark Mode'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-600" />
              )}
            </button>

            {user ? (
              <div className="flex items-center gap-2 pl-1">
                <div className="w-8 h-8 rounded-full ig-gradient-ring p-[2px]">
                  <div className="w-full h-full rounded-full bg-[var(--bg-card)] flex items-center justify-center text-xs font-bold">
                    {user.avatarInitials}
                  </div>
                </div>
                <div className="hidden lg:block text-left">
                  <p className="text-xs font-semibold leading-none">{user.name}</p>
                  <p className="text-[10px] text-[var(--text-secondary)]">{user.role}</p>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-rose-500 transition-colors cursor-pointer"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowAuthModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl ig-gradient-ring text-white text-xs font-semibold shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
              >
                <UserIcon className="w-3.5 h-3.5" />
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Sub-navigation Tabs */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
            {[
              { id: 'terminal', label: 'Quant Terminal', icon: BarChart3 },
              { id: 'trades', label: `Trade Reason Log (${backtest.trades.length})`, icon: FileText },
              { id: 'report', label: 'Hackathon Report & AI Log', icon: BookOpen },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'ig-gradient-ring text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)]">
              <Radio className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
              {loadingData ? 'Syncing...' : `${bars.length} Trading Days (${dataSource})`}
            </span>
            <span className="hidden sm:inline-flex px-2.5 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)]">
              Split: 75% In-Sample / 25% Unseen ({backtest.splitDate})
            </span>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {activeTab === 'terminal' && (
            <motion.div
              key="terminal"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {/* Live Decision Engine Banner */}
              <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 shadow-sm">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start sm:items-center gap-4">
                    <motion.div
                      key={backtest.latestSignal.action}
                      initial={{ scale: 0.9, opacity: 0.7 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className={`px-4 py-2.5 rounded-xl border text-center min-w-[130px] ${
                        signalColors[backtest.latestSignal.action]
                      }`}
                    >
                      <div className="text-[10px] font-mono uppercase tracking-widest opacity-80">
                        Latest Signal
                      </div>
                      <div className="text-xl font-extrabold tracking-tight">
                        {backtest.latestSignal.action}
                      </div>
                    </motion.div>

                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold">
                          {ticker} @ ${backtest.latestSignal.price.toFixed(2)}
                        </span>
                        <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                          Composite Score:{' '}
                          <strong
                            className={
                              backtest.latestSignal.compositeScore >= 0.3
                                ? 'text-emerald-500'
                                : backtest.latestSignal.compositeScore <= -0.3
                                  ? 'text-rose-500'
                                  : 'text-amber-500'
                            }
                          >
                            {backtest.latestSignal.compositeScore >= 0 ? '+' : ''}
                            {backtest.latestSignal.compositeScore.toFixed(2)}
                          </strong>
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] mt-1">
                        {backtest.latestSignal.reason}
                      </p>
                    </div>
                  </div>

                  {backtest.metrics.circuitBreakerTriggered && (
                    <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-500 text-xs font-semibold">
                      <AlertTriangle className="w-4 h-4" />
                      10% Max Drawdown Circuit Breaker Triggered
                    </div>
                  )}
                </div>
              </div>

              {/* 6 Key Metrics Cards */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
                {[
                  {
                    label: 'Total Net Return',
                    value: `${backtest.metrics.totalReturnPct >= 0 ? '+' : ''}${backtest.metrics.totalReturnPct}%`,
                    sub: `$${backtest.metrics.totalReturnDollar.toLocaleString()}`,
                    accent: backtest.metrics.totalReturnPct >= 0 ? 'text-emerald-500' : 'text-rose-500',
                  },
                  {
                    label: 'Unseen Test Return',
                    value: `${backtest.metrics.outOfSampleReturnPct >= 0 ? '+' : ''}${backtest.metrics.outOfSampleReturnPct}%`,
                    sub: `Final 25% Window`,
                    accent: backtest.metrics.outOfSampleReturnPct >= 0 ? 'text-emerald-500' : 'text-rose-500',
                  },
                  {
                    label: 'Win Rate',
                    value: `${backtest.metrics.winRatePct}%`,
                    sub: `${backtest.metrics.totalTrades} total orders`,
                    accent: 'text-sky-500',
                  },
                  {
                    label: 'Max Drawdown',
                    value: `-${backtest.metrics.maxDrawdownPct}%`,
                    sub: `Limit: -${risk.maxDrawdownPct}%`,
                    accent: backtest.metrics.maxDrawdownPct > risk.maxDrawdownPct ? 'text-rose-500' : 'text-amber-500',
                  },
                  {
                    label: 'Sharpe Ratio',
                    value: `${backtest.metrics.sharpeRatio}`,
                    sub: `Costs: $${backtest.metrics.totalTradingCosts.toLocaleString()}`,
                    accent: 'text-indigo-500',
                  },
                  {
                    label: 'Target Hit Rate',
                    value: `${backtest.metrics.weeklyTargetHitRate}% Wk`,
                    sub: `${backtest.metrics.monthlyTargetHitRate}% Mo`,
                    accent: 'text-pink-500',
                  },
                ].map((m, idx) => (
                  <motion.div
                    key={m.label}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.04 }}
                    className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 shadow-sm"
                  >
                    <div className="text-[11px] font-medium text-[var(--text-secondary)]">{m.label}</div>
                    <div className={`text-xl font-bold mt-1 ${m.accent}`}>{m.value}</div>
                    <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">{m.sub}</div>
                  </motion.div>
                ))}
              </div>

              {/* Equity Curve + Media PR Intelligence */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Equity Curve Chart */}
                <div
                  data-tour="step-5"
                  className="lg:col-span-2 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
                    <div>
                      <h2 className="text-base font-bold flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-emerald-500" />
                        Portfolio Equity Curve & Unseen Out-of-Sample Split
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)]">
                        5-Factor System ({backtest.metrics.totalReturnPct}%) vs. Buy & Hold (
                        {backtest.metrics.benchmarkReturnPct}%) vs. 4-Factor Ablation (
                        {backtest.metrics.ablationReturnPct}%)
                      </p>
                    </div>
                    <button
                      onClick={() => setShowAblation((s) => !s)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                        showAblation
                          ? 'bg-pink-500/15 text-pink-500 border-pink-500/40'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                      }`}
                    >
                      {showAblation ? 'Ablation Curve: ON' : 'Ablation Curve: OFF'}
                    </button>
                  </div>

                  <div className="h-[320px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={backtest.equityCurve} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" opacity={0.5} />
                        <XAxis
                          dataKey="date"
                          tick={{ fontSize: 10, fill: 'var(--text-secondary)' }}
                          minTickGap={45}
                        />
                        <YAxis
                          tick={{ fontSize: 10, fill: 'var(--text-secondary)' }}
                          tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                          domain={['auto', 'auto']}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'var(--bg-card)',
                            borderColor: 'var(--border-subtle)',
                            borderRadius: '12px',
                            fontSize: '12px',
                          }}
                          formatter={(val: unknown, name: unknown) => [
                            `$${Number(val).toLocaleString()}`,
                            String(name),
                          ]}
                        />
                        <ReferenceArea
                          x1={backtest.splitDate}
                          x2={backtest.equityCurve[backtest.equityCurve.length - 1]?.date}
                          fill="#6366f1"
                          fillOpacity={0.08}
                        />
                        <ReferenceLine
                          x={backtest.splitDate}
                          stroke="#6366f1"
                          strokeDasharray="4 4"
                          label={{
                            value: 'UNSEEN TEST DATA (25%)',
                            position: 'insideTopRight',
                            fill: '#6366f1',
                            fontSize: 10,
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="equity"
                          name="5-Factor System"
                          stroke="#10b981"
                          strokeWidth={2.2}
                          fill="url(#eqGrad)"
                        />
                        <Area
                          type="monotone"
                          dataKey="benchmark"
                          name="Buy & Hold"
                          stroke="#64748b"
                          strokeWidth={1.5}
                          strokeDasharray="4 4"
                          fill="none"
                        />
                        {showAblation && (
                          <Area
                            type="monotone"
                            dataKey="ablationEquity"
                            name="4-Factor (No Media PR)"
                            stroke="#ec4899"
                            strokeWidth={1.6}
                            fill="none"
                          />
                        )}
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Media & PR Intelligence Card */}
                <div
                  data-tour="step-6"
                  className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 shadow-sm flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h2 className="text-base font-bold flex items-center gap-2">
                        <PlayCircle className="w-4 h-4 text-rose-500" />
                        Media & PR Intelligence
                      </h2>
                      <button
                        onClick={() => scanPRIntelligence(ticker)}
                        disabled={scanningPR}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:opacity-85 cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${scanningPR ? 'animate-spin' : ''}`} />
                        Scan Live
                      </button>
                    </div>

                    {prIntel && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span
                            className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                              prBadgeColors[livePROverride ?? prIntel.state]
                            }`}
                          >
                            {livePROverride ?? prIntel.state} (
                            {livePROverride ? 'SIMULATED' : prIntel.isLiveGemini ? 'GEMINI LIVE' : 'CACHED'})
                          </span>
                          <span className="text-xs font-mono text-[var(--text-secondary)]">
                            Factor 5
                          </span>
                        </div>

                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                          {prIntel.summary}
                        </p>

                        <div className="space-y-1.5">
                          {prIntel.sources.slice(0, 3).map((s, i) => (
                            <div
                              key={i}
                              className="p-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-medium truncate">{s.title}</p>
                                <p className="text-[10px] text-[var(--text-secondary)]">{s.outlet}</p>
                              </div>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                  prBadgeColors[s.sentiment]
                                }`}
                              >
                                {s.sentiment}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Interactive Live PR Shock Simulator */}
                  <div className="mt-4 pt-3 border-t border-[var(--border-subtle)]">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-semibold flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        Simulate Today&apos;s Live PR Shock
                      </span>
                      {livePROverride && (
                        <button
                          onClick={() => setLivePROverride(null)}
                          className="text-[10px] text-pink-500 hover:underline cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['GOOD', 'MODERATE', 'NOTHING', 'BAD'] as PRState[]).map((st) => (
                        <button
                          key={st}
                          onClick={() => setLivePROverride(st)}
                          className={`py-1.5 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                            livePROverride === st
                              ? prBadgeColors[st]
                              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* 5 Weighted Factors + Risk Management Panel */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* 5 Weighted Factors */}
                <div
                  data-tour="step-2"
                  className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="text-base font-bold flex items-center gap-2">
                        <Sliders className="w-4 h-4 text-sky-500" />
                        5 Weighted Factors & Ablation Toggles
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Active Weight Sum: <strong>{totalWeight}%</strong> (auto-normalized in engine)
                      </p>
                    </div>
                    <button
                      onClick={() => setFactors(DEFAULT_FACTORS)}
                      className="text-xs text-sky-500 hover:underline cursor-pointer"
                    >
                      Reset Defaults
                    </button>
                  </div>

                  <div className="space-y-3.5">
                    {factors.map((f) => (
                      <div
                        key={f.id}
                        className={`p-3 rounded-xl border transition-all ${
                          f.enabled
                            ? 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
                            : 'opacity-50 bg-transparent border-dashed border-[var(--border-subtle)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={f.enabled}
                              onChange={() => handleFactorToggle(f.id)}
                              className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                            />
                            <span className="text-xs font-bold">{f.name}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                              {f.shortName}
                            </span>
                          </div>
                          <span className="text-xs font-mono font-bold">{f.weight}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={50}
                          value={f.weight}
                          disabled={!f.enabled}
                          onChange={(e) => handleFactorWeightChange(f.id, Number(e.target.value))}
                          className="w-full accent-pink-500 cursor-pointer"
                        />
                        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{f.description}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Risk Management & Targets Panel */}
                <div
                  data-tour="step-4"
                  className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="text-base font-bold flex items-center gap-2">
                        <Shield className="w-4 h-4 text-emerald-500" />
                        Risk Management Guardrails & Targets
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)]">
                        20% fractional sizing (50% scaled in high ATR) + 0.10% trading costs
                      </p>
                    </div>
                    <button
                      onClick={() => setRisk(DEFAULT_RISK_CONFIG)}
                      className="text-xs text-emerald-500 hover:underline cursor-pointer"
                    >
                      Reset Defaults
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3.5">
                    {[
                      { key: 'startingCapital', label: 'Starting Capital ($)', step: 5000 },
                      { key: 'positionSizePct', label: 'Position Size (%)', step: 5 },
                      { key: 'stopLossPct', label: 'Stop-Loss (%)', step: 0.5 },
                      { key: 'takeProfitPct', label: 'Take-Profit (%)', step: 0.5 },
                      { key: 'weeklyTargetPct', label: 'Weekly Target (%)', step: 0.5 },
                      { key: 'monthlyTargetPct', label: 'Monthly Target (%)', step: 0.5 },
                      { key: 'maxDrawdownPct', label: 'Max Drawdown Breaker (%)', step: 1 },
                      { key: 'tradingCostPct', label: 'Trading Cost + Slippage (%)', step: 0.05 },
                    ].map((item) => (
                      <div key={item.key}>
                        <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                          {item.label}
                        </label>
                        <input
                          type="number"
                          step={item.step}
                          value={risk[item.key as keyof RiskConfig]}
                          onChange={(e) =>
                            setRisk((prev) => ({
                              ...prev,
                              [item.key]: Number(e.target.value) || 0,
                            }))
                          }
                          className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Recent Trade Reason Log Preview */}
              <div
                data-tour="step-3"
                className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 shadow-sm"
              >
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-base font-bold">Recent Decision Engine & Trade Reason Log</h2>
                  <button
                    onClick={() => setActiveTab('trades')}
                    className="text-xs font-semibold text-pink-500 hover:underline cursor-pointer"
                  >
                    View All {backtest.trades.length} Trades →
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3">Action</th>
                        <th className="py-2 pr-3">Price</th>
                        <th className="py-2 pr-3">Window</th>
                        <th className="py-2 pr-3">PnL</th>
                        <th className="py-2">Decision Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {backtest.trades.slice(0, 6).map((t) => (
                        <tr key={t.id} className="border-b border-[var(--border-subtle)]/50">
                          <td className="py-2.5 pr-3 font-mono">{t.date}</td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                t.action === 'BUY'
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : 'bg-rose-500/15 text-rose-500'
                              }`}
                            >
                              {t.action}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 font-mono">${t.price.toFixed(2)}</td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] ${
                                t.isOutOfSample
                                  ? 'bg-indigo-500/15 text-indigo-400'
                                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {t.isOutOfSample ? 'Unseen Test' : 'In-Sample'}
                            </span>
                          </td>
                          <td
                            className={`py-2.5 pr-3 font-mono ${
                              (t.pnl ?? 0) > 0
                                ? 'text-emerald-500'
                                : (t.pnl ?? 0) < 0
                                  ? 'text-rose-500'
                                  : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {t.pnl !== undefined ? `${t.pnl >= 0 ? '+' : ''}$${t.pnl.toFixed(0)}` : '—'}
                          </td>
                          <td className="py-2.5 text-[var(--text-secondary)]">{t.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'trades' && (
            <motion.div
              key="trades"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 shadow-sm"
            >
              <h2 className="text-base font-bold mb-4">Complete Trade & Decision Reason Log</h2>
              <div className="overflow-x-auto max-h-[600px]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[var(--bg-card)]">
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                      <th className="py-2 pr-3">ID</th>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Action</th>
                      <th className="py-2 pr-3">Price</th>
                      <th className="py-2 pr-3">Shares</th>
                      <th className="py-2 pr-3">Cost</th>
                      <th className="py-2 pr-3">PnL</th>
                      <th className="py-2 pr-3">Window</th>
                      <th className="py-2">Decision Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {backtest.trades.map((t) => (
                      <tr key={t.id} className="border-b border-[var(--border-subtle)]/50">
                        <td className="py-2 pr-3 font-mono text-[var(--text-secondary)]">{t.id}</td>
                        <td className="py-2 pr-3 font-mono">{t.date}</td>
                        <td className="py-2 pr-3">
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                              t.action === 'BUY'
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : 'bg-rose-500/15 text-rose-500'
                            }`}
                          >
                            {t.action}
                          </span>
                        </td>
                        <td className="py-2 pr-3 font-mono">${t.price.toFixed(2)}</td>
                        <td className="py-2 pr-3 font-mono">{t.shares}</td>
                        <td className="py-2 pr-3 font-mono">${t.cost.toFixed(2)}</td>
                        <td
                          className={`py-2 pr-3 font-mono ${
                            (t.pnl ?? 0) > 0
                              ? 'text-emerald-500'
                              : (t.pnl ?? 0) < 0
                                ? 'text-rose-500'
                                : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {t.pnl !== undefined ? `${t.pnl >= 0 ? '+' : ''}$${t.pnl.toFixed(2)}` : '—'}
                        </td>
                        <td className="py-2 pr-3">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] ${
                              t.isOutOfSample
                                ? 'bg-indigo-500/15 text-indigo-400'
                                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {t.isOutOfSample ? 'Unseen Test' : 'In-Sample'}
                          </span>
                        </td>
                        <td className="py-2 text-[var(--text-secondary)]">{t.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}

          {activeTab === 'report' && (
            <motion.div
              key="report"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 shadow-sm space-y-5"
            >
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                  <h2 className="text-lg font-bold">1-Page Hackathon Submission & AI Usage Log</h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Ready-to-export summary for Dumroo.ai 5-Factor Trading Decision System
                  </p>
                </div>
                <button
                  onClick={copyHackathonReport}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl ig-gradient-ring text-white text-xs font-semibold shadow-sm cursor-pointer"
                >
                  {copiedReport ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copiedReport ? 'Copied Markdown!' : 'Copy 1-Page Report'}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
                <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2">
                  <h3 className="font-bold text-sm">1. System Design & Factor Selection</h3>
                  <p className="text-[var(--text-secondary)]">
                    The Vanguard 5-Factor Quant Terminal combines four orthogonal technical/regime factors
                    (20/50 EMA Trend, 14-Day RSI Mean Reversion, Volume/20MA Conviction, 14-Day ATR% Volatility)
                    with a custom 5th factor: Gemini-grounded YouTube & News Media/PR Presence.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2">
                  <h3 className="font-bold text-sm">2. What Was Left Out & Why</h3>
                  <p className="text-[var(--text-secondary)]">
                    We intentionally excluded high-frequency intraday noise, options Greeks, and multi-asset
                    cross-correlation to prevent overfitting on a single-market daily OHLCV pipeline and keep
                    every trade decision 100% transparent.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2">
                  <h3 className="font-bold text-sm">3. System Limitations</h3>
                  <p className="text-[var(--text-secondary)]">
                    Daily-bar execution assumes fills at daily close with 0.10% slippage; historical PR proxies
                    approximate past media shocks while live Gemini Search Grounding covers current sentiment.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2">
                  <h3 className="font-bold text-sm">4. Editable AI Usage Log</h3>
                  <textarea
                    value={aiLog}
                    onChange={(e) => setAiLog(e.target.value)}
                    rows={4}
                    className="w-full p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-mono focus:outline-none"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <TacticalOnboarding
        open={showOnboarding}
        onClose={() => {
          setShowOnboarding(false);
          localStorage.setItem('vanguard_briefing_seen', '1');
        }}
      />

      <AuthModal
        open={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        onAuthenticated={(u) => setUser(u)}
      />
    </div>
  );
}
