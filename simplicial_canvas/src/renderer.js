import { sceneForCanvas } from './geometry.js';
import { hasMathMarkup, renderMathText } from './math.js';

const NS = 'http://www.w3.org/2000/svg';
const number = (value) => Number(Number(value).toFixed(4));

export function svgElement(tag, attributes = {}) {
  const element = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value !== undefined && value !== null) element.setAttribute(key, String(value));
  }
  return element;
}

function marker(defs, sceneId, position, type, style, markerPrefix = '') {
  if (!type || type === 'none') return null;
  const markerId = `arrow-${markerPrefix}${sceneId}-${position}`;
  const size = Math.max(8, style.strokeWidth * 4);
  const element = svgElement('marker', {
    id: markerId, markerWidth: size, markerHeight: size,
    refX: size - 1, refY: size / 2,
    viewBox: `0 0 ${size} ${size}`, markerUnits: 'userSpaceOnUse',
    orient: position === 'start' ? 'auto-start-reverse' : 'auto',
  });
  const path = type === 'solid'
    ? `M 0 0 L ${size} ${size / 2} L 0 ${size} Z`
    : `M 1 1 L ${size - 1} ${size / 2} L 1 ${size - 1}`;
  element.append(svgElement('path', {
    d: path,
    fill: type === 'solid' ? style.stroke : 'none',
    stroke: style.stroke,
    'stroke-width': Math.max(1, style.strokeWidth),
    'stroke-opacity': style.strokeOpacity,
    'stroke-linejoin': 'round',
    'stroke-linecap': 'round',
  }));
  defs.append(element);
  return `url(#${markerId})`;
}

function styleNode(element, node) {
  const style = node.style;
  if (node.kind === 'text-box') {
    const framed = node.shape !== 'none';
    element.setAttribute('fill', node.background ? style.fill : 'none');
    element.setAttribute('fill-opacity', node.background ? style.fillOpacity : 0);
    element.setAttribute('stroke', framed ? style.stroke : 'none');
    element.setAttribute('stroke-opacity', framed ? style.strokeOpacity : 0);
    element.setAttribute('stroke-width', framed ? style.strokeWidth : 0);
    element.setAttribute('stroke-linejoin', 'round');
    if (framed && style.dash?.length) element.setAttribute('stroke-dasharray', style.dash.join(' '));
    return;
  }
  const text = node.kind === 'text';
  const solidArrow = node.kind === 'mid-arrow' && node.arrow === 'solid';
  const filled = node.kind === 'circle' || node.closed || text || solidArrow;
  element.setAttribute('fill', filled ? (text || solidArrow ? style.stroke : style.fill) : 'none');
  element.setAttribute('fill-opacity', filled ? (text || solidArrow ? style.strokeOpacity : style.fillOpacity) : 0);
  element.setAttribute('stroke', text || node.fillOnly ? 'none' : style.stroke);
  element.setAttribute('stroke-opacity', style.strokeOpacity);
  element.setAttribute('stroke-width', text || node.fillOnly ? 0 : style.strokeWidth);
  if (node.fillOnly) element.setAttribute('stroke-opacity', 0);
  element.setAttribute('stroke-linecap', 'round');
  element.setAttribute('stroke-linejoin', 'round');
  if (!text && style.dash?.length) element.setAttribute('stroke-dasharray', style.dash.join(' '));
}

function appendPortal(group, node, defs, sceneId, context) {
  const element = svgElement('g', { class: 'portal' });
  const nested = svgElement('svg', {
    class: 'portal-view', x: number(node.x), y: number(node.y),
    width: number(node.width), height: number(node.height),
    viewBox: `0 0 ${number(node.viewWidth)} ${number(node.viewHeight)}`,
    overflow: 'hidden', 'pointer-events': 'none', 'data-target-canvas': node.targetCanvasId,
  });
  const target = context.project?.canvases?.find((canvas) => canvas.id === node.targetCanvasId);
  if (target && !context.portalStack.includes(target.id)) {
    const nestedDefs = svgElement('defs');
    const content = svgElement('g', { class: 'portal-scene' });
    const renderTarget = target.dimension === '3d' && node.targetCamera
      ? { ...target, camera: node.targetCamera }
      : target;
    nested.append(nestedDefs, content);
    renderSceneGroup(content, nestedDefs, renderTarget, {
      width: node.viewWidth, height: node.viewHeight, view: node.targetView,
    }, {
      ...context,
      portalStack: [...context.portalStack, target.id],
      markerPrefix: `${context.markerPrefix}portal-${sceneId}-`,
    });
  }
  const frame = svgElement('rect', {
    class: 'portal-frame', x: number(node.x), y: number(node.y),
    width: number(node.width), height: number(node.height),
    fill: '#ffffff', 'fill-opacity': 0, 'pointer-events': 'all',
    stroke: node.style.stroke, 'stroke-opacity': node.style.strokeOpacity,
    'stroke-width': node.style.strokeWidth, 'stroke-linejoin': 'round',
  });
  if (node.style.dash?.length) frame.setAttribute('stroke-dasharray', node.style.dash.join(' '));
  element.append(nested, frame);
  group.append(element);
}

