import { gameEvents } from '../../core/eventBus';
import { RulesetPlugin, SimulationState, VehicleEntity } from '../../core/types';
import { applyChainBreakImpulse } from '../../systems/chains';
import { SCORING_REGISTRY } from '../scoring';

const APPROACH_THRESHOLDS = [
  { step: 3, dist: 420 },
  { step: 2, dist: 270 },
  { step: 1, dist: 130 },
];

export const chainSprintRuleset: RulesetPlugin = {
  id: 'chain_sprint',
  name: 'Endless Chain Sprint',

  onMatchStart(state: SimulationState): void {
    state.highestHumanLap = 1;
    state.prevHumanTeamChain = 4;
    state.awardedLapGates.clear();
    state.warnedIncompleteLaps.clear();
    state.lastApproachLapGate = 0;
    state.lastApproachStep = 0;
    state.lastApproachTimeMs = 0;
    state.teamScoreByTeam = { A: 0, B: 0 };

    if (!state.attractMode) {
      gameEvents.emit('BANNER_MESSAGE', {
        text: 'LAPS 1-10 · OPEN CROSSING!',
        tone: 'gold',
        duration: 1.6,
      });
    }
  },

  onTick(state: SimulationState): void {
    if (state.attractMode) return;
    let human: VehicleEntity | undefined;
    for (let i = 0; i < state.vehicles.length; i++) {
      if (state.vehicles[i].controller === 'human') {
        human = state.vehicles[i];
        break;
      }
    }
    if (!human) return;

    const humanProgress = state.map.getProgressAt(human.x, human.y);
    if (humanProgress.lap > state.highestHumanLap) {
      state.highestHumanLap = humanProgress.lap;
      human.lap = humanProgress.lap;
    }

    // Approaching lap line proximity ticks (3..2..1) for human's team lead car
    let humanLead = human;
    for (let i = 0; i < state.vehicles.length; i++) {
      const v = state.vehicles[i];
      if (v.teamId === human.teamId && v.y < humanLead.y) {
        humanLead = v;
      }
    }
    const leadProgress = state.map.getProgressAt(humanLead.x, humanLead.y);
    const nextGate = leadProgress.lap;
    const distToGate = (1 - leadProgress.lapProgress) * state.map.lapLength;

    if (nextGate !== state.lastApproachLapGate) {
      state.lastApproachLapGate = nextGate;
      state.lastApproachStep = 4;
    }
    for (let t = 0; t < APPROACH_THRESHOLDS.length; t++) {
      const th = APPROACH_THRESHOLDS[t];
      if (
        distToGate <= th.dist &&
        distToGate > 14 &&
        th.step < state.lastApproachStep &&
        state.elapsedMs - state.lastApproachTimeMs >= 240
      ) {
        state.lastApproachStep = th.step;
        state.lastApproachTimeMs = state.elapsedMs;
        gameEvents.emit('LAP_APPROACH_TICK', {
          teamId: human.teamId,
          lap: nextGate + 1,
          step: th.step,
          distance: distToGate,
        });
        break;
      }
    }

    // Pluggable ScoringPolicy lap evaluation
    const policyId = state.config.ruleOverrides?.scoringPolicy ?? 'strict_all_linked';
    const policy = SCORING_REGISTRY[policyId] ?? SCORING_REGISTRY.strict_all_linked;

    const teamIds = ['A', 'B'];
    for (let t = 0; t < teamIds.length; t++) {
      const teamId = teamIds[t];
      let memberCount = 0;
      let largestClusterSize = 0;
      let teammatesHeldCaptive = 0;
      let leadCar: VehicleEntity | null = null;
      let allLinked = true;

      for (let i = 0; i < state.vehicles.length; i++) {
        const v = state.vehicles[i];
        if (v.teamId !== teamId) continue;
        memberCount++;
        if (v.capturedByTeamId !== null) {
          teammatesHeldCaptive++;
          allLinked = false;
        } else {
          if (!v.isFullyChained) allLinked = false;
          if (v.chainedCount > largestClusterSize) largestClusterSize = v.chainedCount;
        }
        if (!leadCar || v.y < leadCar.y) leadCar = v;
      }
      if (memberCount === 0 || !leadCar) continue;

      const leadProg = state.map.getProgressAt(leadCar.x, leadCar.y);
      const crossedGateNum = leadProg.lap - 1;
      if (crossedGateNum < 1) continue;

      const gateKey = policy.allowMultipleTeamsPerGate ? `${teamId}:${crossedGateNum}` : `GLOBAL:${crossedGateNum}`;
      if (state.awardedLapGates.has(gateKey)) continue;

      const nextLap = crossedGateNum + 1;
      const prevStage = state.map.getStageForLap(crossedGateNum);
      const nextStage = state.map.getStageForLap(nextLap);
      const stageChanged = nextStage !== prevStage;
      const stageLabel = state.map.getStageLabel(nextStage);

      const evaluation = policy.evaluateLapCrossing({
        teamId,
        humanTeamId: human.teamId,
        lapGate: crossedGateNum,
        nextLap,
        memberCount,
        largestClusterSize,
        allLinked,
        teammatesHeldCaptive,
        nextStage,
        stageLabel,
      });

      if (evaluation.awarded) {
        state.awardedLapGates.add(gateKey);
        state.teamScoreByTeam[teamId] = (state.teamScoreByTeam[teamId] ?? 0) + evaluation.points;
        if (teamId === human.teamId) {
          human.score += evaluation.points;
        }

        gameEvents.emit('GOAL_OR_LAP', {
          teamId,
          lap: nextLap,
          awarded: true,
          stage: nextStage,
          stageChanged,
          score: human.score,
        });

        if (stageChanged && teamId === human.teamId) {
          gameEvents.emit('BANNER_MESSAGE', {
            text: `LAP ${nextLap} · ${stageLabel.toUpperCase()}!`,
            tone: 'gold',
            duration: 2.2,
          });
        } else if (evaluation.bannerText) {
          gameEvents.emit('BANNER_MESSAGE', {
            text: evaluation.bannerText,
            tone: evaluation.bannerTone ?? 'blue',
            duration: 1.4,
          });
        }
      } else if (teamId === human.teamId && !state.warnedIncompleteLaps.has(crossedGateNum)) {
        state.warnedIncompleteLaps.add(crossedGateNum);
        gameEvents.emit('GOAL_OR_LAP', {
          teamId,
          lap: nextLap,
          awarded: false,
          reason: evaluation.reason === 'CAPTIVE_HELD' ? 'INCOMPLETE_CHAIN' : evaluation.reason,
          stage: nextStage,
          stageChanged: false,
          score: human.score,
        });
        gameEvents.emit('BANNER_MESSAGE', {
          text: evaluation.bannerText ?? 'LINK ALL CARS! 0 PTS',
          tone: evaluation.bannerTone ?? 'red',
          duration: 1.5,
        });
      }
    }
  },

  onCollision(state: SimulationState, entityA: VehicleEntity, entityB: VehicleEntity, relSpeed: number): void {
    if (entityA.teamId === 'NEUTRAL' || entityB.teamId === 'NEUTRAL') return;
    if (entityA.teamId === entityB.teamId || relSpeed < 28) return;

    const aInvading = state.map.teamLanes[entityA.teamId]
      ? Math.abs(entityA.x - state.map.teamLanes[entityA.teamId].centerX) > 95
      : false;
    const bInvading = state.map.teamLanes[entityB.teamId]
      ? Math.abs(entityB.x - state.map.teamLanes[entityB.teamId].centerX) > 95
      : false;

    const aScore =
      (Math.hypot(entityA.vx, entityA.vy) + (entityA.boostActiveTimer > 0 ? 70 : 0)) *
      entityA.effectiveStats.bumpForceMultiply;
    const bScore =
      (Math.hypot(entityB.vx, entityB.vy) + (entityB.boostActiveTimer > 0 ? 70 : 0)) *
      entityB.effectiveStats.bumpForceMultiply;

    let attacker = entityA;
    let victim = entityB;
    if (bInvading && !aInvading) {
      attacker = entityB;
      victim = entityA;
    } else if (aInvading === bInvading && bScore > aScore) {
      attacker = entityB;
      victim = entityA;
    }

    if (victim.effectiveStats.shielded) {
      gameEvents.emit('VEHICLE_BUMP', {
        attackerId: attacker.id,
        victimId: victim.id,
        force: relSpeed,
        x: victim.x,
        y: victim.y,
      });
      return;
    }

    applyChainBreakImpulse(state, attacker, victim, false);
  },

  checkWinCondition(): { finished: boolean; winnerTeamId?: string } | null {
    return null;
  },
};
