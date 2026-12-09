/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useEffect, useRef, useState} from 'react';
import {Check, Code2, Copy, Download, Eye, Pause, Play, Sparkles, X} from 'lucide-react';
import pythonSource from '../crimson_eye.py?raw';
import {CrimsonEyeSimulation} from './simulation/creationEngine';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<CrimsonEyeSimulation | null>(null);

  const [paused, setPaused] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false,
  );
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const [showCodePanel, setShowCodePanel] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const sim = new CrimsonEyeSimulation();
    simRef.current = sim;

    const syncCanvasSize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.floor(parent.clientWidth * dpr));
      const h = Math.max(180, Math.floor(parent.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    syncCanvasSize();
    const ro = new ResizeObserver(syncCanvasSize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.04);
      sim.stepAndRender(canvas, dt, pausedRef.current);
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setPaused((prev) => !prev);
      } else if (e.key === 'g' || e.key === 'G') {
        simRef.current?.triggerGlitch();
      } else if (e.key === 'Escape' && showCodePanel) {
        setShowCodePanel(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCodePanel]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(pythonSource);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard blocked fallback
    }
  };

  const handleDownloadPython = () => {
    const blob = new Blob([pythonSource], {type: 'text/x-python;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'crimson_eye.py';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      onMouseMove={(e) => {
        if (!simRef.current || pausedRef.current) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
        const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
        simRef.current.setCursor(nx, ny);
      }}
      onClick={(e) => {
        if (!simRef.current || pausedRef.current) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
        const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
        simRef.current.setCursor(nx, ny);
        simRef.current.triggerBlink();
      }}
      className="relative h-screen w-screen overflow-hidden bg-black text-stone-100 select-none"
    >
      {/* 3D Crimson ASCII Eye Canvas */}
      <canvas ref={canvasRef} className="block h-full w-full cursor-crosshair" aria-label="Eye - Crimson 3D ASCII Simulation" />

      {/* Minimal Top Bar */}
      <header
        onClick={(e) => e.stopPropagation()}
        className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-6 bg-gradient-to-b from-black/80 via-black/35 to-transparent px-6 py-5"
      >
        <div className="pointer-events-auto flex items-baseline gap-3">
          <h1 className="font-code text-base font-medium tracking-wide text-red-400 sm:text-lg">
            Eye - Crimson
          </h1>
          <span aria-hidden="true" className="text-stone-600">
            ·
          </span>
          <span className="text-xs text-stone-400 sm:text-sm">
            3D Spherical Ink ASCII
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setShowCodePanel(true)}
            className="flex min-h-10 items-center gap-2 rounded-lg border border-red-500/35 bg-stone-950/90 px-4 py-2 text-xs font-medium text-red-100 transition-colors hover:border-red-400/70 hover:bg-stone-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-red-400"
          >
            <Code2 className="h-4 w-4 text-red-400" />
            <span>Python Source</span>
          </button>
        </div>
      </header>

      {/* Bottom Controls */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-between gap-4 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-6 py-5"
      >
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => simRef.current?.triggerBlink()}
            className="flex min-h-10 items-center gap-2 rounded-lg border border-stone-800 bg-stone-950/90 px-4 py-2 text-xs font-medium text-stone-100 transition-colors hover:border-red-500/40 hover:text-red-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-red-400"
          >
            <Eye className="h-4 w-4 text-red-400" />
            <span>Blink</span>
          </button>

          <button
            type="button"
            onClick={() => simRef.current?.triggerGlitch()}
            className="flex min-h-10 items-center gap-2 rounded-lg border border-stone-800 bg-stone-950/90 px-4 py-2 text-xs font-medium text-stone-100 transition-colors hover:border-red-500/40 hover:text-red-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-red-400"
          >
            <Sparkles className="h-4 w-4 text-red-400" />
            <span>Glitch</span>
          </button>

          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="flex min-h-10 items-center gap-2 rounded-lg border border-stone-800 bg-stone-950/90 px-4 py-2 text-xs font-medium text-stone-200 transition-colors hover:border-red-500/40 hover:text-red-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-red-400"
          >
            {paused ? <Play className="h-4 w-4 text-red-400" /> : <Pause className="h-4 w-4 text-red-400" />}
            <span>{paused ? 'Resume' : 'Pause'}</span>
          </button>
        </div>

        <span className="hidden font-code text-xs text-stone-400 md:inline">
          Move cursor to track · Click to blink · G: glitch · Space: pause · 10,952 ASCII glyphs
        </span>
      </div>

      {/* Python Source & Desktop Execution Drawer */}
      {showCodePanel && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-40 flex justify-end bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="python-panel-title"
        >
          <div className="flex h-full w-full max-w-4xl flex-col border-l border-stone-800 bg-stone-950 text-stone-100 shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-stone-800 px-6 py-4">
              <div>
                <h2 id="python-panel-title" className="font-code text-base font-semibold text-red-200 sm:text-lg">
                  crimson_eye.py — Standalone Python Desktop App
                </h2>
                <p className="mt-1 text-xs text-stone-400">
                  Windowed 1036×740 mode at 60 FPS using pygame-ce and NumPy
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCodePanel(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-stone-800 text-stone-400 transition-colors hover:border-stone-700 hover:text-stone-100"
                aria-label="Close source panel"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
              <section className="rounded-xl border border-stone-800 bg-stone-900/50 p-5 space-y-4">
                <h3 className="text-sm font-semibold text-red-300">
                  Quick Start (Windows / Python 3.10–3.14)
                </h3>
                <pre className="font-code overflow-x-auto rounded-lg border border-stone-800 bg-black px-4 py-3 text-xs text-red-200">
                  py -m pip install pygame-ce numpy{'\n'}py crimson_eye.py
                </pre>
                <p className="text-xs text-stone-400">
                  Opens in a compact 1036×740 window with global cursor tracking. Click to blink, press G for glitch interference, Space to pause, F11 for fullscreen, or Esc to quit.
                </p>
              </section>

              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-code text-xs text-stone-400">crimson_eye.py</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="flex min-h-10 items-center gap-2 rounded-lg border border-stone-800 bg-stone-900 px-4 py-2 text-xs font-medium text-stone-200 transition-colors hover:border-red-500/40 hover:text-red-100 whitespace-nowrap shrink-0"
                    >
                      {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4 text-red-400" />}
                      <span>{copied ? 'Copied' : 'Copy Code'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPython}
                      className="flex min-h-10 items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-500 whitespace-nowrap shrink-0"
                    >
                      <Download className="h-4 w-4" />
                      <span>Download crimson_eye.py</span>
                    </button>
                  </div>
                </div>

                <pre className="font-code max-h-[52vh] overflow-auto rounded-xl border border-stone-800 bg-black p-4 text-xs leading-relaxed text-stone-200 select-text">
                  <code>{pythonSource}</code>
                </pre>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
