import {
  BacktestResult,
  EquityPoint,
  FactorBreakdown,
  FactorConfig,
  OHLCVBar,
  PRState,
  RiskConfig,
  SignalAction,
  TradeRecord,
} from './types';

export const DEFAULT_FACTORS: FactorConfig[] = [
  {
    id: 'trend',
    name: 'Trend Momentum',
    shortName: '20/50 EMA',
    description: '20-Day vs. 50-Day Exponential Moving Average Crossover',
    weight: 25,
    enabled: true,
  },
  {
    id: 'meanReversion',
    name: 'Mean Reversion',
    shortName: '14-Day RSI',
    description: '14-Day RSI Overbought (>70) / Oversold (<30) Zones',
    weight: 20,
    enabled: true,
  },
  {
    id: 'volume',
    name: 'Volume Conviction',
    shortName: 'Vol / 20MA',
    description: 'Daily Volume vs. 20-Day Volume Moving Average',
    weight: 15,
    enabled: true,
  },
  {
    id: 'volatility',
    name: 'Volatility Regime',
    shortName: '14-Day ATR%',
    description: '14-Day ATR % Filter to avoid choppy/crash days',
    weight: 15,
    enabled: true,
  },
  {
    id: 'mediaPR',
    name: 'Media & PR Presence',
    shortName: 'YouTube & News',
    description: 'Gemini-grounded YouTube & News Outlet PR Sentiment',
    weight: 25,
    enabled: true,
  },
];

export const DEFAULT_RISK_CONFIG: RiskConfig = {
  startingCapital: 100_000,
  positionSizePct: 20,
  stopLossPct: 3.0,
  takeProfitPct: 6.0,
  weeklyTargetPct: 2.0,
  monthlyTargetPct: 5.0,
  maxDrawdownPct: 10.0,
  tradingCostPct: 0.1,
};

export function prStateToScore(state: PRState): number {
  switch (state) {
    case 'GOOD':
      return 1.0;
    case 'MODERATE':
      return 0.5;
    case 'NOTHING':
      return 0.0;
    case 'BAD':
      return -1.0;
  }
}

function computeEMA(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const ema: number[] = new Array(values.length).fill(0);
  ema[0] = values[0];
  for (let i = 1; i < values.length; i++) {
    ema[i] = values[i] * k + ema[i - 1] * (1 - k);
  }
  return ema;
}

function computeRSI(closes: number[], period = 14): number[] {
  const rsi: number[] = new Array(closes.length).fill(50);
  if (closes.length <= period) return rsi;

  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) avgGain += diff;
    else avgLoss += Math.abs(diff);
  }
  avgGain /= period;
  avgLoss /= period;

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    if (avgLoss === 0) {
      rsi[i] = 100;
    } else {
      const rs = avgGain / avgLoss;
      rsi[i] = 100 - 100 / (1 + rs);
    }
  }
  return rsi;
}

function computeATRPercent(bars: OHLCVBar[], period = 14): number[] {
  const atrPct: number[] = new Array(bars.length).fill(0.015);
  const tr: number[] = new Array(bars.length).fill(0);

  for (let i = 1; i < bars.length; i++) {
    const highLow = bars[i].high - bars[i].low;
    const highPrevClose = Math.abs(bars[i].high - bars[i - 1].close);
    const lowPrevClose = Math.abs(bars[i].low - bars[i - 1].close);
    tr[i] = Math.max(highLow, highPrevClose, lowPrevClose);
  }

  let atr = tr.slice(1, period + 1).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < bars.length; i++) {
    atr = (atr * (period - 1) + tr[i]) / period;
    atrPct[i] = bars[i].close > 0 ? atr / bars[i].close : 0.015;
  }
  return atrPct;
}

