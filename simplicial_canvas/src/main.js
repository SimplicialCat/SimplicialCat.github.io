import {
  activeCanvas, centerObjects, clampLabelOffset, clone, createCanvas, createCanvasObject, createProject, crossDimensionScaleFactor, duplicateObject,
  flipObjects, GRID_STEP_2D, hasGridAlignedGeometry, id, moveObject, parseProject, rememberCanvasProperty, resetCanvasView, rotateObjects,
  scaleObjects, serializeProject, snapObjectsMove2D, snapTextBoxSize, textBoxGridSize,
} from './model.js';
import { regionSegmentsFromObjects } from './region.js';
import {
  cameraBasis, cameraQuaternion, curveControlPoint, findPointSnap, projectPoint,
  scaffoldAxes3D, scaffoldPoints3D, sceneForCanvas, screenDeltaToWorld, screenToDepth,
  setCameraProjection, setCurveControlPoint, setPerspectiveFov, snapToNearestWorldAxis, trackballQuaternion,
  unviewPoint, verticalCameraAngles, viewPoint,
} from './geometry.js';
import { renderSceneGroup, serializeCanvasSvg, svgElement } from './renderer.js';
import { openProjectFile, saveFile } from './storage.js';

const $ = (selector) => document.querySelector(selector);
const stage = $('#stage');
const canvasElement = $('#canvas');
const sceneElement = $('#scene');
const defsElement = $('#editor-defs');
const helpersElement = $('#helpers-layer');
const draftElement = $('#draft-layer');
const selectionElement = $('#selection-layer');
const marqueeElement = $('#marquee');
const propertiesElement = $('#properties');
const tabsElement = $('#canvas-tabs');
const fileInput = $('#file-input');
const textEditor = $('#text-editor');
const portalDialog = $('#portal-editor');
const portalTarget = $('#portal-target');
const portalPreview = $('#portal-preview');
const portalConfirm = $('#portal-confirm');

let project = createProject();
let selected = new Set();
let tool = 'select';
let viewport = { width: 1000, height: 700 };
let interaction = null;
let draft = null;
let textEdit = null;
let portalSession = null;
let portalPreviewInteraction = null;
let lastTextPress = null;
let hoverSnap = null;
let clipboard = [];
let clipboardDimension = '2d';
let undoStack = [];
let redoStack = [];

const current = () => activeCanvas(project);
const selectedObjects = () => current().objects.filter((object) => selected.has(object.id));
const snapshot = () => JSON.stringify(project);

function pushHistory() {
  undoStack.push(snapshot());
  if (undoStack.length > 100) undoStack.shift();
  redoStack = [];
}

function mutate(callback) {
  pushHistory();
  callback();
  renderAll();
}

function undo() {
  if (!undoStack.length) return;
  redoStack.push(snapshot());
  project = JSON.parse(undoStack.pop());
  selected.clear();
  draft = null;
  renderAll();
}

function redo() {
  if (!redoStack.length) return;
  undoStack.push(snapshot());
  project = JSON.parse(redoStack.pop());
  selected.clear();
  draft = null;
  renderAll();
}

function clientPoint(event) {
  const matrix = canvasElement.getScreenCTM();
  if (!matrix) return { x: 0, y: 0 };
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  return { x: point.x, y: point.y };
}

function positionTextEditor() {
  if (!textEdit) return;
  const { object, canvasId } = textEdit;
  if (canvasId !== current().id || !current().objects.includes(object)) {
    textEdit = null;
    textEditor.hidden = true;
    return;
  }
  const matrix = canvasElement.getScreenCTM();
  if (!matrix) return;
  const center = projectPoint(object, current(), viewport);
  const screen = new DOMPoint(center.x, center.y).matrixTransform(matrix);
  const bounds = stage.getBoundingClientRect();
  const scaleX = Math.hypot(matrix.a, matrix.b);
  const scaleY = Math.hypot(matrix.c, matrix.d);
  const width = object.boxWidth * scaleX;
  const height = object.boxHeight * scaleY;
  const fontSize = object.fontSize * scaleY;
  const lineCount = textEditor.value.split('\n').length;
  textEditor.style.left = `${screen.x - bounds.left}px`;
  textEditor.style.top = `${screen.y - bounds.top}px`;
  textEditor.style.width = `${width}px`;
  textEditor.style.height = `${height}px`;
  textEditor.style.fontSize = `${fontSize}px`;
  textEditor.style.lineHeight = `${fontSize * 1.25}px`;
  textEditor.style.paddingTop = `${Math.max(4, (height - lineCount * fontSize * 1.25) / 2)}px`;
  textEditor.style.color = object.style.stroke;
}

function finishTextEdit(cancel = false) {
  if (!textEdit) return;
  const session = textEdit;
  textEdit = null;
  textEditor.hidden = true;
  const value = cancel ? session.original : textEditor.value;
  if (value === session.object.text) return;
  if (session.created) {
    session.object.text = value;
    renderAll();
  } else {
    mutate(() => { session.object.text = value; });
  }
}

function editText(object, created = false) {
  finishTextEdit();
  textEdit = { object, canvasId: current().id, original: object.text, created };
  textEditor.value = object.text;
  textEditor.hidden = false;
  selected = new Set([object.id]);
  renderAll();
  textEditor.focus({ preventScroll: true });
  textEditor.select();
}

function portalTargets() {
  return project.canvases.filter((canvas) => canvas.id !== current().id);
}

function initialPortalTargetView(target, object) {
  const targetZoom = Math.max(0.1, target.view?.zoom || 1);
  const ratio = Math.min(object.width / viewport.width, object.height / viewport.height);
  const zoom = targetZoom * ratio;
  if (target.dimension === '3d') {
    return {
      x: (target.view?.x || 0) * ratio,
      y: (target.view?.y || 0) * ratio,
      zoom,
    };
  }
  return {
    x: (object.width / 2 - viewport.width / 2) * zoom + (target.view?.x || 0) * ratio,
    y: (object.height / 2 - viewport.height / 2) * zoom + (target.view?.y || 0) * ratio,
    zoom,
  };
}

function renderPortalPreview() {
  if (!portalSession) return;
  const { object, targetView, targetCamera } = portalSession;
  const width = Math.max(1, object.width);
  const height = Math.max(1, object.height);
  portalPreview.replaceChildren();
  portalPreview.style.aspectRatio = `${width} / ${height}`;
  portalPreview.setAttribute('viewBox', `0 0 ${width} ${height}`);
  portalTarget.value = portalSession.targetCanvasId;
  const target = project.canvases.find((canvas) => canvas.id === portalSession.targetCanvasId);
  portalConfirm.disabled = !target;
  if (!target) return;
  const renderTarget = target.dimension === '3d' && targetCamera
    ? { ...target, camera: targetCamera }
    : target;
  const defs = svgElement('defs');
  const group = svgElement('g');
  portalPreview.append(defs, group);
  renderSceneGroup(group, defs, renderTarget, { width, height, view: targetView }, {
    project, markerPrefix: 'portal-preview-',
  });
}

function openPortalEditor(object, created = false) {
  finishTextEdit();
  const targets = portalTargets();
  const targetCanvasId = object.targetCanvasId || targets[0]?.id || '';
  const target = targets.find((canvas) => canvas.id === targetCanvasId);
  portalSession = {
    object, created, targetCanvasId,
    targetView: created && target
      ? initialPortalTargetView(target, object)
      : clone(object.targetView || { x: 0, y: 0, zoom: 1 }),
    targetCamera: target?.dimension === '3d'
      ? clone(object.targetCamera || target.camera)
      : null,
  };
  portalTarget.replaceChildren();
  for (const canvas of targets) {
    const option = document.createElement('option');
    option.value = canvas.id;
    option.textContent = canvas.name;
    portalTarget.append(option);
  }
  portalDialog.showModal();
  renderPortalPreview();
}

function closePortalEditor(confirm = false) {
  if (!portalSession) return;
  const session = portalSession;
  portalSession = null;
  portalPreviewInteraction = null;
  if (portalDialog.open) portalDialog.close();
  const target = project.canvases.find((canvas) => canvas.id === session.targetCanvasId);
  if (confirm && target) {
    if (session.created) {
      session.object.targetCanvasId = target.id;
      session.object.targetView = clone(session.targetView);
      session.object.targetCamera = clone(session.targetCamera);
      addObject(session.object);
    } else {
      const changed = session.object.targetCanvasId !== target.id
        || JSON.stringify(session.object.targetView) !== JSON.stringify(session.targetView)
        || JSON.stringify(session.object.targetCamera || null) !== JSON.stringify(session.targetCamera);
      if (changed) {
        mutate(() => {
          session.object.targetCanvasId = target.id;
          session.object.targetView = clone(session.targetView);
          session.object.targetCamera = clone(session.targetCamera);
        });
      } else renderAll();
    }
  } else {
    if (session.created) selected.clear();
    renderAll();
  }
}

function portalPreviewPoint(event) {
  const matrix = portalPreview.getScreenCTM();
  if (!matrix) return { x: 0, y: 0 };
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  return { x: point.x, y: point.y };
}

