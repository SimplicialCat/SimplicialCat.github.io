import { clampLabelOffset } from './model.js';
import { computeOcclusionGaps } from './occlusion.js';
import { polygonOcclusionFragments } from './polygon-occlusion.js';

const TAU = Math.PI * 2;
const radians = (degrees) => degrees * Math.PI / 180;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalize = (v) => {
  const length = Math.hypot(...v) || 1;
  return v.map((n) => n / length);
};

const normalizeQuaternion = (q) => {
  const length = Math.hypot(...q) || 1;
  return q.map((value) => value / length);
};

function quaternionFromBasis({ right, up, direction }) {
  const m00 = right[0], m01 = up[0], m02 = direction[0];
  const m10 = right[1], m11 = up[1], m12 = direction[1];
  const m20 = right[2], m21 = up[2], m22 = direction[2];
  const trace = m00 + m11 + m22;
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    return normalizeQuaternion([(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]);
  }
  if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    return normalizeQuaternion([s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]);
  }
  if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    return normalizeQuaternion([(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]);
  }
  const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
  return normalizeQuaternion([(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]);
}

function rotateByQuaternion(vector, quaternion) {
  const [x, y, z, w] = quaternion;
  const uv = cross([x, y, z], vector);
  const uuv = cross([x, y, z], uv);
  return vector.map((value, index) => value + 2 * (w * uv[index] + uuv[index]));
}

function multiplyQuaternion(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

export function cameraBasis(camera) {
  if (camera.rotation === 'free' && camera.quaternion) {
    const quaternion = normalizeQuaternion(camera.quaternion);
    const right = rotateByQuaternion([1, 0, 0], quaternion);
    const up = rotateByQuaternion([0, 1, 0], quaternion);
    const direction = rotateByQuaternion([0, 0, 1], quaternion);
    return { direction, forward: direction.map((value) => -value), right, up };
  }
  const yaw = radians(camera.yaw);
  const pitch = radians(camera.pitch);
  const direction = [Math.cos(pitch) * Math.cos(yaw), Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch)];
  const forward = direction.map((value) => -value);
  const right = [-Math.sin(yaw), Math.cos(yaw), 0];
  const up = normalize(cross(right, forward));
  return { direction, forward, right, up };
}

export function cameraQuaternion(camera) {
  if (camera.rotation === 'free' && camera.quaternion) return normalizeQuaternion(camera.quaternion);
  return quaternionFromBasis(cameraBasis({ ...camera, rotation: 'vertical', quaternion: null }));
}

export function verticalCameraAngles(camera) {
  const { direction } = cameraBasis(camera);
  return {
    yaw: Math.atan2(direction[1], direction[0]) * 180 / Math.PI,
    pitch: Math.atan2(direction[2], Math.hypot(direction[0], direction[1])) * 180 / Math.PI,
  };
}

function trackballVector(point, viewport, basis) {
  const center = viewPoint({ x: viewport.width / 2, y: viewport.height / 2 }, viewport);
  const radius = Math.max(1, Math.min(viewport.width, viewport.height) / 2);
  const x = (point.x - center.x) / radius;
  const y = (center.y - point.y) / radius;
  const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
  return normalize(basis.right.map((value, index) => (
    value * x + basis.up[index] * y + basis.direction[index] * z
  )));
}

export function trackballQuaternion(camera, start, end, viewport) {
  const quaternion = cameraQuaternion(camera);
  const basis = cameraBasis({ ...camera, rotation: 'free', quaternion });
  const a = trackballVector(start, viewport, basis);
  const b = trackballVector(end, viewport, basis);
  const cosine = Math.max(-1, Math.min(1, dot(a, b)));
  let axis = cross(a, b);
  if (Math.hypot(...axis) < 1e-10) {
    if (cosine > 0) return quaternion;
    axis = cross(a, Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0]);
  }
  const half = -Math.atan2(Math.hypot(...cross(a, b)), cosine) / 2;
  const sine = Math.sin(half);
  const delta = [...normalize(axis).map((value) => value * sine), Math.cos(half)];
  return normalizeQuaternion(multiplyQuaternion(delta, quaternion));
}

export function viewPoint(point, viewport) {
  const view = viewport.view || { x: 0, y: 0, zoom: 1 };
  return {
    x: viewport.width / 2 + (point.x - viewport.width / 2) * view.zoom + view.x,
    y: viewport.height / 2 + (point.y - viewport.height / 2) * view.zoom + view.y,
  };
}

