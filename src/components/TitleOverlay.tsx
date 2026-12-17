import React, { useEffect, useRef } from 'react';
import { Volume2, VolumeX, Play, ShieldAlert, Link2, Layers } from 'lucide-react';
import { CAR_SPECS } from '../game/tracks';
import { getCarSprite } from '../game/sprites';
import { CarId, Difficulty, EndlessRecords } from '../game/types';

interface TitleOverlayProps {
  selectedCar: CarId;
  selectedDifficulty: Difficulty;
  records: EndlessRecords;
  muted: boolean;
  onSelectCar: (id: CarId) => void;
  onSelectDifficulty: (diff: Difficulty) => void;
  onToggleMute: () => void;
  onStartRace: () => void;
}

const CarSpritePreview: React.FC<{ carId: CarId }> = ({ carId }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const spec = CAR_SPECS[carId];
    const sprite = getCarSprite(carId, {
      primary: spec.primaryColor,
      secondary: spec.secondaryColor,
      stripe: spec.stripeColor,
    });
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, 0, 0, sprite.width, sprite.height, 4, 8, 72, 42);
  }, [carId]);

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
  selectedCar,
  selectedDifficulty,
  records,
  muted,
  onSelectCar,
  onSelectDifficulty,
  onToggleMute,
  onStartRace,
}) => {
  const carOrder: CarId[] = ['ae86', 'rx7', 'rally510'];

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between bg-gradient-to-t from-[#0D0F14]/95 via-[#0D0F14]/82 to-[#0D0F14]/75 p-4 md:p-8 overflow-y-auto">
      {/* Top Bar */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-6 border-b border-slate-700/60 pb-4">
        <div className="flex items-baseline gap-4">
          <h1 className="font-pixel text-2xl md:text-3xl tracking-tight text-amber-400 whitespace-nowrap">
            Apex Drift 94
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

      {/* Main Content */}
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
                  <div className="font-pixel text-xs text-white">Elastic Chain Towing</div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    Drive forward, left, and right using the joystick or keys. Pull your 3 Team A teammates with you—stretch the chain too far and it snaps!
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 rounded-lg border border-slate-700/70 bg-[#161922]/90 p-3.5">
                <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-pixel text-xs text-white">Cross Anywhere &amp; Smash Team B</div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    Cross into Team B&apos;s right lane to ram rivals or slice their chain links, then link back up with Team A to score lap chain bonuses.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 rounded-lg border border-slate-700/70 bg-[#161922]/90 p-3.5">
                <Layers className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-pixel text-xs text-white">Endless 10-Lap Progression</div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    Laps 1–10: Open crossing · Laps 11–20: Center median barriers · Laps 21–30: Cones, roadblocks &amp; oil slicks · Laps 31+: Gauntlet hazards.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Records + Controls */}
          <div className="flex flex-col gap-2 border-t border-slate-700/60 pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-slate-300">
              <span>Best Lap: <strong className="font-mono-tabular text-emerald-400">{records.bestLap || '--'}</strong></span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>High Score: <strong className="font-mono-tabular text-white">{records.bestScore.toLocaleString()}</strong></span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>Most Breaks: <strong className="font-mono-tabular text-amber-400">{records.mostBreaks}</strong></span>
            </div>
            <div className="text-slate-400">
              Joystick / <strong className="font-mono-tabular text-slate-200">W A S D</strong> to steer · <strong className="font-mono-tabular text-slate-200">Shift</strong> for Boost · <strong className="font-mono-tabular text-slate-200">P</strong> to Pause
            </div>
          </div>
        </section>

        {/* Right Column: Machine Select */}
        <section className="lg:col-span-5 flex flex-col justify-between gap-5 rounded-lg border border-slate-700/70 bg-[#161922]/95 p-5">
          <div className="flex flex-col gap-3.5">
            <h2 className="font-pixel text-sm text-slate-200 tracking-wide">02. Select Machine</h2>

            <div className="flex flex-col gap-2.5">
              {carOrder.map((id) => {
                const car = CAR_SPECS[id];
                const isSelected = selectedCar === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectCar(id)}
                    className={`flex items-center gap-4 rounded-md border p-3 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-amber-400 bg-[#212734]'
                        : 'border-slate-700/60 bg-[#12151C] hover:border-slate-500'
                    }`}
                  >
                    <CarSpritePreview carId={id} />
                    <div className="flex-1 min-w-0">
                      <div className="font-pixel text-sm text-white truncate">{car.name}</div>
                      <p className="text-xs text-slate-400 truncate">{car.subtitle}</p>
                      <div className="mt-2 flex flex-col gap-1">
                        <StatRow label="Speed" value={car.stats.speed} />
                        <StatRow label="Pull Power" value={car.stats.pull} />
                        <StatRow label="Handling" value={car.stats.handling} />
                      </div>
                    </div>
                  </button>
                );
              })}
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
