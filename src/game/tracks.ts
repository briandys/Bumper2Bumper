import { CarId, CarSpec, LapFeatures, MedianSegment, RoadObstacle, StageKind } from './types';

export const HIGHWAY_LEFT_X = -172;
export const HIGHWAY_RIGHT_X = 172;
export const LAP_LENGTH = 1550; // ~6.5 seconds per lap -> 10 laps ≈ 65s

export const CAR_SPECS: Record<CarId, CarSpec> = {
  ae86: {
    id: 'ae86',
    name: 'Panda 86',
    subtitle: 'Balanced All-Rounder',
    primaryColor: '#3B82F6',
    secondaryColor: '#0F172A',
    stripeColor: '#F8FAFC',
    topSpeed: 248,
    accel: 260,
    lateralSpeed: 225,
    pullPower: 1.05,
    boostPower: 1.26,
    stats: { speed: 4, pull: 3, handling: 5 },
  },
  rx7: {
    id: 'rx7',
    name: 'Apex FD',
    subtitle: 'High-Speed Sprinter',
    primaryColor: '#0EA5E9',
    secondaryColor: '#0F172A',
    stripeColor: '#FDE047',
    topSpeed: 272,
    accel: 248,
    lateralSpeed: 210,
    pullPower: 0.9,
    boostPower: 1.34,
    stats: { speed: 5, pull: 2, handling: 4 },
  },
  rally510: {
    id: 'rally510',
    name: 'Baja 510',
    subtitle: 'Heavy Chain Tractor',
    primaryColor: '#2563EB',
    secondaryColor: '#1E293B',
    stripeColor: '#F59E0B',
    topSpeed: 238,
    accel: 280,
    lateralSpeed: 205,
    pullPower: 1.38,
    boostPower: 1.22,
    stats: { speed: 3, pull: 5, handling: 4 },
  },
};

export const TEAM_A_ALLY_PALETTES = [
  { name: 'A-2', primary: '#60A5FA', secondary: '#1E293B', stripe: '#E2E8F0', specId: 'ae86' as CarId },
  { name: 'A-3', primary: '#38BDF8', secondary: '#0F172A', stripe: '#BAE6FD', specId: 'rx7' as CarId },
  { name: 'A-4', primary: '#2563EB', secondary: '#1E293B', stripe: '#FDE68A', specId: 'rally510' as CarId },
];

export const TEAM_B_RIVAL_PALETTES = [
  { name: 'B-1', primary: '#EF4444', secondary: '#18181B', stripe: '#FECACA', specId: 'rx7' as CarId },
  { name: 'B-2', primary: '#DC2626', secondary: '#18181B', stripe: '#FCA5A5', specId: 'ae86' as CarId },
  { name: 'B-3', primary: '#F97316', secondary: '#18181B', stripe: '#FED7AA', specId: 'rally510' as CarId },
  { name: 'B-4', primary: '#B91C1C', secondary: '#09090B', stripe: '#FDE047', specId: 'rx7' as CarId },
];

export function getStageForLap(lap: number): StageKind {
  const block = Math.floor((Math.max(1, lap) - 1) / 10);
  if (block === 0) return 'OPEN';       // Laps 1-10: No barriers, free crossing
  if (block === 1) return 'BARRIERS';   // Laps 11-20: Center median barriers with gaps
  if (block === 2) return 'OBSTACLES';  // Laps 21-30: Barriers + cones & oil slicks
  const cycle = (block - 3) % 3;
  if (cycle === 0) return 'GAUNTLET';   // Laps 31-40: Heavy roadblocks + narrow gaps
  if (cycle === 1) return 'BARRIERS';
  return 'OBSTACLES';
}

export function getStageLabel(stage: StageKind): string {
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

const featureCache = new Map<number, LapFeatures>();

export function getLapFeatures(lap: number): LapFeatures {
  const safeLap = Math.max(1, lap);
  const cached = featureCache.get(safeLap);
  if (cached) return cached;

  const stage = getStageForLap(safeLap);
  const lapTopY = -safeLap * LAP_LENGTH;
  const lapBotY = -(safeLap - 1) * LAP_LENGTH;

  const medians: MedianSegment[] = [];
  const obstacles: RoadObstacle[] = [];
  const rand = seededRand(safeLap * 7919);

  // Stage 1+: Center median barriers (Laps 11+)
  if (stage !== 'OPEN') {
    const segLen = stage === 'GAUNTLET' ? 300 : 240;
    const gapLen = stage === 'GAUNTLET' ? 145 : 195;
    let cursorY = lapBotY - 110;
    while (cursorY - segLen > lapTopY + 90) {
      medians.push({
        yStart: cursorY - segLen,
        yEnd: cursorY,
      });
      cursorY -= segLen + gapLen;
    }
  }

  // Stage 2+: Lane obstacles (Laps 21+)
  if (stage === 'OBSTACLES' || stage === 'GAUNTLET') {
    const countPerLane = stage === 'GAUNTLET' ? 5 : 3;
    const step = (LAP_LENGTH - 260) / countPerLane;

    for (let i = 0; i < countPerLane; i++) {
      const baseY = lapBotY - 180 - i * step - rand() * 50;

      // Left lane (Team A) obstacle
      const leftX = -142 + rand() * 112; // within [-142, -30]
      const rollA = rand();
      obstacles.push({
        id: `obs_${safeLap}_A_${i}`,
        x: leftX,
        y: baseY,
        width: rollA > 0.65 ? 36 : rollA > 0.3 ? 26 : 30,
        height: rollA > 0.65 ? 14 : rollA > 0.3 ? 14 : 26,
        kind: rollA > 0.65 ? 'barrier' : rollA > 0.3 ? 'cones' : 'slick',
      });

      // Right lane (Team B) obstacle
      const rightX = 30 + rand() * 112; // within [30, 142]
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

  const features: LapFeatures = { lap: safeLap, stage, medians, obstacles };
  featureCache.set(safeLap, features);
  if (featureCache.size > 40) {
    const firstKey = featureCache.keys().next().value;
    if (firstKey !== undefined) featureCache.delete(firstKey);
  }
  return features;
}

export function getActiveMediansAround(y: number): MedianSegment[] {
  const centerLap = Math.max(1, Math.floor(-y / LAP_LENGTH) + 1);
  const out: MedianSegment[] = [];
  for (let l = Math.max(1, centerLap - 1); l <= centerLap + 1; l++) {
    out.push(...getLapFeatures(l).medians);
  }
  return out;
}

export function getActiveObstaclesAround(y: number): RoadObstacle[] {
  const centerLap = Math.max(1, Math.floor(-y / LAP_LENGTH) + 1);
  const out: RoadObstacle[] = [];
  for (let l = Math.max(1, centerLap - 1); l <= centerLap + 1; l++) {
    out.push(...getLapFeatures(l).obstacles);
  }
  return out;
}