function computeVolumeMA(bars: OHLCVBar[], period = 20): number[] {
  const volMA: number[] = new Array(bars.length).fill(bars[0]?.volume ?? 1);
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    sum += bars[i].volume;
    if (i >= period) sum -= bars[i - period].volume;
    volMA[i] = sum / Math.min(i + 1, period);
  }
  return volMA;
}

function buildDecisionReason(
  action: SignalAction,
  compositeScore: number,
  breakdown: FactorBreakdown,
  factors: FactorConfig[]
): string {
  const active = factors.filter((f) => f.enabled);
  const totalWeight = active.reduce((s, f) => s + f.weight, 0) || 1;

  const contributions = active
    .map((f) => {
      const raw = breakdown[f.id];
      const weighted = raw * (f.weight / totalWeight);
      return { name: f.name, raw, weighted };
    })
    .sort((a, b) => Math.abs(b.weighted) - Math.abs(a.weighted));

  const top = contributions.slice(0, 2).map((c) => {
    const sign = c.weighted >= 0 ? '+' : '';
    return `${c.name} (${sign}${c.weighted.toFixed(2)})`;
  });

  const scoreStr = `${compositeScore >= 0 ? '+' : ''}${compositeScore.toFixed(2)}`;
  if (action === 'BUY') {
    return `BUY: Composite ${scoreStr} driven by ${top.join(' + ')}`;
  }
  if (action === 'SELL') {
    return `SELL: Composite ${scoreStr} driven by ${top.join(' + ')}`;
  }
  return `STAY OUT: Composite ${scoreStr} in neutral zone (-0.30 to +0.30) — cash preserved`;
}

