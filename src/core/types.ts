export type GameState = 'TITLE_MENU' | 'COUNTDOWN' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type Difficulty = 'NORMAL' | 'INTENSE';

export type ControllerType = 'human' | 'ai';

export type StageKind = 'OPEN' | 'BARRIERS' | 'OBSTACLES' | 'GAUNTLET';

export type TrackTopology = 'linear_vertical' | 'closed_loop' | 'spline';

export type SurfaceType = 'asphalt' | 'off_road' | 'ice' | 'oil_slick' | 'boost_pad';

export type TrackPropStyle = 'trees' | 'canyon_rocks' | 'streetlights' | 'snow_pines';

export type ChainLinkType = 'teammate' | 'captive';

export type ScoringPolicyId = 'strict_all_linked' | 'linked_count_bonus';

export interface TrackProgress {
  lap: number;
  lapProgress: number; // 0..1 within current lap
  totalDistance: number;
  lateralOffset: number;
}

export interface TrackBounds {
  centerX: number;
  centerY: number;
  width: number;
  leftEdgeX: number;
  rightEdgeX: number;
  forwardX: number;
  forwardY: number;
  normalX: number;
  normalY: number;
}

export interface TrackSplinePoint {
  x: number;
  y: number;
  width?: number;
}

export interface TrackSpline {
  closed: boolean;
  points: TrackSplinePoint[];
  totalLength: number;
}

export interface TrackThemeConfig {
  id: string;
  name: string;
  subtitle: string;
  colors: {
    backdrop: string;
    roadSurface: string;
    guardrail: string;
    leftTeamGlow: string;
    rightTeamGlow: string;
    curbPrimary: string;
    curbSecondary: string;
    centerLine: string;
    laneDivider: string;
    medianBorder: string;
    medianFill: string;
    medianCore: string;
    medianCap: string;
    lapCheckLight: string;
    lapCheckDark: string;
    lapText: string;
    skidColor: string;
  };
  props: {
    style: TrackPropStyle;
    primaryColor: string;
    secondaryColor: string;
    accentColor: string;
  };
  surfaceStyle: {
    ambientTint?: string;
    tireDustColor: string;
    defaultSurfaceFriction: number;
  };
}

export interface InputState {
  joyX: number; // -1 (left) to +1 (right)
  joyY: number; // -1 (brake/down) to +1 (forward/up)
  boost: boolean;
}

export interface ChassisSpec {
  id: string;
  name: string;
  subtitle: string;
  baseSpeed: number;
  accel: number;
  lateralSpeed: number;
  mass: number;
  towWeight: number;
  hitboxRadius: number;
  pullPower: number;
  boostPower: number;
  stats: {
    speed: number;
    pull: number;
    handling: number;
  };
}

export interface SkinSpec {
  id: string;
  name: string;
  chassisId?: string;
  bodyShape: 'coupe' | 'fastback' | 'rally';
  primaryColor: string;
  secondaryColor: string;
  stripeColor: string;
  trailColor: string;
}

export type StatKey = 'baseSpeed' | 'accel' | 'lateralSpeed' | 'pullPower' | 'bumpForce' | 'towWeight';

export interface ModifierEffect {
  stat?: StatKey;
  multiply?: number;
  add?: number;
  shield?: boolean;
  bumpForceMultiply?: number;
  boostChargeAdd?: number;
}

export interface PowerUpSpec {
  id: string;
  label: string;
  color: string;
  duration: number;
  trigger: 'onPickup' | 'onActivate';
  effects: ModifierEffect[];
}

export interface ActiveModifier {
  powerUpId: string;
  label: string;
  color: string;
  remaining: number;
  effects: ModifierEffect[];
}

export interface EffectiveStats {
  baseSpeed: number;
  accel: number;
  lateralSpeed: number;
  pullPower: number;
  towWeight: number;
  bumpForceMultiply: number;
  shielded: boolean;
}

export interface RoleConfig {
  id: string;
  name: string;
  description: string;
  offensiveness: number; // 0..1: detach to hunt/slice rival chain
  defensiveness: number; // 0..1: block incoming attackers between chain & rival
  cohesion: number; // 0..1: stay tightly linked in team chain
  retrieval: number; // 0..1: chase & tow unlinked/neutral cars back to team
  rescue: number; // 0..1: slice enemy captive links to rescue captured teammates
  avoidWeight: number; // 0..1: dodge obstacles
  speedBias: number; // cruising multiplier
}

export interface MedianSegment {
  yStart: number;
  yEnd: number;
}

export interface RoadObstacle {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: 'barrier' | 'cones' | 'slick';
}

export interface PowerUpPad {
  id: string;
  x: number;
  y: number;
  powerUpId: string;
  collected: boolean;
}

export interface StraySpawn {
  id: string;
  x: number;
  y: number;
  chassisId: string;
}

export interface MapConfig {
  id: string;
  name: string;
  topology: TrackTopology;
  spline?: TrackSpline;
  leftWallX: number;
  rightWallX: number;
  lapLength: number;
  teamLanes: Record<string, { minX: number; maxX: number; centerX: number }>;
  getProgressAt: (x: number, y: number) => TrackProgress;
  getBoundsAt: (progress: number) => TrackBounds;
  getSurfaceAt: (x: number, y: number) => SurfaceType;
  getMediansAround: (y: number) => readonly MedianSegment[];
  getObstaclesAround: (y: number) => readonly RoadObstacle[];
  getPowerUpPadsAround: (y: number, enabledPowerUps: string[]) => readonly PowerUpPad[];
  getStraySpawnsForLap: (lap: number) => readonly StraySpawn[];
  getStageForLap: (lap: number) => StageKind;
  getStageLabel: (stage: StageKind) => string;
}

