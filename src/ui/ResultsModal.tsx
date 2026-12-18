import React from 'react';
import { RotateCcw, Home } from 'lucide-react';
import { RunSummary } from '../core/types';
import { formatTimeMs } from './format';

interface ResultsModalProps {
  summary: RunSummary;
  onPlayAgain: () => void;
  onBackToMenu: () => void;
}

export const ResultsModal: React.FC<ResultsModalProps> = ({
  summary,
  onPlayAgain,
  onBackToMenu,
}) => {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0D0F14]/85 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-lg border border-slate-700 bg-[#161922] p-6">
        <div className="flex items-baseline justify-between gap-4 border-b border-slate-700/70 pb-4">
          <div>
            <h2 className="font-pixel text-xl text-amber-400">Run Summary</h2>
            <p className="mt-1 text-xs text-slate-400">Bumper2Bumper · Endless Chain Sprint</p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs text-slate-400">Time</div>
            <div className="font-mono-tabular text-base font-bold text-white">
              {formatTimeMs(summary.elapsedMs)}
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-4 border-b border-slate-700/70 pb-5">
          <div>
            <div className="text-xs text-slate-400">Lap Reached</div>
            <div className="mt-1 font-pixel text-lg text-white">{summary.lapReached}</div>
            {summary.isNewBestLap && (
              <div className="mt-0.5 text-xs font-medium text-emerald-400">New Best Lap</div>
            )}
          </div>

          <div>
            <div className="text-xs text-slate-400">Chains Broken</div>
            <div className="mt-1 font-mono-tabular text-base font-bold text-amber-400">
              {summary.chainsBroken}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400">Score</div>
            <div className="mt-1 font-mono-tabular text-base font-bold text-white">
              {summary.score.toLocaleString()}
            </div>
            {summary.isNewBestScore && (
              <div className="mt-0.5 text-xs font-medium text-emerald-400">New High Score</div>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-md bg-amber-500 px-5 font-pixel text-xs text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Play Again</span>
          </button>

          <button
            type="button"
            onClick={onBackToMenu}
            className="flex h-11 items-center justify-center gap-2 rounded-md border border-slate-700 bg-[#1F2430] px-5 text-sm font-medium text-slate-200 hover:border-slate-500 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Home className="h-4 w-4" />
            <span>Back to Garage</span>
          </button>
        </div>
      </div>
    </div>
  );
};
