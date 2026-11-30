/**
 * Visual Fetcher & Caching Engine
 * Priority:
 * 1. Local cache (in-memory + localStorage)
 * 2. Wikipedia REST API (/api/rest_v1/page/summary/{query}) + Search fallback
 * 3. Pollinations.ai ONLY if needed AND >= 45s passed since last Pollinations call
 * 4. On 429 or rate-limit cooldown: immediate Fallback Template (Title + Icon + 3 bullets) + silent retry after 45s
 */

const CACHE_STORAGE_KEY = 'wavis_visual_cache_v1';
const POLLINATIONS_COOLDOWN_MS = 45000;

let memoryCache = loadCacheFromStorage();
let lastPollinationsTimestamp = 0;

function loadCacheFromStorage() {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveCacheToStorage() {
  try {
    const keys = Object.keys(memoryCache);
    if (keys.length > 40) {
      // Keep most recent 40 entries
      const trimmed = {};
      keys.slice(-40).forEach((k) => {
        trimmed[k] = memoryCache[k];
      });
      memoryCache = trimmed;
    }
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(memoryCache));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeCacheKey(query, format) {
  return `${query.toLowerCase().trim()}__${format || 'auto'}`;
}

/**
 * Fetches Wikipedia summary + thumbnail for a single exact or searched title.
 */
async function fetchWikipediaSummary(query) {
  if (!query || !query.trim()) return null;
  const cleanQuery = query.trim();

  // Try direct REST summary first
  const slug = encodeURIComponent(cleanQuery.replace(/\s+/g, '_'));
  try {
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`);
    if (res.ok) {
      const data = await res.json();
      if (data && data.type !== 'disambiguation' && data.extract) {
        return {
          title: data.title,
          description: data.description || '',
          extract: data.extract,
          imageUrl: data.originalimage?.source || data.thumbnail?.source || null,
          pageUrl: data.content_urls?.desktop?.page || null,
        };
      }
    }
  } catch {
    // Fall through to Wikipedia opensearch
  }

  // Fallback: Wikipedia search API to find closest real article
  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      cleanQuery
    )}&format=json&origin=*&srlimit=3`;
    const sRes = await fetch(searchUrl);
    if (sRes.ok) {
      const sData = await sRes.json();
      const firstHit = sData?.query?.search?.[0];
      if (firstHit?.title) {
        const hitSlug = encodeURIComponent(firstHit.title.replace(/\s+/g, '_'));
        const sumRes = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${hitSlug}`);
        if (sumRes.ok) {
          const data = await sumRes.json();
          if (data && data.extract) {
            return {
              title: data.title,
              description: data.description || '',
              extract: data.extract,
              imageUrl: data.originalimage?.source || data.thumbnail?.source || null,
              pageUrl: data.content_urls?.desktop?.page || null,
            };
          }
        }
      }
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Splits a Wikipedia extract or topic context into 3 clean educational bullet points.
 */
export function buildThreeBullets(extract, mainTopic, subTopic) {
  if (extract) {
    const sentences = extract
      .replace(/\([^)]*\)/g, '')
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 25 && s.length < 220);

    if (sentences.length >= 3) {
      return sentences.slice(0, 3);
    }
    if (sentences.length > 0) {
      const padded = [...sentences];
      while (padded.length < 3) {
        if (padded.length === 1) {
          padded.push(`${mainTopic}${subTopic && subTopic !== 'Overview' ? ` (${subTopic})` : ''} plays a vital role in real-world applications.`);
        } else {
          padded.push(`Key takeaway: Understand how ${subTopic && subTopic !== 'Overview' ? subTopic : mainTopic} connects to the broader concept.`);
        }
      }
      return padded;
    }
  }

  const label = subTopic && subTopic !== 'Overview' ? `${mainTopic}: ${subTopic}` : mainTopic;
  return [
    `${label} is a core concept explained step by step during this lesson.`,
    `Observe the main components, function, and real-world impact of ${label}.`,
    `Ask "Hey Wav, explain this" or "Hey Wav, give example" anytime to dive deeper.`,
  ];
}

/**
 * Generates 4 structured steps for Step-by-Step mode from Wikipedia extract or topic.
 */
export function buildFourSteps(extract, mainTopic, subTopic) {
  const focus = subTopic && subTopic !== 'Overview' ? `${mainTopic} — ${subTopic}` : mainTopic;
  if (extract) {
    const sentences = extract
      .replace(/\([^)]*\)/g, '')
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 18);

    if (sentences.length >= 4) {
      return [
        { step: 1, title: 'Core Definition', detail: sentences[0] },
        { step: 2, title: 'How It Works', detail: sentences[1] },
        { step: 3, title: 'Key Mechanism', detail: sentences[2] },
        { step: 4, title: 'Real-World Impact', detail: sentences[3] },
      ];
    }
  }

  return [
    { step: 1, title: `Introduction to ${focus}`, detail: `Identify what ${focus} is and why it matters in this topic.` },
    { step: 2, title: 'Core Structure & Input', detail: `Examine the essential parts or inputs that drive ${focus}.` },
    { step: 3, title: 'Active Process', detail: `Trace how ${focus} transforms inputs into measurable output.` },
    { step: 4, title: 'Application & Summary', detail: `Connect ${focus} to real-life examples and classroom takeaways.` },
  ];
}

/**
 * Generates chart data for Chart.js when format === 'chart'.
 */
export function buildChartData(mainTopic, subTopic, extract = '') {
  // Try to extract numeric percentages/values from extract or sentence
  const percentMatches = [...(extract || '').matchAll(/(\d+(?:\.\d+)?)\s*%/g)].slice(0, 4);
  if (percentMatches.length >= 2) {
    const vals = percentMatches.map((m) => parseFloat(m[1]));
    const sum = vals.reduce((a, b) => a + b, 0);
    if (sum < 100 && vals.length < 4) vals.push(Math.round((100 - sum) * 10) / 10);
    return {
      labels: vals.map((_, idx) => `Factor ${idx + 1}`),
      values: vals,
      unit: '%',
      title: `${mainTopic} — ${subTopic || 'Key Metrics'}`,
    };
  }

  // Topic-aware illustrative classroom chart
  const lower = `${mainTopic} ${subTopic}`.toLowerCase();
  if (lower.includes('photosynthesis')) {
    return {
      labels: ['Light Reaction', 'CO₂ Uptake', 'Glucose Output', 'O₂ Release'],
      values: [85, 72, 68, 78],
      unit: 'Efficiency %',
      title: 'Photosynthesis Activity Factors',
    };
  }
  if (lower.includes('robot')) {
    return {
      labels: ['Manufacturing', 'Cleaning', 'Healthcare', 'Defense / Army', 'Logistics'],
      values: [42, 24, 14, 12, 8],
      unit: 'Share %',
      title: 'Global Robotics Deployment by Sector',
    };
  }
  if (lower.includes('heart')) {
    return {
      labels: ['Rest (BPM)', 'Walking', 'Jogging', 'Peak Exercise'],
      values: [72, 98, 135, 170],
      unit: 'BPM',
      title: 'Human Heart Rate Across Activity Levels',
    };
  }

  return {
    labels: ['Stage 1', 'Stage 2', 'Stage 3', 'Stage 4'],
    values: [25, 55, 78, 95],
    unit: 'Index',
    title: `${mainTopic}${subTopic && subTopic !== 'Overview' ? ` — ${subTopic}` : ''} Progression`,
  };
}

/**
 * Generates timeline milestones when format === 'timeline'.
 */
export function buildTimelineData(mainTopic, subTopic, extract = '') {
  const yearMatches = [...(extract || '').matchAll(/\b(1[5-9]\d{2}|20[0-2]\d)\b([^.!?]*[.!?])/g)].slice(0, 4);
  if (yearMatches.length >= 2) {
    return yearMatches.map((m) => ({
      year: m[1],
      event: `${m[1]}${m[2]}`.trim(),
    }));
  }

  const label = subTopic && subTopic !== 'Overview' ? `${mainTopic} (${subTopic})` : mainTopic;
  return [
    { year: 'Phase 1', event: `Early origins and foundational discovery of ${label}.` },
    { year: 'Phase 2', event: `Scientific breakthroughs and core principles established.` },
    { year: 'Phase 3', event: `Modern adoption and practical transformation across society.` },
    { year: 'Today', event: `Current innovations and future direction of ${label}.` },
  ];
}

/**
 * Builds Pollinations URL and tests availability respecting the 45-second cooldown + 429 handling.
 */
export function buildPollinationsUrl(query, format) {
  const styleSuffix =
    format === 'photo'
      ? 'realistic educational photograph clean white sky blue background'
      : 'diagram educational clean sky blue white';
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(`${query} ${styleSuffix}`)}?width=960&height=600&nologo=true`;
}

export function canAttemptPollinationsNow() {
  if (lastPollinationsTimestamp === 0) return true;
  return Date.now() - lastPollinationsTimestamp >= POLLINATIONS_COOLDOWN_MS;
}

export function getRemainingPollinationsWaitMs() {
  if (lastPollinationsTimestamp === 0) return 0;
  const elapsed = Date.now() - lastPollinationsTimestamp;
  return Math.max(0, POLLINATIONS_COOLDOWN_MS - elapsed);
}

/**
 * Attempts to load a Pollinations image via fetch/Image without throwing limit errors.
 * Returns { ok: boolean, url?: string, rateLimited?: boolean }
 */
export async function tryFetchPollinationsImage(query, format) {
  if (!canAttemptPollinationsNow()) {
    return { ok: false, rateLimited: true };
  }

  lastPollinationsTimestamp = Date.now();
  const url = buildPollinationsUrl(query, format);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.status === 429 || !res.ok) {
      return { ok: false, rateLimited: res.status === 429 };
    }

    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) {
      return { ok: false, rateLimited: false };
    }

    // Cache the remote URL since it succeeded
    return { ok: true, url };
  } catch {
    return { ok: false, rateLimited: false };
  }
}

/**
 * Main visual resolution entry point:
 * 1. Checks cache
 * 2. Queries Wikipedia first (sub-topic specific, then combined query, then main topic)
 * 3. Only uses Pollinations if needed (no Wiki image or diagram explicitly requested) & 45s passed
 * 4. Always returns a complete visual object (never blank, never throws limit errors)
 */
export async function fetchVisualForTopic({
  mainTopic,
  subTopic,
  searchQuery,
  wikiQuery,
  format = 'photo',
  preferPollinations = false,
}) {
  const effectiveQuery = searchQuery || `${mainTopic} ${subTopic || ''}`.trim();
  const cacheKey = normalizeCacheKey(effectiveQuery, format);

  if (memoryCache[cacheKey]) {
    return { ...memoryCache[cacheKey], fromCache: true };
  }

  // Step 1: Wikipedia First!
  // Try specific searchQuery first, then subTopic (if specific like Chlorophyll), then mainTopic
  const candidates = [];
  if (subTopic && !['Overview', 'Introduction'].includes(subTopic)) {
    candidates.push(`${mainTopic} ${subTopic}`);
    if (subTopic.split(' ').length <= 2) {
      candidates.push(subTopic);
    }
  }
  if (wikiQuery && !candidates.includes(wikiQuery)) candidates.push(wikiQuery);
  if (mainTopic && !candidates.includes(mainTopic)) candidates.push(mainTopic);

  let bestWiki = null;
  let wikiWithImage = null;

  for (const cand of candidates) {
    const res = await fetchWikipediaSummary(cand);
    if (res) {
      if (!bestWiki) bestWiki = res;
      if (res.imageUrl && !wikiWithImage) {
        wikiWithImage = res;
        break;
      }
    }
  }

  const chosenWiki = wikiWithImage || bestWiki;
  let finalImageUrl = chosenWiki?.imageUrl || null;
  let imageSource = finalImageUrl ? 'wikipedia' : 'template';
  let needsPollinationsRetry = false;

  // Step 2: Pollinations ONLY if needed (no Wiki image, or diagram requested & Wiki doesn't match sub-topic action well) AND 45s passed
  const needsCustomDiagram =
    !finalImageUrl || (preferPollinations && format === 'diagram');

  if (needsCustomDiagram) {
    if (canAttemptPollinationsNow()) {
      const polRes = await tryFetchPollinationsImage(effectiveQuery, format);
      if (polRes.ok && polRes.url) {
        finalImageUrl = polRes.url;
        imageSource = 'pollinations';
      } else {
        needsPollinationsRetry = true;
      }
    } else {
      needsPollinationsRetry = true;
    }
  }

  const extract = chosenWiki?.extract || '';
  const bullets = buildThreeBullets(extract, mainTopic, subTopic);
  const steps = buildFourSteps(extract, mainTopic, subTopic);
  const chartData = buildChartData(mainTopic, subTopic, extract);
  const timelineData = buildTimelineData(mainTopic, subTopic, extract);

  const result = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    mainTopic,
    subTopic: subTopic || 'Overview',
    searchQuery: effectiveQuery,
    title: chosenWiki?.title || (subTopic && subTopic !== 'Overview' ? `${mainTopic}: ${subTopic}` : mainTopic),
    subtitle: chosenWiki?.description || `${mainTopic} • ${subTopic || 'Concept'}`,
    extract: extract || bullets.join(' '),
    bullets,
    steps,
    chartData,
    timelineData,
    imageUrl: finalImageUrl,
    imageSource,
    format,
    wikiPageUrl: chosenWiki?.pageUrl || null,
    needsPollinationsRetry,
    timestamp: Date.now(),
  };

  // Cache result (if it has an image or complete wiki summary)
  if (result.imageUrl || result.extract) {
    memoryCache[cacheKey] = result;
    saveCacheToStorage();
  }

  return result;
}
