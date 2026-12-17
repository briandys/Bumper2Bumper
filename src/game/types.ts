export type GameState = 'TITLE_MENU' | 'COUNTDOWN' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type Difficulty = 'NORMAL' | 'INTENSE';

export type TeamId = 'A' | 'B';

export type CarId = 'ae86' | 'rx7' | 'rally510';

export type StageKind = 'OPEN' | 'BARRIERS' | 'OBSTACLES' | 'GAUNTLET';

export interface CarSpec {
  id: CarId;
  name: string;
  subtitle: string;
  primaryColor: string;
  secondaryColor: string;
  stripeColor: string;
  topSpeed: number;
  accel: number;
  lateralSpeed: number;
  pullPower: number; // how strongly this car tows chained teammates
  boostPower: number;
  stats: {
    speed: number; // 1-5
    pull: number;  // 1-5
    handling: number; // 1-5
  };
}

export interface MedianSegment {
  yStart: number; // top Y (more negative)
  yEnd: number;   // bottom Y (less negative)
}

export interface RoadObstacle {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: 'barrier' | 'cones' | 'slick';
}

export interface LapFeatures {
  lap: number;
  stage: StageKind;
  medians: MedianSegment[];
  obstacles: RoadObstacle[];
}

export interface CarState {
  id: string;
  specId: CarId;
  team: TeamId;
  name: string;
  isPlayer: boolean;
  role: 'PLAYER' | 'ESCORT' | 'RUNNER' | 'HUNTER';
  x: number;
  y: number;
  vx: number;
  vy: number;
  visualTilt: number; // subtle visual lean when strafing left/right (no turning)
  boostEnergy: number; // 0..100
  boostActiveTimer: number;
  stunTimer: number;
  slickTimer: number;
  chainLockTimer: number;
  hitFlashTimer: number;
  lap: number;
  chainedCount: number;
  isFullyChained: boolean;
  chainsBroken: number;
  score: number;
  aiTargetX: number;
  aiRoleTimer: number;
  colorOverride: {
    primary: string;
    secondary: string;
    stripe: string;
  };
}

export interface ChainLink {
  team: TeamId;
  aId: string;
  bId: string;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  dist: number;
  tension: number; // 0..1 (1 = about to snap!)
  fullChain: boolean;
}

export interface SkidMark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface HudSnapshot {
  countdownValue: number;
  elapsedMs: number;
  lap: number;
  stage: StageKind;
  stageLabel: string;
  speedKmh: number;
  boostEnergy: number;
  boostActive: boolean;
  teamAChainSize: number;
  teamBChainSize: number;
  maxChainTension: number; // 0..1
  playerInEnemyLane: boolean;
  chainsBroken: number;
  score: number;
  bannerText: string | null;
  bannerTone: 'gold' | 'red' | 'blue';
}

export interface EndlessRecords {
  bestLap: number;
  bestScore: number;
  mostBreaks: number;
}

export interface RunSummary {
  lapReached: number;
  elapsedMs: number;
  chainsBroken: number;
  score: number;
  isNewBestLap: boolean;
  isNewBestScore: boolean;
}
