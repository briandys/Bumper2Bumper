import React, { useRef, useState } from 'react';
import { Zap } from 'lucide-react';

interface JoystickControlProps {
  boostEnergy: number;
  boostActive: boolean;
  onJoystickChange: (x: number, y: number) => void;
  onBoostChange: (active: boolean) => void;
}

const OUTER_RADIUS = 56;
const KNOB_RADIUS = 23;
const MAX_TRAVEL = OUTER_RADIUS - KNOB_RADIUS + 6;

export const JoystickControl: React.FC<JoystickControlProps> = ({
  boostEnergy,
  boostActive,
  onJoystickChange,
  onBoostChange,
}) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [engaged, setEngaged] = useState(false);

  const updateFromClientPoint = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist > MAX_TRAVEL) {
      const scale = MAX_TRAVEL / dist;
      dx *= scale;
      dy *= scale;
    }

    setKnobOffset({ x: dx, y: dy });
    onJoystickChange(dx / MAX_TRAVEL, dy / MAX_TRAVEL);
  };

  const resetStick = () => {
    activePointerId.current = null;
    setEngaged(false);
    setKnobOffset({ x: 0, y: 0 });
    onJoystickChange(0, 0);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (activePointerId.current !== null) return;
    activePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setEngaged(true);
    updateFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    updateFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    resetStick();
  };

  const canBoost = boostEnergy >= 25;

  return (
    <div className="pointer-events-auto flex items-end gap-4 select-none touch-none">
      {/* Outer Big Circle + Inner Direction Knob */}
      <div
        ref={baseRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        aria-label="Direction Joystick"
        role="application"
        className={`relative flex items-center justify-center rounded-full border-2 transition-colors cursor-grab active:cursor-grabbing ${
          engaged
            ? 'border-amber-400/90 bg-[#111318]/85'
            : 'border-slate-500/70 bg-[#111318]/72'
        }`}
        style={{ width: OUTER_RADIUS * 2, height: OUTER_RADIUS * 2 }}
      >
        {/* Subtle cardinal direction markers */}
        <span className="pointer-events-none absolute top-1.5 font-pixel text-[9px] text-slate-400">▲</span>
        <span className="pointer-events-none absolute left-2 font-pixel text-[9px] text-slate-500">◀</span>
        <span className="pointer-events-none absolute right-2 font-pixel text-[9px] text-slate-500">▶</span>
        <span className="pointer-events-none absolute bottom-1.5 font-pixel text-[8px] text-slate-500">▼</span>

        {/* Inner Circle Knob */}
        <div
          className={`pointer-events-none rounded-full border-2 shadow-md transition-colors ${
            engaged
              ? 'border-amber-200 bg-amber-400'
              : 'border-slate-300 bg-slate-200/90'
          }`}
          style={{
            width: KNOB_RADIUS * 2,
            height: KNOB_RADIUS * 2,
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
        />
      </div>

      {/* Boost Button */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          onBoostChange(true);
        }}
        onPointerUp={() => onBoostChange(false)}
        onPointerLeave={() => onBoostChange(false)}
        onPointerCancel={() => onBoostChange(false)}
        aria-label="Boost"
        className={`flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 font-pixel text-[9px] transition-colors cursor-pointer ${
          boostActive
            ? 'border-red-400 bg-red-500 text-white'
            : canBoost
            ? 'border-amber-400 bg-[#161A24]/90 text-amber-400 active:bg-amber-500 active:text-slate-950'
            : 'border-slate-600/60 bg-[#111318]/75 text-slate-500'
        }`}
      >
        <Zap className="h-4 w-4 mb-0.5" />
        <span>BOOST</span>
      </button>
    </div>
  );
};
