export const FORMAT = 'simplicial-canvas';
export const VERSION = 2;
export const GRID_STEP_2D = 50;
export const DEFAULT_LABEL_OFFSET = Object.freeze({ x: 14, y: -14 });

export function labelGridSize(canvas) {
  if (canvas.dimension === '3d') {
    const step = Number(canvas.scaffoldStep) || 10;
    const scale = Number(canvas.camera?.scale) || 1;
    return Math.max(0.01, step * scale);
  }
  return GRID_STEP_2D;
}

export function clampLabelOffset(canvas, offset = DEFAULT_LABEL_OFFSET) {
  const x = Number.isFinite(Number(offset?.x)) ? Number(offset.x) : DEFAULT_LABEL_OFFSET.x;
  const y = Number.isFinite(Number(offset?.y)) ? Number(offset.y) : DEFAULT_LABEL_OFFSET.y;
  const zoom = Math.max(0.1, Number(canvas.view?.zoom) || 1);
  const limit = labelGridSize(canvas) * zoom;
  const length = Math.hypot(x, y);
  const factor = length > limit ? limit / length : 1;
  return { x: x * factor || 0, y: y * factor || 0 };
}

export const id = () => crypto.randomUUID();
export const clone = (value) => structuredClone(value);

export const OBJECT_TYPES = ['point', 'line', 'curve', 'circle', 'polygon', 'region', 'text', 'portal'];

export function textBoxGridSize(canvas) {
  if (canvas.dimension === '3d') {
    const scaffoldStep = Number(canvas.scaffoldStep) || 10;
    const scale = Number(canvas.camera?.scale) || 1;
    return Math.max(0.01, scaffoldStep * scale);
  }
  return 50;
}

export function snapTextBoxSize(canvas, value, fallback = 160) {
  const step = textBoxGridSize(canvas) / 2;
  const numeric = Number(value);
  const fallbackValue = Number(fallback);
  const safe = Number.isFinite(numeric) && numeric > 0
    ? numeric
    : Number.isFinite(fallbackValue) && fallbackValue > 0 ? fallbackValue : step;
  return Math.max(step, Math.round(safe / step) * step);
}

export function defaultStyle(type) {
  return {
    stroke: '#1f2937',
    fill: ['polygon', 'region'].includes(type) ? '#2563eb' : type === 'text' ? '#ffffff' : '#1f2937',
    strokeWidth: 2,
    strokeOpacity: 1,
    fillOpacity: ['polygon', 'region'].includes(type) ? 0.18 : type === 'point' || type === 'text' ? 1 : 0,
    dash: [],
    arrowStart: 'none',
    arrowEnd: 'none',
    arrowMid: 'none',
    occlusion: true,
  };
}

const rememberedProperties = (type) => ({
  ...(type === 'point' ? { r: 4 } : {}),
  ...(type === 'circle' ? { r: 50 } : {}),
  ...(type === 'text' ? {
    fontSize: 20, align: 'middle', boxWidth: 160, boxHeight: 60, boxShape: 'none', background: true,
  } : {}),
  ...(type === 'portal' ? { width: 300, height: 200 } : {}),
});

export function createObjectDefaults() {
  return Object.fromEntries(OBJECT_TYPES.map((type) => [type, {
    style: defaultStyle(type),
    ...rememberedProperties(type),
  }]));
}

export function createCanvasObject(canvas, type, values = {}) {
  const object = createObject(type, values);
  const remembered = canvas.objectDefaults?.[type];
  if (remembered) {
    object.style = { ...defaultStyle(type), ...clone(remembered.style), ...(values.style || {}) };
    for (const key of Object.keys(rememberedProperties(type))) {
      if (values[key] === undefined && remembered[key] !== undefined) object[key] = clone(remembered[key]);
    }
  }
  if (type === 'text') {
    object.boxWidth = snapTextBoxSize(canvas, object.boxWidth, 160);
    object.boxHeight = snapTextBoxSize(canvas, object.boxHeight, 60);
  }
  return object;
}

export function rememberCanvasProperty(canvas, type, key, value) {
  const remembered = canvas.objectDefaults?.[type];
  if (!remembered) return;
  if (Object.hasOwn(defaultStyle(type), key)) remembered.style[key] = clone(value);
  else if (Object.hasOwn(rememberedProperties(type), key)) {
    const normalized = type === 'text' && ['boxWidth', 'boxHeight'].includes(key)
      ? snapTextBoxSize(canvas, value, key === 'boxWidth' ? 160 : 60)
      : value;
    remembered[key] = clone(normalized);
  }
}

