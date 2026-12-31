import { useState } from 'react';
import { X } from 'lucide-react';
import {
  CHARACTER_AUGMENTS,
  CODEX_CATALOG,
  computeMarketPrice,
  computeTownshipStats,
  CREW_SPECIALISTS,
  isSaveSizeHealthy,
  MARKET_ITEMS,
  SHIP_MODULES,
  TOWNSHIP_MODULES,
} from '../game/rules';
import type { BreakerId, HudSnapshot, SystemTab } from '../game/types';

interface SystemsDrawerProps {
  snap: HudSnapshot;
  onClose: () => void;
  onToggleBreaker: (id: BreakerId) => void;
  onInstallModule: (id: string) => void;
  onUnlockAugment: (id: string) => void;
  onBuildTownship: (id: string) => void;
  onHireCrew: (id: string) => void;
  onTradeMarket: (itemId: string, dir: 'buy' | 'sell') => void;
  onDecodeRelic: () => void;
  onEngageAutopilot: (targetId: string | null) => void;
  onSave: () => void;
}

const TABS: Array<{ id: SystemTab; label: string }> = [
  { id: 'ship', label: 'Ship & Breakers' },
  { id: 'township', label: 'Township & Market' },
  { id: 'skills', label: 'Skills & Lab' },
  { id: 'nav', label: 'Nav & Codex' },
  { id: 'arch', label: 'Polyglot Stack' },
];