function hitLineAt(point) {
  const groups = [...sceneElement.querySelectorAll(':scope > [data-type="line"], :scope > [data-type="curve"]')];
  for (const group of groups.reverse()) {
    const paths = [...group.querySelectorAll('path:not([transform])')];
    for (const path of paths.reverse()) {
      const width = path.getAttribute('stroke-width');
      try {
        path.setAttribute('stroke-width', String(Number(width) * 2));
        if (path.isPointInStroke(new DOMPoint(point.x, point.y))) return group.dataset.id;
      } finally {
        if (width === null) path.removeAttribute('stroke-width'); else path.setAttribute('stroke-width', width);
      }
    }
  }
  return null;
}

const auxiliaryPoints = () => scaffoldPoints3D(current());

function snapPointForCanvas(point, fixed = null, worldAxis = false) {
  if (current().dimension === '2d') {
    if (!current().gridSnap) return { point, snapped: false };
    const snapped = {
      x: Math.round(point.x / GRID_STEP_2D) * GRID_STEP_2D,
      y: Math.round(point.y / GRID_STEP_2D) * GRID_STEP_2D,
      z: 0,
    };
    if (worldAxis && fixed) {
      for (const axis of ['x', 'y']) {
        if ((point[axis] || 0) === (fixed[axis] || 0)) snapped[axis] = fixed[axis] || 0;
      }
    }
    return { point: snapped, snapped: true };
  }
  const projected = projectPoint(point, current(), viewport);
  let candidates = auxiliaryPoints();
  if (worldAxis && fixed) {
    const fixedAxes = ['x', 'y', 'z'].filter((axis) => (point[axis] || 0) === (fixed[axis] || 0));
    candidates = candidates.filter((candidate) => fixedAxes.every((axis) => (candidate[axis] || 0) === (fixed[axis] || 0)));
  }
  let nearest = null;
  for (const candidate of candidates) {
    const screen = projectPoint(candidate, current(), viewport);
    const distance = Math.hypot(screen.x - projected.x, screen.y - projected.y);
    if (!nearest || distance < nearest.distance) nearest = { point: candidate, distance };
  }
  const threshold = Math.max(6, (current().scaffoldStep || 10) * (current().view.zoom || 1) * 0.5);
  const snapped = Boolean(nearest && nearest.distance <= threshold);
  return { point: snapped ? nearest.point : point, snapped };
}

function snapCurveMove(original, delta) {
  let nearest = null;
  for (const anchor of [original.anchors[0], original.anchors[original.anchors.length - 1]]) {
    const candidate = {
      x: anchor.x + delta.x, y: anchor.y + delta.y, z: (anchor.z || 0) + delta.z,
    };
    const screen = projectPoint(candidate, current(), viewport);
    const snap = findPointSnap(screen, current().objects, current(), viewport, 12, original.id);
    if (snap && (!nearest || snap.distance < nearest.distance)) {
      nearest = {
        anchor, distance: snap.distance, radius: Math.max(9, (snap.object.r || 4) + 5),
        point: { x: snap.point.x, y: snap.point.y, z: snap.point.z || 0 },
      };
    }
    const auxiliary = snapPointForCanvas(candidate);
    if (auxiliary.snapped) {
      const targetScreen = projectPoint(auxiliary.point, current(), viewport);
      const distance = Math.hypot(screen.x - targetScreen.x, screen.y - targetScreen.y);
      if (!nearest || distance < nearest.distance) {
        nearest = { anchor, distance, point: auxiliary.point, radius: 9 };
      }
    }
  }
  if (!nearest) return null;
  return {
    point: nearest.point,
    radius: nearest.radius,
    delta: {
      x: nearest.point.x - nearest.anchor.x,
      y: nearest.point.y - nearest.anchor.y,
      z: nearest.point.z - (nearest.anchor.z || 0),
    },
  };
}

function worldPoint(event, reference = null, { fixed = null, excludeId = null, feedback = draft } = {}) {
  reference ||= current().dimension === '3d' ? current().camera.center : { x: 0, y: 0, z: 0 };
  const screen = clientPoint(event);
  const snap = findPointSnap(screen, current().objects, current(), viewport, 12, excludeId);
  let point = snap
    ? { x: snap.point.x, y: snap.point.y, z: snap.point.z || 0 }
    : screenToDepth(screen, reference, current(), viewport);
  if (feedback) {
    feedback.snap = snap ? { point, radius: Math.max(9, (snap.object.r || 4) + 5) } : null;
  }
  const worldAxis = Boolean(!snap && fixed && event.shiftKey);
  if (worldAxis) point = snapToNearestWorldAxis(point, fixed);
  if (!snap) {
    const auxiliary = snapPointForCanvas(point, fixed, worldAxis);
    point = auxiliary.point;
    if (feedback && auxiliary.snapped) feedback.snap = { point, radius: 9 };
  }
  return point;
}

function renderTabs() {
  tabsElement.replaceChildren();
  for (const canvas of project.canvases) {
    const tab = document.createElement('button');
    tab.className = `tab${canvas.id === current().id ? ' active' : ''}`;
    tab.textContent = canvas.name;
    tab.title = canvas.dimension === '2d' ? '二维' : '三维';
    tab.addEventListener('click', () => {
      project.activeCanvasId = canvas.id;
      selected.clear();
      draft = null;
      renderAll();
    });
    tab.addEventListener('dblclick', () => {
      const name = window.prompt('画布', canvas.name);
      if (name?.trim()) mutate(() => { canvas.name = name.trim(); });
    });
    tabsElement.append(tab);
  }
}

function objectScreenBox(object, group = null) {
  if (['text', 'portal'].includes(object.type)) {
    const center = projectPoint(object, current(), viewport);
    const zoom = current().view.zoom || 1;
    const width = object.type === 'text' ? object.boxWidth : object.width * zoom;
    const height = object.type === 'text' ? object.boxHeight : object.height * zoom;
    return {
      x: center.x - width / 2, y: center.y - height / 2, width, height,
    };
  }
  return group?.getBBox();
}

function renderSelection() {
  selectionElement.replaceChildren();
  const objects = selectedObjects();
  for (const object of objects) {
    const group = sceneElement.querySelector(`:scope > [data-id="${object.id}"]`);
    if (!group) continue;
    const box = objectScreenBox(object, group);
    selectionElement.append(svgElement('rect', {
      class: 'selection-box', x: box.x - 4, y: box.y - 4,
      width: box.width + 8, height: box.height + 8,
    }));
  }
  const snap = interaction?.snap || draft?.snap || hoverSnap;
  if (snap) {
    const point = projectPoint(snap.point, current(), viewport);
    selectionElement.append(svgElement('circle', {
      class: 'snap-ring', cx: point.x, cy: point.y, r: snap.radius,
    }));
  }
  if (objects.length === 1 && ['text', 'portal'].includes(objects[0].type)) {
    const object = objects[0];
    const box = objectScreenBox(object);
    selectionElement.append(svgElement('circle', {
      class: 'text-resize-handle', cx: box.x + box.width, cy: box.y + box.height, r: 5,
      'data-id': object.id, [`data-${object.type}-resize`]: '', 'aria-label': '尺寸',
    }));
  }
  if (objects.length === 1 && objects[0].type === 'line') {
    const object = objects[0];
    for (const endpoint of [1, 2]) {
      const point = projectPoint({
        x: object[`x${endpoint}`], y: object[`y${endpoint}`], z: object[`z${endpoint}`],
      }, current(), viewport);
      selectionElement.append(svgElement('circle', {
        class: 'endpoint-handle', cx: point.x, cy: point.y, r: 5,
        'data-id': object.id, 'data-endpoint': endpoint,
      }));
    }
  }
  if (objects.length === 1 && objects[0].type === 'polygon') {
    const object = objects[0];
    object.points.forEach((vertex, index) => {
      const point = projectPoint(vertex, current(), viewport);
      selectionElement.append(svgElement('circle', {
        class: 'endpoint-handle polygon-vertex', cx: point.x, cy: point.y, r: 5,
        'data-id': object.id, 'data-polygon-vertex': index,
      }));
    });
  }
  if (objects.length === 1 && objects[0].type === 'curve') {
    const object = objects[0];
    object.anchors.forEach((anchor, index) => {
      const anchorScreen = projectPoint(anchor, current(), viewport);
      const directions = [
        ...(index < object.anchors.length - 1 ? [1] : []),
        ...(index > 0 ? [-1] : []),
      ];
      for (const direction of directions) {
        const control = projectPoint(curveControlPoint(anchor, direction), current(), viewport);
        selectionElement.append(svgElement('line', {
          class: 'curve-handle-line', x1: anchorScreen.x, y1: anchorScreen.y,
          x2: control.x, y2: control.y,
        }));
        selectionElement.append(svgElement('rect', {
          class: 'curve-control-handle', x: control.x - 4, y: control.y - 4, width: 8, height: 8,
          'data-id': object.id, 'data-curve-control': index, 'data-direction': direction,
        }));
      }
      selectionElement.append(svgElement('circle', {
        class: 'endpoint-handle curve-anchor', cx: anchorScreen.x, cy: anchorScreen.y, r: 5,
        'data-id': object.id, 'data-curve-anchor': index,
      }));
    });
  }
}

