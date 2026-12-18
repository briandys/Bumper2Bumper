import { PowerUpSpec } from '../core/types';

export const POWERUP_REGISTRY: Record<string, PowerUpSpec> = {
  boost_cell: {
    id: 'boost_cell',
    label: 'Boost Cell',
    color: '#F59E0B',
    duration: 0,
    trigger: 'onPickup',
    effects: [{ boostChargeAdd: 50 }],
  },
  magnet_tow: {
    id: 'magnet_tow',
    label: 'Elastic Tow',
    color: '#38BDF8',
    duration: 6.5,
    trigger: 'onPickup',
    effects: [{ stat: 'pullPower', multiply: 1.6 }],
  },
  heavy_bumper: {
    id: 'heavy_bumper',
    label: 'Ram Shield',
    color: '#10B981',
    duration: 5.5,
    trigger: 'onPickup',
    effects: [{ bumpForceMultiply: 1.75, shield: true }],
  },
};
