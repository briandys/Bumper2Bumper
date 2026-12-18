import { gameEvents } from '../core/eventBus';
import { SimulationState, VehicleEntity } from '../core/types';
import { computeEffectiveStats } from './modifiers';

const CHAIN_JOIN_DIST = 72;
const CHAIN_REST_DIST = 42;
const CHAIN_SNAP_DIST = 124;

const CAPTURE_DIST = 34;
const CAPTIVE_REST_DIST = 46;
const CAPTIVE_MAX_STRETCH = 152;
const CAPTIVE_WEIGHT_MULT = 1.65;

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

export function applyChainBreakImpulse(
  state: SimulationState,
  attacker: VehicleEntity,
  victim: VehicleEntity,
  sliced: boolean
): void {
  if (victim.capturedByTeamId !== null) return;
  if (victim.chainLockTimer > 0 && victim.stunTimer > 0) return;

  const wasChained = victim.chainedCount > 1;
  victim.stunTimer = 1.05;
  victim.chainLockTimer = 2.2;
  victim.hitFlashTimer = 0.6;
  victim.vx += Math.sign(victim.x - attacker.x || 1) * 95 * attacker.effectiveStats.bumpForceMultiply;

  gameEvents.emit('VEHICLE_BUMP', {
    attackerId: attacker.id,
    victimId: victim.id,
    force: 95,
    x: victim.x,
    y: victim.y,
  });

  if (!state.attractMode) {
    if (attacker.controller === 'human') {
      if (wasChained) {
        attacker.chainsBroken += 1;
        attacker.score += sliced ? 250 : 200;
      }
      gameEvents.emit('CHAIN_BROKEN', {
        attackerId: attacker.id,
        victimIds: [victim.id],
        sliced,
        byTeamId: attacker.teamId,
        victimTeamId: victim.teamId,
        x: victim.x,
        y: victim.y,
      });
      gameEvents.emit('BANNER_MESSAGE', {
        text: wasChained ? (sliced ? 'CHAIN SLICED! +250' : 'ENEMY CHAIN BROKEN! +200') : 'RIVAL KNOCKED WIDE!',
        tone: 'gold',
        duration: 1.3,
      });
    } else if (wasChained) {
      let humanTeam: string | undefined;
      for (let i = 0; i < state.vehicles.length; i++) {
        if (state.vehicles[i].controller === 'human') {
          humanTeam = state.vehicles[i].teamId;
          break;
        }
      }
      if (victim.teamId === humanTeam) {
        gameEvents.emit('CHAIN_BROKEN', {
          attackerId: attacker.id,
          victimIds: [victim.id],
          sliced,
          byTeamId: attacker.teamId,
          victimTeamId: victim.teamId,
          x: victim.x,
          y: victim.y,
        });
        gameEvents.emit('BANNER_MESSAGE', {
          text: 'TEAM CHAIN BROKEN!',
          tone: 'red',
          duration: 1.3,
        });
      }
    }
  }
}

