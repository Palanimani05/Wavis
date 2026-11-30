/**
 * Any-Topic + Story-Following Engine for Wavis AI.
 * Handles greeting filtering, filler removal, main-topic memory,
 * sub-topic phrase extraction, format decision, and topic-lock logic.
 */

import { normalizeTranscript, detectLanguage } from '../utils/languageAndPhonetics.js';

const GREETING_PATTERNS = [
  /^(good\s+morning|good\s+afternoon|good\s+evening|hello\s+students|hello\s+everyone|hi\s+students|hi\s+everyone|hello\s+class|vanakkam|welcome\s+to\s+class|welcome\s+everyone|how\s+are\s+you|fine\s+thank\s+you|okay\s+students|ok\s+students|listen\s+carefully|pay\s+attention)[\s,!.?]*/i,
  /^(let'?s\s+start|let\s+us\s+start|let'?s\s+begin|let\s+us\s+begin|we\s+will\s+start)[\s,!.?]*/i,
];

const INTRO_TOPIC_PATTERNS = [
  /^(?:today\s+(?:we\s+(?:will|are\s+going\s+to)?\s*(?:learn|study|discuss|see)|our\s+topic\s+is)|today'?s\s+topic\s+is|we\s+are\s+learning\s+about|let'?s\s+learn\s+about)\s+(?:about\s+)?(.+)$/i,
];

const EXPLICIT_TOPIC_SWITCH_PATTERNS = [
  /(?:now\s+we\s+move\s+to|next\s+topic\s+is|next\s+topic|let'?s\s+move\s+(?:on\s+)?to|moving\s+on\s+to|change\s+(?:the\s+)?topic\s+to|switch\s+topic\s+to|new\s+topic\s+is|let'?s\s+talk\s+about)\s+(.+)/i,
];

const PURE_GREETING_ONLY = new Set([
  'good morning', 'good afternoon', 'good evening', 'hello', 'hello students',
  'hello everyone', 'hi', 'hi students', 'vanakkam', 'lets start', "let's start",
  'let us start', 'today we will learn', 'today we learn', 'welcome', 'okay', 'ok',
  'thank you', 'thanks', 'yes', 'no', 'hmm', 'uh', 'um',
]);

const FILLER_STOP_WORDS = new Set([
  'this', 'that', 'it', 'is', 'are', 'was', 'were', 'am', 'be', 'been', 'being',
  'the', 'a', 'an', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'from', 'by',
  'as', 'into', 'about', 'through', 'during', 'and', 'or', 'but', 'so', 'then',
  'now', 'here', 'there', 'they', 'them', 'their', 'these', 'those', 'he', 'she',
  'we', 'you', 'i', 'our', 'your', 'can', 'could', 'will', 'would', 'should',
  'may', 'might', 'must', 'also', 'very', 'much', 'many', 'more', 'most', 'some',
  'used', 'use', 'using', 'helps', 'help', 'helping', 'makes', 'make', 'making',
  'called', 'known', 'means', 'mean', 'actually', 'basically', 'simply', 'just',
  'really', 'like', 'such', 'well', 'uh', 'um', 'ah', 'oh', 'ok', 'okay',
  'today', 'learn', 'learning', 'class', 'students', 'teacher', 'example',
]);

const PRONOUN_STARTERS = /^(it|they|this|these|that|those|such|also|furthermore|moreover|additionally|meanwhile|next|another|secondly|finally)\b/i;

