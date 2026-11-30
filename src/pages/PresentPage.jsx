import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Mic,
  MicOff,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
  Focus,
  ListOrdered,
  Image as ImageIcon,
  FileCheck2,
  History,
  ExternalLink,
  Check,
  AlertCircle,
  RotateCcw,
  Send,
  X,
  User,
} from 'lucide-react';
import WavOrb from '../components/WavOrb';
import VisualStage from '../components/VisualStage';
import ClassSummaryView from '../components/ClassSummaryView';
import { useSpeechEngine } from '../hooks/useSpeechEngine';
import { analyzeSentence } from '../engine/topicEngine';
import {
  fetchVisualForTopic,
  tryFetchPollinationsImage,
  getRemainingPollinationsWaitMs,
} from '../engine/visualFetcher';
import { parseWavCommand } from '../engine/commandRouter';
import { generateFiveQuizQuestions } from '../engine/summaryAndQuiz';
import { formatLanguageLabel } from '../utils/languageAndPhonetics';
import {
  DEFAULT_SHARED_STATE,
  loadSharedState,
  broadcastSharedState,
} from '../utils/syncChannel';

const TOPIC_LOCK_MS = 10000;

function formatTimeNow() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function renderHighlightedTranscript(text, highlightTerms = []) {
  if (!text) return null;
  if (!highlightTerms || highlightTerms.length === 0) return <span>{text}</span>;

  const escaped = highlightTerms
    .filter((t) => t && t.length > 2)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (escaped.length === 0) return <span>{text}</span>;

  const regex = new RegExp(`\\b(${escaped.join('|')})\\b`, 'gi');
  const parts = text.split(regex);
  const lowerSet = new Set(highlightTerms.map((t) => t.toLowerCase()));

  return (
    <span>
      {parts.map((part, idx) =>
        lowerSet.has(part.toLowerCase()) ? (
          <mark
            key={idx}
            className="bg-[#E0F2FE] text-[#0284C7] font-semibold px-1.5 py-0.5 rounded-md mx-0.5"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        )
      )}
    </span>
  );
}