export function spawnAndRecruitNeutralCars(state: SimulationState): void {
  if (state.attractMode) return;
  const maxTeamSize = Number(state.config.ruleOverrides?.maxTeamSize ?? 16);
  const vehicles = state.vehicles;
  if (vehicles.length === 0) return;

  let leadY = vehicles[0].y;
  let maxTeamY = -Infinity;
  const teamCounts: Record<string, number> = {};
  let humanTeam: string | undefined;

  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (v.y < leadY) leadY = v.y;
    if (v.teamId !== 'NEUTRAL') {
      if (v.y > maxTeamY) maxTeamY = v.y;
      teamCounts[v.teamId] = (teamCounts[v.teamId] ?? 0) + 1;
    }
    if (v.controller === 'human') humanTeam = v.teamId;
  }

  const targetLap = Math.max(1, Math.floor(-leadY / state.map.lapLength) + 1);

  for (let lap = Math.max(1, targetLap); lap <= targetLap + 1; lap++) {
    const spawns = state.map.getStraySpawnsForLap(lap);
    for (let sIdx = 0; sIdx < spawns.length; sIdx++) {
      const sp = spawns[sIdx];
      if (state.spawnedStrayIds.has(sp.id)) continue;
      if (sp.y < leadY - state.map.lapLength * 1.4) continue;

      state.spawnedStrayIds.add(sp.id);
      const stray: VehicleEntity = {
        id: sp.id,
        teamId: 'NEUTRAL',
        controller: 'ai',
        chassisId: sp.chassisId,
        skinId: 'stray_neutral',
        roleId: 'runner',
        name: 'Neutral',
        x: sp.x,
        y: sp.y,
        vx: 0,
        vy: -130,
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
        lap,
        chainedCount: 1,
        isFullyChained: false,
        chainsBroken: 0,
        score: 0,
        modifiers: [],
        effectiveStats: {
          baseSpeed: 240,
          accel: 240,
          lateralSpeed: 210,
          pullPower: 1,
          towWeight: 1,
          bumpForceMultiply: 1,
          shielded: false,
        },
        aiTargetX: sp.x,
        aiRoleTimer: 0,
      };
      stray.effectiveStats = computeEffectiveStats(stray);
      vehicles.push(stray);
    }
  }

  // Cleanup old unrecruited neutral cars far behind trailing team car
  for (let i = vehicles.length - 1; i >= 0; i--) {
    const v = vehicles[i];
    if (v.teamId === 'NEUTRAL' && v.y > maxTeamY + 850) {
      vehicles.splice(i, 1);
    }
  }

  // Neutral capture: convert permanently to capturing team's palette & chain if < maxTeamSize
  const teamASkins = ['ally_sky', 'ally_cyan', 'panda_blue'];
  const teamBSkins = ['rival_crimson', 'rival_scarlet', 'rival_orange'];

  for (let i = 0; i < vehicles.length; i++) {
    const neutral = vehicles[i];
    if (neutral.teamId !== 'NEUTRAL') continue;

    for (let j = 0; j < vehicles.length; j++) {
      const candidate = vehicles[j];
      if (candidate.teamId === 'NEUTRAL' || candidate.capturedByTeamId !== null || candidate.stunTimer > 0) continue;
      const currentTeamSize = teamCounts[candidate.teamId] ?? 0;
      if (currentTeamSize >= maxTeamSize) continue;

      if (Math.hypot(candidate.x - neutral.x, candidate.y - neutral.y) <= CHAIN_JOIN_DIST) {
        neutral.teamId = candidate.teamId;
        neutral.capturedByTeamId = null;
        neutral.skinId =
          candidate.teamId === 'A'
            ? teamASkins[currentTeamSize % teamASkins.length]
            : teamBSkins[currentTeamSize % teamBSkins.length];
        neutral.roleId = currentTeamSize % 4 === 0 ? 'retriever' : currentTeamSize % 3 === 0 ? 'blocker' : 'runner';
        neutral.name = `${candidate.teamId}-${currentTeamSize + 1}`;
        neutral.chainLockTimer = 0;
        teamCounts[candidate.teamId] = currentTeamSize + 1;

        gameEvents.emit('STRAY_RECRUITED', {
          teamId: candidate.teamId,
          strayId: neutral.id,
          recruiterId: candidate.id,
          x: neutral.x,
          y: neutral.y,
        });

        if (candidate.teamId === humanTeam) {
          gameEvents.emit('BANNER_MESSAGE', {
            text: `CAR RECRUITED! (${currentTeamSize + 1}/${maxTeamSize})`,
            tone: 'blue',
            duration: 1.2,
          });
        }
        break;
      }
    }
  }
}