// Lightweight semantic clusters so sub-concepts keep their Main Topic
// (also reinforced dynamically via Wikipedia extract cross-matching)
const TOPIC_RELATION_HINTS = {
  photosynthesis: ['chlorophyll', 'sunlight', 'leaf', 'leaves', 'stomata', 'oxygen', 'carbon dioxide', 'glucose', 'chloroplast', 'water', 'plant'],
  robot: ['cleaning', 'army', 'military', 'hospital', 'surgery', 'factory', 'sensor', 'actuator', 'ai', 'automation', 'drone', 'vacuum'],
  robots: ['cleaning', 'army', 'military', 'hospital', 'surgery', 'factory', 'sensor', 'actuator', 'ai', 'automation', 'drone', 'vacuum'],
  heart: ['blood', 'ventricle', 'atrium', 'valve', 'aorta', 'artery', 'vein', 'oxygen', 'pump', 'pulse', 'beat'],
  'human heart': ['blood', 'ventricle', 'atrium', 'valve', 'aorta', 'artery', 'vein', 'oxygen', 'pump', 'pulse', 'beat'],
  'black hole': ['gravity', 'event horizon', 'singularity', 'light', 'star', 'supernova', 'space', 'hawking'],
  'world war 2': ['hitler', 'allies', 'axis', 'normandy', 'pearl harbor', '1939', '1945', 'europe', 'nuclear'],
};

