const coordinate = (point, axis) => Number(point?.[axis]) || 0;

function pointDistance(a, b) {
  return Math.hypot(...['x', 'y', 'z'].map((axis) => coordinate(a, axis) - coordinate(b, axis)));
}

function reverseSegment(segment) {
  if (segment.kind === 'line') return { kind: 'line', a: structuredClone(segment.b), b: structuredClone(segment.a) };
  const tangent = (point) => ({
    tx: -(point.tx || 0), ty: -(point.ty || 0), tz: -(point.tz || 0),
  });
  return {
    kind: 'curve',
    a: { ...structuredClone(segment.b), ...tangent(segment.b) },
    b: { ...structuredClone(segment.a), ...tangent(segment.a) },
  };
}

function objectSegments(object) {
  if (object.type === 'line') {
    return [{
      kind: 'line',
      a: { x: object.x1, y: object.y1, z: object.z1 || 0 },
      b: { x: object.x2, y: object.y2, z: object.z2 || 0 },
    }];
  }
  if (object.type === 'curve') {
    return object.anchors.slice(0, -1).map((anchor, index) => ({
      kind: 'curve', a: structuredClone(anchor), b: structuredClone(object.anchors[index + 1]),
    }));
  }
  throw new Error('边界必须是直线或曲线');
}

export function regionSegmentsAreClosed(segments) {
  if (!Array.isArray(segments) || !segments.length) return false;
  return segments.every((segment, index) => {
    const next = segments[(index + 1) % segments.length];
    return pointDistance(segment.b, next.a) <= 1e-7;
  });
}

export function regionSegmentsFromObjects(objects) {
  if (!objects.length || objects.some((object) => !['line', 'curve'].includes(object.type))) {
    throw new Error('边界必须是直线或曲线');
  }
  const remaining = objects.flatMap(objectSegments);
  const ordered = [remaining.shift()];
  const start = ordered[0].a;
  let current = ordered[0].b;
  while (pointDistance(current, start) > 1e-7) {
    let nearest = null;
    for (let index = 0; index < remaining.length; index += 1) {
      const segment = remaining[index];
      const forward = pointDistance(current, segment.a);
      const backward = pointDistance(current, segment.b);
      const reversed = backward < forward;
      const distance = Math.min(forward, backward);
      if (distance <= 1e-7 && (!nearest || distance < nearest.distance)) {
        nearest = { index, reversed, distance };
      }
    }
    if (!nearest) throw new Error('线条未形成闭合区域');
    const [segment] = remaining.splice(nearest.index, 1);
    const next = nearest.reversed ? reverseSegment(segment) : segment;
    ordered.push(next);
    current = next.b;
  }
  if (remaining.length || !regionSegmentsAreClosed(ordered)) throw new Error('线条未形成单个闭合区域');
  return ordered;
}