export function unviewPoint(point, viewport) {
  const view = viewport.view || { x: 0, y: 0, zoom: 1 };
  return {
    x: viewport.width / 2 + (point.x - viewport.width / 2 - view.x) / view.zoom,
    y: viewport.height / 2 + (point.y - viewport.height / 2 - view.y) / view.zoom,
  };
}

function cameraPosition(camera, direction) {
  const center = camera.center || { x: 0, y: 0, z: 0 };
  return [center.x || 0, center.y || 0, center.z || 0].map((value, index) => (
    value + direction[index] * camera.distance
  ));
}

export function setPerspectiveFov(camera, value) {
  const fov = Math.max(10, Math.min(120, Number(value) || camera.fov));
  const distanceRatio = Math.tan(radians(camera.fov) / 2) / Math.tan(radians(fov) / 2);
  camera.distance *= distanceRatio;
  camera.fov = fov;
  return camera;
}

export function setCameraProjection(camera, projection, viewport) {
  if (projection === camera.projection) return camera;
  const focal = viewport.height / (2 * Math.tan(radians(camera.fov) / 2));
  if (projection === 'perspective') camera.distance = focal / (camera.scale || 1);
  else camera.scale = focal / camera.distance;
  camera.projection = projection;
  return camera;
}

export function projectPoint(point, canvas, viewport = { width: 1000, height: 700 }) {
  if (canvas.dimension === '2d') {
    const projected = viewPoint({ x: point.x || 0, y: -(point.y || 0) }, viewport);
    return { ...projected, depth: 0 };
  }
  const camera = canvas.camera;
  const { direction, forward, right, up } = cameraBasis(camera);
  const position = cameraPosition(camera, direction);
  const relative = [(point.x || 0) - position[0], (point.y || 0) - position[1], (point.z || 0) - position[2]];
  const x = dot(relative, right);
  const y = dot(relative, up);
  const depth = dot(relative, forward);
  const unit = camera.scale || 1;
  const scale = camera.projection === 'perspective'
    ? viewport.height / (2 * Math.tan(radians(camera.fov) / 2) * Math.max(depth, 1e-6))
    : unit;
  const projected = viewPoint({
    x: viewport.width / 2 + x * scale,
    y: viewport.height / 2 - y * scale,
  }, viewport);
  return { ...projected, depth };
}

export function unprojectToWorkPlane(screen, canvas, viewport) {
  screen = unviewPoint(screen, viewport);
  if (canvas.dimension === '2d') return { x: screen.x, y: -screen.y, z: 0 };
  const camera = canvas.camera;
  const { direction, forward, right, up } = cameraBasis(camera);
  const origin = cameraPosition(camera, direction);
  const sx = screen.x - viewport.width / 2;
  const sy = viewport.height / 2 - screen.y;
  let ray;
  if (camera.projection === 'perspective') {
    const focal = viewport.height / (2 * Math.tan(radians(camera.fov) / 2));
    ray = normalize(forward.map((value, index) => value + right[index] * sx / focal + up[index] * sy / focal));
  } else {
    const scale = camera.scale || 1;
    const planeOrigin = origin.map((value, index) => value + right[index] * sx / scale + up[index] * sy / scale);
    ray = forward;
    const t = -planeOrigin[2] / (ray[2] || 1e-9);
    return { x: planeOrigin[0] + ray[0] * t, y: planeOrigin[1] + ray[1] * t, z: 0 };
  }
  const t = -origin[2] / (ray[2] || 1e-9);
  return { x: origin[0] + ray[0] * t, y: origin[1] + ray[1] * t, z: 0 };
}

export function screenDeltaToWorld(dx, dy, depth, canvas, viewport) {
  const zoom = viewport.view?.zoom || 1;
  dx /= zoom;
  dy /= zoom;
  if (canvas.dimension === '2d') return { x: dx, y: -dy, z: 0 };
  const camera = canvas.camera;
  const { right, up } = cameraBasis(camera);
  const scale = camera.projection === 'perspective'
    ? viewport.height / (2 * Math.tan(radians(camera.fov) / 2) * Math.max(depth, 1e-6))
    : camera.scale || 1;
  return {
    x: (dx * right[0] - dy * up[0]) / scale,
    y: (dx * right[1] - dy * up[1]) / scale,
    z: (dx * right[2] - dy * up[2]) / scale,
  };
}

