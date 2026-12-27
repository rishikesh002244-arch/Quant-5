import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { PRIntelligence, PRState } from '@/lib/types';
import { prStateToScore } from '@/lib/quantEngine';

const FALLBACK_INTEL: Record<string, Omit<PRIntelligence, 'timestamp' | 'isLiveGemini'>> = {
  AAPL: {
    ticker: 'AAPL',
    state: 'GOOD',
    score: 1.0,
    summary:
      'Strong positive coverage across major tech YouTube channels (MKBHD, Dave2D) and financial outlets highlighting Apple Intelligence adoption and resilient Services revenue growth.',
    sources: [
      { title: 'Apple Intelligence & M4 MacBook Pro Deep Dive', outlet: 'YouTube / MKBHD', sentiment: 'GOOD' },
      { title: 'Apple Services Margin Hits All-Time High', outlet: 'Bloomberg', sentiment: 'GOOD' },
      { title: 'iPhone Supply Chain Checks Remain Steady', outlet: 'CNBC', sentiment: 'MODERATE' },
    ],
  },
  MSFT: {
    ticker: 'MSFT',
    state: 'GOOD',
    score: 1.0,
    summary:
      'Azure AI cloud growth and enterprise Copilot adoption continue to drive upbeat institutional coverage and positive developer YouTube sentiment.',
    sources: [
      { title: 'Azure AI Infrastructure Beats Q4 Estimates', outlet: 'Reuters', sentiment: 'GOOD' },
      { title: 'Copilot Enterprise Rollout Review', outlet: 'YouTube / Fireship', sentiment: 'MODERATE' },
    ],
  },
  NVDA: {
    ticker: 'NVDA',
    state: 'MODERATE',
    score: 0.5,
    summary:
      'Blackwell GPU demand remains exceptionally strong, though export-control headlines and valuation debates create mixed-to-positive media chatter.',
    sources: [
      { title: 'Blackwell Rack Shipments Ramp Up', outlet: 'Financial Times', sentiment: 'GOOD' },
      { title: 'AI Capex Sustainability Debate', outlet: 'YouTube / Bloomberg Tech', sentiment: 'MODERATE' },
    ],
  },
  TSLA: {
    ticker: 'TSLA',
    state: 'MODERATE',
    score: 0.5,
    summary:
      'FSD v13 autonomous driving demos generate viral YouTube engagement, balanced by routine margin and delivery-volume commentary.',
    sources: [
      { title: 'FSD v13 Real-World City Test', outlet: 'YouTube / Whole Mars', sentiment: 'GOOD' },
      { title: 'EV Price Competition Continues in Europe', outlet: 'WSJ', sentiment: 'BAD' },
    ],
  },
};

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const ticker = String(body?.ticker || 'AAPL').toUpperCase();

  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const prompt = `Analyze recent YouTube tech/finance videos and major news outlets for ${ticker}.
Classify the overall public PR & Media sentiment strictly into ONE of: GOOD, MODERATE, NOTHING, BAD.
Return ONLY valid JSON with this exact shape:
{
  "state": "GOOD" | "MODERATE" | "NOTHING" | "BAD",
  "summary": "2-sentence institutional summary of recent YouTube & news coverage.",
  "sources": [
    { "title": "Headline or Video Title", "outlet": "Source Name", "sentiment": "GOOD" | "MODERATE" | "NOTHING" | "BAD" }
  ]
}`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          temperature: 0.2,
        },
      });

      const text = response.text || '';
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const validStates: PRState[] = ['GOOD', 'MODERATE', 'NOTHING', 'BAD'];
        const state: PRState = validStates.includes(parsed.state) ? parsed.state : 'MODERATE';
        const intel: PRIntelligence = {
          ticker,
          state,
          score: prStateToScore(state),
          summary: String(parsed.summary || 'Live Gemini Google Search Grounding analysis complete.'),
          sources: Array.isArray(parsed.sources) ? parsed.sources.slice(0, 4) : [],
          isLiveGemini: true,
          timestamp: new Date().toISOString(),
        };
        return NextResponse.json(intel);
      }
    } catch {
      // Fall through to deterministic fallback
    }
  }

  const fb = FALLBACK_INTEL[ticker] ?? {
    ticker,
    state: 'NOTHING' as PRState,
    score: 0.0,
    summary: `Baseline neutral media chatter for ${ticker}. No major viral YouTube reviews or PR crises detected in the current window.`,
    sources: [
      { title: `${ticker} Quarterly Market Wrap`, outlet: 'MarketWatch', sentiment: 'NOTHING' as PRState },
    ],
  };

  return NextResponse.json({
    ...fb,
    isLiveGemini: false,
    timestamp: new Date().toISOString(),
  } satisfies PRIntelligence);
}
