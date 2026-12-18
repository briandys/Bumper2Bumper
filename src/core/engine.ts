import { gameEvents } from './eventBus';
import {
  ChainLink,
  FloatingJoystickVisual,
  GameState,
  HudSnapshot,
  InputState,
  MatchConfig,
  RenderSnapshot,
  RulesetPlugin,
  RunSummary,
  SimulationState,
  VehicleEntity,
} from './types';
import { MAP_REGISTRY } from '../registries/maps';
import { MODE_REGISTRY } from '../registries/rulesets';
import { THEME_REGISTRY } from '../registries/themes';
import { computeAiInput } from '../systems/aiController';
import { checkChainSlicing, updateChainsSystem } from '../systems/chains';
import { computeEffectiveStats, updateModifiersSystem } from '../systems/modifiers';
import { resolveVehicleCollisions, updateVehiclePhysics } from '../systems/physics';
import { retroAudio } from '../render/audio';

const FIXED_DT = 1 / 60;

export class GameEngine {
  private state: SimulationState;
  private ruleset: RulesetPlugin;
  private viewWidth = 480;
  private viewHeight = 270;
  private camY = -180;
  private lastCountdownInt = 4;
  private accumulator = 0;
  private unsubBanner: (() => void) | null = null;

  constructor(initialConfig: MatchConfig) {
    this.ruleset = MODE_REGISTRY[initialConfig.rulesetId] ?? Object.values(MODE_REGISTRY)[0];
    this.state = this.createSimulationState(initialConfig, true);
    this.attachBannerListener();
  }

  private attachBannerListener(): void {
    this.unsubBanner?.();
    this.unsubBanner = gameEvents.on('BANNER_MESSAGE', (e) => {
      this.state.bannerText = e.text;
      this.state.bannerTone = e.tone;
      this.state.bannerTimer = e.duration ?? 1.4;
    });
  }

  private createSimulationState(config: MatchConfig, attractMode: boolean): SimulationState {
    const map = MAP_REGISTRY[config.mapId] ?? Object.values(MAP_REGISTRY)[0];
    const theme = THEME_REGISTRY[config.themeId] ?? THEME_REGISTRY.classic_asphalt;
    const vehicles: VehicleEntity[] = [];

    for (const team of config.teams) {
      const lane = map.teamLanes[team.teamId] ?? { minX: -150, maxX: 150, centerX: 0 };
      const slotCoords = [
        { x: lane.centerX, y: -60 },
        { x: lane.centerX - 42, y: -28 },
        { x: lane.centerX + 42, y: -28 },
        { x: lane.centerX, y: 4 },
      ];

      team.members.forEach((member, idx) => {
        const pos = slotCoords[idx % slotCoords.length];
        const v: VehicleEntity = {
          id: member.id,
          teamId: team.teamId,
          controller: member.controller,
          chassisId: member.chassisId,
          skinId: member.skinId,
          roleId: member.roleId,
          name: member.name,
          x: pos.x,
          y: pos.y,
          vx: 0,
          vy: 0,
          visualTilt: 0,
          boostCharge: 0,
          boostActiveTimer: 0,
          stunTimer: 0,
          slickTimer: 0,
          chainLockTimer: 0,
          hitFlashTimer: 0,
          capturedByTeamId: null,
          captureImmunityTimer: 0,
          towSpeedMult: 1.0,
          towAccelMult: 1.0,
          lap: 1,
          chainedCount: team.members.length,
          isFullyChained: team.members.length > 1,
          chainsBroken: 0,
          score: 0,
          modifiers: [],
          effectiveStats: {
            baseSpeed: 248,
            accel: 265,
            lateralSpeed: 230,
            pullPower: 1.08,
            towWeight: 1.0,
            bumpForceMultiply: 1,
            shielded: false,
          },
          aiTargetX: pos.x,
          aiRoleTimer: 4 + idx,
        };
        v.effectiveStats = computeEffectiveStats(v);
        vehicles.push(v);
      });
    }

    return {
      config,
      map,
      theme,
      vehicles,
      chainLinks: [],
      activeChainPairs: new Set<string>(),
      collectedPadIds: new Set<string>(),
      spawnedStrayIds: new Set<string>(),
      awardedLapGates: new Set<string>(),
      warnedIncompleteLaps: new Set<number>(),
      lastApproachLapGate: 0,
      lastApproachStep: 0,
      lastApproachTimeMs: 0,
      teamScoreByTeam: { A: 0, B: 0 },
      elapsedMs: 0,
      countdownTimer: 3.0,
      gameState: attractMode ? 'TITLE_MENU' : 'COUNTDOWN',
      attractMode,
      highestHumanLap: 1,
      prevHumanTeamChain: 4,
      bannerText: null,
      bannerTone: 'gold',
      bannerTimer: 0,
    };
  }

