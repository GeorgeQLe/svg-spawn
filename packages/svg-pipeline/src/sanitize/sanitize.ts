import type { SvgElement } from '@svg-spawn/core';
import { type Result, ok, err } from '@svg-spawn/core';
import { SanitizationError } from '../errors.js';
import { ALLOWED_ELEMENTS, isAllowedAttribute } from './allowlist.js';
import { fragment, safeCss } from './css.js';

const rasterImage = /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/]+={0,2}$/i;
const animationTargets = new Set([
  'x',
  'y',
  'x1',
  'x2',
  'y1',
  'y2',
  'width',
  'height',
  'rx',
  'ry',
  'r',
  'cx',
  'cy',
  'd',
  'points',
  'transform',
  'opacity',
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-dashoffset',
  'stroke-dasharray',
  'color',
  'visibility',
  'stop-color',
  'stop-opacity',
  'offset',
  'font-size',
]);
const namespaces: Record<string, string> = {
  xmlns: 'http://www.w3.org/2000/svg',
  'xmlns:svg': 'http://www.w3.org/2000/svg',
  'xmlns:xlink': 'http://www.w3.org/1999/xlink',
};

function keepAttribute(tag: string, key: string, raw: string): boolean {
  if (!isAllowedAttribute(key)) return false;
  const value = raw.trim();
  if (key.startsWith('xmlns')) return namespaces[key] === value;
  if (key === 'href' || key === 'xlink:href') {
    return fragment.test(value) || (tag === 'image' && rasterImage.test(value));
  }
  if (key === 'style') return safeCss(value, 'declarationList');
  if (key.startsWith('data-') || key.startsWith('aria-')) return true;
  // Check presentation attributes as well as animated values. Path geometry
  // and numeric lists without functions do not need a CSS parse.
  if (/[\\(]/.test(value) || value.includes('/*')) {
    return value.split(';').every((part) => safeCss(part, 'value'));
  }
  return true;
}

function keepElement(element: SvgElement): boolean {
  const { tagName, attributes } = element;
  if (!ALLOWED_ELEMENTS.has(tagName)) return false;
  if (tagName === 'style') {
    return !element.children.length && safeCss(element.textContent ?? '', 'stylesheet');
  }
  if (tagName === 'animate' || tagName === 'set') {
    return animationTargets.has(attributes.attributeName ?? '');
  }
  if (tagName === 'animateTransform') return attributes.attributeName === 'transform';
  if (tagName === 'animateMotion') return !attributes.attributeName;
  return true;
}

function sanitizeElement(element: SvgElement): SvgElement {
  const attributes = Object.fromEntries(
    Object.entries(element.attributes).filter(([key, value]) =>
      keepAttribute(element.tagName, key, value),
    ),
  );
  return {
    ...element,
    attributes,
    children: element.children.filter(keepElement).map(sanitizeElement),
  };
}

/** Accept only a complete SVG document with self-contained resources. */
export function sanitize(root: SvgElement): Result<SvgElement, SanitizationError> {
  if (root.tagName !== 'svg') {
    return err(new SanitizationError('Expected an SVG root', [root.tagName]));
  }
  return ok(sanitizeElement(root));
}