export function screenToDepth(screen, reference, canvas, viewport) {
  screen = unviewPoint(screen, viewport);
  if (canvas.dimension === '2d') return { x: screen.x, y: -screen.y, z: 0 };
  const camera = canvas.camera;
  const { direction, forward, right, up } = cameraBasis(camera);
  const position = cameraPosition(camera, direction);
  const sx = screen.x - viewport.width / 2;
  const sy = viewport.height / 2 - screen.y;
  let origin;
  let ray;
  if (camera.projection === 'perspective') {
    const focal = viewport.height / (2 * Math.tan(radians(camera.fov) / 2));
    origin = position;
    ray = normalize(forward.map((value, index) => value + right[index] * sx / focal + up[index] * sy / focal));
  } else {
    const scale = camera.scale || 1;
    origin = position.map((value, index) => value + right[index] * sx / scale + up[index] * sy / scale);
    ray = forward;
  }
  const depth = projectPoint(reference, canvas, { ...viewport, view: undefined }).depth;
  const t = depth / (dot(ray, forward) || 1e-9);
  return { x: origin[0] + ray[0] * t, y: origin[1] + ray[1] * t, z: origin[2] + ray[2] * t };
}

export function snapToNearestAxis(point, fixed) {
  const dx = point.x - fixed.x;
  const dy = point.y - fixed.y;
  if (Math.abs(dx) > Math.abs(dy)) return { x: point.x, y: fixed.y };
  return { x: fixed.x, y: point.y };
}

export function snapToNearestWorldAxis(point, fixed) {
  const axes = ['x', 'y', 'z'];
  const deltas = axes.map((axis) => Math.abs((point[axis] || 0) - (fixed[axis] || 0)));
  const chosen = axes[deltas.indexOf(Math.max(...deltas))];
  const result = { x: fixed.x, y: fixed.y, z: fixed.z || 0 };
  result[chosen] = point[chosen] || 0;
  return result;
}

export function scaffoldAxes3D(canvas, steps = 10) {
  if (canvas.dimension !== '3d') return [];
  const scaffoldStep = canvas.scaffoldStep || 10;
  return (canvas.scaffolds || []).flatMap((scaffold) => ['x', 'y', 'z'].map((axis) => {
    const points = Array.from({ length: steps * 2 + 1 }, (_, index) => ({
      x: scaffold.x, y: scaffold.y, z: scaffold.z || 0,
      [axis]: (scaffold[axis] || 0) + (index - steps) * scaffoldStep,
    }));
    return { id: scaffold.id, axis, points, start: points[0], end: points[points.length - 1] };
  }));
}

export function scaffoldPoints3D(canvas, steps = 10) {
  const points = [];
  const occupied = new Set();
  for (const axis of scaffoldAxes3D(canvas, steps)) {
    for (const point of axis.points) {
      const key = `${point.x},${point.y},${point.z}`;
      if (occupied.has(key)) continue;
      occupied.add(key);
      points.push(point);
    }
  }
  return points;
}

export function curveControlPoint(anchor, direction = 1) {
  const scale = direction / 3;
  return {
    x: anchor.x + (anchor.tx || 0) * scale,
    y: anchor.y + (anchor.ty || 0) * scale,
    z: (anchor.z || 0) + (anchor.tz || 0) * scale,
  };
}

export function setCurveControlPoint(anchor, point, direction = 1) {
  const scale = 3 / direction;
  anchor.tx = (point.x - anchor.x) * scale;
  anchor.ty = (point.y - anchor.y) * scale;
  anchor.tz = (point.z - (anchor.z || 0)) * scale;
  return anchor;
}

export function findPointSnap(screen, objects, canvas, viewport, threshold = 12, excludeId = null) {
  let nearest = null;
  for (const object of objects) {
    if (object.visible === false || object.id === excludeId) continue;
    let candidates = [];
    if (object.type === 'point') candidates = [object];
    else if (object.type === 'line') {
      candidates = [
        { x: object.x1, y: object.y1, z: object.z1 },
        { x: object.x2, y: object.y2, z: object.z2 },
      ];
    } else if (object.type === 'curve') {
      candidates = [object.anchors[0], object.anchors[object.anchors.length - 1]];
    } else if (object.type === 'polygon') candidates = object.points;
    for (const candidate of candidates) {
      const projected = projectPoint(candidate, canvas, viewport);
      const distance = Math.hypot(screen.x - projected.x, screen.y - projected.y);
      if (distance <= threshold && (!nearest || distance < nearest.distance)) {
        nearest = { object, point: candidate, distance };
      }
    }
  }
  return nearest;
}