  public startMatch(config: MatchConfig, attractMode = false): void {
    this.ruleset = MODE_REGISTRY[config.rulesetId] ?? Object.values(MODE_REGISTRY)[0];
    this.state = this.createSimulationState(config, attractMode);
    this.lastCountdownInt = 4;
    this.accumulator = 0;
    // Frame upward above the bottom 30% control zone
    this.camY = -60 - this.viewHeight * 0.45;

    updateChainsSystem(this.state, 0);
    this.ruleset.onMatchStart(this.state);
  }

  public setViewportSize(screenW: number, screenH: number): { width: number; height: number } {
    const safeW = Math.max(200, screenW);
    const safeH = Math.max(200, screenH);
    const aspect = safeW / safeH;

    if (aspect < 1) {
      this.viewWidth = 388;
      this.viewHeight = Math.max(388, Math.round(this.viewWidth / aspect));
    } else {
      this.viewHeight = 320;
      this.viewWidth = Math.max(388, Math.round(this.viewHeight * aspect));
    }
    return { width: this.viewWidth, height: this.viewHeight };
  }

  public getGameState(): GameState {
    return this.state.gameState;
  }

  public setGameState(next: GameState): void {
    this.state.gameState = next;
    if (next !== 'PLAYING') {
      retroAudio.silenceContinuous();
    }
  }

  public getVehicles(): readonly VehicleEntity[] {
    return this.state.vehicles;
  }

  public getChainLinks(): readonly ChainLink[] {
    return this.state.chainLinks;
  }

  public getTheme() {
    return this.state.theme;
  }

  public step(frameDt: number, humanInput: InputState): void {
    const clampedFrameDt = Math.min(frameDt, 0.08);
    this.accumulator += clampedFrameDt;

    while (this.accumulator >= FIXED_DT) {
      this.fixedUpdate(FIXED_DT, humanInput);
      this.accumulator -= FIXED_DT;
    }
  }

  private fixedUpdate(dt: number, humanInput: InputState): void {
    if (this.state.gameState === 'PAUSED' || this.state.gameState === 'GAME_OVER') {
      retroAudio.updateContinuous(0, false, false);
      return;
    }

    if (this.state.bannerTimer > 0) {
      this.state.bannerTimer = Math.max(0, this.state.bannerTimer - dt);
      if (this.state.bannerTimer === 0) this.state.bannerText = null;
    }

    if (this.state.gameState === 'COUNTDOWN') {
      this.state.countdownTimer -= dt;
      const currentInt = Math.ceil(this.state.countdownTimer);
      if (currentInt !== this.lastCountdownInt && currentInt >= 1 && currentInt <= 3) {
        this.lastCountdownInt = currentInt;
        gameEvents.emit('COUNTDOWN_TICK', { value: currentInt });
      }
      if (this.state.countdownTimer <= 0) {
        this.state.gameState = 'PLAYING';
        gameEvents.emit('COUNTDOWN_TICK', { value: 0 });
      }
      retroAudio.updateContinuous(0.15, false, true);
      this.updateCamera(dt);
      return;
    }

    if (this.state.gameState === 'PLAYING') {
      this.state.elapsedMs += dt * 1000;
    }

    updateModifiersSystem(this.state, dt);

    for (const vehicle of this.state.vehicles) {
      const inp =
        vehicle.controller === 'human' && !this.state.attractMode
          ? humanInput
          : computeAiInput(this.state, vehicle, dt);
      updateVehiclePhysics(this.state, vehicle, inp, dt);
    }

    updateChainsSystem(this.state, dt);
    resolveVehicleCollisions(this.state, this.ruleset);
    checkChainSlicing(this.state);
    this.ruleset.onTick(this.state, dt);

    const winCheck = this.ruleset.checkWinCondition(this.state);
    if (winCheck?.finished) {
      this.state.gameState = 'GAME_OVER';
      retroAudio.silenceContinuous();
    }

    const human = this.state.vehicles.find((v) => v.controller === 'human');
    if (human && !this.state.attractMode && this.state.gameState === 'PLAYING') {
      const spdRatio = Math.abs(human.vy) / Math.max(1, human.effectiveStats.baseSpeed);
      retroAudio.updateContinuous(spdRatio, Math.abs(human.vx) > 95 || human.slickTimer > 0, true);
    } else {
      retroAudio.updateContinuous(0, false, false);
    }

    this.updateCamera(dt);
  }