export default function PresentPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const [sharedState, setSharedState] = useState(() => {
    const loaded = loadSharedState();
    const routeMode = location.state?.mode;
    return routeMode ? { ...loaded, mode: routeMode } : loaded;
  });

  const [wavLogs, setWavLogs] = useState([]);
  const [wavStatus, setWavStatus] = useState('Ready'); // Listening... | Working... | Ready | Paused
  const [liveTranscript, setLiveTranscript] = useState('');
  const [highlightTerms, setHighlightTerms] = useState([]);
  const [manualInput, setManualInput] = useState('');
  const [lowConfCandidate, setLowConfCandidate] = useState(null);
  const [showFullHistoryModal, setShowFullHistoryModal] = useState(false);
  const [wavCallOpen, setWavCallOpen] = useState(false);
  const [wavCallSeconds, setWavCallSeconds] = useState(5);

  const stateRef = useRef(sharedState);
  stateRef.current = sharedState;

  const lastVisualChangeAtRef = useRef(0);
  const logContainerRef = useRef(null);
  const pollinationsRetryTimerRef = useRef(null);
  const wavCallModeRef = useRef(false);
  wavCallModeRef.current = wavCallOpen;

  // Broadcast every state change to Projector (/view)
  const updateSharedState = useCallback((updater) => {
    setSharedState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
      broadcastSharedState(next);
      return next;
    });
  }, []);

  // Auto-scroll "Wav is saying..." log box
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [wavLogs]);

  // Append a 3-line Wav interaction log (Line 1: You said, Line 2: Doing..., Line 3: Done.)
  const pushWavLog = useCallback((userWords, doingText) => {
    const entryId = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const timestamp = formatTimeNow();
    setWavLogs((prev) => {
      const next = [
        ...prev,
        {
          id: entryId,
          timestamp,
          userWords,
          doingText,
          doneText: null,
          status: 'doing',
        },
      ];
      return next.slice(-20);
    });
    return entryId;
  }, []);

  const completeWavLog = useCallback((entryId, doneText) => {
    setWavLogs((prev) =>
      prev.map((item) =>
        item.id === entryId ? { ...item, doneText, status: 'done' } : item
      )
    );
  }, []);

  // Trigger silent Pollinations retry after 45s if current visual needs it
  useEffect(() => {
    if (pollinationsRetryTimerRef.current) {
      clearTimeout(pollinationsRetryTimerRef.current);
      pollinationsRetryTimerRef.current = null;
    }

    const curr = sharedState.currentVisual;
    if (!curr || !curr.needsPollinationsRetry || curr.imageUrl) return;

    const waitMs = Math.max(getRemainingPollinationsWaitMs(), 45000);
    pollinationsRetryTimerRef.current = setTimeout(async () => {
      const targetId = curr.id;
      const res = await tryFetchPollinationsImage(curr.searchQuery, curr.format);
      if (res.ok && res.url) {
        updateSharedState((prev) => {
          if (prev.currentVisual?.id !== targetId) return prev;
          const updatedVisual = {
            ...prev.currentVisual,
            imageUrl: res.url,
            imageSource: 'pollinations',
            needsPollinationsRetry: false,
          };
          const updatedHistory = prev.history.map((h) =>
            h.id === targetId ? updatedVisual : h
          );
          return {
            ...prev,
            currentVisual: updatedVisual,
            history: updatedHistory,
          };
        });
      }
    }, waitMs);

    return () => {
      if (pollinationsRetryTimerRef.current) {
        clearTimeout(pollinationsRetryTimerRef.current);
      }
    };
  }, [sharedState.currentVisual?.id, sharedState.currentVisual?.needsPollinationsRetry, updateSharedState]);

  // Core visual loader helper
  const loadVisualAndSync = useCallback(
    async ({
      mainTopic,
      subTopic,
      searchQuery,
      wikiQuery,
      format,
      language = 'en',
      preferPollinations = false,
      bypassLock = false,
      explicitSwitch = false,
    }) => {
      const now = Date.now();
      const prevState = stateRef.current;

      // Topic Lock: Keep same visual for 10 sec on same topic/sub-topic to prevent flicker.
      // Allow immediate change when Main Topic changes, when moving out of Overview/Introduction,
      // or when a genuinely distinct sub-topic is spoken after a short 2s cadence.
      const isDifferentMain =
        mainTopic.toLowerCase() !== (prevState.mainTopic || '').toLowerCase();
      const isSameSub =
        (subTopic || '').toLowerCase() === (prevState.subTopic || '').toLowerCase();
      const fromIntro =
        ['Overview', 'Introduction', ''].includes(prevState.subTopic || '');
      const elapsed = now - lastVisualChangeAtRef.current;

      if (
        !bypassLock &&
        !isDifferentMain &&
        !fromIntro &&
        prevState.currentVisual &&
        ((isSameSub && elapsed < TOPIC_LOCK_MS) || (!isSameSub && elapsed < 2000))
      ) {
        return null;
      }

      setWavStatus('Working...');
      updateSharedState((prev) => ({
        ...prev,
        isLoadingVisual: true,
        language,
      }));

      const fetched = await fetchVisualForTopic({
        mainTopic,
        subTopic,
        searchQuery,
        wikiQuery,
        format,
        preferPollinations,
      });

      // Dynamic Wikipedia cross-check for story-following when no explicit switch phrase was used
      let resolvedMain = mainTopic;
      let resolvedSub = subTopic;
      if (
        !explicitSwitch &&
        prevState.mainTopic &&
        isDifferentMain &&
        fetched.extract &&
        fetched.extract.toLowerCase().includes(prevState.mainTopic.toLowerCase())
      ) {
        resolvedMain = prevState.mainTopic;
        resolvedSub = mainTopic;
        fetched.mainTopic = resolvedMain;
        fetched.subTopic = resolvedSub;
      }

      lastVisualChangeAtRef.current = Date.now();

      updateSharedState((prev) => {
        const newHistory = [...prev.history, fetched];
        return {
          ...prev,
          mainTopic: resolvedMain,
          subTopic: resolvedSub,
          previousVisual: prev.currentVisual || prev.previousVisual,
          currentVisual: fetched,
          history: newHistory,
          historyIndex: newHistory.length - 1,
          isLoadingVisual: false,
          overlayCard: null,
          compareMode: false,
          language,
          projectorToast: {
            id: Date.now(),
            text: `Wav: Showing ${resolvedMain} - ${resolvedSub}...`,
          },
        };
      });

      setWavStatus(micOnRefForStatus.current ? 'Listening...' : 'Ready');
      return fetched;
    },
    [updateSharedState]
  );

  // Unified Command Executor (used by BOTH Voice Router AND all Laptop UI Buttons!)
  const executeWavCommand = useCallback(
    async (cmdDescriptor, spokenOrClickedLabel) => {
      if (!cmdDescriptor) return;
      const userLabel = spokenOrClickedLabel || cmdDescriptor.rawCommand || cmdDescriptor.action;
      const logId = pushWavLog(userLabel, cmdDescriptor.doingText);
      setWavStatus('Working...');

      const currState = stateRef.current;
      const currVisual = currState.currentVisual;

      const finish = (customDone) => {
        completeWavLog(logId, customDone || cmdDescriptor.doneText);
        updateSharedState((prev) => ({
          ...prev,
          projectorToast: {
            id: Date.now(),
            text: cmdDescriptor.toastText || `Wav: ${cmdDescriptor.doingText}`,
          },
        }));
        setWavStatus(
          stateRef.current.isPaused
            ? 'Paused'
            : micOnRefForStatus.current
            ? 'Listening...'
            : 'Ready'
        );
      };

      switch (cmdDescriptor.action) {
        case 'EXPLAIN': {
          if (!currVisual) {
            finish('Done. Speak a topic first so I can explain it.');
            return;
          }
          updateSharedState((prev) => ({
            ...prev,
            explainMode: !prev.explainMode || true,
            compareMode: false,
            stepMode: false,
            overlayCard: null,
          }));
          finish();
          return;
        }

        case 'ZOOM_IN': {
          updateSharedState((prev) => ({
            ...prev,
            zoomLevel: Math.min(1.6, Number((prev.zoomLevel + 0.25).toFixed(2))),
          }));
          finish();
          return;
        }

        case 'ZOOM_OUT': {
          updateSharedState((prev) => ({
            ...prev,
            zoomLevel: Math.max(0.75, Number((prev.zoomLevel - 0.2).toFixed(2))),
          }));
          finish();
          return;
        }

        case 'ZOOM_CENTER': {
          updateSharedState((prev) => ({
            ...prev,
            zoomLevel: 1,
          }));
          finish();
          return;
        }

        case 'FULLSCREEN': {
          try {
            if (!document.fullscreenElement) {
              await document.documentElement.requestFullscreen();
            } else {
              await document.exitFullscreen();
            }
          } catch {
            // Fullscreen blocked by browser policy; still update state cleanly
          }
          updateSharedState((prev) => ({ ...prev, isFullscreen: !prev.isFullscreen }));
          finish();
          return;
        }

        case 'FOCUS_MODE': {
          updateSharedState((prev) => ({
            ...prev,
            focusMode: !prev.focusMode,
          }));
          finish(
            !currState.focusMode
              ? 'Done. Focus mode enabled.'
              : 'Done. Focus mode turned off.'
          );
          return;
        }

        case 'STEP_BY_STEP': {
          updateSharedState((prev) => ({
            ...prev,
            stepMode: !prev.stepMode,
            explainMode: false,
            compareMode: false,
            currentStep: 1,
            overlayCard: null,
          }));
          finish(
            !currState.stepMode
              ? 'Done. Showing Step 1 of 4.'
              : 'Done. Exited Step-by-Step mode.'
          );
          return;
        }

        case 'ANIMATE_PLAY':
        case 'FORMAT_ANIMATION': {
          if (currVisual) {
            updateSharedState((prev) => ({
              ...prev,
              currentVisual: { ...prev.currentVisual, format: 'animation' },
              animationState: 'playing',
              animationKey: prev.animationKey + 1,
              explainMode: false,
              compareMode: false,
              stepMode: false,
              overlayCard: null,
            }));
          }
          finish();
          return;
        }

        case 'ANIMATE_PAUSE': {
          updateSharedState((prev) => ({ ...prev, animationState: 'paused' }));
          finish();
          return;
        }

        case 'ANIMATE_REPLAY': {
          updateSharedState((prev) => ({
            ...prev,
            animationState: 'playing',
            animationKey: prev.animationKey + 1,
          }));
          finish();
          return;
        }

        case 'ANIMATE_SLOW': {
          updateSharedState((prev) => ({
            ...prev,
            currentVisual: prev.currentVisual
              ? { ...prev.currentVisual, format: 'animation' }
              : null,
            animationState: 'slow',
            animationKey: prev.animationKey + 1,
          }));
          finish();
          return;
        }

        case 'FORMAT_PHOTO': {
          if (currVisual) {
            const refreshed = await fetchVisualForTopic({
              mainTopic: currVisual.mainTopic,
              subTopic: currVisual.subTopic,
              searchQuery: currVisual.searchQuery,
              wikiQuery: currVisual.mainTopic,
              format: 'photo',
              preferPollinations: false,
            });
            updateSharedState((prev) => ({
              ...prev,
              currentVisual: { ...refreshed, format: 'photo' },
              explainMode: false,
              compareMode: false,
              stepMode: false,
              overlayCard: null,
            }));
          }
          finish();
          return;
        }

        case 'FORMAT_DIAGRAM': {
          if (currVisual) {
            const refreshed = await fetchVisualForTopic({
              mainTopic: currVisual.mainTopic,
              subTopic: currVisual.subTopic,
              searchQuery: currVisual.searchQuery,
              wikiQuery: currVisual.mainTopic,
              format: 'diagram',
              preferPollinations: true,
            });
            updateSharedState((prev) => ({
              ...prev,
              currentVisual: { ...refreshed, format: 'diagram' },
              explainMode: false,
              compareMode: false,
              stepMode: false,
              overlayCard: null,
            }));
          }
          finish();
          return;
        }

        case 'FORMAT_CHART': {
          if (currVisual) {
            updateSharedState((prev) => ({
              ...prev,
              currentVisual: { ...prev.currentVisual, format: 'chart' },
              explainMode: false,
              compareMode: false,
              stepMode: false,
              overlayCard: null,
            }));
          }
          finish();
          return;
        }

        case 'FORMAT_TIMELINE': {
          if (currVisual) {
            updateSharedState((prev) => ({
              ...prev,
              currentVisual: { ...prev.currentVisual, format: 'timeline' },
              explainMode: false,
              compareMode: false,
              stepMode: false,
              overlayCard: null,
            }));
          }
          finish();
          return;
        }

        case 'COMPARE': {
          if (!currState.previousVisual) {
            finish('Done. Need at least 2 visuals to compare.');
            return;
          }
          updateSharedState((prev) => ({
            ...prev,
            compareMode: !prev.compareMode,
            explainMode: false,
            stepMode: false,
            overlayCard: null,
          }));
          finish();
          return;
        }

        case 'HIGHLIGHT': {
          updateSharedState((prev) => ({
            ...prev,
            highlightActive: !prev.highlightActive || Boolean(cmdDescriptor.payload?.label),
            highlightLabel: cmdDescriptor.payload?.label || prev.subTopic || prev.mainTopic,
          }));
          finish();
          return;
        }

        case 'PREVIOUS': {
          if (currState.stepMode && currState.currentStep > 1) {
            const nextStep = currState.currentStep - 1;
            updateSharedState((prev) => ({ ...prev, currentStep: nextStep }));
            finish(`Done. Showing Step ${nextStep} of 4.`);
            return;
          }
          if (currState.historyIndex > 0) {
            const nextIdx = currState.historyIndex - 1;
            const target = currState.history[nextIdx];
            updateSharedState((prev) => ({
              ...prev,
              historyIndex: nextIdx,
              previousVisual: prev.currentVisual,
              currentVisual: target,
              mainTopic: target.mainTopic,
              subTopic: target.subTopic,
              overlayCard: null,
            }));
            finish(`Done. Back to ${target.mainTopic} - ${target.subTopic}.`);
          } else {
            finish('Done. Already at first visual.');
          }
          return;
        }

        case 'NEXT': {
          if (currState.stepMode) {
            const nextStep = currState.currentStep < 4 ? currState.currentStep + 1 : 1;
            updateSharedState((prev) => ({ ...prev, currentStep: nextStep }));
            finish(`Done. Showing Step ${nextStep} of 4.`);
            return;
          }
          if (currState.historyIndex < currState.history.length - 1) {
            const nextIdx = currState.historyIndex + 1;
            const target = currState.history[nextIdx];
            updateSharedState((prev) => ({
              ...prev,
              historyIndex: nextIdx,
              previousVisual: prev.currentVisual,
              currentVisual: target,
              mainTopic: target.mainTopic,
              subTopic: target.subTopic,
              overlayCard: null,
            }));
            finish(`Done. Moved to ${target.mainTopic} - ${target.subTopic}.`);
          } else {
            finish('Done. Showing latest visual.');
          }
          return;
        }

        case 'PAUSE_PRESENTATION': {
          updateSharedState((prev) => ({
            ...prev,
            isPaused: true,
            animationState: 'paused',
          }));
          setWavStatus('Paused');
          finish();
          return;
        }

        case 'RESUME_PRESENTATION': {
          updateSharedState((prev) => ({
            ...prev,
            isPaused: false,
            animationState: 'playing',
            overlayCard: null,
          }));
          setWavStatus(micOnRefForStatus.current ? 'Listening...' : 'Ready');
          finish();
          return;
        }

        case 'MIC_OFF': {
          stopMicRef.current?.();
          finish();
          return;
        }

        case 'MIC_ON': {
          await startMicRef.current?.();
          finish();
          return;
        }

        case 'END_CLASS': {
          stopMicRef.current?.();
          updateSharedState((prev) => ({
            ...prev,
            sessionEnded: true,
          }));
          finish();
          return;
        }

        case 'CHANGE_TOPIC': {
          const newTopic = cmdDescriptor.payload?.topic || 'Science';
          await loadVisualAndSync({
            mainTopic: newTopic,
            subTopic: 'Overview',
            searchQuery: newTopic,
            wikiQuery: newTopic,
            format: 'photo',
            bypassLock: true,
            explicitSwitch: true,
          });
          finish(`Done. Changed topic to ${newTopic}.`);
          return;
        }

        case 'DOUBT': {
          const query = cmdDescriptor.payload?.query || currState.mainTopic || 'Science';
          const info = await fetchVisualForTopic({
            mainTopic: query,
            subTopic: 'Doubt Answer',
            searchQuery: query,
            wikiQuery: query,
            format: 'photo',
          });
          updateSharedState((prev) => ({
            ...prev,
            overlayCard: {
              type: 'doubt',
              title: `What is ${info.title}?`,
              bullets: info.bullets,
            },
          }));
          finish(`Done. Answered "${query}".`);
          return;
        }

        case 'GIVE_EXAMPLE': {
          const topic = currVisual?.mainTopic || currState.mainTopic || 'this topic';
          const sub = currVisual?.subTopic && currVisual.subTopic !== 'Overview'
            ? currVisual.subTopic
            : '';
          updateSharedState((prev) => ({
            ...prev,
            overlayCard: {
              type: 'example',
              title: `Real-Life Example: ${topic}${sub ? ` (${sub})` : ''}`,
              bullets: [
                `Everyday Case: Imagine observing ${sub || topic} directly in daily school or home life.`,
                currVisual?.bullets?.[1] || `${topic} works by turning a simple principle into a practical result.`,
                `Class Activity: Ask students where they have seen ${sub || topic} outside the classroom.`,
              ],
            },
          }));
          finish();
          return;
        }

        case 'KEY_POINTS': {
          const topic = currVisual?.title || currState.mainTopic || 'Current Topic';
          updateSharedState((prev) => ({
            ...prev,
            overlayCard: {
              type: 'keypoints',
              title: `3 Key Points — ${topic}`,
              bullets: currVisual?.bullets || [
                `Core concept of ${topic}`,
                `How ${topic} functions in practice`,
                `Key takeaway for exams and real life`,
              ],
            },
          }));
          finish();
          return;
        }

        case 'QUIZ': {
          const qs = generateFiveQuizQuestions(
            currVisual ? [currVisual] : currState.history,
            currState.mainTopic
          );
          updateSharedState((prev) => ({
            ...prev,
            overlayCard: {
              type: 'quiz',
              title: `Quick Classroom Quiz — ${currState.mainTopic || 'Lesson'}`,
              quizItem: qs[0],
            },
          }));
          finish();
          return;
        }

        case 'HELP': {
          updateSharedState((prev) => ({
            ...prev,
            overlayCard: {
              type: 'help',
              title: 'Wav Voice Commands',
              bullets: [
                '"Hey Wav, explain this" • "Hey Wav, zoom in / out / center" • "Hey Wav, focus mode"',
                '"Hey Wav, step by step" • "Hey Wav, show real photo / diagram / chart / animation"',
                '"Hey Wav, what is [topic]?" • "Hey Wav, give example / quiz / 3 key points" • "Hey Wav, end class"',
              ],
            },
          }));
          finish();
          return;
        }

        default:
          finish('Done.');
      }
    },
    [completeWavLog, loadVisualAndSync, pushWavLog, updateSharedState]
  );

  // Process any finalized sentence (from Speech API or Backup Text Box)
  const processInputSentence = useCallback(
    async (rawText, { bypassLock = false, forceCommand = false } = {}) => {
      if (!rawText || !rawText.trim()) return;
      setLiveTranscript(rawText);
      setLowConfCandidate(null);

      // 1. Check if it is a Wav Command ("Hey Wav..." / "Wav..." or inside Wav Call overlay)
      const cmd = parseWavCommand(rawText, { forceCommand: forceCommand || wavCallModeRef.current });
      if (cmd) {
        if (wavCallModeRef.current) {
          setWavCallOpen(false);
        }
        await executeWavCommand(cmd, rawText);
        return;
      }

      // If presentation is paused, don't auto-generate new topic visuals from background speech
      if (stateRef.current.isPaused && !bypassLock) {
        return;
      }

      // 2. Analyze sentence through Any-Topic + Story-Following Engine
      const analysis = analyzeSentence(
        rawText,
        stateRef.current.mainTopic,
        stateRef.current.subTopic
      );

      if (analysis.ignore) {
        return;
      }

      setHighlightTerms(analysis.highlightTerms || []);

      const logId = pushWavLog(
        rawText,
        `Visualizing ${analysis.mainTopic} — ${analysis.subTopic}...`
      );

      const result = await loadVisualAndSync({
        mainTopic: analysis.mainTopic,
        subTopic: analysis.subTopic,
        searchQuery: analysis.searchQuery,
        wikiQuery: analysis.wikiQuery,
        format: analysis.format,
        language: analysis.language,
        bypassLock,
      });

      if (result) {
        completeWavLog(
          logId,
          `Done. Showing ${result.mainTopic} — ${result.subTopic}.`
        );
      } else {
        completeWavLog(
          logId,
          `Done. Kept current visual steady (10s topic lock).`
        );
      }
    },
    [completeWavLog, executeWavCommand, loadVisualAndSync, pushWavLog]
  );

  const speech = useSpeechEngine({
    onSentenceReady: (text) => processInputSentence(text),
    onLowConfidence: (text) => {
      // Laptop ONLY: ask confirmation; Projector keeps previous visual untouched
      setLowConfCandidate(text);
    },
  });

  const micOnRefForStatus = useRef(speech.micOn);
  micOnRefForStatus.current = speech.micOn;
  const startMicRef = useRef(speech.startMic);
  startMicRef.current = speech.startMic;
  const stopMicRef = useRef(speech.stopMic);
  stopMicRef.current = speech.stopMic;

  // Start mic automatically ONLY if navigated from Home "Enable Mic & Start" button click
  useEffect(() => {
    if (location.state?.autoStartMic) {
      speech.startMic().then((ok) => {
        setWavStatus(ok ? 'Listening...' : 'Ready');
      });
    }
    return () => {
      speech.stopMic();
    };
  }, [location.state?.autoStartMic]);

  // Update status indicator cleanly when micOn changes
  useEffect(() => {
    if (sharedState.isPaused) {
      setWavStatus('Paused');
    } else if (speech.micOn) {
      setWavStatus('Listening...');
    } else {
      setWavStatus('Ready');
    }
  }, [speech.micOn, sharedState.isPaused]);

  // Wav Call 5-second overlay countdown
  useEffect(() => {
    if (!wavCallOpen) return;
    setWavCallSeconds(5);
    const interval = setInterval(() => {
      setWavCallSeconds((s) => {
        if (s <= 1) {
          clearInterval(interval);
          setWavCallOpen(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [wavCallOpen]);

  const handleOpenWavCall = async () => {
    if (!speech.micOn) {
      await speech.startMic();
    }
    setWavCallOpen(true);
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    const text = manualInput.trim();
    setManualInput('');
    processInputSentence(text, { bypassLock: true });
  };

  const handleOpenProjector = () => {
    window.open('/view', 'wavis_projector_window', 'noopener');
  };

  const handleJumpToHistory = (idx) => {
    const target = sharedState.history[idx];
    if (!target) return;
    const logId = pushWavLog(`Jump to #${idx + 1}`, `Loading ${target.mainTopic}...`);
    updateSharedState((prev) => ({
      ...prev,
      historyIndex: idx,
      previousVisual: prev.currentVisual,
      currentVisual: target,
      mainTopic: target.mainTopic,
      subTopic: target.subTopic,
      overlayCard: null,
      projectorToast: {
        id: Date.now(),
        text: `Wav: Showing ${target.mainTopic} - ${target.subTopic}...`,
      },
    }));
    completeWavLog(logId, `Done. Restored ${target.mainTopic} — ${target.subTopic}.`);
  };

  const handleStartNewClass = () => {
    speech.stopMic();
    const fresh = { ...DEFAULT_SHARED_STATE, mode: sharedState.mode };
    setSharedState(fresh);
    broadcastSharedState(fresh);
    setWavLogs([]);
    setLiveTranscript('');
    navigate('/');
  };

  // Render Class Summary Page when End Class clicked or commanded
  if (sharedState.sessionEnded) {
    return (
      <ClassSummaryView
        state={sharedState}
        onBackToClass={() => updateSharedState({ sessionEnded: false })}
        onStartNewClass={handleStartNewClass}
      />
    );
  }

  const orbStatus = sharedState.isPaused
    ? 'paused'
    : wavStatus === 'Working...'
    ? 'working'
    : speech.micOn
    ? 'listening'
    : 'off';

  return (
    <div className="min-h-screen bg-[#F8FCFF] text-[#0F172A] flex flex-col">
      {/* TOP BAR */}
      <header className="h-16 bg-white border-b border-sky-100 px-4 sm:px-6 flex items-center justify-between shrink-0">
        {/* Left: Wavis AI Logo */}
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex items-center gap-2.5 text-left group"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#38BDF8] to-[#0284C7] flex items-center justify-center text-white shadow-sm">
            <Sparkles size={18} />
          </div>
          <div>
            <span className="font-bold text-base tracking-tight text-[#0F172A] block leading-none">
              Wavis AI
            </span>
            <span className="text-[11px] font-medium text-[#0EA5E9]">
              Clarity in Every Class
            </span>
          </div>
        </button>

        {/* Center: Presentation Dashboard */}
        <h1 className="hidden md:block text-sm font-bold text-[#0F172A] tracking-tight">
          Presentation Dashboard
        </h1>

        {/* Right: Projector Button + Avatar */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleOpenProjector}
            className="px-3.5 py-1.5 rounded-full bg-[#E0F2FE] hover:bg-sky-200/80 text-[#0284C7] text-xs font-bold transition flex items-center gap-1.5"
          >
            <ExternalLink size={13} />
            Projector (/view)
          </button>
          <div
            title="Teacher Profile"
            className="w-9 h-9 rounded-full bg-gradient-to-br from-slate-800 to-[#0F172A] text-white flex items-center justify-center shadow-sm"
          >
            <User size={16} />
          </div>
        </div>
      </header>

      {/* MAIN 3-COLUMN WORKSPACE */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 pb-24 max-w-[1600px] w-full mx-auto min-h-0">
        {/* LEFT COLUMN: Wav AI Assistant Panel */}
        <aside className="lg:col-span-3 bg-white rounded-3xl border border-sky-100 shadow-sm p-4 flex flex-col gap-3">
          <div className="flex flex-col items-center text-center pt-1">
            <WavOrb status={orbStatus} size="md" />

            {/* Status */}
            <p className="mt-2.5 text-xs font-bold text-[#0F172A]">
              Wav: {wavStatus}
            </p>

            {/* Green Pill */}
            <div
              className={`mt-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold ${
                sharedState.isPaused
                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                  : speech.micOn
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  sharedState.isPaused
                    ? 'bg-amber-500'
                    : speech.micOn
                    ? 'bg-emerald-500 animate-pulse'
                    : 'bg-slate-400'
                }`}
              />
              {sharedState.isPaused
                ? 'Paused Mode'
                : speech.micOn
                ? 'Active • Listening Mode'
                : 'Standby • Mic Off'}
            </div>
          </div>

          {/* Blue Context Card */}
          <div className="rounded-2xl bg-[#E0F2FE]/65 border border-sky-200 p-3.5 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-500">Mode</span>
              <span className="font-bold text-[#0284C7]">{sharedState.mode}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-500">Main Topic</span>
              <span className="font-bold text-[#0F172A] truncate">
                {sharedState.mainTopic || 'Waiting...'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-500">Sub-topic</span>
              <span className="font-semibold text-slate-700 truncate">
                {sharedState.subTopic || '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-500">Format</span>
              <span className="font-semibold uppercase text-[10px] bg-white px-2 py-0.5 rounded-full text-[#0EA5E9] border border-sky-100">
                {sharedState.currentVisual?.format || 'auto'}
              </span>
            </div>
          </div>

          {/* "Wav is saying..." Log Box */}
          <div className="flex flex-col flex-1 min-h-0">
            <div className="flex items-center justify-between mb-1.5 px-1">
              <span className="text-xs font-bold text-[#0F172A]">Wav is saying...</span>
              <span className="text-[11px] font-semibold text-[#0EA5E9]">
                Wav: {wavStatus}
              </span>
            </div>

            <div
              ref={logContainerRef}
              className="h-[220px] bg-white border-2 border-[#0EA5E9]/40 rounded-2xl p-3 overflow-y-auto wavis-scroll space-y-3"
            >
              {wavLogs.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-xs text-slate-400 px-2">
                  <p>Say &ldquo;Hey Wav, explain this&rdquo; or speak your lesson.</p>
                  <p className="mt-1">Every voice command and button click logs here.</p>
                </div>
              ) : (
                wavLogs.map((log) => (
                  <div
                    key={log.id}
                    className="text-xs border-b border-sky-50 pb-2.5 last:border-b-0 last:pb-0 space-y-1"
                  >
                    {/* Line 1: You said */}
                    <div className="flex items-start justify-between gap-2 text-[#0F172A]">
                      <p className="font-semibold leading-snug">
                        You said: <span className="font-normal">{log.userWords}</span>
                      </p>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {log.timestamp}
                      </span>
                    </div>

                    {/* Line 2: Wav Doing... */}
                    <div className="flex items-center gap-1.5 text-[#0EA5E9] font-medium">
                      <span>Wav: {log.doingText}</span>
                      {log.status === 'doing' && (
                        <span className="inline-flex gap-0.5 items-center">
                          <span className="w-1 h-1 rounded-full bg-[#0EA5E9] pulsing-dot-1" />
                          <span className="w-1 h-1 rounded-full bg-[#0EA5E9] pulsing-dot-2" />
                          <span className="w-1 h-1 rounded-full bg-[#0EA5E9] pulsing-dot-3" />
                        </span>
                      )}
                    </div>

                    {/* Line 3: Wav Done */}
                    {log.doneText && (
                      <div className="flex items-start gap-1 text-emerald-600 font-semibold">
                        <Check size={13} className="shrink-0 mt-0.5" />
                        <span>Wav: {log.doneText}</span>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>

        {/* MIDDLE COLUMN: Live Preview */}
        <section className="lg:col-span-6 bg-white rounded-3xl border border-sky-100 shadow-sm p-4 sm:p-5 flex flex-col gap-3.5">
          {/* Preview Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 text-rose-600 text-[11px] font-bold">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                LIVE
              </span>
              <h2 className="text-base font-bold text-[#0F172A] truncate">
                {sharedState.mainTopic
                  ? `${sharedState.mainTopic}${
                      sharedState.subTopic ? ` — ${sharedState.subTopic}` : ''
                    }`
                  : 'Live Visual Preview'}
              </h2>
            </div>

            {speech.micOn ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                <Mic size={12} />
                Mic On - Listening...
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
                <MicOff size={12} />
                Mic Off
              </span>
            )}
          </div>

          {/* Permission Denied Banner */}
          {(speech.permissionDenied || speech.micError) && (
            <div className="bg-[#E0F2FE]/70 border border-sky-200 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                <AlertCircle size={16} className="text-[#0EA5E9]" />
                <span>{speech.micError || 'Click Allow in address bar, then Retry Mic'}</span>
              </div>
              <button
                type="button"
                onClick={speech.startMic}
                className="px-3 py-1 rounded-lg bg-[#0EA5E9] text-white text-xs font-bold hover:bg-sky-600 transition flex items-center gap-1"
              >
                <RotateCcw size={12} />
                Retry Mic
              </button>
            </div>
          )}

          {/* Large Visual Card */}
          <div className="relative h-[320px] sm:h-[360px] w-full">
            <VisualStage state={sharedState} isProjector={false} />
          </div>

          {/* Low-confidence Prompt (Laptop ONLY; Projector keeps previous visual) */}
          {lowConfCandidate && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-amber-900">
                Did you mean &ldquo;{lowConfCandidate}&rdquo;?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const text = lowConfCandidate;
                    setLowConfCandidate(null);
                    processInputSentence(text, { bypassLock: true });
                  }}
                  className="px-3 py-1 rounded-lg bg-[#0EA5E9] text-white text-xs font-bold hover:bg-sky-600 transition"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setLowConfCandidate(null)}
                  className="px-3 py-1 rounded-lg bg-white border border-amber-300 text-amber-800 text-xs font-semibold"
                >
                  Try Again
                </button>
              </div>
            </div>
          )}

          {/* Live Transcript with Highlighted Topic */}
          <div className="rounded-2xl bg-[#F8FCFF] border border-sky-100 p-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Live Transcript
              </span>
              <span className="text-[11px] font-semibold text-[#0EA5E9]">
                {formatLanguageLabel(sharedState.language)}
              </span>
            </div>
            <p className="text-sm text-[#0F172A] min-h-[22px]">
              {speech.interimText ? (
                <span className="text-slate-500 italic">{speech.interimText}...</span>
              ) : speech.bufferedPreview ? (
                <span className="text-slate-600">{speech.bufferedPreview}</span>
              ) : liveTranscript ? (
                renderHighlightedTranscript(liveTranscript, highlightTerms)
              ) : (
                <span className="text-slate-400">
                  Speak naturally — Wav buffers full sentences and visualizes automatically.
                </span>
              )}
            </p>
          </div>

          {/* Backup Text Box (works even if mic fails) */}
          <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder='Type topic if mic fails (e.g. "Robots are used in cleaning" or "Hey Wav, explain this")'
              className="flex-1 px-4 py-2.5 rounded-xl bg-white border border-sky-200 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]/40 focus:border-[#0EA5E9]"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[#0EA5E9] hover:bg-sky-600 text-white text-sm font-bold transition flex items-center gap-1.5 shrink-0 shadow-sm"
            >
              <Send size={14} />
              Show Visual
            </button>
          </form>

          {/* 4 Action Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() =>
                executeWavCommand(
                  parseWavCommand('Hey Wav, focus mode'),
                  'Focus Mode'
                )
              }
              className={`px-3 py-2.5 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                sharedState.focusMode
                  ? 'bg-[#0EA5E9] text-white border-[#0EA5E9] shadow-sm'
                  : 'bg-[#F8FCFF] text-[#0F172A] border-sky-200 hover:border-[#0EA5E9]'
              }`}
            >
              <Focus size={14} />
              Focus Mode
            </button>

            <button
              type="button"
              onClick={() =>
                executeWavCommand(
                  parseWavCommand('Hey Wav, step by step'),
                  'Step-by-Step'
                )
              }
              className={`px-3 py-2.5 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                sharedState.stepMode
                  ? 'bg-[#0EA5E9] text-white border-[#0EA5E9] shadow-sm'
                  : 'bg-[#F8FCFF] text-[#0F172A] border-sky-200 hover:border-[#0EA5E9]'
              }`}
            >
              <ListOrdered size={14} />
              Step-by-Step
            </button>

            <button
              type="button"
              onClick={() =>
                executeWavCommand(
                  parseWavCommand('Hey Wav, show real photo'),
                  'Real Photo'
                )
              }
              className={`px-3 py-2.5 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                sharedState.currentVisual?.format === 'photo'
                  ? 'bg-[#E0F2FE] text-[#0284C7] border-sky-300'
                  : 'bg-[#F8FCFF] text-[#0F172A] border-sky-200 hover:border-[#0EA5E9]'
              }`}
            >
              <ImageIcon size={14} />
              Real Photo
            </button>

            <button
              type="button"
              onClick={() =>
                executeWavCommand(
                  parseWavCommand('Hey Wav, end class'),
                  'End Class Summary'
                )
              }
              className="px-3 py-2.5 rounded-xl text-xs font-bold bg-[#0F172A] text-white hover:bg-slate-800 transition flex items-center justify-center gap-1.5 shadow-sm"
            >
              <FileCheck2 size={14} />
              End Class Summary
            </button>
          </div>
        </section>

        {/* RIGHT COLUMN: History Timeline */}
        <aside className="lg:col-span-3 bg-white rounded-3xl border border-sky-100 shadow-sm p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History size={16} className="text-[#0EA5E9]" />
              <h2 className="text-sm font-bold text-[#0F172A]">History Timeline</h2>
            </div>
            <span className="text-[11px] font-bold bg-[#E0F2FE] text-[#0EA5E9] px-2.5 py-0.5 rounded-full">
              {sharedState.history.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto wavis-scroll pr-1 max-h-[420px]">
            {sharedState.history.length === 0 ? (
              <div className="h-48 flex flex-col items-center justify-center text-center text-xs text-slate-400 px-4">
                <p>Your lesson timeline will build automatically as topics appear.</p>
              </div>
            ) : (
              <div className="relative pl-5 border-l-2 border-sky-200 space-y-3 my-2">
                {sharedState.history.map((item, idx) => {
                  const active = idx === sharedState.historyIndex;
                  return (
                    <button
                      key={item.id || idx}
                      type="button"
                      onClick={() => handleJumpToHistory(idx)}
                      className={`w-full text-left relative rounded-2xl p-3 border transition ${
                        active
                          ? 'bg-[#E0F2FE]/70 border-[#0EA5E9] shadow-sm'
                          : 'bg-[#F8FCFF] border-sky-100 hover:border-sky-300'
                      }`}
                    >
                      <span
                        className={`absolute -left-[27px] top-4 w-3.5 h-3.5 rounded-full border-2 border-white ${
                          active ? 'bg-[#0EA5E9] scale-110' : 'bg-sky-300'
                        }`}
                      />
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className="text-[11px] font-bold text-[#0EA5E9] truncate">
                          {item.mainTopic}
                        </span>
                        <span className="text-[10px] uppercase font-semibold text-slate-400">
                          {item.format}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[#0F172A] truncate">
                        {item.subTopic}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFullHistoryModal(true)}
            className="w-full py-2.5 rounded-xl bg-[#F8FCFF] hover:bg-[#E0F2FE] border border-sky-200 text-[#0284C7] text-xs font-bold transition"
          >
            View Full History
          </button>
        </aside>
      </div>

      {/* BOTTOM CONTROL BAR (Laptop ONLY) */}
      <footer className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-sky-100 px-4 py-2.5">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() =>
              executeWavCommand(parseWavCommand('Hey Wav, pause'), 'Pause')
            }
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
              sharedState.isPaused
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-white border-slate-200 text-[#0F172A] hover:border-[#0EA5E9]'
            }`}
          >
            <Pause size={14} />
            Pause
          </button>

          <button
            type="button"
            onClick={() =>
              executeWavCommand(parseWavCommand('Hey Wav, resume'), 'Resume')
            }
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-[#0F172A] hover:border-[#0EA5E9] transition flex items-center gap-1.5"
          >
            <Play size={14} />
            Resume
          </button>

          <button
            type="button"
            onClick={() =>
              executeWavCommand(parseWavCommand('Hey Wav, previous'), 'Previous')
            }
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-[#0F172A] hover:border-[#0EA5E9] transition flex items-center gap-1.5"
          >
            <SkipBack size={14} />
            Previous
          </button>

          <button
            type="button"
            onClick={() =>
              executeWavCommand(parseWavCommand('Hey Wav, next'), 'Next')
            }
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-[#0F172A] hover:border-[#0EA5E9] transition flex items-center gap-1.5"
          >
            Next
            <SkipForward size={14} />
          </button>

          <button
            type="button"
            onClick={() =>
              executeWavCommand(
                parseWavCommand(speech.micOn ? 'Hey Wav, mic off' : 'Hey Wav, mic on'),
                speech.micOn ? 'Mic Off' : 'Mic On'
              )
            }
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
              speech.micOn
                ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            {speech.micOn ? <Mic size={14} /> : <MicOff size={14} />}
            {speech.micOn ? 'Mic On' : 'Mic Off'}
          </button>

          <button
            type="button"
            onClick={handleOpenWavCall}
            className="px-5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#38BDF8] via-[#0EA5E9] to-[#0284C7] text-white shadow-[0_6px_20px_rgba(14,165,233,0.45)] hover:shadow-[0_8px_24px_rgba(14,165,233,0.6)] transition flex items-center gap-1.5"
          >
            <Sparkles size={14} />
            Wav Call
          </button>
        </div>
      </footer>

      {/* WAV CALL 5-SEC COMMAND OVERLAY */}
      {wavCallOpen && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-sky-200 shadow-2xl max-w-md w-full p-7 flex flex-col items-center text-center relative">
            <button
              type="button"
              onClick={() => setWavCallOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-[#0F172A] hover:bg-slate-100"
            >
              <X size={18} />
            </button>

            <WavOrb status="listening" size="lg" />

            <h3 className="mt-5 text-xl font-bold text-[#0F172A]">
              Wav is Listening... ({wavCallSeconds}s)
            </h3>
            <p className="mt-1.5 text-sm text-slate-500">
              Speak any command: &ldquo;Explain this&rdquo;, &ldquo;Zoom in&rdquo;, &ldquo;Focus mode&rdquo;, &ldquo;Quiz&rdquo;
            </p>

            <div className="mt-4 w-full min-h-[36px] rounded-xl bg-[#F8FCFF] border border-sky-100 px-3 py-2 text-xs text-[#0EA5E9] font-medium">
              {speech.interimText || speech.bufferedPreview || 'Listening for your voice...'}
            </div>

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {['Explain this', 'Zoom in', 'Focus mode', 'Give example', 'Quiz'].map((quick) => (
                <button
                  key={quick}
                  type="button"
                  onClick={() => {
                    setWavCallOpen(false);
                    executeWavCommand(parseWavCommand(`Hey Wav, ${quick}`), quick);
                  }}
                  className="px-3 py-1.5 rounded-full bg-[#E0F2FE] hover:bg-sky-200 text-[#0284C7] text-xs font-bold transition"
                >
                  {quick}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* VIEW FULL HISTORY MODAL */}
      {showFullHistoryModal && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-sky-100 shadow-2xl max-w-2xl w-full max-h-[80vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-sky-100 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0F172A]">
                Full Session History ({sharedState.history.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowFullHistoryModal(false)}
                className="p-1.5 rounded-full text-slate-400 hover:text-[#0F172A] hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-6 overflow-y-auto wavis-scroll space-y-3">
              {sharedState.history.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-8">
                  No visuals recorded yet.
                </p>
              ) : (
                sharedState.history.map((item, idx) => (
                  <button
                    key={item.id || idx}
                    type="button"
                    onClick={() => {
                      handleJumpToHistory(idx);
                      setShowFullHistoryModal(false);
                    }}
                    className="w-full text-left p-4 rounded-2xl border border-sky-100 hover:border-[#0EA5E9] bg-[#F8FCFF] flex items-center justify-between gap-4 transition"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-[#0EA5E9]">
                        #{idx + 1} • {item.mainTopic} — {item.subTopic}
                      </span>
                      <p className="text-sm font-semibold text-[#0F172A] mt-0.5 truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-1">
                        {item.bullets?.[0]}
                      </p>
                    </div>
                    <span className="text-[11px] font-bold uppercase px-2.5 py-1 rounded-full bg-white border border-sky-200 text-[#0284C7] shrink-0">
                      {item.format}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
