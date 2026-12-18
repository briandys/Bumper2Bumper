import { ChainLink, FloatingJoystickVisual, RenderSnapshot } from '../core/types';
import { POWERUP_REGISTRY } from '../registries/powerups';
import { SKIN_REGISTRY } from '../registries/skins';
import { getCaptiveLockSprite, getCarSprite, getRoadsidePropSprite } from './sprites';
import { VfxManager } from './vfx';

const UP_ANGLE = -Math.PI / 2;

export class CanvasRenderer {
  public render(ctx: CanvasRenderingContext2D, snapshot: RenderSnapshot, vfx: VfxManager): void {
    ctx.imageSmoothingEnabled = false;

    const { viewWidth, viewHeight, camY, map, theme, elapsedMs } = snapshot;
    const tc = theme.colors;
    let sx = Math.round(-viewWidth / 2);
    let sy = Math.round(camY);

    if (vfx.shakeTimer > 0) {
      sx += Math.round((Math.random() - 0.5) * vfx.shakeIntensity * 2);
      sy += Math.round((Math.random() - 0.5) * vfx.shakeIntensity * 2);
    }

    // 1. Off-road backdrop edge-to-edge
    ctx.fillStyle = tc.backdrop;
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    ctx.save();
    ctx.translate(-sx, -sy);

    const viewTop = sy - 40;
    const viewBot = sy + viewHeight + 40;
    const roadBounds = map.getBoundsAt(0);
    const leftWall = roadBounds.leftEdgeX;
    const rightWall = roadBounds.rightEdgeX;
    const roadW = rightWall - leftWall;

    // 2. Highway Asphalt & Guardrails
    ctx.fillStyle = tc.guardrail;
    ctx.fillRect(leftWall - 6, viewTop, 6, viewBot - viewTop);
    ctx.fillRect(rightWall, viewTop, 6, viewBot - viewTop);

    ctx.fillStyle = tc.roadSurface;
    ctx.fillRect(leftWall, viewTop, roadW, viewBot - viewTop);

    ctx.fillStyle = tc.leftTeamGlow;
    ctx.fillRect(leftWall, viewTop, 6, viewBot - viewTop);
    ctx.fillStyle = tc.rightTeamGlow;
    ctx.fillRect(rightWall - 6, viewTop, 6, viewBot - viewTop);

    // 3. Scrolling Lane Markers, Curbs & Pre-rendered Theme Roadside Props
    const propSprite = getRoadsidePropSprite(theme);
    const firstTick = Math.floor(viewTop / 40) * 40;
    for (let y = firstTick; y <= viewBot; y += 40) {
      if (Math.abs(y) % 120 === 0) {
        ctx.drawImage(propSprite, leftWall - 40, y - 11);
        ctx.drawImage(propSprite, rightWall + 16, y + 29);
      }

      const curbColor = Math.abs(Math.floor(y / 40)) % 2 === 0 ? tc.curbPrimary : tc.curbSecondary;
      ctx.fillStyle = curbColor;
      ctx.fillRect(leftWall - 3, y, 3, 24);
      ctx.fillRect(rightWall, y, 3, 24);

      ctx.fillStyle = tc.laneDivider;
      ctx.fillRect(-86, y, 2, 18);
      ctx.fillRect(86, y, 2, 18);

      ctx.fillStyle = tc.centerLine;
      ctx.fillRect(-2, y + 6, 4, 20);
    }

    // 4. Lap Gate Lines
    const minLapGate = Math.max(1, Math.floor(-viewBot / map.lapLength));
    const maxLapGate = Math.max(1, Math.floor(-viewTop / map.lapLength) + 1);
    for (let l = minLapGate; l <= maxLapGate; l++) {
      const gateY = -l * map.lapLength;
      if (gateY >= viewTop && gateY <= viewBot) {
        const isFlashingIncomplete = vfx.lapFlash?.lapGate === l;
        const flashPulse = Math.floor(elapsedMs / 95) % 2 === 0;
        const cell = 8;

        if (isFlashingIncomplete) {
          ctx.fillStyle = flashPulse ? 'rgba(239, 68, 68, 0.36)' : 'rgba(245, 158, 11, 0.34)';
          ctx.fillRect(leftWall, gateY - 12, roadW, 22);
        }

        for (let x = leftWall; x < rightWall; x += cell) {
          const isWhite = Math.floor((x - leftWall) / cell) % 2 === 0;
          if (isFlashingIncomplete) {
            ctx.fillStyle = isWhite
              ? flashPulse
                ? '#FCA5A5'
                : '#FDE047'
              : flashPulse
              ? '#DC2626'
              : '#D97706';
          } else {
            ctx.fillStyle = isWhite ? tc.lapCheckLight : tc.lapCheckDark;
          }
          ctx.fillRect(x, gateY - 4, cell, 6);
        }

        ctx.fillStyle = isFlashingIncomplete ? (flashPulse ? '#FCA5A5' : '#FDE047') : tc.lapText;
        ctx.font = 'bold 10px monospace';
        ctx.fillText(
          isFlashingIncomplete ? `LAP ${l + 1} · LINK ALL CARS!` : `LAP ${l + 1}`,
          leftWall + 12,
          gateY - 10
        );
      }
    }

    // 5. Median Island Barriers (Laps 11+)
    const medians = map.getMediansAround(sy + viewHeight / 2);
    for (let i = 0; i < medians.length; i++) {
      const seg = medians[i];
      if (seg.yEnd < viewTop || seg.yStart > viewBot) continue;
      const h = seg.yEnd - seg.yStart;
      ctx.fillStyle = tc.medianBorder;
      ctx.fillRect(-16, seg.yStart - 2, 32, h + 4);
      ctx.fillStyle = tc.medianFill;
      ctx.fillRect(-14, seg.yStart, 28, h);
      ctx.fillStyle = tc.medianCore;
      ctx.fillRect(-9, seg.yStart + 6, 18, Math.max(0, h - 12));
      ctx.fillStyle = tc.medianCap;
      ctx.fillRect(-14, seg.yStart, 28, 6);
      ctx.fillRect(-14, seg.yEnd - 6, 28, 6);
    }

    // 6. Road Obstacles (Laps 21+)
    const obstacles = map.getObstaclesAround(sy + viewHeight / 2);
    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      if (obs.y < viewTop - 30 || obs.y > viewBot + 30) continue;
      const ox = Math.round(obs.x - obs.width / 2);
      const oy = Math.round(obs.y - obs.height / 2);
      if (obs.kind === 'slick') {
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(ox, oy, obs.width, obs.height);
        ctx.fillStyle = '#334155';
        ctx.fillRect(ox + 4, oy + 4, obs.width - 10, obs.height - 10);
      } else if (obs.kind === 'cones') {
        for (let cx = ox + 2; cx < ox + obs.width - 4; cx += 9) {
          ctx.fillStyle = '#F97316';
          ctx.fillRect(cx, oy + 2, 6, 8);
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(cx + 1, oy + 4, 4, 2);
        }
      } else {
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(ox - 1, oy - 1, obs.width + 2, obs.height + 2);
        ctx.fillStyle = '#EAB308';
        ctx.fillRect(ox, oy, obs.width, obs.height);
        ctx.fillStyle = '#1E293B';
        for (let sxOff = 4; sxOff < obs.width - 4; sxOff += 10) {
          ctx.fillRect(ox + sxOff, oy, 5, obs.height);
        }
      }
    }

