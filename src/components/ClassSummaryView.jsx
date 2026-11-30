import React, { useMemo, useState } from 'react';
import {
  Download,
  CheckCircle2,
  XCircle,
  BookOpen,
  RotateCcw,
  ArrowLeft,
  Sparkles,
} from 'lucide-react';
import {
  generateFiveKeyPoints,
  generateFiveQuizQuestions,
  downloadClassSummaryPDF,
} from '../engine/summaryAndQuiz';

export default function ClassSummaryView({
  state,
  onBackToClass,
  onStartNewClass,
}) {
  const { history, mainTopic, mode } = state;

  const keyPoints = useMemo(
    () => generateFiveKeyPoints(history, mainTopic),
    [history, mainTopic]
  );

  const quizQuestions = useMemo(
    () => generateFiveQuizQuestions(history, mainTopic),
    [history, mainTopic]
  );

  const [selectedAnswers, setSelectedAnswers] = useState({});

  const handleSelectOption = (qId, option) => {
    setSelectedAnswers((prev) => ({ ...prev, [qId]: option }));
  };

  const handleDownloadPDF = () => {
    downloadClassSummaryPDF({
      mainTopic,
      mode,
      history,
      keyPoints,
      quizQuestions,
    });
  };

  const score = quizQuestions.filter(
    (q) => selectedAnswers[q.id] === q.answer
  ).length;
  const answeredCount = Object.keys(selectedAnswers).length;

  return (
    <div className="min-h-screen bg-[#F8FCFF] text-[#0F172A] py-8 px-4 sm:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header */}
        <div className="bg-white rounded-3xl border border-sky-100 shadow-sm p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E0F2FE] text-[#0EA5E9] text-xs font-bold mb-2">
              <Sparkles size={13} />
              Class Summary • {mode}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
              {mainTopic ? `${mainTopic} — Session Recap` : 'Lesson Summary'}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {history.length} visual{history.length === 1 ? '' : 's'} covered • 5 key points • 5 quiz questions
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onBackToClass}
              className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-[#0EA5E9] transition flex items-center gap-1.5"
            >
              <ArrowLeft size={16} />
              Back to Class
            </button>
            <button
              type="button"
              onClick={handleDownloadPDF}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#0284C7] text-white text-sm font-bold shadow-md hover:shadow-lg transition flex items-center gap-2"
            >
              <Download size={16} />
              Download PDF
            </button>
            <button
              type="button"
              onClick={onStartNewClass}
              className="px-4 py-2.5 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-slate-800 transition flex items-center gap-1.5"
            >
              <RotateCcw size={15} />
              New Class
            </button>
          </div>
        </div>

        {/* All Visuals Covered */}
        <section className="bg-white rounded-3xl border border-sky-100 shadow-sm p-6 sm:p-8">
          <h2 className="text-lg font-bold text-[#0F172A] mb-4">
            All Visuals Covered ({history.length})
          </h2>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">
              No visuals were generated yet in this session.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {history.map((item, idx) => (
                <div
                  key={item.id || idx}
                  className="rounded-2xl border border-sky-100 bg-[#F8FCFF] overflow-hidden flex flex-col"
                >
                  <div className="h-36 bg-white flex items-center justify-center border-b border-sky-100 overflow-hidden">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-full h-full object-contain p-2"
                      />
                    ) : (
                      <BookOpen size={28} className="text-[#0EA5E9]" />
                    )}
                  </div>
                  <div className="p-4 flex-1 flex flex-col">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#0EA5E9]">
                      #{idx + 1} • {item.mainTopic}
                    </span>
                    <h3 className="text-sm font-bold text-[#0F172A] mt-0.5">
                      {item.subTopic}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">
                      {item.bullets?.[0] || item.title}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 5 Key Points */}
        <section className="bg-white rounded-3xl border border-sky-100 shadow-sm p-6 sm:p-8">
          <h2 className="text-lg font-bold text-[#0F172A] mb-4">5 Key Points</h2>
          <div className="space-y-3">
            {keyPoints.map((point, idx) => (
              <div
                key={idx}
                className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F8FCFF] border border-sky-100"
              >
                <span className="w-6 h-6 rounded-full bg-[#0EA5E9] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <p className="text-sm text-[#0F172A] leading-relaxed">{point}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 5 Quiz Questions */}
        <section className="bg-white rounded-3xl border border-sky-100 shadow-sm p-6 sm:p-8">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-bold text-[#0F172A]">5 Quiz Questions</h2>
            {answeredCount > 0 && (
              <span className="text-xs font-bold bg-[#E0F2FE] text-[#0EA5E9] px-3 py-1 rounded-full">
                Score: {score} / {quizQuestions.length}
              </span>
            )}
          </div>
          <div className="space-y-6">
            {quizQuestions.map((q, qIdx) => {
              const chosen = selectedAnswers[q.id];
              return (
                <div key={q.id} className="p-4 rounded-2xl border border-sky-100 bg-[#F8FCFF]/60">
                  <p className="text-sm font-bold text-[#0F172A] mb-3">
                    Q{qIdx + 1}. {q.question}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, oIdx) => {
                      const isChosen = chosen === opt;
                      const isCorrect = opt === q.answer;
                      let style = 'bg-white border-sky-100 text-[#0F172A] hover:border-[#0EA5E9]';
                      if (chosen) {
                        if (isCorrect) {
                          style = 'bg-emerald-50 border-emerald-500 text-emerald-900';
                        } else if (isChosen) {
                          style = 'bg-rose-50 border-rose-400 text-rose-900';
                        } else {
                          style = 'bg-white border-slate-100 text-slate-400';
                        }
                      }
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() => handleSelectOption(q.id, opt)}
                          className={`px-4 py-2.5 rounded-xl border text-left text-xs sm:text-sm font-medium transition flex items-center justify-between gap-2 ${style}`}
                        >
                          <span>{opt}</span>
                          {chosen && isCorrect && (
                            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                          )}
                          {chosen && isChosen && !isCorrect && (
                            <XCircle size={16} className="text-rose-500 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {chosen && (
                    <p className="text-xs text-[#0EA5E9] font-medium mt-2.5">
                      Explanation: {q.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
