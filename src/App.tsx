import { useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { CodexModal, GameOverModal, PauseModal, SettingsModal } from './components/Modals';
import { SystemsDrawer } from './components/SystemsDrawer';
import { TitleOverlay } from './components/TitleOverlay';
import { createInitialDeltaSave, DEFAULT_SEED, generateSectorPreview } from './game/rules';
import { SpaceEngine } from './game/SpaceEngine';
import { loadDeltaSave } from './game/storage';
import type { HudSnapshot } from './game/types';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SpaceEngine | null>(null);

  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  const [systemsOpen, setSystemsOpen] = useState(false);
  const [codexOpen, setCodexOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const mount = canvasMountRef.current;
    if (!mount) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    void loadDeltaSave().then((saved) => {
      if (!active || !canvasMountRef.current) return;
      const initialSave = saved ?? createInitialDeltaSave(DEFAULT_SEED);
      const engine = new SpaceEngine(canvasMountRef.current, initialSave, autostart, (next) => {
        setSnap(next);
      });
      engineRef.current = engine;
    });

    return () => {
      active = false;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Tab' && snap?.phase === 'playing') {
        e.preventDefault();
        setSystemsOpen((v) => !v);
      }
      if (e.code === 'Escape') {
        setSystemsOpen(false);
        setCodexOpen(false);
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [snap?.phase]);

  const fallbackPreview = generateSectorPreview(DEFAULT_SEED);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#090F15]">
      {/* Isolated WebGL canvas host — never unmounted by HUD state updates */}
      <div ref={canvasMountRef} data-testid="space-viewport" className="absolute inset-0 w-full h-full" />

      {/* Initial loading frame before WebGL & IndexedDB finish initializing */}
      {!snap && (
        <div className="fixed inset-0 z-20 flex flex-col items-start justify-end p-10 bg-[#090F15] text-[#E4E6E8]">
          <span className="font-mono text-xs text-[#00D2FF] uppercase tracking-[0.14em]">
            {fallbackPreview.cluster}
          </span>
          <h1 className="font-[var(--font-display)] text-4xl font-bold uppercase tracking-[0.08em] mt-2">
            Aphelion Protocol
          </h1>
          <p className="font-mono text-xs text-[#859399] mt-2">Initializing local orbital kernel...</p>
        </div>
      )}

      {snap && snap.phase === 'title' && (
        <TitleOverlay
          snap={snap}
          onResume={() => engineRef.current?.startGame()}
          onLaunchSeed={(seed) => void engineRef.current?.launchNewSeed(seed)}
          onOpenCodex={() => setCodexOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {snap && snap.phase === 'playing' && (
        <HudOverlay
          snap={snap}
          onOpenSystems={() => setSystemsOpen((v) => !v)}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onPause={() => engineRef.current?.setPaused(true)}
          onToggleRadiators={() => engineRef.current?.toggleRadiators()}
          onToggleDampeners={() => engineRef.current?.toggleDampeners()}
          onTriggerPing={() => engineRef.current?.triggerPing()}
          onToggleTether={() => engineRef.current?.toggleTether()}
        />
      )}

      {snap && snap.phase === 'playing' && systemsOpen && (
        <SystemsDrawer
          snap={snap}
          onClose={() => setSystemsOpen(false)}
          onToggleBreaker={(id) => engineRef.current?.toggleBreaker(id)}
          onInstallModule={(id) => engineRef.current?.installModule(id)}
          onUnlockAugment={(id) => engineRef.current?.unlockAugment(id)}
          onBuildTownship={(id) => engineRef.current?.buildTownshipModule(id)}
          onHireCrew={(id) => engineRef.current?.hireCrew(id)}
          onTradeMarket={(id, dir) => engineRef.current?.tradeMarket(id, dir)}
          onDecodeRelic={() => engineRef.current?.decodeRelic()}
          onEngageAutopilot={(targetId) => {
            engineRef.current?.engageAutopilot(targetId);
            if (targetId) setSystemsOpen(false);
          }}
          onSave={() => engineRef.current?.triggerSave()}
        />
      )}

      {snap && snap.phase === 'paused' && (
        <PauseModal
          snap={snap}
          onResume={() => engineRef.current?.setPaused(false)}
          onRestart={() => void engineRef.current?.launchNewSeed(snap.seedKey)}
          onTitle={() => {
            setSystemsOpen(false);
            engineRef.current?.returnToTitle();
          }}
          onSave={() => engineRef.current?.triggerSave()}
        />
      )}

      {snap && snap.phase === 'gameover' && (
        <GameOverModal
          snap={snap}
          onContinueOrRespawn={() => {
            if (snap.outcome === 'victory') engineRef.current?.startGame();
            else engineRef.current?.respawnAtRelay();
          }}
          onNewSector={() => void engineRef.current?.launchNewSeed(snap.seedKey)}
        />
      )}

      {snap && codexOpen && <CodexModal snap={snap} onClose={() => setCodexOpen(false)} />}

      {snap && settingsOpen && (
        <SettingsModal
          snap={snap}
          onSetAudioMode={(m) => engineRef.current?.setAudioMode(m)}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onToggleDampeners={() => engineRef.current?.toggleDampeners()}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
