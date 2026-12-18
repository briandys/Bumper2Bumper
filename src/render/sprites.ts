import { SkinSpec, TrackThemeConfig } from '../core/types';

const spriteCache = new Map<string, HTMLCanvasElement>();
const propSpriteCache = new Map<string, HTMLCanvasElement>();
let captiveLockCanvas: HTMLCanvasElement | null = null;

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/**
 * Generates and caches a crisp 24x14 retro pixel-art top-down car sprite facing East (+X) from SkinSpec.
 */
export function getCarSprite(skin: SkinSpec, brakeLights = false): HTMLCanvasElement {
  const key = `${skin.id}_${brakeLights ? 1 : 0}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 14;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const tireColor = '#0F1117';
  const glassColor = '#38BDF8';
  const glassShade = '#0284C7';
  const headlight = '#FEF08A';
  const tailLight = brakeLights ? '#FF2A2A' : '#991B1B';

  px(ctx, 4, 0, 5, 2, tireColor);
  px(ctx, 15, 0, 5, 2, tireColor);
  px(ctx, 4, 12, 5, 2, tireColor);
  px(ctx, 15, 12, 5, 2, tireColor);

  px(ctx, 2, 1, 20, 12, '#090A0F');
  px(ctx, 1, 2, 22, 10, '#090A0F');
  px(ctx, 2, 2, 20, 10, skin.primaryColor);

  if (skin.bodyShape === 'coupe') {
    px(ctx, 2, 2, 20, 1, skin.secondaryColor);
    px(ctx, 2, 11, 20, 1, skin.secondaryColor);
    px(ctx, 16, 3, 5, 8, skin.secondaryColor);
    px(ctx, 3, 6, 12, 2, skin.stripeColor);
    px(ctx, 6, 3, 9, 8, skin.primaryColor);
    px(ctx, 11, 3, 4, 8, glassColor);
    px(ctx, 12, 4, 2, 6, glassShade);
    px(ctx, 6, 4, 2, 6, glassShade);
    px(ctx, 21, 3, 1, 2, headlight);
    px(ctx, 21, 9, 1, 2, headlight);
  } else if (skin.bodyShape === 'fastback') {
    px(ctx, 20, 2, 2, 1, '#090A0F');
    px(ctx, 20, 11, 2, 1, '#090A0F');
    px(ctx, 4, 5, 17, 1, skin.stripeColor);
    px(ctx, 4, 8, 17, 1, skin.stripeColor);
    px(ctx, 6, 3, 9, 8, skin.secondaryColor);
    px(ctx, 11, 3, 4, 8, glassColor);
    px(ctx, 6, 4, 2, 6, glassShade);
    px(ctx, 2, 2, 2, 10, skin.secondaryColor);
    px(ctx, 21, 3, 1, 2, headlight);
    px(ctx, 21, 9, 1, 2, headlight);
  } else {
    px(ctx, 1, 2, 1, 2, '#090A0F');
    px(ctx, 1, 10, 1, 2, '#090A0F');
    px(ctx, 3, 2, 16, 2, skin.stripeColor);
    px(ctx, 3, 10, 16, 2, skin.stripeColor);
    px(ctx, 6, 3, 9, 8, skin.primaryColor);
    px(ctx, 12, 3, 3, 8, glassColor);
    px(ctx, 6, 4, 2, 6, glassShade);
    px(ctx, 16, 4, 1, 2, headlight);
    px(ctx, 16, 6, 1, 2, '#FFFFFF');
    px(ctx, 16, 8, 1, 2, headlight);
    px(ctx, 21, 3, 1, 2, headlight);
    px(ctx, 21, 9, 1, 2, headlight);
  }

  px(ctx, 2, 3, 1, 2, tailLight);
  px(ctx, 2, 9, 1, 2, tailLight);

  spriteCache.set(key, canvas);
  return canvas;
}

/**
 * Pre-renders roadside prop per TrackThemeConfig once to an offscreen 24x22 canvas.
 */
export function getRoadsidePropSprite(theme: TrackThemeConfig): HTMLCanvasElement {
  const cached = propSpriteCache.get(theme.id);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 22;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const p = theme.props;
  if (p.style === 'canyon_rocks') {
    px(ctx, 4, 7, 18, 14, 'rgba(0,0,0,0.24)');
    px(ctx, 3, 4, 18, 14, p.primaryColor);
    px(ctx, 6, 6, 12, 9, p.secondaryColor);
    px(ctx, 8, 7, 6, 4, p.accentColor);
  } else if (p.style === 'streetlights') {
    px(ctx, 0, 1, 24, 20, 'rgba(245, 158, 11, 0.14)');
    px(ctx, 10, 3, 4, 16, p.primaryColor);
    px(ctx, 8, 2, 8, 5, p.secondaryColor);
    px(ctx, 10, 3, 4, 3, p.accentColor);
  } else if (p.style === 'snow_pines') {
    px(ctx, 4, 5, 18, 17, 'rgba(15,23,42,0.2)');
    px(ctx, 3, 2, 18, 18, p.primaryColor);
    px(ctx, 5, 4, 14, 11, p.secondaryColor);
    px(ctx, 7, 5, 9, 6, p.accentColor);
  } else {
    px(ctx, 4, 5, 18, 17, 'rgba(0,0,0,0.28)');
    px(ctx, 3, 2, 18, 18, p.primaryColor);
    px(ctx, 5, 4, 14, 13, p.secondaryColor);
    px(ctx, 7, 6, 7, 6, p.accentColor);
  }

  propSpriteCache.set(theme.id, canvas);
  return canvas;
}

/**
 * Pre-renders a crisp 11x11 retro pixel padlock icon for captive cars.
 */
export function getCaptiveLockSprite(): HTMLCanvasElement {
  if (captiveLockCanvas) return captiveLockCanvas;

  const canvas = document.createElement('canvas');
  canvas.width = 11;
  canvas.height = 11;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Shackle
  px(ctx, 3, 0, 5, 1, '#0F172A');
  px(ctx, 2, 1, 7, 4, '#0F172A');
  px(ctx, 3, 1, 5, 1, '#E2E8F0');
  px(ctx, 3, 2, 1, 2, '#E2E8F0');
  px(ctx, 7, 2, 1, 2, '#E2E8F0');

  // Amber lock body
  px(ctx, 1, 4, 9, 7, '#0F172A');
  px(ctx, 2, 5, 7, 5, '#F59E0B');
  px(ctx, 5, 6, 1, 3, '#0F172A');

  captiveLockCanvas = canvas;
  return captiveLockCanvas;
}
