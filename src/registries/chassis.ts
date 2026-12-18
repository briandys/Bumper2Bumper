import { ChassisSpec } from '../core/types';

export const CHASSIS_REGISTRY: Record<string, ChassisSpec> = {
  ae86: {
    id: 'ae86',
    name: 'Panda 86',
    subtitle: 'Balanced All-Rounder',
    baseSpeed: 248,
    accel: 265,
    lateralSpeed: 230,
    mass: 1.0,
    towWeight: 1.0,
    hitboxRadius: 9.5,
    pullPower: 1.08,
    boostPower: 1.32,
    stats: { speed: 4, pull: 3, handling: 5 },
  },
  rx7: {
    id: 'rx7',
    name: 'Apex FD',
    subtitle: 'High-Speed Sprinter',
    baseSpeed: 272,
    accel: 250,
    lateralSpeed: 215,
    mass: 0.95,
    towWeight: 0.95,
    hitboxRadius: 9.5,
    pullPower: 0.92,
    boostPower: 1.38,
    stats: { speed: 5, pull: 2, handling: 4 },
  },
  rally510: {
    id: 'rally510',
    name: 'Baja 510',
    subtitle: 'Heavy Chain Tractor',
    baseSpeed: 238,
    accel: 282,
    lateralSpeed: 210,
    mass: 1.25,
    towWeight: 1.35,
    hitboxRadius: 10,
    pullPower: 1.42,
    boostPower: 1.28,
    stats: { speed: 3, pull: 5, handling: 4 },
  },
};

export const CHASSIS_LIST: ChassisSpec[] = Object.values(CHASSIS_REGISTRY);
