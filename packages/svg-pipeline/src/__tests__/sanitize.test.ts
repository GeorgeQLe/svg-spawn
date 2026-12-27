import { describe, it, expect } from 'vitest';
import { parseSvg } from '../parser/parse-svg.js';
import { sanitize } from '../sanitize/sanitize.js';
import type { SvgElement } from '@svg-spawn/core';

/**
 * Helper to parse SVG and sanitize in one step.
 */
function parseAndSanitize(svg: string): SvgElement {
  const parseResult = parseSvg(svg);
  if (!parseResult.ok) throw new Error(`Parse failed: ${parseResult.error.message}`);
  const sanitizeResult = sanitize(parseResult.value);
  if (!sanitizeResult.ok) throw new Error(`Sanitize failed: ${sanitizeResult.error.message}`);
  return sanitizeResult.value;
}

/**
 * Helper to find an element by tag name in the tree.
 */
function findElement(root: SvgElement, tagName: string): SvgElement | undefined {
  if (root.tagName === tagName) return root;
  for (const child of root.children) {
    const found = findElement(child, tagName);
    if (found) return found;
  }
  return undefined;
}

/**
 * Helper to check if an element exists anywhere in the tree.
 */
function hasElement(root: SvgElement, tagName: string): boolean {
  return findElement(root, tagName) !== undefined;
}

describe('sanitize', () => {
  it('strips <script> elements', () => {
    const svg = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <rect x="10" y="10" width="80" height="80" fill="blue"/>
      <script>alert('xss')</script>
    </svg>`;
    const result = parseAndSanitize(svg);
    expect(hasElement(result, 'script')).toBe(false);
    expect(hasElement(result, 'rect')).toBe(true);
  });

  it('strips on* event attributes', () => {
    const svg = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <rect x="10" y="10" width="80" height="80" fill="blue" onclick="alert('xss')" onmouseover="steal()"/>
    </svg>`;
    const result = parseAndSanitize(svg);
    const rect = findElement(result, 'rect')!;
    expect(rect).toBeDefined();
    expect(rect.attributes).not.toHaveProperty('onclick');
    expect(rect.attributes).not.toHaveProperty('onmouseover');
    expect(rect.attributes).toHaveProperty('fill', 'blue');
  });

  it('strips <foreignObject>', () => {
    const svg = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <foreignObject x="0" y="0" width="100" height="100">
        <div>HTML content</div>
      </foreignObject>
      <rect x="10" y="10" width="80" height="80" fill="red"/>
    </svg>`;
    const result = parseAndSanitize(svg);
    expect(hasElement(result, 'foreignObject')).toBe(false);
    expect(hasElement(result, 'rect')).toBe(true);
  });

  it('strips <iframe>', () => {
    const svg = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <iframe src="http://evil.com"/>
      <rect x="10" y="10" width="80" height="80" fill="red"/>
    </svg>`;
    const result = parseAndSanitize(svg);
    expect(hasElement(result, 'iframe')).toBe(false);
    expect(hasElement(result, 'rect')).toBe(true);
  });

  it('strips javascript: href values', () => {
    const svg = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <image href="javascript:alert('xss')" width="100" height="100"/>
    </svg>`;
    const result = parseAndSanitize(svg);
    const image = findElement(result, 'image');
    expect(image).toBeDefined();
    // The href should have been stripped
    expect(image!.attributes).not.toHaveProperty('href');
  });

  it('preserves allowed elements (rect, circle, path, etc.)', () => {
    const svg = `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
      <rect x="10" y="10" width="80" height="80" fill="blue"/>
      <circle cx="150" cy="50" r="30" fill="red"/>
      <path d="M 10 80 L 50 80" stroke="black"/>
      <ellipse cx="100" cy="150" rx="40" ry="20" fill="green"/>
      <line x1="0" y1="0" x2="100" y2="100" stroke="gray"/>
      <polygon points="50,50 100,100 0,100" fill="yellow"/>
      <polyline points="10,10 50,50 90,10" stroke="purple" fill="none"/>
    </svg>`;
    const result = parseAndSanitize(svg);
    expect(hasElement(result, 'rect')).toBe(true);
    expect(hasElement(result, 'circle')).toBe(true);
    expect(hasElement(result, 'path')).toBe(true);
    expect(hasElement(result, 'ellipse')).toBe(true);
    expect(hasElement(result, 'line')).toBe(true);
    expect(hasElement(result, 'polygon')).toBe(true);
    expect(hasElement(result, 'polyline')).toBe(true);
  });

  it('preserves internal xlink:href (e.g., #myId)', () => {
    const svg = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
      <defs>
        <symbol id="mySymbol">
          <rect x="0" y="0" width="50" height="50" fill="blue"/>
        </symbol>
      </defs>
      <use xlink:href="#mySymbol" x="25" y="25"/>
    </svg>`;
    const result = parseAndSanitize(svg);
    const use = findElement(result, 'use');
    expect(use).toBeDefined();
    expect(
      use!.attributes['xlink:href'] === '#mySymbol' || use!.attributes['href'] === '#mySymbol',
    ).toBe(true);
  });

  it('allows data:image/png in image href', () => {
    const dataUri =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const svg = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <image href="${dataUri}" width="100" height="100"/>
    </svg>`;
    const result = parseAndSanitize(svg);
    const image = findElement(result, 'image');
    expect(image).toBeDefined();
    expect(image!.attributes.href).toBe(dataUri);
  });

  it('rejects data:text/html in href', () => {
    const svg = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <image href="data:text/html,<script>alert('xss')</script>" width="100" height="100"/>
    </svg>`;
    const result = parseAndSanitize(svg);
    const image = findElement(result, 'image');
    expect(image).toBeDefined();
    expect(image!.attributes).not.toHaveProperty('href');
  });
});

