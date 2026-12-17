import React from 'react';
import { Play, RotateCcw, Flag, Home } from 'lucide-react';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onEndRun: () => void;
  onBackToMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onRestart,
  onEndRun,
  onBackToMenu,
}) => {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0D0F14]/82 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-lg border border-slate-700 bg-[#161922] p-6 text-center">
        <h2 className="font-pixel text-xl text-white">Paused</h2>
        <p className="mt-1 text-xs text-slate-400">Press P or Esc to resume driving</p>

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={onResume}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-amber-500 px-4 font-pixel text-xs text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Resume</span>
          </button>

          <button
            type="button"
            onClick={onEndRun}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-md border border-emerald-600/70 bg-emerald-950/40 px-4 text-sm font-medium text-emerald-300 hover:border-emerald-400 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Flag className="h-4 w-4" />
            <span>Finish &amp; Save Run</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-md border border-slate-700 bg-[#1F2430] px-4 text-sm font-medium text-slate-100 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Restart Run</span>
          </button>

          <button
            type="button"
            onClick={onBackToMenu}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-md border border-slate-700 bg-transparent px-4 text-sm font-medium text-slate-300 hover:border-slate-500 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Home className="h-4 w-4" />
            <span>Back to Garage</span>
          </button>
        </div>
      </div>
    </div>
  );
};
