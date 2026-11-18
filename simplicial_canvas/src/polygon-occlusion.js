const EPSILON = 1e-7;

const subtract = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: (a.z || 0) - (b.z || 0) });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const length = (v) => Math.hypot(v.x, v.y, v.z);
const normalize = (v) => {
  const size = length(v);
  return size > EPSILON ? { x: v.x / size, y: v.y / size, z: v.z / size } : null;
};
const interpolate = (a, b, t) => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: (a.z || 0) + ((b.z || 0) - (a.z || 0)) * t,
});

function cleanPoints(points) {
  const result = [];
  for (const point of points) {
    const p = { x: point.x, y: point.y, z: point.z || 0 };
    if (!result.length || length(subtract(p, result[result.length - 1])) > EPSILON) result.push(p);
  }
  if (result.length > 1 && length(subtract(result[0], result[result.length - 1])) <= EPSILON) result.pop();
  return result;
}

function newellNormal(points) {
  const normal = { x: 0, y: 0, z: 0 };
  for (let index = 0; index < points.length; index += 1) {
    const a = points[index];
    const b = points[(index + 1) % points.length];
    normal.x += (a.y - b.y) * ((a.z || 0) + (b.z || 0));
    normal.y += ((a.z || 0) - (b.z || 0)) * (a.x + b.x);
    normal.z += (a.x - b.x) * (a.y + b.y);
  }
  return normalize(normal);
}

function planeBasis(normal) {
  const seed = Math.abs(normal.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 0, y: 1, z: 0 };
  const u = normalize(cross(normal, seed));
  const v = normalize(cross(normal, u));
  return { u, v };
}

function projectToPlane(point, basis) {
  return { x: dot(point, basis.u), y: dot(point, basis.v) };
}

