import React, { useEffect, useRef } from 'react';
import { Volume2, VolumeX, Play, ShieldAlert, Link2, Layers } from 'lucide-react';
import { Difficulty, SaveProgressData, ScoringPolicyId } from '../core/types';
import { CHASSIS_LIST } from '../registries/chassis';
import { SCORING_LIST } from '../registries/scoring';
import { PLAYER_SKIN_LIST, SKIN_REGISTRY } from '../registries/skins';
import { THEME_LIST } from '../registries/themes';
import { getCarSprite } from '../render/sprites';

interface TitleOverlayProps {
  selectedChassisId: string;
  selectedSkinId: string;
  selectedThemeId: string;
  selectedScoringPolicy: ScoringPolicyId;
  selectedDifficulty: Difficulty;
  records: SaveProgressData['records'];
  muted: boolean;
  onSelectChassis: (id: string) => void;
  onSelectSkin: (id: string) => void;
  onSelectTheme: (id: string) => void;
  onSelectScoringPolicy: (id: ScoringPolicyId) => void;
  onSelectDifficulty: (diff: Difficulty) => void;
  onToggleMute: () => void;
  onStartRace: () => void;
}

const CarSpritePreview: React.FC<{ skinId: string }> = ({ skinId }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const skin = SKIN_REGISTRY[skinId] ?? PLAYER_SKIN_LIST[0];
    const sprite = getCarSprite(skin, false);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, 0, 0, sprite.width, sprite.height, 4, 8, 72, 42);
  }, [skinId]);

  return <canvas ref={canvasRef} width={80} height={58} className="pixel-canvas shrink-0" />;
};

