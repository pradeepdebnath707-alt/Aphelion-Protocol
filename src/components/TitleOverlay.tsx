import { useState } from 'react';
import { Dices } from 'lucide-react';
import { generateSectorPreview, randomSeedKey } from '../game/rules';
import type { HudSnapshot } from '../game/types';

interface TitleOverlayProps {
  snap: HudSnapshot;
  onResume: () => void;
  onLaunchSeed: (seedKey: string) => void;
  onOpenCodex: () => void;
  onOpenSettings: () => void;
}

export function TitleOverlay({ snap, onResume, onLaunchSeed, onOpenCodex, onOpenSettings }: TitleOverlayProps) {
  const [showSeedPanel, setShowSeedPanel] = useState(true);
  const [seedInput, setSeedInput] = useState(snap.seedKey);

  const preview = generateSectorPreview(seedInput);

  const handleRandomize = () => {
    const next = randomSeedKey();
    setSeedInput(next);
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none select-none">
      {/* Subtle directional gradient scrim for crisp unboxed typography legibility */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(9,15,21,0.84) 0%, rgba(15,20,26,0.38) 38%, rgba(9,15,21,0.04) 72%, rgba(9,15,21,0.18) 100%)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-28 pointer-events-none"
        style={{
          background: 'linear-gradient(to top, rgba(9,15,21,0.88), transparent)',
        }}
      />

      {/* Main Title & Seed Preview Columns */}
      <main className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12 items-end px-6 md:px-12 pb-8 pt-12 gap-8">
        <section className="lg:col-span-6 flex flex-col items-start gap-7 pointer-events-auto">
          {/* Bespoke inline SVG Title Lockup */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-4">
              <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                <circle cx="24" cy="24" r="18" stroke="#00D2FF" strokeWidth="1.75" strokeDasharray="6 4" />
                <ellipse cx="24" cy="24" rx="22" ry="7.5" transform="rotate(-24 24 24)" stroke="#E4E6E8" strokeWidth="1.5" />
                <circle cx="24" cy="24" r="5" fill="#F4C95D" />
                <circle cx="38" cy="17" r="2.6" fill="#00D2FF" />
              </svg>
              <span className="font-mono text-xs tracking-[0.18em] text-[#00D2FF] uppercase tabular-nums">
                {preview.cluster} · {preview.solarClass}
              </span>
            </div>

            <h1 className="font-[var(--font-display)] text-4xl sm:text-5xl md:text-[54px] font-bold tracking-[0.07em] leading-[1.06] text-[#E4E6E8] uppercase text-balance">
              Aphelion Protocol
            </h1>

            <p className="text-sm md:text-[15px] text-[#BBC9CF] max-w-md leading-relaxed">
              Chart true gravity wells, dismantle derelict wrecks, solve zero-G vaults, and keep isolated frontier settlements alive.
            </p>
          </div>

          {/* Clean Unboxed Minimalist Menu Actions */}
          <nav aria-label="Main Menu" className="flex flex-col items-start gap-2 w-full max-w-xs">
            <button
              type="button"
              data-start="true"
              onClick={onResume}
              className="w-full flex items-center justify-between px-5 py-3.5 rounded bg-[#00D2FF] text-[#003543] font-semibold text-sm tracking-[0.08em] uppercase transition-colors hover:bg-[#A5E7FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00D2FF] cursor-pointer whitespace-nowrap"
            >
              <span>Resume Orbit</span>
              <span className="font-mono text-xs tabular-nums">APO {snap.apoapsisKm} KM</span>
            </button>

            <button
              type="button"
              aria-expanded={showSeedPanel}
              aria-controls="seed-preview-panel"
              onClick={() => setShowSeedPanel((v) => !v)}
              className="w-full flex items-center justify-between px-5 py-3 rounded bg-[#171C23]/90 border border-[#3C494E] text-[#E4E6E8] font-semibold text-sm tracking-[0.08em] uppercase transition-colors hover:border-[#00D2FF] hover:text-[#A5E7FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00D2FF] cursor-pointer whitespace-nowrap"
            >
              <span>New Seed</span>
              <span className="font-mono text-xs text-[#00D2FF] tabular-nums">64-BIT</span>
            </button>

            <button
              type="button"
              onClick={onOpenCodex}
              className="w-full flex items-center justify-between px-5 py-2.5 rounded bg-transparent text-[#DEE2EC] font-semibold text-sm tracking-[0.08em] uppercase transition-colors hover:bg-[#171C23]/70 hover:text-[#A5E7FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00D2FF] cursor-pointer whitespace-nowrap"
            >
              <span>Codex</span>
              <span className="font-mono text-xs text-[#859399] tabular-nums">
                {snap.discoveredCount} / {snap.totalCodex}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="w-full flex items-center justify-between px-5 py-2.5 rounded bg-transparent text-[#DEE2EC] font-semibold text-sm tracking-[0.08em] uppercase transition-colors hover:bg-[#171C23]/70 hover:text-[#A5E7FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00D2FF] cursor-pointer whitespace-nowrap"
            >
              <span>Settings</span>
              <span className="font-mono text-xs text-[#859399]">AUDIO · SIM</span>
            </button>
          </nav>
        </section>

        {/* Deterministic 64-Bit Seed Preview Card (Solid rgba surface, zero backdrop-blur) */}
        {showSeedPanel && (
          <aside id="seed-preview-panel" className="lg:col-span-5 lg:col-start-8 hidden sm:flex flex-col justify-end pointer-events-auto">
            <article className="rounded bg-[#090F15]/92 border border-[#3C494E] p-5 flex flex-col gap-4 max-w-md ml-auto w-full">
              <header className="flex items-center justify-between border-b border-[#3C494E]/80 pb-3">
                <div className="flex flex-col gap-1 min-w-0">
                  <h2 className="font-[var(--font-display)] text-sm font-semibold text-[#E4E6E8] uppercase tracking-[0.06em]">
                    64-Bit Seed Preview
                  </h2>
                  <p className="font-mono text-[11px] text-[#00D2FF] truncate tabular-nums">
                    {preview.cluster} · {preview.arcTitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRandomize}
                  aria-label="Randomize 64-bit seed"
                  className="inline-flex items-center justify-center w-9 h-9 rounded bg-[#252A32] border border-[#3C494E] text-[#A5E7FF] hover:border-[#00D2FF] transition-colors cursor-pointer shrink-0"
                >
                  <Dices className="w-4 h-4" />
                </button>
              </header>

              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#BBC9CF]">
                  Deterministic Seed Key
                </span>
                <input
                  type="text"
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value)}
                  className="w-full rounded bg-[#1B2027] border border-[#3C494E] px-3 py-2 font-mono text-xs text-[#A5E7FF] focus:border-[#00D2FF] focus:outline-none tabular-nums"
                />
              </label>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-sm bg-[#171C23] border border-[#3C494E]/70 px-3 py-2">
                  <div className="text-[10px] uppercase tracking-[0.08em] text-[#859399]">Bodies</div>
                  <div className="font-mono text-xs text-[#E4E6E8] tabular-nums">{preview.moonsCount} Moons</div>
                </div>
                <div className="rounded-sm bg-[#171C23] border border-[#3C494E]/70 px-3 py-2">
                  <div className="text-[10px] uppercase tracking-[0.08em] text-[#859399]">Derelicts</div>
                  <div className="font-mono text-xs text-[#F4C95D] tabular-nums">{preview.wrecksCount} Wrecks</div>
                </div>
                <div className="rounded-sm bg-[#171C23] border border-[#3C494E]/70 px-3 py-2">
                  <div className="text-[10px] uppercase tracking-[0.08em] text-[#859399]">Solar Cycle</div>
                  <div className="font-mono text-xs text-[#FF9F1C] tabular-nums">{preview.solarClass}</div>
                </div>
              </div>

              <footer className="pt-3 border-t border-[#3C494E]/80 flex items-center justify-between gap-3">
                <span className="font-mono text-[11px] text-[#859399] truncate">
                  {preview.originLabel}
                </span>
                <button
                  type="button"
                  onClick={() => onLaunchSeed(seedInput)}
                  className="px-4 py-2 rounded bg-[#00D2FF] text-[#003543] font-semibold text-xs uppercase tracking-[0.08em] hover:bg-[#A5E7FF] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Launch Sector
                </button>
              </footer>
            </article>
          </aside>
        )}
      </main>

      {/* Single flat control-hint line in bottom safe margin */}
      <footer className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-6 md:px-12 pb-5 text-[11px] font-mono text-[#BBC9CF] pointer-events-none">
        <span>
          WASD Thrust · Q/E Vertical · Shift Boost · Drag Look · F Cut · G Tether · R Ping · Tab Systems · Esc Pause
        </span>
        <span className="text-[#859399] tabular-nums hidden md:inline">
          SSV-09 Cinder · {snap.massTons} t · {snap.wasmActive ? 'Wasm Kernel Active' : 'Offline Engine'}
        </span>
      </footer>
    </div>
  );
}
