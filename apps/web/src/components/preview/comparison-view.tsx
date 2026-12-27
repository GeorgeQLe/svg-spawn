'use client';

import { SvgFrame } from '@/components/preview/svg-frame';

interface ComparisonViewProps {
  originalSvg: string;
  animatedSvg: string;
}

export function ComparisonView({ originalSvg, animatedSvg }: ComparisonViewProps) {
  return (
    <div className="grid grid-cols-2 gap-4 w-full">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium text-gray-400 text-center">Original</h3>
        <div
          className="flex items-center justify-center overflow-hidden rounded-xl border border-gray-700 bg-white p-4"
        >
          <SvgFrame source={originalSvg} height={256} />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium text-gray-400 text-center">Animated</h3>
        <div
          className="flex items-center justify-center overflow-hidden rounded-xl border border-gray-700 bg-white p-4"
        >
          <SvgFrame source={animatedSvg} height={256} />
        </div>
      </div>
    </div>
  );
}
