import { parse, walk } from 'css-tree';

// Only local paint servers and filters are part of a self-contained SVG.
export const fragment = /^#[a-z0-9_.:-]+$/i;
const functions = new Set([
  'rgb',
  'rgba',
  'hsl',
  'hsla',
  'hwb',
  'lab',
  'lch',
  'oklab',
  'oklch',
  'color',
  'calc',
  'min',
  'max',
  'clamp',
  'matrix',
  'matrix3d',
  'translate',
  'translatex',
  'translatey',
  'translate3d',
  'scale',
  'scalex',
  'scaley',
  'scale3d',
  'rotate',
  'rotatex',
  'rotatey',
  'rotatez',
  'skew',
  'skewx',
  'skewy',
  'cubic-bezier',
  'steps',
  'blur',
  'brightness',
  'contrast',
  'drop-shadow',
  'grayscale',
  'hue-rotate',
  'invert',
  'opacity',
  'saturate',
  'sepia',
]);

export function safeCss(
  source: string,
  context: 'stylesheet' | 'declarationList' | 'value',
): boolean {
  // Reject escaped identifiers and recovery syntax instead of guessing the
  // interpretation a browser will choose for malformed CSS.
  if (/[\\<>]/.test(source) || source.includes('/*')) return false;
  try {
    const tree = parse(source, {
      context,
      onParseError(error) {
        throw error;
      },
    });
    let safe = true;
    walk(tree, (node) => {
      switch (node.type) {
        case 'Raw':
          safe = false;
          break;
        case 'Url':
          if (!fragment.test(node.value)) safe = false;
          break;
        case 'Function':
          if (!functions.has(node.name.toLowerCase())) safe = false;
          break;
        case 'Atrule':
          if (!['keyframes', 'media'].includes(node.name.toLowerCase())) safe = false;
          break;
        case 'Declaration':
          if (node.property.startsWith('--')) safe = false;
          break;
      }
    });
    return safe;
  } catch {
    return false;
  }
}
