import React, { useEffect } from 'react';
import { Activity, Pause, RotateCcw, Volume2, VolumeX, Zap } from 'lucide-react';
import { GameState, HudSnapshot } from '../core/types';
import { formatTimeMs } from './format';

export interface DebugStats {
  fps: number;
  cars: number;
  links: number;
  particles: number;
  trails: number;
}

interface HudOverlayProps {
  hud: HudSnapshot;
  gameState: GameState;
  muted: boolean;
  showDebug: boolean;
  debugStats: DebugStats | null;
  onToggleDebug: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onQuickRestart: () => void;
  onBoostChange: (active: boolean) => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = React.memo(({
  hud,
  gameState,
  muted,
  showDebug,
  debugStats,
  onToggleDebug,
  onToggleMute,
  onPause,
  onQuickRestart,
  onBoostChange,
}) => {
  const hasBoost = hud.boostCharge > 0;

  useEffect(() => {
    if (!hasBoost) {
      onBoostChange(false);
    }
  }, [hasBoost, onBoostChange]);

  const bannerColorClass =
    hud.bannerTone === 'red'
      ? 'border-red-500/75 text-red-400'
      : hud.bannerTone === 'blue'
      ? 'border-blue-400/75 text-blue-300'
      : 'border-amber-400/75 text-amber-400';

  const nextMilestone = Math.ceil(hud.lap / 10) * 10;
  const teamALinked = hud.teamAChainSize === hud.teamATotalSize && hud.teamATotalSize > 1;
  const boostBarPct = Math.min(100, hud.boostCharge);

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Telemetry Strip + Optional Corner Debug Counter */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col items-start gap-1.5">
          <div className="pointer-events-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border border-slate-700/70 bg-[#111318]/88 px-3 py-1.5 sm:px-4 sm:py-2 backdrop-blur-xs">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] text-slate-400">Lap</span>
              <span className="font-pixel text-sm sm:text-base text-amber-400">{hud.lap}</span>
              <span className="hidden md:inline text-[11px] text-slate-400">
                · {hud.stageLabel} (Next @{nextMilestone + 1})
              </span>
            </div>

            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] font-medium text-blue-400">Team A</span>
              <span className={`font-pixel text-xs sm:text-sm ${teamALinked ? 'text-amber-400' : 'text-white'}`}>
                {hud.teamAChainSize}/{hud.teamATotalSize}
              </span>
            </div>

            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] font-medium text-red-400">Team B</span>
              <span className="font-pixel text-xs sm:text-sm text-slate-200">
                {hud.teamBChainSize}/{hud.teamBTotalSize}
              </span>
            </div>

            {hud.captivesHeld > 0 && (
              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] font-medium text-amber-400">Captive</span>
                <span className="font-pixel text-xs sm:text-sm text-amber-300">{hud.captivesHeld}</span>
              </div>
            )}

            <div className="hidden sm:flex items-baseline gap-1.5">
              <span className="text-[11px] text-slate-400">Score</span>
              <span className="font-mono-tabular text-xs sm:text-sm font-bold text-white">
                {hud.score.toLocaleString()}
              </span>
            </div>
          </div>

          {showDebug && debugStats && (
            <div className="rounded border border-slate-700/80 bg-[#0D0F14]/90 px-2.5 py-1 font-mono-tabular text-[10px] tracking-tight text-emerald-400">
              FPS {debugStats.fps} · CARS {debugStats.cars} · LNK {debugStats.links} · FX {debugStats.particles} · TRL {debugStats.trails}
            </div>
          )}
        </div>

        <div className="flex items-start gap-2">
          <div className="pointer-events-auto hidden md:flex items-center gap-4 rounded-md border border-slate-700/70 bg-[#111318]/88 px-4 py-2 backdrop-blur-xs">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">Elastic</span>
              <div className="h-2.5 w-16 overflow-hidden bg-slate-800 border border-slate-700">
                <div
                  className={`h-full transition-all duration-75 ${
                    hud.maxChainTension > 0.78
                      ? 'bg-red-500'
                      : hud.maxChainTension > 0.45
                      ? 'bg-orange-400'
                      : 'bg-blue-400'
                  }`}
                  style={{ width: `${Math.round(hud.maxChainTension * 100)}%` }}
                />
              </div>
            </div>

            {hasBoost && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-amber-400">Boost</span>
                <div className="h-2.5 w-16 overflow-hidden bg-slate-800 border border-slate-700">
                  <div
                    className={`h-full transition-all duration-75 ${hud.boostActive ? 'bg-red-500' : 'bg-amber-400'}`}
                    style={{ width: `${boostBarPct}%` }}
                  />
                </div>
                <span className="font-mono-tabular text-[11px] text-amber-300">{hud.boostCharge}</span>
              </div>
            )}

            <div className="flex items-baseline gap-1">
              <span className="font-mono-tabular text-sm font-bold text-white">{hud.speedKmh}</span>
              <span className="text-xs text-slate-400">km/h</span>
            </div>

            <span className="font-mono-tabular text-xs text-slate-400">{formatTimeMs(hud.elapsedMs)}</span>
          </div>

          <div
            className="pointer-events-auto flex items-center gap-1.5"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={onToggleDebug}
              title="Toggle Debug Stats (F)"
              aria-label="Toggle Debug Stats"
              className={`flex h-10 w-10 items-center justify-center rounded-md border bg-[#111318]/88 transition-colors cursor-pointer ${
                showDebug
                  ? 'border-emerald-400/80 text-emerald-400'
                  : 'border-slate-700/70 text-slate-400 hover:border-slate-500 hover:text-white'
              }`}
            >
              <Activity className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onQuickRestart}
              title="Restart Run (R)"
              aria-label="Restart Run"
              className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-700/70 bg-[#111318]/88 text-slate-200 hover:border-slate-500 hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title="Toggle Sound (M)"
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-700/70 bg-[#111318]/88 text-slate-200 hover:border-slate-500 hover:text-white transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-amber-400" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              title="Pause (P / Esc)"
              aria-label="Pause Game"
              className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-700/70 bg-[#111318]/88 text-slate-200 hover:border-slate-500 hover:text-white transition-colors cursor-pointer"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Center Countdown / Live Event Banner / Captive Warning / Active Powerup Indicator */}
      <div className="flex flex-col items-center justify-center gap-2">
        {gameState === 'COUNTDOWN' && (
          <div className="rounded-md border border-amber-400/70 bg-[#111318]/92 px-8 py-4 text-center">
            <div className="font-pixel text-4xl md:text-5xl text-amber-400">
              {hud.countdownValue > 0 ? hud.countdownValue : 'GO!'}
            </div>
          </div>
        )}

        {gameState === 'PLAYING' && hud.isHumanCaptive && (
          <div className="rounded-md border border-red-500/80 bg-[#111318]/92 px-4 py-1.5 font-pixel text-xs sm:text-sm text-red-400">
            CAPTURED! Wait for Teammate Rescue
          </div>
        )}

        {gameState === 'PLAYING' && hud.bannerText && (
          <div className={`rounded-md border bg-[#111318]/88 px-4 py-1.5 font-pixel text-xs sm:text-sm ${bannerColorClass}`}>
            {hud.bannerText}
          </div>
        )}

        {gameState === 'PLAYING' && hud.activeModifiers.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-3 rounded bg-[#111318]/80 px-3 py-1 text-xs border border-slate-700/60">
            {hud.activeModifiers.map((m) => (
              <span key={m.label} className="font-mono-tabular" style={{ color: m.color }}>
                {m.label} {m.remaining.toFixed(1)}s
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Row: Left Status Hint & Right Boost Button (shown only when boostCharge > 0) */}
      <div className="flex items-end justify-between gap-4">
        <div className="hidden sm:flex flex-col gap-1 rounded border border-slate-700/60 bg-[#111318]/82 px-3 py-2 text-xs text-slate-300">
          <span>
            {hud.isHumanCaptive ? (
              <strong className="text-red-400">CAPTURED! Being Towed — Wait for Teammate Rescue</strong>
            ) : hud.playerInEnemyLane ? (
              <strong className="text-amber-400">In Team B Lane — Break Chain or Grab Detached Rival!</strong>
            ) : !teamALinked ? (
              <strong className="text-orange-300">Link All {hud.teamATotalSize} Cars Before Lap Line!</strong>
            ) : hud.captivesHeld > 0 ? (
              <strong className="text-amber-300">Towing {hud.captivesHeld} Captive — Heavy Tow Drag Active!</strong>
            ) : hud.maxChainTension > 0.72 ? (
              <strong className="text-red-400">High Chain Tension — Ease Throttle!</strong>
            ) : (
              <span>Drag bottom joystick (or W A S D) to steer</span>
            )}
          </span>
          <span className="text-[11px] text-slate-400">
            Stage: {hud.stageLabel} · Breaks: <strong className="font-mono-tabular text-amber-400">{hud.chainsBroken}</strong>
          </span>
        </div>

        {/* Power-Up Driven Boost Button: visible only when boostCharge > 0 */}
        <div
          aria-hidden={!hasBoost}
          className={`ml-auto touch-none select-none transition-all duration-200 ${
            hasBoost ? 'pointer-events-auto opacity-100 scale-100' : 'pointer-events-none opacity-0 scale-75'
          }`}
          onPointerDown={(e) => {
            if (!hasBoost) return;
            e.stopPropagation();
            e.preventDefault();
            onBoostChange(true);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onBoostChange(false);
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            onBoostChange(false);
          }}
          onPointerLeave={() => onBoostChange(false)}
        >
          <button
            type="button"
            tabIndex={hasBoost ? 0 : -1}
            aria-label="Boost"
            className={`flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 font-pixel text-[10px] shadow-lg transition-colors cursor-pointer ${
              hud.boostActive
                ? 'border-red-400 bg-red-500 text-white'
                : 'border-amber-400 bg-[#161A24]/92 text-amber-400 active:bg-amber-500 active:text-slate-950'
            }`}
          >
            <Zap className="h-4 w-4 mb-0.5" />
            <span>BOOST</span>
            <span className="font-mono-tabular text-[9px] mt-0.5 opacity-90">{hud.boostCharge}</span>
          </button>
        </div>
      </div>
    </div>
  );
});
