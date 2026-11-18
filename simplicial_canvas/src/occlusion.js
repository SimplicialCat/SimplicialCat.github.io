const EPSILON = 1e-8;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const cross2 = (a, b) => a.x * b.y - a.y * b.x;
const subtract = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function flattenedParts(path) {
  const steps = path.kind === 'line' ? 1 : 32;
  const count = path.segments * steps;
  const points = Array.from({ length: count + 1 }, (_, index) => {
    const u = path.max * index / count;
    return { u, point: path.sample(u) };
  });
  return points.slice(0, -1).map((item, index) => {
    const next = points[index + 1];
    return {
      a: item.point, b: next.point, u0: item.u, u1: next.u,
      minX: Math.min(item.point.x, next.point.x), maxX: Math.max(item.point.x, next.point.x),
      minY: Math.min(item.point.y, next.point.y), maxY: Math.max(item.point.y, next.point.y),
    };
  });
}

function refineIntersection(a, b, u, v) {
  u = clamp(u, 0, a.max);
  v = clamp(v, 0, b.max);
  for (let iteration = 0; iteration < 12; iteration += 1) {
    const p = a.sample(u);
    const q = b.sample(v);
    const residual = subtract(p, q);
    if (Math.hypot(residual.x, residual.y) < 1e-7) break;
    const ta = a.tangent(u);
    const tb = b.tangent(v);
    const determinant = -ta.x * tb.y + tb.x * ta.y;
    if (Math.abs(determinant) < 1e-12) break;
    const du = (residual.x * tb.y - tb.x * residual.y) / determinant;
    const dv = (residual.x * ta.y - ta.x * residual.y) / determinant;
    u = clamp(u + du, 0, a.max);
    v = clamp(v + dv, 0, b.max);
    if (Math.hypot(du, dv) < 1e-10) break;
  }
  return { u, v };
}

function candidateIntersections(a, b) {
  const results = [];
  const aParts = flattenedParts(a);
  const bParts = flattenedParts(b);
  for (const partA of aParts) {
    for (const partB of bParts) {
      if (partA.maxX < partB.minX || partB.maxX < partA.minX
        || partA.maxY < partB.minY || partB.maxY < partA.minY) continue;
      const r = subtract(partA.b, partA.a);
      const s = subtract(partB.b, partB.a);
      const denominator = cross2(r, s);
      if (Math.abs(denominator) < 1e-12) continue;
      const offset = subtract(partB.a, partA.a);
      const ta = cross2(offset, s) / denominator;
      const tb = cross2(offset, r) / denominator;
      if (ta < -EPSILON || ta > 1 + EPSILON || tb < -EPSILON || tb > 1 + EPSILON) continue;
      const u = partA.u0 + (partA.u1 - partA.u0) * clamp(ta, 0, 1);
      const v = partB.u0 + (partB.u1 - partB.u0) * clamp(tb, 0, 1);
      const refined = refineIntersection(a, b, u, v);
      if (refined.u <= 1e-6 || refined.u >= a.max - 1e-6
        || refined.v <= 1e-6 || refined.v >= b.max - 1e-6) continue;
      const point = a.sample(refined.u);
      const other = b.sample(refined.v);
      if (distance(point, other) > 1e-4) continue;
      const tangentA = a.tangent(refined.u);
      const tangentB = b.tangent(refined.v);
      const tangentScale = Math.hypot(tangentA.x, tangentA.y) * Math.hypot(tangentB.x, tangentB.y);
      if (!tangentScale || Math.abs(cross2(tangentA, tangentB)) <= tangentScale * 1e-5) continue;
      if (results.some((item) => Math.abs(item.u - refined.u) < 1e-4 && Math.abs(item.v - refined.v) < 1e-4)) continue;
      results.push({ ...refined, point, other });
    }
  }
  return results;
}

function cylinderBoundary(path, center, direction, distanceAt) {
  const limit = direction < 0 ? 0 : path.max;
  let previous = center;
  let step = Math.max(0.01, path.max * 0.025);
  for (let iteration = 0; iteration < 20; iteration += 1) {
    const next = direction < 0 ? Math.max(0, center - step) : Math.min(path.max, center + step);
    if (next === previous || next === limit && distanceAt(next) <= path.occlusionRadius) return limit;
    if (distanceAt(next) > path.occlusionRadius) {
      let inside = previous;
      let outside = next;
      for (let bisection = 0; bisection < 28; bisection += 1) {
        const middle = (inside + outside) / 2;
        if (distanceAt(middle) <= path.occlusionRadius) inside = middle;
        else outside = middle;
      }
      return (inside + outside) / 2;
    }
    previous = next;
    step *= 1.8;
  }
  return limit;
}

function cylinderInterval(path, center, frontPoint) {
  const distanceAt = path.cylinderDistance
    ? path.cylinderDistance(frontPoint.world)
    : (u) => distance(path.sample(u), frontPoint);
  return {
    start: cylinderBoundary(path, center, -1, distanceAt),
    end: cylinderBoundary(path, center, 1, distanceAt),
  };
}

function mergedIntervals(intervals) {
  const sorted = intervals.sort((a, b) => a.start - b.start);
  const merged = [];
  for (const interval of sorted) {
    const last = merged[merged.length - 1];
    if (last && interval.start <= last.end + 1e-6) last.end = Math.max(last.end, interval.end);
    else merged.push({ ...interval });
  }
  return merged;
}

export function computeOcclusionGaps(paths) {
  const gaps = new Map(paths.map((path) => [path.id, []]));
  for (let i = 0; i < paths.length; i += 1) {
    for (let j = i + 1; j < paths.length; j += 1) {
      const a = paths[i];
      const b = paths[j];
      for (const intersection of candidateIntersections(a, b)) {
        const depthA = a.sample(intersection.u).depth;
        const depthB = b.sample(intersection.v).depth;
        const threshold = 1e-7 * Math.max(1, Math.abs(depthA), Math.abs(depthB));
        if (Math.abs(depthA - depthB) <= threshold) continue;
        const aInFront = depthA < depthB;
        const front = aInFront ? a : b;
        const back = aInFront ? b : a;
        const frontParameter = aInFront ? intersection.u : intersection.v;
        const backParameter = aInFront ? intersection.v : intersection.u;
        const frontPoint = front.sample(frontParameter);
        gaps.get(back.id).push(cylinderInterval(back, backParameter, frontPoint));
      }
    }
  }
  for (const [id, intervals] of gaps) gaps.set(id, mergedIntervals(intervals));
  return gaps;
}