function simulateEquityPath(
  bars: OHLCVBar[],
  factors: FactorConfig[],
  risk: RiskConfig,
  livePROverride: PRState | null,
  splitIndex: number
) {
  const closes = bars.map((b) => b.close);
  const ema20 = computeEMA(closes, 20);
  const ema50 = computeEMA(closes, 50);
  const rsi14 = computeRSI(closes, 14);
  const atrPct = computeATRPercent(bars, 14);
  const volMA20 = computeVolumeMA(bars, 20);

  const activeFactors = factors.filter((f) => f.enabled);
  const totalWeight = activeFactors.reduce((sum, f) => sum + f.weight, 0) || 1;

  let cash = risk.startingCapital;
  let shares = 0;
  let entryPrice = 0;
  let peakEquity = risk.startingCapital;
  let maxDrawdownPct = 0;
  let totalTradingCosts = 0;
  let circuitBreakerTriggered = false;

  const trades: TradeRecord[] = [];
  const dailyReturns: number[] = [];
  const equityHistory: {
    equity: number;
    drawdownPct: number;
    signal: SignalAction;
    compositeScore: number;
    breakdown: FactorBreakdown;
    reason: string;
  }[] = [];

  let prevEquity = risk.startingCapital;

  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    const isOutOfSample = i >= splitIndex;

    // 1. Trend Momentum (-1 to +1)
    const emaDiffPct = ema50[i] > 0 ? (ema20[i] - ema50[i]) / ema50[i] : 0;
    const trendScore = Math.max(-1, Math.min(1, emaDiffPct * 22));

    // 2. Mean Reversion (-1 to +1)
    const rsi = rsi14[i];
    let meanRevScore = 0;
    if (rsi < 30) meanRevScore = 1.0;
    else if (rsi < 42) meanRevScore = 0.45;
    else if (rsi > 70) meanRevScore = -1.0;
    else if (rsi > 58) meanRevScore = -0.45;

    // 3. Volume Conviction (-1 to +1)
    const volRatio = volMA20[i] > 0 ? bar.volume / volMA20[i] : 1;
    const priceDir = bar.close >= bar.open ? 1 : -1;
    const volumeScore = volRatio > 1.2 ? Math.min(1, (volRatio - 1) * 1.2) * priceDir : 0;

    // 4. Volatility Regime (-1 to +1)
    const highVol = atrPct[i] > 0.028;
    const volatilityScore = highVol ? -0.8 : atrPct[i] < 0.018 ? 0.5 : 0.1;

    // 5. Media & PR Presence (-1 to +1)
    const prState: PRState =
      i === bars.length - 1 && livePROverride ? livePROverride : bar.prProxy ?? 'NOTHING';
    const mediaScore = prStateToScore(prState);

    const breakdown: FactorBreakdown = {
      trend: Number(trendScore.toFixed(2)),
      meanReversion: Number(meanRevScore.toFixed(2)),
      volume: Number(volumeScore.toFixed(2)),
      volatility: Number(volatilityScore.toFixed(2)),
      mediaPR: Number(mediaScore.toFixed(2)),
    };

    let compositeScore = 0;
    for (const f of activeFactors) {
      compositeScore += breakdown[f.id] * (f.weight / totalWeight);
    }
    compositeScore = Number(Math.max(-1, Math.min(1, compositeScore)).toFixed(3));

    let signal: SignalAction = 'STAY OUT';
    if (compositeScore >= 0.3) signal = 'BUY';
    else if (compositeScore <= -0.3) signal = 'SELL';

    const reason = buildDecisionReason(signal, compositeScore, breakdown, factors);

    // Warmup period of 50 days before trading
    if (i >= 50 && !circuitBreakerTriggered) {
      // Check Stop-Loss / Take-Profit if holding
      if (shares > 0) {
        const unrealizedPct = ((bar.close - entryPrice) / entryPrice) * 100;
        let exitType: TradeRecord['exitType'] | null = null;
        if (unrealizedPct <= -risk.stopLossPct) exitType = 'STOP_LOSS';
        else if (unrealizedPct >= risk.takeProfitPct) exitType = 'TAKE_PROFIT';
        else if (signal === 'SELL') exitType = 'SIGNAL';

        if (exitType) {
          const grossValue = shares * bar.close;
          const cost = grossValue * (risk.tradingCostPct / 100);
          const netValue = grossValue - cost;
          const pnl = netValue - shares * entryPrice;
          const pnlPct = ((bar.close - entryPrice) / entryPrice) * 100;
          cash += netValue;
          totalTradingCosts += cost;

          trades.push({
            id: `T-${trades.length + 1}`,
            date: bar.date,
            action: 'SELL',
            price: bar.close,
            shares,
            value: Number(netValue.toFixed(2)),
            cost: Number(cost.toFixed(2)),
            pnl: Number(pnl.toFixed(2)),
            pnlPct: Number(pnlPct.toFixed(2)),
            compositeScore,
            reason:
              exitType === 'STOP_LOSS'
                ? `STOP-LOSS (-${risk.stopLossPct.toFixed(1)}%): Exited to cap downside`
                : exitType === 'TAKE_PROFIT'
                  ? `TAKE-PROFIT (+${risk.takeProfitPct.toFixed(1)}%): Locked in target gain`
                  : reason,
            isOutOfSample,
            exitType,
          });
          shares = 0;
          entryPrice = 0;
        }
      } else if (signal === 'BUY') {
        const currentEquity = cash;
        const baseFraction = risk.positionSizePct / 100;
        const volAdjustedFraction = highVol ? baseFraction * 0.5 : baseFraction;
        const targetAlloc = currentEquity * volAdjustedFraction;
        const cost = targetAlloc * (risk.tradingCostPct / 100);
        const investable = targetAlloc - cost;
        const boughtShares = Math.floor(investable / bar.close);

        if (boughtShares > 0) {
          const actualCost = boughtShares * bar.close + cost;
          cash -= actualCost;
          shares = boughtShares;
          entryPrice = bar.close;
          totalTradingCosts += cost;

          trades.push({
            id: `T-${trades.length + 1}`,
            date: bar.date,
            action: 'BUY',
            price: bar.close,
            shares: boughtShares,
            value: Number((boughtShares * bar.close).toFixed(2)),
            cost: Number(cost.toFixed(2)),
            compositeScore,
            reason: highVol ? `${reason} (ATR High: 50% size)` : reason,
            isOutOfSample,
          });
        }
      }
    }

    const equity = cash + shares * bar.close;
    if (equity > peakEquity) peakEquity = equity;
    const ddPct = peakEquity > 0 ? ((peakEquity - equity) / peakEquity) * 100 : 0;
    if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;

    if (ddPct >= risk.maxDrawdownPct && !circuitBreakerTriggered) {
      circuitBreakerTriggered = true;
      if (shares > 0) {
        const grossValue = shares * bar.close;
        const cost = grossValue * (risk.tradingCostPct / 100);
        cash += grossValue - cost;
        totalTradingCosts += cost;
        trades.push({
          id: `T-${trades.length + 1}`,
          date: bar.date,
          action: 'SELL',
          price: bar.close,
          shares,
          value: Number((grossValue - cost).toFixed(2)),
          cost: Number(cost.toFixed(2)),
          pnl: Number((grossValue - cost - shares * entryPrice).toFixed(2)),
          pnlPct: Number((((bar.close - entryPrice) / entryPrice) * 100).toFixed(2)),
          compositeScore,
          reason: `CIRCUIT BREAKER: Max Drawdown ${risk.maxDrawdownPct.toFixed(1)}% breached — trading halted`,
          isOutOfSample,
          exitType: 'CIRCUIT_BREAKER',
        });
        shares = 0;
      }
    }

    const dailyRet = prevEquity > 0 ? (equity - prevEquity) / prevEquity : 0;
    dailyReturns.push(dailyRet);
    prevEquity = equity;

    equityHistory.push({
      equity: Number(equity.toFixed(2)),
      drawdownPct: Number(ddPct.toFixed(2)),
      signal,
      compositeScore,
      breakdown,
      reason,
    });
  }

  return {
    equityHistory,
    trades,
    maxDrawdownPct,
    totalTradingCosts,
    circuitBreakerTriggered,
    dailyReturns,
  };
}