export function createObject(type, values = {}) {
  const labeled = ['point', 'line', 'curve'].includes(type);
  const base = {
    id: id(), type, visible: true, style: defaultStyle(type),
    ...(labeled ? { label: '', labelOffset: { ...DEFAULT_LABEL_OFFSET } } : {}),
    ...(['line', 'curve'].includes(type) ? { labelT: 0.5 } : {}),
    ...values,
  };
  if (type === 'point') return { x: 0, y: 0, z: 0, r: 4, ...base };
  if (type === 'line') return { x1: 0, y1: 0, z1: 0, x2: 100, y2: 100, z2: 0, ...base };
  if (type === 'curve') {
    return {
      anchors: [
        { x: 0, y: 0, z: 0, tx: 100, ty: 0, tz: 0 },
        { x: 100, y: 100, z: 0, tx: 100, ty: 0, tz: 0 },
      ],
      ...base,
    };
  }
  if (type === 'circle') return { cx: 0, cy: 0, cz: 0, r: 50, nx: 0, ny: 0, nz: 1, ...base };
  if (type === 'polygon') return { points: [], ...base };
  if (type === 'region') return { segments: [], ...base };
  if (type === 'text') return {
    x: 0, y: 0, z: 0, text: '', fontSize: 20, align: 'middle',
    boxWidth: 160, boxHeight: 60, boxShape: 'none', background: true, ...base,
  };
  if (type === 'portal') return {
    x: 0, y: 0, z: 0, width: 300, height: 200,
    targetCanvasId: '', targetView: { x: 0, y: 0, zoom: 1 }, targetCamera: null, ...base,
  };
  throw new Error(`未知对象: ${type}`);
}

export function createCanvas(name = '画布 1', dimension = '2d') {
  const scale = dimension === '3d' ? 5 : 1;
  const fov = 45;
  return {
    id: id(),
    name,
    dimension,
    objects: [],
    objectDefaults: createObjectDefaults(),
    scaffolds: dimension === '3d' ? [{ id: id(), x: 0, y: 0, z: 0 }] : [],
    ...(dimension === '3d' ? { scaffoldStep: 10 } : { gridSnap: false, lineOcclusion: true }),
    view: { x: 0, y: 0, zoom: 1 },
    camera: {
      center: { x: 0, y: 0, z: 0 },
      yaw: -45,
      pitch: 25,
      distance: dimension === '3d' ? 700 / (2 * Math.tan(fov * Math.PI / 360) * scale) : 800,
      fov,
      scale,
      projection: dimension === '3d' ? 'perspective' : 'orthographic',
      rotation: 'vertical',
    },
  };
}

export function resetCanvasView(canvas) {
  canvas.view = { x: 0, y: 0, zoom: 1 };
  if (canvas.dimension === '3d') {
    Object.assign(canvas.camera, {
      center: { x: 0, y: 0, z: 0 }, yaw: -45, pitch: 25, quaternion: null,
    });
  }
  return canvas;
}

export function createProject() {
  const canvas = createCanvas();
  return {
    format: FORMAT,
    version: VERSION,
    id: id(),
    name: '未命名',
    activeCanvasId: canvas.id,
    canvases: [canvas],
  };
}

export function activeCanvas(project) {
  return project.canvases.find((canvas) => canvas.id === project.activeCanvasId) || project.canvases[0];
}

function projectFieldError(path, requirement) {
  throw new Error(`项目文件无效：${path} ${requirement}`);
}

function requireRecord(value, path) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) projectFieldError(path, '必须是对象');
}

function requireString(value, path, allowEmpty = true) {
  if (typeof value !== 'string' || (!allowEmpty && !value)) projectFieldError(path, '必须是字符串');
}

function requireNumber(value, path, min = -Infinity, max = Infinity) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    projectFieldError(path, '必须是有效范围内的有限数值');
  }
}

function requirePositive(value, path) {
  requireNumber(value, path);
  if (value <= 0) projectFieldError(path, '必须大于 0');
}

function requireBoolean(value, path) {
  if (typeof value !== 'boolean') projectFieldError(path, '必须是布尔值');
}

function requireChoice(value, path, choices) {
  if (!choices.includes(value)) projectFieldError(path, `必须是 ${choices.join(' / ')}`);
}

function validateColor(value, path) {
  if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) projectFieldError(path, '必须是 #RRGGBB 颜色');
}

function validateStyle(style, path) {
  requireRecord(style, path);
  for (const key of ['stroke', 'fill']) if (style[key] !== undefined) validateColor(style[key], `${path}.${key}`);
  if (style.strokeWidth !== undefined) requirePositive(style.strokeWidth, `${path}.strokeWidth`);
  for (const key of ['strokeOpacity', 'fillOpacity']) {
    if (style[key] !== undefined) requireNumber(style[key], `${path}.${key}`, 0, 1);
  }
  if (style.dash !== undefined) {
    if (!Array.isArray(style.dash)) projectFieldError(`${path}.dash`, '必须是数组');
    style.dash.forEach((value, index) => requireNumber(value, `${path}.dash[${index}]`, 0));
  }
  for (const key of ['arrowStart', 'arrowEnd', 'arrowMid']) {
    if (style[key] !== undefined) requireChoice(style[key], `${path}.${key}`, ['none', 'solid', 'open']);
  }
  if (style.occlusion !== undefined) requireBoolean(style.occlusion, `${path}.occlusion`);
}

function validateGeometryPoint(point, path, tangent = false) {
  requireRecord(point, path);
  requireNumber(point.x, `${path}.x`);
  requireNumber(point.y, `${path}.y`);
  if (point.z !== undefined) requireNumber(point.z, `${path}.z`);
  if (tangent) {
    requireNumber(point.tx, `${path}.tx`);
    requireNumber(point.ty, `${path}.ty`);
    if (point.tz !== undefined) requireNumber(point.tz, `${path}.tz`);
  }
}