    // 7. Power-up Pads
    if (snapshot.enabledPowerUps.length > 0 && snapshot.gameState !== 'TITLE_MENU') {
      const pads = map.getPowerUpPadsAround(sy + viewHeight / 2, snapshot.enabledPowerUps);
      for (let i = 0; i < pads.length; i++) {
        const pad = pads[i];
        if (snapshot.collectedPadIds.has(pad.id)) continue;
        if (pad.y < viewTop - 20 || pad.y > viewBot + 20) continue;
        const spec = POWERUP_REGISTRY[pad.powerUpId];
        if (!spec) continue;
        const px = Math.round(pad.x);
        const py = Math.round(pad.y);
        const pulse = Math.floor(elapsedMs / 180) % 2 === 0 ? 1 : 0;

        ctx.fillStyle = '#0F172A';
        ctx.fillRect(px - 8, py - 8, 16, 16);
        ctx.fillStyle = spec.color;
        ctx.fillRect(px - 6 - pulse, py - 6 - pulse, 12 + pulse * 2, 12 + pulse * 2);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(px - 2, py - 2, 4, 4);
      }
    }

    // 8. Batched Skid Marks from fixed ring buffer (1 draw call!)
    ctx.strokeStyle = tc.skidColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < vfx.skidMarks.length; i++) {
      const s = vfx.skidMarks[i];
      if (!s.active || s.y1 < viewTop || s.y1 > viewBot) continue;
      ctx.moveTo(Math.round(s.x1), Math.round(s.y1));
      ctx.lineTo(Math.round(s.x2), Math.round(s.y2));
    }
    ctx.stroke();

    // 9. Chain Links (dotted teammate links vs thick steel-amber captive tail links)
    for (let i = 0; i < snapshot.chainLinks.length; i++) {
      const link = snapshot.chainLinks[i];
      if (Math.max(link.ay, link.by) < viewTop || Math.min(link.ay, link.by) > viewBot) continue;
      if (link.linkType === 'captive') {
        this.drawCaptiveLink(ctx, link, elapsedMs);
      } else {
        this.drawElasticChain(ctx, link, elapsedMs);
      }
    }

    // 10. Particles
    for (let i = 0; i < vfx.particles.length; i++) {
      const p = vfx.particles[i];
      if (p.y < viewTop || p.y > viewBot) continue;
      ctx.globalAlpha = Math.max(0.15, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // 11. Pre-rendered 24x14 Retro Pixel-Art Vehicles + Captive/Neutral Markers
    const lockSprite = getCaptiveLockSprite();
    for (let i = 0; i < snapshot.vehicles.length; i++) {
      const car = snapshot.vehicles[i];
      if (car.y < viewTop || car.y > viewBot) continue;
      if (car.hitFlashTimer > 0 && Math.floor(car.hitFlashTimer * 18) % 2 === 0) continue;

      const skin = SKIN_REGISTRY[car.skinId] ?? Object.values(SKIN_REGISTRY)[0];
      const sprite = getCarSprite(skin, car.stunTimer > 0);
      const drawAngle = UP_ANGLE + car.visualTilt;

      ctx.save();
      ctx.translate(Math.round(car.x + 2), Math.round(car.y + 3));
      ctx.rotate(drawAngle);
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(-11, -6, 22, 12);
      ctx.restore();

      ctx.save();
      ctx.translate(Math.round(car.x), Math.round(car.y));
      ctx.rotate(drawAngle);
      ctx.drawImage(sprite, -12, -7);
      ctx.restore();

      // Neutral up-for-grabs label
      if (car.teamId === 'NEUTRAL' && snapshot.gameState !== 'TITLE_MENU') {
        const bob = Math.round(Math.sin(elapsedMs / 220) * 1.5);
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(Math.round(car.x) - 16, Math.round(car.y) - 21 + bob, 32, 8);
        ctx.fillStyle = '#FACC15';
        ctx.font = 'bold 7px monospace';
        ctx.fillText('NEUTRL', Math.round(car.x) - 14, Math.round(car.y) - 14 + bob);
      }

      // Captive pixel padlock icon
      if (car.capturedByTeamId !== null && snapshot.gameState !== 'TITLE_MENU') {
        const bob = Math.round(Math.sin(elapsedMs / 160) * 1.5);
        ctx.drawImage(lockSprite, Math.round(car.x) - 5, Math.round(car.y) - 24 + bob);
      }

      if (car.effectiveStats.shielded) {
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(Math.round(car.x) - 10, Math.round(car.y) - 13, 20, 26);
      }

      if (car.controller === 'human' && snapshot.gameState !== 'TITLE_MENU') {
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(Math.round(car.x) - 3, Math.round(car.y) - 16, 6, 3);
        ctx.fillRect(Math.round(car.x) - 1, Math.round(car.y) - 13, 2, 2);
      }
    }

    ctx.restore();

    if (theme.surfaceStyle.ambientTint) {
      ctx.fillStyle = theme.surfaceStyle.ambientTint;
      ctx.fillRect(0, 0, viewWidth, viewHeight);
    }

    // 12. Clean Centered Circular Joystick (no divider line, no bottom band tint)
    if (snapshot.gameState === 'PLAYING' || snapshot.gameState === 'COUNTDOWN') {
      this.drawCenteredJoystick(ctx, snapshot.floatingJoystick);
    }
  }

  private drawCenteredJoystick(ctx: CanvasRenderingContext2D, joy: FloatingJoystickVisual): void {
    const { anchorX, anchorY, knobX, knobY, maxRadius, tension, active } = joy;
    const dx = knobX - anchorX;
    const dy = knobY - anchorY;
    const dist = Math.hypot(dx, dy);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.arc(anchorX, anchorY, maxRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = active ? 'rgba(245, 158, 11, 0.72)' : 'rgba(226, 232, 240, 0.36)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(anchorX, anchorY, maxRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.beginPath();
    ctx.arc(anchorX, anchorY, 3, 0, Math.PI * 2);
    ctx.fill();

    if (active && dist > 3) {
      const dotCount = 6;
      const dotColor =
        tension > 0.72
          ? 'rgba(245, 158, 11, 0.96)'
          : tension > 0.35
          ? 'rgba(251, 191, 36, 0.88)'
          : 'rgba(226, 232, 240, 0.78)';

      for (let i = 1; i < dotCount; i++) {
        const t = i / dotCount;
        const px = anchorX + dx * t;
        const py = anchorY + dy * t;
        const radius = 1.8 + tension * 1.1;

        ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
        ctx.beginPath();
        ctx.arc(px, py, radius + 1.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = dotColor;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const knobRadius = Math.max(12, Math.round(maxRadius * 0.35));
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.beginPath();
    ctx.arc(knobX, knobY, knobRadius + 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = active && tension > 0.35 ? '#F59E0B' : '#E2E8F0';
    ctx.beginPath();
    ctx.arc(knobX, knobY, knobRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawElasticChain(ctx: CanvasRenderingContext2D, link: ChainLink, elapsedMs: number): void {
    const dx = link.bx - link.ax;
    const dy = link.by - link.ay;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return;

    const steps = Math.max(4, Math.floor(dist / 7));

    let coreColor = link.fullChain ? '#FACC15' : link.teamId === 'A' ? '#60A5FA' : '#F87171';
    if (link.tension > 0.78) {
      coreColor = Math.floor(elapsedMs / 70) % 2 === 0 ? '#EF4444' : '#FFFFFF';
    } else if (link.tension > 0.45) {
      coreColor = '#F97316';
    }

    const jitter = link.tension > 0.7 ? (Math.random() - 0.5) * 2 : 0;

    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = Math.round(link.ax + dx * t + jitter);
      const py = Math.round(link.ay + dy * t);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(px - 2, py - 2, 5, 5);
      ctx.fillStyle = i % 2 === 0 ? coreColor : '#F8FAFC';
      ctx.fillRect(px - 1, py - 1, 3, 3);
    }
  }

  /**
   * Thick, taut steel-amber hazard tether for unbreakable-by-stretch captive tail links.
   */
  private drawCaptiveLink(ctx: CanvasRenderingContext2D, link: ChainLink, elapsedMs: number): void {
    const dx = link.bx - link.ax;
    const dy = link.by - link.ay;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return;

    // Steel outer cable
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(Math.round(link.ax), Math.round(link.ay));
    ctx.lineTo(Math.round(link.bx), Math.round(link.by));
    ctx.stroke();

    // Alternating hazard steel-amber dashes
    const steps = Math.max(4, Math.floor(dist / 8));
    const phase = Math.floor(elapsedMs / 130) % 2;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = Math.round(link.ax + dx * t);
      const py = Math.round(link.ay + dy * t);
      ctx.fillStyle = (i + phase) % 2 === 0 ? '#F59E0B' : '#94A3B8';
      ctx.fillRect(px - 2, py - 2, 4, 4);
    }
  }
}