export function runBacktest(
  bars: OHLCVBar[],
  factors: FactorConfig[],
  risk: RiskConfig,
  livePROverride: PRState | null
): BacktestResult {
  const splitIndex = Math.floor(bars.length * 0.75);
  const splitDate = bars[splitIndex]?.date ?? bars[bars.length - 1].date;

  const mainSim = simulateEquityPath(bars, factors, risk, livePROverride, splitIndex);

  // Ablation: 4-Factor Without Media Presence
  const ablationFactors = factors.map((f) =>
    f.id === 'mediaPR' ? { ...f, enabled: false } : f
  );
  const ablationSim = simulateEquityPath(bars, ablationFactors, risk, livePROverride, splitIndex);

  const firstClose = bars[0].close;
  const equityCurve: EquityPoint[] = bars.map((bar, idx) => {
    const benchmark = risk.startingCapital * (bar.close / firstClose);
    return {
      date: bar.date,
      equity: mainSim.equityHistory[idx].equity,
      benchmark: Number(benchmark.toFixed(2)),
      ablationEquity: ablationSim.equityHistory[idx].equity,
      drawdownPct: mainSim.equityHistory[idx].drawdownPct,
      isOutOfSample: idx >= splitIndex,
      signal: mainSim.equityHistory[idx].signal,
      compositeScore: mainSim.equityHistory[idx].compositeScore,
      close: bar.close,
    };
  });

  const finalEquity = equityCurve[equityCurve.length - 1].equity;
  const finalBenchmark = equityCurve[equityCurve.length - 1].benchmark;
  const finalAblation = equityCurve[equityCurve.length - 1].ablationEquity;

  const totalReturnDollar = finalEquity - risk.startingCapital;
  const totalReturnPct = (totalReturnDollar / risk.startingCapital) * 100;
  const benchmarkReturnPct = ((finalBenchmark - risk.startingCapital) / risk.startingCapital) * 100;
  const ablationReturnPct = ((finalAblation - risk.startingCapital) / risk.startingCapital) * 100;

  const splitEquity = equityCurve[splitIndex]?.equity ?? risk.startingCapital;
  const inSampleReturnPct = ((splitEquity - risk.startingCapital) / risk.startingCapital) * 100;
  const outOfSampleReturnPct = ((finalEquity - splitEquity) / splitEquity) * 100;

  const closedTrades = mainSim.trades.filter((t) => t.action === 'SELL');
  const wins = closedTrades.filter((t) => (t.pnl ?? 0) > 0).length;
  const winRatePct = closedTrades.length > 0 ? (wins / closedTrades.length) * 100 : 0;

  // Sharpe Ratio (annualized, 252 trading days)
  const meanRet =
    mainSim.dailyReturns.reduce((a, b) => a + b, 0) / (mainSim.dailyReturns.length || 1);
  const variance =
    mainSim.dailyReturns.reduce((a, r) => a + Math.pow(r - meanRet, 2), 0) /
    (mainSim.dailyReturns.length || 1);
  const stdDev = Math.sqrt(variance);
  const sharpeRatio = stdDev > 0 ? (meanRet / stdDev) * Math.sqrt(252) : 0;

  // Weekly & Monthly target hit rates
  let weeklyHits = 0;
  let weeklyTotal = 0;
  for (let i = 5; i < equityCurve.length; i += 5) {
    weeklyTotal++;
    const wkRet = ((equityCurve[i].equity - equityCurve[i - 5].equity) / equityCurve[i - 5].equity) * 100;
    if (wkRet >= risk.weeklyTargetPct) weeklyHits++;
  }

  let monthlyHits = 0;
  let monthlyTotal = 0;
  for (let i = 21; i < equityCurve.length; i += 21) {
    monthlyTotal++;
    const moRet = ((equityCurve[i].equity - equityCurve[i - 21].equity) / equityCurve[i - 21].equity) * 100;
    if (moRet >= risk.monthlyTargetPct) monthlyHits++;
  }

  const lastHist = mainSim.equityHistory[mainSim.equityHistory.length - 1];
  const lastBar = bars[bars.length - 1];

  return {
    equityCurve,
    trades: mainSim.trades.slice().reverse(),
    metrics: {
      totalReturnDollar: Number(totalReturnDollar.toFixed(2)),
      totalReturnPct: Number(totalReturnPct.toFixed(2)),
      benchmarkReturnPct: Number(benchmarkReturnPct.toFixed(2)),
      winRatePct: Number(winRatePct.toFixed(1)),
      maxDrawdownPct: Number(mainSim.maxDrawdownPct.toFixed(2)),
      sharpeRatio: Number(sharpeRatio.toFixed(2)),
      totalTradingCosts: Number(mainSim.totalTradingCosts.toFixed(2)),
      totalTrades: mainSim.trades.length,
      weeklyTargetHitRate: weeklyTotal > 0 ? Number(((weeklyHits / weeklyTotal) * 100).toFixed(1)) : 0,
      monthlyTargetHitRate: monthlyTotal > 0 ? Number(((monthlyHits / monthlyTotal) * 100).toFixed(1)) : 0,
      circuitBreakerTriggered: mainSim.circuitBreakerTriggered,
      outOfSampleReturnPct: Number(outOfSampleReturnPct.toFixed(2)),
      inSampleReturnPct: Number(inSampleReturnPct.toFixed(2)),
      ablationReturnPct: Number(ablationReturnPct.toFixed(2)),
    },
    latestSignal: {
      action: lastHist.signal,
      compositeScore: lastHist.compositeScore,
      breakdown: lastHist.breakdown,
      reason: lastHist.reason,
      date: lastBar.date,
      price: lastBar.close,
    },
    splitIndex,
    splitDate,
  };
}