function validateCamera(camera, path) {
  requireRecord(camera, path);
  if (camera.center !== undefined) {
    requireRecord(camera.center, `${path}.center`);
    for (const axis of ['x', 'y', 'z']) {
      if (camera.center[axis] !== undefined) requireNumber(camera.center[axis], `${path}.center.${axis}`);
    }
  }
  requireNumber(camera.yaw, `${path}.yaw`);
  requireNumber(camera.pitch, `${path}.pitch`);
  requirePositive(camera.distance, `${path}.distance`);
  requireNumber(camera.fov, `${path}.fov`, 0, 180);
  if (camera.fov === 0 || camera.fov === 180) projectFieldError(`${path}.fov`, '必须在 0 到 180 度之间');
  requirePositive(camera.scale, `${path}.scale`);
  requireChoice(camera.projection, `${path}.projection`, ['orthographic', 'perspective']);
  requireChoice(camera.rotation, `${path}.rotation`, ['vertical', 'free']);
  if (camera.quaternion !== undefined && camera.quaternion !== null) {
    if (!Array.isArray(camera.quaternion) || camera.quaternion.length !== 4) {
      projectFieldError(`${path}.quaternion`, '必须是四元数数组或 null');
    }
    camera.quaternion.forEach((value, index) => requireNumber(value, `${path}.quaternion[${index}]`));
    if (Math.hypot(...camera.quaternion) === 0) projectFieldError(`${path}.quaternion`, '不能是零四元数');
  }
}

function validateObjectDefaults(defaults, path) {
  requireRecord(defaults, path);
  for (const type of OBJECT_TYPES) {
    const saved = defaults[type];
    if (saved === undefined) continue;
    const typePath = `${path}.${type}`;
    requireRecord(saved, typePath);
    if (saved.style !== undefined) validateStyle(saved.style, `${typePath}.style`);
    if (['point', 'circle'].includes(type) && saved.r !== undefined) requirePositive(saved.r, `${typePath}.r`);
    if (type === 'text') {
      if (saved.fontSize !== undefined) requirePositive(saved.fontSize, `${typePath}.fontSize`);
      for (const key of ['boxWidth', 'boxHeight']) {
        if (saved[key] !== undefined) requirePositive(saved[key], `${typePath}.${key}`);
      }
      if (saved.boxShape !== undefined) requireChoice(saved.boxShape, `${typePath}.boxShape`, ['none', 'rect', 'ellipse']);
      if (saved.background !== undefined) requireBoolean(saved.background, `${typePath}.background`);
    }
    if (type === 'portal') {
      for (const key of ['width', 'height']) {
        if (saved[key] !== undefined) requirePositive(saved[key], `${typePath}.${key}`);
      }
    }
  }
}

