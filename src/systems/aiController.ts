import { InputState, SimulationState, VehicleEntity } from '../core/types';
import { ROLE_REGISTRY } from '../registries/roles';

export function computeAiInput(state: SimulationState, car: VehicleEntity, dt: number): InputState {
  // Neutral up-for-grabs cars cruise gently forward until recruited
  if (car.teamId === 'NEUTRAL') {
    const forwardSpd = -car.vy;
    return {
      joyX: 0,
      joyY: forwardSpd < 125 ? 0.55 : 0.1,
      boost: false,
    };
  }

  // NPC captive cars continue driving at their usual speed while tethered/dragged
  if (car.capturedByTeamId !== null) {
    const forwardSpd = -car.vy;
    const myLane = state.map.teamLanes[car.teamId] ?? { minX: -152, maxX: -24, centerX: -88 };
    const dx = myLane.centerX - car.x;
    return {
      joyX: Math.max(-0.7, Math.min(0.7, dx / 42)),
      joyY: forwardSpd < 205 ? 0.85 : 0.4,
      boost: false,
    };
  }

  const role = ROLE_REGISTRY[car.roleId] ?? ROLE_REGISTRY.runner;
  const vehicles = state.vehicles;
  const lane = state.map.teamLanes[car.teamId] ?? { minX: -152, maxX: -24, centerX: -88 };
  const difficulty = state.config.ruleOverrides?.difficulty === 'INTENSE' ? 'INTENSE' : 'NORMAL';
  const maxTeamSize = Number(state.config.ruleOverrides?.maxTeamSize ?? 16);
  const regroupDist = Number(state.config.ruleOverrides?.lapRegroupDistance ?? 410);

  let teamCount = 0;
  let myTeamIdx = 0;
  let teamSumY = 0;
  let teamLeadCar = car;
  let human: VehicleEntity | undefined;
  let invader: VehicleEntity | undefined;
  let nearNeutral: VehicleEntity | undefined;
  let nearNeutralDy = 240;
  let enemyCount = 0;
  let enemyMaxChain = 0;
  let enemySumY = 0;
  let nearestEnemy: VehicleEntity | undefined;
  let nearestEnemyDy = Infinity;
  let hasCapturedTeammate = false;

  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (v.controller === 'human') human = v;
    if (v.teamId === car.teamId) {
      if (v.capturedByTeamId !== null) {
        hasCapturedTeammate = true;
        continue;
      }
      if (v.id === car.id) myTeamIdx = teamCount;
      teamCount++;
      teamSumY += v.y;
      if (v.y < teamLeadCar.y) teamLeadCar = v;
    } else if (v.teamId === 'NEUTRAL') {
      const dy = Math.abs(v.y - car.y);
      if (dy < nearNeutralDy) {
        nearNeutralDy = dy;
        nearNeutral = v;
      }
    } else {
      enemyCount++;
      enemySumY += v.y;
      if (v.chainedCount > enemyMaxChain) enemyMaxChain = v.chainedCount;
      const dy = Math.abs(v.y - car.y);
      if (dy < nearestEnemyDy) {
        nearestEnemyDy = dy;
        nearestEnemy = v;
      }
      if (!invader && v.capturedByTeamId === null && v.x >= lane.minX - 18 && v.x <= lane.maxX + 18) {
        invader = v;
      }
    }
  }

  const refHuman = human ?? vehicles[0];
  const teamLeadY = teamLeadCar.y;

  const leadProgress = state.map.getProgressAt(teamLeadCar.x, teamLeadCar.y);
  const distToLapLine = (1 - leadProgress.lapProgress) * state.map.lapLength;
  const nearLapLine = distToLapLine <= regroupDist && distToLapLine > 10;

  const effectiveCohesion = nearLapLine && !hasCapturedTeammate ? 1.0 : role.cohesion;
  const effectiveOffense = nearLapLine ? 0.0 : role.offensiveness;
  const effectiveDefense = role.defensiveness;
  const effectiveRetrieval = nearLapLine ? role.retrieval * 0.4 : role.retrieval;
  const effectiveRescue = hasCapturedTeammate ? role.rescue : 0;

  let targetX = car.aiTargetX;
  let targetSpeed = 195 * role.speedBias;
  let mode: 'FORMATION' | 'OFFENSE' | 'DEFENSE' | 'RETRIEVE' | 'RESCUE' = 'FORMATION';

  car.aiRoleTimer -= dt;

  // 0. Priority Rescue: if a teammate is held captive, slice the enemy's captive tail link!
  if (hasCapturedTeammate && effectiveRescue >= 0.5) {
    for (let i = 0; i < state.chainLinks.length; i++) {
      const link = state.chainLinks[i];
      if (link.linkType !== 'captive' || link.teamId === car.teamId) continue;
      const midX = (link.ax + link.bx) * 0.5;
      const midY = (link.ay + link.by) * 0.5;
      if (Math.abs(midY - car.y) < 340) {
        mode = 'RESCUE';
        targetX = midX;
        targetSpeed = midY < car.y - 10 ? 252 : 176;
        break;
      }
    }
  }

  // 1. Evaluate Defense
  if (
    mode === 'FORMATION' &&
    invader &&
    Math.abs(invader.y - teamLeadY) < 170 &&
    effectiveDefense >= 0.65 &&
    !nearLapLine
  ) {
    mode = 'DEFENSE';
    targetX = Math.max(lane.minX, Math.min(lane.maxX, invader.x));
    targetSpeed = invader.y < car.y ? 236 : 185;
  }

  // 2. Evaluate Retrieval of up-for-grabs neutral cars
  if (mode === 'FORMATION' && nearNeutral && effectiveRetrieval >= 0.5 && teamCount < maxTeamSize) {
    mode = 'RETRIEVE';
    targetX = nearNeutral.x;
    targetSpeed = nearNeutral.y < car.y ? 242 : 170;
  }

  // 3. Evaluate Offense
  if (
    mode === 'FORMATION' &&
    enemies.lengthSafe(enemyCount) &&
    nearestEnemy &&
    (effectiveOffense >= 0.6 || (state.attractMode && car.controller === 'human'))
  ) {
    const avgEnemyY = enemySumY / enemyCount;
    const vDist = Math.abs(car.y - avgEnemyY);
    const cycle = difficulty === 'INTENSE' ? 5.2 : 8.2;

    if (
      (enemyMaxChain >= 3 || state.attractMode) &&
      vDist < 220 &&
      (car.aiRoleTimer < 0 || Math.abs(car.x - lane.centerX) > 75)
    ) {
      if (car.aiRoleTimer < -4.0) {
        car.aiRoleTimer = cycle;
      } else {
        mode = 'OFFENSE';
        targetX = nearestEnemy.x;
        targetSpeed = (nearestEnemy.y < car.y - 15 ? 245 : 185) * role.speedBias;
      }
    }
  }

  // 4. Default Cohesion / Formation (up to 16 staggered slots)
  if (mode === 'FORMATION') {
    const colOffsets = [-44, 44, -18, 18];
    const col = colOffsets[myTeamIdx % 4];
    const row = Math.floor(myTeamIdx / 4) * 32;

    targetX = Math.max(lane.minX, Math.min(lane.maxX, lane.centerX + col));

    const humanInThisTeam = refHuman && refHuman.teamId === car.teamId && refHuman.capturedByTeamId === null;
    if (humanInThisTeam && !state.attractMode) {
      const anchorY = refHuman.y + 8;
      const desiredY = anchorY + row;
      const dy = car.y - desiredY;
      const catchupBoost = nearLapLine || effectiveCohesion > 0.9 ? 255 : 242;

      if (dy > 46) targetSpeed = catchupBoost;
      else if (dy > 14) targetSpeed = 222;
      else if (dy < -38) targetSpeed = 148;
      else if (dy < -10) targetSpeed = 178;
      else targetSpeed = 198;
    } else {
      const avgTeamY = teamSumY / Math.max(1, teamCount);
      const targetRefY = state.attractMode
        ? Math.min(avgTeamY, refHuman.y + 140)
        : refHuman.y + (difficulty === 'INTENSE' ? -25 : 15);
      const desiredY = targetRefY + row - 24;
      const dy = car.y - desiredY;

      if (dy > 45) targetSpeed = 244;
      else if (dy > 15) targetSpeed = 216;
      else if (dy < -45) targetSpeed = 152;
      else targetSpeed = 194;
    }
  }

  // Dodge solid obstacles ahead weighted by role.avoidWeight
  if (role.avoidWeight > 0.3) {
    const obstacles = state.map.getObstaclesAround(car.y);
    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      if (obs.kind === 'slick') continue;
      if (obs.y < car.y && obs.y > car.y - 125) {
        if (Math.abs(obs.x - car.x) < obs.width * 0.5 + 18) {
          targetX = car.x < obs.x ? obs.x - obs.width * 0.5 - 24 : obs.x + obs.width * 0.5 + 24;
        }
      }
    }
  }

  // Wait for median gap before crossing center line
  if ((car.x < -16 && targetX > 16) || (car.x > 16 && targetX < -16)) {
    const medians = state.map.getMediansAround(car.y);
    let blocked = false;
    for (let i = 0; i < medians.length; i++) {
      const m = medians[i];
      if (car.y - 38 <= m.yEnd && car.y + 15 >= m.yStart) {
        blocked = true;
        break;
      }
    }
    if (blocked) {
      targetX = car.x < 0 ? -42 : 42;
    }
  }

  const carProgress = state.map.getProgressAt(car.x, car.y);
  const bounds = state.map.getBoundsAt(carProgress.lapProgress);
  targetX = Math.max(bounds.leftEdgeX + 16, Math.min(bounds.rightEdgeX - 16, targetX));

  const dx = targetX - car.x;
  const joyX = Math.max(-1, Math.min(1, dx / 28));
  const forwardSpd = -car.vy;
  const joyY = forwardSpd < targetSpeed ? 0.92 : forwardSpd > targetSpeed + 26 ? -0.45 : 0.38;

  return {
    joyX,
    joyY,
    boost: car.boostCharge > 10 && (mode === 'OFFENSE' || mode === 'RESCUE' || nearLapLine),
  };
}

const enemies = {
  lengthSafe(count: number): boolean {
    return count > 0;
  },
};
