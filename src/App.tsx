import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from './core/engine';
import { Difficulty, GameState, HudSnapshot, MatchConfig, RunSummary, ScoringPolicyId } from './core/types';
import { InputManager } from './input/inputManager';
import { THEME_REGISTRY } from './registries/themes';
import { retroAudio } from './render/audio';
import { CanvasRenderer } from './render/canvasRenderer';
import { VfxManager } from './render/vfx';
import { saveStore } from './storage/saveStore';
import { DebugStats, HudOverlay } from './ui/HudOverlay';
import { PauseModal } from './ui/PauseModal';
import { ResultsModal } from './ui/ResultsModal';
import { TitleOverlay } from './ui/TitleOverlay';

function buildMatchConfig(
  chassisId: string,
  skinId: string,
  themeId: string,
  mapId: string,
  difficulty: Difficulty,
  scoringPolicy: ScoringPolicyId
): MatchConfig {
  return {
    mapId,
    themeId,
    rulesetId: 'chain_sprint',
    enabledPowerUps: ['boost_cell', 'magnet_tow', 'heavy_bumper'],
    ruleOverrides: { difficulty, maxTeamSize: 16, lapRegroupDistance: 410, scoringPolicy },
    teams: [
      {
        teamId: 'A',
        members: [
          { id: 'player', name: 'YOU', controller: 'human', chassisId, skinId, roleId: 'runner' },
          { id: 'teamA_1', name: 'A-2', controller: 'ai', chassisId: 'ae86', skinId: 'ally_sky', roleId: 'blocker' },
          { id: 'teamA_2', name: 'A-3', controller: 'ai', chassisId: 'rx7', skinId: 'ally_cyan', roleId: 'runner' },
          { id: 'teamA_3', name: 'A-4', controller: 'ai', chassisId: 'rally510', skinId: 'baja_amber', roleId: 'retriever' },
        ],
      },
      {
        teamId: 'B',
        members: [
          { id: 'teamB_0', name: 'B-1', controller: 'ai', chassisId: 'rx7', skinId: 'rival_crimson', roleId: 'runner' },
          { id: 'teamB_1', name: 'B-2', controller: 'ai', chassisId: 'ae86', skinId: 'rival_scarlet', roleId: 'retriever' },
          { id: 'teamB_2', name: 'B-3', controller: 'ai', chassisId: 'rally510', skinId: 'rival_orange', roleId: 'blocker' },
          { id: 'teamB_3', name: 'B-4', controller: 'ai', chassisId: 'rx7', skinId: 'rival_hunter', roleId: 'striker' },
        ],
      },
    ],
  };
}

const INITIAL_HUD: HudSnapshot = {
  countdownValue: 3,
  elapsedMs: 0,
  lap: 1,
  stage: 'OPEN',
  stageLabel: 'Open Crossing',
  speedKmh: 0,
  boostCharge: 0,
  boostActive: false,
  teamAChainSize: 4,
  teamATotalSize: 4,
  teamBChainSize: 4,
  teamBTotalSize: 4,
  captivesHeld: 0,
  isHumanCaptive: false,
  maxChainTension: 0,
  playerInEnemyLane: false,
  chainsBroken: 0,
  score: 0,
  activeModifiers: [],
  bannerText: null,
  bannerTone: 'gold',
};