const StatRow: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <div className="flex items-center justify-between gap-3 text-xs">
    <span className="text-slate-400">{label}</span>
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={`inline-block h-2 w-3 ${n <= value ? 'bg-amber-400' : 'bg-slate-700'}`}
        />
      ))}
    </div>
  </div>
);

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  selectedChassisId,
  selectedSkinId,
  selectedThemeId,
  selectedScoringPolicy,
  selectedDifficulty,
  records,
  muted,
  onSelectChassis,
  onSelectSkin,
  onSelectTheme,
  onSelectScoringPolicy,
  onSelectDifficulty,
  onToggleMute,
  onStartRace,
}) => {
  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between bg-gradient-to-t from-[#0D0F14]/95 via-[#0D0F14]/82 to-[#0D0F14]/75 p-4 md:p-8 overflow-y-auto">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-6 border-b border-slate-700/60 pb-4">
        <div className="flex items-baseline gap-4">
          <h1 className="font-pixel text-2xl md:text-3xl tracking-tight text-amber-400 whitespace-nowrap">
            Bumper2Bumper
          </h1>
          <span className="hidden sm:inline text-xs text-slate-400 whitespace-nowrap">
            4v4 Elastic Chain Sprint
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="flex h-10 items-center gap-2 rounded-md border border-slate-700 bg-[#1A1D24] px-3 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-amber-400" />}
          <span>{muted ? 'Muted' : 'Sound On'}</span>
        </button>
      </header>

      <main className="mx-auto my-auto grid w-full max-w-5xl grid-cols-1 gap-6 py-4 lg:grid-cols-12">
        <section className="lg:col-span-7 flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-pixel text-sm text-slate-200 tracking-wide">01. Rules &amp; Stages</h2>
              <div className="flex items-center gap-1 rounded-md border border-slate-700/80 bg-[#151820] p-1">
                <button
                  type="button"
                  onClick={() => onSelectDifficulty('NORMAL')}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedDifficulty === 'NORMAL'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Normal
                </button>
                <button
                  type="button"
                  onClick={() => onSelectDifficulty('INTENSE')}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedDifficulty === 'INTENSE'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Intense
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex items-start gap-3.5 rounded-lg border border-slate-700/70 bg-[#161922]/90 p-3.5">
                <Link2 className="h-5 w-5 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-pixel text-xs text-white">Neutral Cars &amp; 16-Car Chains</div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    Steer with the centered bottom joystick (or W A S D). Grab bright yellow neutral cars to convert and grow your team chain up to 16 cars!
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 rounded-lg border border-slate-700/70 bg-[#161922]/90 p-3.5">
                <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-pixel text-xs text-white">Captive Towing &amp; Slice Rescue</div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    Capture detached enemies onto your tail as unbreakable captives (heavy weight drag!). Slice an enemy captive link to rescue captured teammates.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 rounded-lg border border-slate-700/70 bg-[#161922]/90 p-3.5">
                <Layers className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-pixel text-xs text-white">10-Lap Progressive Stages</div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    Laps 1–10: Open crossing · Laps 11–20: Median barriers · Laps 21–30: Cones &amp; slicks · Laps 31+: Gauntlet hazards.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-slate-700/60 pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-slate-300">
              <span>Best Lap: <strong className="font-mono-tabular text-emerald-400">{records.bestLap || '--'}</strong></span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>High Score: <strong className="font-mono-tabular text-white">{records.bestScore.toLocaleString()}</strong></span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>Most Breaks: <strong className="font-mono-tabular text-amber-400">{records.mostBreaks}</strong></span>
            </div>
            <div className="text-slate-400">
              Bottom joystick (or <strong className="font-mono-tabular text-slate-200">W A S D</strong>) to steer · <strong className="font-mono-tabular text-slate-200">Shift</strong> / Boost button when charged
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 flex flex-col justify-between gap-4 rounded-lg border border-slate-700/70 bg-[#161922]/95 p-5">
          <div className="flex flex-col gap-3">
            <h2 className="font-pixel text-sm text-slate-200 tracking-wide">02. Chassis, Paint &amp; Track</h2>

            {/* Chassis Selection */}
            <div className="flex flex-col gap-2">
              {CHASSIS_LIST.map((chassis) => {
                const isSelected = selectedChassisId === chassis.id;
                return (
                  <button
                    key={chassis.id}
                    type="button"
                    onClick={() => onSelectChassis(chassis.id)}
                    className={`flex items-center gap-3 rounded-md border p-2.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-amber-400 bg-[#212734]'
                        : 'border-slate-700/60 bg-[#12151C] hover:border-slate-500'
                    }`}
                  >
                    <CarSpritePreview skinId={selectedSkinId} />
                    <div className="flex-1 min-w-0">
                      <div className="font-pixel text-xs text-white truncate">{chassis.name}</div>
                      <p className="text-[11px] text-slate-400 truncate">{chassis.subtitle}</p>
                      <div className="mt-1.5 flex flex-col gap-1">
                        <StatRow label="Speed" value={chassis.stats.speed} />
                        <StatRow label="Pull Power" value={chassis.stats.pull} />
                        <StatRow label="Handling" value={chassis.stats.handling} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Decoupled Skin Selector */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs text-slate-400 whitespace-nowrap">Paint Livery</span>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                {PLAYER_SKIN_LIST.map((skin) => (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => onSelectSkin(skin.id)}
                    className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedSkinId === skin.id
                        ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                        : 'border-slate-700 bg-[#12151C] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-xs"
                      style={{ backgroundColor: skin.primaryColor }}
                    />
                    <span>{skin.name.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Decoupled Track Theme Selector */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs text-slate-400 whitespace-nowrap">Track Theme</span>
              <div className="grid grid-cols-2 gap-1.5">
                {THEME_LIST.map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onSelectTheme(theme.id)}
                    className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedThemeId === theme.id
                        ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                        : 'border-slate-700 bg-[#12151C] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-xs border border-white/20"
                      style={{ backgroundColor: theme.colors.backdrop }}
                    />
                    <span>{theme.name.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Scoring Policy Selector */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs text-slate-400 whitespace-nowrap">Scoring Rule</span>
              <div className="grid grid-cols-2 gap-1.5">
                {SCORING_LIST.map((policy) => (
                  <button
                    key={policy.id}
                    type="button"
                    onClick={() => onSelectScoringPolicy(policy.id)}
                    title={policy.description}
                    className={`rounded border px-2.5 py-1 text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedScoringPolicy === policy.id
                        ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                        : 'border-slate-700 bg-[#12151C] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {policy.id === 'strict_all_linked' ? 'Strict Linked' : 'Linked Bonus'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartRace}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-md bg-amber-500 px-6 font-pixel text-sm text-slate-950 hover:bg-amber-400 active:translate-y-0.5 transition-all whitespace-nowrap cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Start Run</span>
          </button>
        </section>
      </main>
    </div>
  );
};
