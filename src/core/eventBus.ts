import { StageKind } from './types';

export interface GameEventMap {
  VEHICLE_BUMP: {
    attackerId?: string;
    victimId: string;
    force: number;
    x: number;
    y: number;
    hitWall?: boolean;
  };
  CHAIN_LOCKED: {
    teamId: string;
    vehicleIds: string[];
    count: number;
    x: number;
    y: number;
  };
  CHAIN_BROKEN: {
    attackerId: string;
    victimIds: string[];
    sliced: boolean;
    byTeamId: string;
    victimTeamId: string;
    x: number;
    y: number;
  };
  CHAIN_SNAPPED: {
    teamId: string;
    aId: string;
    bId: string;
    x: number;
    y: number;
  };
  STRAY_RECRUITED: {
    teamId: string;
    strayId: string;
    recruiterId: string;
    x: number;
    y: number;
  };
  CAPTIVE_CAPTURED: {
    captiveId: string;
    originalTeamId: string;
    capturerTeamId: string;
    x: number;
    y: number;
  };
  CAPTIVE_RESCUED: {
    captiveId: string;
    rescuerId: string;
    originalTeamId: string;
    capturerTeamId: string;
    x: number;
    y: number;
  };
  POWERUP_COLLECTED: {
    vehicleId: string;
    powerUpId: string;
    color: string;
    x: number;
    y: number;
  };
  GOAL_OR_LAP: {
    teamId: string;
    lap: number;
    awarded: boolean;
    reason?: 'INCOMPLETE_CHAIN' | 'ALREADY_CLAIMED';
    stage: StageKind;
    stageChanged: boolean;
    score: number;
  };
  LAP_APPROACH_TICK: {
    teamId: string;
    lap: number;
    step: number;
    distance: number;
  };
  BOOST_TRIGGERED: {
    vehicleId: string;
    x: number;
    y: number;
  };
  COUNTDOWN_TICK: {
    value: number;
  };
  BANNER_MESSAGE: {
    text: string;
    tone: 'gold' | 'red' | 'blue';
    duration?: number;
  };
}

export type GameEventName = keyof GameEventMap;
type Listener<K extends GameEventName> = (payload: GameEventMap[K]) => void;

class EventBus {
  private listeners = new Map<GameEventName, Set<Listener<GameEventName>>>();

  public on<K extends GameEventName>(event: K, fn: Listener<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn as Listener<GameEventName>);
    return () => {
      set?.delete(fn as Listener<GameEventName>);
    };
  }

  public emit<K extends GameEventName>(event: K, payload: GameEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      fn(payload);
    }
  }

  public clear(): void {
    this.listeners.clear();
  }
}

export const gameEvents = new EventBus();