function validateProjectObject(object, path, dimension, canvasId) {
  requireRecord(object, path);
  requireString(object.id, `${path}.id`, false);
  requireChoice(object.type, `${path}.type`, OBJECT_TYPES);
  if (object.visible !== undefined) requireBoolean(object.visible, `${path}.visible`);
  validateStyle(object.style, `${path}.style`);
  if (['point', 'line', 'curve'].includes(object.type)) {
    if (object.label !== undefined) requireString(object.label, `${path}.label`);
    if (object.labelOffset !== undefined) {
      requireRecord(object.labelOffset, `${path}.labelOffset`);
      for (const axis of ['x', 'y']) {
        if (object.labelOffset[axis] !== undefined) requireNumber(object.labelOffset[axis], `${path}.labelOffset.${axis}`);
      }
    }
  }
  if (['line', 'curve'].includes(object.type) && object.labelT !== undefined) {
    requireNumber(object.labelT, `${path}.labelT`, 0, 1);
  }
  if (object.type === 'point') {
    validateGeometryPoint(object, path);
    requirePositive(object.r, `${path}.r`);
  } else if (object.type === 'line') {
    for (const endpoint of [1, 2]) {
      requireNumber(object[`x${endpoint}`], `${path}.x${endpoint}`);
      requireNumber(object[`y${endpoint}`], `${path}.y${endpoint}`);
      if (object[`z${endpoint}`] !== undefined) requireNumber(object[`z${endpoint}`], `${path}.z${endpoint}`);
    }
  } else if (object.type === 'curve') {
    if (!Array.isArray(object.anchors) || ![2, 3].includes(object.anchors.length)) {
      projectFieldError(`${path}.anchors`, '必须包含两个或三个锚点');
    }
    object.anchors.forEach((anchor, index) => validateGeometryPoint(anchor, `${path}.anchors[${index}]`, true));
  } else if (object.type === 'circle') {
    requireNumber(object.cx, `${path}.cx`);
    requireNumber(object.cy, `${path}.cy`);
    if (object.cz !== undefined) requireNumber(object.cz, `${path}.cz`);
    requirePositive(object.r, `${path}.r`);
    for (const axis of ['nx', 'ny', 'nz']) {
      if (dimension === '3d' || object[axis] !== undefined) requireNumber(object[axis], `${path}.${axis}`);
    }
    if (dimension === '3d' && Math.hypot(object.nx, object.ny, object.nz) === 0) {
      projectFieldError(path, '三维圆法向量不能为零');
    }
  } else if (object.type === 'polygon') {
    if (!Array.isArray(object.points) || object.points.length < 3) projectFieldError(`${path}.points`, '必须至少包含三个顶点');
    object.points.forEach((point, index) => validateGeometryPoint(point, `${path}.points[${index}]`));
  } else if (object.type === 'region') {
    if (!Array.isArray(object.segments) || !object.segments.length) {
      projectFieldError(`${path}.segments`, '必须至少包含一个边界段');
    }
    object.segments.forEach((segment, index) => {
      const segmentPath = `${path}.segments[${index}]`;
      requireRecord(segment, segmentPath);
      requireChoice(segment.kind, `${segmentPath}.kind`, ['line', 'curve']);
      validateGeometryPoint(segment.a, `${segmentPath}.a`, segment.kind === 'curve');
      validateGeometryPoint(segment.b, `${segmentPath}.b`, segment.kind === 'curve');
      const next = object.segments[(index + 1) % object.segments.length];
      const distance = Math.hypot(...['x', 'y', 'z'].map((axis) => (segment.b[axis] || 0) - (next.a?.[axis] || 0)));
      if (distance > 1e-7) projectFieldError(`${segmentPath}.b`, '必须与下一段起点相接并形成闭环');
    });
  } else if (object.type === 'text') {
    validateGeometryPoint(object, path);
    requireString(object.text, `${path}.text`);
    if (object.fontSize !== undefined) requirePositive(object.fontSize, `${path}.fontSize`);
    for (const key of ['boxWidth', 'boxHeight']) {
      if (object[key] !== undefined) requirePositive(object[key], `${path}.${key}`);
    }
    if (object.boxShape !== undefined) requireChoice(object.boxShape, `${path}.boxShape`, ['none', 'rect', 'ellipse']);
    if (object.background !== undefined) requireBoolean(object.background, `${path}.background`);
  } else if (object.type === 'portal') {
    if (dimension !== '2d') projectFieldError(path, '传送门只能位于二维画布');
    validateGeometryPoint(object, path);
    requirePositive(object.width, `${path}.width`);
    requirePositive(object.height, `${path}.height`);
    requireString(object.targetCanvasId, `${path}.targetCanvasId`, false);
    if (object.targetCanvasId === canvasId) projectFieldError(`${path}.targetCanvasId`, '不能引用当前画布');
    requireRecord(object.targetView, `${path}.targetView`);
    for (const axis of ['x', 'y']) requireNumber(object.targetView[axis], `${path}.targetView.${axis}`);
    requirePositive(object.targetView.zoom, `${path}.targetView.zoom`);
    if (object.targetCamera !== undefined && object.targetCamera !== null) {
      validateCamera(object.targetCamera, `${path}.targetCamera`);
    }
  }
}

function validateProject(project) {
  requireRecord(project, '$');
  if (project.format !== FORMAT) projectFieldError('$.format', `必须是 ${FORMAT}`);
  requireChoice(project.version, '$.version', [1, VERSION]);
  requireString(project.id, '$.id', false);
  requireString(project.name, '$.name');
  if (project.activeCanvasId !== undefined) requireString(project.activeCanvasId, '$.activeCanvasId', false);
  if (!Array.isArray(project.canvases) || project.canvases.length === 0) projectFieldError('$.canvases', '必须至少包含一个画布');
  const canvasIds = new Set();
  project.canvases.forEach((canvas, canvasIndex) => {
    const path = `$.canvases[${canvasIndex}]`;
    requireRecord(canvas, path);
    requireString(canvas.id, `${path}.id`, false);
    if (canvasIds.has(canvas.id)) projectFieldError(`${path}.id`, '不能与其他画布重复');
    canvasIds.add(canvas.id);
    requireString(canvas.name, `${path}.name`);
    requireChoice(canvas.dimension, `${path}.dimension`, ['2d', '3d']);
    if (!Array.isArray(canvas.objects)) projectFieldError(`${path}.objects`, '必须是数组');
    if (canvas.objectDefaults !== undefined) validateObjectDefaults(canvas.objectDefaults, `${path}.objectDefaults`);
    for (const key of ['gridSnap', 'lineOcclusion']) {
      if (canvas[key] !== undefined) requireBoolean(canvas[key], `${path}.${key}`);
    }
    for (const key of ['scaffoldStep', 'gridStep']) {
      if (canvas[key] !== undefined) requirePositive(canvas[key], `${path}.${key}`);
    }
    if (canvas.scaffolds !== undefined) {
      if (!Array.isArray(canvas.scaffolds)) projectFieldError(`${path}.scaffolds`, '必须是数组');
      canvas.scaffolds.forEach((scaffold, index) => {
        validateGeometryPoint(scaffold, `${path}.scaffolds[${index}]`);
        requireString(scaffold.id, `${path}.scaffolds[${index}].id`, false);
      });
    }
    if (canvas.view !== undefined) {
      requireRecord(canvas.view, `${path}.view`);
      for (const axis of ['x', 'y']) if (canvas.view[axis] !== undefined) requireNumber(canvas.view[axis], `${path}.view.${axis}`);
      if (canvas.view.zoom !== undefined) requirePositive(canvas.view.zoom, `${path}.view.zoom`);
    }
    validateCamera(canvas.camera, `${path}.camera`);
    const objectIds = new Set();
    canvas.objects.forEach((object, objectIndex) => {
      const objectPath = `${path}.objects[${objectIndex}]`;
      validateProjectObject(object, objectPath, canvas.dimension, canvas.id);
      if (objectIds.has(object.id)) projectFieldError(`${objectPath}.id`, '不能与同一画布中的其他对象重复');
      objectIds.add(object.id);
    });
  });
}