function appendNode(group, node, defs, sceneId, context) {
  if (node.kind === 'portal') {
    appendPortal(group, node, defs, sceneId, context);
    return;
  }
  let element;
  if (node.kind === 'text-box') {
    if (node.shape === 'ellipse') {
      element = svgElement('ellipse', {
        class: 'text-box', cx: number(node.x), cy: number(node.y),
        rx: number(node.width / 2), ry: number(node.height / 2),
      });
    } else {
      element = svgElement('rect', {
        class: 'text-box', x: number(node.x - node.width / 2), y: number(node.y - node.height / 2),
        width: number(node.width), height: number(node.height),
      });
    }
  } else if (node.kind === 'circle') {
    element = svgElement('circle', { cx: number(node.cx), cy: number(node.cy), r: number(node.r) });
  } else if (node.kind === 'path') {
    const d = `${node.d}${node.closed ? ' Z' : ''}`.replace(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi, (value) => String(number(value)));
    element = svgElement('path', { d });
    const start = marker(defs, sceneId, 'start', node.arrowStart, node.style, context.markerPrefix);
    const end = marker(defs, sceneId, 'end', node.arrowEnd, node.style, context.markerPrefix);
    if (start) element.setAttribute('marker-start', start);
    if (end) element.setAttribute('marker-end', end);
  } else if (node.kind === 'text') {
    if (!node.text) {
      element = svgElement('g', {
        class: 'text-content', x: number(node.x), y: number(node.y),
        'font-size': node.fontSize, 'text-anchor': 'middle', 'dominant-baseline': 'central',
      });
    } else if (hasMathMarkup(node.text)) {
      element = renderMathText(node);
    } else {
      const lines = node.text.split('\n');
      const lineHeight = node.fontSize * 1.25;
      element = svgElement('text', {
        class: 'text-content', x: number(node.x), y: number(node.y - (lines.length - 1) * lineHeight / 2),
        'font-size': node.fontSize, 'text-anchor': 'middle', 'dominant-baseline': 'central',
        'font-family': 'Arial, sans-serif',
      });
      lines.forEach((line, index) => {
        const tspan = svgElement('tspan', { x: number(node.x), dy: index ? lineHeight : 0 });
        tspan.textContent = line;
        element.append(tspan);
      });
    }
  } else if (node.kind === 'mid-arrow') {
    const size = Math.max(8, node.style.strokeWidth * 4);
    const d = node.arrow === 'solid'
      ? `M ${-size} ${-size / 2} L 0 0 L ${-size} ${size / 2} Z`
      : `M ${-size} ${-size / 2} L 0 0 L ${-size} ${size / 2}`;
    element = svgElement('path', {
      d, transform: `translate(${number(node.x)} ${number(node.y)}) rotate(${number(node.angle)})`,
      fill: node.arrow === 'solid' ? node.style.stroke : 'none',
      'fill-opacity': node.style.strokeOpacity,
    });
  }
  if (!element) return;
  if (node.objectLabel) {
    element.setAttribute('class', `${element.getAttribute('class') || ''} object-label`.trim());
    element.setAttribute('data-object-label', '');
  }
  styleNode(element, node);
  group.append(element);
}

export function renderSceneGroup(group, defs, canvas, viewport, options = {}) {
  group.replaceChildren();
  defs.replaceChildren();
  const context = {
    project: null, portalStack: [canvas.id], markerPrefix: '', ...options,
  };
  const scenes = sceneForCanvas(canvas, viewport);
  for (const scene of scenes) {
    if (!scene.visible) continue;
    const groupElement = svgElement('g', { 'data-id': scene.id, 'data-type': scene.type });
    for (const node of scene.nodes) appendNode(groupElement, node, defs, scene.id, context);
    group.append(groupElement);
  }
}

export function serializeCanvasSvg(canvas, viewport, project = null) {
  const svg = svgElement('svg', {
    xmlns: NS, width: viewport.width, height: viewport.height,
    viewBox: `0 0 ${viewport.width} ${viewport.height}`,
    class: 'export-measure',
  });
  const defs = svgElement('defs');
  const group = svgElement('g');
  svg.append(defs, group);
  document.body.append(svg);
  renderSceneGroup(group, defs, canvas, viewport, { project, markerPrefix: 'export-' });

  let bounds;
  try {
    bounds = group.getBBox();
  } finally {
    const visibleObjects = canvas.objects.filter((object) => object.visible !== false);
    const strokePad = Math.max(0, ...visibleObjects.map((object) => object.style.strokeWidth / 2));
    const arrowPad = Math.max(0, ...visibleObjects.map((object) => (
      ['arrowStart', 'arrowEnd', 'arrowMid'].some((key) => object.style[key] !== 'none') ? object.style.strokeWidth * 4 : 0
    )));
    const padding = 16 + strokePad + arrowPad;
    const x = Number.isFinite(bounds?.x) ? bounds.x - padding : 0;
    const y = Number.isFinite(bounds?.y) ? bounds.y - padding : 0;
    const width = Math.max(1, (bounds?.width || 100) + padding * 2);
    const height = Math.max(1, (bounds?.height || 100) + padding * 2);
    svg.setAttribute('viewBox', `${number(x)} ${number(y)} ${number(width)} ${number(height)}`);
    svg.setAttribute('width', number(width));
    svg.setAttribute('height', number(height));
    svg.removeAttribute('class');
    const result = `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(svg)}\n`;
    svg.remove();
    return result;
  }
}