function hasHudChanged(prev: HudSnapshot, next: HudSnapshot): boolean {
  if (
    prev.countdownValue !== next.countdownValue ||
    Math.floor(prev.elapsedMs / 100) !== Math.floor(next.elapsedMs / 100) ||
    prev.lap !== next.lap ||
    prev.stage !== next.stage ||
    prev.speedKmh !== next.speedKmh ||
    prev.boostCharge !== next.boostCharge ||
    prev.boostActive !== next.boostActive ||
    prev.teamAChainSize !== next.teamAChainSize ||
    prev.teamATotalSize !== next.teamATotalSize ||
    prev.teamBChainSize !== next.teamBChainSize ||
    prev.teamBTotalSize !== next.teamBTotalSize ||
    prev.captivesHeld !== next.captivesHeld ||
    prev.isHumanCaptive !== next.isHumanCaptive ||
    Math.round(prev.maxChainTension * 20) !== Math.round(next.maxChainTension * 20) ||
    prev.playerInEnemyLane !== next.playerInEnemyLane ||
    prev.chainsBroken !== next.chainsBroken ||
    prev.score !== next.score ||
    prev.bannerText !== next.bannerText ||
    prev.bannerTone !== next.bannerTone ||
    prev.activeModifiers.length !== next.activeModifiers.length
  ) {
    return true;
  }
  for (let i = 0; i < next.activeModifiers.length; i++) {
    const a = prev.activeModifiers[i];
    const b = next.activeModifiers[i];
    if (a.label !== b.label || Math.round(a.remaining * 10) !== Math.round(b.remaining * 10)) {
      return true;
    }
  }
  return false;
}

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);

  const engineRef = useRef<GameEngine | null>(null);
  const inputRef = useRef<InputManager | null>(null);
  const vfxRef = useRef<VfxManager | null>(null);
  const rendererRef = useRef<CanvasRenderer | null>(null);

  const [saveData, setSaveData] = useState(() => saveStore.loadProgress());
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [debugStats, setDebugStats] = useState<DebugStats | null>(null);
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);

  const saveRef = useRef(saveData);
  saveRef.current = saveData;
  const lastHudRef = useRef<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    retroAudio.setMuted(saveData.muted);
  }, [saveData.muted]);

  const startRace = useCallback(
    (
      chassisId = saveRef.current.selectedChassisId,
      skinId = saveRef.current.selectedSkinId,
      themeId = saveRef.current.selectedThemeId,
      mapId = saveRef.current.selectedMapId,
      difficulty = saveRef.current.selectedDifficulty,
      scoringPolicy = saveRef.current.selectedScoringPolicy
    ) => {
      retroAudio.unlock();
      setRunSummary(null);
      vfxRef.current?.reset();
      engineRef.current?.startMatch(
        buildMatchConfig(chassisId, skinId, themeId, mapId, difficulty, scoringPolicy),
        false
      );
      inputRef.current?.setPointerEnabled(true);
      setGameState('COUNTDOWN');
      if (engineRef.current) {
        const snap = engineRef.current.getHudSnapshot();
        lastHudRef.current = snap;
        setHud(snap);
      }
    },
    []
  );

  const togglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const st = engine.getGameState();
    if (st === 'PLAYING') {
      engine.setGameState('PAUSED');
      inputRef.current?.setPointerEnabled(false);
      setGameState('PAUSED');
    } else if (st === 'PAUSED') {
      engine.setGameState('PLAYING');
      inputRef.current?.setPointerEnabled(true);
      setGameState('PLAYING');
    }
  }, []);

  const toggleMute = useCallback(() => {
    retroAudio.unlock();
    const nextMuted = retroAudio.toggleMute();
    setSaveData((prev) => {
      const updated = { ...prev, muted: nextMuted };
      saveStore.saveProgress(updated);
      return updated;
    });
  }, []);

  const toggleDebug = useCallback(() => {
    setSaveData((prev) => {
      const nextDebug = !prev.showDebug;
      const updated = { ...prev, showDebug: nextDebug };
      saveStore.saveProgress(updated);
      if (nextDebug && engineRef.current && vfxRef.current) {
        setDebugStats({
          fps: 60,
          cars: engineRef.current.getVehicles().length,
          links: engineRef.current.getChainLinks().length,
          particles: vfxRef.current.particles.length,
          trails: vfxRef.current.activeSkidCount,
        });
      }
      return updated;
    });
  }, []);

  const handleBoostChange = useCallback((active: boolean) => {
    inputRef.current?.setTouchBoost(active);
  }, []);

  // Optional F shortcut for toggling debug overlay
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyF' && !e.repeat) {
        toggleDebug();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleDebug]);

  // Resize observer for full-screen orientation-aware canvas (DPR strictly capped at 1.0)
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

  // Initialize modular Engine, EventBus listeners, InputManager, VFX, and CanvasRenderer
  useEffect(() => {
    const initialConfig = buildMatchConfig(
      saveRef.current.selectedChassisId,
      saveRef.current.selectedSkinId,
      saveRef.current.selectedThemeId,
      saveRef.current.selectedMapId,
      saveRef.current.selectedDifficulty,
      saveRef.current.selectedScoringPolicy
    );

    const engine = new GameEngine(initialConfig);
    const inputManager = new InputManager();
    const vfx = new VfxManager();
    const renderer = new CanvasRenderer();

    engineRef.current = engine;
    inputRef.current = inputManager;
    vfxRef.current = vfx;
    rendererRef.current = renderer;

    retroAudio.attachEventListeners();
    vfx.attachEventListeners();

    inputManager.setCallbacks({
      onUserGesture: () => retroAudio.unlock(),
      onPauseToggle: togglePause,
      onMuteToggle: toggleMute,
      onQuickRestart: () => {
        const st = engine.getGameState();
        if (st === 'PLAYING' || st === 'PAUSED' || st === 'GAME_OVER') {
          startRace();
        }
      },
    });

    if (canvasRef.current) {
      inputManager.attach(canvasRef.current);
      ctxRef.current = canvasRef.current.getContext('2d', { alpha: false });
    }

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
    let fpsAccum = 0;
    let fpsFrames = 0;

    const frame = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const inputState = inputManager.getInputState();
      engine.step(dt, inputState);

      const st = engine.getGameState();
      inputManager.setPointerEnabled(st === 'PLAYING' || st === 'COUNTDOWN');

      if (st === 'PLAYING' || st === 'TITLE_MENU') {
        vfx.update(Math.min(dt, 0.05), engine.getVehicles(), engine.getTheme());
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = ctxRef.current ?? canvas.getContext('2d', { alpha: false });
        if (ctx) {
          ctxRef.current = ctx;
          const snapshot = engine.getRenderSnapshot(inputManager.getFloatingJoystickVisual());
          renderer.render(ctx, snapshot, vfx);
        }
      }

      // Throttle React HUD sync to max 10Hz AND only push state when discrete values changed
      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.1) {
        hudSyncAccum = 0;
        const nextHud = engine.getHudSnapshot();
        if (hasHudChanged(lastHudRef.current, nextHud)) {
          lastHudRef.current = nextHud;
          setHud(nextHud);
        }
        setGameState((prev) => (prev !== st ? st : prev));
      }

      // Rolling FPS + entity debug stats updated ~4Hz only when debug readout is enabled
      if (saveRef.current.showDebug) {
        fpsAccum += dt;
        fpsFrames++;
        if (fpsAccum >= 0.25) {
          const fps = Math.round(fpsFrames / Math.max(0.001, fpsAccum));
          fpsAccum = 0;
          fpsFrames = 0;
          setDebugStats({
            fps,
            cars: engine.getVehicles().length,
            links: engine.getChainLinks().length,
            particles: vfx.particles.length,
            trails: vfx.activeSkidCount,
          });
        }
      } else {
        fpsAccum = 0;
        fpsFrames = 0;
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      inputManager.detach();
      vfx.detachEventListeners();
      engine.dispose();
      retroAudio.dispose();
    };
  }, [startRace, toggleMute, togglePause]);

  const endRunAndSave = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setGameState('GAME_OVER');
    inputRef.current?.setPointerEnabled(false);
    const summary = engine.getRunSummary();

    setSaveData((prev) => {
      const isNewBestLap = summary.lapReached > prev.records.bestLap;
      const isNewBestScore = summary.score > prev.records.bestScore;
      const updated = {
        ...prev,
        records: {
          bestLap: isNewBestLap ? summary.lapReached : prev.records.bestLap,
          bestScore: isNewBestScore ? summary.score : prev.records.bestScore,
          mostBreaks: Math.max(prev.records.mostBreaks, summary.chainsBroken),
        },
      };
      saveStore.saveProgress(updated);
      setRunSummary({ ...summary, isNewBestLap, isNewBestScore });
      return updated;
    });
    setGameState('GAME_OVER');
  }, []);

  const backToMenu = useCallback(() => {
    setRunSummary(null);
    vfxRef.current?.reset();
    inputRef.current?.setPointerEnabled(false);
    const cfg = buildMatchConfig(
      saveData.selectedChassisId,
      saveData.selectedSkinId,
      saveData.selectedThemeId,
      saveData.selectedMapId,
      saveData.selectedDifficulty,
      saveData.selectedScoringPolicy
    );
    engineRef.current?.startMatch(cfg, true);
    setGameState('TITLE_MENU');
  }, [
    saveData.selectedChassisId,
    saveData.selectedDifficulty,
    saveData.selectedMapId,
    saveData.selectedScoringPolicy,
    saveData.selectedSkinId,
    saveData.selectedThemeId,
  ]);

  const handleSelectChassis = useCallback((chassisId: string) => {
    setSaveData((prev) => {
      const updated = { ...prev, selectedChassisId: chassisId };
      saveStore.saveProgress(updated);
      if (engineRef.current?.getGameState() === 'TITLE_MENU') {
        engineRef.current.startMatch(
          buildMatchConfig(
            chassisId,
            prev.selectedSkinId,
            prev.selectedThemeId,
            prev.selectedMapId,
            prev.selectedDifficulty,
            prev.selectedScoringPolicy
          ),
          true
        );
      }
      return updated;
    });
  }, []);

  const handleSelectSkin = useCallback((skinId: string) => {
    setSaveData((prev) => {
      const updated = { ...prev, selectedSkinId: skinId };
      saveStore.saveProgress(updated);
      if (engineRef.current?.getGameState() === 'TITLE_MENU') {
        engineRef.current.startMatch(
          buildMatchConfig(
            prev.selectedChassisId,
            skinId,
            prev.selectedThemeId,
            prev.selectedMapId,
            prev.selectedDifficulty,
            prev.selectedScoringPolicy
          ),
          true
        );
      }
      return updated;
    });
  }, []);

  const handleSelectTheme = useCallback((themeId: string) => {
    setSaveData((prev) => {
      const updated = { ...prev, selectedThemeId: themeId };
      saveStore.saveProgress(updated);
      if (engineRef.current?.getGameState() === 'TITLE_MENU') {
        engineRef.current.startMatch(
          buildMatchConfig(
            prev.selectedChassisId,
            prev.selectedSkinId,
            themeId,
            prev.selectedMapId,
            prev.selectedDifficulty,
            prev.selectedScoringPolicy
          ),
          true
        );
      }
      return updated;
    });
  }, []);

  const handleSelectScoringPolicy = useCallback((scoringPolicy: ScoringPolicyId) => {
    setSaveData((prev) => {
      const updated = { ...prev, selectedScoringPolicy: scoringPolicy };
      saveStore.saveProgress(updated);
      if (engineRef.current?.getGameState() === 'TITLE_MENU') {
        engineRef.current.startMatch(
          buildMatchConfig(
            prev.selectedChassisId,
            prev.selectedSkinId,
            prev.selectedThemeId,
            prev.selectedMapId,
            prev.selectedDifficulty,
            scoringPolicy
          ),
          true
        );
      }
      return updated;
    });
  }, []);

  const handleSelectDifficulty = useCallback((difficulty: Difficulty) => {
    setSaveData((prev) => {
      const updated = { ...prev, selectedDifficulty: difficulty };
      saveStore.saveProgress(updated);
      if (engineRef.current?.getGameState() === 'TITLE_MENU') {
        engineRef.current.startMatch(
          buildMatchConfig(
            prev.selectedChassisId,
            prev.selectedSkinId,
            prev.selectedThemeId,
            prev.selectedMapId,
            difficulty,
            prev.selectedScoringPolicy
          ),
          true
        );
      }
      return updated;
    });
  }, []);

  const activeTheme = THEME_REGISTRY[saveData.selectedThemeId] ?? THEME_REGISTRY.classic_asphalt;

  return (
    <div
      ref={containerRef}
      className="relative h-dvh w-screen overflow-hidden"
      style={{ backgroundColor: activeTheme.colors.backdrop }}
    >
      <canvas
        ref={canvasRef}
        className="pixel-canvas block h-full w-full touch-none"
      />

      {gameState === 'TITLE_MENU' && (
        <TitleOverlay
          selectedChassisId={saveData.selectedChassisId}
          selectedSkinId={saveData.selectedSkinId}
          selectedThemeId={saveData.selectedThemeId}
          selectedScoringPolicy={saveData.selectedScoringPolicy}
          selectedDifficulty={saveData.selectedDifficulty}
          records={saveData.records}
          muted={saveData.muted}
          onSelectChassis={handleSelectChassis}
          onSelectSkin={handleSelectSkin}
          onSelectTheme={handleSelectTheme}
          onSelectScoringPolicy={handleSelectScoringPolicy}
          onSelectDifficulty={handleSelectDifficulty}
          onToggleMute={toggleMute}
          onStartRace={() => startRace()}
        />
      )}

      {(gameState === 'COUNTDOWN' || gameState === 'PLAYING' || gameState === 'PAUSED') && (
        <HudOverlay
          hud={hud}
          gameState={gameState}
          muted={saveData.muted}
          showDebug={saveData.showDebug}
          debugStats={debugStats}
          onToggleDebug={toggleDebug}
          onToggleMute={toggleMute}
          onPause={togglePause}
          onQuickRestart={() => startRace()}
          onBoostChange={handleBoostChange}
        />
      )}

      {gameState === 'PAUSED' && (
        <PauseModal
          onResume={togglePause}
          onRestart={() => startRace()}
          onEndRun={endRunAndSave}
          onBackToMenu={backToMenu}
        />
      )}

      {gameState === 'GAME_OVER' && runSummary && (
        <ResultsModal
          summary={runSummary}
          onPlayAgain={() => startRace()}
          onBackToMenu={backToMenu}
        />
      )}
    </div>
  );
}