export interface VehicleEntity {
  id: string;
  teamId: string; // 'A' | 'B' | 'NEUTRAL'
  controller: ControllerType;
  chassisId: string;
  skinId: string;
  roleId: string;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  visualTilt: number;
  boostCharge: number; // 0..∞ (stacked from boost_cell pickups)
  boostActiveTimer: number;
  stunTimer: number;
  slickTimer: number;
  chainLockTimer: number;
  hitFlashTimer: number;
  capturedByTeamId: string | null; // team holding this car as captive at tail, or null
  captureImmunityTimer: number; // ~1.5s capture immunity after rescue
  towSpeedMult: number; // weight-based drag multiplier (0.64..1.0)
  towAccelMult: number;
  lap: number;
  chainedCount: number;
  isFullyChained: boolean;
  chainsBroken: number;
  score: number;
  modifiers: ActiveModifier[];
  effectiveStats: EffectiveStats;
  aiTargetX: number;
  aiRoleTimer: number;
}

export interface ChainLink {
  teamId: string;
  linkType: ChainLinkType;
  aId: string;
  bId: string;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  dist: number;
  tension: number; // 0..1
  fullChain: boolean;
}

export interface MatchConfig {
  mapId: string;
  themeId: string;
  rulesetId: string;
  teams: Array<{
    teamId: string;
    members: Array<{
      id: string;
      name: string;
      controller: ControllerType;
      chassisId: string;
      skinId: string;
      roleId: string;
    }>;
  }>;
  enabledPowerUps: string[];
  ruleOverrides?: {
    difficulty?: Difficulty;
    maxTeamSize?: number;
    lapRegroupDistance?: number;
    scoringPolicy?: ScoringPolicyId;
    [key: string]: number | boolean | string | undefined;
  };
}

export interface SimulationState {
  config: MatchConfig;
  map: MapConfig;
  theme: TrackThemeConfig;
  vehicles: VehicleEntity[];
  chainLinks: ChainLink[];
  activeChainPairs: Set<string>;
  collectedPadIds: Set<string>;
  spawnedStrayIds: Set<string>;
  awardedLapGates: Set<string>; // gate keys: e.g. 'GLOBAL:3' or 'A:3'
  warnedIncompleteLaps: Set<number>;
  lastApproachLapGate: number;
  lastApproachStep: number;
  lastApproachTimeMs: number;
  teamScoreByTeam: Record<string, number>;
  elapsedMs: number;
  countdownTimer: number;
  gameState: GameState;
  attractMode: boolean;
  highestHumanLap: number;
  prevHumanTeamChain: number;
  bannerText: string | null;
  bannerTone: 'gold' | 'red' | 'blue';
  bannerTimer: number;
}

export interface RulesetPlugin {
  id: string;
  name: string;
  onMatchStart: (state: SimulationState) => void;
  onTick: (state: SimulationState, dt: number) => void;
  onCollision: (state: SimulationState, entityA: VehicleEntity, entityB: VehicleEntity, relSpeed: number) => void;
  checkWinCondition: (state: SimulationState) => { finished: boolean; winnerTeamId?: string } | null;
}

export interface HudSnapshot {
  countdownValue: number;
  elapsedMs: number;
  lap: number;
  stage: StageKind;
  stageLabel: string;
  speedKmh: number;
  boostCharge: number;
  boostActive: boolean;
  teamAChainSize: number;
  teamATotalSize: number;
  teamBChainSize: number;
  teamBTotalSize: number;
  captivesHeld: number;
  isHumanCaptive: boolean;
  maxChainTension: number;
  playerInEnemyLane: boolean;
  chainsBroken: number;
  score: number;
  activeModifiers: Array<{ label: string; color: string; remaining: number }>;
  bannerText: string | null;
  bannerTone: 'gold' | 'red' | 'blue';
}

export interface FloatingJoystickVisual {
  active: boolean;
  anchorX: number;
  anchorY: number;
  knobX: number;
  knobY: number;
  maxRadius: number;
  tension: number; // 0..1
}

export interface RenderSnapshot {
  gameState: GameState;
  viewWidth: number;
  viewHeight: number;
  camY: number;
  elapsedMs: number;
  map: MapConfig;
  theme: TrackThemeConfig;
  enabledPowerUps: string[];
  collectedPadIds: Set<string>;
  vehicles: readonly VehicleEntity[];
  chainLinks: readonly ChainLink[];
  floatingJoystick: FloatingJoystickVisual;
}

export interface SaveProgressData {
  version: number;
  selectedChassisId: string;
  selectedSkinId: string;
  selectedThemeId: string;
  selectedMapId: string;
  selectedScoringPolicy: ScoringPolicyId;
  selectedDifficulty: Difficulty;
  muted: boolean;
  showDebug: boolean;
  records: {
    bestLap: number;
    bestScore: number;
    mostBreaks: number;
  };
}

export interface RunSummary {
  lapReached: number;
  elapsedMs: number;
  chainsBroken: number;
  score: number;
  isNewBestLap: boolean;
  isNewBestScore: boolean;
}
