import { gameEvents } from '../core/eventBus';
import { InputState, RulesetPlugin, SimulationState, VehicleEntity } from '../core/types';
import { CHASSIS_REGISTRY } from '../registries/chassis';

const BOOST_BURN_RATE = 26; // boostCharge consumed per second while holding boost

export function updateVehiclePhysics(
  state: SimulationState,
  vehicle: VehicleEntity,
  input: InputState,
  dt: number
): void {
  const chassis = CHASSIS_REGISTRY[vehicle.chassisId] ?? Object.values(CHASSIS_REGISTRY)[0];
  const stats = vehicle.effectiveStats;

  if (vehicle.stunTimer > 0) vehicle.stunTimer = Math.max(0, vehicle.stunTimer - dt);
  if (vehicle.slickTimer > 0) vehicle.slickTimer = Math.max(0, vehicle.slickTimer - dt);
  if (vehicle.chainLockTimer > 0) vehicle.chainLockTimer = Math.max(0, vehicle.chainLockTimer - dt);
  if (vehicle.hitFlashTimer > 0) vehicle.hitFlashTimer = Math.max(0, vehicle.hitFlashTimer - dt);
  if (vehicle.captureImmunityTimer > 0) {
    vehicle.captureImmunityTimer = Math.max(0, vehicle.captureImmunityTimer - dt);
  }

  const isCaptive = vehicle.capturedByTeamId !== null;

  // Power-up driven continuous boost while holding boost and boostCharge > 0
  const wantsBoost = !isCaptive && input.boost && vehicle.boostCharge > 0 && vehicle.stunTimer <= 0;
  if (wantsBoost) {
    const wasOff = vehicle.boostActiveTimer <= 0;
    vehicle.boostActiveTimer = 0.1;
    vehicle.boostCharge = Math.max(0, vehicle.boostCharge - BOOST_BURN_RATE * dt);
    if (wasOff && !state.attractMode && vehicle.controller === 'human') {
      gameEvents.emit('BOOST_TRIGGERED', {
        vehicleId: vehicle.id,
        x: vehicle.x,
        y: vehicle.y,
      });
    }
  } else {
    vehicle.boostActiveTimer = Math.max(0, vehicle.boostActiveTimer - dt);
  }

  const chainBonus = vehicle.isFullyChained ? 1.12 : 1.0;
  const stunMult = vehicle.stunTimer > 0 ? 0.54 : 1.0;
  const boostMult = vehicle.boostActiveTimer > 0 ? chassis.boostPower : 1.0;
  const maxForward = stats.baseSpeed * chainBonus * stunMult * boostMult * vehicle.towSpeedMult;

  // Normalized joyY: > 0 = forward acceleration, < -0.2 = brake/ease off
  const mag = Math.hypot(input.joyX, input.joyY);
  let throttle = 0;
  let braking = false;

  if (isCaptive && vehicle.controller === 'human') {
    // Human captives are dragged along automatically even with zero input (gentle roll assist)
    throttle = Math.max(0.45, input.joyY);
  } else if (input.joyY > 0.05) {
    throttle = Math.min(1, input.joyY);
  } else if (input.joyY < -0.22) {
    braking = true;
  } else if (mag > 0.15) {
    throttle = 0.62;
  }

  if (vehicle.boostActiveTimer > 0) {
    throttle = Math.max(throttle, 1.0);
  }

  let forwardSpeed = -vehicle.vy;
  if (braking) {
    forwardSpeed -= stats.accel * 1.35 * dt;
    if (forwardSpeed < 25) forwardSpeed = 25;
  } else if (throttle > 0) {
    forwardSpeed +=
      stats.accel *
      vehicle.towAccelMult *
      throttle *
      (vehicle.boostActiveTimer > 0 ? 1.45 : 1.0) *
      stunMult *
      dt;
  } else {
    forwardSpeed *= Math.pow(0.45, dt);
  }

  if (forwardSpeed > maxForward) {
    forwardSpeed -= (forwardSpeed - maxForward) * Math.min(1, dt * 4.5);
  }
  vehicle.vy = -Math.max(0, forwardSpeed);

  const surface = state.map.getSurfaceAt(vehicle.x, vehicle.y);
  if (surface === 'oil_slick' && vehicle.slickTimer <= 0.2) {
    vehicle.slickTimer = 1.25;
  }
  const themeFriction = state.theme.surfaceStyle.defaultSurfaceFriction;
  const isSlick = vehicle.slickTimer > 0 || surface === 'ice';
  const slickFactor = isSlick ? 1.32 : 1.0;
  const targetVx = input.joyX * stats.lateralSpeed * slickFactor * stunMult;
  const latResponse = (isSlick ? 3.2 : 11.5) * themeFriction;
  vehicle.vx += (targetVx - vehicle.vx) * Math.min(1, dt * latResponse);

  const targetTilt = Math.max(-0.24, Math.min(0.24, vehicle.vx / 480));
  vehicle.visualTilt += (targetTilt - vehicle.visualTilt) * Math.min(1, dt * 12);

  vehicle.x += vehicle.vx * dt;
  vehicle.y += vehicle.vy * dt;

  const progress = state.map.getProgressAt(vehicle.x, vehicle.y);
  vehicle.lap = progress.lap;
  const bounds = state.map.getBoundsAt(progress.lapProgress);

  // Outer guardrails using geometry-agnostic TrackBounds
  const r = chassis.hitboxRadius;
  if (vehicle.x < bounds.leftEdgeX + r) {
    vehicle.x = bounds.leftEdgeX + r;
    if (vehicle.vx < 0) vehicle.vx = -vehicle.vx * 0.4;
    if (!state.attractMode && vehicle.controller === 'human' && Math.abs(vehicle.vx) > 35) {
      gameEvents.emit('VEHICLE_BUMP', {
        victimId: vehicle.id,
        force: Math.abs(vehicle.vx),
        x: vehicle.x,
        y: vehicle.y,
        hitWall: true,
      });
    }
  } else if (vehicle.x > bounds.rightEdgeX - r) {
    vehicle.x = bounds.rightEdgeX - r;
    if (vehicle.vx > 0) vehicle.vx = -vehicle.vx * 0.4;
    if (!state.attractMode && vehicle.controller === 'human' && Math.abs(vehicle.vx) > 35) {
      gameEvents.emit('VEHICLE_BUMP', {
        victimId: vehicle.id,
        force: Math.abs(vehicle.vx),
        x: vehicle.x,
        y: vehicle.y,
        hitWall: true,
      });
    }
  }

  // Median barriers
  const medians = state.map.getMediansAround(vehicle.y);
  const mHalf = 14 + r;
  for (const seg of medians) {
    if (vehicle.y >= seg.yStart - 6 && vehicle.y <= seg.yEnd + 6 && Math.abs(vehicle.x) < mHalf) {
      const dSide = mHalf - Math.abs(vehicle.x);
      const dBot = Math.abs(vehicle.y - (seg.yEnd + 6));
      if (dBot < dSide && vehicle.y > seg.yEnd - 4) {
        vehicle.y = seg.yEnd + 7;
        vehicle.vy = Math.max(-45, vehicle.vy * 0.4);
      } else {
        const sign = vehicle.x >= 0 ? 1 : -1;
        vehicle.x = sign * mHalf;
        vehicle.vx = sign * Math.abs(vehicle.vx) * 0.45;
      }
      if (!state.attractMode) {
        gameEvents.emit('VEHICLE_BUMP', {
          victimId: vehicle.id,
          force: 55,
          x: vehicle.x,
          y: vehicle.y,
          hitWall: true,
        });
      }
    }
  }

  // Road obstacles
  const obstacles = state.map.getObstaclesAround(vehicle.y);
  for (const obs of obstacles) {
    const halfW = obs.width / 2 + r;
    const halfH = obs.height / 2 + 10;
    if (Math.abs(vehicle.x - obs.x) < halfW && Math.abs(vehicle.y - obs.y) < halfH) {
      if (obs.kind === 'slick') {
        if (vehicle.slickTimer <= 0.2) vehicle.slickTimer = 1.25;
      } else if (obs.kind === 'cones') {
        if (vehicle.hitFlashTimer <= 0) {
          vehicle.vy *= 0.78;
          vehicle.hitFlashTimer = 0.25;
          if (!state.attractMode) {
            gameEvents.emit('VEHICLE_BUMP', {
              victimId: vehicle.id,
              force: 40,
              x: obs.x,
              y: obs.y,
              hitWall: true,
            });
          }
        }
      } else {
        const pushX = vehicle.x >= obs.x ? 1 : -1;
        if (vehicle.y > obs.y) {
          vehicle.y = obs.y + halfH + 2;
          vehicle.vy = -55;
        } else {
          vehicle.x = obs.x + pushX * (halfW + 2);
        }
        if (vehicle.stunTimer <= 0) {
          vehicle.stunTimer = 0.7;
          vehicle.hitFlashTimer = 0.5;
          if (!state.attractMode) {
            gameEvents.emit('VEHICLE_BUMP', {
              victimId: vehicle.id,
              force: 75,
              x: vehicle.x,
              y: vehicle.y,
              hitWall: true,
            });
          }
        }
      }
    }
  }
}