export function toTitleCase(str) {
  if (!str) return '';
  return str
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function singularize(word) {
  const lower = word.toLowerCase();
  if (lower.endsWith('ies') && lower.length > 4) return lower.slice(0, -3) + 'y';
  if (lower.endsWith('s') && !lower.endsWith('ss') && lower.length > 3) return lower.slice(0, -1);
  return lower;
}

/**
 * Strips leading greetings / classroom openers repeatedly.
 */
export function stripGreetings(text) {
  let cleaned = text.trim();
  let changed = true;
  while (changed) {
    changed = false;
    for (const pat of GREETING_PATTERNS) {
      const next = cleaned.replace(pat, '').trim();
      if (next !== cleaned) {
        cleaned = next;
        changed = true;
      }
    }
  }
  return cleaned;
}

/**
 * Extracts meaningful keywords from a phrase, removing stop/filler words.
 */
export function extractKeywords(text) {
  return text
    .replace(/[^\w\s\u0B80-\u0BFF%-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 1 && !FILLER_STOP_WORDS.has(w.toLowerCase()));
}

/**
 * Decides the best visual format based on sentence cues & topic.
 * process -> animation | system -> diagram | numbers -> chart | history -> timeline | real object -> photo
 */
export function decideFormat(sentence, mainTopic = '', subTopic = '') {
  const combined = `${sentence} ${mainTopic} ${subTopic}`.toLowerCase();

  if (
    /\b(\d+%|\d+\s*percent|percentage|statistics|stats|chart|graph|data|growth|rate|ratio|population|temperature|speed|compare numbers)\b/i.test(combined) ||
    /\b\d+\s*(million|billion|thousand|km|kg|celsius|degrees|watts|volts)\b/i.test(combined)
  ) {
    return 'chart';
  }

  if (
    /\b(history|timeline|century|ancient|medieval|war|revolution|invented|discovered|era|empire|evolution|chronology|founded)\b/i.test(combined) ||
    /\b(1[0-9]{3}|20[0-2][0-9])\b/.test(combined)
  ) {
    return 'timeline';
  }

  if (
    /\b(process|cycle|steps|stages|how\s+it\s+works|happens|absorbs|converts|produces|flows|pumps|digestion|circulation|photosynthesis|evaporation|condensation|reaction|mechanism|movement|working)\b/i.test(combined)
  ) {
    return 'animation';
  }

  if (
    /\b(diagram|system|structure|parts|components|anatomy|architecture|circuit|network|layers|internal|organs|blueprint|schema)\b/i.test(combined)
  ) {
    return 'diagram';
  }

  return 'photo';
}

/**
 * Checks if two concepts are semantically related (used to keep Main Topic when sub-concept appears).
 */
export function areConceptsRelated(mainTopic, candidateSub) {
  if (!mainTopic || !candidateSub) return false;
  const mainKey = mainTopic.toLowerCase().trim();
  const subKey = candidateSub.toLowerCase().trim();

  if (subKey.includes(mainKey) || subKey.includes(singularize(mainKey))) return true;
  if (mainKey.includes(subKey) || mainKey.includes(singularize(subKey))) return true;

  const hints = TOPIC_RELATION_HINTS[mainKey] || TOPIC_RELATION_HINTS[singularize(mainKey)];
  if (hints && hints.some((h) => subKey.includes(h) || h.includes(subKey))) {
    return true;
  }
  return false;
}

/**
 * Core processor: takes raw transcript + current session state and decides:
 * - ignore (greeting / filler only)
 * - mainTopic, subTopic, searchQuery, format, language, isNewMainTopic
 */
export function analyzeSentence(rawTranscript, currentMainTopic = '', currentSubTopic = '') {
  const language = detectLanguage(rawTranscript);
  const normalized = normalizeTranscript(rawTranscript);

  if (!normalized) return { ignore: true, reason: 'empty', language };

  const lowerNorm = normalized.toLowerCase().replace(/[^\w\s]/g, '').trim();
  if (PURE_GREETING_ONLY.has(lowerNorm)) {
    return { ignore: true, reason: 'greeting', language };
  }

  // 1. Strip leading greetings ("Good morning, today we learn robots" -> "today we learn robots")
  let working = stripGreetings(normalized);
  if (!working) {
    return { ignore: true, reason: 'greeting', language };
  }

  const workingLower = working.toLowerCase().replace(/[^\w\s]/g, '').trim();
  if (PURE_GREETING_ONLY.has(workingLower)) {
    return { ignore: true, reason: 'greeting', language };
  }

  // 2. Check explicit topic switch ("Now we move to X", "Next topic is X")
  for (const pat of EXPLICIT_TOPIC_SWITCH_PATTERNS) {
    const m = working.match(pat);
    if (m && m[1]) {
      const kws = extractKeywords(m[1]);
      if (kws.length === 0) return { ignore: true, reason: 'empty_topic', language };
      const newMain = toTitleCase(kws.slice(0, 3).join(' '));
      return {
        ignore: false,
        mainTopic: newMain,
        subTopic: 'Overview',
        searchQuery: newMain,
        wikiQuery: newMain,
        format: decideFormat(working, newMain, ''),
        language,
        isNewMainTopic: newMain.toLowerCase() !== currentMainTopic.toLowerCase(),
        highlightTerms: kws,
      };
    }
  }

  // 3. Check intro phrases ("Today we learn robots", "Today's topic is black hole")
  for (const pat of INTRO_TOPIC_PATTERNS) {
    const m = working.match(pat);
    if (m && m[1]) {
      const kws = extractKeywords(m[1]);
      if (kws.length === 0) return { ignore: true, reason: 'greeting_intro_only', language };
      const newMain = toTitleCase(kws.slice(0, 3).join(' '));
      return {
        ignore: false,
        mainTopic: newMain,
        subTopic: 'Introduction',
        searchQuery: newMain,
        wikiQuery: newMain,
        format: decideFormat(working, newMain, ''),
        language,
        isNewMainTopic: newMain.toLowerCase() !== currentMainTopic.toLowerCase(),
        highlightTerms: kws,
      };
    }
  }

  // Strip lingering "today we learn" prefix if embedded
  working = working.replace(/\btoday\s+(?:we\s+(?:will\s+)?(?:learn|study|discuss))\b/gi, '').trim();
  const keywords = extractKeywords(working);

  if (keywords.length === 0) {
    return { ignore: true, reason: 'filler_only', language };
  }

  // 4. Story-following & Main Topic memory
  let mainTopic = currentMainTopic;
  let subTopic = '';
  let isNewMainTopic = false;

  const mainStem = currentMainTopic ? singularize(currentMainTopic.split(' ')[0]) : '';
  const mentionsMain = Boolean(
    mainTopic &&
      (working.toLowerCase().includes(mainTopic.toLowerCase()) ||
        (mainStem && working.toLowerCase().includes(mainStem)))
  );

  if (!mainTopic) {
    // First real topic of the session!
    // Check for "[Subject] [verb] [object]" pattern
    const subjectMatch = working.match(/^([a-zA-Z0-9\s-]{2,35}?)\s+(?:is|are|was|were|happens|absorbs|uses|used|has|have|pumps|produces|means|consists|contains)\s+(.+)$/i);
    if (subjectMatch) {
      const subjKws = extractKeywords(subjectMatch[1]);
      const objKws = extractKeywords(subjectMatch[2]);
      mainTopic = toTitleCase((subjKws.length ? subjKws : keywords).slice(0, 3).join(' '));
      subTopic = objKws.length ? toTitleCase(objKws.slice(0, 3).join(' ')) : 'Overview';
    } else {
      mainTopic = toTitleCase(keywords.slice(0, 2).join(' '));
      subTopic = keywords.length > 2 ? toTitleCase(keywords.slice(2, 5).join(' ')) : 'Overview';
    }
    isNewMainTopic = true;
  } else if (mentionsMain || PRONOUN_STARTERS.test(working)) {
    // Continuing the story under the same Main Topic!
    const mainWords = new Set(
      mainTopic
        .toLowerCase()
        .split(/\s+/)
        .flatMap((w) => [w, singularize(w)])
    );
    const subKws = keywords.filter((k) => !mainWords.has(k.toLowerCase()) && !mainWords.has(singularize(k)));
    subTopic = subKws.length > 0 ? toTitleCase(subKws.slice(0, 3).join(' ')) : currentSubTopic || 'Overview';
  } else {
    // Sentence does NOT mention Main Topic and isn't a pronoun continuation.
    // Check if it's a sub-concept of Main Topic (e.g., "Chlorophyll absorbs sunlight" under "Photosynthesis")
    // OR a brand-new standalone subject (e.g., "Photosynthesis happens in leaves" after "Robots")!
    const subjectMatch = working.match(/^([a-zA-Z0-9\s-]{2,35}?)\s+(?:is|are|was|were|happens|absorbs|uses|used|has|have|pumps|produces|means|consists|contains|creates|causes)\s+(.+)$/i);
    const candidateSubj = subjectMatch
      ? toTitleCase(extractKeywords(subjectMatch[1]).slice(0, 3).join(' '))
      : toTitleCase(keywords.slice(0, 2).join(' '));
    const candidateObj = subjectMatch
      ? toTitleCase(extractKeywords(subjectMatch[2]).slice(0, 3).join(' '))
      : '';

    if (areConceptsRelated(mainTopic, candidateSubj) || areConceptsRelated(mainTopic, working)) {
      // Keep current Main Topic and make the new concept the Sub-topic!
      subTopic = candidateObj ? `${candidateSubj} ${candidateObj}`.trim() : candidateSubj;
    } else if (subjectMatch && candidateSubj) {
      // Clear new standalone topic!
      mainTopic = candidateSubj;
      subTopic = candidateObj || 'Overview';
      isNewMainTopic = true;
    } else {
      // Short phrase while teaching current topic -> treat as Sub-topic under Main Topic
      subTopic = toTitleCase(keywords.slice(0, 3).join(' '));
    }
  }

  // Construct clean searchQuery = Main Topic + Sub-topic (singularized nicely for compound scenes like "Robot cleaning")
  const mainForQuery = singularize(mainTopic.split(' ').pop() || mainTopic) === mainTopic.toLowerCase()
    ? mainTopic
    : mainTopic.split(' ').length === 1
      ? toTitleCase(singularize(mainTopic))
      : mainTopic;

  const cleanSub = subTopic && subTopic !== 'Overview' && subTopic !== 'Introduction' ? subTopic : '';
  const searchQuery = cleanSub ? `${mainForQuery} ${cleanSub}`.trim() : mainTopic;
  const wikiQuery = cleanSub && !cleanSub.toLowerCase().includes(mainForQuery.toLowerCase())
    ? `${mainTopic} ${cleanSub}`
    : mainTopic;

  return {
    ignore: false,
    mainTopic,
    subTopic: subTopic || 'Overview',
    searchQuery,
    wikiQuery,
    format: decideFormat(working, mainTopic, subTopic),
    language,
    isNewMainTopic,
    highlightTerms: keywords,
  };
}
