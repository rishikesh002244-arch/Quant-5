'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Crosshair, ChevronRight, X, ShieldCheck } from 'lucide-react';

interface Step {
  tourId: string;
  code: string;
  title: string;
  body: string;
}

const STEPS: Step[] = [
  {
    tourId: 'step-1',
    code: 'BRIEFING 01/06 // TARGET ASSET & DATA SPLIT',
    title: 'Single-Market Stock & 75/25 Split',
    body: 'Select a US Equity (AAPL default, or MSFT, NVDA, TSLA, or custom CSV). We load 650+ trading days and strictly isolate the final 25% as Unseen Out-of-Sample Test Data.',
  },
  {
    tourId: 'step-2',
    code: 'BRIEFING 02/06 // 5 WEIGHTED FACTORS',
    title: 'Interactive Factor Weights & Ablation',
    body: 'Tune the 5-Factor weights (Trend EMA, RSI Mean Reversion, Volume Conviction, ATR Volatility, and Custom Media/PR Presence) or toggle any factor OFF to test its true alpha.',
  },
  {
    tourId: 'step-3',
    code: 'BRIEFING 03/06 // DECISION ENGINE & REASON LOG',
    title: 'Transparent Trade Decision Reasons',
    body: 'Every BUY (>= +0.30), SELL (<= -0.30), or STAY OUT signal is scored from -1.00 to +1.00 and logged with a human-readable attribution breakdown.',
  },
  {
    tourId: 'step-4',
    code: 'BRIEFING 04/06 // RISK GUARDRAILS & TARGETS',
    title: 'Institutional Risk Management',
    body: 'Configure 20% fractional sizing (auto-halved in high ATR), 3% Stop-Loss, 6% Take-Profit, Weekly/Monthly targets, 0.10% trading costs, and a 10% Max Drawdown Circuit Breaker.',
  },
  {
    tourId: 'step-5',
    code: 'BRIEFING 05/06 // EQUITY CURVE & ABLATION',
    title: 'Out-of-Sample Backtest & Benchmark',
    body: 'Compare the 5-Factor System against Buy-and-Hold and the 4-Factor Ablation (without Media/PR) across In-Sample and shaded Unseen Test Data.',
  },
  {
    tourId: 'step-6',
    code: 'BRIEFING 06/06 // LIVE PR SHOCK SANDBOX',
    title: 'Gemini PR Intelligence & Live Override',
    body: 'Scan real-time YouTube & news sentiment via Gemini Google Search Grounding, or simulate a Live PR Shock (GOOD / MODERATE / BAD / NOTHING) to watch signals flip instantly.',
  },
];

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function TacticalOnboarding({ open, onClose }: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [typedHeader, setTypedHeader] = useState('');

  const current = STEPS[stepIndex];

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
  }, [open]);

  // Typewriter effect for telemetry header
  useEffect(() => {
    if (!open) return;
    setTypedHeader('');
    let idx = 0;
    const target = current.code;
    const timer = setInterval(() => {
      idx++;
      setTypedHeader(target.slice(0, idx));
      if (idx >= target.length) clearInterval(timer);
    }, 18);
    return () => clearInterval(timer);
  }, [open, current.code]);

  // Locate target element
  useEffect(() => {
    if (!open) return;
    const updateRect = () => {
      const el = document.querySelector(`[data-tour="${current.tourId}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => {
          setRect(el.getBoundingClientRect());
        }, 220);
      } else {
        setRect(null);
      }
    };
    updateRect();
    window.addEventListener('resize', updateRect);
    return () => window.removeEventListener('resize', updateRect);
  }, [open, current.tourId]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        if (stepIndex < STEPS.length - 1) setStepIndex((s) => s + 1);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, stepIndex, onClose]);

  if (!open) return null;

  const progressPct = ((stepIndex + 1) / STEPS.length) * 100;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 pointer-events-auto"
      >
        {/* Spotlight cutout with glowing corner brackets and crisp unblurred interior */}
        {rect ? (
          <div
            className="fixed pointer-events-none transition-all duration-300 rounded-xl tactical-spotlight border border-emerald-400/70"
            style={{
              top: rect.top - 6,
              left: rect.left - 6,
              width: rect.width + 12,
              height: rect.height + 12,
              boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.72)',
            }}
          >
            <span className="absolute -top-1 -left-1 w-4 h-4 border-t-2 border-l-2 border-emerald-400" />
            <span className="absolute -top-1 -right-1 w-4 h-4 border-t-2 border-r-2 border-emerald-400" />
            <span className="absolute -bottom-1 -left-1 w-4 h-4 border-b-2 border-l-2 border-emerald-400" />
            <span className="absolute -bottom-1 -right-1 w-4 h-4 border-b-2 border-r-2 border-emerald-400" />
          </div>
        ) : (
          <div className="fixed inset-0 bg-black/72 pointer-events-none" />
        )}

        {/* Tactical HUD Card */}
        <motion.div
          key={stepIndex}
          initial={{ opacity: 0, y: 16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.22 }}
          className="fixed bottom-6 right-6 left-6 sm:left-auto sm:w-[440px] rounded-2xl bg-[#0B0F19] text-slate-100 border border-emerald-500/40 shadow-2xl p-5"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 text-emerald-400 font-mono text-xs tracking-wider">
              <Crosshair className="w-4 h-4 animate-pulse" />
              <span>{typedHeader}</span>
            </div>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors"
              aria-label="Skip Briefing"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <h3 className="text-lg font-semibold text-white mb-1.5">{current.title}</h3>
          <p className="text-sm text-slate-300 leading-relaxed mb-4">{current.body}</p>

          {/* Progress bar */}
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden mb-4">
            <div
              className="h-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between">
            <button
              onClick={onClose}
              className="text-xs font-mono text-slate-400 hover:text-slate-200 transition-colors"
            >
              Skip Briefing (Esc)
            </button>

            <button
              onClick={() => {
                if (stepIndex < STEPS.length - 1) setStepIndex((s) => s + 1);
                else onClose();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs tracking-wide transition-all cursor-pointer"
            >
              {stepIndex < STEPS.length - 1 ? (
                <>
                  Next <ChevronRight className="w-4 h-4" />
                </>
              ) : (
                <>
                  Deploy Terminal <ShieldCheck className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
