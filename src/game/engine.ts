import { retroAudio } from './audio';
import { getCarSprite } from './sprites';
import {
  CAR_SPECS,
  HIGHWAY_LEFT_X,
  HIGHWAY_RIGHT_X,
  LAP_LENGTH,
  TEAM_A_ALLY_PALETTES,
  TEAM_B_RIVAL_PALETTES,
  getActiveMediansAround,
  getActiveObstaclesAround,
  getStageForLap,
  getStageLabel,
} from './tracks';
import {
  CarId,
  CarState,
  ChainLink,
  Difficulty,
  GameState,
  HudSnapshot,
  Particle,
  RunSummary,
  SkidMark,
  TeamId,
} from './types';

const CHAIN_JOIN_DIST = 66;
const CHAIN_REST_DIST = 38;
const CHAIN_SNAP_DIST = 108;
const UP_ANGLE = -Math.PI / 2;

export interface InputState {
  joyX: number; // -1 (left) to +1 (right)
  joyY: number; // -1 (forward/up) to +1 (brake/down)
  boost: boolean;
}

function pointToSegmentDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

export class DriftGameEngine {
  private viewWidth = 480;
  private viewHeight = 270;

  private playerCarId: CarId = 'ae86';
  private difficulty: Difficulty = 'NORMAL';
  private gameState: GameState = 'TITLE_MENU';

  private cars: CarState[] = [];
  private chainLinks: ChainLink[] = [];
  private activePairs = new Set<string>();
  private skidMarks: SkidMark[] = [];
  private particles: Particle[] = [];

  private camY = -190;
  private shakeTimer = 0;
  private shakeIntensity = 0;

  private countdownTimer = 3.0;
  private lastCountdownInt = 4;
  private elapsedMs = 0;

  private highestPlayerLap = 1;
  private prevTeamAChain = 4;
  private bannerText: string | null = null;
  private bannerTone: 'gold' | 'red' | 'blue' = 'gold';
  private bannerTimer = 0;

  constructor() {
    this.setupSession('ae86', 'NORMAL', true);
  }

  public setViewportSize(screenW: number, screenH: number): { width: number; height: number } {
    const safeW = Math.max(200, screenW);
    const safeH = Math.max(200, screenH);
    const aspect = safeW / safeH;

    if (aspect < 1) {
      // Portrait phone: fit entire highway width + subtle shoulders, tall vertical look-ahead
      this.viewWidth = 380;
      this.viewHeight = Math.max(380, Math.round(this.viewWidth / aspect));
    } else {
      // Landscape phone / desktop: crisp pixel height, expand horizontal roadside scenery to fill 100% width
      this.viewHeight = 276;
      this.viewWidth = Math.max(380, Math.round(this.viewHeight * aspect));
    }
    return { width: this.viewWidth, height: this.viewHeight };
  }

  public getGameState(): GameState {
    return this.gameState;
  }

  public setGameState(state: GameState): void {
    this.gameState = state;
    if (state !== 'PLAYING') {
      retroAudio.silenceContinuous();
    }
  }

  public setupSession(carId: CarId, difficulty: Difficulty, attractMode = false): void {
    this.playerCarId = carId;
    this.difficulty = difficulty;
    this.cars = [];
    this.chainLinks = [];
    this.activePairs.clear();
    this.skidMarks = [];
    this.particles = [];
    this.countdownTimer = 3.0;
    this.lastCountdownInt = 4;
    this.elapsedMs = 0;
    this.highestPlayerLap = 1;
    this.prevTeamAChain = 4;
    this.bannerText = null;
    this.bannerTimer = 0;
    this.shakeTimer = 0;

    const spec = CAR_SPECS[carId];

    // Team A (Left Lane: x in [-160, -16]) — Player + 3 AI Teammates
    const teamASlots = [
      { x: -86, y: -60, isPlayer: true, role: 'PLAYER' as const },
      { x: -124, y: -32, isPlayer: false, role: 'ESCORT' as const },
      { x: -48, y: -32, isPlayer: false, role: 'ESCORT' as const },
      { x: -86, y: -4, isPlayer: false, role: 'ESCORT' as const },
    ];

    teamASlots.forEach((slot, idx) => {
      if (slot.isPlayer) {
        this.cars.push({
          id: 'player',
          specId: carId,
          team: 'A',
          name: 'YOU',
          isPlayer: true,
          role: 'PLAYER',
          x: slot.x,
          y: slot.y,
          vx: 0,
          vy: 0,
          visualTilt: 0,
          boostEnergy: 60,
          boostActiveTimer: 0,
          stunTimer: 0,
          slickTimer: 0,
          chainLockTimer: 0,
          hitFlashTimer: 0,
          lap: 1,
          chainedCount: 4,
          isFullyChained: true,
          chainsBroken: 0,
          score: 0,
          aiTargetX: slot.x,
          aiRoleTimer: 0,
          colorOverride: {
            primary: spec.primaryColor,
            secondary: spec.secondaryColor,
            stripe: spec.stripeColor,
          },
        });
      } else {
        const pal = TEAM_A_ALLY_PALETTES[(idx - 1) % TEAM_A_ALLY_PALETTES.length];
        this.cars.push({
          id: `teamA_${idx}`,
          specId: pal.specId,
          team: 'A',
          name: pal.name,
          isPlayer: false,
          role: 'ESCORT',
          x: slot.x,
          y: slot.y,
          vx: 0,
          vy: 0,
          visualTilt: 0,
          boostEnergy: 50,
          boostActiveTimer: 0,
          stunTimer: 0,
          slickTimer: 0,
          chainLockTimer: 0,
          hitFlashTimer: 0,
          lap: 1,
          chainedCount: 4,
          isFullyChained: true,
          chainsBroken: 0,
          score: 0,
          aiTargetX: slot.x,
          aiRoleTimer: 0,
          colorOverride: {
            primary: pal.primary,
            secondary: pal.secondary,
            stripe: pal.stripe,
          },
        });
      }
    });

    // Team B (Right Lane: x in [+16, +160]) — 3 Runners + 1 Hunter
    const teamBSlots = [
      { x: 86, y: -60 },
      { x: 48, y: -32 },
      { x: 124, y: -32 },
      { x: 86, y: -4 },
    ];

    teamBSlots.forEach((slot, idx) => {
      const pal = TEAM_B_RIVAL_PALETTES[idx % TEAM_B_RIVAL_PALETTES.length];
      this.cars.push({
        id: `teamB_${idx}`,
        specId: pal.specId,
        team: 'B',
        name: pal.name,
        isPlayer: false,
        role: idx === 3 ? 'HUNTER' : 'RUNNER',
        x: slot.x,
        y: slot.y,
        vx: 0,
        vy: 0,
        visualTilt: 0,
        boostEnergy: 50,
        boostActiveTimer: 0,
        stunTimer: 0,
        slickTimer: 0,
        chainLockTimer: 0,
        hitFlashTimer: 0,
        lap: 1,
        chainedCount: 4,
        isFullyChained: true,
        chainsBroken: 0,
        score: 0,
        aiTargetX: slot.x,
        aiRoleTimer: 4 + idx,
        colorOverride: {
          primary: pal.primary,
          secondary: pal.secondary,
          stripe: pal.stripe,
        },
      });
    });

    this.recomputeAndApplyElasticChains(0, false);
    this.camY = -60 - this.viewHeight * 0.7;
    this.gameState = attractMode ? 'TITLE_MENU' : 'COUNTDOWN';
  }

