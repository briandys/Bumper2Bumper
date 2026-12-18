import { FloatingJoystickVisual, InputState } from '../core/types';

export interface InputCallbacks {
  onPauseToggle?: () => void;
  onMuteToggle?: () => void;
  onQuickRestart?: () => void;
  onUserGesture?: () => void;
}

export class InputManager {
  private canvas: HTMLCanvasElement | null = null;
  private activePointerId: number | null = null;
  private clampedDx = 0;
  private clampedDy = 0;
  private maxRadiusClient = 58;

  private joyX = 0;
  private joyY = 0;
  private touchBoost = false;

  private keyState = {
    up: false,
    down: false,
    left: false,
    right: false,
    boost: false,
  };

  private callbacks: InputCallbacks = {};
  private pointerEnabled = false;
  private cleanupFns: Array<() => void> = [];

  public setCallbacks(callbacks: InputCallbacks): void {
    this.callbacks = callbacks;
  }

  public setPointerEnabled(enabled: boolean): void {
    this.pointerEnabled = enabled;
    if (!enabled) {
      this.resetPointer();
    }
  }

  public setTouchBoost(active: boolean): void {
    this.callbacks.onUserGesture?.();
    this.touchBoost = active;
  }

  private updateStickFromPointer(clientX: number, clientY: number): void {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const centerX = rect.left + rect.width * 0.5;
    const centerY = rect.top + rect.height * 0.84;
    this.maxRadiusClient = Math.max(54, Math.min(92, Math.round(rect.height * 0.14)));

    let dx = clientX - centerX;
    let dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);

    if (dist > this.maxRadiusClient && dist > 0) {
      const scale = this.maxRadiusClient / dist;
      dx *= scale;
      dy *= scale;
    }

    this.clampedDx = dx;
    this.clampedDy = dy;
    this.joyX = Math.max(-1, Math.min(1, dx / this.maxRadiusClient));

    // Normalized joyY: 0 to +1 forward when dragging up (dy < 0), negative when pulling down to ease/brake
    if (dy < -4) {
      this.joyY = Math.min(1, -dy / (this.maxRadiusClient * 0.7));
    } else if (dy > 10) {
      this.joyY = Math.max(-1, -dy / this.maxRadiusClient);
    } else if (Math.abs(dx) > 6) {
      // Sideways drag keeps comfortable cruise forward
      this.joyY = 0.58;
    } else {
      this.joyY = 0;
    }
  }

  public attach(canvas: HTMLCanvasElement): () => void {
    this.detach();
    this.canvas = canvas;

    const onPointerDown = (e: PointerEvent) => {
      if (!this.pointerEnabled) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (this.activePointerId !== null) return;

      const rect = canvas.getBoundingClientRect();
      const controlZoneTop = rect.top + rect.height * 0.56;
      if (e.clientY < controlZoneTop) return;

      e.preventDefault();
      this.callbacks.onUserGesture?.();
      this.activePointerId = e.pointerId;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
      this.updateStickFromPointer(e.clientX, e.clientY);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.activePointerId !== e.pointerId) return;
      e.preventDefault();
      this.updateStickFromPointer(e.clientX, e.clientY);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (this.activePointerId !== e.pointerId) return;
      e.preventDefault();
      this.resetPointer();
    };

    const updateKey = (code: string, down: boolean) => {
      if (code === 'ArrowUp' || code === 'KeyW') this.keyState.up = down;
      if (code === 'ArrowDown' || code === 'KeyS') this.keyState.down = down;
      if (code === 'ArrowLeft' || code === 'KeyA') this.keyState.left = down;
      if (code === 'ArrowRight' || code === 'KeyD') this.keyState.right = down;
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Space' || code === 'KeyX') {
        this.keyState.boost = down;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.callbacks.onUserGesture?.();
      if (!e.repeat) {
        if (e.code === 'KeyP' || e.code === 'Escape') {
          this.callbacks.onPauseToggle?.();
        } else if (e.code === 'KeyM') {
          this.callbacks.onMuteToggle?.();
        } else if (e.code === 'KeyR') {
          this.callbacks.onQuickRestart?.();
        }
      }
      updateKey(e.code, true);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      updateKey(e.code, false);
    };

    const onBlur = () => {
      this.resetPointer();
      this.touchBoost = false;
      this.keyState = { up: false, down: false, left: false, right: false, boost: false };
    };

    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', onPointerMove, { passive: false });
    canvas.addEventListener('pointerup', onPointerUp, { passive: false });
    canvas.addEventListener('pointercancel', onPointerUp, { passive: false });
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    this.cleanupFns = [
      () => canvas.removeEventListener('pointerdown', onPointerDown),
      () => canvas.removeEventListener('pointermove', onPointerMove),
      () => canvas.removeEventListener('pointerup', onPointerUp),
      () => canvas.removeEventListener('pointercancel', onPointerUp),
      () => window.removeEventListener('keydown', onKeyDown),
      () => window.removeEventListener('keyup', onKeyUp),
      () => window.removeEventListener('blur', onBlur),
    ];

    return () => this.detach();
  }

  public detach(): void {
    for (const fn of this.cleanupFns) fn();
    this.cleanupFns = [];
    this.canvas = null;
    this.resetPointer();
  }

  private resetPointer(): void {
    this.activePointerId = null;
    this.clampedDx = 0;
    this.clampedDy = 0;
    this.joyX = 0;
    this.joyY = 0;
  }

  public getInputState(): InputState {
    const k = this.keyState;
    const keyX = (k.right ? 1 : 0) - (k.left ? 1 : 0);
    const keyY = (k.up ? 1 : 0) - (k.down ? 1 : 0);

    const hasPointer = this.activePointerId !== null;
    return {
      joyX: hasPointer ? this.joyX : keyX,
      joyY: hasPointer ? this.joyY : keyY,
      boost: this.touchBoost || k.boost,
    };
  }

  public getFloatingJoystickVisual(): FloatingJoystickVisual {
    if (!this.canvas) {
      return {
        active: false,
        anchorX: 0,
        anchorY: 0,
        knobX: 0,
        knobY: 0,
        maxRadius: 46,
        tension: 0,
      };
    }

    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width || 1;
    const h = rect.height || 1;
    const scaleX = this.canvas.width / w;
    const scaleY = this.canvas.height / h;

    const anchorX = this.canvas.width * 0.5;
    const anchorY = this.canvas.height * 0.84;
    const maxRadius = Math.max(36, Math.min(58, this.canvas.height * 0.14));

    const active = this.activePointerId !== null;
    const knobX = active ? anchorX + this.clampedDx * scaleX : anchorX;
    const knobY = active ? anchorY + this.clampedDy * scaleY : anchorY;
    const tension = active ? Math.min(1, Math.hypot(this.clampedDx, this.clampedDy) / Math.max(1, this.maxRadiusClient)) : 0;

    return {
      active,
      anchorX,
      anchorY,
      knobX,
      knobY,
      maxRadius,
      tension,
    };
  }
}