function renderHelpers() {
  helpersElement.replaceChildren();
  if (current().dimension === '2d') {
    const step = GRID_STEP_2D * current().view.zoom;
    const origin = projectPoint({ x: 0, y: 0 }, current(), viewport);
    const offset = (value) => ((value % step) + step) % step;
    const defs = svgElement('defs');
    const pattern = svgElement('pattern', {
      id: 'grid-2d', patternUnits: 'userSpaceOnUse',
      x: offset(origin.x), y: offset(origin.y), width: step, height: step,
    });
    pattern.append(svgElement('path', {
      class: 'grid-line', d: `M 0 0 H ${step} M 0 0 V ${step}`,
    }));
    defs.append(pattern);
    helpersElement.append(defs, svgElement('rect', {
      class: 'grid-helper', x: 0, y: 0, width: viewport.width, height: viewport.height,
      fill: 'url(#grid-2d)',
    }));
    return;
  }
  const project = (point) => projectPoint(point, current(), viewport);
  const appendLine = (a, b, className, stroke) => {
    const start = project(a);
    const end = project(b);
    helpersElement.append(svgElement('line', {
      class: `view-helper ${className}`, x1: start.x, y1: start.y, x2: end.x, y2: end.y, stroke,
    }));
  };
  for (const axis of scaffoldAxes3D(current())) {
    const start = project(axis.start);
    const end = project(axis.end);
    helpersElement.append(svgElement('line', {
      class: 'scaffold-helper scaffold-line', x1: start.x, y1: start.y, x2: end.x, y2: end.y,
      'data-scaffold-id': axis.id, 'data-axis': axis.axis,
    }));
    for (const point of axis.points) {
      const tick = project(point);
      helpersElement.append(svgElement('circle', {
        class: 'scaffold-helper scaffold-tick', cx: tick.x, cy: tick.y, r: 1.5,
        'data-scaffold-id': axis.id, 'data-axis': axis.axis,
      }));
    }
  }
  const axes = [
    { point: { x: 120, y: 0, z: 0 }, color: '#dc2626', label: 'X' },
    { point: { x: 0, y: 120, z: 0 }, color: '#16a34a', label: 'Y' },
    { point: { x: 0, y: 0, z: 120 }, color: '#2563eb', label: 'Z' },
  ];
  for (const axis of axes) {
    appendLine({ x: 0, y: 0, z: 0 }, axis.point, 'view-axis', axis.color);
    const labelPoint = project({ x: axis.point.x * 1.1, y: axis.point.y * 1.1, z: axis.point.z * 1.1 });
    const label = svgElement('text', {
      class: 'view-helper view-label', x: labelPoint.x, y: labelPoint.y, fill: axis.color,
    });
    label.textContent = axis.label;
    helpersElement.append(label);
  }
}

function renderCanvas() {
  const scaffoldTool = document.querySelector('[data-tool="scaffold"]');
  const portalTool = document.querySelector('[data-tool="portal"]');
  scaffoldTool.hidden = current().dimension !== '3d';
  portalTool.hidden = current().dimension !== '2d';
  if ((scaffoldTool.hidden && tool === 'scaffold') || (portalTool.hidden && tool === 'portal')) {
    tool = 'select';
    draft = null;
    hoverSnap = null;
    document.querySelectorAll('.tool').forEach((button) => button.classList.toggle('active', button.dataset.tool === tool));
  }
  viewport.view = current().view;
  canvasElement.setAttribute('viewBox', `0 0 ${viewport.width} ${viewport.height}`);
  canvasElement.dataset.tool = tool;
  renderHelpers();
  renderSceneGroup(sceneElement, defsElement, current(), viewport, { project });
  renderSelection();
  renderDraft();
}

function renderDraft() {
  draftElement.replaceChildren();
  if (!draft?.object) return;
  const defs = svgElement('defs');
  const group = svgElement('g', { class: 'draft' });
  draftElement.append(defs, group);
  renderSceneGroup(group, defs, { ...current(), objects: [draft.object] }, viewport, {
    project, markerPrefix: 'draft-',
  });
}

function iconButton(icon, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-button';
  button.title = label;
  button.setAttribute('aria-label', label);
  const svg = svgElement('svg');
  const use = svgElement('use', { href: `#i-${icon}` });
  svg.append(use);
  button.append(svg);
  return button;
}

function row(label, control) {
  const wrapper = document.createElement('div');
  wrapper.className = 'property-row';
  const labelElement = document.createElement('label');
  labelElement.textContent = label;
  const controlId = id();
  labelElement.htmlFor = controlId;
  control.id = controlId;
  wrapper.append(labelElement, control);
  return wrapper;
}

function inputField(type, value, attributes = {}) {
  const input = document.createElement('input');
  input.type = type;
  Object.assign(input, attributes);
  if (type === 'checkbox') input.checked = Boolean(value);
  else input.value = value;
  return input;
}

function selectField(options, value) {
  const select = document.createElement('select');
  for (const [optionValue, label] of options) {
    const option = document.createElement('option');
    option.value = optionValue;
    option.textContent = label;
    select.append(option);
  }
  select.value = value;
  return select;
}

function commonValue(objects, read) {
  if (!objects.length) return '';
  const first = read(objects[0]);
  return objects.every((object) => JSON.stringify(read(object)) === JSON.stringify(first)) ? first : '';
}

