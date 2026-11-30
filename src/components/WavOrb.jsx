import React from 'react';
import { Sparkles } from 'lucide-react';

/**
 * Glowing sky-blue Wav orb with sparkle & wave motif.
 */
export default function WavOrb({ status = 'listening', size = 'md' }) {
  const dimensions = size === 'lg' ? 'w-24 h-24' : size === 'sm' ? 'w-11 h-11' : 'w-16 h-16';
  const iconSize = size === 'lg' ? 32 : size === 'sm' ? 18 : 24;

  const isWorking = status === 'working';
  const isPaused = status === 'paused' || status === 'off';

  return (
    <div className="relative inline-flex items-center justify-center">
      {!isPaused && (
        <span
          className={`absolute inset-0 rounded-full bg-sky-400/25 blur-md ${
            isWorking ? 'animate-ping' : 'animate-pulse'
          }`}
        />
      )}
      <div
        className={`${dimensions} relative rounded-full flex items-center justify-center transition-all duration-300 ${
          isPaused
            ? 'bg-slate-200 text-slate-500 shadow-inner'
            : 'bg-gradient-to-br from-sky-400 via-[#0EA5E9] to-blue-600 text-white animate-orb-pulse'
        }`}
      >
        <div className="flex flex-col items-center justify-center">
          <Sparkles size={iconSize} strokeWidth={2.2} className={isWorking ? 'animate-spin' : ''} />
        </div>
        {/* Subtle inner specular shine */}
        <span className="pointer-events-none absolute top-1.5 left-2.5 w-1/3 h-1/4 rounded-full bg-white/35 blur-[1px]" />
      </div>
    </div>
  );
}