export function resolveVehicleCollisions(state: SimulationState, ruleset: RulesetPlugin): void {
  const vehicles = state.vehicles;
  for (let i = 0; i < vehicles.length; i++) {
    for (let j = i + 1; j < vehicles.length; j++) {
      const a = vehicles[i];
      const b = vehicles[j];
      const rA = CHASSIS_REGISTRY[a.chassisId]?.hitboxRadius ?? 12;
      const rB = CHASSIS_REGISTRY[b.chassisId]?.hitboxRadius ?? 12;
      const minDist = rA + rB - 1;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 0 && dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minDist - dist) * 0.5;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const velAlongNormal = rvx * nx + rvy * ny;

        if (velAlongNormal < 0) {
          const isOpposite = a.teamId !== b.teamId && a.teamId !== 'NEUTRAL' && b.teamId !== 'NEUTRAL';
          const bounce = isOpposite ? 1.15 : 0.65;
          const massA = CHASSIS_REGISTRY[a.chassisId]?.mass ?? 1;
          const massB = CHASSIS_REGISTRY[b.chassisId]?.mass ?? 1;
          const impulse = (-bounce * velAlongNormal) / (massA + massB);

          a.vx -= impulse * massB * nx;
          a.vy -= impulse * massB * ny;
          b.vx += impulse * massA * nx;
          b.vy += impulse * massA * ny;

          ruleset.onCollision(state, a, b, Math.abs(velAlongNormal));
        }
      }
    }
  }
}