function renderProperties() {
  propertiesElement.replaceChildren();
  const title = document.createElement('div');
  title.className = 'property-title';
  const heading = document.createElement('span');
  const objects = selectedObjects();
  heading.textContent = objects.length ? `属性 ${objects.length}` : '画布';
  title.append(heading);
  propertiesElement.append(title);

  if (!objects.length) {
    const canvas = current();
    const name = inputField('text', canvas.name);
    name.addEventListener('change', () => mutate(() => { canvas.name = name.value || '画布'; }));
    propertiesElement.append(row('名称', name));

    if (canvas.dimension === '2d') {
      const gridSnap = inputField('checkbox', canvas.gridSnap);
      gridSnap.addEventListener('change', () => mutate(() => { canvas.gridSnap = gridSnap.checked; }));
      propertiesElement.append(row('吸附', gridSnap));
      const lineOcclusion = inputField('checkbox', canvas.lineOcclusion);
      lineOcclusion.addEventListener('change', () => mutate(() => { canvas.lineOcclusion = lineOcclusion.checked; }));
      propertiesElement.append(row('线条遮挡', lineOcclusion));
    }
    if (canvas.dimension === '3d') {
      const projection = selectField([['orthographic', '平行'], ['perspective', '透视']], canvas.camera.projection);
      projection.addEventListener('change', () => mutate(() => { setCameraProjection(canvas.camera, projection.value, viewport); }));
      propertiesElement.append(row('投影', projection));
      if (canvas.camera.projection === 'perspective') {
        const fov = inputField('range', canvas.camera.fov, { min: 10, max: 120, step: 1 });
        fov.title = `${canvas.camera.fov}°`;
        fov.addEventListener('change', () => mutate(() => { setPerspectiveFov(canvas.camera, fov.value); }));
        propertiesElement.append(row('视角', fov));
      }
      const rotation = selectField([['vertical', '竖直'], ['free', '自由']], canvas.camera.rotation);
      rotation.addEventListener('change', () => mutate(() => {
        if (rotation.value === 'vertical') {
          Object.assign(canvas.camera, verticalCameraAngles(canvas.camera));
          canvas.camera.quaternion = null;
        } else {
          canvas.camera.quaternion = cameraQuaternion(canvas.camera);
        }
        canvas.camera.rotation = rotation.value;
      }));
      propertiesElement.append(row('旋转', rotation));
    }
    return;
  }

  const actions = document.createElement('div');
  actions.className = 'property-actions';
  const top = iconButton('top', '顶层');
  const bottom = iconButton('bottom', '底层');
  const copy = iconButton('copy', '复制');
  const cut = iconButton('cut', '剪切');
  const remove = iconButton('trash', '删除');
  top.addEventListener('click', () => moveLayer(true));
  bottom.addEventListener('click', () => moveLayer(false));
  copy.addEventListener('click', copySelection);
  cut.addEventListener('click', cutSelection);
  remove.addEventListener('click', deleteSelection);
  actions.append(top, bottom, copy, cut, remove);
  propertiesElement.append(actions);

  const rotationActions = document.createElement('div');
  rotationActions.className = 'property-actions rotation-actions';
  if (current().dimension === '2d') {
    const rotate = iconButton('rotate', '旋转');
    rotate.addEventListener('click', () => rotateSelection('z'));
    rotationActions.append(rotate);
  } else {
    const planes = { x: 'YZ', y: 'ZX', z: 'XY' };
    for (const axis of ['x', 'y', 'z']) {
      const rotate = document.createElement('button');
      rotate.type = 'button';
      rotate.className = 'icon-button';
      rotate.textContent = `转${planes[axis]}`;
      rotate.title = rotate.textContent;
      rotate.setAttribute('aria-label', rotate.title);
      rotate.addEventListener('click', () => rotateSelection(axis));
      rotationActions.append(rotate);
    }
  }
  propertiesElement.append(rotationActions);

  const flipActions = document.createElement('div');
  flipActions.className = 'property-actions flip-actions';
  for (const axis of current().dimension === '2d' ? ['x', 'y'] : ['x', 'y', 'z']) {
    const flip = document.createElement('button');
    flip.type = 'button';
    flip.className = 'icon-button';
    flip.textContent = `翻${axis.toUpperCase()}`;
    flip.title = flip.textContent;
    flip.setAttribute('aria-label', flip.title);
    flip.addEventListener('click', () => flipSelection(axis));
    flipActions.append(flip);
  }
  propertiesElement.append(flipActions);

  if (current().dimension === '3d') {
    const translation = document.createElement('div');
    translation.className = 'property-actions translate-actions';
    const amounts = {};
    for (const axis of ['x', 'y', 'z']) {
      const input = inputField('number', '', { step: 1 });
      input.dataset.translate = axis;
      input.placeholder = axis.toUpperCase();
      input.title = axis.toUpperCase();
      input.setAttribute('aria-label', `平移 ${axis.toUpperCase()}`);
      amounts[axis] = input;
      translation.append(input);
    }
    const translate = document.createElement('button');
    translate.type = 'button';
    translate.className = 'icon-button';
    translate.textContent = '平移';
    translate.title = '平移';
    translate.setAttribute('aria-label', '平移');
    translate.addEventListener('click', () => translateSelection(Object.fromEntries(
      ['x', 'y', 'z'].map((axis) => [axis, amounts[axis].value]),
    )));
    translation.append(translate);
    propertiesElement.append(translation);
  }

  const fillOnly = objects.every((object) => object.type === 'region');
  if (!fillOnly) {
    const stroke = inputField('color', commonValue(objects, (object) => object.style.stroke) || '#1f2937');
    stroke.addEventListener('change', () => setStyle('stroke', stroke.value));
    propertiesElement.append(row('颜色', stroke));

    const opacityValue = commonValue(objects, (object) => object.style.strokeOpacity);
    const opacity = inputField('range', opacityValue === '' ? 1 : opacityValue, { min: 0, max: 1, step: 0.01 });
    opacity.addEventListener('change', () => setStyle('strokeOpacity', Number(opacity.value)));
    propertiesElement.append(row('透明', opacity));

    const width = inputField('number', commonValue(objects, (object) => object.style.strokeWidth));
    width.min = 0.1; width.step = 0.5;
    width.addEventListener('change', () => setStyle('strokeWidth', Math.max(0.1, Number(width.value))));
    propertiesElement.append(row('粗细', width));

    const dashes = { solid: [], long: [12, 6], short: [6, 5], dot: [1, 5], dashdot: [10, 5, 1, 5] };
    const dashKey = commonValue(objects, (object) => Object.entries(dashes).find(([, value]) => JSON.stringify(value) === JSON.stringify(object.style.dash))?.[0] || 'solid');
    const dash = selectField([['solid', '实线'], ['long', '长虚'], ['short', '短虚'], ['dot', '点线'], ['dashdot', '点划']], dashKey || 'solid');
    dash.addEventListener('change', () => setStyle('dash', [...dashes[dash.value]]));
    propertiesElement.append(row('线型', dash));
  }

  if (fillOnly || objects.some((object) => !['line', 'curve', 'portal'].includes(object.type))) {
    const fill = inputField('color', commonValue(objects, (object) => object.style.fill) || '#2563eb');
    fill.addEventListener('change', () => setStyle('fill', fill.value));
    propertiesElement.append(row('填色', fill));

    const fillOpacity = inputField('range', commonValue(objects, (object) => object.style.fillOpacity) || 0, { min: 0, max: 1, step: 0.01 });
    fillOpacity.addEventListener('change', () => setStyle('fillOpacity', Number(fillOpacity.value)));
    propertiesElement.append(row('填透', fillOpacity));
  }

  if (objects.some((object) => ['line', 'curve'].includes(object.type))) {
    const arrows = [['none', '无'], ['solid', '实心'], ['open', '开放']];
    for (const [key, label] of [['arrowStart', '起箭'], ['arrowEnd', '终箭'], ['arrowMid', '中箭']]) {
      const arrow = selectField(arrows, commonValue(objects, (object) => object.style[key]) || 'none');
      arrow.addEventListener('change', () => setStyle(key, arrow.value));
      propertiesElement.append(row(label, arrow));
    }
  }

  if (objects.length === 1 && ['point', 'line', 'curve'].includes(objects[0].type)) {
    const object = objects[0];
    const label = inputField('text', object.label || '');
    label.dataset.objectLabelInput = '';
    label.setAttribute('aria-label', '标签');
    label.addEventListener('change', () => mutate(() => { object.label = label.value; }));
    propertiesElement.append(row('标签', label));
  }

  if (objects.length === 1 && ['point', 'circle'].includes(objects[0].type)) {
    const object = objects[0];
    const radius = inputField('number', object.r);
    radius.min = 0.1; radius.step = 1;
    radius.addEventListener('change', () => mutate(() => {
      const value = Math.max(0.1, Number(radius.value));
      object.r = value;
      rememberCanvasProperty(current(), object.type, 'r', value);
    }));
    propertiesElement.append(row('半径', radius));
  }

  if (objects.length === 1 && objects[0].type === 'portal') {
    const object = objects[0];
    const target = selectField(portalTargets().map((canvas) => [canvas.id, canvas.name]), object.targetCanvasId);
    target.dataset.portalTargetProperty = '';
    target.addEventListener('change', () => mutate(() => {
      object.targetCanvasId = target.value;
      object.targetView = { x: 0, y: 0, zoom: 1 };
      const nextTarget = project.canvases.find((canvas) => canvas.id === target.value);
      object.targetCamera = nextTarget?.dimension === '3d' ? clone(nextTarget.camera) : null;
    }));
    propertiesElement.append(row('目标', target));
    const view = document.createElement('button');
    view.type = 'button';
    view.className = 'text-button';
    view.textContent = '视野';
    view.title = '视野';
    view.addEventListener('click', () => openPortalEditor(object));
    propertiesElement.append(row('视野', view));
    for (const [key, label] of [['width', '框宽'], ['height', '框高']]) {
      const input = inputField('number', object[key]);
      input.min = 1; input.step = 1;
      input.addEventListener('change', () => mutate(() => {
        const numeric = Number(input.value);
        const value = Number.isFinite(numeric) ? Math.max(1, numeric) : object[key];
        object[key] = value;
        rememberCanvasProperty(current(), object.type, key, value);
      }));
      propertiesElement.append(row(label, input));
    }
  }

  if (objects.length === 1 && objects[0].type === 'text') {
    const object = objects[0];
    const update = (key, value) => mutate(() => {
      object[key] = value;
      rememberCanvasProperty(current(), object.type, key, value);
    });
    const size = inputField('number', object.fontSize);
    size.min = 1; size.step = 1;
    size.addEventListener('change', () => update('fontSize', Math.max(1, Number(size.value) || 20)));
    propertiesElement.append(row('字号', size));

    const background = selectField([['fill', '填充'], ['none', '无']], object.background === false ? 'none' : 'fill');
    background.addEventListener('change', () => update('background', background.value === 'fill'));
    propertiesElement.append(row('背景', background));

    const shape = selectField([['none', '无框'], ['rect', '方框'], ['ellipse', '椭圆']], object.boxShape || 'none');
    shape.addEventListener('change', () => update('boxShape', shape.value));
    propertiesElement.append(row('框形', shape));

    const sizeStep = textBoxGridSize(current()) / 2;
    for (const [key, label, fallback] of [['boxWidth', '框宽', 160], ['boxHeight', '框高', 60]]) {
      const input = inputField('number', object[key]);
      input.min = sizeStep; input.step = sizeStep;
      input.addEventListener('change', () => update(key, snapTextBoxSize(current(), input.value, fallback)));
      propertiesElement.append(row(label, input));
    }
  }
}

function setStyle(key, value) {
  mutate(() => {
    for (const object of selectedObjects()) {
      object.style[key] = clone(value);
      rememberCanvasProperty(current(), object.type, key, value);
    }
  });
}

function renderAll() {
  renderTabs();
  renderCanvas();
  renderProperties();
  $('#zoom-reset').textContent = `${Math.round(current().view.zoom * 100)}%`;
  $('#center-origin').hidden = current().dimension !== '3d';
  $('#undo').disabled = !undoStack.length;
  $('#redo').disabled = !redoStack.length;
  positionTextEditor();
}

function createRegionFromSelection() {
  try {
    const segments = regionSegmentsFromObjects(selectedObjects());
    const object = createCanvasObject(current(), 'region', { segments });
    tool = 'select';
    draft = null;
    hoverSnap = null;
    document.querySelectorAll('.tool').forEach((button) => button.classList.toggle('active', button.dataset.tool === tool));
    addObject(object);
  } catch {
    window.alert('未形成闭合区域');
  }
}

function setTool(nextTool) {
  if (nextTool === 'scaffold' && current().dimension !== '3d') return;
  if (nextTool === 'portal' && current().dimension !== '2d') return;
  finishTextEdit();
  if (nextTool === 'region') {
    createRegionFromSelection();
    return;
  }
  tool = nextTool;
  draft = null;
  hoverSnap = null;
  document.querySelectorAll('.tool').forEach((button) => button.classList.toggle('active', button.dataset.tool === tool));
  renderCanvas();
}

function insertAtDefaultLayer(objects, object) {
  if (object.type === 'text') {
    objects.push(object);
    return;
  }
  const firstText = objects.findIndex((item) => item.type === 'text');
  if (firstText === -1) objects.push(object); else objects.splice(firstText, 0, object);
}