export function parseProject(text) {
  let project;
  try {
    project = JSON.parse(text);
  } catch (error) {
    throw new Error(`项目 JSON 无法解析：${error.message}`);
  }
  const sourceVersion = project?.version;
  validateProject(project);
  project.version = VERSION;
  for (const canvas of project.canvases) {
    if (!canvas.id || !Array.isArray(canvas.objects)) throw new Error('项目画布无效');
    if (!['2d', '3d'].includes(canvas.dimension)) throw new Error('画布维度无效');
    canvas.scaffolds = Array.isArray(canvas.scaffolds) ? canvas.scaffolds : [];
    if (canvas.dimension === '3d') {
      const scaffoldStep = Number(canvas.scaffoldStep ?? canvas.gridStep);
      canvas.scaffoldStep = Number.isFinite(scaffoldStep) && scaffoldStep > 0 ? scaffoldStep : 10;
      delete canvas.gridSnap;
      delete canvas.lineOcclusion;
    } else {
      delete canvas.scaffoldStep;
      canvas.gridSnap = canvas.gridSnap === true;
      canvas.lineOcclusion = canvas.lineOcclusion !== false;
    }
    delete canvas.gridStep;
    const previousDefaults = canvas.objectDefaults || {};
    const objectDefaults = createObjectDefaults();
    for (const type of OBJECT_TYPES) {
      const saved = previousDefaults[type];
      if (!saved || typeof saved !== 'object') continue;
      const legacyText = type === 'text' && saved.boxWidth === undefined;
      objectDefaults[type] = {
        ...objectDefaults[type], ...clone(saved),
        style: { ...defaultStyle(type), ...clone(saved.style || {}) },
      };
      if (legacyText) {
        Object.assign(objectDefaults.text, { align: 'middle' });
        Object.assign(objectDefaults.text.style, { fill: '#ffffff', fillOpacity: 1 });
      }
      delete objectDefaults[type].style.gap;
      delete objectDefaults[type].style.gapLength;
    }
    objectDefaults.text.boxWidth = snapTextBoxSize(canvas, objectDefaults.text.boxWidth, 160);
    objectDefaults.text.boxHeight = snapTextBoxSize(canvas, objectDefaults.text.boxHeight, 60);
    canvas.objectDefaults = objectDefaults;
    canvas.view = {
      x: canvas.dimension === '3d' ? 0 : Number(canvas.view?.x) || 0,
      y: canvas.dimension === '3d' ? 0 : Number(canvas.view?.y) || 0,
      zoom: Math.max(0.1, Math.min(10, Number(canvas.view?.zoom) || 1)),
    };
    canvas.camera.center = {
      x: Number(canvas.camera.center?.x) || 0,
      y: Number(canvas.camera.center?.y) || 0,
      z: Number(canvas.camera.center?.z) || 0,
    };
    delete canvas.background;
    delete canvas.transparent;
    for (const object of canvas.objects) {
      if (!object.id || !OBJECT_TYPES.includes(object.type)) {
        throw new Error('项目对象无效');
      }
      if (object.style) {
        delete object.style.gap;
        delete object.style.gapLength;
      }
      if (['point', 'line', 'curve'].includes(object.type)) {
        object.label = typeof object.label === 'string' ? object.label : '';
        object.labelOffset = clampLabelOffset(canvas, object.labelOffset);
        if (object.type !== 'point') {
          const labelT = Number(object.labelT);
          object.labelT = Number.isFinite(labelT) ? Math.max(0, Math.min(1, labelT)) : 0.5;
        }
      }
      if (object.type === 'text') {
        const legacyText = object.boxWidth === undefined;
        object.style = { ...defaultStyle('text'), ...clone(object.style || {}) };
        object.fontSize = Math.max(1, Number(object.fontSize) || 20);
        object.align = 'middle';
        object.boxWidth = snapTextBoxSize(canvas, object.boxWidth, 160);
        object.boxHeight = snapTextBoxSize(canvas, object.boxHeight, 60);
        object.boxShape = ['none', 'rect', 'ellipse'].includes(object.boxShape) ? object.boxShape : 'none';
        object.background = object.background !== false;
        if (legacyText) Object.assign(object.style, { fill: '#ffffff', fillOpacity: 1 });
      }
      if (sourceVersion === 1 && canvas.dimension === '2d') {
        reflectObject(object, { x: 0, y: 0, z: 0 }, '2d', 'y');
      }
    }
  }
  const canvasesById = new Map(project.canvases.map((canvas) => [canvas.id, canvas]));
  for (const canvas of project.canvases) {
    for (const object of canvas.objects) {
      if (object.type !== 'portal') continue;
      const target = canvasesById.get(object.targetCanvasId);
      if (target?.dimension === '3d') {
        object.targetCamera = clone(object.targetCamera || target.camera);
      } else if (target?.dimension === '2d') {
        object.targetCamera = null;
      } else {
        object.targetCamera = object.targetCamera || null;
      }
      if (object.targetCamera) {
        object.targetCamera.center = {
          x: Number(object.targetCamera.center?.x) || 0,
          y: Number(object.targetCamera.center?.y) || 0,
          z: Number(object.targetCamera.center?.z) || 0,
        };
      }
    }
  }
  if (!project.canvases.some((canvas) => canvas.id === project.activeCanvasId)) {
    project.activeCanvasId = project.canvases[0].id;
  }
  return project;
}

