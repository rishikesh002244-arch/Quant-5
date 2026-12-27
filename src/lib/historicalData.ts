import { OHLCVBar, PRState } from './types';

interface TickerSeed {
  startPrice: number;
  drift: number;
  volatility: number;
  avgVolume: number;
  seed: number;
}

const TICKER_SEEDS: Record<string, TickerSeed> = {
  AAPL: { startPrice: 168.5, drift: 0.00055, volatility: 0.0145, avgVolume: 58_000_000, seed: 101 },
  MSFT: { startPrice: 335.2, drift: 0.00062, volatility: 0.0152, avgVolume: 24_000_000, seed: 202 },
  NVDA: { startPrice: 46.8, drift: 0.00145, volatility: 0.0265, avgVolume: 310_000_000, seed: 303 },
  TSLA: { startPrice: 215.4, drift: 0.00042, volatility: 0.0315, avgVolume: 98_000_000, seed: 404 },
};

function createRng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function normalRandom(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

/**
 * Generates 650 trading days (~2.6 years) of realistic daily OHLCV data
 * with deterministic earnings/PR event windows for offline & rate-limit-free reliability.
 */
export function generateHistoricalDataset(ticker: string, days = 650): OHLCVBar[] {
  const upper = ticker.toUpperCase();
  const cfg = TICKER_SEEDS[upper] ?? {
    startPrice: 120.0,
    drift: 0.0005,
    volatility: 0.018,
    avgVolume: 20_000_000,
    seed: upper.split('').reduce((acc, c) => acc + c.charCodeAt(0), 77),
  };

  const rng = createRng(cfg.seed);
  const bars: OHLCVBar[] = [];

  const endDate = new Date('2026-12-24T00:00:00Z');
  const tradingDates: string[] = [];
  const cursor = new Date(endDate);

  while (tradingDates.length < days) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      tradingDates.push(cursor.toISOString().slice(0, 10));
    }
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  tradingDates.reverse();

  let price = cfg.startPrice;
  let regimeVol = cfg.volatility;

  for (let i = 0; i < tradingDates.length; i++) {
    if (i % 45 === 0) {
      regimeVol = cfg.volatility * (0.75 + rng() * 0.75);
    }

    let prProxy: PRState = 'NOTHING';
    let eventShock = 0;
    const quarterPos = i % 63;
    if (quarterPos === 20 || quarterPos === 21) {
      const roll = rng();
      if (roll > 0.55) {
        prProxy = 'GOOD';
        eventShock = 0.018 + rng() * 0.022;
      } else if (roll > 0.28) {
        prProxy = 'MODERATE';
        eventShock = 0.006 + rng() * 0.008;
      } else {
        prProxy = 'BAD';
        eventShock = -(0.018 + rng() * 0.025);
      }
    } else if (rng() > 0.86) {
      prProxy = rng() > 0.45 ? 'MODERATE' : 'GOOD';
    } else if (rng() < 0.06) {
      prProxy = 'BAD';
    }

    const ret = cfg.drift + normalRandom(rng) * regimeVol + eventShock;
    const open = price * (1 + normalRandom(rng) * 0.003);
    const close = Math.max(5, price * (1 + ret));
    const spread = Math.abs(close - open) + close * (0.004 + rng() * 0.011);
    const high = Math.max(open, close) + spread * (0.3 + rng() * 0.5);
    const low = Math.max(1, Math.min(open, close) - spread * (0.3 + rng() * 0.5));

    const volMultiplier = 0.65 + rng() * 0.85 + (Math.abs(ret) > regimeVol * 1.5 ? 0.65 : 0);
    const volume = Math.round(cfg.avgVolume * volMultiplier);

    bars.push({
      date: tradingDates[i],
      open: Number(open.toFixed(2)),
      high: Number(high.toFixed(2)),
      low: Number(low.toFixed(2)),
      close: Number(close.toFixed(2)),
      volume,
      prProxy,
    });

    price = close;
  }

  return bars;
}

export function parseCustomCSV(csvText: string): OHLCVBar[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 60) {
    throw new Error('CSV must contain at least 60 daily rows (Date,Open,High,Low,Close,Volume).');
  }

  const header = lines[0].toLowerCase().split(',').map((h) => h.trim());
  const dateIdx = header.findIndex((h) => h.includes('date'));
  const openIdx = header.findIndex((h) => h.includes('open'));
  const highIdx = header.findIndex((h) => h.includes('high'));
  const lowIdx = header.findIndex((h) => h.includes('low'));
  const closeIdx = header.findIndex((h) => h.includes('close'));
  const volIdx = header.findIndex((h) => h.includes('vol'));

  if (dateIdx === -1 || closeIdx === -1) {
    throw new Error('CSV header must include at least Date and Close columns.');
  }

  const bars: OHLCVBar[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const close = parseFloat(cols[closeIdx]);
    if (!Number.isFinite(close)) continue;

    const open = openIdx !== -1 && Number.isFinite(parseFloat(cols[openIdx])) ? parseFloat(cols[openIdx]) : close;
    const high = highIdx !== -1 && Number.isFinite(parseFloat(cols[highIdx])) ? parseFloat(cols[highIdx]) : Math.max(open, close) * 1.01;
    const low = lowIdx !== -1 && Number.isFinite(parseFloat(cols[lowIdx])) ? parseFloat(cols[lowIdx]) : Math.min(open, close) * 0.99;
    const volume = volIdx !== -1 && Number.isFinite(parseFloat(cols[volIdx])) ? parseFloat(cols[volIdx]) : 10_000_000;

    bars.push({
      date: cols[dateIdx],
      open: Number(open.toFixed(2)),
      high: Number(high.toFixed(2)),
      low: Number(low.toFixed(2)),
      close: Number(close.toFixed(2)),
      volume: Math.round(volume),
      prProxy: 'NOTHING',
    });
  }

  if (bars.length < 60) {
    throw new Error('Parsed fewer than 60 valid OHLCV rows from CSV.');
  }

  return bars;
}
