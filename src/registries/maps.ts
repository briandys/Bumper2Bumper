import { MapConfig, MedianSegment, PowerUpPad, RoadObstacle, StageKind, StraySpawn } from '../core/types';
import { createLinearVerticalGeometry } from '../systems/track';

const LAP_LENGTH = 1600;
const LEFT_WALL_X = -176;
const RIGHT_WALL_X = 176;

function getStageForLap(lap: number): StageKind {
  const block = Math.floor((Math.max(1, lap) - 1) / 10);
  if (block === 0) return 'OPEN';
  if (block === 1) return 'BARRIERS';
  if (block === 2) return 'OBSTACLES';
  const cycle = (block - 3) % 3;
  if (cycle === 0) return 'GAUNTLET';
  if (cycle === 1) return 'BARRIERS';
  return 'OBSTACLES';
}

function getStageLabel(stage: StageKind): string {
  switch (stage) {
    case 'OPEN':
      return 'Open Crossing';
    case 'BARRIERS':
      return 'Median Barriers';
    case 'OBSTACLES':
      return 'Road Obstacles';
    case 'GAUNTLET':
      return 'Gauntlet Hazard';
  }
}

function seededRand(seed: number): () => number {
  let s = (seed * 9301 + 49297) % 233280;
  if (s <= 0) s += 233279;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

interface LapChunk {
  medians: MedianSegment[];
  obstacles: RoadObstacle[];
  pads: PowerUpPad[];
  strays: StraySpawn[];
}

const chunkCache = new Map<string, LapChunk>();

// Cached 3-lap query windows to avoid thousands of array allocations per second
const medianWindowCache = new Map<number, readonly MedianSegment[]>();
const obstacleWindowCache = new Map<number, readonly RoadObstacle[]>();
const padWindowCache = new Map<string, readonly PowerUpPad[]>();

function getLapChunk(lap: number, enabledPowerUps: string[]): LapChunk {
  const safeLap = Math.max(1, lap);
  const powerKey = enabledPowerUps.length > 0 ? enabledPowerUps.join(',') : 'boost_cell,magnet_tow,heavy_bumper';
  const key = `${safeLap}_${powerKey}`;
  const cached = chunkCache.get(key);
  if (cached) return cached;

  const stage = getStageForLap(safeLap);
  const lapTopY = -safeLap * LAP_LENGTH;
  const lapBotY = -(safeLap - 1) * LAP_LENGTH;

  const medians: MedianSegment[] = [];
  const obstacles: RoadObstacle[] = [];
  const pads: PowerUpPad[] = [];
  const strays: StraySpawn[] = [];
  const rand = seededRand(safeLap * 7919);

  if (stage !== 'OPEN') {
    const segLen = stage === 'GAUNTLET' ? 300 : 240;
    const gapLen = stage === 'GAUNTLET' ? 145 : 195;
    let cursorY = lapBotY - 120;
    while (cursorY - segLen > lapTopY + 110) {
      medians.push({
        yStart: cursorY - segLen,
        yEnd: cursorY,
      });
      cursorY -= segLen + gapLen;
    }
  }

  if (stage === 'OBSTACLES' || stage === 'GAUNTLET') {
    const countPerLane = stage === 'GAUNTLET' ? 5 : 3;
    const step = (LAP_LENGTH - 280) / countPerLane;

    for (let i = 0; i < countPerLane; i++) {
      const baseY = lapBotY - 190 - i * step - rand() * 50;

      const leftX = -140 + rand() * 108;
      const rollA = rand();
      obstacles.push({
        id: `obs_${safeLap}_A_${i}`,
        x: leftX,
        y: baseY,
        width: rollA > 0.65 ? 36 : rollA > 0.3 ? 26 : 30,
        height: rollA > 0.65 ? 14 : rollA > 0.3 ? 14 : 26,
        kind: rollA > 0.65 ? 'barrier' : rollA > 0.3 ? 'cones' : 'slick',
      });

      const rightX = 32 + rand() * 108;
      const rollB = rand();
      obstacles.push({
        id: `obs_${safeLap}_B_${i}`,
        x: rightX,
        y: baseY - 60,
        width: rollB > 0.65 ? 36 : rollB > 0.3 ? 26 : 30,
        height: rollB > 0.65 ? 14 : rollB > 0.3 ? 14 : 26,
        kind: rollB > 0.65 ? 'barrier' : rollB > 0.3 ? 'cones' : 'slick',
      });
    }
  }

  // Spawn 3 collectible powerup pads per lap, favoring boost_cell
  const padPool = enabledPowerUps.length > 0 ? enabledPowerUps : ['boost_cell', 'magnet_tow', 'heavy_bumper'];
  const padCount = 3;
  for (let p = 0; p < padCount; p++) {
    const powerUpId =
      p === 0 || p === 2
        ? padPool.includes('boost_cell')
          ? 'boost_cell'
          : padPool[0]
        : padPool[(safeLap + p) % padPool.length];
    const side = p % 2 === 0 ? -1 : 1;
    const px = side * (44 + rand() * 90);
    const py = lapBotY - 320 - p * 440 - rand() * 70;
    pads.push({
      id: `pad_${safeLap}_${p}`,
      x: px,
      y: py,
      powerUpId,
      collected: false,
    });
  }

  // Spawn 2 neutral up-for-grabs cars per lap for teams to convert (up to max 16 per team)
  const chassisChoices = ['ae86', 'rx7', 'rally510'];
  for (let s = 0; s < 2; s++) {
    const straySide = (safeLap + s) % 2 === 1 ? -1 : 1;
    strays.push({
      id: `stray_${safeLap}_${s}`,
      x: straySide * (24 + rand() * 88),
      y: lapBotY - 420 - s * 680 - rand() * 140,
      chassisId: chassisChoices[(safeLap + s) % chassisChoices.length],
    });
  }

  const chunk = { medians, obstacles, pads, strays };
  chunkCache.set(key, chunk);
  if (chunkCache.size > 24) {
    const first = chunkCache.keys().next().value;
    if (first !== undefined) chunkCache.delete(first);
  }
  return chunk;
}

function getMediansAround(y: number): readonly MedianSegment[] {
  const center = Math.max(1, Math.floor(-y / LAP_LENGTH) + 1);
  const cached = medianWindowCache.get(center);
  if (cached) return cached;

  const out: MedianSegment[] = [];
  for (let l = Math.max(1, center - 1); l <= center + 1; l++) {
    out.push(...getLapChunk(l, []).medians);
  }
  medianWindowCache.set(center, out);
  if (medianWindowCache.size > 12) {
    const first = medianWindowCache.keys().next().value;
    if (first !== undefined) medianWindowCache.delete(first);
  }
  return out;
}

function getObstaclesAround(y: number): readonly RoadObstacle[] {
  const center = Math.max(1, Math.floor(-y / LAP_LENGTH) + 1);
  const cached = obstacleWindowCache.get(center);
  if (cached) return cached;

  const out: RoadObstacle[] = [];
  for (let l = Math.max(1, center - 1); l <= center + 1; l++) {
    out.push(...getLapChunk(l, []).obstacles);
  }
  obstacleWindowCache.set(center, out);
  if (obstacleWindowCache.size > 12) {
    const first = obstacleWindowCache.keys().next().value;
    if (first !== undefined) obstacleWindowCache.delete(first);
  }
  return out;
}

function getPowerUpPadsAround(y: number, enabledPowerUps: string[]): readonly PowerUpPad[] {
  if (enabledPowerUps.length === 0) return [];
  const center = Math.max(1, Math.floor(-y / LAP_LENGTH) + 1);
  const key = `${center}_${enabledPowerUps.join(',')}`;
  const cached = padWindowCache.get(key);
  if (cached) return cached;

  const out: PowerUpPad[] = [];
  for (let l = Math.max(1, center - 1); l <= center + 1; l++) {
    out.push(...getLapChunk(l, enabledPowerUps).pads);
  }
  padWindowCache.set(key, out);
  if (padWindowCache.size > 12) {
    const first = padWindowCache.keys().next().value;
    if (first !== undefined) padWindowCache.delete(first);
  }
  return out;
}

const verticalGeometry = createLinearVerticalGeometry({
  leftWallX: LEFT_WALL_X,
  rightWallX: RIGHT_WALL_X,
  lapLength: LAP_LENGTH,
  getObstaclesAround,
});

export const MAP_REGISTRY: Record<string, MapConfig> = {
  vertical_highway: {
    id: 'vertical_highway',
    name: 'Endless Split Highway',
    topology: 'linear_vertical',
    leftWallX: LEFT_WALL_X,
    rightWallX: RIGHT_WALL_X,
    lapLength: LAP_LENGTH,
    teamLanes: {
      A: { minX: -156, maxX: -24, centerX: -88 },
      B: { minX: 24, maxX: 156, centerX: 88 },
    },
    getProgressAt: verticalGeometry.getProgressAt,
    getBoundsAt: verticalGeometry.getBoundsAt,
    getSurfaceAt: verticalGeometry.getSurfaceAt,
    getStageForLap,
    getStageLabel,
    getMediansAround,
    getObstaclesAround,
    getPowerUpPadsAround,
    getStraySpawnsForLap: (lap: number) => getLapChunk(lap, []).strays,
  },
};

export const MAP_LIST: MapConfig[] = Object.values(MAP_REGISTRY);
