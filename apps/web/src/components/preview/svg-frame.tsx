'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { portableSvg } from '@/lib/portable-svg';

interface SvgFrameProps {
  source: string;
  playing?: boolean;
  speed?: number;
  height?: number;
}

// Keep document styles and fragment IDs local to each preview, including
// previews of older stored results and uploads awaiting server processing.
function previewDocument(source: string): string | null {
  const svg = portableSvg(source);
  if (!svg) return null;
  return [
    '<!doctype html><html><head>',
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'\">",
    '<style>html,body{margin:0;height:100%;overflow:hidden}body{display:grid;place-items:center}body>svg{max-width:100%;max-height:100%}</style>',
    '</head><body>',
    svg,
    '</body></html>',
  ].join('');
}

export function SvgFrame({ source, playing = true, speed = 1, height = 200 }: SvgFrameProps) {
  const ref = useRef<HTMLIFrameElement>(null);
  const srcDoc = useMemo(() => previewDocument(source), [source]);
  const syncPlayback = useCallback(() => {
    const doc = ref.current?.contentDocument;
    if (!doc) return;
    for (const animation of doc.getAnimations?.() ?? []) {
      animation.playbackRate = speed;
      if (playing) animation.play();
      else animation.pause();
    }
    const svg = doc.querySelector('svg');
    if (playing) svg?.unpauseAnimations?.();
    else svg?.pauseAnimations?.();
  }, [playing, speed]);
  useEffect(syncPlayback, [syncPlayback, srcDoc]);

  if (!srcDoc) return <span role="status">Preview unavailable</span>;
  return (
    <iframe
      title="SVG preview"
      ref={ref}
      tabIndex={-1}
      sandbox="allow-same-origin"
      referrerPolicy="no-referrer"
      style={{ width: '100%', height, maxHeight: '100%', border: 0, pointerEvents: 'none' }}
      srcDoc={srcDoc}
      onLoad={syncPlayback}
    />
  );
}
