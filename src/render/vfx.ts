import { gameEvents } from '../core/eventBus';
import { TrackThemeConfig, VehicleEntity } from '../core/types';

export interface SkidMark {
  active: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

export const MAX_PARTICLES = 60;
export const MAX_SKID_MARKS = 80;

export class VfxManager {
  public particles: Particle[] = [];
  public readonly skidMarks: SkidMark[];
  public shakeTimer = 0;
  public shakeIntensity = 0;
  public lapFlash: { lapGate: number; timer: number } | null = null;

  private skidHead = 0;
  private prevPositions = new Map<string, { x: number; y: number }>();
  private unsubscribes: Array<() => void> = [];
  private cullAccum = 0;

  constructor() {
    this.skidMarks = new Array<SkidMark>(MAX_SKID_MARKS);
    for (let i = 0; i < MAX_SKID_MARKS; i++) {
      this.skidMarks[i] = { active: false, x1: 0, y1: 0, x2: 0, y2: 0 };
    }
  }

  public get activeSkidCount(): number {
    let count = 0;
    for (let i = 0; i < MAX_SKID_MARKS; i++) {
      if (this.skidMarks[i].active) count++;
    }
    return count;
  }

  public attachEventListeners(): void {
    this.detachEventListeners();
    this.unsubscribes = [
      gameEvents.on('VEHICLE_BUMP', (e) => {
        this.spawnParticles(e.x, e.y, e.hitWall ? 4 : 6, '#FACC15', 65);
        if (e.force > 50) {
          this.triggerShake(0.14, 2.5);
        }
      }),
      gameEvents.on('CHAIN_BROKEN', (e) => {
        this.spawnParticles(e.x, e.y, 8, '#F59E0B', 90);
        this.triggerShake(0.18, 3);
      }),
      gameEvents.on('CHAIN_SNAPPED', (e) => {
        this.spawnParticles(e.x, e.y, 7, '#F87171', 75);
        this.triggerShake(0.14, 2.2);
      }),
      gameEvents.on('STRAY_RECRUITED', (e) => {
        this.spawnParticles(e.x, e.y, 7, '#38BDF8', 70);
      }),
      gameEvents.on('CAPTIVE_CAPTURED', (e) => {
        this.spawnParticles(e.x, e.y, 8, '#F59E0B', 80);
        this.triggerShake(0.14, 2.4);
      }),
      gameEvents.on('CAPTIVE_RESCUED', (e) => {
        this.spawnParticles(e.x, e.y, 10, '#10B981', 90);
        this.triggerShake(0.14, 2.2);
      }),
      gameEvents.on('POWERUP_COLLECTED', (e) => {
        this.spawnParticles(e.x, e.y, 7, e.color, 70);
      }),
      gameEvents.on('BOOST_TRIGGERED', (e) => {
        this.spawnParticles(e.x, e.y + 10, 4, '#F59E0B', 45);
      }),
      gameEvents.on('GOAL_OR_LAP', (e) => {
        if (!e.awarded) {
          this.lapFlash = { lapGate: Math.max(1, e.lap - 1), timer: 1.1 };
          this.triggerShake(0.16, 2.2);
        }
      }),
    ];
  }

  public detachEventListeners(): void {
    for (const fn of this.unsubscribes) fn();
    this.unsubscribes = [];
  }

  public reset(): void {
    this.particles.length = 0;
    for (let i = 0; i < MAX_SKID_MARKS; i++) {
      this.skidMarks[i].active = false;
    }
    this.skidHead = 0;
    this.prevPositions.clear();
    this.shakeTimer = 0;
    this.lapFlash = null;
  }

  private triggerShake(duration: number, intensity: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  private pushSkid(x1: number, y1: number, x2: number, y2: number): void {
    const slot = this.skidMarks[this.skidHead];
    slot.active = true;
    slot.x1 = x1;
    slot.y1 = y1;
    slot.x2 = x2;
    slot.y2 = y2;
    this.skidHead = (this.skidHead + 1) % MAX_SKID_MARKS;
  }

  private spawnParticles(x: number, y: number, count: number, color: string, spreadSpeed: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) return;
      const ang = Math.random() * Math.PI * 2;
      const spd = Math.random() * spreadSpeed;
      const life = 0.2 + Math.random() * 0.22;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: Math.random() > 0.5 ? 3 : 2,
        life,
        maxLife: life,
        color,
      });
    }
  }

  public update(dt: number, vehicles: readonly VehicleEntity[], theme?: TrackThemeConfig): void {
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    if (this.lapFlash) {
      this.lapFlash.timer -= dt;
      if (this.lapFlash.timer <= 0) this.lapFlash = null;
    }

    const dustColor = theme?.surfaceStyle.tireDustColor ?? '#CBD5E1';
    let maxCarY = -Infinity;

    for (let i = 0; i < vehicles.length; i++) {
      const car = vehicles[i];
      if (car.y > maxCarY) maxCarY = car.y;

      const prev = this.prevPositions.get(car.id);
      const forwardSpd = -car.vy;
      if (prev && Math.abs(car.vx) > 95 && forwardSpd > 85) {
        this.pushSkid(prev.x - 5, prev.y + 6, car.x - 5, car.y + 6);
        this.pushSkid(prev.x + 5, prev.y + 6, car.x + 5, car.y + 6);
        if (Math.random() < 0.35) {
          this.spawnParticles(car.x, car.y + 8, 1, dustColor, 16);
        }
      }
      if (car.boostActiveTimer > 0 && Math.random() < 0.55) {
        this.spawnParticles(car.x, car.y + 11, 1, Math.random() > 0.4 ? '#F59E0B' : '#EF4444', 28);
      }
      if (car.stunTimer > 0 && Math.random() < 0.3) {
        this.spawnParticles(car.x, car.y, 1, '#94A3B8', 20);
      }

      if (prev) {
        prev.x = car.x;
        prev.y = car.y;
      } else {
        this.prevPositions.set(car.id, { x: car.x, y: car.y });
      }
    }

    // Swap-and-pop dead particles (O(1))
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.life -= dt;
      if (p.life <= 0) {
        const last = this.particles.pop()!;
        if (i < this.particles.length) {
          this.particles[i] = last;
        }
      }
    }

    // Deactivate skid marks far behind camera without allocating
    this.cullAccum += dt;
    if (this.cullAccum >= 0.4) {
      this.cullAccum = 0;
      const cullY = maxCarY + 460;
      for (let i = 0; i < MAX_SKID_MARKS; i++) {
        if (this.skidMarks[i].active && this.skidMarks[i].y1 > cullY) {
          this.skidMarks[i].active = false;
        }
      }
      if (this.prevPositions.size > vehicles.length + 6) {
        for (const key of this.prevPositions.keys()) {
          let found = false;
          for (let j = 0; j < vehicles.length; j++) {
            if (vehicles[j].id === key) {
              found = true;
              break;
            }
          }
          if (!found) this.prevPositions.delete(key);
        }
      }
    }
  }
}
