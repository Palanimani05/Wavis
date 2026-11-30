import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import VisualStage from '../components/VisualStage';
import {
  loadSharedState,
  subscribeSharedState,
} from '../utils/syncChannel';

/**
 * PROJECTOR VIEW (/view)
 * Full screen visuals ONLY. NO buttons, NO toolbar, NO mic, NO cursor.
 * Clean white + light sky blue watercolor background.
 * Tiny pill bottom center: "Visualizing: [Main Topic] - [Sub-topic] | by Wav"
 * On Wav command: tiny toast 2 sec "Wav: [Action]..." then back.
 */
export default function ProjectorPage() {
  const [state, setState] = useState(() => loadSharedState());
  const [visibleToast, setVisibleToast] = useState(null);

  useEffect(() => {
    const unsub = subscribeSharedState((incoming) => {
      setState(incoming);
    });
    return unsub;
  }, []);

  // Show tiny 2-second toast whenever projectorToast updates
  useEffect(() => {
    if (!state.projectorToast?.text) return;
    setVisibleToast(state.projectorToast.text);
    const timer = setTimeout(() => {
      setVisibleToast(null);
    }, 2000);
    return () => clearTimeout(timer);
  }, [state.projectorToast?.id]);

  const mainLabel = state.mainTopic || 'Ready';
  const subLabel = state.subTopic || 'Awaiting Topic';

  return (
    <div className="h-screen w-screen overflow-hidden projector-watercolor cursor-none select-none flex flex-col items-center justify-center p-6 md:p-10 relative">
      {/* Tiny 2-second Wav Command Toast */}
      {visibleToast && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 bg-[#0F172A]/90 text-white px-4 py-2 rounded-full text-xs font-semibold shadow-lg flex items-center gap-2 backdrop-blur-md">
          <Sparkles size={13} className="text-[#38BDF8]" />
          <span>{visibleToast}</span>
        </div>
      )}

      {/* Large Centered Visual */}
      <div className="w-full max-w-6xl h-[82vh] flex items-center justify-center">
        <VisualStage state={state} isProjector={true} />
      </div>

      {/* Tiny Pill Bottom Center */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-white/85 backdrop-blur-md border border-sky-200/80 shadow-sm px-4 py-1.5 rounded-full text-xs font-medium text-[#0F172A] flex items-center gap-1.5">
        <span className="w-2 h-2 rounded-full bg-[#0EA5E9]" />
        <span>
          Visualizing: <strong className="font-semibold">{mainLabel}</strong> - {subLabel} | by Wav
        </span>
      </div>
    </div>
  );
}
