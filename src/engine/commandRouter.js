/**
 * Wav Perfect Assistant — Command Router
 * Detects "Hey Wav" / "Wav" (in English or Tamil) and maps every voice command
 * and UI button action to deterministic command descriptors.
 */

import { normalizeTranscript } from '../utils/languageAndPhonetics.js';

const WAKE_WORD_REGEX = /\b(?:hey\s+wav|ok\s+wav|hi\s+wav|wav)\b/i;

/**
 * Checks if transcript is a Wav voice command (starts with or contains Hey Wav / Wav).
 * When forceCommand=true (inside the 5-sec "Wav Call" overlay), any matching command works even without "Hey Wav".
 */
export function parseWavCommand(rawText, { forceCommand = false } = {}) {
  if (!rawText) return null;
  const normalized = normalizeTranscript(rawText);
  const hasWake = WAKE_WORD_REGEX.test(normalized) || /வாவ்/i.test(rawText);

  if (!hasWake && !forceCommand) {
    // Also catch direct "What is [X]?" doubt questions if spoken directly?
    // Wait: Prompt says "If transcript contains 'Hey Wav' / 'Wav' in English or Tamil, treat next sentence as COMMAND, not content."
    return null;
  }

  // Extract command portion after wake word if present
  let cmdText = normalized;
  if (hasWake) {
    const idx = normalized.search(WAKE_WORD_REGEX);
    if (idx !== -1) {
      cmdText = normalized.slice(idx).replace(WAKE_WORD_REGEX, '').trim();
    }
  }
  cmdText = cmdText.replace(/^[,.\s:;-]+/, '').trim();

  if (!cmdText) {
    return {
      action: 'HELP',
      rawCommand: rawText,
      doingText: 'Listening for your command...',
      doneText: 'Ready. Try "Explain this", "Zoom in", or "Focus mode".',
      toastText: 'Wav: Listening...',
    };
  }

  const lower = cmdText.toLowerCase();

  // 1. End Class
  if (/\b(end\s+class|finish\s+class|stop\s+class|close\s+class|class\s+summary|end\s+session|summary\s+page)\b/i.test(lower)) {
    return {
      action: 'END_CLASS',
      rawCommand: rawText,
      doingText: 'Preparing class summary...',
      doneText: 'Done. Class Summary ready.',
      toastText: 'Wav: Ending class...',
    };
  }

  // 2. Change Topic to [new]
  const changeTopicMatch = cmdText.match(/(?:change\s+topic\s+to|switch\s+topic\s+to|move\s+to|next\s+topic\s+is|topic\s+is|new\s+topic)\s+(.+)/i);
  if (changeTopicMatch && changeTopicMatch[1]) {
    const newTopic = changeTopicMatch[1].trim();
    return {
      action: 'CHANGE_TOPIC',
      payload: { topic: newTopic },
      rawCommand: rawText,
      doingText: `Switching topic to ${newTopic}...`,
      doneText: `Done. Switched to ${newTopic}.`,
      toastText: `Wav: Switching to ${newTopic}...`,
    };
  }

  // 3. What is [doubt]?
  const doubtMatch = cmdText.match(/(?:what\s+is|what\s+are|who\s+is|define|meaning\s+of|doubt\s+about)\s+(.+)/i);
  if (doubtMatch && doubtMatch[1]) {
    const query = doubtMatch[1].replace(/[?.,!]+$/, '').trim();
    return {
      action: 'DOUBT',
      payload: { query },
      rawCommand: rawText,
      doingText: `Looking up "${query}"...`,
      doneText: `Done. Answered "${query}".`,
      toastText: `Wav: Answering "${query}"...`,
    };
  }

  // 4. Explain / Explain this
  if (/\b(explain|explain\s+this|explain\s+more|tell\s+me\s+more|elaborate)\b/i.test(lower)) {
    return {
      action: 'EXPLAIN',
      rawCommand: rawText,
      doingText: 'Explaining current visual...',
      doneText: 'Done. Explanation displayed.',
      toastText: 'Wav: Explaining...',
    };
  }

  // 5. Zoom In / Out / Center / Fullscreen
  if (/\b(zoom\s+in|bigger|enlarge|scale\s+up)\b/i.test(lower)) {
    return {
      action: 'ZOOM_IN',
      rawCommand: rawText,
      doingText: 'Zooming in...',
      doneText: 'Done. Zoomed in.',
      toastText: 'Wav: Zooming in...',
    };
  }
  if (/\b(zoom\s+out|smaller|scale\s+down)\b/i.test(lower)) {
    return {
      action: 'ZOOM_OUT',
      rawCommand: rawText,
      doingText: 'Zooming out...',
      doneText: 'Done. Zoomed out.',
      toastText: 'Wav: Zooming out...',
    };
  }
  if (/\b(zoom\s+center|reset\s+zoom|normal\s+size|zoom\s+reset|center\s+zoom|zoom\s+to\s+center)\b/i.test(lower)) {
    return {
      action: 'ZOOM_CENTER',
      rawCommand: rawText,
      doingText: 'Zooming to center...',
      doneText: 'Done. Zoomed to center.',
      toastText: 'Wav: Zooming to center...',
    };
  }
  if (/\b(full\s*screen|maximize)\b/i.test(lower)) {
    return {
      action: 'FULLSCREEN',
      rawCommand: rawText,
      doingText: 'Toggling full screen...',
      doneText: 'Done. Full screen updated.',
      toastText: 'Wav: Full screen...',
    };
  }

  // 6. Focus Mode
  if (/\b(focus\s+mode|focus|turn\s+off\s+focus|exit\s+focus)\b/i.test(lower)) {
    return {
      action: 'FOCUS_MODE',
      rawCommand: rawText,
      doingText: 'Focusing...',
      doneText: 'Done. Focus mode toggled.',
      toastText: 'Wav: Focus mode...',
    };
  }

  // 7. Step-by-Step
  if (/\b(step\s+by\s+step|steps|break\s+down|4\s+steps)\b/i.test(lower)) {
    return {
      action: 'STEP_BY_STEP',
      rawCommand: rawText,
      doingText: 'Breaking into 4 steps...',
      doneText: 'Done. Showing Step 1 of 4.',
      toastText: 'Wav: Step-by-Step...',
    };
  }

  // 8. Animate / Play / Pause / Replay / Play slowly
  if (/\b(play\s+slowly|slow\s+motion|slower|slow\s+down)\b/i.test(lower)) {
    return {
      action: 'ANIMATE_SLOW',
      rawCommand: rawText,
      doingText: 'Playing animation slowly...',
      doneText: 'Done. Slow animation active.',
      toastText: 'Wav: Playing slowly...',
    };
  }
  if (/\b(replay|play\s+again|restart\s+animation)\b/i.test(lower)) {
    return {
      action: 'ANIMATE_REPLAY',
      rawCommand: rawText,
      doingText: 'Replaying visual...',
      doneText: 'Done. Replayed animation.',
      toastText: 'Wav: Replaying...',
    };
  }
  if (/\b(pause\s+animation|stop\s+animation)\b/i.test(lower)) {
    return {
      action: 'ANIMATE_PAUSE',
      rawCommand: rawText,
      doingText: 'Pausing animation...',
      doneText: 'Done. Animation paused.',
      toastText: 'Wav: Animation paused...',
    };
  }
  if (/\b(animate|play\s+animation|show\s+animation)\b/i.test(lower)) {
    return {
      action: 'FORMAT_ANIMATION',
      rawCommand: rawText,
      doingText: 'Animating visual...',
      doneText: 'Done. Animation running.',
      toastText: 'Wav: Animating...',
    };
  }

  // 9. Format Switching: Real Photo / Diagram / Chart / Timeline
  if (/\b(real\s+photo|show\s+photo|photo)\b/i.test(lower)) {
    return {
      action: 'FORMAT_PHOTO',
      rawCommand: rawText,
      doingText: 'Loading real photo...',
      doneText: 'Done. Showing Real Photo.',
      toastText: 'Wav: Showing Real Photo...',
    };
  }
  if (/\b(show\s+diagram|diagram)\b/i.test(lower)) {
    return {
      action: 'FORMAT_DIAGRAM',
      rawCommand: rawText,
      doingText: 'Switching to diagram...',
      doneText: 'Done. Showing Diagram.',
      toastText: 'Wav: Showing Diagram...',
    };
  }
  if (/\b(show\s+chart|chart|graph)\b/i.test(lower)) {
    return {
      action: 'FORMAT_CHART',
      rawCommand: rawText,
      doingText: 'Building Chart.js chart...',
      doneText: 'Done. Showing Chart.',
      toastText: 'Wav: Showing Chart...',
    };
  }
  if (/\b(show\s+timeline|timeline)\b/i.test(lower)) {
    return {
      action: 'FORMAT_TIMELINE',
      rawCommand: rawText,
      doingText: 'Switching to timeline...',
      doneText: 'Done. Showing Timeline.',
      toastText: 'Wav: Showing Timeline...',
    };
  }

  // 10. Compare
  if (/\b(compare|side\s+by\s+side|compare\s+previous)\b/i.test(lower)) {
    return {
      action: 'COMPARE',
      rawCommand: rawText,
      doingText: 'Comparing previous vs current...',
      doneText: 'Done. 50/50 comparison active.',
      toastText: 'Wav: Comparing visuals...',
    };
  }

  // 11. Highlight / Circle part
  const highlightMatch = cmdText.match(/(?:highlight|circle|mark|spotlight)(?:\s+part)?(?:\s+(.+))?/i);
  if (highlightMatch) {
    const partName = highlightMatch[1]?.trim() || 'Key Area';
    return {
      action: 'HIGHLIGHT',
      payload: { label: partName },
      rawCommand: rawText,
      doingText: `Highlighting ${partName}...`,
      doneText: `Done. Highlighted ${partName}.`,
      toastText: `Wav: Highlighting ${partName}...`,
    };
  }

  // 12. Navigation: Previous / Next
  if (/\b(go\s+back|previous|back)\b/i.test(lower)) {
    return {
      action: 'PREVIOUS',
      rawCommand: rawText,
      doingText: 'Going to previous item...',
      doneText: 'Done. Moved back.',
      toastText: 'Wav: Previous...',
    };
  }
  if (/\b(next|forward|continue\s+step)\b/i.test(lower)) {
    return {
      action: 'NEXT',
      rawCommand: rawText,
      doingText: 'Moving to next item...',
      doneText: 'Done. Moved forward.',
      toastText: 'Wav: Next...',
    };
  }

  // 13. Pause / Resume Presentation
  if (/\b(pause|pause\s+presentation|hold\s+on|wait)\b/i.test(lower)) {
    return {
      action: 'PAUSE_PRESENTATION',
      rawCommand: rawText,
      doingText: 'Pausing presentation...',
      doneText: 'Done. Presentation paused.',
      toastText: 'Wav: Paused...',
    };
  }
  if (/\b(resume|resume\s+presentation|continue|unpause)\b/i.test(lower)) {
    return {
      action: 'RESUME_PRESENTATION',
      rawCommand: rawText,
      doingText: 'Resuming presentation...',
      doneText: 'Done. Presentation resumed.',
      toastText: 'Wav: Resumed...',
    };
  }

  // 14. Mic On / Off
  if (/\b(mic\s+off|turn\s+off\s+mic|mute\s+mic|mute)\b/i.test(lower)) {
    return {
      action: 'MIC_OFF',
      rawCommand: rawText,
      doingText: 'Turning microphone off...',
      doneText: 'Done. Microphone turned off.',
      toastText: 'Wav: Mic Off...',
    };
  }
  if (/\b(mic\s+on|turn\s+on\s+mic|unmute)\b/i.test(lower)) {
    return {
      action: 'MIC_ON',
      rawCommand: rawText,
      doingText: 'Turning microphone on...',
      doneText: 'Done. Microphone listening.',
      toastText: 'Wav: Mic On...',
    };
  }

  // 15. Give Example / 3 Key Points / Quiz
  if (/\b(give\s+example|example|examples|real\s+world\s+example)\b/i.test(lower)) {
    return {
      action: 'GIVE_EXAMPLE',
      rawCommand: rawText,
      doingText: 'Generating classroom example...',
      doneText: 'Done. Example shown.',
      toastText: 'Wav: Showing example...',
    };
  }
  if (/\b(3\s+key\s+points|three\s+key\s+points|key\s+points|three\s+points|takeaways)\b/i.test(lower)) {
    return {
      action: 'KEY_POINTS',
      rawCommand: rawText,
      doingText: 'Extracting 3 key points...',
      doneText: 'Done. 3 Key Points shown.',
      toastText: 'Wav: 3 Key Points...',
    };
  }
  if (/\b(quiz|test\s+students|ask\s+question|mcq)\b/i.test(lower)) {
    return {
      action: 'QUIZ',
      rawCommand: rawText,
      doingText: 'Creating quick class quiz...',
      doneText: 'Done. Quick quiz ready.',
      toastText: 'Wav: Quick Quiz...',
    };
  }

  // 16. Help
  if (/\b(help|commands|what\s+can\s+you\s+do|command\s+list)\b/i.test(lower)) {
    return {
      action: 'HELP',
      rawCommand: rawText,
      doingText: 'Opening Wav command guide...',
      doneText: 'Done. Command list displayed.',
      toastText: 'Wav: Showing commands...',
    };
  }

  // 17. Fallback: If user said "Hey Wav, <some topic/question>" -> treat as Doubt/Explain lookup!
  return {
    action: 'DOUBT',
    payload: { query: cmdText },
    rawCommand: rawText,
    doingText: `Understanding "${cmdText}"...`,
    doneText: `Done. Showed info for "${cmdText}".`,
    toastText: `Wav: ${cmdText}...`,
  };
}
