import { CarId } from './types';

interface SpritePalette {
  primary: string;
  secondary: string;
  stripe: string;
}

const spriteCache = new Map<string, HTMLCanvasElement>();

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/**
 * Generates a crisp 24x14 pixel-art top-down car sprite facing East (+X).
 */
export function getCarSprite(specId: CarId, palette: SpritePalette, brakeLights = false): HTMLCanvasElement {
  const key = `${specId}_${palette.primary}_${palette.secondary}_${palette.stripe}_${brakeLights ? 1 : 0}`;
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

  // Four wheels sticking out slightly on sides
  px(ctx, 4, 0, 5, 2, tireColor);
  px(ctx, 15, 0, 5, 2, tireColor);
  px(ctx, 4, 12, 5, 2, tireColor);
  px(ctx, 15, 12, 5, 2, tireColor);

  // Outer dark chassis outline
  px(ctx, 2, 1, 20, 12, '#090A0F');
  px(ctx, 1, 2, 22, 10, '#090A0F');

  // Main body fill
  px(ctx, 2, 2, 20, 10, palette.primary);

  if (specId === 'ae86') {
    px(ctx, 2, 2, 20, 1, palette.secondary);
    px(ctx, 2, 11, 20, 1, palette.secondary);
    px(ctx, 16, 3, 5, 8, palette.secondary);
    px(ctx, 3, 6, 12, 2, palette.stripe);
    px(ctx, 6, 3, 9, 8, palette.primary);
    px(ctx, 11, 3, 4, 8, glassColor);
    px(ctx, 12, 4, 2, 6, glassShade);
    px(ctx, 6, 4, 2, 6, glassShade);
    px(ctx, 21, 3, 1, 2, headlight);
    px(ctx, 21, 9, 1, 2, headlight);
  } else if (specId === 'rx7') {
    px(ctx, 20, 2, 2, 1, '#090A0F');
    px(ctx, 20, 11, 2, 1, '#090A0F');
    px(ctx, 4, 5, 17, 1, palette.stripe);
    px(ctx, 4, 8, 17, 1, palette.stripe);
    px(ctx, 6, 3, 9, 8, palette.secondary);
    px(ctx, 11, 3, 4, 8, glassColor);
    px(ctx, 6, 4, 2, 6, glassShade);
    px(ctx, 2, 2, 2, 10, palette.secondary);
    px(ctx, 21, 3, 1, 2, headlight);
    px(ctx, 21, 9, 1, 2, headlight);
  } else {
    px(ctx, 1, 2, 1, 2, '#090A0F');
    px(ctx, 1, 10, 1, 2, '#090A0F');
    px(ctx, 3, 2, 16, 2, palette.stripe);
    px(ctx, 3, 10, 16, 2, palette.stripe);
    px(ctx, 6, 3, 9, 8, palette.primary);
    px(ctx, 12, 3, 3, 8, glassColor);
    px(ctx, 6, 4, 2, 6, glassShade);
    px(ctx, 16, 4, 1, 2, headlight);
    px(ctx, 16, 6, 1, 2, '#FFFFFF');
    px(ctx, 16, 8, 1, 2, headlight);
    px(ctx, 21, 3, 1, 2, headlight);
    px(ctx, 21, 9, 1, 2, headlight);
  }

  // Tail lights
  px(ctx, 2, 3, 1, 2, tailLight);
  px(ctx, 2, 9, 1, 2, tailLight);

  spriteCache.set(key, canvas);
  return canvas;
}
