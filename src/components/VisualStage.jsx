import React, { useEffect, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import {
  BookOpen,
  Sparkles,
  Layers,
  CheckCircle2,
  Clock,
  HelpCircle,
  Lightbulb,
  Target,
  Activity,
} from 'lucide-react';
import { localizeBulletForTamil } from '../utils/languageAndPhonetics';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

function FallbackTemplateCard({ visual, compact = false }) {
  const bullets = visual?.bullets || [];
  return (
    <div className="w-full h-full flex flex-col justify-center items-center p-6 md:p-8 bg-gradient-to-br from-white via-[#F8FCFF] to-[#E0F2FE]/60 rounded-2xl border border-sky-100">
      <div className="w-16 h-16 rounded-2xl bg-[#E0F2FE] text-[#0EA5E9] flex items-center justify-center mb-4 shadow-sm">
        <BookOpen size={30} strokeWidth={2} />
      </div>
      <h3 className={`${compact ? 'text-lg' : 'text-2xl md:text-3xl'} font-bold text-[#0F172A] text-center mb-1`}>
        {visual?.title || visual?.mainTopic || 'Concept Visual'}
      </h3>
      {visual?.subtitle && (
        <p className="text-xs md:text-sm text-[#0EA5E9] font-medium mb-4 text-center">{visual.subtitle}</p>
      )}
      <div className="w-full max-w-xl space-y-2.5">
        {bullets.slice(0, 3).map((b, i) => (
          <div
            key={i}
            className="flex items-start gap-2.5 bg-white/90 border border-sky-100 rounded-xl px-4 py-2.5 shadow-sm"
          >
            <span className="mt-0.5 w-5 h-5 rounded-full bg-[#0EA5E9] text-white text-xs font-bold flex items-center justify-center shrink-0">
              {i + 1}
            </span>
            <p className="text-xs md:text-sm text-slate-700 leading-relaxed">{b}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function ChartVisual({ visual }) {
  const chartInfo = visual?.chartData || {
    labels: ['Part 1', 'Part 2', 'Part 3', 'Part 4'],
    values: [30, 60, 80, 95],
    unit: '%',
    title: visual?.title || 'Topic Metrics',
  };

  const data = {
    labels: chartInfo.labels,
    datasets: [
      {
        label: chartInfo.unit || 'Value',
        data: chartInfo.values,
        backgroundColor: [
          'rgba(14, 165, 233, 0.85)',
          'rgba(56, 189, 248, 0.85)',
          'rgba(2, 132, 199, 0.85)',
          'rgba(125, 211, 252, 0.9)',
          'rgba(15, 23, 42, 0.78)',
        ],
        borderRadius: 10,
        borderSkipped: false,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      title: {
        display: true,
        text: chartInfo.title,
        color: '#0F172A',
        font: { size: 15, weight: 'bold' },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: '#E0F2FE' },
        ticks: { color: '#475569' },
      },
      x: {
        grid: { display: false },
        ticks: { color: '#0F172A', font: { weight: '600' } },
      },
    },
  };

  return (
    <div className="w-full h-full min-h-[260px] flex flex-col justify-center p-5 bg-white rounded-2xl border border-sky-100">
      <div className="flex-1 min-h-[220px]">
        <Bar data={data} options={options} />
      </div>
    </div>
  );
}

function TimelineVisual({ visual }) {
  const events = visual?.timelineData || [];
  return (
    <div className="w-full h-full flex flex-col justify-center p-6 bg-gradient-to-br from-white to-[#E0F2FE]/45 rounded-2xl border border-sky-100 overflow-y-auto wavis-scroll">
      <div className="flex items-center gap-2 mb-4">
        <Clock size={18} className="text-[#0EA5E9]" />
        <h3 className="text-lg font-bold text-[#0F172A]">
          {visual?.title} — Timeline
        </h3>
      </div>
      <div className="relative pl-6 border-l-2 border-sky-300 space-y-4">
        {events.map((ev, idx) => (
          <div key={idx} className="relative">
            <span className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-[#0EA5E9] border-2 border-white shadow" />
            <div className="bg-white rounded-xl p-3 border border-sky-100 shadow-sm">
              <span className="inline-block text-xs font-bold text-[#0EA5E9] bg-[#E0F2FE] px-2.5 py-0.5 rounded-full mb-1">
                {ev.year}
              </span>
              <p className="text-sm text-slate-700 leading-snug">{ev.event}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProcessAnimationVisual({ visual, animationState, animationKey }) {
  const [imgFailed, setImgFailed] = useState(false);
  const steps = visual?.steps || [];
  const animClass =
    animationState === 'paused'
      ? 'anim-paused'
      : animationState === 'slow'
      ? 'anim-slow'
      : '';

  useEffect(() => {
    setImgFailed(false);
  }, [visual?.imageUrl]);

  return (
    <div
      key={animationKey}
      className={`w-full h-full flex flex-col justify-between p-5 bg-gradient-to-br from-white via-[#F0F9FF] to-[#E0F2FE]/60 rounded-2xl border border-sky-100 ${animClass}`}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Activity size={18} className="text-[#0EA5E9] animate-pulse" />
          <span className="text-sm font-bold text-[#0F172A]">
            {visual?.title} — Process Flow
          </span>
        </div>
        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#E0F2FE] text-[#0EA5E9]">
          {animationState === 'paused' ? 'Paused' : animationState === 'slow' ? 'Slow Motion' : 'Animated'}
        </span>
      </div>

      {/* Central Visual + Animated Process Nodes */}
      <div className="flex-1 flex flex-col md:flex-row items-center gap-4 min-h-0">
        {visual?.imageUrl && !imgFailed && (
          <div className="w-full md:w-2/5 h-44 md:h-full max-h-[240px] rounded-xl overflow-hidden bg-white border border-sky-100 shadow-sm flex items-center justify-center animate-float-slow">
            <img
              src={visual.imageUrl}
              alt={visual.title}
              onError={() => setImgFailed(true)}
              className="w-full h-full object-contain p-2"
            />
          </div>
        )}

        <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {steps.slice(0, 4).map((s, idx) => (
            <div
              key={s.step}
              className="relative bg-white/95 rounded-xl p-3 border border-sky-100 shadow-sm animate-float-slow"
              style={{ animationDelay: `${idx * 0.45}s` }}
            >
              <div className="flex items-center gap-2 mb-1">
                <span className="w-6 h-6 rounded-full bg-gradient-to-br from-sky-400 to-[#0EA5E9] text-white text-xs font-bold flex items-center justify-center">
                  {s.step}
                </span>
                <span className="text-xs font-bold text-[#0F172A] truncate">{s.title}</span>
              </div>
              <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">{s.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Animated Energy Flow Bar */}
      <div className="mt-3 pt-2">
        <svg className="w-full h-4" viewBox="0 0 400 16" preserveAspectRatio="none">
          <line x1="8" y1="8" x2="392" y2="8" stroke="#BAE6FD" strokeWidth="3" strokeLinecap="round" />
          <line
            x1="8"
            y1="8"
            x2="392"
            y2="8"
            stroke="#0EA5E9"
            strokeWidth="3"
            strokeLinecap="round"
            className="svg-flow-line"
          />
        </svg>
      </div>
    </div>
  );
}

function ImageOrDiagramVisual({ visual, compact = false }) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [visual?.imageUrl]);

  if (!visual?.imageUrl || imgError) {
    return <FallbackTemplateCard visual={visual} compact={compact} />;
  }

  return (
    <div className="relative w-full h-full flex items-center justify-center bg-gradient-to-b from-white to-[#F0F9FF]/60 rounded-2xl overflow-hidden border border-sky-100">
      <img
        src={visual.imageUrl}
        alt={visual.title || visual.mainTopic}
        onError={() => setImgError(true)}
        className="max-w-full max-h-full object-contain p-3 transition-transform duration-500"
      />
      {visual.format === 'diagram' && (
        <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-sm border border-sky-200 px-3 py-1 rounded-full text-xs font-semibold text-[#0EA5E9] flex items-center gap-1.5 shadow-sm">
          <Layers size={13} />
          Diagram View
        </div>
      )}
    </div>
  );
}

export default function VisualStage({ state, isProjector = false }) {
  const {
    currentVisual,
    previousVisual,
    isLoadingVisual,
    explainMode,
    compareMode,
    focusMode,
    stepMode,
    currentStep,
    zoomLevel,
    highlightActive,
    highlightLabel,
    animationState,
    animationKey,
    overlayCard,
    language,
    mainTopic,
    subTopic,
  } = state;

  const [fadeKey, setFadeKey] = useState(0);
  const [visible, setVisible] = useState(true);
  const [quizAnswer, setQuizAnswer] = useState(null);

  // Smooth 0.5s fade transition on visual change
  useEffect(() => {
    if (!currentVisual?.id) return;
    setVisible(false);
    const t = setTimeout(() => {
      setFadeKey((k) => k + 1);
      setVisible(true);
    }, 180);
    return () => clearTimeout(t);
  }, [currentVisual?.id, currentVisual?.format]);

  useEffect(() => {
    setQuizAnswer(null);
  }, [overlayCard]);

  if (isLoadingVisual && !currentVisual) {
    return (
      <div className="w-full h-full min-h-[320px] flex flex-col items-center justify-center bg-gradient-to-br from-white to-[#E0F2FE]/50 rounded-2xl border border-sky-100 p-8">
        <div className="w-16 h-16 rounded-full bg-[#E0F2FE] flex items-center justify-center mb-4 animate-pulse">
          <Sparkles className="text-[#0EA5E9] animate-spin" size={28} />
        </div>
        <p className="text-lg font-semibold text-[#0F172A]">Wav is imagining...</p>
        <p className="text-sm text-slate-500 mt-1">
          Preparing visual for {mainTopic || 'your lesson'}
        </p>
      </div>
    );
  }

  if (!currentVisual) {
    return (
      <div className="w-full h-full min-h-[320px] flex flex-col items-center justify-center bg-gradient-to-br from-white to-[#E0F2FE]/40 rounded-2xl border border-dashed border-sky-200 p-8 text-center">
        <div className="w-16 h-16 rounded-2xl bg-[#E0F2FE] text-[#0EA5E9] flex items-center justify-center mb-4 animate-float-slow">
          <Sparkles size={28} />
        </div>
        <h3 className="text-xl font-bold text-[#0F172A]">
          {isProjector ? 'Wavis AI Projector Ready' : 'Speak a topic to begin'}
        </h3>
        <p className="text-sm text-slate-500 max-w-md mt-2">
          {isProjector
            ? 'Visuals will appear here automatically as the teacher speaks.'
            : 'Say something like "Robots are used in cleaning" or "Photosynthesis happens in leaves", or type below.'}
        </p>
      </div>
    );
  }

  const renderCoreVisual = (vis, compact = false) => {
    if (!vis) return null;
    if (vis.format === 'chart') return <ChartVisual visual={vis} />;
    if (vis.format === 'timeline') return <TimelineVisual visual={vis} />;
    if (vis.format === 'animation') {
      return (
        <ProcessAnimationVisual
          visual={vis}
          animationState={animationState}
          animationKey={animationKey}
        />
      );
    }
    return <ImageOrDiagramVisual visual={vis} compact={compact} />;
  };

  // Overlay cards (Doubt / Example / 3 Key Points / Quick Quiz / Help)
  const renderOverlayCard = () => {
    if (!overlayCard) return null;
    return (
      <div className="absolute inset-0 z-30 bg-white/95 backdrop-blur-md rounded-2xl border-2 border-[#0EA5E9] p-6 flex flex-col justify-center overflow-y-auto wavis-scroll shadow-xl">
        <div className="flex items-center gap-2 text-[#0EA5E9] text-xs font-bold uppercase tracking-wider mb-2">
          {overlayCard.type === 'doubt' && <HelpCircle size={16} />}
          {overlayCard.type === 'example' && <Lightbulb size={16} />}
          {overlayCard.type === 'keypoints' && <Target size={16} />}
          {overlayCard.type === 'quiz' && <CheckCircle2 size={16} />}
          <span>Wav Assistant • {overlayCard.type}</span>
        </div>
        <h3 className="text-xl md:text-2xl font-bold text-[#0F172A] mb-4">{overlayCard.title}</h3>

        {overlayCard.bullets && (
          <ul className="space-y-2.5 max-w-2xl">
            {overlayCard.bullets.map((b, i) => (
              <li
                key={i}
                className="flex items-start gap-3 bg-[#F8FCFF] border border-sky-100 rounded-xl p-3 text-sm text-slate-700"
              >
                <span className="w-5 h-5 rounded-full bg-[#0EA5E9] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {i + 1}
                </span>
                <span>{localizeBulletForTamil(b, i, language)}</span>
              </li>
            ))}
          </ul>
        )}

        {overlayCard.quizItem && (
          <div className="space-y-3 max-w-xl">
            <p className="text-base font-medium text-[#0F172A]">{overlayCard.quizItem.question}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {overlayCard.quizItem.options.map((opt, idx) => {
                const selected = quizAnswer === opt;
                const isCorrect = opt === overlayCard.quizItem.answer;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setQuizAnswer(opt)}
                    className={`text-left px-4 py-2.5 rounded-xl border text-sm font-medium transition ${
                      selected
                        ? isCorrect
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                          : 'bg-rose-50 border-rose-400 text-rose-800'
                        : 'bg-white border-sky-200 hover:border-[#0EA5E9] text-[#0F172A]'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
            {quizAnswer && (
              <p className="text-xs font-medium text-[#0EA5E9]">
                {quizAnswer === overlayCard.quizItem.answer
                  ? `Correct! ${overlayCard.quizItem.explanation}`
                  : `Correct Answer: ${overlayCard.quizItem.answer}`}
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`relative w-full h-full rounded-2xl transition-all duration-500 ${
        focusMode
          ? 'ring-4 ring-[#0EA5E9] shadow-[0_0_50px_rgba(14,165,233,0.45)] bg-white z-20'
          : ''
      }`}
    >
      {/* Dimmed backdrop when Focus Mode active */}
      {focusMode && (
        <div className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-[2px] pointer-events-none z-10 transition-opacity duration-300" />
      )}

      <div
        key={fadeKey}
        className={`relative z-20 w-full h-full transition-opacity duration-500 ${
          visible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {/* Loading Ribbon when updating */}
        {isLoadingVisual && (
          <div className="absolute top-3 right-3 z-40 bg-white/95 border border-sky-200 text-[#0EA5E9] px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-2 shadow-sm">
            <Sparkles size={14} className="animate-spin" />
            Wav is imagining...
          </div>
        )}

        {/* Compare 50/50 Split */}
        {compareMode && previousVisual ? (
          <div className="w-full h-full grid grid-cols-2 gap-3 p-2 bg-white rounded-2xl border border-sky-100">
            <div className="flex flex-col h-full min-h-0">
              <div className="text-xs font-bold text-slate-500 px-2 py-1 flex items-center justify-between">
                <span>Previous: {previousVisual.subTopic || previousVisual.mainTopic}</span>
                <span className="bg-slate-100 px-2 py-0.5 rounded-full">Before</span>
              </div>
              <div className="flex-1 min-h-0">{renderCoreVisual(previousVisual, true)}</div>
            </div>
            <div className="flex flex-col h-full min-h-0">
              <div className="text-xs font-bold text-[#0EA5E9] px-2 py-1 flex items-center justify-between">
                <span>Current: {currentVisual.subTopic || currentVisual.mainTopic}</span>
                <span className="bg-[#E0F2FE] px-2 py-0.5 rounded-full">Now</span>
              </div>
              <div className="flex-1 min-h-0">{renderCoreVisual(currentVisual, true)}</div>
            </div>
          </div>
        ) : explainMode ? (
          /* Explain Mode: 70% Visual Left + 30% Bullets Right */
          <div className="w-full h-full flex flex-col md:flex-row gap-3">
            <div className="w-full md:w-[70%] h-64 md:h-full overflow-hidden rounded-2xl">
              <div
                className="w-full h-full transition-transform duration-500 origin-center"
                style={{ transform: `scale(${zoomLevel})` }}
              >
                {renderCoreVisual(currentVisual)}
              </div>
            </div>
            <div className="w-full md:w-[30%] bg-[#F8FCFF] border border-sky-100 rounded-2xl p-4 flex flex-col justify-center overflow-y-auto wavis-scroll">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#0EA5E9] mb-1">
                Wav Explanation
              </span>
              <h4 className="text-base font-bold text-[#0F172A] mb-3">{currentVisual.title}</h4>
              <ul className="space-y-2.5">
                {currentVisual.bullets?.slice(0, 3).map((b, idx) => (
                  <li key={idx} className="text-xs md:text-sm text-slate-700 leading-relaxed flex gap-2">
                    <span className="w-4 h-4 rounded-full bg-[#0EA5E9] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-1">
                      {idx + 1}
                    </span>
                    <span>{localizeBulletForTamil(b, idx, language)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : stepMode ? (
          /* Step-by-Step Mode: 4 Steps with Step X of 4 */
          <div className="w-full h-full flex flex-col bg-white rounded-2xl border border-sky-100 p-4 gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0EA5E9]">
                Step-by-Step Breakdown
              </span>
              <span className="text-xs font-bold bg-[#E0F2FE] text-[#0EA5E9] px-3 py-1 rounded-full">
                Step {currentStep} of 4
              </span>
            </div>
            <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3 min-h-0">
              <div className="h-44 md:h-full overflow-hidden rounded-xl">
                {renderCoreVisual(currentVisual, true)}
              </div>
              <div className="flex flex-col justify-center gap-2 overflow-y-auto wavis-scroll">
                {(currentVisual.steps || []).slice(0, 4).map((s) => {
                  const active = s.step === currentStep;
                  return (
                    <div
                      key={s.step}
                      className={`p-3 rounded-xl border transition-all ${
                        active
                          ? 'bg-[#E0F2FE]/70 border-[#0EA5E9] shadow-sm scale-[1.01]'
                          : 'bg-slate-50/70 border-slate-100 opacity-65'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-0.5">
                        <span
                          className={`w-5 h-5 rounded-full text-xs font-bold flex items-center justify-center ${
                            active ? 'bg-[#0EA5E9] text-white' : 'bg-slate-300 text-white'
                          }`}
                        >
                          {s.step}
                        </span>
                        <span className="text-xs font-bold text-[#0F172A]">{s.title}</span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed pl-7">{s.detail}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Standard Centered Visual with Zoom & Highlight */
          <div className="relative w-full h-full overflow-hidden rounded-2xl">
            <div
              className="w-full h-full transition-transform duration-500 origin-center"
              style={{ transform: `scale(${zoomLevel})` }}
            >
              {renderCoreVisual(currentVisual)}
            </div>

            {highlightActive && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-20">
                <div className="w-48 h-48 md:w-64 md:h-64 rounded-full border-4 border-[#0EA5E9] shadow-[0_0_36px_rgba(14,165,233,0.6)] animate-highlight-ring flex items-end justify-center pb-3">
                  <span className="bg-[#0EA5E9] text-white text-xs font-bold px-3 py-1 rounded-full shadow">
                    {highlightLabel || subTopic || mainTopic}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {renderOverlayCard()}
      </div>
    </div>
  );
}