export function duplicateObject(object, offset = 12) {
  const copy = clone({ ...object, id: id() });
  moveObject(copy, offset, offset, 0);
  return copy;
}

export function moveObject(object, dx, dy, dz = 0) {
  if (['point', 'text', 'portal'].includes(object.type)) {
    object.x += dx; object.y += dy; object.z = (object.z || 0) + dz;
  } else if (object.type === 'line') {
    object.x1 += dx; object.y1 += dy; object.z1 = (object.z1 || 0) + dz;
    object.x2 += dx; object.y2 += dy; object.z2 = (object.z2 || 0) + dz;
  } else if (object.type === 'curve') {
    for (const anchor of object.anchors) {
      anchor.x += dx; anchor.y += dy; anchor.z = (anchor.z || 0) + dz;
    }
  } else if (object.type === 'circle') {
    object.cx += dx; object.cy += dy; object.cz = (object.cz || 0) + dz;
  } else if (object.type === 'polygon') {
    for (const point of object.points) {
      point.x += dx; point.y += dy; point.z = (point.z || 0) + dz;
    }
  } else if (object.type === 'region') {
    for (const segment of object.segments) {
      for (const point of [segment.a, segment.b]) {
        point.x += dx; point.y += dy; point.z = (point.z || 0) + dz;
      }
    }
  }
  return object;
}

function gridPoints2D(object) {
  if (['point', 'text', 'portal'].includes(object.type)) return [object];
  if (object.type === 'line') return [
    { x: object.x1, y: object.y1 }, { x: object.x2, y: object.y2 },
  ];
  if (object.type === 'curve') return object.anchors;
  if (object.type === 'polygon') return object.points;
  if (object.type === 'region') return object.segments.flatMap((segment) => [segment.a, segment.b]);
  if (object.type === 'circle') {
    const { cx: x, cy: y, r } = object;
    return [
      { x, y }, { x: x + r, y }, { x: x - r, y },
      { x, y: y + r }, { x, y: y - r },
    ];
  }
  return [];
}

export function snapObjectsMove2D(objects, delta, step = GRID_STEP_2D) {
  if (!Number.isFinite(step) || step <= 0) return null;
  let nearest = null;
  for (const object of objects) {
    for (const point of gridPoints2D(object)) {
      const candidate = { x: point.x + delta.x, y: point.y + delta.y };
      const target = {
        x: Math.round(candidate.x / step) * step,
        y: Math.round(candidate.y / step) * step,
        z: 0,
      };
      const correction = { x: target.x - candidate.x, y: target.y - candidate.y };
      const distance = Math.hypot(correction.x, correction.y);
      if (!nearest || distance < nearest.distance) nearest = { target, correction, distance };
    }
  }
  if (!nearest) return null;
  return {
    point: nearest.target,
    delta: {
      x: delta.x + nearest.correction.x,
      y: delta.y + nearest.correction.y,
      z: delta.z || 0,
    },
  };
}

function cubicValue(values, t) {
  const [p0, p1, p2, p3] = values;
  const m = 1 - t;
  return m ** 3 * p0 + 3 * m ** 2 * t * p1 + 3 * m * t ** 2 * p2 + t ** 3 * p3;
}

function cubicExtrema(values) {
  const [p0, p1, p2, p3] = values;
  const a = -p0 + 3 * p1 - 3 * p2 + p3;
  const b = 2 * (p0 - 2 * p1 + p2);
  const c = p1 - p0;
  const parameters = [0, 1];
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) > 1e-12) parameters.push(-c / b);
  } else {
    const discriminant = b * b - 4 * a * c;
    if (discriminant >= 0) {
      const root = Math.sqrt(discriminant);
      parameters.push((-b - root) / (2 * a), (-b + root) / (2 * a));
    }
  }
  return parameters.filter((t) => t > 0 && t < 1).map((t) => cubicValue(values, t));
}

