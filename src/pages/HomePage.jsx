import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, RotateCcw, AlertCircle } from 'lucide-react';
import { DEFAULT_SHARED_STATE, broadcastSharedState } from '../utils/syncChannel';

const MODES = ['Education', 'Business', 'Story'];

export default function HomePage() {
  const navigate = useNavigate();
  const [selectedMode, setSelectedMode] = useState('Education');
  const [micDenied, setMicDenied] = useState(false);
  const [isRequesting, setIsRequesting] = useState(false);

  const startSession = (autoStartMic) => {
    const freshState = {
      ...DEFAULT_SHARED_STATE,
      mode: selectedMode,
      updatedAt: Date.now(),
    };
    broadcastSharedState(freshState);
    // Clear previous session log on new presentation
    try {
      sessionStorage.removeItem('wavis_ai_wav_logs');
    } catch {
      // ignore
    }
    navigate('/present', { state: { autoStartMic, mode: selectedMode } });
  };

  const handleEnableMicAndStart = async () => {
    setIsRequesting(true);
    setMicDenied(false);
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      }
      setIsRequesting(false);
      startSession(true);
    } catch {
      setIsRequesting(false);
      setMicDenied(true);
    }
  };

  return (
    <div className="min-h-screen w-full bg-white flex flex-col items-center justify-center px-6 py-12">
      <main className="w-full max-w-[720px] flex flex-col items-center text-center">
        {/* Title & Subtitle */}
        <h1 className="text-5xl sm:text-6xl font-bold tracking-tight text-[#0F172A]">
          Wavis AI
        </h1>
        <p className="mt-2.5 text-xl sm:text-2xl font-semibold text-[#0EA5E9]">
          Clarity in Every Class
        </p>
        <p className="mt-5 text-base sm:text-lg text-slate-600 max-w-xl leading-relaxed">
          Voice-first AI teaching companion. Just speak, and Wav brings your lesson to life with instant visuals.
        </p>

        {/* Mode Selector Segmented Pill */}
        <div
          role="tablist"
          aria-label="Presentation Mode"
          className="mt-9 inline-flex items-center p-1.5 rounded-full bg-slate-100 border border-slate-200/80"
        >
          {MODES.map((mode) => {
            const active = selectedMode === mode;
            return (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedMode(mode)}
                className={`px-6 py-2 rounded-full text-sm font-semibold transition-all duration-200 ${
                  active
                    ? 'bg-white text-[#0EA5E9] shadow-sm'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                {mode}
              </button>
            );
          })}
        </div>

        {/* Start Button: Centered 320x56 */}
        <button
          type="button"
          onClick={handleEnableMicAndStart}
          disabled={isRequesting}
          className="mt-9 w-[320px] h-[56px] rounded-[16px] bg-gradient-to-r from-[#38BDF8] via-[#0EA5E9] to-[#0284C7] text-white font-bold text-base shadow-[0_10px_28px_rgba(14,165,233,0.35)] hover:shadow-[0_14px_34px_rgba(14,165,233,0.45)] active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 disabled:opacity-75"
        >
          <Mic size={20} strokeWidth={2.4} />
          <span>{isRequesting ? 'Requesting Mic...' : 'Enable Mic & Start'}</span>
        </button>

        {/* Mic Permission Denied Recovery */}
        {micDenied && (
          <div className="mt-5 w-full max-w-md bg-[#E0F2FE]/60 border border-sky-200 rounded-2xl p-4 flex flex-col items-center gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <AlertCircle size={18} className="text-[#0EA5E9] shrink-0" />
              <span>Click Allow in address bar, then Retry Mic</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleEnableMicAndStart}
                className="px-4 py-2 rounded-xl bg-[#0EA5E9] text-white text-sm font-semibold hover:bg-sky-600 transition flex items-center gap-1.5 shadow-sm"
              >
                <RotateCcw size={14} />
                Retry Mic
              </button>
              <button
                type="button"
                onClick={() => startSession(false)}
                className="px-4 py-2 rounded-xl bg-white border border-sky-200 text-slate-700 text-sm font-medium hover:border-[#0EA5E9] transition"
              >
                Use Text Input
              </button>
            </div>
          </div>
        )}

        {/* Tiny Grey Footer Line */}
        <p className="mt-5 text-xs text-slate-400 tracking-wide">
          No login • Tamil + English • Free
        </p>
      </main>
    </div>
  );
}