function projectTangent(anchor, canvas, viewport) {
  if (canvas.dimension === '2d') {
    const zoom = viewport.view?.zoom || 1;
    return { x: anchor.tx * zoom, y: -anchor.ty * zoom };
  }
  const epsilon = 0.001;
  const start = projectPoint(anchor, canvas, viewport);
  const end = projectPoint({
    x: anchor.x + (anchor.tx || 0) * epsilon,
    y: anchor.y + (anchor.ty || 0) * epsilon,
    z: (anchor.z || 0) + (anchor.tz || 0) * epsilon,
  }, canvas, viewport);
  return { x: (end.x - start.x) / epsilon, y: (end.y - start.y) / epsilon };
}

const baseScene = (object) => ({ id: object.id, type: object.type, visible: object.visible !== false, nodes: [] });
const withStyle = (object, values) => ({ ...values, style: object.style });

function cubicPoint(anchors, t) {
  const [p0, p1, p2, p3] = anchors;
  const m = 1 - t;
  return {
    x: m ** 3 * p0.x + 3 * m ** 2 * t * p1.x + 3 * m * t ** 2 * p2.x + t ** 3 * p3.x,
    y: m ** 3 * p0.y + 3 * m ** 2 * t * p1.y + 3 * m * t ** 2 * p2.y + t ** 3 * p3.y,
  };
}

function cubicTangent(anchors, t) {
  const [p0, p1, p2, p3] = anchors;
  const m = 1 - t;
  return {
    x: 3 * m ** 2 * (p1.x - p0.x) + 6 * m * t * (p2.x - p1.x) + 3 * t ** 2 * (p3.x - p2.x),
    y: 3 * m ** 2 * (p1.y - p0.y) + 6 * m * t * (p2.y - p1.y) + 3 * t ** 2 * (p3.y - p2.y),
  };
}

function cubicWorldPoint(anchors, t) {
  const point = cubicPoint(anchors, t);
  const [p0, p1, p2, p3] = anchors;
  const m = 1 - t;
  return {
    ...point,
    z: m ** 3 * (p0.z || 0) + 3 * m ** 2 * t * (p1.z || 0)
      + 3 * m * t ** 2 * (p2.z || 0) + t ** 3 * (p3.z || 0),
  };
}

function curveSegmentGeometry(object, index, canvas, viewport) {
  const a = object.anchors[index];
  const b = object.anchors[index + 1];
  const p0 = projectPoint(a, canvas, viewport);
  const p3 = projectPoint(b, canvas, viewport);
  const ta = projectTangent(a, canvas, viewport);
  const tb = projectTangent(b, canvas, viewport);
  return {
    world: [a, curveControlPoint(a, 1), curveControlPoint(b, -1), b],
    screen: [p0, { x: p0.x + ta.x / 3, y: p0.y + ta.y / 3 }, { x: p3.x - tb.x / 3, y: p3.y - tb.y / 3 }, p3],
  };
}

function splitCubic(points, t) {
  const interpolate = (a, b) => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  });
  const p01 = interpolate(points[0], points[1]);
  const p12 = interpolate(points[1], points[2]);
  const p23 = interpolate(points[2], points[3]);
  const p012 = interpolate(p01, p12);
  const p123 = interpolate(p12, p23);
  const middle = interpolate(p012, p123);
  return [
    [points[0], p01, p012, middle],
    [middle, p123, p23, points[3]],
  ];
}

function cubicBetween(points, start, end) {
  if (start <= 0 && end >= 1) return points;
  const right = splitCubic(points, start)[1];
  if (end >= 1) return right;
  return splitCubic(right, (end - start) / (1 - start))[0];
}

function visibleIntervals(max, gaps) {
  const intervals = [];
  let cursor = 0;
  const sorted = gaps.map((gap) => ({
    start: Math.max(0, Math.min(max, gap.start)),
    end: Math.max(0, Math.min(max, gap.end)),
  })).sort((a, b) => a.start - b.start);
  for (const gap of sorted) {
    if (gap.start > cursor + 1e-8) intervals.push({ start: cursor, end: gap.start });
    cursor = Math.max(cursor, gap.end);
  }
  if (cursor < max - 1e-8) intervals.push({ start: cursor, end: max });
  return intervals;
}

