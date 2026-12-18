import { ScoringPolicyId, StageKind } from '../core/types';

export interface ScoringContext {
  teamId: string;
  humanTeamId: string;
  lapGate: number;
  nextLap: number;
  memberCount: number;
  largestClusterSize: number;
  allLinked: boolean;
  teammatesHeldCaptive: number;
  nextStage: StageKind;
  stageLabel: string;
}

export interface ScoringEvaluation {
  awarded: boolean;
  points: number;
  bannerText?: string;
  bannerTone?: 'gold' | 'red' | 'blue';
  reason?: 'INCOMPLETE_CHAIN' | 'CAPTIVE_HELD' | 'ALREADY_CLAIMED';
}

export interface ScoringPolicy {
  id: ScoringPolicyId;
  name: string;
  description: string;
  allowMultipleTeamsPerGate: boolean;
  evaluateLapCrossing: (ctx: ScoringContext) => ScoringEvaluation;
}

export const SCORING_REGISTRY: Record<ScoringPolicyId, ScoringPolicy> = {
  strict_all_linked: {
    id: 'strict_all_linked',
    name: 'Strict All-Linked',
    description: '0 pts unless all teammates are linked with no teammates held captive; first complete team claims the lap.',
    allowMultipleTeamsPerGate: false,
    evaluateLapCrossing: (ctx) => {
      if (ctx.teammatesHeldCaptive > 0) {
        return {
          awarded: false,
          points: 0,
          reason: 'CAPTIVE_HELD',
          bannerText: 'RESCUE CAPTIVE! 0 PTS',
          bannerTone: 'red',
        };
      }
      if (!ctx.allLinked || ctx.memberCount < 2) {
        return {
          awarded: false,
          points: 0,
          reason: 'INCOMPLETE_CHAIN',
          bannerText: 'LINK ALL CARS! 0 PTS',
          bannerTone: 'red',
        };
      }
      const points = 200 * ctx.memberCount;
      return {
        awarded: true,
        points,
        bannerText:
          ctx.teamId === ctx.humanTeamId
            ? `LAP ${ctx.nextLap} COMPLETE! +${points} PTS`
            : `TEAM ${ctx.teamId} CLAIMED LAP ${ctx.nextLap}!`,
        bannerTone: ctx.teamId === ctx.humanTeamId ? 'blue' : 'red',
      };
    },
  },

  linked_count_bonus: {
    id: 'linked_count_bonus',
    name: 'Linked Count Bonus',
    description: 'Awards points per linked car at every lap crossing, even when partially linked.',
    allowMultipleTeamsPerGate: true,
    evaluateLapCrossing: (ctx) => {
      const linkedCars = Math.max(1, ctx.largestClusterSize);
      const fullBonus = ctx.allLinked && ctx.teammatesHeldCaptive === 0 ? 150 : 0;
      const points = linkedCars * 120 + fullBonus;
      return {
        awarded: true,
        points,
        bannerText:
          ctx.teamId === ctx.humanTeamId
            ? `LAP ${ctx.nextLap} · ${linkedCars}/${ctx.memberCount} LINKED +${points}`
            : undefined,
        bannerTone: fullBonus > 0 ? 'gold' : 'blue',
      };
    },
  },
};

export const SCORING_LIST: ScoringPolicy[] = Object.values(SCORING_REGISTRY);