function addObject(object) {
  mutate(() => { insertAtDefaultLayer(current().objects, object); });
  selected = new Set([object.id]);
  renderAll();
}

function deleteSelection() {
  if (!selected.size) return;
  mutate(() => { current().objects = current().objects.filter((object) => !selected.has(object.id)); });
  selected.clear();
  renderAll();
}

function copySelection() {
  clipboard = selectedObjects().map(clone);
  clipboardDimension = current().dimension;
}

function cutSelection() {
  copySelection();
  deleteSelection();
}

function currentViewCenter() {
  if (current().dimension === '3d') return { ...current().camera.center };
  return screenToDepth(
    { x: viewport.width / 2, y: viewport.height / 2 },
    { x: 0, y: 0, z: 0 }, current(), viewport,
  );
}

function setViewCenter(point) {
  if (current().dimension === '3d') {
    current().camera.center = { x: point.x, y: point.y, z: point.z || 0 };
    current().view.x = 0;
    current().view.y = 0;
  } else {
    current().view.x = (viewport.width / 2 - point.x) * current().view.zoom;
    current().view.y = (viewport.height / 2 + point.y) * current().view.zoom;
  }
}

function rotateSelection(axis) {
  if (!selected.size) return;
  mutate(() => { rotateObjects(selectedObjects(), current().dimension, axis); });
}

function flipSelection(axis) {
  if (!selected.size) return;
  mutate(() => { flipObjects(selectedObjects(), current().dimension, axis); });
}

function translateSelection(amounts) {
  if (!selected.size || current().dimension !== '3d') return;
  const step = current().scaffoldStep || 10;
  const deltas = ['x', 'y', 'z'].map((axis) => Number(amounts[axis]) * step);
  if (deltas.some((delta) => !Number.isFinite(delta)) || deltas.every((delta) => delta === 0)) return;
  mutate(() => {
    for (const object of selectedObjects()) moveObject(object, ...deltas);
  });
}

function pasteSelection() {
  if (!clipboard.length) return;
  const crossDimension = clipboardDimension === '2d' && current().dimension === '3d';
  const same2d = clipboardDimension === '2d' && current().dimension === '2d';
  const source = clipboard.filter((object) => object.type !== 'portal'
    || (current().dimension === '2d' && object.targetCanvasId !== current().id));
  if (!source.length) return;
  const preserveGrid = (crossDimension || same2d) && hasGridAlignedGeometry(source);
  const pasteGridStep = crossDimension ? current().scaffoldStep : GRID_STEP_2D;
  const copies = source.map((object) => duplicateObject(object, 0));
  if (crossDimension) scaleObjects(copies, crossDimensionScaleFactor(current()));
  mutate(() => {
    centerObjects(copies, currentViewCenter(), current().dimension, preserveGrid ? pasteGridStep : null);
    for (const object of copies) insertAtDefaultLayer(current().objects, object);
  });
  selected = new Set(copies.map((object) => object.id));
  clipboard = copies.map(clone);
  clipboardDimension = current().dimension;
  renderAll();
}

function moveLayer(top) {
  mutate(() => {
    const chosen = selectedObjects();
    const rest = current().objects.filter((object) => !selected.has(object.id));
    current().objects = top ? [...rest, ...chosen] : [...chosen, ...rest];
  });
}

function objectCenter(object) {
  if (['point', 'text', 'portal'].includes(object.type)) return object;
  if (object.type === 'line') return {
    x: (object.x1 + object.x2) / 2, y: (object.y1 + object.y2) / 2,
    z: ((object.z1 || 0) + (object.z2 || 0)) / 2,
  };
  if (object.type === 'circle') return { x: object.cx, y: object.cy, z: object.cz };
  const points = object.type === 'curve'
    ? object.anchors
    : object.type === 'region' ? object.segments.flatMap((segment) => [segment.a, segment.b]) : object.points;
  const sum = points.reduce((result, point) => ({
    x: result.x + point.x / points.length,
    y: result.y + point.y / points.length,
    z: result.z + (point.z || 0) / points.length,
  }), { x: 0, y: 0, z: 0 });
  return sum;
}

function samePolygonVertex(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)) < 1e-7;
}

function commitPolygonVertex(polygonDraft, point) {
  const points = polygonDraft.object.points;
  points.length = polygonDraft.vertexCount;
  if (points.some((vertex) => samePolygonVertex(vertex, point))) return;
  points.push({ ...point });
  polygonDraft.vertexCount += 1;
}

function beginDrawing(event, point) {
  if (tool === 'center') {
    tool = 'select';
    hoverSnap = null;
    document.querySelectorAll('.tool').forEach((button) => button.classList.toggle('active', button.dataset.tool === tool));
    mutate(() => { setViewCenter(point); });
  } else if (tool === 'point') {
    addObject(createCanvasObject(current(), 'point', point));
  } else if (tool === 'scaffold') {
    selected.clear();
    hoverSnap = null;
    mutate(() => {
      const canvas = current();
      const samePlace = (scaffold) => ['x', 'y', 'z']
        .every((axis) => Math.abs((scaffold[axis] || 0) - (point[axis] || 0)) < 1e-8);
      if (canvas.scaffolds.some(samePlace)) {
        canvas.scaffolds = canvas.scaffolds.filter((scaffold) => !samePlace(scaffold));
      } else {
        canvas.scaffolds.push({ id: id(), x: point.x, y: point.y, z: point.z || 0 });
      }
    });
  } else if (tool === 'text') {
    draft = {
      object: createCanvasObject(current(), 'text', { ...point, text: '' }),
      reference: point, moved: false,
    };
  } else if (tool === 'portal') {
    draft = {
      object: createCanvasObject(current(), 'portal', {
        ...point, targetCanvasId: portalTargets()[0]?.id || '', targetView: { x: 0, y: 0, zoom: 1 },
      }),
      reference: point, moved: false,
    };
  } else if (tool === 'line') {
    draft = { object: createCanvasObject(current(), 'line', { x1: point.x, y1: point.y, z1: point.z, x2: point.x, y2: point.y, z2: point.z }), reference: point };
  } else if (tool === 'curve') {
    draft = { object: createCanvasObject(current(), 'curve', { anchors: [
      { ...point, tx: 0, ty: 0, tz: 0 },
      { ...point, tx: 0, ty: 0, tz: 0 },
    ] }), reference: point };
  } else if (tool === 'circle') {
    const normal = current().dimension === '3d' ? cameraBasis(current().camera).direction : [0, 0, 1];
    draft = { object: createCanvasObject(current(), 'circle', {
      cx: point.x, cy: point.y, cz: point.z, r: 0,
      nx: normal[0], ny: normal[1], nz: normal[2],
    }), reference: point };
  } else if (tool === 'polygon') {
    if (!draft || draft.object.type !== 'polygon') {
      draft = {
        object: createCanvasObject(current(), 'polygon', { points: [point] }),
        reference: point, vertexCount: 1,
      };
    } else commitPolygonVertex(draft, point);
  }
  if (draft) {
    canvasElement.setPointerCapture(event.pointerId);
    renderDraft();
  }
  canvasElement.dataset.tool = tool;
}

