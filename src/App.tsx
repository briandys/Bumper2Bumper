import { useCallback, useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { PauseModal } from './components/PauseModal';
import { ResultsModal } from './components/ResultsModal';
import { TitleOverlay } from './components/TitleOverlay';
import { retroAudio } from './game/audio';
import { DriftGameEngine, InputState } from './game/engine';
import { CarId, Difficulty, EndlessRecords, GameState, HudSnapshot, RunSummary } from './game/types';

const STORAGE_KEY = 'apex_drift_94_endless_v1';

const DEFAULT_RECORDS: EndlessRecords = {
  bestLap: 0,
  bestScore: 0,
  mostBreaks: 0,
};

function loadRecords(): EndlessRecords {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_RECORDS;
    const parsed = JSON.parse(raw) as Partial<EndlessRecords>;
    return { ...DEFAULT_RECORDS, ...parsed };
  } catch {
    return DEFAULT_RECORDS;
  }
}

function saveRecords(records: EndlessRecords): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

const INITIAL_HUD: HudSnapshot = {
  countdownValue: 3,
  elapsedMs: 0,
  lap: 1,
  stage: 'OPEN',
  stageLabel: 'Open Crossing',
  speedKmh: 0,
  boostEnergy: 60,
  boostActive: false,
  teamAChainSize: 4,
  teamBChainSize: 4,
  maxChainTension: 0,
  playerInEnemyLane: false,
  chainsBroken: 0,
  score: 0,
  bannerText: null,
  bannerTone: 'gold',
};

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<DriftGameEngine | null>(null);

  // Combined joystick + keyboard input state
  const joyRef = useRef({ x: 0, y: 0, boost: false });
  const keyRef = useRef({ up: false, down: false, left: false, right: false, boost: false });

  const [selectedCar, setSelectedCar] = useState<CarId>('ae86');
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>('NORMAL');
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [records, setRecords] = useState<EndlessRecords>(() => loadRecords());
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [muted, setMuted] = useState(false);

  const selectionRef = useRef({ car: selectedCar, difficulty: selectedDifficulty });
  selectionRef.current = { car: selectedCar, difficulty: selectedDifficulty };

  // Keep canvas resolution synced 100% full-screen to portrait/landscape orientation
  useEffect(() => {
    const syncSize = () => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      const engine = engineRef.current;
      if (!container || !canvas || !engine) return;
      const { width, height } = engine.setViewportSize(container.clientWidth, container.clientHeight);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    };

    const ro = new ResizeObserver(syncSize);
    if (containerRef.current) ro.observe(containerRef.current);
    window.addEventListener('orientationchange', syncSize);
    syncSize();

    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', syncSize);
    };
  }, []);

  // Game loop
  useEffect(() => {
    const engine = new DriftGameEngine();
    engineRef.current = engine;

    if (containerRef.current && canvasRef.current) {
      const { width, height } = engine.setViewportSize(
        containerRef.current.clientWidth,
        containerRef.current.clientHeight
      );
      canvasRef.current.width = width;
      canvasRef.current.height = height;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const frame = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const k = keyRef.current;
      const j = joyRef.current;
      const keyX = (k.right ? 1 : 0) - (k.left ? 1 : 0);
      const keyY = (k.down ? 1 : 0) - (k.up ? 1 : 0);

      const mergedInput: InputState = {
        joyX: Math.abs(j.x) > 0.05 ? j.x : keyX,
        joyY: Math.abs(j.y) > 0.05 ? j.y : keyY,
        boost: j.boost || k.boost,
      };

      engine.update(dt, mergedInput);

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          engine.render(ctx);
        }
      }

      const engineState = engine.getGameState();
      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.05) {
        hudSyncAccum = 0;
        setHud(engine.getHudSnapshot());
        setGameState((prev) => (prev !== engineState ? engineState : prev));
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      retroAudio.dispose();
    };
  }, []);

  const startRace = useCallback(
    (car = selectedCar, difficulty = selectedDifficulty) => {
      retroAudio.unlock();
      setRunSummary(null);
      engineRef.current?.setupSession(car, difficulty, false);
      setGameState('COUNTDOWN');
      setHud(engineRef.current ? engineRef.current.getHudSnapshot() : INITIAL_HUD);
    },
    [selectedCar, selectedDifficulty]
  );

  const endRunAndSave = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setGameState('GAME_OVER');
    const summary = engine.getRunSummary();

    setRecords((prev) => {
      const isNewBestLap = summary.lapReached > prev.bestLap;
      const isNewBestScore = summary.score > prev.bestScore;
      const updated: EndlessRecords = {
        bestLap: isNewBestLap ? summary.lapReached : prev.bestLap,
        bestScore: isNewBestScore ? summary.score : prev.bestScore,
        mostBreaks: Math.max(prev.mostBreaks, summary.chainsBroken),
      };
      saveRecords(updated);
      setRunSummary({ ...summary, isNewBestLap, isNewBestScore });
      return updated;
    });
    setGameState('GAME_OVER');
  }, []);

  const backToMenu = useCallback(() => {
    setRunSummary(null);
    engineRef.current?.setupSession(selectedCar, selectedDifficulty, true);
    setGameState('TITLE_MENU');
  }, [selectedCar, selectedDifficulty]);

  const togglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const state = engine.getGameState();
    if (state === 'PLAYING') {
      engine.setGameState('PAUSED');
      setGameState('PAUSED');
    } else if (state === 'PAUSED') {
      engine.setGameState('PLAYING');
      setGameState('PLAYING');
    }
  }, []);

  const toggleMute = useCallback(() => {
    retroAudio.unlock();
    setMuted(retroAudio.toggleMute());
  }, []);

  const handleSelectCar = useCallback(
    (id: CarId) => {
      setSelectedCar(id);
      if (engineRef.current?.getGameState() === 'TITLE_MENU') {
        engineRef.current.setupSession(id, selectedDifficulty, true);
      }
    },
    [selectedDifficulty]
  );

  const handleSelectDifficulty = useCallback(
    (diff: Difficulty) => {
      setSelectedDifficulty(diff);
      if (engineRef.current?.getGameState() === 'TITLE_MENU') {
        engineRef.current.setupSession(selectedCar, diff, true);
      }
    },
    [selectedCar]
  );

  useEffect(() => {
    const updateKey = (code: string, down: boolean) => {
      const k = keyRef.current;
      if (code === 'ArrowUp' || code === 'KeyW') k.up = down;
      if (code === 'ArrowDown' || code === 'KeyS') k.down = down;
      if (code === 'ArrowLeft' || code === 'KeyA') k.left = down;
      if (code === 'ArrowRight' || code === 'KeyD') k.right = down;
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Space' || code === 'KeyX') {
        k.boost = down;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        if (e.code === 'KeyP' || e.code === 'Escape') {
          togglePause();
        } else if (e.code === 'KeyM') {
          toggleMute();
        } else if (e.code === 'KeyR') {
          const st = engineRef.current?.getGameState();
          if (st === 'PLAYING' || st === 'PAUSED' || st === 'GAME_OVER') {
            startRace(selectionRef.current.car, selectionRef.current.difficulty);
          }
        }
      }
      updateKey(e.code, true);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      updateKey(e.code, false);
    };

    const onBlur = () => {
      keyRef.current = { up: false, down: false, left: false, right: false, boost: false };
      joyRef.current = { x: 0, y: 0, boost: false };
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [startRace, toggleMute, togglePause]);

  const handleJoystickChange = useCallback((x: number, y: number) => {
    retroAudio.unlock();
    joyRef.current.x = x;
    joyRef.current.y = y;
  }, []);

  const handleBoostChange = useCallback((active: boolean) => {
    retroAudio.unlock();
    joyRef.current.boost = active;
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative h-dvh w-screen bg-[#193725] overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        className="pixel-canvas block h-full w-full"
      />

      {gameState === 'TITLE_MENU' && (
        <TitleOverlay
          selectedCar={selectedCar}
          selectedDifficulty={selectedDifficulty}
          records={records}
          muted={muted}
          onSelectCar={handleSelectCar}
          onSelectDifficulty={handleSelectDifficulty}
          onToggleMute={toggleMute}
          onStartRace={() => startRace(selectedCar, selectedDifficulty)}
        />
      )}

      {(gameState === 'COUNTDOWN' || gameState === 'PLAYING' || gameState === 'PAUSED') && (
        <HudOverlay
          hud={hud}
          gameState={gameState}
          muted={muted}
          onToggleMute={toggleMute}
          onPause={togglePause}
          onQuickRestart={() => startRace(selectedCar, selectedDifficulty)}
          onJoystickChange={handleJoystickChange}
          onBoostChange={handleBoostChange}
        />
      )}

      {gameState === 'PAUSED' && (
        <PauseModal
          onResume={togglePause}
          onRestart={() => startRace(selectedCar, selectedDifficulty)}
          onEndRun={endRunAndSave}
          onBackToMenu={backToMenu}
        />
      )}

      {gameState === 'GAME_OVER' && runSummary && (
        <ResultsModal
          summary={runSummary}
          onPlayAgain={() => startRace(selectedCar, selectedDifficulty)}
          onBackToMenu={backToMenu}
        />
      )}
    </div>
  );
}
