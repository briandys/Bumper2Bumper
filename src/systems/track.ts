import {
  RoadObstacle,
  SurfaceType,
  TrackBounds,
  TrackProgress,
  TrackSpline,
  TrackSplinePoint,
} from '../core/types';

export interface LinearTrackSpec {
  leftWallX: number;
  rightWallX: number;
  lapLength: number;
  getObstaclesAround: (y: number) => readonly RoadObstacle[];
}

export interface TrackGeometryAdapter {
  getProgressAt: (x: number, y: number) => TrackProgress;
  getBoundsAt: (progress: number) => TrackBounds;
  getSurfaceAt: (x: number, y: number) => SurfaceType;
}

/**
 * Linear endless vertical highway geometry (moving up along -Y).
 * Pre-computes reusable bounds & avoids per-frame heap churn.
 */
export function createLinearVerticalGeometry(spec: LinearTrackSpec): TrackGeometryAdapter {
  const width = spec.rightWallX - spec.leftWallX;
  const centerX = (spec.leftWallX + spec.rightWallX) * 0.5;

  return {
    getProgressAt(x: number, y: number): TrackProgress {
      const dist = Math.max(0, -y);
      const lap = Math.max(1, Math.floor(dist / spec.lapLength) + 1);
      const remainder = dist - (lap - 1) * spec.lapLength;
      return {
        lap,
        lapProgress: Math.max(0, Math.min(1, remainder / spec.lapLength)),
        totalDistance: dist,
        lateralOffset: x - centerX,
      };
    },

    getBoundsAt(progress: number): TrackBounds {
      return {
        centerX,
        centerY: -progress * spec.lapLength,
        width,
        leftEdgeX: spec.leftWallX,
        rightEdgeX: spec.rightWallX,
        forwardX: 0,
        forwardY: -1,
        normalX: 1,
        normalY: 0,
      };
    },

    getSurfaceAt(x: number, y: number): SurfaceType {
      if (x < spec.leftWallX || x > spec.rightWallX) {
        return 'off_road';
      }
      const obstacles = spec.getObstaclesAround(y);
      for (let i = 0; i < obstacles.length; i++) {
        const obs = obstacles[i];
        if (obs.kind === 'slick') {
          if (Math.abs(x - obs.x) < obs.width * 0.5 && Math.abs(y - obs.y) < obs.height * 0.5) {
            return 'oil_slick';
          }
        }
      }
      return 'asphalt';
    },
  };
}

/**
 * Precomputed spline/polyline geometry adapter for future circular circuits,
 * ovals, and sharp-turn tracks ('closed_loop' | 'spline').
 */
export function createSplineTrackGeometry(
  points: TrackSplinePoint[],
  closed: boolean,
  defaultWidth = 320
): { spline: TrackSpline; adapter: TrackGeometryAdapter } {
  const segCount = closed ? points.length : Math.max(0, points.length - 1);
  const segLengths: number[] = [];
  const cumLengths: number[] = [0];
  let totalLength = 0;

  for (let i = 0; i < segCount; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const len = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
    segLengths.push(len);
    totalLength += len;
    cumLengths.push(totalLength);
  }
  const safeTotal = Math.max(1, totalLength);

  const adapter: TrackGeometryAdapter = {
    getProgressAt(x: number, y: number): TrackProgress {
      let bestDistSq = Infinity;
      let bestAlong = 0;
      let bestLateral = 0;

      for (let i = 0; i < segCount; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        const vx = b.x - a.x;
        const vy = b.y - a.y;
        const segLen = segLengths[i];
        const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / (segLen * segLen)));
        const px = a.x + vx * t;
        const py = a.y + vy * t;
        const dx = x - px;
        const dy = y - py;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestAlong = cumLengths[i] + segLen * t;
          const nx = -vy / segLen;
          const ny = vx / segLen;
          bestLateral = dx * nx + dy * ny;
        }
      }

      return {
        lap: 1,
        lapProgress: bestAlong / safeTotal,
        totalDistance: bestAlong,
        lateralOffset: bestLateral,
      };
    },

    getBoundsAt(progress: number): TrackBounds {
      const wrapped = closed ? ((progress % 1) + 1) % 1 : Math.max(0, Math.min(1, progress));
      const targetLen = wrapped * safeTotal;
      let segIdx = 0;
      for (let i = 0; i < segCount; i++) {
        if (targetLen <= cumLengths[i + 1] || i === segCount - 1) {
          segIdx = i;
          break;
        }
      }
      const a = points[segIdx];
      const b = points[(segIdx + 1) % points.length];
      const segLen = segLengths[segIdx] || 1;
      const localT = Math.max(0, Math.min(1, (targetLen - cumLengths[segIdx]) / segLen));
      const centerX = a.x + (b.x - a.x) * localT;
      const centerY = a.y + (b.y - a.y) * localT;
      const width = (a.width ?? defaultWidth) + ((b.width ?? defaultWidth) - (a.width ?? defaultWidth)) * localT;
      const fx = (b.x - a.x) / segLen;
      const fy = (b.y - a.y) / segLen;
      const nx = -fy;
      const ny = fx;
      return {
        centerX,
        centerY,
        width,
        leftEdgeX: centerX - nx * (width * 0.5),
        rightEdgeX: centerX + nx * (width * 0.5),
        forwardX: fx,
        forwardY: fy,
        normalX: nx,
        normalY: ny,
      };
    },

    getSurfaceAt(x: number, y: number): SurfaceType {
      const prog = adapter.getProgressAt(x, y);
      const bounds = adapter.getBoundsAt(prog.lapProgress);
      return Math.abs(prog.lateralOffset) > bounds.width * 0.5 ? 'off_road' : 'asphalt';
    },
  };

  return {
    spline: { closed, points, totalLength: safeTotal },
    adapter,
  };
}