  public getPlayerCar(): CarState | undefined {
    return this.cars.find((c) => c.isPlayer);
  }

  public getRunSummary(): RunSummary {
    const player = this.getPlayerCar()!;
    return {
      lapReached: this.highestPlayerLap,
      elapsedMs: this.elapsedMs,
      chainsBroken: player.chainsBroken,
      score: Math.round(player.score),
      isNewBestLap: false,
      isNewBestScore: false,
    };
  }

  private setBanner(text: string, tone: 'gold' | 'red' | 'blue', duration = 1.5): void {
    this.bannerText = text;
    this.bannerTone = tone;
    this.bannerTimer = duration;
  }

  private spawnParticles(x: number, y: number, count: number, color: string, spreadSpeed: number): void {
    if (this.particles.length > 200) return;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = Math.random() * spreadSpeed;
      const life = 0.22 + Math.random() * 0.28;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: Math.random() > 0.5 ? 3 : 2,
        life,
        maxLife: life,
        color,
      });
    }
  }

  public update(dt: number, input: InputState): void {
    const clampedDt = Math.min(dt, 0.05);

    if (this.gameState === 'PAUSED' || this.gameState === 'GAME_OVER') {
      retroAudio.updateContinuous(0, false, false, false);
      return;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - clampedDt);
      if (this.bannerTimer === 0) this.bannerText = null;
    }
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - clampedDt);
    }

    if (this.gameState === 'COUNTDOWN') {
      this.countdownTimer -= clampedDt;
      const currentInt = Math.ceil(this.countdownTimer);
      if (currentInt !== this.lastCountdownInt && currentInt >= 1 && currentInt <= 3) {
        this.lastCountdownInt = currentInt;
        retroAudio.playCountdownBeep(false);
      }
      if (this.countdownTimer <= 0) {
        this.gameState = 'PLAYING';
        retroAudio.playCountdownBeep(true);
        this.setBanner('LAPS 1-10 · OPEN CROSSING!', 'gold', 1.6);
      }
      retroAudio.updateContinuous(0.15, false, false, true);
      this.updateCamera(clampedDt);
      return;
    }

    const isAttract = this.gameState === 'TITLE_MENU';

    if (this.gameState === 'PLAYING') {
      this.elapsedMs += clampedDt * 1000;
    }

    // 1. Update each car (no turning: forward, left, right)
    for (const car of this.cars) {
      const carInput = car.isPlayer && !isAttract ? input : this.computeAiInput(car, clampedDt, isAttract);
      this.updateCarPhysics(car, carInput, clampedDt, !isAttract);
    }

    // 2. Elastic Chain Spring Pull & Snap Checks!
    this.recomputeAndApplyElasticChains(clampedDt, !isAttract);

    // 3. Car-to-car collisions + chain-slice breaks
    this.resolveCarCollisions(!isAttract);
    this.checkChainSliceBreaks(!isAttract);

    // 4. Update particles & skid marks
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * clampedDt;
      p.y += p.vy * clampedDt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.life -= clampedDt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    if (this.skidMarks.length > 750) {
      this.skidMarks.splice(0, this.skidMarks.length - 750);
    }

    // 5. Lap & Stage progression check for player
    const player = this.getPlayerCar();
    if (player && !isAttract) {
      const newLap = Math.max(1, Math.floor(-player.y / LAP_LENGTH) + 1);
      if (newLap > this.highestPlayerLap) {
        this.highestPlayerLap = newLap;
        player.lap = newLap;
        const lapBonus = 150 * player.chainedCount;
        player.score += lapBonus;

        const prevStage = getStageForLap(newLap - 1);
        const nextStage = getStageForLap(newLap);
        if (nextStage !== prevStage) {
          retroAudio.playLapChime(true);
          this.setBanner(`LAP ${newLap} · ${getStageLabel(nextStage).toUpperCase()}!`, 'gold', 2.2);
        } else {
          retroAudio.playLapChime(false);
          this.setBanner(`LAP ${newLap} · +${lapBonus} PTS`, 'blue', 1.2);
        }
      }
    }

    // Engine & tire screech audio
    if (player && !isAttract && this.gameState === 'PLAYING') {
      const spec = CAR_SPECS[player.specId];
      const forwardSpd = Math.abs(player.vy);
      retroAudio.updateContinuous(forwardSpd / spec.topSpeed, Math.abs(player.vx) > 95 || player.slickTimer > 0, false, true);
    } else {
      retroAudio.updateContinuous(0, false, false, false);
    }

    this.updateCamera(clampedDt);
  }

  private computeAiInput(car: CarState, dt: number, isAttract: boolean): InputState {
    const teamMates = this.cars.filter((c) => c.team === car.team);
    const enemies = this.cars.filter((c) => c.team !== car.team);
    const player = this.getPlayerCar()!;

    const homeMinX = car.team === 'A' ? -152 : 24;
    const homeMaxX = car.team === 'A' ? -24 : 152;
    const homeCenterX = car.team === 'A' ? -86 : 86;

    let targetX = car.aiTargetX;
    let targetSpeed = 195;

    // Obstacle / Median avoidance ahead
    const obstacles = getActiveObstaclesAround(car.y);
    const medians = getActiveMediansAround(car.y);

    car.aiRoleTimer -= dt;
    let hunting = false;

    if (car.role === 'HUNTER' || (isAttract && car.isPlayer)) {
      const enemyChainCount = Math.max(...enemies.map((e) => e.chainedCount));
      const avgEnemyY = enemies.reduce((s, e) => s + e.y, 0) / enemies.length;
      const vDist = Math.abs(car.y - avgEnemyY);
      const cycle = this.difficulty === 'INTENSE' ? 5.5 : 8.5;

      if ((enemyChainCount >= 3 || isAttract) && vDist < 220 && (car.aiRoleTimer < 0 || Math.abs(car.x - homeCenterX) > 75)) {
        if (car.aiRoleTimer < -4.2) {
          car.aiRoleTimer = cycle;
        } else {
          hunting = true;
          const victim = enemies.reduce((best, e) => (Math.abs(e.y - car.y) < Math.abs(best.y - car.y) ? e : best));
          targetX = victim.x;
          targetSpeed = victim.y < car.y - 15 ? 245 : 185;
        }
      }
    }

    if (!hunting) {
      const myIdx = teamMates.findIndex((c) => c.id === car.id);
      const offsets = [-40, 40, 0, -20];
      targetX = Math.max(homeMinX, Math.min(homeMaxX, homeCenterX + offsets[myIdx % 4]));

      if (car.team === 'A' && !isAttract) {
        // Teammates pace around player so player can pull them & chain up easily
        const playerInHome = player.x < 10;
        const anchorY = playerInHome ? player.y : player.y + 20;
        const slotOffsets = [0, 28, 28, 54];
        const desiredY = anchorY + slotOffsets[myIdx % 4];
        const dy = car.y - desiredY; // positive = behind desiredY

        if (dy > 52) targetSpeed = 246;
        else if (dy > 16) targetSpeed = 222;
        else if (dy < -40) targetSpeed = 148;
        else if (dy < -12) targetSpeed = 178;
        else targetSpeed = 198;
      } else {
        // Team B stays near player's vertical band so there is constant interaction across the center line!
        const avgBY = teamMates.reduce((s, m) => s + m.y, 0) / teamMates.length;
        const leadRefY = isAttract ? avgBY : Math.min(avgBY, player.y + 140);
        const targetBY = isAttract ? avgBY : player.y + (this.difficulty === 'INTENSE' ? -25 : 15);
        const slotOffsets = [-24, 0, 24, 42];
        const desiredY = (isAttract ? leadRefY : targetBY) + slotOffsets[myIdx % 4];
        const dy = car.y - desiredY;

        if (dy > 45) targetSpeed = 244;
        else if (dy > 15) targetSpeed = 216;
        else if (dy < -45) targetSpeed = 154;
        else targetSpeed = 194;
      }
    }

    // Dodge solid obstacles in front of this AI car
    for (const obs of obstacles) {
      if (obs.kind === 'slick') continue;
      if (obs.y < car.y && obs.y > car.y - 120) {
        if (Math.abs(obs.x - car.x) < obs.width / 2 + 16) {
          targetX = car.x < obs.x ? obs.x - obs.width / 2 - 22 : obs.x + obs.width / 2 + 22;
        }
      }
    }

    // If trying to cross x=0 while a solid median is blocking ahead, delay cross until gap
    if ((car.x < -16 && targetX > 16) || (car.x > 16 && targetX < -16)) {
      const blocked = medians.some((m) => car.y - 35 <= m.yEnd && car.y + 15 >= m.yStart);
      if (blocked) {
        targetX = car.x < 0 ? -40 : 40;
      }
    }

    targetX = Math.max(HIGHWAY_LEFT_X + 14, Math.min(HIGHWAY_RIGHT_X - 14, targetX));
    const dx = targetX - car.x;
    const joyX = Math.max(-1, Math.min(1, dx / 28));
    const forwardSpd = -car.vy;
    const joyY = forwardSpd < targetSpeed ? -0.9 : forwardSpd > targetSpeed + 28 ? 0.45 : -0.35;

    return {
      joyX,
      joyY,
      boost: car.boostEnergy > 65 && hunting,
    };
  }

  private updateCarPhysics(car: CarState, input: InputState, dt: number, recordStats: boolean): void {
    const spec = CAR_SPECS[car.specId];

    if (car.stunTimer > 0) car.stunTimer = Math.max(0, car.stunTimer - dt);
    if (car.slickTimer > 0) car.slickTimer = Math.max(0, car.slickTimer - dt);
    if (car.chainLockTimer > 0) car.chainLockTimer = Math.max(0, car.chainLockTimer - dt);
    if (car.hitFlashTimer > 0) car.hitFlashTimer = Math.max(0, car.hitFlashTimer - dt);

    // Boost activation
    if (input.boost && car.boostEnergy >= 25 && car.boostActiveTimer <= 0 && car.stunTimer <= 0) {
      car.boostActiveTimer = 1.05;
      car.boostEnergy = Math.max(0, car.boostEnergy - 25);
      if (car.isPlayer && recordStats) {
        retroAudio.playBoost();
      }
    }
    if (car.boostActiveTimer > 0) {
      car.boostActiveTimer = Math.max(0, car.boostActiveTimer - dt);
    }

    const chainBonus = car.isFullyChained ? 1.12 : 1.0;
    const stunMult = car.stunTimer > 0 ? 0.54 : 1.0;
    const boostMult = car.boostActiveTimer > 0 ? spec.boostPower : 1.0;
    const maxForward = spec.topSpeed * chainBonus * stunMult * boostMult;

    // Pure Forward (-Y) and Left/Right (±X) physics — NO turning!
    const mag = Math.hypot(input.joyX, input.joyY);
    let throttle = 0;
    let braking = false;

    if (input.joyY < -0.05) {
      throttle = Math.min(1, -input.joyY);
    } else if (input.joyY > 0.25) {
      braking = true;
    } else if (mag > 0.15) {
      // Steering sideways keeps natural forward cruise momentum
      throttle = 0.62;
    }

    if (car.boostActiveTimer > 0) {
      throttle = Math.max(throttle, 1.0);
    }

    let forwardSpeed = -car.vy;
    if (braking) {
      forwardSpeed -= spec.accel * 1.35 * dt;
      if (forwardSpeed < 25) forwardSpeed = 25;
    } else if (throttle > 0) {
      forwardSpeed += spec.accel * throttle * (car.boostActiveTimer > 0 ? 1.45 : 1.0) * stunMult * dt;
    } else {
      forwardSpeed *= Math.pow(0.42, dt);
    }

    if (forwardSpeed > maxForward) {
      forwardSpeed -= (forwardSpeed - maxForward) * Math.min(1, dt * 4.5);
    }
    car.vy = -Math.max(0, forwardSpeed);

    // Lateral strafing (Left/Right)
    const slickFactor = car.slickTimer > 0 ? 1.32 : 1.0;
    const targetVx = input.joyX * spec.lateralSpeed * slickFactor * stunMult;
    const latResponse = car.slickTimer > 0 ? 3.2 : 11.5;
    car.vx += (targetVx - car.vx) * Math.min(1, dt * latResponse);

    // Subtle visual bank angle (purely cosmetic lean, car always faces UP)
    const targetTilt = Math.max(-0.26, Math.min(0.26, car.vx / 480));
    car.visualTilt += (targetTilt - car.visualTilt) * Math.min(1, dt * 12);

    const prevX = car.x;
    const prevY = car.y;

    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.lap = Math.max(1, Math.floor(-car.y / LAP_LENGTH) + 1);

    // Boost recharge & lateral drift score
    if (Math.abs(car.vx) > 90 && forwardSpeed > 80) {
      car.boostEnergy = Math.min(100, car.boostEnergy + 18 * dt);
      if (recordStats && car.isPlayer) {
        car.score += 45 * dt;
      }
      // Tire skid marks & smoke
      this.skidMarks.push(
        { x1: prevX - 5, y1: prevY + 6, x2: car.x - 5, y2: car.y + 6, color: 'rgba(12,14,18,0.45)' },
        { x1: prevX + 5, y1: prevY + 6, x2: car.x + 5, y2: car.y + 6, color: 'rgba(12,14,18,0.45)' }
      );
      if (Math.random() < 0.55) {
        this.spawnParticles(car.x, car.y + 8, 1, '#CBD5E1', 16);
      }
    } else {
      car.boostEnergy = Math.min(100, car.boostEnergy + 5.5 * dt);
    }

    if (car.boostActiveTimer > 0 && Math.random() < 0.85) {
      this.spawnParticles(car.x, car.y + 11, 1, Math.random() > 0.4 ? '#F59E0B' : '#EF4444', 28);
    }
    if (car.stunTimer > 0 && Math.random() < 0.45) {
      this.spawnParticles(car.x, car.y, 1, '#94A3B8', 20);
    }

    // Outer Left / Right Highway Guardrails
    const carRadius = 9;
    if (car.x < HIGHWAY_LEFT_X + carRadius) {
      car.x = HIGHWAY_LEFT_X + carRadius;
      if (car.vx < 0) car.vx = -car.vx * 0.4;
      if (car.isPlayer && recordStats && Math.abs(car.vx) > 35) retroAudio.playBump();
    } else if (car.x > HIGHWAY_RIGHT_X - carRadius) {
      car.x = HIGHWAY_RIGHT_X - carRadius;
      if (car.vx > 0) car.vx = -car.vx * 0.4;
      if (car.isPlayer && recordStats && Math.abs(car.vx) > 35) retroAudio.playBump();
    }

    // Middle Island Barriers (only active from Lap 11 onward!)
    const medians = getActiveMediansAround(car.y);
    const mHalf = 14 + carRadius;
    for (const seg of medians) {
      if (car.y >= seg.yStart - 6 && car.y <= seg.yEnd + 6 && Math.abs(car.x) < mHalf) {
        const dSide = mHalf - Math.abs(car.x);
        const dBot = Math.abs(car.y - (seg.yEnd + 6));
        if (dBot < dSide && car.y > seg.yEnd - 4) {
          car.y = seg.yEnd + 7;
          car.vy = Math.max(-45, car.vy * 0.4);
        } else {
          const sign = car.x >= 0 ? 1 : -1;
          car.x = sign * mHalf;
          car.vx = sign * Math.abs(car.vx) * 0.45;
        }
        if (car.isPlayer && recordStats) {
          retroAudio.playBump();
          this.shakeTimer = 0.1;
          this.shakeIntensity = 2;
        }
        this.spawnParticles(car.x, car.y, 4, '#FDE047', 50);
      }
    }

    // Road Obstacles (active from Lap 21 onward!)
    const obstacles = getActiveObstaclesAround(car.y);
    for (const obs of obstacles) {
      const halfW = obs.width / 2 + carRadius;
      const halfH = obs.height / 2 + 8;
      if (Math.abs(car.x - obs.x) < halfW && Math.abs(car.y - obs.y) < halfH) {
        if (obs.kind === 'slick') {
          if (car.slickTimer <= 0.2) {
            car.slickTimer = 1.25;
            this.spawnParticles(car.x, car.y, 5, '#475569', 35);
          }
        } else if (obs.kind === 'cones') {
          if (car.hitFlashTimer <= 0) {
            car.vy *= 0.78;
            car.hitFlashTimer = 0.25;
            this.spawnParticles(obs.x, obs.y, 6, '#F97316', 75);
            if (car.isPlayer && recordStats) retroAudio.playBump();
          }
        } else {
          // Solid concrete roadblock
          const pushX = car.x >= obs.x ? 1 : -1;
          if (car.y > obs.y) {
            car.y = obs.y + halfH + 2;
            car.vy = -55;
          } else {
            car.x = obs.x + pushX * (halfW + 2);
          }
          if (car.stunTimer <= 0) {
            car.stunTimer = 0.7;
            car.hitFlashTimer = 0.5;
            this.spawnParticles(car.x, car.y, 8, '#FACC15', 70);
            if (car.isPlayer && recordStats) {
              retroAudio.playBump();
              this.shakeTimer = 0.16;
              this.shakeIntensity = 3;
            }
          }
        }
      }
    }
  }

  private recomputeAndApplyElasticChains(dt: number, announceAudio: boolean): void {
    this.chainLinks = [];
    const nextActivePairs = new Set<string>();

    for (const team of ['A', 'B'] as TeamId[]) {
      const members = this.cars.filter((c) => c.team === team);
      for (const m of members) {
        m.chainedCount = 1;
        m.isFullyChained = false;
      }

      const eligible = members.filter((c) => c.chainLockTimer <= 0 && c.stunTimer <= 0);
      const visited = new Set<string>();

      for (const startCar of eligible) {
        if (visited.has(startCar.id)) continue;
        const cluster: CarState[] = [];
        const queue: CarState[] = [startCar];
        visited.add(startCar.id);

        while (queue.length > 0) {
          const curr = queue.shift()!;
          cluster.push(curr);
          for (const cand of eligible) {
            if (visited.has(cand.id)) continue;
            const d = Math.hypot(cand.x - curr.x, cand.y - curr.y);
            const pairKey = [curr.id, cand.id].sort().join('|');
            const wasLinked = this.activePairs.has(pairKey);
            const threshold = wasLinked ? CHAIN_SNAP_DIST : CHAIN_JOIN_DIST;
            if (d <= threshold) {
              visited.add(cand.id);
              queue.push(cand);
            }
          }
        }

        const isFull = cluster.length === 4;
        for (const c of cluster) {
          c.chainedCount = cluster.length;
          c.isFullyChained = isFull;
        }

        if (cluster.length >= 2) {
          // Order front (smallest Y) to back (largest Y)
          cluster.sort((u, v) => u.y - v.y);

          for (let k = 0; k < cluster.length - 1; k++) {
            const front = cluster[k];
            const back = cluster[k + 1];
            const dx = back.x - front.x;
            const dy = back.y - front.y;
            const dist = Math.hypot(dx, dy) || 1;
            const pairKey = [front.id, back.id].sort().join('|');

            // Check if elastic overstretched past SNAP_DIST!
            if (dist >= CHAIN_SNAP_DIST - 2 && dt > 0) {
              front.chainLockTimer = 1.4;
              back.chainLockTimer = 1.4;
              this.spawnParticles((front.x + back.x) / 2, (front.y + back.y) / 2, 10, '#F87171', 75);
              if (announceAudio && team === 'A') {
                retroAudio.playChainBreak();
                this.setBanner('CHAIN SNAPPED! OVERSTRETCHED', 'red', 1.4);
              }
              continue;
            }

            nextActivePairs.add(pairKey);
            const tension = Math.max(0, Math.min(1, (dist - CHAIN_REST_DIST) / (CHAIN_SNAP_DIST - CHAIN_REST_DIST)));

            // Apply elastic spring pulling force (front pulls back depending on front's pullPower!)
            if (dt > 0 && dist > CHAIN_REST_DIST) {
              const nx = dx / dist;
              const ny = dy / dist;
              const stretch = dist - CHAIN_REST_DIST;
              const frontSpec = CAR_SPECS[front.specId];
              const springK = 5.4;

              // Pull trailing teammate toward front car
              const pullAccel = stretch * springK * frontSpec.pullPower;
              back.vx -= nx * pullAccel * dt;
              back.vy -= ny * pullAccel * dt;

              // Elastic counter-tension on front car (stronger pullPower feels lighter!)
              const dragAccel = (stretch * springK * 0.32) / frontSpec.pullPower;
              front.vx += nx * dragAccel * dt;
              front.vy += ny * dragAccel * dt;
            }

            this.chainLinks.push({
              team,
              aId: front.id,
              bId: back.id,
              ax: front.x,
              ay: front.y,
              bx: back.x,
              by: back.y,
              dist,
              tension,
              fullChain: isFull,
            });
          }
        }
      }
    }

    this.activePairs = nextActivePairs;

    const teamAChain = Math.max(...this.cars.filter((c) => c.team === 'A').map((c) => c.chainedCount));
    if (announceAudio && teamAChain === 4 && this.prevTeamAChain < 4) {
      retroAudio.playChainLink(true);
      this.setBanner('4/4 CHAIN LOCKED! +SPEED', 'blue', 1.2);
    }
    this.prevTeamAChain = teamAChain;
  }

  private resolveCarCollisions(recordStats: boolean): void {
    const minDist = 17;
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const a = this.cars[i];
        const b = this.cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);

        if (dist > 0 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;

          if (velAlongNormal < 0) {
            const isOpposite = a.team !== b.team;
            const bounce = isOpposite ? 1.15 : 0.65;
            const impulse = -bounce * velAlongNormal;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;

            if (isOpposite && Math.abs(velAlongNormal) > 28) {
              this.triggerChainBreakOnImpact(a, b, recordStats);
            }
          }
        }
      }
    }
  }

  private triggerChainBreakOnImpact(a: CarState, b: CarState, recordStats: boolean): void {
    const aInvading = a.team === 'A' ? a.x > 0 : a.x < 0;
    const bInvading = b.team === 'A' ? b.x > 0 : b.x < 0;
    const aSpeed = Math.hypot(a.vx, a.vy) + (a.boostActiveTimer > 0 ? 70 : 0);
    const bSpeed = Math.hypot(b.vx, b.vy) + (b.boostActiveTimer > 0 ? 70 : 0);

    let attacker = a;
    let victim = b;
    if (bInvading && !aInvading) {
      attacker = b;
      victim = a;
    } else if (aInvading === bInvading && bSpeed > aSpeed) {
      attacker = b;
      victim = a;
    }

    if (victim.chainLockTimer > 0 && victim.stunTimer > 0) return;

    const wasChained = victim.chainedCount > 1;
    victim.stunTimer = 1.1;
    victim.chainLockTimer = 2.4;
    victim.hitFlashTimer = 0.6;
    victim.vx += Math.sign(victim.x - attacker.x || 1) * 95;

    this.spawnParticles(victim.x, victim.y, 10, '#FACC15', 85);

    if (recordStats) {
      if (attacker.isPlayer) {
        attacker.boostEnergy = Math.min(100, attacker.boostEnergy + 30);
        if (wasChained) {
          attacker.chainsBroken += 1;
          attacker.score += 200;
        }
        retroAudio.playChainBreak();
        this.shakeTimer = 0.16;
        this.shakeIntensity = 3;
        this.setBanner(wasChained ? 'ENEMY CHAIN BROKEN! +200' : 'RIVAL KNOCKED WIDE!', 'gold', 1.3);
      } else if (victim.team === 'A' && wasChained) {
        retroAudio.playChainBreak();
        this.shakeTimer = 0.15;
        this.shakeIntensity = 2.5;
        this.setBanner('TEAM A CHAIN BROKEN!', 'red', 1.3);
      }
    }
  }

  private checkChainSliceBreaks(recordStats: boolean): void {
    for (const link of this.chainLinks) {
      for (const car of this.cars) {
        if (car.team === link.team || car.stunTimer > 0) continue;
        const d = pointToSegmentDist(car.x, car.y, link.ax, link.ay, link.bx, link.by);
        if (d < 13) {
          let brokeAny = false;
          for (const target of this.cars) {
            if (target.id === link.aId || target.id === link.bId) {
              if (target.chainLockTimer <= 0) {
                target.chainLockTimer = 2.4;
                target.stunTimer = 0.85;
                target.hitFlashTimer = 0.55;
                target.vx += (target.x >= car.x ? 1 : -1) * 80;
                brokeAny = true;
              }
            }
          }
          if (brokeAny) {
            this.spawnParticles(car.x, car.y, 12, '#F59E0B', 90);
            if (recordStats) {
              if (car.isPlayer) {
                car.chainsBroken += 1;
                car.score += 250;
                car.boostEnergy = Math.min(100, car.boostEnergy + 35);
                retroAudio.playChainBreak();
                this.shakeTimer = 0.18;
                this.shakeIntensity = 3;
                this.setBanner('CHAIN SLICED! +250', 'gold', 1.4);
              } else if (link.team === 'A') {
                retroAudio.playChainBreak();
                this.setBanner('TEAM A CHAIN SLICED!', 'red', 1.4);
              }
            }
          }
        }
      }
    }
  }

  private updateCamera(dt: number): void {
    const player = this.getPlayerCar() ?? this.cars[0];
    if (!player) return;
    const targetCamY = player.y - this.viewHeight * 0.7;
    this.camY += (targetCamY - this.camY) * Math.min(1, dt * 11);
  }

  public getHudSnapshot(): HudSnapshot {
    const player = this.getPlayerCar() ?? this.cars[0];
    const teamA = this.cars.filter((c) => c.team === 'A');
    const teamB = this.cars.filter((c) => c.team === 'B');
    const stage = getStageForLap(this.highestPlayerLap);

    const teamATensions = this.chainLinks.filter((l) => l.team === 'A').map((l) => l.tension);
    const maxChainTension = teamATensions.length > 0 ? Math.max(...teamATensions) : 0;

    return {
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      elapsedMs: this.elapsedMs,
      lap: this.highestPlayerLap,
      stage,
      stageLabel: getStageLabel(stage),
      speedKmh: Math.round(Math.abs(player.vy) * 0.72),
      boostEnergy: Math.round(player.boostEnergy),
      boostActive: player.boostActiveTimer > 0,
      teamAChainSize: Math.max(...teamA.map((c) => c.chainedCount)),
      teamBChainSize: Math.max(...teamB.map((c) => c.chainedCount)),
      maxChainTension,
      playerInEnemyLane: player.x > 0,
      chainsBroken: player.chainsBroken,
      score: Math.round(player.score),
      bannerText: this.bannerText,
      bannerTone: this.bannerTone,
    };
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.imageSmoothingEnabled = false;

    let sx = Math.round(-this.viewWidth / 2);
    let sy = Math.round(this.camY);

    if (this.shakeTimer > 0) {
      sx += Math.round((Math.random() - 0.5) * this.shakeIntensity * 2);
      sy += Math.round((Math.random() - 0.5) * this.shakeIntensity * 2);
    }

    // 1. Grass shoulders edge-to-edge
    ctx.fillStyle = '#193725';
    ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

    ctx.save();
    ctx.translate(-sx, -sy);

    const viewTop = sy - 40;
    const viewBot = sy + this.viewHeight + 40;

    // 2. Highway Asphalt & Guardrails
    const roadW = HIGHWAY_RIGHT_X - HIGHWAY_LEFT_X;
    ctx.fillStyle = '#475569';
    ctx.fillRect(HIGHWAY_LEFT_X - 6, viewTop, 6, viewBot - viewTop);
    ctx.fillRect(HIGHWAY_RIGHT_X, viewTop, 6, viewBot - viewTop);

    ctx.fillStyle = '#252932';
    ctx.fillRect(HIGHWAY_LEFT_X, viewTop, roadW, viewBot - viewTop);

    // Subtle team lane edge tints
    ctx.fillStyle = 'rgba(59, 130, 246, 0.14)';
    ctx.fillRect(HIGHWAY_LEFT_X, viewTop, 6, viewBot - viewTop);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
    ctx.fillRect(HIGHWAY_RIGHT_X - 6, viewTop, 6, viewBot - viewTop);

    // 3. Scrolling Lane Markers, Curbs & Roadside Trees
    const firstTick = Math.floor(viewTop / 40) * 40;
    for (let y = firstTick; y <= viewBot; y += 40) {
      if (Math.abs(y) % 120 === 0) {
        this.drawRoadsideTree(ctx, HIGHWAY_LEFT_X - 28, y);
        this.drawRoadsideTree(ctx, HIGHWAY_RIGHT_X + 28, y + 40);
      }

      const curbColor = Math.abs(Math.floor(y / 40)) % 2 === 0 ? '#DC2626' : '#E2E8F0';
      ctx.fillStyle = curbColor;
      ctx.fillRect(HIGHWAY_LEFT_X - 3, y, 3, 24);
      ctx.fillRect(HIGHWAY_RIGHT_X, y, 3, 24);

      // Center lane dashes inside Team A & Team B lanes
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(-86, y, 2, 18);
      ctx.fillRect(86, y, 2, 18);

      // Open center line dashed yellow divider (always crossable!)
      ctx.fillStyle = 'rgba(250, 204, 21, 0.45)';
      ctx.fillRect(-2, y + 6, 4, 20);
    }

    // 4. Lap Gate Lines (every LAP_LENGTH upward)
    const minLapGate = Math.max(1, Math.floor(-viewBot / LAP_LENGTH));
    const maxLapGate = Math.max(1, Math.floor(-viewTop / LAP_LENGTH) + 1);
    for (let l = minLapGate; l <= maxLapGate; l++) {
      const gateY = -l * LAP_LENGTH;
      if (gateY >= viewTop && gateY <= viewBot) {
        const cell = 8;
        for (let x = HIGHWAY_LEFT_X; x < HIGHWAY_RIGHT_X; x += cell) {
          const isWhite = Math.floor((x - HIGHWAY_LEFT_X) / cell) % 2 === 0;
          ctx.fillStyle = isWhite ? 'rgba(248,250,252,0.55)' : 'rgba(15,23,42,0.55)';
          ctx.fillRect(x, gateY - 4, cell, 6);
        }
        ctx.fillStyle = '#F59E0B';
        ctx.font = 'bold 10px monospace';
        ctx.fillText(`LAP ${l + 1}`, HIGHWAY_LEFT_X + 12, gateY - 10);
      }
    }

    // 5. Median Island Barriers (Laps 11+)
    const medians = getActiveMediansAround(sy + this.viewHeight / 2);
    for (const seg of medians) {
      if (seg.yEnd < viewTop || seg.yStart > viewBot) continue;
      const h = seg.yEnd - seg.yStart;
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-16, seg.yStart - 2, 32, h + 4);
      ctx.fillStyle = '#475569';
      ctx.fillRect(-14, seg.yStart, 28, h);
      ctx.fillStyle = '#1E3A2F';
      ctx.fillRect(-9, seg.yStart + 6, 18, Math.max(0, h - 12));
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(-14, seg.yStart, 28, 6);
      ctx.fillRect(-14, seg.yEnd - 6, 28, 6);
    }

    // 6. Road Obstacles (Laps 21+)
    const obstacles = getActiveObstaclesAround(sy + this.viewHeight / 2);
    for (const obs of obstacles) {
      if (obs.y < viewTop - 30 || obs.y > viewBot + 30) continue;
      const ox = Math.round(obs.x - obs.width / 2);
      const oy = Math.round(obs.y - obs.height / 2);
      if (obs.kind === 'slick') {
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(ox, oy, obs.width, obs.height);
        ctx.fillStyle = '#334155';
        ctx.fillRect(ox + 4, oy + 4, obs.width - 10, obs.height - 10);
      } else if (obs.kind === 'cones') {
        for (let cx = ox + 2; cx < ox + obs.width - 4; cx += 9) {
          ctx.fillStyle = '#F97316';
          ctx.fillRect(cx, oy + 2, 6, 8);
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(cx + 1, oy + 4, 4, 2);
        }
      } else {
        // Concrete hazard roadblock
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(ox - 1, oy - 1, obs.width + 2, obs.height + 2);
        ctx.fillStyle = '#EAB308';
        ctx.fillRect(ox, oy, obs.width, obs.height);
        ctx.fillStyle = '#1E293B';
        for (let sxOff = 4; sxOff < obs.width - 4; sxOff += 10) {
          ctx.fillRect(ox + sxOff, oy, 5, obs.height);
        }
      }
    }

    // 7. Skid Marks
    for (const s of this.skidMarks) {
      if (s.y1 < viewTop || s.y1 > viewBot) continue;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(Math.round(s.x1), Math.round(s.y1));
      ctx.lineTo(Math.round(s.x2), Math.round(s.y2));
      ctx.stroke();
    }

    // 8. Elastic Pixel Chain Links
    for (const link of this.chainLinks) {
      if (Math.max(link.ay, link.by) < viewTop || Math.min(link.ay, link.by) > viewBot) continue;
      this.drawElasticChain(ctx, link);
    }

    // 9. Particles
    for (const p of this.particles) {
      if (p.y < viewTop || p.y > viewBot) continue;
      ctx.globalAlpha = Math.max(0.15, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // 10. Cars (always facing UP with subtle lateral visual lean)
    for (const car of this.cars) {
      if (car.y < viewTop || car.y > viewBot) continue;
      if (car.hitFlashTimer > 0 && Math.floor(car.hitFlashTimer * 18) % 2 === 0) continue;

      const sprite = getCarSprite(car.specId, car.colorOverride, car.stunTimer > 0);
      const drawAngle = UP_ANGLE + car.visualTilt;

      ctx.save();
      ctx.translate(Math.round(car.x + 2), Math.round(car.y + 3));
      ctx.rotate(drawAngle);
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(-11, -6, 22, 12);
      ctx.restore();

      ctx.save();
      ctx.translate(Math.round(car.x), Math.round(car.y));
      ctx.rotate(drawAngle);
      ctx.drawImage(sprite, -12, -7);
      ctx.restore();

      if (car.isPlayer && this.gameState !== 'TITLE_MENU') {
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(Math.round(car.x) - 3, Math.round(car.y) - 16, 6, 3);
        ctx.fillRect(Math.round(car.x) - 1, Math.round(car.y) - 13, 2, 2);
      }
    }

    ctx.restore();
  }

  private drawElasticChain(ctx: CanvasRenderingContext2D, link: ChainLink): void {
    const dx = link.bx - link.ax;
    const dy = link.by - link.ay;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return;

    const steps = Math.max(4, Math.floor(dist / 7));

    // Color shifts based on elastic tension!
    let coreColor = link.fullChain ? '#FACC15' : link.team === 'A' ? '#60A5FA' : '#F87171';
    if (link.tension > 0.78) {
      coreColor = Math.floor(this.elapsedMs / 70) % 2 === 0 ? '#EF4444' : '#FFFFFF';
    } else if (link.tension > 0.45) {
      coreColor = '#F97316';
    }

    const jitter = link.tension > 0.7 ? (Math.random() - 0.5) * 2 : 0;

    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = Math.round(link.ax + dx * t + jitter);
      const py = Math.round(link.ay + dy * t);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(px - 2, py - 2, 5, 5);
      ctx.fillStyle = i % 2 === 0 ? coreColor : '#F8FAFC';
      ctx.fillRect(px - 1, py - 1, 3, 3);
    }
  }

  private drawRoadsideTree(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x - 8, y - 6, 18, 18);
    ctx.fillStyle = '#122E1E';
    ctx.fillRect(x - 9, y - 9, 18, 18);
    ctx.fillStyle = '#1F5132';
    ctx.fillRect(x - 7, y - 7, 14, 13);
    ctx.fillStyle = '#2E7D4B';
    ctx.fillRect(x - 5, y - 5, 7, 6);
  }
}