function createOcclusionPath(object, order, canvas, viewport) {
  const line = object.type === 'line';
  const segments = line ? 1 : object.anchors.length - 1;
  const curveSegments = line ? [] : Array.from({ length: segments }, (_, index) => (
    curveSegmentGeometry(object, index, canvas, viewport)
  ));
  const locate = (u) => {
    const index = Math.min(segments - 1, Math.max(0, Math.floor(u)));
    return { index, t: Math.max(0, Math.min(1, u - index)) };
  };
  const sample = (u) => {
    if (line) {
      const t = Math.max(0, Math.min(1, u));
      const world = {
        x: object.x1 + (object.x2 - object.x1) * t,
        y: object.y1 + (object.y2 - object.y1) * t,
        z: (object.z1 || 0) + ((object.z2 || 0) - (object.z1 || 0)) * t,
      };
      const screen = projectPoint(world, canvas, viewport);
      return { ...screen, world, depth: canvas.dimension === '2d' ? -order : screen.depth };
    }
    const { index, t } = locate(u);
    const geometry = curveSegments[index];
    const screen = cubicPoint(geometry.screen, t);
    const world = cubicWorldPoint(geometry.world, t);
    return { ...screen, world, depth: canvas.dimension === '2d' ? -order : projectPoint(world, canvas, viewport).depth };
  };
  const tangent = (u) => {
    if (line) {
      const a = projectPoint({ x: object.x1, y: object.y1, z: object.z1 }, canvas, viewport);
      const b = projectPoint({ x: object.x2, y: object.y2, z: object.z2 }, canvas, viewport);
      return { x: b.x - a.x, y: b.y - a.y };
    }
    const { index, t } = locate(u);
    return cubicTangent(curveSegments[index].screen, t);
  };
  const path = {
    id: object.id, kind: object.type, segments, max: segments, sample, tangent,
    occlusionRadius: canvas.dimension === '3d' ? 2 : 8,
  };
  if (canvas.dimension === '3d') {
    path.cylinderDistance = (frontWorld) => {
      const basis = cameraBasis(canvas.camera);
      const origin = cameraPosition(canvas.camera, basis.direction);
      const ray = canvas.camera.projection === 'perspective'
        ? normalize([frontWorld.x - origin[0], frontWorld.y - origin[1], frontWorld.z - origin[2]])
        : basis.forward;
      return (u) => {
        const world = sample(u).world;
        const relative = [world.x - origin[0], world.y - origin[1], world.z - origin[2]];
        const axial = dot(relative, ray);
        return Math.hypot(...relative.map((value, index) => value - axial * ray[index]));
      };
    };
  }
  return path;
}

export function occlusionGapsForCanvas(canvas, viewport) {
  const paths = canvas.objects.map((object, order) => ({ object, order }))
    .filter(({ object }) => object.visible !== false && ['line', 'curve'].includes(object.type)
      && (canvas.dimension === '2d' ? canvas.lineOcclusion !== false : object.style.occlusion !== false))
    .map(({ object, order }) => createOcclusionPath(object, order, canvas, viewport));
  return computeOcclusionGaps(paths);
}

function middleArrow(points, object) {
  if (object.style.arrowMid === 'none') return null;
  const tangent = points.tangent;
  const length = Math.hypot(tangent.x, tangent.y);
  if (!length) return null;
  return withStyle(object, {
    kind: 'mid-arrow', x: points.point.x, y: points.point.y,
    angle: Math.atan2(tangent.y, tangent.x) * 180 / Math.PI,
    arrow: object.style.arrowMid,
  });
}

function appendObjectLabel(scene, object, canvas, anchor) {
  if (!object.label) return;
  const offset = clampLabelOffset(canvas, object.labelOffset);
  scene.nodes.push(withStyle(object, {
    kind: 'text', x: anchor.x + offset.x, y: anchor.y + offset.y,
    text: object.label, fontSize: 20, align: 'middle', objectLabel: true,
  }));
}