  private updateCamera(dt: number): void {
    const focus = this.state.vehicles.find((v) => v.controller === 'human') ?? this.state.vehicles[0];
    if (!focus) return;
    // Frame player at ~45% from top so car and trailing chain sit cleanly above the bottom 30% control zone
    const targetCamY = focus.y - this.viewHeight * 0.45;
    this.camY += (targetCamY - this.camY) * Math.min(1, dt * 11);
  }

  public getRenderSnapshot(floatingJoystick: FloatingJoystickVisual): RenderSnapshot {
    return {
      gameState: this.state.gameState,
      viewWidth: this.viewWidth,
      viewHeight: this.viewHeight,
      camY: this.camY,
      elapsedMs: this.state.elapsedMs,
      map: this.state.map,
      theme: this.state.theme,
      enabledPowerUps: this.state.config.enabledPowerUps,
      collectedPadIds: this.state.collectedPadIds,
      vehicles: this.state.vehicles,
      chainLinks: this.state.chainLinks,
      floatingJoystick,
    };
  }

  public getHudSnapshot(): HudSnapshot {
    const vehicles = this.state.vehicles;
    let human = vehicles[0];
    let teamATotal = 0;
    let teamAChain = 0;
    let teamBTotal = 0;
    let teamBChain = 0;
    let captivesHeld = 0;

    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (v.controller === 'human') human = v;
      if (v.teamId === 'A') {
        teamATotal++;
        if (v.capturedByTeamId === null && v.chainedCount > teamAChain) teamAChain = v.chainedCount;
      } else if (v.teamId === 'B') {
        teamBTotal++;
        if (v.capturedByTeamId === null && v.chainedCount > teamBChain) teamBChain = v.chainedCount;
      }
      if (v.capturedByTeamId === 'A') captivesHeld++;
    }

    const stage = this.state.map.getStageForLap(this.state.highestHumanLap);
    let maxChainTension = 0;
    for (let i = 0; i < this.state.chainLinks.length; i++) {
      const link = this.state.chainLinks[i];
      if (link.teamId === human.teamId && link.tension > maxChainTension) {
        maxChainTension = link.tension;
      }
    }

    return {
      countdownValue: Math.max(0, Math.ceil(this.state.countdownTimer)),
      elapsedMs: this.state.elapsedMs,
      lap: this.state.highestHumanLap,
      stage,
      stageLabel: this.state.map.getStageLabel(stage),
      speedKmh: Math.round(Math.abs(human.vy) * 0.72),
      boostCharge: Math.round(human.boostCharge),
      boostActive: human.boostActiveTimer > 0,
      teamAChainSize: teamAChain,
      teamATotalSize: teamATotal,
      teamBChainSize: teamBChain,
      teamBTotalSize: teamBTotal,
      captivesHeld,
      isHumanCaptive: human.capturedByTeamId !== null,
      maxChainTension,
      playerInEnemyLane: human.x > 0,
      chainsBroken: human.chainsBroken,
      score: Math.round(human.score),
      activeModifiers: human.modifiers.map((m) => ({
        label: m.label,
        color: m.color,
        remaining: m.remaining,
      })),
      bannerText: this.state.bannerText,
      bannerTone: this.state.bannerTone,
    };
  }

  public getRunSummary(): RunSummary {
    const human = this.state.vehicles.find((v) => v.controller === 'human') ?? this.state.vehicles[0];
    return {
      lapReached: this.state.highestHumanLap,
      elapsedMs: this.state.elapsedMs,
      chainsBroken: human.chainsBroken,
      score: Math.round(human.score),
      isNewBestLap: false,
      isNewBestScore: false,
    };
  }

  public dispose(): void {
    this.unsubBanner?.();
    this.unsubBanner = null;
  }
}