function captureDetachedEnemies(state: SimulationState, humanTeamId?: string): void {
  if (state.attractMode) return;
  const vehicles = state.vehicles;

  for (let i = 0; i < vehicles.length; i++) {
    const enemy = vehicles[i];
    if (
      enemy.teamId === 'NEUTRAL' ||
      enemy.capturedByTeamId !== null ||
      enemy.captureImmunityTimer > 0 ||
      enemy.effectiveStats.shielded ||
      enemy.chainedCount > 1
    ) {
      continue;
    }

    for (let j = 0; j < vehicles.length; j++) {
      const capturer = vehicles[j];
      if (
        capturer.teamId === 'NEUTRAL' ||
        capturer.teamId === enemy.teamId ||
        capturer.capturedByTeamId !== null ||
        capturer.stunTimer > 0
      ) {
        continue;
      }

      if (Math.hypot(capturer.x - enemy.x, capturer.y - enemy.y) <= CAPTURE_DIST) {
        enemy.capturedByTeamId = capturer.teamId;
        enemy.stunTimer = 0;
        enemy.chainLockTimer = 0;

        gameEvents.emit('CAPTIVE_CAPTURED', {
          captiveId: enemy.id,
          originalTeamId: enemy.teamId,
          capturerTeamId: capturer.teamId,
          x: enemy.x,
          y: enemy.y,
        });

        if (capturer.teamId === humanTeamId) {
          if (capturer.controller === 'human') capturer.score += 180;
          gameEvents.emit('BANNER_MESSAGE', {
            text: 'ENEMY CAPTURED ON TAIL!',
            tone: 'gold',
            duration: 1.3,
          });
        } else if (enemy.teamId === humanTeamId) {
          gameEvents.emit('BANNER_MESSAGE', {
            text: enemy.controller === 'human' ? 'CAPTURED! WAIT FOR RESCUE!' : 'TEAMMATE CAPTURED! SLICE TAIL!',
            tone: 'red',
            duration: 1.4,
          });
        }
        break;
      }
    }
  }
}

/**
 * Extensible mass-and-pull-power drag formula.
 * Adding cars (especially heavy captives) slows down the towing chain unless offset by pullPower.
 */
function applyTeamTowDrag(freeCluster: VehicleEntity[], captives: VehicleEntity[]): void {
  if (freeCluster.length <= 1 && captives.length === 0) {
    for (let i = 0; i < freeCluster.length; i++) {
      freeCluster[i].towSpeedMult = 1.0;
      freeCluster[i].towAccelMult = 1.0;
    }
    return;
  }

  let totalWeight = 0;
  let totalPull = 0;
  for (let i = 0; i < freeCluster.length; i++) {
    totalWeight += freeCluster[i].effectiveStats.towWeight;
    totalPull += freeCluster[i].effectiveStats.pullPower;
  }
  for (let i = 0; i < captives.length; i++) {
    totalWeight += captives[i].effectiveStats.towWeight * CAPTIVE_WEIGHT_MULT;
  }

  const loadRatio = totalWeight / Math.max(0.6, totalPull * 1.06);
  const excess = Math.max(0, loadRatio - 0.92);
  const speedMult = Math.max(0.64, 1.0 - excess * 0.24);
  const accelMult = Math.max(0.66, 1.0 - excess * 0.22);

  for (let i = 0; i < freeCluster.length; i++) {
    freeCluster[i].towSpeedMult = speedMult;
    freeCluster[i].towAccelMult = accelMult;
  }
}