function area2(points) {
  let area = 0;
  for (let index = 0; index < points.length; index += 1) {
    const a = points[index];
    const b = points[(index + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

function cross2(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function pointInTriangle(point, a, b, c) {
  return cross2(a, b, point) >= -EPSILON
    && cross2(b, c, point) >= -EPSILON
    && cross2(c, a, point) >= -EPSILON;
}

function originalEdge(a, b, count) {
  return (a + 1) % count === b || (b + 1) % count === a;
}

function triangleFragment(id, indices, points) {
  const [a, b, c] = indices;
  return {
    id,
    points: indices.map((index) => points[index]),
    boundaries: [
      originalEdge(a, b, points.length),
      originalEdge(b, c, points.length),
      originalEdge(c, a, points.length),
    ],
  };
}

function convexFragment(id, points) {
  return { id, points, boundaries: points.map(() => true) };
}

function fragmentsForPolygon(polygon) {
  const points = cleanPoints(polygon.points);
  if (points.length < 3) return [];
  const normal = newellNormal(points);
  if (!normal) return [];
  const basis = planeBasis(normal);
  const flat = points.map((point) => projectToPlane(point, basis));
  if (Math.abs(area2(flat)) <= EPSILON) return [];
  if (area2(flat) < 0) flat.reverse();
  const turns = flat.map((_, index) => cross2(
    flat[(index + flat.length - 1) % flat.length],
    flat[index],
    flat[(index + 1) % flat.length],
  ));
  if (turns.every((turn) => turn >= -EPSILON)) return [convexFragment(polygon.id, points)];

  const indices = points.map((_, index) => index);
  if (area2(points.map((point) => projectToPlane(point, basis))) < 0) indices.reverse();
  const result = [];
  let guard = indices.length * indices.length;
  while (indices.length > 3 && guard > 0) {
    guard -= 1;
    let clipped = false;
    for (let index = 0; index < indices.length; index += 1) {
      const previous = indices[(index + indices.length - 1) % indices.length];
      const current = indices[index];
      const next = indices[(index + 1) % indices.length];
      const a = projectToPlane(points[previous], basis);
      const b = projectToPlane(points[current], basis);
      const c = projectToPlane(points[next], basis);
      if (cross2(a, b, c) <= EPSILON) continue;
      if (indices.some((candidate) => ![previous, current, next].includes(candidate)
        && pointInTriangle(projectToPlane(points[candidate], basis), a, b, c))) continue;
      result.push(triangleFragment(polygon.id, [previous, current, next], points));
      indices.splice(index, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (indices.length === 3) result.push(triangleFragment(polygon.id, indices, points));
  return result.length ? result : [];
}

function signedDistance(point, plane) {
  return dot(subtract(point, plane.point), plane.normal);
}

function pointOnSegment(point, a, b) {
  const ab = subtract(b, a);
  const ap = subtract(point, a);
  const scale = Math.max(1, length(ab));
  if (length(cross(ab, ap)) > EPSILON * scale) return false;
  const projection = dot(ap, ab) / Math.max(EPSILON, dot(ab, ab));
  return projection >= -EPSILON && projection <= 1 + EPSILON;
}

function clipFragment(fragment, plane, keepFront) {
  const output = [];
  const inside = (point) => keepFront
    ? signedDistance(point, plane) >= -EPSILON
    : signedDistance(point, plane) <= EPSILON;
  for (let index = 0; index < fragment.points.length; index += 1) {
    const a = fragment.points[index];
    const b = fragment.points[(index + 1) % fragment.points.length];
    const aInside = inside(a);
    const bInside = inside(b);
    if (aInside) output.push(a);
    if (aInside !== bInside) {
      const da = signedDistance(a, plane);
      const db = signedDistance(b, plane);
      output.push(interpolate(a, b, da / (da - db)));
    }
  }
  const points = cleanPoints(output);
  if (points.length < 3 || !newellNormal(points)) return null;
  const boundaries = points.map((point, index) => {
    const next = points[(index + 1) % points.length];
    for (let edge = 0; edge < fragment.points.length; edge += 1) {
      const a = fragment.points[edge];
      const b = fragment.points[(edge + 1) % fragment.points.length];
      if (pointOnSegment(point, a, b) && pointOnSegment(next, a, b)) return fragment.boundaries[edge];
    }
    return false;
  });
  return { id: fragment.id, points, boundaries };
}

function makeNode(fragment) {
  const normal = newellNormal(fragment.points);
  return { plane: { point: fragment.points[0], normal }, coplanar: [fragment], front: null, back: null };
}

function insertFragment(node, fragment) {
  const distances = fragment.points.map((point) => signedDistance(point, node.plane));
  const minimum = Math.min(...distances);
  const maximum = Math.max(...distances);
  if (maximum <= EPSILON && minimum >= -EPSILON) {
    node.coplanar.push(fragment);
    return;
  }
  if (minimum >= -EPSILON) {
    if (node.front) insertFragment(node.front, fragment);
    else node.front = makeNode(fragment);
    return;
  }
  if (maximum <= EPSILON) {
    if (node.back) insertFragment(node.back, fragment);
    else node.back = makeNode(fragment);
    return;
  }
  const front = clipFragment(fragment, node.plane, true);
  const back = clipFragment(fragment, node.plane, false);
  if (front) {
    if (node.front) insertFragment(node.front, front);
    else node.front = makeNode(front);
  }
  if (back) {
    if (node.back) insertFragment(node.back, back);
    else node.back = makeNode(back);
  }
}

function traverse(node, eye, result) {
  if (!node) return;
  const eyeInFront = signedDistance(eye, node.plane) >= 0;
  traverse(eyeInFront ? node.back : node.front, eye, result);
  result.push(...node.coplanar);
  traverse(eyeInFront ? node.front : node.back, eye, result);
}

export function polygonOcclusionFragments(polygons, eye) {
  const fragments = polygons.flatMap(fragmentsForPolygon);
  if (!fragments.length) return [];
  const root = makeNode(fragments[0]);
  for (let index = 1; index < fragments.length; index += 1) insertFragment(root, fragments[index]);
  const result = [];
  traverse(root, eye, result);
  return result;
}