canvasElement.addEventListener('pointerdown', (event) => {
  canvasElement.focus();
  hoverSnap = null;
  const point = clientPoint(event);
  if (event.button === 1) {
    interaction = {
      kind: 'pan', start: point, origin: { ...current().view },
      center: current().dimension === '3d' ? { ...current().camera.center } : null,
    };
    canvasElement.setPointerCapture(event.pointerId);
    event.preventDefault();
    return;
  }
  if (event.button === 2 && current().dimension === '3d') {
    interaction = {
      kind: 'orbit', start: point, yaw: current().camera.yaw, pitch: current().camera.pitch,
      quaternion: cameraQuaternion(current().camera), moved: false,
    };
    canvasElement.setPointerCapture(event.pointerId);
    event.preventDefault();
    return;
  }
  if (event.button !== 0) return;
  if (tool !== 'select') {
    beginDrawing(event, worldPoint(event, draft?.reference));
    return;
  }
  const labelHandle = event.target.closest('[data-object-label]');
  if (labelHandle) {
    const object = current().objects.find((item) => item.id === labelHandle.closest('[data-id]')?.dataset.id);
    if (object && ['point', 'line', 'curve'].includes(object.type)) {
      selected = new Set([object.id]);
      lastTextPress = null;
      interaction = {
        kind: 'object-label', original: clone(object), start: point, moved: false,
      };
      canvasElement.setPointerCapture(event.pointerId);
      renderAll();
      event.preventDefault();
      return;
    }
  }
  const resizeHandle = event.target.closest('[data-text-resize], [data-portal-resize]');
  if (resizeHandle) {
    const object = current().objects.find((item) => item.id === resizeHandle.dataset.id);
    if (object && ['text', 'portal'].includes(object.type)) {
      selected = new Set([object.id]);
      lastTextPress = null;
      interaction = {
        kind: `${object.type}-resize`, original: clone(object),
        center: projectPoint(object, current(), viewport), moved: false,
      };
      canvasElement.setPointerCapture(event.pointerId);
      renderAll();
      event.preventDefault();
      return;
    }
  }
  const pressedGroup = event.target.closest('[data-id]');
  const pressedObject = current().objects.find((item) => item.id === pressedGroup?.dataset.id);
  const doubleTextPress = pressedObject?.type === 'text'
    && lastTextPress?.id === pressedObject.id
    && event.timeStamp - lastTextPress.time < 500
    && Math.hypot(event.clientX - lastTextPress.x, event.clientY - lastTextPress.y) <= 6;
  lastTextPress = pressedObject?.type === 'text'
    ? { id: pressedObject.id, time: event.timeStamp, x: event.clientX, y: event.clientY }
    : null;
  if (doubleTextPress) {
    lastTextPress = null;
    interaction = null;
    editText(pressedObject);
    event.preventDefault();
    return;
  }
  const curveHandle = event.target.closest('[data-curve-anchor], [data-curve-control]');
  if (curveHandle) {
    const object = current().objects.find((item) => item.id === curveHandle.dataset.id);
    if (object?.type === 'curve') {
      const control = curveHandle.dataset.curveControl !== undefined;
      selected = new Set([object.id]);
      interaction = {
        kind: control ? 'curve-control' : 'curve-anchor',
        index: Number(control ? curveHandle.dataset.curveControl : curveHandle.dataset.curveAnchor),
        direction: Number(curveHandle.dataset.direction || 1),
        original: clone(object), moved: false,
      };
      canvasElement.setPointerCapture(event.pointerId);
      renderAll();
      return;
    }
  }
  const polygonHandle = event.target.closest('[data-polygon-vertex]');
  if (polygonHandle) {
    const object = current().objects.find((item) => item.id === polygonHandle.dataset.id);
    if (object?.type === 'polygon') {
      selected = new Set([object.id]);
      interaction = {
        kind: 'polygon-vertex', index: Number(polygonHandle.dataset.polygonVertex),
        original: clone(object), moved: false,
      };
      canvasElement.setPointerCapture(event.pointerId);
      renderAll();
      return;
    }
  }
  const handle = event.target.closest('[data-endpoint]');
  if (handle) {
    const object = current().objects.find((item) => item.id === handle.dataset.id);
    if (object?.type === 'line') {
      selected = new Set([object.id]);
      interaction = {
        kind: 'endpoint', endpoint: Number(handle.dataset.endpoint),
        original: clone(object), moved: false,
      };
      canvasElement.setPointerCapture(event.pointerId);
      renderAll();
      return;
    }
  }
  const group = event.target.closest('[data-id]');
  const hitId = group?.dataset.id || hitLineAt(point);
  if (hitId) {
    if (event.shiftKey) {
      if (selected.has(hitId)) selected.delete(hitId); else selected.add(hitId);
    } else if (!selected.has(hitId)) selected = new Set([hitId]);
    const originals = new Map(selectedObjects().map((object) => [object.id, clone(object)]));
    const depths = new Map([...originals].map(([objectId, object]) => [
      objectId, projectPoint(objectCenter(object), current(), viewport).depth,
    ]));
    interaction = { kind: 'move', start: point, originals, depths, moved: false, additive: event.shiftKey };
  } else {
    if (!event.shiftKey) selected.clear();
    interaction = { kind: 'marquee', start: point, current: point };
    marqueeElement.setAttribute('visibility', 'hidden');
  }
  canvasElement.setPointerCapture(event.pointerId);
  renderAll();
});

canvasElement.addEventListener('pointermove', (event) => {
  const point = clientPoint(event);
  if (interaction?.kind === 'pan') {
    if (current().dimension === '3d') {
      const camera = current().camera;
      const delta = screenDeltaToWorld(
        point.x - interaction.start.x, point.y - interaction.start.y,
        camera.distance, current(), viewport,
      );
      camera.center = {
        x: interaction.center.x - delta.x,
        y: interaction.center.y - delta.y,
        z: interaction.center.z - delta.z,
      };
    } else {
      current().view.x = interaction.origin.x + point.x - interaction.start.x;
      current().view.y = interaction.origin.y + point.y - interaction.start.y;
    }
    renderAll();
    return;
  }
  if (interaction?.kind === 'orbit') {
    if (!interaction.moved) { pushHistory(); interaction.moved = true; }
    const camera = current().camera;
    if (camera.rotation === 'free') {
      camera.quaternion = trackballQuaternion({
        ...camera, quaternion: interaction.quaternion,
      }, interaction.start, point, viewport);
    } else {
      camera.yaw = interaction.yaw - (point.x - interaction.start.x) * 0.4;
      const nextPitch = interaction.pitch + (point.y - interaction.start.y) * 0.4;
      camera.pitch = Math.max(-90, Math.min(90, nextPitch));
    }
    renderAll();
    return;
  }
  if (interaction?.kind === 'object-label') {
    const original = interaction.original;
    const object = current().objects.find((item) => item.id === original.id);
    if (!object) return;
    const next = clampLabelOffset(current(), {
      x: (original.labelOffset?.x || 0) + point.x - interaction.start.x,
      y: (original.labelOffset?.y || 0) + point.y - interaction.start.y,
    });
    if (object.labelOffset?.x === next.x && object.labelOffset?.y === next.y) return;
    if (!interaction.moved) { pushHistory(); interaction.moved = true; }
    object.labelOffset = next;
    renderAll();
    return;
  }
  if (['text-resize', 'portal-resize'].includes(interaction?.kind)) {
    const original = interaction.original;
    const object = current().objects.find((item) => item.id === original.id);
    if (!object) return;
    const width = Math.abs(point.x - interaction.center.x) * 2;
    const height = Math.abs(point.y - interaction.center.y) * 2;
    const next = object.type === 'text' ? {
      boxWidth: snapTextBoxSize(current(), width, original.boxWidth),
      boxHeight: snapTextBoxSize(current(), height, original.boxHeight),
    } : {
      width: Math.max(1, width / (current().view.zoom || 1)),
      height: Math.max(1, height / (current().view.zoom || 1)),
    };
    if (Object.entries(next).every(([key, value]) => object[key] === value)) return;
    if (!interaction.moved) { pushHistory(); interaction.moved = true; }
    for (const [key, value] of Object.entries(next)) {
      if (object[key] === value) continue;
      object[key] = value;
      rememberCanvasProperty(current(), object.type, key, value);
    }
    renderAll();
    return;
  }
  if (interaction?.kind === 'polygon-vertex') {
    const original = interaction.original;
    const object = current().objects.find((item) => item.id === original.id);
    const vertex = object?.points[interaction.index];
    if (!vertex) return;
    const reference = original.points[interaction.index];
    const start = projectPoint(reference, current(), viewport);
    if (!interaction.moved && Math.hypot(point.x - start.x, point.y - start.y) <= 1) return;
    if (!interaction.moved) { pushHistory(); interaction.moved = true; }
    const world = worldPoint(event, reference, { excludeId: original.id, feedback: interaction });
    Object.assign(vertex, { x: world.x, y: world.y, z: world.z });
    renderAll();
    return;
  }
  if (interaction?.kind === 'endpoint') {
    const original = interaction.original;
    const object = current().objects.find((item) => item.id === original.id);
    if (!object) return;
    const endpoint = interaction.endpoint;
    const reference = {
      x: original[`x${endpoint}`], y: original[`y${endpoint}`], z: original[`z${endpoint}`],
    };
    const start = projectPoint(reference, current(), viewport);
    if (!interaction.moved && Math.hypot(point.x - start.x, point.y - start.y) <= 1) return;
    if (!interaction.moved) { pushHistory(); interaction.moved = true; }
    const fixedEndpoint = endpoint === 1 ? 2 : 1;
    const fixed = {
      x: original[`x${fixedEndpoint}`], y: original[`y${fixedEndpoint}`], z: original[`z${fixedEndpoint}`],
    };
    const world = worldPoint(event, reference, { fixed, excludeId: original.id, feedback: interaction });
    Object.assign(object, {
      [`x${endpoint}`]: world.x, [`y${endpoint}`]: world.y, [`z${endpoint}`]: world.z,
    });
    renderAll();
    return;
  }
  if (['curve-anchor', 'curve-control'].includes(interaction?.kind)) {
    const original = interaction.original;
    const object = current().objects.find((item) => item.id === original.id);
    const anchor = object?.anchors[interaction.index];
    const originalAnchor = original.anchors[interaction.index];
    if (!anchor) return;
    const reference = interaction.kind === 'curve-anchor'
      ? originalAnchor
      : curveControlPoint(originalAnchor, interaction.direction);
    const start = projectPoint(reference, current(), viewport);
    if (!interaction.moved && Math.hypot(point.x - start.x, point.y - start.y) <= 1) return;
    if (!interaction.moved) { pushHistory(); interaction.moved = true; }
    const world = worldPoint(event, reference, { excludeId: original.id, feedback: interaction });
    if (interaction.kind === 'curve-anchor') {
      Object.assign(anchor, { x: world.x, y: world.y, z: world.z });
    } else {
      setCurveControlPoint(anchor, world, interaction.direction);
    }
    renderAll();
    return;
  }
  if (interaction?.kind === 'move') {
    const dx = point.x - interaction.start.x;
    const dy = point.y - interaction.start.y;
    if (!interaction.moved && Math.hypot(dx, dy) > 1) { pushHistory(); interaction.moved = true; }
    if (!interaction.moved) return;
    interaction.snap = null;
    const originals = [...interaction.originals.values()];
    const singleType = originals.length === 1 ? originals[0].type : null;
    const gridMove = current().dimension === '2d' && current().gridSnap
      && !['point', 'text', 'curve'].includes(singleType)
      ? snapObjectsMove2D(originals, screenDeltaToWorld(dx, dy, 0, current(), viewport))
      : null;
    if (gridMove) interaction.snap = { point: gridMove.point, radius: 9 };
    for (const object of selectedObjects()) {
      const original = interaction.originals.get(object.id);
      if (!original) continue;
      const depth = interaction.depths.get(object.id);
      let delta = gridMove?.delta || screenDeltaToWorld(dx, dy, depth, current(), viewport);
      if (original.type === 'curve' && interaction.originals.size === 1) {
        const snap = snapCurveMove(original, delta);
        if (snap) {
          delta = snap.delta;
          interaction.snap = { point: snap.point, radius: snap.radius };
        }
      } else if (['point', 'text'].includes(original.type) && interaction.originals.size === 1) {
        const candidate = {
          x: original.x + delta.x, y: original.y + delta.y, z: (original.z || 0) + delta.z,
        };
        const snapPosition = original.type === 'text' ? projectPoint(candidate, current(), viewport) : point;
        const snap = findPointSnap(snapPosition, current().objects, current(), viewport, 12, original.id);
        if (snap) {
          const target = { x: snap.point.x, y: snap.point.y, z: snap.point.z || 0 };
          interaction.snap = { point: target, radius: Math.max(9, (snap.object.r || 4) + 5) };
          delta = {
            x: target.x - original.x,
            y: target.y - original.y,
            z: target.z - (original.z || 0),
          };
        } else {
          const auxiliary = snapPointForCanvas(candidate);
          if (auxiliary.snapped) {
            interaction.snap = { point: auxiliary.point, radius: 9 };
            delta = {
              x: auxiliary.point.x - original.x,
              y: auxiliary.point.y - original.y,
              z: auxiliary.point.z - (original.z || 0),
            };
          }
        }
      }
      Object.assign(object, moveObject(clone(original), delta.x, delta.y, delta.z));
    }
    renderAll();
    return;
  }
  if (interaction?.kind === 'marquee') {
    interaction.current = point;
    const x = Math.min(point.x, interaction.start.x);
    const y = Math.min(point.y, interaction.start.y);
    const width = Math.abs(point.x - interaction.start.x);
    const height = Math.abs(point.y - interaction.start.y);
    for (const [key, value] of Object.entries({ x, y, width, height })) marqueeElement.setAttribute(key, value);
    marqueeElement.setAttribute('visibility', 'visible');
    return;
  }
  if (draft?.object.type === 'text') {
    const object = draft.object;
    const center = projectPoint(draft.reference, current(), viewport);
    const dx = point.x - center.x;
    const dy = point.y - center.y;
    if (Math.hypot(dx, dy) > 1) draft.moved = true;
    const defaults = current().objectDefaults?.text || {};
    object.boxWidth = snapTextBoxSize(current(), Math.abs(dx) * 2, defaults.boxWidth ?? 160);
    object.boxHeight = snapTextBoxSize(current(), Math.abs(dy) * 2, defaults.boxHeight ?? 60);
    renderDraft();
    renderSelection();
  } else if (draft?.object.type === 'portal') {
    const object = draft.object;
    const center = projectPoint(draft.reference, current(), viewport);
    const dx = point.x - center.x;
    const dy = point.y - center.y;
    if (Math.hypot(dx, dy) > 1) draft.moved = true;
    const zoom = current().view.zoom || 1;
    object.width = Math.max(1, Math.abs(dx) * 2 / zoom);
    object.height = Math.max(1, Math.abs(dy) * 2 / zoom);
    renderDraft();
    renderSelection();
  } else if (draft && ['line', 'curve', 'circle'].includes(draft.object.type)) {
    const object = draft.object;
    const fixed = object.type === 'line'
      ? { x: object.x1, y: object.y1, z: object.z1 }
      : null;
    const world = worldPoint(event, draft.reference, { fixed });
    if (object.type === 'line') Object.assign(object, { x2: world.x, y2: world.y, z2: world.z });
    if (object.type === 'curve') {
      const start = object.anchors[0];
      const end = object.anchors[1];
      Object.assign(end, world);
      const tangent = { tx: world.x - start.x, ty: world.y - start.y, tz: world.z - start.z };
      Object.assign(start, tangent);
      Object.assign(end, tangent);
    }
    if (object.type === 'circle') object.r = Math.hypot(world.x - object.cx, world.y - object.cy, world.z - object.cz);
    renderDraft();
    renderSelection();
  } else if (draft?.object.type === 'polygon' && draft.object.points.length) {
    const points = draft.object.points;
    const world = worldPoint(event, draft.reference);
    const duplicate = points.slice(0, draft.vertexCount).some((vertex) => samePolygonVertex(vertex, world));
    if (duplicate) points.length = draft.vertexCount;
    else if (points.length === draft.vertexCount) points.push(world);
    else Object.assign(points[points.length - 1], world);
    renderDraft();
    renderSelection();
  }
  if (!interaction && !draft && tool !== 'select') {
    const feedback = {};
    worldPoint(event, null, { feedback });
    hoverSnap = feedback.snap || null;
    renderSelection();
  }
});

