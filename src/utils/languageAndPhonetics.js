/**
 * Language detection, Tamil/English normalization, and phonetic sound-alike mapping
 * for Tamil-accented English and mixed Tamil+English speech transcripts.
 */

const SOUND_ALIKE_REPLACEMENTS = [
  // Wake word variations in en-IN / Tamil-accented English
  [/\b(hey|hi|ok|okay)\s+(wave|waive|vav|vaav|web|whav|wavs|wab|wov|wow)\b/gi, 'hey wav'],
  [/(?:^|[\s,!.?])(ஹே|ஏய்)\s*(வாவ்|வேவ்)(?=[\s,!.?]|$)/gi, ' hey wav '],
  [/(?:^|[\s,!.?])வாவ்(?=[\s,!.?]|$)/gi, ' wav '],
  // Common science/tech misrecognitions in en-IN
  [/\bphoto\s*synthesis\b/gi, 'photosynthesis'],
  [/\bphotosinthesis\b/gi, 'photosynthesis'],
  [/\bchloro\s*phyll\b/gi, 'chlorophyll'],
  [/\bchlorofile\b/gi, 'chlorophyll'],
  [/\brow\s*boat\b/gi, 'robot'],
  [/\brobbot\b/gi, 'robot'],
  [/\bzoom\s*in\s*to\b/gi, 'zoom in'],
  [/\bzooming\s*in\b/gi, 'zoom in'],
  [/\bzooming\s*out\b/gi, 'zoom out'],
  [/\bfull\s*screen\b/gi, 'fullscreen'],
  [/\bstep\s*by\s*step\b/gi, 'step by step'],
  [/\bfocus\s*mode\b/gi, 'focus mode'],
  [/\breal\s*photo\b/gi, 'real photo'],
  [/\bend\s*class\b/gi, 'end class'],
];

// Common Tamil/Tanglish classroom terms mapped to English equivalents for search & understanding
const TAMIL_PHRASE_MAP = [
  [/வணக்கம்/g, 'vanakkam'],
  [/நன்றி/g, 'thank you'],
  [/இப்போது\s+நாம்/g, 'now we move to'],
  [/அடுத்த\s+தலைப்பு/g, 'next topic is'],
  [/விளக்கு(ங்கள்)?/g, 'explain'],
  [/பெரிதாக்கு/g, 'zoom in'],
  [/சிறிதாக்கு/g, 'zoom out'],
  [/அடுத்தது/g, 'next'],
  [/முந்தையது/g, 'previous'],
  [/நிறுத்து/g, 'pause'],
  [/தொடர்/g, 'resume'],
  [/முடி(க்கலாம்)?/g, 'end class'],
  [/என்றால்\s+என்ன/g, 'what is'],
  [/ரோபோ(க்கள்)?/g, 'robots'],
  [/ஒளிச்சேர்க்கை/g, 'photosynthesis'],
  [/இலை(கள்)?/g, 'leaves'],
  [/பச்சையம்/g, 'chlorophyll'],
  [/இதயம்/g, 'human heart'],
  [/ராணுவம்/g, 'army'],
  [/சுத்தம்(\s*செய்ய)?/g, 'cleaning'],
  [/சூரிய\s*ஒளி/g, 'sunlight'],
  [/கருந்துளை/g, 'black hole'],
  [/புவி\s*ஈர்ப்பு/g, 'gravity'],
  [/அறிவியல்/g, 'science'],
];

const ROMANIZED_TAMIL_WORDS = new Set([
  'vanakkam', 'nandri', 'epdi', 'eppadi', 'enna', 'idhu', 'ithu', 'adhu', 'athu',
  'parunga', 'paarunga', 'kelunga', 'sollunga', 'mukkiyam', 'vilakkam', 'vilakku',
  'padam', 'paadam', 'namma', 'ippothu', 'ippo', 'aduthu', 'adutha', 'munnadi',
  'mudichidalam', 'theriyuma', 'puriyutha', 'purinjutha', 'seri', 'sari', 'aama',
  'illa', 'illai', 'rombha', 'romba', 'nalla', 'irukku', 'iruku', 'pannunga',
]);

/**
 * Normalizes phonetic mishearings and maps Tamil keywords for engine processing,
 * while preserving original text for display.
 */
export function normalizeTranscript(rawText) {
  if (!rawText) return '';
  let text = rawText.trim();
  for (const [pattern, replacement] of SOUND_ALIKE_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }
  for (const [pattern, replacement] of TAMIL_PHRASE_MAP) {
    text = text.replace(pattern, ` ${replacement} `);
  }
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Detects whether a sentence is English ('en'), Tamil ('ta'), or Mixed ('mixed').
 */
export function detectLanguage(rawText) {
  if (!rawText) return 'en';
  const hasTamilScript = /[\u0B80-\u0BFF]/.test(rawText);
  const words = rawText.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  const tamilWordCount = words.filter((w) => ROMANIZED_TAMIL_WORDS.has(w)).length;
  const hasEnglishWords = words.some((w) => !ROMANIZED_TAMIL_WORDS.has(w) && w.length > 2);

  if (hasTamilScript && hasEnglishWords) return 'mixed';
  if (hasTamilScript) return 'ta';
  if (tamilWordCount > 0 && hasEnglishWords) return 'mixed';
  if (tamilWordCount >= 2) return 'ta';
  return 'en';
}

export function formatLanguageLabel(lang) {
  if (lang === 'ta') return 'Tamil';
  if (lang === 'mixed') return 'Tamil + English';
  return 'English';
}

/**
 * Generates Tamil-friendly contextual prefix/note when class language is Tamil or Mixed.
 */
export function localizeBulletForTamil(bullet, index, lang) {
  if (lang === 'en') return bullet;
  const tamilPrefixes = ['முக்கிய புள்ளி', 'விளக்கம்', 'எடுத்துக்காட்டு'];
  const prefix = tamilPrefixes[index % tamilPrefixes.length];
  return `${prefix}: ${bullet}`;
}
