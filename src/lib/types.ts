export type PRState = 'GOOD' | 'MODERATE' | 'NOTHING' | 'BAD';

export type SignalAction = 'BUY' | 'SELL' | 'STAY OUT';

export interface OHLCVBar {
  date: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  prProxy?: PRState;
}

export interface FactorConfig {
  id: 'trend' | 'meanReversion' | 'volume' | 'volatility' | 'mediaPR';
  name: string;
  shortName: string;
  description: string;
  weight: number; // 0-100
  enabled: boolean;
}

export interface RiskConfig {
  startingCapital: number;
  positionSizePct: number; // default 20
  stopLossPct: number; // default 3.0
  takeProfitPct: number; // default 6.0
  weeklyTargetPct: number; // default 2.0
  monthlyTargetPct: number; // default 5.0
  maxDrawdownPct: number; // default 10.0
  tradingCostPct: number; // default 0.10
}

export interface FactorBreakdown {
  trend: number;
  meanReversion: number;
  volume: number;
  volatility: number;
  mediaPR: number;
}

export interface TradeRecord {
  id: string;
  date: string;
  action: 'BUY' | 'SELL';
  price: number;
  shares: number;
  value: number;
  cost: number;
  pnl?: number;
  pnlPct?: number;
  compositeScore: number;
  reason: string;
  isOutOfSample: boolean;
  exitType?: 'SIGNAL' | 'STOP_LOSS' | 'TAKE_PROFIT' | 'CIRCUIT_BREAKER';
}

export interface EquityPoint {
  date: string;
  equity: number;
  benchmark: number;
  ablationEquity: number; // 4-factor without Media PR
  drawdownPct: number;
  isOutOfSample: boolean;
  signal: SignalAction;
  compositeScore: number;
  close: number;
}

export interface BacktestMetrics {
  totalReturnDollar: number;
  totalReturnPct: number;
  benchmarkReturnPct: number;
  winRatePct: number;
  maxDrawdownPct: number;
  sharpeRatio: number;
  totalTradingCosts: number;
  totalTrades: number;
  weeklyTargetHitRate: number;
  monthlyTargetHitRate: number;
  circuitBreakerTriggered: boolean;
  outOfSampleReturnPct: number;
  inSampleReturnPct: number;
  ablationReturnPct: number;
}

export interface BacktestResult {
  equityCurve: EquityPoint[];
  trades: TradeRecord[];
  metrics: BacktestMetrics;
  latestSignal: {
    action: SignalAction;
    compositeScore: number;
    breakdown: FactorBreakdown;
    reason: string;
    date: string;
    price: number;
  };
  splitIndex: number;
  splitDate: string;
}

export interface PRIntelligence {
  ticker: string;
  state: PRState;
  score: number;
  summary: string;
  sources: { title: string; outlet: string; url?: string; sentiment: PRState }[];
  isLiveGemini: boolean;
  timestamp: string;
}