canvasElement.addEventListener('pointerleave', () => {
  hoverSnap = null;
  renderSelection();
});

function finishMarquee() {
  if (!interaction || interaction.kind !== 'marquee') return;
  const a = interaction.start;
  const b = interaction.current;
  const left = Math.min(a.x, b.x);
  const right = Math.max(a.x, b.x);
  const top = Math.min(a.y, b.y);
  const bottom = Math.max(a.y, b.y);
  for (const group of sceneElement.querySelectorAll(':scope > [data-id]')) {
    const object = current().objects.find((item) => item.id === group.dataset.id);
    const box = object ? objectScreenBox(object, group) : group.getBBox();
    if (box.x >= left && box.y >= top && box.x + box.width <= right && box.y + box.height <= bottom) {
      selected.add(group.dataset.id);
    }
  }
  marqueeElement.setAttribute('visibility', 'hidden');
}

canvasElement.addEventListener('pointerup', (event) => {
  if (interaction?.kind === 'marquee') finishMarquee();
  const clickedPortal = interaction?.kind === 'move' && !interaction.moved && !interaction.additive
    && interaction.originals.size === 1
    ? [...interaction.originals.values()][0] : null;
  if (draft?.object.type === 'text') {
    const { object, moved } = draft;
    draft = null;
    if (moved) {
      addObject(object);
      editText(object, true);
    } else renderAll();
  } else if (draft?.object.type === 'portal') {
    const { object, moved } = draft;
    draft = null;
    if (moved && object.width > 1 && object.height > 1) {
      selected = new Set([object.id]);
      renderAll();
      openPortalEditor(object, true);
    } else renderAll();
  } else if (draft && ['line', 'curve', 'circle'].includes(draft.object.type)) {
    const object = draft.object;
    draft = null;
    let valid;
    if (object.type === 'circle') valid = object.r > 1;
    else if (object.type === 'line') {
      valid = Math.hypot(object.x2 - object.x1, object.y2 - object.y1, (object.z2 || 0) - (object.z1 || 0)) > 2;
    } else {
      const [start, end] = object.anchors;
      valid = Math.hypot(end.x - start.x, end.y - start.y, (end.z || 0) - (start.z || 0)) > 2;
    }
    if (valid) addObject(object); else renderAll();
  } else {
    interaction = null;
    if (clickedPortal?.type === 'portal') {
      const object = current().objects.find((item) => item.id === clickedPortal.id);
      if (object) openPortalEditor(object); else renderAll();
    } else renderAll();
  }
  interaction = null;
});

canvasElement.addEventListener('dblclick', (event) => {
  if (draft?.object.type === 'polygon') {
    const points = draft.object.points;
    if (points.length > draft.vertexCount) commitPolygonVertex(draft, points[points.length - 1]);
    if (draft.vertexCount >= 3) {
      const object = draft.object;
      object.points.length = draft.vertexCount;
      draft = null;
      addObject(object);
    }
    return;
  }
  const group = event.target.closest('[data-id]');
  const object = current().objects.find((item) => item.id === group?.dataset.id);
  if (object?.type === 'text') editText(object);
});

textEditor.addEventListener('keydown', (event) => {
  if (event.isComposing) return;
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    event.stopPropagation();
    finishTextEdit();
    canvasElement.focus();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    finishTextEdit(true);
    canvasElement.focus();
  }
});
textEditor.addEventListener('input', positionTextEditor);
textEditor.addEventListener('blur', () => finishTextEdit());

