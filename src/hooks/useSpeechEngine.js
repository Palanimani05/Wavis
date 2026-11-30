/**
 * Continuous Web Speech API hook for Wavis AI.
 * - Does NOT auto-start on page load unless explicitly triggered by user click
 * - continuous = true, interimResults = true, lang = 'en-IN'
 * - Buffers words until 2-second pause OR 15 words, then flushes FULL sentence
 * - Auto-restarts in 500ms if micOn === true
 * - Detects permission denied and exposes Retry Mic
 * - Checks confidence score to guard against noise/mishearing
 */

import { useState, useRef, useEffect, useCallback } from 'react';

const BUFFER_PAUSE_MS = 2000;
const BUFFER_MAX_WORDS = 15;
const LOW_CONFIDENCE_THRESHOLD = 0.45;

export function useSpeechEngine({ onSentenceReady, onLowConfidence }) {
  const [micOn, setMicOn] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [interimText, setInterimText] = useState('');
  const [bufferedPreview, setBufferedPreview] = useState('');
  const [micError, setMicError] = useState('');

  const recognitionRef = useRef(null);
  const micOnRef = useRef(false);
  const wordBufferRef = useRef('');
  const pauseTimerRef = useRef(null);
  const restartTimerRef = useRef(null);
  const lastConfidenceRef = useRef(1);

  const onSentenceRef = useRef(onSentenceReady);
  const onLowConfRef = useRef(onLowConfidence);
  onSentenceRef.current = onSentenceReady;
  onLowConfRef.current = onLowConfidence;

  const flushBuffer = useCallback((forceConfidence = null) => {
    if (pauseTimerRef.current) {
      clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    const text = wordBufferRef.current.trim();
    wordBufferRef.current = '';
    setBufferedPreview('');
    if (!text) return;

    const conf = forceConfidence !== null ? forceConfidence : lastConfidenceRef.current;
    // If confidence is genuinely reported and very low, trigger laptop-only "Did you mean...?"
    if (conf > 0 && conf < LOW_CONFIDENCE_THRESHOLD && !/\b(wav|wave)\b/i.test(text)) {
      onLowConfRef.current?.(text, conf);
    } else {
      onSentenceRef.current?.(text, conf);
    }
  }, []);

  const scheduleFlush = useCallback(() => {
    if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
    pauseTimerRef.current = setTimeout(() => {
      flushBuffer();
    }, BUFFER_PAUSE_MS);
  }, [flushBuffer]);

  const stopRecognition = useCallback(() => {
    micOnRef.current = false;
    setMicOn(false);
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (pauseTimerRef.current) {
      clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    setInterimText('');
  }, []);

  const startRecognitionInstance = useCallback(() => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechSupported(false);
      setMicError('Web Speech API is not supported in this browser. Use Chrome/Edge or the backup text box.');
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }

    const recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-IN';
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setPermissionDenied(false);
      setMicError('');
    };

    recognition.onresult = (event) => {
      let currentInterim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0]?.transcript || '';
        const confidence = typeof result[0]?.confidence === 'number' ? result[0].confidence : 1;

        if (result.isFinal) {
          if (confidence > 0) lastConfidenceRef.current = confidence;
          const combined = `${wordBufferRef.current} ${transcript}`.replace(/\s+/g, ' ').trim();
          wordBufferRef.current = combined;
          setBufferedPreview(combined);

          const wordCount = combined.split(/\s+/).filter(Boolean).length;
          if (wordCount >= BUFFER_MAX_WORDS || /\b(hey\s+wav|wav)\b/i.test(combined)) {
            // Flush immediately on 15 words or explicit Wav command
            flushBuffer(confidence);
          } else {
            scheduleFlush();
          }
        } else {
          currentInterim += transcript;
          // Reset pause timer while teacher is actively speaking!
          if (wordBufferRef.current.trim()) {
            scheduleFlush();
          }
        }
      }
      setInterimText(currentInterim.trim());
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setPermissionDenied(true);
        setMicError('Click Allow in address bar, then Retry Mic');
        micOnRef.current = false;
        setMicOn(false);
        return;
      }
      // 'no-speech' or 'network' or 'aborted' -> handled cleanly by onend auto-restart if micOnRef is true
    };

    recognition.onend = () => {
      setInterimText('');
      if (micOnRef.current) {
        if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
        restartTimerRef.current = setTimeout(() => {
          if (micOnRef.current) {
            startRecognitionInstance();
          }
        }, 500);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      // If start races with previous stop, retry in 500ms
      if (micOnRef.current) {
        restartTimerRef.current = setTimeout(startRecognitionInstance, 500);
      }
    }
  }, [flushBuffer, scheduleFlush]);

  /**
   * Explicitly requests mic permission via getUserMedia and starts continuous SpeechRecognition.
   */
  const startMic = useCallback(async () => {
    setMicError('');
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechSupported(false);
      setMicError('Speech recognition requires Chrome or Edge. You can still use the text input below.');
      return false;
    }

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        // Release raw stream tracks immediately so SpeechRecognition has exclusive clean access
        stream.getTracks().forEach((t) => t.stop());
      }
      setPermissionDenied(false);
      micOnRef.current = true;
      setMicOn(true);
      startRecognitionInstance();
      return true;
    } catch {
      setPermissionDenied(true);
      setMicError('Click Allow in address bar, then Retry Mic');
      micOnRef.current = false;
      setMicOn(false);
      return false;
    }
  }, [startRecognitionInstance]);

  useEffect(() => {
    return () => {
      stopRecognition();
    };
  }, [stopRecognition]);

  return {
    micOn,
    permissionDenied,
    speechSupported,
    interimText,
    bufferedPreview,
    micError,
    startMic,
    stopMic: stopRecognition,
    flushBuffer,
  };
}
