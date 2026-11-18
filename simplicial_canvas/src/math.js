const NS = 'http://www.w3.org/2000/svg';
const cache = new Map();
let measureContext;

function svgElement(tag, attributes = {}) {
  const element = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

function escaped(text, index) {
  let slashes = 0;
  for (let cursor = index - 1; cursor >= 0 && text[cursor] === '\\'; cursor -= 1) slashes += 1;
  return slashes % 2 === 1;
}

function parseLine(line) {
  const segments = [];
  let cursor = 0;
  let math = false;
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] !== '$' || escaped(line, index)) continue;
    let close = index + 1;
    while (close < line.length && (line[close] !== '$' || escaped(line, close))) close += 1;
    if (close >= line.length) continue;
    const plain = line.slice(cursor, index).replace(/\\\$/g, '$');
    if (plain) segments.push({ text: plain });
    segments.push({ text: line.slice(index + 1, close), math: true });
    cursor = close + 1;
    index = close;
    math = true;
  }
  const plain = line.slice(cursor).replace(/\\\$/g, '$');
  if (plain || !segments.length) segments.push({ text: plain });
  return { segments, math };
}

function plainWidth(text, fontSize) {
  if (!text) return 0;
  measureContext ||= document.createElement('canvas').getContext('2d');
  measureContext.font = `${fontSize}px Arial, sans-serif`;
  return measureContext.measureText(text).width;
}

function mathFragment(tex) {
  if (cache.has(tex)) return cache.get(tex);
  let result = null;
  try {
    if (typeof window.MathJax?.tex2svg === 'function') {
      const container = window.MathJax.tex2svg(tex, { display: false });
      const source = container.querySelector('svg');
      const values = source?.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
      if (values?.length === 4 && values.every(Number.isFinite) && values[2] > 0 && values[3] > 0) {
        result = { viewBox: values, markup: source.innerHTML };
      }
    }
  } catch {
    result = null;
  }
  if (cache.size >= 300) cache.clear();
  cache.set(tex, result);
  return result;
}

function sanitizeMath(container) {
  for (const element of container.querySelectorAll('script, foreignObject, image, use')) element.remove();
  for (const anchor of [...container.querySelectorAll('a')]) {
    while (anchor.firstChild) anchor.parentNode.insertBefore(anchor.firstChild, anchor);
    anchor.remove();
  }
  for (const element of container.querySelectorAll('*')) {
    for (const attribute of [...element.attributes]) {
      if (['id', 'href', 'xlink:href'].includes(attribute.name)) element.removeAttribute(attribute.name);
    }
  }
}

export function hasMathMarkup(text) {
  return text.includes('$');
}

export function renderMathText(node) {
  const fontSize = node.fontSize;
  const lineHeight = fontSize * 1.25;
  const lines = node.text.split('\n').map(parseLine);
  const group = svgElement('g', {
    class: 'text-content', x: node.x, y: node.y, 'font-size': fontSize, 'font-family': 'Arial, sans-serif',
    'text-anchor': 'middle', 'dominant-baseline': 'central', color: node.style.stroke,
  });

  lines.forEach(({ segments }, lineIndex) => {
    const items = segments.map((segment) => {
      if (segment.math) {
        const fragment = mathFragment(segment.text);
        if (fragment) return { ...segment, fragment };
        return { text: `$${segment.text}$` };
      }
      return segment;
    });
    const widths = items.map((item) => item.fragment
      ? item.fragment.viewBox[2] * fontSize / 1000
      : plainWidth(item.text, fontSize));
    const width = widths.reduce((sum, value) => sum + value, 0);
    const baseline = node.y + (lineIndex - (lines.length - 1) / 2) * lineHeight + fontSize * 0.35;
    let cursor = node.x - width / 2;
    const line = svgElement('g', { class: 'text-line' });
    items.forEach((item, index) => {
      const x = cursor;
      cursor += widths[index];
      if (item.fragment) {
        const [minX, minY, viewWidth, viewHeight] = item.fragment.viewBox;
        const scale = fontSize / 1000;
        const fragment = svgElement('svg', {
          class: 'math-fragment', x: x, y: baseline + minY * scale,
          width: viewWidth * scale, height: viewHeight * scale,
          viewBox: `${minX} ${minY} ${viewWidth} ${viewHeight}`,
          overflow: 'visible', color: node.style.stroke,
          'data-tex': item.text, 'aria-label': item.text,
        });
        fragment.innerHTML = item.fragment.markup;
        sanitizeMath(fragment);
        line.append(fragment);
      } else if (item.text) {
        const text = svgElement('text', {
          class: 'text-segment', x, y: baseline, 'font-size': fontSize,
          'font-family': 'Arial, sans-serif', 'text-anchor': 'start', 'dominant-baseline': 'alphabetic',
        });
        text.textContent = item.text;
        line.append(text);
      }
    });
    group.append(line);
  });
  return group;
}