describe('portable SVG resources', () => {
  it('keeps local paint servers, styles and motion', () => {
    const root = parseAndSanitize(
      '<svg><style>.a {fill:url(#shade)}</style><rect fill="url(#shade)" style="stroke:rgb(1,2,3)"><animate attributeName="opacity" values="0;1"/></rect></svg>',
    );
    expect(root.children[0].tagName).toBe('style');
    expect(root.children[1].attributes.fill).toBe('url(#shade)');
    expect(root.children[1].attributes.style).toBeDefined();
    expect(root.children[1].children[0].tagName).toBe('animate');
  });

  it('keeps labels and local references after decoding XML once', () => {
    const root = parseAndSanitize(
      '<svg><text aria-label="A &amp; B">A &amp; B &#x26; C</text><use href="&#35;symbol"/></svg>',
    );
    expect(root.children[0].textContent).toBe('A & B & C');
    expect(root.children[0].attributes['aria-label']).toBe('A & B');
    expect(root.children[1].attributes.href).toBe('#symbol');
  });

  it('omits event attributes and non-local references', () => {
    const root = parseAndSanitize(
      '<svg><image OnLoad="unused" href="https://example.invalid/p.png" /><use xlink:href="other.svg#mark"/><image href="DATA:image/svg+xml;base64,AAAA"/></svg>',
    );
    for (const child of root.children) expect(child.attributes).toEqual({});
  });

  it('omits non-local styles and presentation values', () => {
    const root = parseAndSanitize(
      '<svg><style>.a{fill:url(other.svg#paint)}</style><rect filter="url(other.svg#x)" style="fill:url(other.svg#x)" fill="red"/></svg>',
    );
    expect(root.children).toHaveLength(1);
    expect(root.children[0].attributes).toEqual({ fill: 'red' });
  });

  it('limits animated targets and values to the same drawing policy', () => {
    const root = parseAndSanitize(
      '<svg><set attributeName="href" to="#a"/><animate attributeName="style"/><animate attributeName="fill" values="red;url(other.svg#x)"/></svg>',
    );
    expect(root.children).toHaveLength(1);
    expect(root.children[0].attributes.values).toBeUndefined();
  });

  it('requires a document root and rejects document type declarations', () => {
    expect(sanitize({ tagName: 'g', nodeUid: 'a', attributes: {}, children: [] }).ok).toBe(false);
    expect(parseSvg('<!DOCTYPE svg><svg/>').ok).toBe(false);
  });
});