export function objectsBounds(objects, dimension = '3d') {
  const axes = dimension === '2d' ? ['x', 'y'] : ['x', 'y', 'z'];
  const min = Object.fromEntries(axes.map((axis) => [axis, Infinity]));
  const max = Object.fromEntries(axes.map((axis) => [axis, -Infinity]));
  const include = (point) => {
    for (const axis of axes) {
      const value = point[axis] || 0;
      min[axis] = Math.min(min[axis], value);
      max[axis] = Math.max(max[axis], value);
    }
  };
  const includeCurve = (object) => {
    for (let index = 0; index < object.anchors.length - 1; index += 1) {
      const a = object.anchors[index];
      const b = object.anchors[index + 1];
      const controls = [
        a,
        { x: a.x + a.tx / 3, y: a.y + a.ty / 3, z: (a.z || 0) + (a.tz || 0) / 3 },
        { x: b.x - b.tx / 3, y: b.y - b.ty / 3, z: (b.z || 0) - (b.tz || 0) / 3 },
        b,
      ];
      include(a); include(b);
      for (const axis of axes) {
        const values = controls.map((point) => point[axis] || 0);
        for (const value of cubicExtrema(values)) {
          min[axis] = Math.min(min[axis], value);
          max[axis] = Math.max(max[axis], value);
        }
      }
    }
  };
  for (const object of objects) {
    if (object.type === 'portal') {
      for (const x of [object.x - object.width / 2, object.x + object.width / 2]) {
        for (const y of [object.y - object.height / 2, object.y + object.height / 2]) {
          include({ x, y, z: object.z });
        }
      }
    } else if (['point', 'text', 'portal'].includes(object.type)) include(object);
    else if (object.type === 'line') {
      include({ x: object.x1, y: object.y1, z: object.z1 });
      include({ x: object.x2, y: object.y2, z: object.z2 });
    } else if (object.type === 'curve') includeCurve(object);
    else if (object.type === 'circle') {
      const center = { x: object.cx, y: object.cy, z: object.cz };
      include(center);
      const normalLength = Math.hypot(object.nx || 0, object.ny || 0, object.nz || 0) || 1;
      for (const axis of axes) {
        const extent = dimension === '2d' ? object.r : object.r * Math.sqrt(Math.max(0,
          1 - ((object[{ x: 'nx', y: 'ny', z: 'nz' }[axis]] || 0) / normalLength) ** 2,
        ));
        min[axis] = Math.min(min[axis], center[axis] - extent);
        max[axis] = Math.max(max[axis], center[axis] + extent);
      }
    } else if (object.type === 'polygon') object.points.forEach(include);
    else if (object.type === 'region') {
      for (const segment of object.segments) {
        if (segment.kind === 'curve') includeCurve({ anchors: [segment.a, segment.b] });
        else { include(segment.a); include(segment.b); }
      }
    }
  }
  if (axes.some((axis) => !Number.isFinite(min[axis]) || !Number.isFinite(max[axis]))) return null;
  return { min, max };
}

export function objectsCenter(objects, dimension = '3d') {
  const bounds = objectsBounds(objects, dimension);
  if (!bounds) return null;
  return Object.fromEntries(Object.keys(bounds.min).map((axis) => [axis, (bounds.min[axis] + bounds.max[axis]) / 2]));
}

function rotateVector(point, dimension, axis) {
  const { x, y } = point;
  const z = point.z || 0;
  const rotated = dimension === '2d' ? { x: -y, y: x, z }
    : axis === 'x' ? { x, y: -z, z: y }
      : axis === 'y' ? { x: z, y, z: -x }
        : { x: -y, y: x, z };
  return Object.fromEntries(Object.entries(rotated).map(([key, value]) => [key, value === 0 ? 0 : value]));
}

function rotateAround(point, center, dimension, axis) {
  const rotated = rotateVector({
    x: point.x - center.x, y: point.y - center.y, z: (point.z || 0) - (center.z || 0),
  }, dimension, axis);
  return {
    x: rotated.x + center.x, y: rotated.y + center.y,
    z: dimension === '2d' ? point.z || 0 : rotated.z + (center.z || 0),
  };
}

function transformObject(object, center, dimension, transformVector, transformAround) {
  if (['point', 'text', 'portal'].includes(object.type)) {
    Object.assign(object, transformAround(object, center, dimension));
  } else if (object.type === 'line') {
    for (const endpoint of [1, 2]) {
      const transformed = transformAround({
        x: object[`x${endpoint}`], y: object[`y${endpoint}`], z: object[`z${endpoint}`],
      }, center, dimension);
      Object.assign(object, {
        [`x${endpoint}`]: transformed.x, [`y${endpoint}`]: transformed.y, [`z${endpoint}`]: transformed.z,
      });
    }
  } else if (object.type === 'curve') {
    for (const anchor of object.anchors) {
      Object.assign(anchor, transformAround(anchor, center, dimension));
      const tangent = transformVector({ x: anchor.tx, y: anchor.ty, z: anchor.tz || 0 }, dimension);
      Object.assign(anchor, { tx: tangent.x, ty: tangent.y, tz: tangent.z });
    }
  } else if (object.type === 'circle') {
    Object.assign(object, (({ x, y, z }) => ({ cx: x, cy: y, cz: z }))(
      transformAround({ x: object.cx, y: object.cy, z: object.cz }, center, dimension),
    ));
    if (dimension === '3d') {
      const normal = transformVector({ x: object.nx, y: object.ny, z: object.nz }, dimension);
      Object.assign(object, { nx: normal.x, ny: normal.y, nz: normal.z });
    }
  } else if (object.type === 'polygon') {
    for (const point of object.points) Object.assign(point, transformAround(point, center, dimension));
  } else if (object.type === 'region') {
    for (const segment of object.segments) {
      for (const point of [segment.a, segment.b]) {
        Object.assign(point, transformAround(point, center, dimension));
        if (segment.kind === 'curve') {
          const tangent = transformVector({ x: point.tx, y: point.ty, z: point.tz || 0 }, dimension);
          Object.assign(point, { tx: tangent.x, ty: tangent.y, tz: tangent.z });
        }
      }
    }
  }
}