canvasElement.addEventListener('contextmenu', (event) => event.preventDefault());
canvasElement.addEventListener('auxclick', (event) => {
  if (event.button === 1) event.preventDefault();
});
portalTarget.addEventListener('change', () => {
  if (!portalSession) return;
  portalPreviewInteraction = null;
  portalSession.targetCanvasId = portalTarget.value;
  const target = project.canvases.find((canvas) => canvas.id === portalSession.targetCanvasId);
  portalSession.targetView = target
    ? initialPortalTargetView(target, portalSession.object)
    : { x: 0, y: 0, zoom: 1 };
  portalSession.targetCamera = target?.dimension === '3d' ? clone(target.camera) : null;
  renderPortalPreview();
});
$('#portal-cancel').addEventListener('click', () => closePortalEditor(false));
portalConfirm.addEventListener('click', () => closePortalEditor(true));
portalDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  closePortalEditor(false);
});
portalPreview.addEventListener('pointerdown', (event) => {
  if (!portalSession) return;
  const target = project.canvases.find((canvas) => canvas.id === portalSession.targetCanvasId);
  const is3d = target?.dimension === '3d';
  const kind = is3d && event.button === 0 ? 'orbit'
    : (!is3d && event.button === 0) || (is3d && event.button === 1) ? 'pan' : null;
  if (!kind) return;
  portalPreviewInteraction = {
    kind, start: portalPreviewPoint(event), origin: clone(portalSession.targetView),
    ...(kind === 'orbit' ? {
      yaw: portalSession.targetCamera.yaw,
      pitch: portalSession.targetCamera.pitch,
      quaternion: cameraQuaternion(portalSession.targetCamera),
    } : {}),
  };
  portalPreview.setPointerCapture(event.pointerId);
  event.preventDefault();
});
portalPreview.addEventListener('pointermove', (event) => {
  if (!portalSession || !portalPreviewInteraction) return;
  const point = portalPreviewPoint(event);
  if (portalPreviewInteraction.kind === 'pan') {
    portalSession.targetView.x = portalPreviewInteraction.origin.x + point.x - portalPreviewInteraction.start.x;
    portalSession.targetView.y = portalPreviewInteraction.origin.y + point.y - portalPreviewInteraction.start.y;
  } else {
    const camera = portalSession.targetCamera;
    const targetViewport = {
      width: Math.max(1, portalSession.object.width),
      height: Math.max(1, portalSession.object.height),
      view: portalSession.targetView,
    };
    if (camera.rotation === 'free') {
      camera.quaternion = trackballQuaternion({
        ...camera, quaternion: portalPreviewInteraction.quaternion,
      }, portalPreviewInteraction.start, point, targetViewport);
    } else {
      camera.yaw = portalPreviewInteraction.yaw - (point.x - portalPreviewInteraction.start.x) * 0.4;
      const nextPitch = portalPreviewInteraction.pitch + (point.y - portalPreviewInteraction.start.y) * 0.4;
      camera.pitch = Math.max(-90, Math.min(90, nextPitch));
    }
  }
  renderPortalPreview();
});
for (const type of ['pointerup', 'pointercancel']) {
  portalPreview.addEventListener(type, () => { portalPreviewInteraction = null; });
}
portalPreview.addEventListener('wheel', (event) => {
  if (!portalSession) return;
  event.preventDefault();
  const point = portalPreviewPoint(event);
  const width = Math.max(1, portalSession.object.width);
  const height = Math.max(1, portalSession.object.height);
  const targetViewport = { width, height, view: portalSession.targetView };
  const base = unviewPoint(point, targetViewport);
  const view = portalSession.targetView;
  const zoom = Math.max(0.1, Math.min(10, view.zoom * Math.exp(-event.deltaY * 0.001)));
  if (zoom === view.zoom) return;
  view.x = point.x - width / 2 - (base.x - width / 2) * zoom;
  view.y = point.y - height / 2 - (base.y - height / 2) * zoom;
  view.zoom = zoom;
  renderPortalPreview();
}, { passive: false });

canvasElement.addEventListener('wheel', (event) => {
  event.preventDefault();
  const point = clientPoint(event);
  const base = unviewPoint(point, viewport);
  const view = current().view;
  const zoom = Math.max(0.1, Math.min(10, view.zoom * Math.exp(-event.deltaY * 0.001)));
  if (zoom === view.zoom) return;
  if (current().dimension === '3d') {
    view.x = 0;
    view.y = 0;
  } else {
    view.x = point.x - viewport.width / 2 - (base.x - viewport.width / 2) * zoom;
    view.y = point.y - viewport.height / 2 - (base.y - viewport.height / 2) * zoom;
  }
  view.zoom = zoom;
  renderAll();
}, { passive: false });
canvasElement.addEventListener('pointercancel', () => {
  interaction = null;
  draft = null;
  marqueeElement.setAttribute('visibility', 'hidden');
  renderAll();
});

document.querySelectorAll('.tool').forEach((button) => button.addEventListener('click', () => setTool(button.dataset.tool)));
$('#undo').addEventListener('click', undo);
$('#redo').addEventListener('click', redo);
$('#zoom-reset').addEventListener('click', () => {
  if (current().view.zoom === 1) return;
  mutate(() => { current().view.zoom = 1; });
});
$('#pick-center').addEventListener('click', () => setTool('center'));
$('#center-origin').addEventListener('click', () => mutate(() => {
  current().camera.center = { x: 0, y: 0, z: 0 };
  current().view.x = 0;
  current().view.y = 0;
}));
$('#reset-view').addEventListener('click', () => mutate(() => {
  interaction = null;
  draft = null;
  hoverSnap = null;
  marqueeElement.setAttribute('visibility', 'hidden');
  resetCanvasView(current());
}));
const canvasDimensions = $('#canvas-dimensions');
$('#add-canvas').addEventListener('click', () => {
  canvasDimensions.hidden = !canvasDimensions.hidden;
});
canvasDimensions.querySelectorAll('[data-dimension]').forEach((button) => button.addEventListener('click', () => {
  const canvas = createCanvas(`画布 ${project.canvases.length + 1}`, button.dataset.dimension);
  if (canvas.dimension === '3d') {
    canvas.camera.distance = viewport.height / (2 * Math.tan(canvas.camera.fov * Math.PI / 360) * canvas.camera.scale);
  }
  mutate(() => {
    project.canvases.push(canvas);
    project.activeCanvasId = canvas.id;
  });
  canvasDimensions.hidden = true;
  selected.clear();
  draft = null;
  renderAll();
}));
document.addEventListener('pointerdown', (event) => {
  if (!event.target.closest('.canvas-create')) canvasDimensions.hidden = true;
});

$('#new-project').addEventListener('click', () => {
  if (project.canvases.some((canvas) => canvas.objects.length) && !window.confirm('新建？')) return;
  project = createProject();
  selected.clear(); undoStack = []; redoStack = []; draft = null;
  renderAll();
});

function applyOpenedProject(result) {
  if (!result) return;
  project = parseProject(result.data);
  selected.clear(); undoStack = []; redoStack = []; draft = null;
  interaction = null;
  renderAll();
}

$('#open-project').addEventListener('click', async () => {
  try {
    applyOpenedProject(await openProjectFile(fileInput));
  } catch (error) {
    window.alert(error.message);
  }
});

window.simplicial?.onOpenProject?.((result) => {
  try {
    applyOpenedProject(result);
  } catch (error) {
    window.alert(error.message);
  }
});

$('#save-project').addEventListener('click', async () => {
  try {
    await saveFile(serializeProject(project), `${project.name || '未命名'}.sc`);
  } catch (error) {
    window.alert(error.message);
  }
});

$('#export-svg').addEventListener('click', async () => {
  try {
    await window.MathJax?.startup?.promise;
    const data = serializeCanvasSvg(current(), { width: viewport.width, height: viewport.height }, project);
    await saveFile(data, `${current().name || '画布'}.svg`, 'svg');
  } catch (error) {
    window.alert(error.message);
  }
});

document.addEventListener('keydown', (event) => {
  if (portalDialog.open) return;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName)) return;
  const command = event.ctrlKey || event.metaKey;
  if (command && event.key.toLowerCase() === 'z') { event.preventDefault(); event.shiftKey ? redo() : undo(); }
  else if (command && event.key.toLowerCase() === 'y') { event.preventDefault(); redo(); }
  else if (command && event.key.toLowerCase() === 'c') { event.preventDefault(); copySelection(); }
  else if (command && event.key.toLowerCase() === 'x') { event.preventDefault(); cutSelection(); }
  else if (command && event.key.toLowerCase() === 'v') { event.preventDefault(); pasteSelection(); }
  else if (command && event.key.toLowerCase() === 'a') { event.preventDefault(); selected = new Set(current().objects.map((object) => object.id)); renderAll(); }
  else if (command && event.key.toLowerCase() === 's') { event.preventDefault(); $('#save-project').click(); }
  else if (command && event.key.toLowerCase() === 'o') { event.preventDefault(); $('#open-project').click(); }
  else if (command && event.key.toLowerCase() === 'e') { event.preventDefault(); $('#export-svg').click(); }
  else if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); deleteSelection(); }
  else if (event.key === 'Escape') {
    draft = null;
    interaction = null;
    selected.clear();
    marqueeElement.setAttribute('visibility', 'hidden');
    renderAll();
  }
});

new ResizeObserver(() => {
  const bounds = stage.getBoundingClientRect();
  viewport = { width: Math.max(1, bounds.width), height: Math.max(1, bounds.height) };
  renderAll();
}).observe(stage);

renderAll();
window.MathJax?.startup?.promise.then(() => renderAll()).catch((error) => console.error(error));
