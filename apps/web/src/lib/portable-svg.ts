import { parseSvg, sanitize, serializeSvg } from '@svg-spawn/svg-pipeline';

/** Apply the same policy to submitted files and previously stored results. */
export function portableSvg(source: string): string | null {
  const parsed = parseSvg(source);
  if (!parsed.ok) return null;
  const cleaned = sanitize(parsed.value);
  return cleaned.ok ? serializeSvg(cleaned.value) : null;
}
