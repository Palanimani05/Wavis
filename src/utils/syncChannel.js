/**
 * Real-time sync channel between Laptop (/present) and Projector (/view).
 * Uses BroadcastChannel + localStorage event fallback so both screens stay identical.
 */

const CHANNEL_NAME = 'wavis_ai_sync_channel_v1';
const STORAGE_KEY = 'wavis_ai_shared_state_v1';

export const DEFAULT_SHARED_STATE = {
  mode: 'Education', // Education | Business | Story
  mainTopic: '',
  subTopic: '',
  currentVisual: null,
  previousVisual: null,
  history: [], // array of visual items
  historyIndex: -1,
  isPaused: false,
  isLoadingVisual: false,
  explainMode: false, // 70% visual left + 30% bullets right
  compareMode: false, // 50% previous + 50% current
  focusMode: false, // dim surroundings + sky blue glow
  stepMode: false, // 4 steps
  currentStep: 1, // 1..4
  zoomLevel: 1, // 0.8 | 1 | 1.35
  isFullscreen: false,
  highlightActive: false,
  highlightLabel: '',
  animationState: 'playing', // playing | paused | slow
  animationKey: 1,
  overlayCard: null, // { type: 'doubt'|'example'|'keypoints'|'quiz'|'help', title, bullets, quizItem }
  projectorToast: null, // { id, text }
  language: 'en',
  sessionEnded: false,
  updatedAt: 0,
};

export function loadSharedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SHARED_STATE };
    return { ...DEFAULT_SHARED_STATE, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SHARED_STATE };
  }
}

export function broadcastSharedState(state) {
  const payload = { ...state, updatedAt: Date.now() };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore quota issues
  }
  try {
    const bc = new BroadcastChannel(CHANNEL_NAME);
    bc.postMessage({ type: 'STATE_UPDATE', payload });
    bc.close();
  } catch {
    // BroadcastChannel unavailable in older browsers; localStorage storage event covers it
  }
}

export function subscribeSharedState(onUpdate) {
  let bc = null;
  try {
    bc = new BroadcastChannel(CHANNEL_NAME);
    bc.onmessage = (event) => {
      if (event.data?.type === 'STATE_UPDATE' && event.data.payload) {
        onUpdate(event.data.payload);
      }
    };
  } catch {
    // Fallback below
  }

  const handleStorage = (e) => {
    if (e.key === STORAGE_KEY && e.newValue) {
      try {
        onUpdate(JSON.parse(e.newValue));
      } catch {
        // ignore parse errors
      }
    }
  };
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener('storage', handleStorage);
    if (bc) bc.close();
  };
}