export function rotateObjects(objects, dimension, axis = 'z') {
  const center = objectsCenter(objects, dimension);
  if (!center) return null;
  for (const object of objects) {
    transformObject(
      object, center, dimension,
      (vector) => rotateVector(vector, dimension, axis),
      (point) => rotateAround(point, center, dimension, axis),
    );
    if (object.type === 'portal' && dimension === '2d') {
      [object.width, object.height] = [object.height, object.width];
    }
  }
  return center;
}

function reflectVector(point, axis) {
  const reflected = { x: point.x, y: point.y, z: point.z || 0 };
  reflected[axis] = -(reflected[axis] || 0);
  return Object.fromEntries(Object.entries(reflected).map(([key, value]) => [key, value === 0 ? 0 : value]));
}

function reflectAround(point, center, dimension, axis) {
  const reflected = reflectVector({
    x: point.x - center.x, y: point.y - center.y, z: (point.z || 0) - (center.z || 0),
  }, axis);
  return {
    x: reflected.x + center.x, y: reflected.y + center.y,
    z: dimension === '2d' ? point.z || 0 : reflected.z + (center.z || 0),
  };
}

function reflectObject(object, center, dimension, axis) {
  transformObject(
    object, center, dimension,
    (vector) => reflectVector(vector, axis),
    (point) => reflectAround(point, center, dimension, axis),
  );
}

export function flipObjects(objects, dimension, axis) {
  if (!['x', 'y', 'z'].includes(axis) || (dimension === '2d' && axis === 'z')) return null;
  const center = objectsCenter(objects, dimension);
  if (!center) return null;
  for (const object of objects) reflectObject(object, center, dimension, axis);
  return center;
}

export function crossDimensionScaleFactor(canvas) {
  const step = Number(canvas?.scaffoldStep);
  return (Number.isFinite(step) && step > 0 ? step : 10) / GRID_STEP_2D;
}

export function hasGridAlignedGeometry(objects, step = GRID_STEP_2D) {
  if (!Number.isFinite(step) || step <= 0) return false;
  const points = [];
  for (const object of objects) {
    if (['point', 'text', 'portal'].includes(object.type)) points.push(object);
    else if (object.type === 'line') {
      points.push(
        { x: object.x1, y: object.y1 },
        { x: object.x2, y: object.y2 },
      );
    } else if (object.type === 'curve') {
      for (const anchor of object.anchors) {
        points.push(anchor);
        for (const direction of [-1, 1]) {
          points.push({
            x: anchor.x + (anchor.tx || 0) * direction / 3,
            y: anchor.y + (anchor.ty || 0) * direction / 3,
          });
        }
      }
    } else if (object.type === 'circle') points.push({ x: object.cx, y: object.cy });
    else if (object.type === 'polygon') points.push(...object.points);
    else if (object.type === 'region') {
      for (const segment of object.segments) {
        points.push(segment.a, segment.b);
        if (segment.kind !== 'curve') continue;
        for (const anchor of [segment.a, segment.b]) {
          for (const direction of [-1, 1]) {
            points.push({
              x: anchor.x + (anchor.tx || 0) * direction / 3,
              y: anchor.y + (anchor.ty || 0) * direction / 3,
            });
          }
        }
      }
    }
  }
  return points.some((point) => ['x', 'y'].every((axis) => {
    const value = point[axis];
    return Number.isFinite(value) && Math.abs(value / step - Math.round(value / step)) < 1e-9;
  }));
}

export function scaleObjects(objects, factor) {
  if (!Number.isFinite(factor) || factor <= 0) return null;
  const origin = { x: 0, y: 0, z: 0 };
  const scaleVector = (vector) => ({
    x: vector.x * factor, y: vector.y * factor, z: (vector.z || 0) * factor,
  });
  for (const object of objects) {
    const normal = object.type === 'circle' ? { nx: object.nx, ny: object.ny, nz: object.nz } : null;
    transformObject(object, origin, '3d', scaleVector, scaleVector);
    if (object.type === 'circle') {
      object.r *= factor;
      Object.assign(object, normal);
    }
    if (object.type === 'portal') {
      object.width *= factor;
      object.height *= factor;
    }
  }
  return objects;
}

export function centerObjects(objects, target, dimension = '3d', snapStep = null) {
  const center = objectsCenter(objects, dimension);
  if (!center) return null;
  const delta = {
    x: target.x - center.x,
    y: target.y - center.y,
    z: dimension === '2d' ? 0 : (target.z || 0) - (center.z || 0),
  };
  if (Number.isFinite(snapStep) && snapStep > 0) {
    for (const axis of ['x', 'y', 'z']) {
      const snapped = Math.round(delta[axis] / snapStep) * snapStep;
      delta[axis] = snapped === 0 ? 0 : snapped;
    }
  }
  for (const object of objects) moveObject(object, delta.x, delta.y, delta.z);
  return delta;
}

export function serializeProject(project) {
  return `${JSON.stringify(project, null, 2)}\n`;
}