export function updateChainsSystem(state: SimulationState, dt: number): void {
  spawnAndRecruitNeutralCars(state);

  state.chainLinks.length = 0;
  const nextActivePairs = new Set<string>();
  const vehicles = state.vehicles;
  let humanTeamId: string | undefined;

  const teamFreeBuckets = new Map<string, VehicleEntity[]>();
  const teamCaptiveBuckets = new Map<string, VehicleEntity[]>();

  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (v.controller === 'human') humanTeamId = v.teamId;
    v.towSpeedMult = 1.0;
    v.towAccelMult = 1.0;

    if (v.teamId === 'NEUTRAL') continue;

    if (v.capturedByTeamId !== null) {
      v.chainedCount = 1;
      v.isFullyChained = false;
      let capList = teamCaptiveBuckets.get(v.capturedByTeamId);
      if (!capList) {
        capList = [];
        teamCaptiveBuckets.set(v.capturedByTeamId, capList);
      }
      capList.push(v);
    } else {
      let freeList = teamFreeBuckets.get(v.teamId);
      if (!freeList) {
        freeList = [];
        teamFreeBuckets.set(v.teamId, freeList);
      }
      freeList.push(v);
    }
  }

  for (const [teamId, freeMembers] of teamFreeBuckets.entries()) {
    const eligible: VehicleEntity[] = [];
    for (let i = 0; i < freeMembers.length; i++) {
      const m = freeMembers[i];
      m.chainedCount = 1;
      m.isFullyChained = false;
      if (m.chainLockTimer <= 0 && m.stunTimer <= 0) {
        eligible.push(m);
      }
    }

    // Count total team size (including any teammates captured by enemy!)
    let totalTeamRoster = freeMembers.length;
    for (let i = 0; i < vehicles.length; i++) {
      if (vehicles[i].teamId === teamId && vehicles[i].capturedByTeamId !== null) {
        totalTeamRoster++;
      }
    }

    const visited = new Set<string>();
    let largestCluster: VehicleEntity[] = [];

    for (let s = 0; s < eligible.length; s++) {
      const startCar = eligible[s];
      if (visited.has(startCar.id)) continue;

      const cluster: VehicleEntity[] = [];
      const queue: VehicleEntity[] = [startCar];
      visited.add(startCar.id);
      let qHead = 0;

      while (qHead < queue.length) {
        const curr = queue[qHead++];
        cluster.push(curr);
        for (let c = 0; c < eligible.length; c++) {
          const cand = eligible[c];
          if (visited.has(cand.id)) continue;
          const d = Math.hypot(cand.x - curr.x, cand.y - curr.y);
          const pairKey = curr.id < cand.id ? `${curr.id}|${cand.id}` : `${cand.id}|${curr.id}`;
          const threshold = state.activeChainPairs.has(pairKey) ? CHAIN_SNAP_DIST : CHAIN_JOIN_DIST;
          if (d <= threshold) {
            visited.add(cand.id);
            queue.push(cand);
          }
        }
      }

      if (cluster.length > largestCluster.length) {
        largestCluster = cluster;
      }

      const isFull = cluster.length === totalTeamRoster && totalTeamRoster > 1;
      for (let i = 0; i < cluster.length; i++) {
        cluster[i].chainedCount = cluster.length;
        cluster[i].isFullyChained = isFull;
      }

      if (cluster.length >= 2) {
        cluster.sort((u, v) => u.y - v.y);

        for (let k = 0; k < cluster.length - 1; k++) {
          const front = cluster[k];
          const back = cluster[k + 1];
          const dx = back.x - front.x;
          const dy = back.y - front.y;
          const dist = Math.hypot(dx, dy) || 1;
          const pairKey = front.id < back.id ? `${front.id}|${back.id}` : `${back.id}|${front.id}`;

          if (dist >= CHAIN_SNAP_DIST - 2 && dt > 0) {
            front.chainLockTimer = 1.3;
            back.chainLockTimer = 1.3;
            if (!state.attractMode && teamId === humanTeamId) {
              gameEvents.emit('CHAIN_SNAPPED', {
                teamId,
                aId: front.id,
                bId: back.id,
                x: (front.x + back.x) * 0.5,
                y: (front.y + back.y) * 0.5,
              });
              gameEvents.emit('BANNER_MESSAGE', {
                text: 'CHAIN SNAPPED! OVERSTRETCHED',
                tone: 'red',
                duration: 1.4,
              });
            }
            continue;
          }

          nextActivePairs.add(pairKey);
          const tension = Math.max(
            0,
            Math.min(1, (dist - CHAIN_REST_DIST) / (CHAIN_SNAP_DIST - CHAIN_REST_DIST))
          );

          if (dt > 0 && dist > CHAIN_REST_DIST) {
            const nx = dx / dist;
            const ny = dy / dist;
            const stretch = dist - CHAIN_REST_DIST;
            const springK = 5.6;
            const pullPow = front.effectiveStats.pullPower;
            const backWeight = back.effectiveStats.towWeight;

            const pullAccel = (stretch * springK * pullPow) / Math.max(0.75, backWeight);
            back.vx -= nx * pullAccel * dt;
            back.vy -= ny * pullAccel * dt;

            const dragAccel = (stretch * springK * 0.28 * backWeight) / pullPow;
            front.vx += nx * dragAccel * dt;
            front.vy += ny * dragAccel * dt;
          }

          state.chainLinks.push({
            teamId,
            linkType: 'teammate',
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

    // Attach any captives held by this team strictly to the tail end (UNBREAKABLE by stretch!)
    const captives = teamCaptiveBuckets.get(teamId) ?? [];
    if (largestCluster.length > 0) {
      applyTeamTowDrag(largestCluster, captives);
    }

    if (captives.length > 0 && freeMembers.length > 0) {
      // Tail car is the trailing-most car of the largest free cluster (or trailing-most free member)
      let tailAnchor =
        largestCluster.length > 0 ? largestCluster[largestCluster.length - 1] : freeMembers[freeMembers.length - 1];
      if (largestCluster.length === 0) {
        for (let i = 0; i < freeMembers.length; i++) {
          if (freeMembers[i].y > tailAnchor.y) tailAnchor = freeMembers[i];
        }
      }

      let prevAnchor = tailAnchor;
      for (let c = 0; c < captives.length; c++) {
        const captive = captives[c];
        const dx = captive.x - prevAnchor.x;
        const dy = captive.y - prevAnchor.y;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = dx / dist;
        const ny = dy / dist;

        if (dt > 0) {
          if (dist > CAPTIVE_REST_DIST) {
            const stretch = dist - CAPTIVE_REST_DIST;
            const springK = 8.4;
            const pullPow = prevAnchor.effectiveStats.pullPower;
            const capWeight = captive.effectiveStats.towWeight * CAPTIVE_WEIGHT_MULT;

            const pullAccel = (stretch * springK * pullPow) / Math.max(0.85, capWeight * 0.7);
            captive.vx -= nx * pullAccel * dt;
            captive.vy -= ny * pullAccel * dt;

            // Towing counter-drag from captive weight
            const dragAccel = (stretch * springK * 0.25 * capWeight) / Math.max(0.7, pullPow);
            prevAnchor.vx += nx * dragAccel * dt;
            prevAnchor.vy += ny * dragAccel * dt;
          }

          // Hard-taut elastic clamp: captive link stretches taut without EVER snapping!
          if (dist > CAPTIVE_MAX_STRETCH) {
            captive.x = prevAnchor.x + nx * CAPTIVE_MAX_STRETCH;
            captive.y = prevAnchor.y + ny * CAPTIVE_MAX_STRETCH;
            captive.vx += (prevAnchor.vx - captive.vx) * 0.55;
            captive.vy += (prevAnchor.vy - captive.vy) * 0.55;
          }
        }

        const captiveTension = Math.max(
          0.15,
          Math.min(1, (dist - CAPTIVE_REST_DIST) / (CAPTIVE_MAX_STRETCH - CAPTIVE_REST_DIST))
        );

        state.chainLinks.push({
          teamId,
          linkType: 'captive',
          aId: prevAnchor.id,
          bId: captive.id,
          ax: prevAnchor.x,
          ay: prevAnchor.y,
          bx: captive.x,
          by: captive.y,
          dist,
          tension: captiveTension,
          fullChain: false,
        });

        prevAnchor = captive;
      }
    }
  }

  state.activeChainPairs = nextActivePairs;

  // Check if any detached enemy cars can be captured on close contact
  if (dt > 0) {
    captureDetachedEnemies(state, humanTeamId);
  }

  if (!state.attractMode && humanTeamId) {
    const humanFree = teamFreeBuckets.get(humanTeamId);
    let humanTotalRoster = 0;
    for (let i = 0; i < vehicles.length; i++) {
      if (vehicles[i].teamId === humanTeamId) humanTotalRoster++;
    }
    if (humanFree && humanTotalRoster > 1) {
      let maxChain = 0;
      for (let i = 0; i < humanFree.length; i++) {
        if (humanFree[i].chainedCount > maxChain) maxChain = humanFree[i].chainedCount;
      }
      if (maxChain === humanTotalRoster && state.prevHumanTeamChain < humanTotalRoster) {
        const lead = humanFree[0];
        gameEvents.emit('CHAIN_LOCKED', {
          teamId: humanTeamId,
          vehicleIds: humanFree.map((m) => m.id),
          count: maxChain,
          x: lead.x,
          y: lead.y,
        });
        gameEvents.emit('BANNER_MESSAGE', {
          text: `${maxChain}/${humanTotalRoster} CHAIN LOCKED!`,
          tone: 'blue',
          duration: 1.2,
        });
      }
      state.prevHumanTeamChain = maxChain;
    }
  }
}

export function checkChainSlicing(state: SimulationState): void {
  const links = state.chainLinks;
  const vehicles = state.vehicles;
  let humanTeamId: string | undefined;
  for (let i = 0; i < vehicles.length; i++) {
    if (vehicles[i].controller === 'human') {
      humanTeamId = vehicles[i].teamId;
      break;
    }
  }

  for (let i = 0; i < links.length; i++) {
    const link = links[i];

    if (link.linkType === 'captive') {
      // Slice-only rescue: ONLY a free member of the captive car's original team can slice this link!
      const captive = vehicles.find((v) => v.id === link.bId);
      if (!captive || captive.capturedByTeamId === null) continue;

      for (let j = 0; j < vehicles.length; j++) {
        const rescuer = vehicles[j];
        if (
          rescuer.id === captive.id ||
          rescuer.teamId !== captive.teamId ||
          rescuer.capturedByTeamId !== null ||
          rescuer.stunTimer > 0
        ) {
          continue;
        }
        const d = pointToSegmentDist(rescuer.x, rescuer.y, link.ax, link.ay, link.bx, link.by);
        if (d < 17) {
          const oldCapturer = captive.capturedByTeamId;
          captive.capturedByTeamId = null;
          captive.captureImmunityTimer = 1.5;
          captive.chainLockTimer = 0;
          captive.hitFlashTimer = 0.35;
          captive.vx += (captive.x >= link.ax ? 1 : -1) * 55;

          if (rescuer.controller === 'human') {
            rescuer.chainsBroken += 1;
            rescuer.score += 220;
          }

          gameEvents.emit('CAPTIVE_RESCUED', {
            captiveId: captive.id,
            rescuerId: rescuer.id,
            originalTeamId: captive.teamId,
            capturerTeamId: oldCapturer,
            x: captive.x,
            y: captive.y,
          });

          if (!state.attractMode && (captive.teamId === humanTeamId || oldCapturer === humanTeamId)) {
            gameEvents.emit('BANNER_MESSAGE', {
              text: captive.teamId === humanTeamId ? 'CAPTIVE RESCUED! +220' : 'RIVAL RESCUED THEIR CAPTIVE!',
              tone: captive.teamId === humanTeamId ? 'gold' : 'red',
              duration: 1.35,
            });
          }
          break;
        }
      }
      continue;
    }

    // Standard teammate link slicing by opposing team cars
    for (let j = 0; j < vehicles.length; j++) {
      const car = vehicles[j];
      if (car.teamId === 'NEUTRAL' || car.teamId === link.teamId || car.capturedByTeamId !== null || car.stunTimer > 0) {
        continue;
      }
      const d = pointToSegmentDist(car.x, car.y, link.ax, link.ay, link.bx, link.by);
      if (d < 13) {
        const a = vehicles.find((v) => v.id === link.aId);
        const b = vehicles.find((v) => v.id === link.bId);
        if (a && !a.effectiveStats.shielded && a.chainLockTimer <= 0) {
          applyChainBreakImpulse(state, car, a, true);
        }
        if (b && !b.effectiveStats.shielded && b.chainLockTimer <= 0) {
          b.chainLockTimer = 2.2;
          b.stunTimer = 0.85;
          b.hitFlashTimer = 0.55;
          b.vx += (b.x >= car.x ? 1 : -1) * 80;
        }
      }
    }
  }
}
