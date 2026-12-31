import { Layers, Pause, Volume2, VolumeX } from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface HudOverlayProps {
  snap: HudSnapshot;
  onOpenSystems: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onToggleRadiators: () => void;
  onToggleDampeners: () => void;
  onTriggerPing: () => void;
  onToggleTether: () => void;
}

export function HudOverlay({
  snap,
  onOpenSystems,
  onToggleMute,
  onPause,
  onToggleRadiators,
  onToggleDampeners,
  onTriggerPing,
  onToggleTether,
}: HudOverlayProps) {
  const hullPct = Math.max(0, Math.min(100, Math.round((snap.hull / Math.max(1, snap.maxHull)) * 100)));
  const tempDanger = snap.tempC > 75;
  const o2Danger = snap.o2 < 30;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Subtle critical-state screen edge vignette */}
      {(snap.flareActive || hullPct < 30) && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            boxShadow: hullPct < 30
              ? 'inset 0 0 90px rgba(230,57,70,0.42)'
              : 'inset 0 0 90px rgba(255,159,28,0.28)',
          }}
        />
      )}

      {/* Center Reticle (pointer-events: none) */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center">
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <circle cx="14" cy="14" r="9" stroke="#00D2FF" strokeOpacity="0.65" strokeWidth="1" />
          <path d="M14 2v4M14 22v4M2 14h4M22 14h4" stroke="#E4E6E8" strokeWidth="1.2" />
          <circle cx="14" cy="14" r="1.5" fill={snap.tetherLockedName ? '#00D2FF' : '#F4C95D'} />
        </svg>
        {snap.miningTargetName && snap.miningProgress > 0 && (
          <div className="mt-2 w-28 h-1.5 bg-[#090F15]/85 border border-[#FF9F1C]/60 rounded-sm overflow-hidden">
            <div className="h-full bg-[#FF9F1C]" style={{ width: `${snap.miningProgress}%` }} />
          </div>
        )}
      </div>

      {/* Top-Left Survival & Thermal Telemetry Cluster */}
      <div className="absolute top-3 left-3 md:top-4 md:left-4 bg-[#090F15]/82 border border-[#3C494E] rounded px-3.5 py-2.5 flex flex-col gap-1.5 min-w-[205px]">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#859399]">Hull</span>
          <span className={`font-mono text-sm font-semibold tabular-nums ${hullPct < 35 ? 'text-[#E63946]' : 'text-[#E4E6E8]'}`}>
            {snap.hull} / {snap.maxHull}
          </span>
        </div>
        <div className="h-1.5 w-full bg-[#1B2027] rounded-sm overflow-hidden">
          <div
            className="h-full transition-all duration-100"
            style={{ width: `${hullPct}%`, backgroundColor: hullPct < 35 ? '#E63946' : '#00D2FF' }}
          />
        </div>

        <div className="grid grid-cols-3 gap-3 pt-1 font-mono text-[11px] tabular-nums">
          <div>
            <div className="text-[9px] font-sans uppercase tracking-[0.08em] text-[#859399]">O2</div>
            <div className={o2Danger ? 'text-[#E63946]' : 'text-[#DEE2EC]'}>{snap.o2}%</div>
          </div>
          <div>
            <div className="text-[9px] font-sans uppercase tracking-[0.08em] text-[#859399]">Temp</div>
            <div className={tempDanger ? 'text-[#FF9F1C]' : 'text-[#DEE2EC]'}>{snap.tempC}°C</div>
          </div>
          <div>
            <div className="text-[9px] font-sans uppercase tracking-[0.08em] text-[#859399]">Power</div>
            <div className={snap.powerNetKw < 0 ? 'text-[#E63946]' : 'text-[#A5E7FF]'}>
              {snap.powerNetKw >= 0 ? `+${snap.powerNetKw}` : snap.powerNetKw} kW
            </div>
          </div>
        </div>

        <div className="pt-1 border-t border-[#3C494E]/60 flex items-center justify-between text-[10px] font-mono tabular-nums">
          <span className={snap.inEclipse ? 'text-[#00D2FF]' : snap.flareActive ? 'text-[#FF9F1C]' : 'text-[#859399]'}>
            {snap.inEclipse ? 'ECLIPSE SHELTER' : snap.flareActive ? 'SOLAR FLARE' : snap.flareWarning ? `FLARE T-${snap.flareCountdown}S` : 'SOLAR NOMINAL'}
          </span>
        </div>
      </div>

      {/* Top-Center Compact Objective Beacon */}
      <div className="hidden md:flex absolute top-4 left-1/2 -translate-x-1/2 items-center gap-3 px-4 py-1.5 rounded bg-[#090F15]/82 border border-[#3C494E] font-mono text-[11px] tabular-nums">
        <span className="text-[#00D2FF] uppercase">{snap.arcTitle}</span>
        <span className="text-[#3C494E]">|</span>
        <span className="text-[#DEE2EC]">Vault Cores {snap.vaultCoresLocked}/3</span>
        <span className="text-[#3C494E]">|</span>
        <span className="text-[#F4C95D]">Wrecks {snap.wrecksSalvaged}/{snap.totalWrecks}</span>
      </div>

      {/* Top-Right Salvage Counters & Utility Buttons */}
      <div className="absolute top-3 right-3 md:top-4 md:right-4 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => { e.currentTarget.blur(); onOpenSystems(); }}
            className="inline-flex items-center gap-1.5 px-3 h-9 rounded bg-[#090F15]/86 border border-[#3C494E] text-[#E4E6E8] text-xs font-semibold uppercase tracking-[0.06em] hover:border-[#00D2FF] hover:text-[#A5E7FF] transition-colors cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Systems</span>
            <span className="font-mono text-[10px] text-[#BBC9CF] hidden sm:inline">Tab</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={snap.muted ? 'Unmute audio' : 'Mute audio'}
            onClick={(e) => { e.currentTarget.blur(); onToggleMute(); }}
            className="inline-flex items-center justify-center w-9 h-9 rounded bg-[#090F15]/86 border border-[#3C494E] text-[#DEE2EC] hover:border-[#00D2FF] transition-colors cursor-pointer"
          >
            {snap.muted ? <VolumeX className="w-4 h-4 text-[#859399]" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause simulation"
            onClick={(e) => { e.currentTarget.blur(); onPause(); }}
            className="inline-flex items-center justify-center w-9 h-9 rounded bg-[#090F15]/86 border border-[#3C494E] text-[#DEE2EC] hover:border-[#00D2FF] transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[#090F15]/82 border border-[#3C494E] rounded px-3.5 py-2 flex items-center gap-4 font-mono text-xs tabular-nums">
          <div>
            <span className="text-[9px] font-sans uppercase text-[#859399] block">Alloy</span>
            <span className="text-[#E4E6E8]">{snap.alloy}t</span>
          </div>
          <div>
            <span className="text-[9px] font-sans uppercase text-[#859399] block">Chips</span>
            <span className="text-[#F4C95D]">{snap.chips}</span>
          </div>
          <div>
            <span className="text-[9px] font-sans uppercase text-[#859399] block">Vault</span>
            <span className="text-[#00D2FF]">{snap.vaultCoresLocked}/3</span>
          </div>
          <div className="hidden sm:block">
            <span className="text-[9px] font-sans uppercase text-[#859399] block">Credits</span>
            <span className="text-[#DEE2EC]">{snap.credits}</span>
          </div>
        </div>
      </div>

      {/* Bottom-Left Flight & Orbital Telemetry */}
      <div className="absolute bottom-3 left-3 md:bottom-4 md:left-4 bg-[#090F15]/82 border border-[#3C494E] rounded px-3.5 py-2.5 flex flex-col gap-1.5 min-w-[220px]">
        <div className="flex items-baseline justify-between gap-4 font-mono tabular-nums">
          <div>
            <span className="text-[9px] font-sans uppercase tracking-[0.08em] text-[#859399] block">Velocity</span>
            <span className="text-lg font-semibold text-[#E4E6E8] leading-none">{snap.speed}</span>
            <span className="text-[10px] text-[#859399] ml-1">m/s</span>
          </div>
          <div className="text-right">
            <span className="text-[9px] font-sans uppercase tracking-[0.08em] text-[#859399] block">Delta-V</span>
            <span className="text-sm font-semibold text-[#00D2FF] leading-none">{snap.deltaV}</span>
            <span className="text-[10px] text-[#859399] ml-1">m/s</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums text-[#BBC9CF] pt-1 border-t border-[#3C494E]/60">
          <span>APO {snap.apoapsisKm}</span>
          <span>PER {snap.periapsisKm}</span>
          <span className={snap.fuelPct < 20 ? 'text-[#E63946]' : 'text-[#F4C95D]'}>FUEL {snap.fuelPct}%</span>
        </div>

        {snap.autopilotTargetId && (
          <div className="font-mono text-[10px] text-[#00D2FF] uppercase">
            Autopilot Engaged
          </div>
        )}
      </div>

      {/* Bottom-Right Compact Ship Action Toggles */}
      <div className="absolute bottom-3 right-3 md:bottom-4 md:right-4 flex items-center gap-1.5 pointer-events-auto">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => { e.currentTarget.blur(); onToggleDampeners(); }}
          className={`px-2.5 h-9 rounded border font-mono text-[11px] uppercase cursor-pointer transition-colors ${
            snap.dampeners
              ? 'bg-[#090F15]/86 border-[#00D2FF] text-[#A5E7FF]'
              : 'bg-[#090F15]/86 border-[#3C494E] text-[#859399]'
          }`}
        >
          Damp [Z]
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => { e.currentTarget.blur(); onToggleRadiators(); }}
          className={`px-2.5 h-9 rounded border font-mono text-[11px] uppercase cursor-pointer transition-colors ${
            snap.radiatorsExtended
              ? 'bg-[#090F15]/86 border-[#3C494E] text-[#DEE2EC]'
              : 'bg-[#090F15]/86 border-[#FF9F1C] text-[#FF9F1C]'
          }`}
        >
          Rad [X]
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => { e.currentTarget.blur(); onToggleTether(); }}
          className={`px-2.5 h-9 rounded border font-mono text-[11px] uppercase cursor-pointer transition-colors ${
            snap.tetherLockedName
              ? 'bg-[#00D2FF]/20 border-[#00D2FF] text-[#A5E7FF]'
              : 'bg-[#090F15]/86 border-[#3C494E] text-[#DEE2EC]'
          }`}
        >
          Tether [G]
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => { e.currentTarget.blur(); onTriggerPing(); }}
          disabled={snap.pingCooldown > 0}
          className="px-2.5 h-9 rounded border border-[#3C494E] bg-[#090F15]/86 text-[#DEE2EC] font-mono text-[11px] uppercase hover:border-[#00D2FF] disabled:opacity-50 cursor-pointer transition-colors tabular-nums"
        >
          {snap.pingCooldown > 0 ? `${snap.pingCooldown.toFixed(1)}s` : 'Ping [R]'}
        </button>
      </div>

      {/* Contextual Center-Bottom Prompt / Toast */}
      {(snap.activePrompt || snap.toast) && (
        <div className="absolute bottom-16 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[92vw]">
          {snap.toast && (
            <div className="px-3.5 py-1.5 rounded bg-[#090F15]/92 border border-[#FF9F1C]/80 font-mono text-xs text-[#F4C95D] whitespace-nowrap">
              {snap.toast}
            </div>
          )}
          {snap.activePrompt && (
            <div className="px-3.5 py-1.5 rounded bg-[#090F15]/88 border border-[#00D2FF]/70 font-mono text-xs text-[#A5E7FF] whitespace-nowrap">
              {snap.activePrompt}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
