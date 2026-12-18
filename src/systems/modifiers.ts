import { gameEvents } from '../core/eventBus';
import { EffectiveStats, SimulationState, VehicleEntity } from '../core/types';
import { CHASSIS_REGISTRY } from '../registries/chassis';
import { POWERUP_REGISTRY } from '../registries/powerups';

export function computeEffectiveStats(vehicle: VehicleEntity): EffectiveStats {
  const chassis = CHASSIS_REGISTRY[vehicle.chassisId] ?? Object.values(CHASSIS_REGISTRY)[0];

  const stats: EffectiveStats = {
    baseSpeed: chassis.baseSpeed,
    accel: chassis.accel,
    lateralSpeed: chassis.lateralSpeed,
    pullPower: chassis.pullPower,
    towWeight: chassis.towWeight,
    bumpForceMultiply: 1.0,
    shielded: false,
  };

  for (const mod of vehicle.modifiers) {
    for (const eff of mod.effects) {
      if (eff.shield) stats.shielded = true;
      if (eff.bumpForceMultiply !== undefined) {
        stats.bumpForceMultiply *= eff.bumpForceMultiply;
      }
      if (eff.stat) {
        if (eff.stat === 'bumpForce') {
          if (eff.multiply !== undefined) stats.bumpForceMultiply *= eff.multiply;
          if (eff.add !== undefined) stats.bumpForceMultiply += eff.add;
        } else {
          if (eff.multiply !== undefined) stats[eff.stat] *= eff.multiply;
          if (eff.add !== undefined) stats[eff.stat] += eff.add;
        }
      }
    }
  }

  // Active boost also increases pullPower so boosting lets you tow harder
  if (vehicle.boostActiveTimer > 0) {
    stats.pullPower *= 1.25;
  }

  return stats;
}

export function updateModifiersSystem(state: SimulationState, dt: number): void {
  const enabled = state.config.enabledPowerUps;

  for (const vehicle of state.vehicles) {
    for (let i = vehicle.modifiers.length - 1; i >= 0; i--) {
      vehicle.modifiers[i].remaining -= dt;
      if (vehicle.modifiers[i].remaining <= 0) {
        vehicle.modifiers.splice(i, 1);
      }
    }

    if (enabled.length > 0 && !state.attractMode && vehicle.teamId !== 'NEUTRAL') {
      const pads = state.map.getPowerUpPadsAround(vehicle.y, enabled);
      for (const pad of pads) {
        if (state.collectedPadIds.has(pad.id)) continue;
        if (Math.hypot(vehicle.x - pad.x, vehicle.y - pad.y) < 25) {
          const spec = POWERUP_REGISTRY[pad.powerUpId];
          if (!spec) continue;
          state.collectedPadIds.add(pad.id);

          let boostAdded = 0;
          const timedEffects = spec.effects.filter((eff) => {
            if (eff.boostChargeAdd !== undefined) {
              boostAdded += eff.boostChargeAdd;
              return false;
            }
            return true;
          });

          if (boostAdded > 0) {
            // Stack boost charge indefinitely on pickup
            vehicle.boostCharge += boostAdded;
          }

          if (timedEffects.length > 0 && spec.duration > 0) {
            const existingIdx = vehicle.modifiers.findIndex((m) => m.powerUpId === spec.id);
            const nextMod = {
              powerUpId: spec.id,
              label: spec.label,
              color: spec.color,
              remaining: spec.duration,
              effects: timedEffects,
            };
            if (existingIdx >= 0) vehicle.modifiers[existingIdx] = nextMod;
            else vehicle.modifiers.push(nextMod);
          }

          gameEvents.emit('POWERUP_COLLECTED', {
            vehicleId: vehicle.id,
            powerUpId: spec.id,
            color: spec.color,
            x: pad.x,
            y: pad.y,
          });

          if (vehicle.controller === 'human') {
            gameEvents.emit('BANNER_MESSAGE', {
              text: boostAdded > 0 ? `+${boostAdded} BOOST CELL!` : `${spec.label.toUpperCase()} ACTIVE!`,
              tone: boostAdded > 0 ? 'gold' : 'blue',
              duration: 1.2,
            });
          }
        }
      }
    }

    vehicle.effectiveStats = computeEffectiveStats(vehicle);
  }
}