function lineLabelAnchor(a, b, object) {
  const saved = Number(object.labelT);
  const t = Number.isFinite(saved) ? Math.max(0, Math.min(1, saved)) : 0.5;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function curveLabelAnchor(object, canvas, viewport) {
  const segmentCount = object.anchors.length - 1;
  if (segmentCount < 1) return projectPoint(object, canvas, viewport);
  const saved = Number(object.labelT);
  const t = Number.isFinite(saved) ? Math.max(0, Math.min(1, saved)) : 0.5;
  const parameter = t * segmentCount;
  const index = Math.min(segmentCount - 1, Math.floor(parameter));
  const local = parameter - index;
  const geometry = curveSegmentGeometry(object, index, canvas, viewport);
  return cubicPoint(geometry.screen, local);
}

export function sceneForObject(object, canvas, viewport, automaticGaps = []) {
  const scene = baseScene(object);
  if (!scene.visible) return scene;
  const project = (point) => projectPoint(point, canvas, viewport);

  if (object.type === 'point') {
    const p = project(object);
    scene.nodes.push(withStyle(object, { kind: 'circle', cx: p.x, cy: p.y, r: object.r, point: true }));
    appendObjectLabel(scene, object, canvas, p);
  } else if (object.type === 'line') {
    const a = project({ x: object.x1, y: object.y1, z: object.z1 });
    const b = project({ x: object.x2, y: object.y2, z: object.z2 });
    const gaps = [...automaticGaps];
    const parts = visibleIntervals(1, gaps);
    for (const part of parts) {
      const pointAt = (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      const start = pointAt(part.start);
      const end = pointAt(part.end);
      scene.nodes.push(withStyle(object, {
        kind: 'path', d: `M ${start.x} ${start.y} L ${end.x} ${end.y}`,
        arrowStart: part.start === 0 ? object.style.arrowStart : 'none',
        arrowEnd: part.end === 1 ? object.style.arrowEnd : 'none',
      }));
    }
    const middleHidden = gaps.some((gap) => gap.start <= 0.5 && gap.end >= 0.5);
    if (parts.length && !middleHidden) {
      const arrow = middleArrow({ point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, tangent: { x: b.x - a.x, y: b.y - a.y } }, object);
      if (arrow) scene.nodes.push(arrow);
    }
    appendObjectLabel(scene, object, canvas, lineLabelAnchor(a, b, object));
  } else if (object.type === 'curve') {
    const segmentCount = object.anchors.length - 1;
    const middleIndex = Math.floor((segmentCount - 1) / 2);
    const middle = middleIndex + 0.5;
    const middleHidden = automaticGaps.some((gap) => gap.start <= middle && gap.end >= middle);
    for (let index = 0; index < segmentCount; index += 1) {
      const geometry = curveSegmentGeometry(object, index, canvas, viewport);
      const localGaps = automaticGaps.filter((gap) => gap.end > index && gap.start < index + 1).map((gap) => ({
        start: Math.max(0, gap.start - index), end: Math.min(1, gap.end - index),
      }));
      const parts = visibleIntervals(1, localGaps);
      for (const part of parts) {
        const anchors = cubicBetween(geometry.screen, part.start, part.end);
        const [p0, p1, p2, p3] = anchors;
        scene.nodes.push(withStyle(object, {
          kind: 'path', d: `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`,
          arrowStart: index === 0 && part.start === 0 ? object.style.arrowStart : 'none',
          arrowEnd: index === segmentCount - 1 && part.end === 1 ? object.style.arrowEnd : 'none',
        }));
      }
      if (index === middleIndex && !middleHidden) {
        const arrow = middleArrow({ point: cubicPoint(geometry.screen, 0.5), tangent: cubicTangent(geometry.screen, 0.5) }, object);
        if (arrow) scene.nodes.push(arrow);
      }
    }
    appendObjectLabel(scene, object, canvas, curveLabelAnchor(object, canvas, viewport));
  } else if (object.type === 'circle') {
    const center = project({ x: object.cx, y: object.cy, z: object.cz });
    if (canvas.dimension === '2d') {
      scene.nodes.push(withStyle(object, {
        kind: 'circle', cx: center.x, cy: center.y, r: object.r * (viewport.view?.zoom || 1),
      }));
    } else {
      const normal = normalize([object.nx, object.ny, object.nz]);
      const seed = Math.abs(normal[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
      const u = normalize(cross(normal, seed));
      const v = normalize(cross(normal, u));
      const points = Array.from({ length: 49 }, (_, index) => {
        const angle = TAU * index / 48;
        return project({
          x: object.cx + object.r * (u[0] * Math.cos(angle) + v[0] * Math.sin(angle)),
          y: object.cy + object.r * (u[1] * Math.cos(angle) + v[1] * Math.sin(angle)),
          z: object.cz + object.r * (u[2] * Math.cos(angle) + v[2] * Math.sin(angle)),
        });
      });
      scene.nodes.push(withStyle(object, { kind: 'path', d: points.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' '), closed: true }));
    }
  } else if (object.type === 'polygon') {
    const points = object.points.map(project);
    if (points.length > 1) scene.nodes.push(withStyle(object, {
      kind: 'path', d: points.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' '), closed: true,
    }));
  } else if (object.type === 'region') {
    if (object.segments.length) {
      const start = project(object.segments[0].a);
      const commands = object.segments.map((segment) => {
        if (segment.kind === 'line') {
          const end = project(segment.b);
          return `L ${end.x} ${end.y}`;
        }
        const geometry = curveSegmentGeometry({ anchors: [segment.a, segment.b] }, 0, canvas, viewport);
        const [, p1, p2, p3] = geometry.screen;
        return `C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`;
      });
      scene.nodes.push(withStyle(object, {
        kind: 'path', d: `M ${start.x} ${start.y} ${commands.join(' ')}`, closed: true, fillOnly: true,
      }));
    }
  } else if (object.type === 'portal') {
    const p = project(object);
    const zoom = viewport.view?.zoom || 1;
    const width = object.width * zoom;
    const height = object.height * zoom;
    scene.nodes.push(withStyle(object, {
      kind: 'portal', x: p.x - width / 2, y: p.y - height / 2, width, height,
      viewWidth: object.width, viewHeight: object.height,
      targetCanvasId: object.targetCanvasId, targetView: object.targetView,
      targetCamera: object.targetCamera || null,
    }));
  } else if (object.type === 'text') {
    const p = project(object);
    const boxShape = ['none', 'rect', 'ellipse'].includes(object.boxShape) ? object.boxShape : 'none';
    const background = object.background !== false;
    if (background || boxShape !== 'none') {
      scene.nodes.push(withStyle(object, {
        kind: 'text-box', x: p.x, y: p.y,
        width: Math.max(1, Number(object.boxWidth) || 160),
        height: Math.max(1, Number(object.boxHeight) || 60),
        shape: boxShape, background,
      }));
    }
    scene.nodes.push(withStyle(object, {
      kind: 'text', x: p.x, y: p.y, text: object.text,
      fontSize: object.fontSize, align: 'middle',
    }));
  }
  return scene;
}

function polygonFragmentScene(fragment, object, canvas, viewport) {
  const scene = baseScene(object);
  const points = fragment.points.map((point) => projectPoint(point, canvas, viewport));
  scene.nodes.push(withStyle(object, {
    kind: 'path', d: points.map((point, index) => `${index ? 'L' : 'M'} ${point.x} ${point.y}`).join(' '),
    closed: true, fillOnly: true,
  }));
  const edges = [];
  for (let index = 0; index < points.length; index += 1) {
    if (!fragment.boundaries[index]) continue;
    const next = points[(index + 1) % points.length];
    edges.push(`M ${points[index].x} ${points[index].y} L ${next.x} ${next.y}`);
  }
  if (edges.length) scene.nodes.push(withStyle(object, { kind: 'path', d: edges.join(' ') }));
  return scene;
}

export function sceneForCanvas(canvas, viewport) {
  const gaps = occlusionGapsForCanvas(canvas, viewport);
  const scenes = canvas.objects.map((object) => sceneForObject(object, canvas, viewport, gaps.get(object.id) || []));
  if (canvas.dimension !== '3d') return scenes;
  const polygons = canvas.objects.filter((object) => object.type === 'polygon'
    && object.visible !== false && Number(object.style.fillOpacity) >= 1 - 1e-8 && object.points.length >= 3);
  if (!polygons.length) return scenes;
  const basis = cameraBasis(canvas.camera);
  const eye = cameraPosition(canvas.camera, basis.direction);
  const fragments = polygonOcclusionFragments(polygons, { x: eye[0], y: eye[1], z: eye[2] });
  const handled = new Set(fragments.map((fragment) => fragment.id));
  if (!handled.size) return scenes;
  const byId = new Map(polygons.map((polygon) => [polygon.id, polygon]));
  const ordered = fragments.map((fragment) => polygonFragmentScene(fragment, byId.get(fragment.id), canvas, viewport));
  let inserted = false;
  return scenes.flatMap((scene) => {
    if (!handled.has(scene.id)) return [scene];
    if (inserted) return [];
    inserted = true;
    return ordered;
  });
}
