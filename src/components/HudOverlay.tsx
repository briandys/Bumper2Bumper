import React from 'react';
import { Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { formatTimeMs } from '../game/format';
import { GameState, HudSnapshot } from '../game/types';
import { JoystickControl } from './JoystickControl';

interface HudOverlayProps {
  hud: HudSnapshot;
  gameState: GameState;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onQuickRestart: () => void;
  onJoystickChange: (x: number, y: number) => void;
  onBoostChange: (active: boolean) => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  gameState,
  muted,
  onToggleMute,
  onPause,
  onQuickRestart,
  onJoystickChange,
  onBoostChange,
}) => {
  const bannerColorClass =
    hud.bannerTone === 'red'
      ? 'border-red-500/75 text-red-400'
      : hud.bannerTone === 'blue'
      ? 'border-blue-400/75 text-blue-300'
      : 'border-amber-400/75 text-amber-400';

  const nextMilestone = Math.ceil(hud.lap / 10) * 10;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Unobtrusive Telemetry Strip */}
      <div className="flex items-start justify-between gap-2">
        {/* Left: Lap, Stage, Team Chains */}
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
            <span className={`font-pixel text-xs sm:text-sm ${hud.teamAChainSize === 4 ? 'text-amber-400' : 'text-white'}`}>
              {hud.teamAChainSize}/4
            </span>
          </div>

          <div className="flex items-baseline gap-1.5">
            <span className="text-[11px] font-medium text-red-400">Team B</span>
            <span className="font-pixel text-xs sm:text-sm text-slate-200">{hud.teamBChainSize}/4</span>
          </div>

          <div className="hidden sm:flex items-baseline gap-1.5">
            <span className="text-[11px] text-slate-400">Score</span>
            <span className="font-mono-tabular text-xs sm:text-sm font-bold text-white">
              {hud.score.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Right: Speed, Tension/Boost, Controls */}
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

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">Boost</span>
              <div className="h-2.5 w-16 overflow-hidden bg-slate-800 border border-slate-700">
                <div
                  className={`h-full transition-all duration-75 ${
                    hud.boostActive ? 'bg-red-500' : hud.boostEnergy >= 25 ? 'bg-amber-400' : 'bg-slate-500'
                  }`}
                  style={{ width: `${hud.boostEnergy}%` }}
                />
              </div>
            </div>

            <div className="flex items-baseline gap-1">
              <span className="font-mono-tabular text-sm font-bold text-white">{hud.speedKmh}</span>
              <span className="text-xs text-slate-400">km/h</span>
            </div>

            <span className="font-mono-tabular text-xs text-slate-400">{formatTimeMs(hud.elapsedMs)}</span>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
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

      {/* Center Countdown / Live Event Banner */}
      <div className="flex flex-col items-center justify-center gap-2">
        {gameState === 'COUNTDOWN' && (
          <div className="rounded-md border border-amber-400/70 bg-[#111318]/92 px-8 py-4 text-center">
            <div className="font-pixel text-4xl md:text-5xl text-amber-400">
              {hud.countdownValue > 0 ? hud.countdownValue : 'GO!'}
            </div>
          </div>
        )}

        {gameState === 'PLAYING' && hud.bannerText && (
          <div className={`rounded-md border bg-[#111318]/88 px-4 py-1.5 font-pixel text-xs sm:text-sm ${bannerColorClass}`}>
            {hud.bannerText}
          </div>
        )}
      </div>

      {/* Bottom Row: Virtual Joystick + Status Hint */}
      <div className="flex items-end justify-between gap-4">
        <div className="hidden md:flex flex-col gap-1 rounded border border-slate-700/60 bg-[#111318]/82 px-3 py-2 text-xs text-slate-300">
          <span>
            {hud.playerInEnemyLane ? (
              <strong className="text-amber-400">In Team B Lane — Break Their Chain!</strong>
            ) : hud.maxChainTension > 0.72 ? (
              <strong className="text-red-400">High Chain Tension — Ease Throttle!</strong>
            ) : (
              <span>Drag Joystick or W A S D · Shift: Boost</span>
            )}
          </span>
          <span className="text-[11px] text-slate-400">
            Stage: {hud.stageLabel} · Breaks: <strong className="font-mono-tabular text-amber-400">{hud.chainsBroken}</strong>
          </span>
        </div>

        <div className="ml-auto">
          <JoystickControl
            boostEnergy={hud.boostEnergy}
            boostActive={hud.boostActive}
            onJoystickChange={onJoystickChange}
            onBoostChange={onBoostChange}
          />
        </div>
      </div>
    </div>
  );
};
