import { X } from 'lucide-react';
import { CODEX_CATALOG } from '../game/rules';
import type { AudioMode, HudSnapshot } from '../game/types';

export function PauseModal({
  snap,
  onResume,
  onRestart,
  onTitle,
  onSave,
}: {
  snap: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
  onSave: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#090F15]/78">
      <div className="w-full max-w-sm rounded bg-[#141920] border border-[#3C494E] p-6 flex flex-col gap-5">
        <div>
          <h2 className="font-[var(--font-display)] text-2xl font-bold uppercase tracking-[0.06em] text-[#E4E6E8]">
            Simulation Paused
          </h2>
          <p className="font-mono text-xs text-[#859399] mt-1 tabular-nums">
            {snap.cluster} · {snap.seedKey}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 font-mono text-xs tabular-nums">
          <div className="bg-[#1B2027] border border-[#3C494E] rounded px-3 py-2">
            <span className="text-[10px] font-sans uppercase text-[#859399] block">Wrecks</span>
            <span className="text-[#F4C95D]">{snap.wrecksSalvaged}/{snap.totalWrecks}</span>
          </div>
          <div className="bg-[#1B2027] border border-[#3C494E] rounded px-3 py-2">
            <span className="text-[10px] font-sans uppercase text-[#859399] block">Vault Cores</span>
            <span className="text-[#00D2FF]">{snap.vaultCoresLocked}/3</span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 rounded bg-[#00D2FF] text-[#003543] font-semibold text-sm uppercase tracking-[0.06em] hover:bg-[#A5E7FF] cursor-pointer"
          >
            Resume Orbit
          </button>
          <button
            type="button"
            onClick={onSave}
            className="w-full py-2.5 rounded bg-[#1B2027] border border-[#3C494E] text-[#E4E6E8] font-semibold text-sm uppercase tracking-[0.06em] hover:border-[#00D2FF] cursor-pointer"
          >
            Write Delta-Save
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 rounded bg-[#1B2027] border border-[#3C494E] text-[#FF9F1C] font-semibold text-sm uppercase tracking-[0.06em] hover:border-[#FF9F1C] cursor-pointer"
          >
            Reset Sector
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2 rounded text-[#BBC9CF] font-semibold text-xs uppercase tracking-[0.06em] hover:text-[#E4E6E8] cursor-pointer"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}

export function GameOverModal({
  snap,
  onContinueOrRespawn,
  onNewSector,
}: {
  snap: HudSnapshot;
  onContinueOrRespawn: () => void;
  onNewSector: () => void;
}) {
  const isVictory = snap.outcome === 'victory';
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#090F15]/82">
      <div className="w-full max-w-md rounded bg-[#141920] border border-[#3C494E] p-6 flex flex-col gap-5">
        <div>
          <span className={`font-mono text-xs uppercase ${isVictory ? 'text-[#00D2FF]' : 'text-[#E63946]'}`}>
            {isVictory ? 'Archive Synchronized' : 'Hull Breach Detected'}
          </span>
          <h2 className="font-[var(--font-display)] text-2xl font-bold uppercase tracking-[0.06em] text-[#E4E6E8] mt-1">
            {isVictory ? 'Lagrange Vault Unlocked' : 'Clone Pod Ready'}
          </h2>
          <p className="text-xs text-[#BBC9CF] mt-1.5">
            {isVictory
              ? 'All three precursor ballast cores are locked in resonance. Your frontier sector is stabilized.'
              : 'Your destroyed vessel remains at its exact orbital vector as a physical salvageable wreck beacon.'}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
          <div className="bg-[#1B2027] border border-[#3C494E] rounded px-3 py-2">
            <span className="text-[10px] font-sans uppercase text-[#859399] block">Alloy</span>
            <span className="text-[#E4E6E8]">{snap.alloy}t</span>
          </div>
          <div className="bg-[#1B2027] border border-[#3C494E] rounded px-3 py-2">
            <span className="text-[10px] font-sans uppercase text-[#859399] block">Vault</span>
            <span className="text-[#00D2FF]">{snap.vaultCoresLocked}/3</span>
          </div>
          <div className="bg-[#1B2027] border border-[#3C494E] rounded px-3 py-2">
            <span className="text-[10px] font-sans uppercase text-[#859399] block">Relics</span>
            <span className="text-[#F4C95D]">{snap.relics}</span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            data-start="true"
            onClick={onContinueOrRespawn}
            className="w-full py-2.5 rounded bg-[#00D2FF] text-[#003543] font-semibold text-sm uppercase tracking-[0.06em] hover:bg-[#A5E7FF] cursor-pointer"
          >
            {isVictory ? 'Continue Exploring' : 'Respawn at L2 Relay'}
          </button>
          <button
            type="button"
            onClick={onNewSector}
            className="w-full py-2.5 rounded bg-[#1B2027] border border-[#3C494E] text-[#E4E6E8] font-semibold text-sm uppercase tracking-[0.06em] hover:border-[#00D2FF] cursor-pointer"
          >
            New Sector Seed
          </button>
        </div>
      </div>
    </div>
  );
}

export function CodexModal({ snap, onClose }: { snap: HudSnapshot; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#090F15]/82">
      <div className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded bg-[#141920] border border-[#3C494E] overflow-hidden">
        <header className="flex items-center justify-between px-5 py-3.5 border-b border-[#3C494E] bg-[#0F141A]">
          <h2 className="font-[var(--font-display)] text-base font-semibold uppercase tracking-[0.06em] text-[#E4E6E8]">
            Star Chart Codex ({snap.discoveredCount}/{snap.totalCodex})
          </h2>
          <button
            type="button"
            aria-label="Close codex"
            onClick={onClose}
            className="inline-flex items-center justify-center w-8 h-8 rounded border border-[#3C494E] text-[#BBC9CF] hover:border-[#00D2FF] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto ap-scroll p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {CODEX_CATALOG.map((entry) => {
            const known = snap.save.codexDiscovered.includes(entry.id);
            return (
              <div key={entry.id} className="px-3.5 py-3 rounded bg-[#1B2027] border border-[#3C494E]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#E4E6E8]">
                    {known ? entry.title : 'Uncharted Signal'}
                  </span>
                  <span className="font-mono text-[10px] text-[#00D2FF] uppercase">{entry.category}</span>
                </div>
                <p className="text-xs text-[#BBC9CF] mt-1">
                  {known ? entry.detail : 'Survey this orbital body or salvage its beacon to log telemetry.'}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({
  snap,
  onSetAudioMode,
  onToggleMute,
  onToggleDampeners,
  onClose,
}: {
  snap: HudSnapshot;
  onSetAudioMode: (m: AudioMode) => void;
  onToggleMute: () => void;
  onToggleDampeners: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#090F15]/82">
      <div className="w-full max-w-md rounded bg-[#141920] border border-[#3C494E] p-6 flex flex-col gap-5">
        <header className="flex items-center justify-between">
          <h2 className="font-[var(--font-display)] text-lg font-semibold uppercase tracking-[0.06em] text-[#E4E6E8]">
            Simulation Settings
          </h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={onClose}
            className="inline-flex items-center justify-center w-8 h-8 rounded border border-[#3C494E] text-[#BBC9CF] hover:border-[#00D2FF] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[#BBC9CF]">
              Vacuum Audio Model
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSetAudioMode('hull')}
                className={`py-2 rounded border text-xs font-semibold uppercase cursor-pointer ${
                  snap.audioMode === 'hull'
                    ? 'bg-[#00D2FF] border-[#00D2FF] text-[#003543]'
                    : 'bg-[#1B2027] border-[#3C494E] text-[#DEE2EC]'
                }`}
              >
                Hull-Vibration
              </button>
              <button
                type="button"
                onClick={() => onSetAudioMode('cinematic')}
                className={`py-2 rounded border text-xs font-semibold uppercase cursor-pointer ${
                  snap.audioMode === 'cinematic'
                    ? 'bg-[#00D2FF] border-[#00D2FF] text-[#003543]'
                    : 'bg-[#1B2027] border-[#3C494E] text-[#DEE2EC]'
                }`}
              >
                Cinematic SFX
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            className="flex items-center justify-between px-4 py-2.5 rounded bg-[#1B2027] border border-[#3C494E] text-sm cursor-pointer"
          >
            <span>Master Audio</span>
            <span className="font-mono text-xs text-[#00D2FF]">{snap.muted ? 'MUTED' : 'ENABLED'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleDampeners}
            className="flex items-center justify-between px-4 py-2.5 rounded bg-[#1B2027] border border-[#3C494E] text-sm cursor-pointer"
          >
            <span>Inertial Dampeners</span>
            <span className="font-mono text-xs text-[#00D2FF]">{snap.dampeners ? 'ON' : 'NEWTONIAN DRIFT'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded bg-[#00D2FF] text-[#003543] font-semibold text-sm uppercase cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
}