export function SystemsDrawer({
  snap,
  onClose,
  onToggleBreaker,
  onInstallModule,
  onUnlockAugment,
  onBuildTownship,
  onHireCrew,
  onTradeMarket,
  onDecodeRelic,
  onEngageAutopilot,
  onSave,
}: SystemsDrawerProps) {
  const [tab, setTab] = useState<SystemTab>('ship');
  const township = computeTownshipStats(snap.save);
  const saveHealth = isSaveSizeHealthy(snap.save);

  const breakerList: Array<{ id: BreakerId; label: string; draw: string }> = [
    { id: 'thrusters', label: 'Main Thrusters', draw: '12 kW' },
    { id: 'lifeSupport', label: 'Life Support & O2', draw: '10 kW' },
    { id: 'shields', label: 'Radiation Shields', draw: '10 kW' },
    { id: 'sensors', label: 'Active Radar Array', draw: '6 kW' },
    { id: 'radiators', label: 'Thermal Radiators', draw: 'Passive' },
  ];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#090F15]/75">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded bg-[#141920] border border-[#3C494E] text-[#DEE2EC] overflow-hidden">
        {/* Header */}
        <header className="flex items-center justify-between px-5 py-3.5 border-b border-[#3C494E] bg-[#0F141A]">
          <div className="flex items-center gap-4 min-w-0">
            <h2 className="font-[var(--font-display)] text-base font-semibold uppercase tracking-[0.06em] text-[#E4E6E8]">
              SSV-09 Systems
            </h2>
            <span className="font-mono text-xs text-[#859399] hidden sm:inline tabular-nums">
              Alloy {snap.alloy}t · Chips {snap.chips} · Credits {snap.credits} · Relics {snap.relics}
            </span>
          </div>
          <button
            type="button"
            aria-label="Close systems panel"
            onClick={onClose}
            className="inline-flex items-center justify-center w-8 h-8 rounded border border-[#3C494E] text-[#BBC9CF] hover:border-[#00D2FF] hover:text-[#A5E7FF] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Segmented Tab Bar */}
        <div className="flex items-center gap-1 px-4 py-2 border-b border-[#3C494E] bg-[#0F141A] overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded text-xs font-semibold uppercase tracking-[0.05em] whitespace-nowrap cursor-pointer transition-colors ${
                tab === t.id
                  ? 'bg-[#00D2FF] text-[#003543]'
                  : 'text-[#BBC9CF] hover:bg-[#252A32] hover:text-[#E4E6E8]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto ap-scroll p-5 flex flex-col gap-6">
          {tab === 'ship' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <section className="flex flex-col gap-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#00D2FF]">
                  Power Circuit Breakers
                </h3>
                {breakerList.map((b) => {
                  const on = snap.breakers[b.id];
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onToggleBreaker(b.id)}
                      className="flex items-center justify-between px-3.5 py-2.5 rounded bg-[#1B2027] border border-[#3C494E] hover:border-[#00D2FF] transition-colors cursor-pointer"
                    >
                      <div className="text-left">
                        <div className="text-sm font-medium text-[#E4E6E8]">{b.label}</div>
                        <div className="font-mono text-[11px] text-[#859399]">{b.draw}</div>
                      </div>
                      <span
                        className={`font-mono text-xs font-semibold uppercase ${
                          on ? 'text-[#00D2FF]' : 'text-[#FF9F1C]'
                        }`}
                      >
                        {on ? 'ONLINE' : 'OFF'}
                      </span>
                    </button>
                  );
                })}
              </section>

              <section className="flex flex-col gap-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#00D2FF]">
                  Modular Snap-Grid Upgrades
                </h3>
                {SHIP_MODULES.map((m) => {
                  const installed = snap.save.installedModuleIds.includes(m.id);
                  const canAfford = snap.alloy >= m.costAlloy && snap.chips >= m.costChips;
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded bg-[#1B2027] border border-[#3C494E]"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#E4E6E8] truncate">{m.name}</div>
                        <div className="text-xs text-[#BBC9CF]">{m.role}</div>
                        <div className="font-mono text-[11px] text-[#859399] tabular-nums">
                          {m.costAlloy}t Alloy · {m.costChips} Chips · {m.massTons}t Mass
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={installed || !canAfford}
                        onClick={() => onInstallModule(m.id)}
                        className={`px-3 py-1.5 rounded text-xs font-semibold uppercase whitespace-nowrap shrink-0 cursor-pointer ${
                          installed
                            ? 'bg-[#252A32] text-[#00D2FF] cursor-default'
                            : canAfford
                            ? 'bg-[#00D2FF] text-[#003543] hover:bg-[#A5E7FF]'
                            : 'bg-[#252A32] text-[#859399] cursor-not-allowed'
                        }`}
                      >
                        {installed ? 'Fitted' : 'Install'}
                      </button>
                    </div>
                  );
                })}
              </section>
            </div>
          )}

          {tab === 'township' && (
            <div className="flex flex-col gap-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs tabular-nums">
                <div className="bg-[#1B2027] border border-[#3C494E] rounded px-3.5 py-2.5">
                  <div className="text-[10px] font-sans uppercase text-[#859399]">Population</div>
                  <div className="text-base text-[#E4E6E8]">{township.population}</div>
                </div>
                <div className="bg-[#1B2027] border border-[#3C494E] rounded px-3.5 py-2.5">
                  <div className="text-[10px] font-sans uppercase text-[#859399]">Morale</div>
                  <div className="text-base text-[#00D2FF]">{township.morale}%</div>
                </div>
                <div className="bg-[#1B2027] border border-[#3C494E] rounded px-3.5 py-2.5">
                  <div className="text-[10px] font-sans uppercase text-[#859399]">Power Surplus</div>
                  <div className={`text-base ${township.powerNet < 0 ? 'text-[#E63946]' : 'text-[#F4C95D]'}`}>
                    {township.powerNet >= 0 ? `+${township.powerNet}` : township.powerNet} kW
                  </div>
                </div>
                <div className="bg-[#1B2027] border border-[#3C494E] rounded px-3.5 py-2.5">
                  <div className="text-[10px] font-sans uppercase text-[#859399]">O2 Balance</div>
                  <div className="text-base text-[#A5E7FF]">
                    {township.o2Net >= 0 ? `+${township.o2Net}` : township.o2Net}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <section className="flex flex-col gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#00D2FF]">
                    L2 Relay Modules
                  </h3>
                  {TOWNSHIP_MODULES.map((tm) => {
                    const built = snap.save.builtTownshipIds.includes(tm.id);
                    const canAfford = snap.alloy >= tm.costAlloy && snap.chips >= tm.costChips;
                    return (
                      <div key={tm.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded bg-[#1B2027] border border-[#3C494E]">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#E4E6E8] truncate">{tm.name}</div>
                          <div className="text-xs text-[#BBC9CF]">{tm.role}</div>
                          <div className="font-mono text-[11px] text-[#859399] tabular-nums">
                            {tm.costAlloy}t Alloy · {tm.costChips} Chips
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={built || !canAfford}
                          onClick={() => onBuildTownship(tm.id)}
                          className={`px-3 py-1.5 rounded text-xs font-semibold uppercase shrink-0 cursor-pointer ${
                            built
                              ? 'bg-[#252A32] text-[#00D2FF]'
                              : canAfford
                              ? 'bg-[#00D2FF] text-[#003543]'
                              : 'bg-[#252A32] text-[#859399] cursor-not-allowed'
                          }`}
                        >
                          {built ? 'Built' : 'Build'}
                        </button>
                      </div>
                    );
                  })}
                </section>

                <div className="flex flex-col gap-5">
                  <section className="flex flex-col gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#00D2FF]">
                      Recruit NPC Specialists
                    </h3>
                    {CREW_SPECIALISTS.map((c) => {
                      const hired = snap.save.hiredCrewIds.includes(c.id);
                      const canAfford = snap.credits >= c.hireCredits;
                      return (
                        <div key={c.id} className="flex items-center justify-between gap-2 px-3.5 py-2 rounded bg-[#1B2027] border border-[#3C494E]">
                          <div>
                            <div className="text-sm font-medium text-[#E4E6E8]">{c.name} · {c.role}</div>
                            <div className="text-[11px] text-[#BBC9CF]">{c.effect}</div>
                          </div>
                          <button
                            type="button"
                            disabled={hired || !canAfford}
                            onClick={() => onHireCrew(c.id)}
                            className={`px-3 py-1.5 rounded text-xs font-semibold uppercase shrink-0 cursor-pointer tabular-nums ${
                              hired
                                ? 'bg-[#252A32] text-[#00D2FF]'
                                : canAfford
                                ? 'bg-[#F4C95D] text-[#3E2E00]'
                                : 'bg-[#252A32] text-[#859399] cursor-not-allowed'
                            }`}
                          >
                            {hired ? 'Active' : `${c.hireCredits} cr`}
                          </button>
                        </div>
                      );
                    })}
                  </section>

                  <section className="flex flex-col gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#00D2FF]">
                      Local Supply-Demand Market
                    </h3>
                    {MARKET_ITEMS.map((item) => {
                      const price = computeMarketPrice(item, snap.save.marketSupplyDelta[item.id] || 0);
                      return (
                        <div key={item.id} className="flex items-center justify-between gap-2 px-3.5 py-2 rounded bg-[#1B2027] border border-[#3C494E]">
                          <div>
                            <div className="text-xs font-medium text-[#E4E6E8]">{item.name}</div>
                            <div className="font-mono text-[11px] text-[#F4C95D] tabular-nums">{price} cr / {item.unit}</div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onTradeMarket(item.id, 'buy')}
                              className="px-2.5 py-1 rounded bg-[#00D2FF] text-[#003543] font-semibold text-[11px] uppercase cursor-pointer"
                            >
                              Buy
                            </button>
                            {(item.id === 'mkt_alloy' || item.id === 'mkt_chips') && (
                              <button
                                type="button"
                                onClick={() => onTradeMarket(item.id, 'sell')}
                                className="px-2.5 py-1 rounded border border-[#3C494E] text-[#DEE2EC] font-semibold text-[11px] uppercase hover:border-[#F4C95D] cursor-pointer"
                              >
                                Sell
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </section>
                </div>
              </div>
            </div>
          )}

          {tab === 'skills' && (
            <div className="flex flex-col gap-6">
              <div className="flex items-center justify-between gap-4 px-4 py-3 rounded bg-[#1B2027] border border-[#3C494E]">
                <div>
                  <h3 className="text-sm font-semibold text-[#E4E6E8]">Artifact Research Lab</h3>
                  <p className="text-xs text-[#BBC9CF]">
                    Run resonance & thermal stress scans on recovered relics ({snap.relics - snap.decodedRelics} undecoded).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={snap.relics <= snap.decodedRelics}
                  onClick={onDecodeRelic}
                  className="px-4 py-2 rounded bg-[#F4C95D] text-[#3E2E00] text-xs font-semibold uppercase disabled:bg-[#252A32] disabled:text-[#859399] cursor-pointer whitespace-nowrap"
                >
                  Scan Relic
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {CHARACTER_AUGMENTS.map((a) => {
                  const unlocked = snap.save.unlockedAugmentIds.includes(a.id);
                  const canAfford =
                    snap.alloy >= a.costAlloy && snap.chips >= a.costChips && snap.relics >= a.costRelics;
                  return (
                    <div key={a.id} className="flex items-center justify-between gap-3 px-3.5 py-3 rounded bg-[#1B2027] border border-[#3C494E]">
                      <div>
                        <div className="text-[10px] font-mono uppercase text-[#00D2FF]">{a.tree}</div>
                        <div className="text-sm font-medium text-[#E4E6E8]">{a.name}</div>
                        <div className="text-xs text-[#BBC9CF]">{a.role}</div>
                        <div className="font-mono text-[11px] text-[#859399] tabular-nums">
                          {a.costAlloy}t Alloy · {a.costChips} Chips{a.costRelics > 0 ? ` · ${a.costRelics} Relic` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={unlocked || !canAfford}
                        onClick={() => onUnlockAugment(a.id)}
                        className={`px-3 py-1.5 rounded text-xs font-semibold uppercase shrink-0 cursor-pointer ${
                          unlocked
                            ? 'bg-[#252A32] text-[#00D2FF]'
                            : canAfford
                            ? 'bg-[#00D2FF] text-[#003543]'
                            : 'bg-[#252A32] text-[#859399] cursor-not-allowed'
                        }`}
                      >
                        {unlocked ? 'Active' : 'Unlock'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'nav' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <section className="flex flex-col gap-2.5">
                <div className="bg-[#1B2027] border border-[#3C494E] rounded px-3.5 py-3 mb-1">
                  <div className="text-[10px] font-mono uppercase text-[#FF9F1C]">Active Emergent Arc</div>
                  <div className="text-sm font-semibold text-[#E4E6E8]">{snap.arcTitle}</div>
                  <p className="text-xs text-[#BBC9CF] mt-0.5">{snap.arcClue}</p>
                </div>

                <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#00D2FF]">
                  Offline AI Nav-Computer Targets
                </h3>
                {snap.waypoints.map((wp) => {
                  const locked = snap.autopilotTargetId === wp.id;
                  return (
                    <div key={wp.id} className="flex items-center justify-between gap-2 px-3.5 py-2 rounded bg-[#1B2027] border border-[#3C494E]">
                      <div className="min-w-0">
                        <div className="text-sm text-[#E4E6E8] truncate">
                          {wp.name} {wp.completed ? '· Cleared' : ''}
                        </div>
                        <div className="font-mono text-[11px] text-[#859399] tabular-nums">
                          {wp.kind.toUpperCase()} · {wp.distance} m
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEngageAutopilot(locked ? null : wp.id)}
                        className={`px-3 py-1.5 rounded text-xs font-semibold uppercase shrink-0 cursor-pointer ${
                          locked ? 'bg-[#FF9F1C] text-[#492900]' : 'bg-[#00D2FF] text-[#003543]'
                        }`}
                      >
                        {locked ? 'Cancel' : 'Fly'}
                      </button>
                    </div>
                  );
                })}
              </section>

              <section className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#00D2FF]">
                  Codex Entries ({snap.discoveredCount}/{snap.totalCodex})
                </h3>
                {CODEX_CATALOG.map((entry) => {
                  const known = snap.save.codexDiscovered.includes(entry.id);
                  return (
                    <div key={entry.id} className="px-3.5 py-2.5 rounded bg-[#1B2027] border border-[#3C494E]">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-[#E4E6E8]">
                          {known ? entry.title : 'Uncharted Signal'}
                        </span>
                        <span className="font-mono text-[10px] text-[#859399] uppercase">{entry.category}</span>
                      </div>
                      <p className="text-xs text-[#BBC9CF] mt-1">
                        {known ? entry.detail : 'Fly closer or salvage target beacon to log entry.'}
                      </p>
                    </div>
                  );
                })}
              </section>
            </div>
          )}

          {tab === 'arch' && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { lang: 'TypeScript / React 19', role: '3D scene orchestration, simulation loop, diegetic UI, IndexedDB delta-save layer', file: 'src/game/*.ts, src/components/*.tsx' },
                  { lang: 'WebAssembly (WAT -> .wasm)', role: 'Softened N-body gravity, vis-viva orbital energy, circular speed & sector hash mixer', file: 'src/engine/orbital_kernel.wat' },
                  { lang: 'GLSL Shaders', role: 'Ray-marched FBM nebula, atmospheric scattering limb, analytic ring eclipse shadow, solar corona', file: 'src/shaders/*.glsl' },
                  { lang: 'Python 3', role: 'Assembles orbital_kernel.wat into offline binary module & validates JSON catalog schemas', file: 'scripts/build_wasm.py' },
                  { lang: 'C (GCC)', role: 'Offline numerical balance-trap verifier (gravity softening, fuel margin, flare peak, market clamps)', file: 'native/balance_sim.c' },
                  { lang: 'JSON / HTML / CSS', role: 'ShipBlueprint, Module, Augment, Township, Market & Arc data schemas + Tailwind v4 theme', file: 'src/data/catalog.json, src/index.css' },
                ].map((row) => (
                  <div key={row.lang} className="px-3.5 py-3 rounded bg-[#1B2027] border border-[#3C494E]">
                    <div className="text-sm font-semibold text-[#00D2FF]">{row.lang}</div>
                    <p className="text-xs text-[#BBC9CF] mt-1">{row.role}</p>
                    <div className="font-mono text-[10px] text-[#859399] mt-1.5">{row.file}</div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between px-4 py-3 rounded bg-[#1B2027] border border-[#3C494E]">
                <div className="font-mono text-xs text-[#BBC9CF] tabular-nums">
                  Local Delta-Save: {saveHealth.bytes} bytes · {snap.wasmActive ? 'Wasm Runtime Active' : 'TS Fallback Active'} · Seed {snap.seedKey}
                </div>
                <button
                  type="button"
                  onClick={onSave}
                  className="px-4 py-1.5 rounded bg-[#00D2FF] text-[#003543] text-xs font-semibold uppercase cursor-pointer"
                >
                  Save Now
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
