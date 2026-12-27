import { NextRequest, NextResponse } from 'next/server';
import { generateHistoricalDataset } from '@/lib/historicalData';
import { OHLCVBar } from '@/lib/types';

export async function GET(req: NextRequest) {
  const ticker = (req.nextUrl.searchParams.get('ticker') || 'AAPL').toUpperCase().replace(/[^A-Z0-9.-]/g, '');

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);

    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=3y&interval=1d`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      next: { revalidate: 3600 },
    });
    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json();
      const result = data?.chart?.result?.[0];
      const timestamps: number[] = result?.timestamp || [];
      const quote = result?.indicators?.quote?.[0];

      if (timestamps.length >= 630 && quote) {
        const bars: OHLCVBar[] = [];
        for (let i = 0; i < timestamps.length; i++) {
          const close = quote.close?.[i];
          const open = quote.open?.[i];
          const high = quote.high?.[i];
          const low = quote.low?.[i];
          const volume = quote.volume?.[i];

          if (
            typeof close === 'number' &&
            typeof open === 'number' &&
            typeof high === 'number' &&
            typeof low === 'number' &&
            typeof volume === 'number'
          ) {
            bars.push({
              date: new Date(timestamps[i] * 1000).toISOString().slice(0, 10),
              open: Number(open.toFixed(2)),
              high: Number(high.toFixed(2)),
              low: Number(low.toFixed(2)),
              close: Number(close.toFixed(2)),
              volume: Math.round(volume),
              prProxy: i % 63 === 20 ? 'GOOD' : i % 63 === 42 ? 'MODERATE' : 'NOTHING',
            });
          }
        }

        if (bars.length >= 630) {
          return NextResponse.json({
            ticker,
            bars: bars.slice(-650),
            source: 'yahoo-finance',
          });
        }
      }
    }
  } catch {
    // Fall back to deterministic 650-day offline dataset
  }

  const fallbackBars = generateHistoricalDataset(ticker, 650);
  return NextResponse.json({
    ticker,
    bars: fallbackBars,
    source: 'offline-fallback',
  });
}
