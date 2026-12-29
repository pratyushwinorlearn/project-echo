
export const HIGHLIGHT_COLORS = [
  {
    id: 'yellow',
    label: 'Yellow',
    hex: '#FFF0A8'
  },
  {
    id: 'green',
    label: 'Green',
    hex: '#D9F0DF'
  },
  {
    id: 'blue',
    label: 'Blue',
    hex: '#DCEBFF'
  },
  {
    id: 'pink',
    label: 'Pink',
    hex: '#F9DDE9'
  }
];

const VALID_COLORS = new Set(
  HIGHLIGHT_COLORS.map((color) => color.id)
);

const MAX_PHRASE_LENGTH = 160;
const WORD_CHARACTER = '[\\p{L}\\p{M}\\p{N}_]';
const STARTS_WITH_WORD_CHARACTER = new RegExp(`^${WORD_CHARACTER}`, 'u');
const ENDS_WITH_WORD_CHARACTER = new RegExp(`${WORD_CHARACTER}$`, 'u');

export function normalizeHighlights(highlights) {
  if (!Array.isArray(highlights)) return [];

  const byPhrase = new Map();

  for (const item of highlights) {
    if (!item || typeof item !== 'object') continue;

    const text = String(item.text || '')
      .replace(/\s+/g, ' ')
      .trim();

    const color = VALID_COLORS.has(item.color)
      ? item.color
      : 'yellow';

    if (!text || text.length > MAX_PHRASE_LENGTH) continue;

    // Older versions appended colors to the same phrase.
    byPhrase.set(text.toLocaleLowerCase(), {
      id: String(item.id || crypto.randomUUID()),
      text,
      color
    });
  }

  return [...byPhrase.values()];
}

/*
 * Find every occurrence of every highlighted phrase.
 *
 * Check word boundaries on the sides that touch word characters.
 */

export function getHighlightRanges(content, highlights = []) {
  const source = String(content || '');
  const normalized = normalizeHighlights(highlights);

  const ranges = [];

  for (const highlight of normalized) {
    const phrase = highlight.text;

    const literal = phrase
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/ /g, '\\s+');
    const leftBoundary = STARTS_WITH_WORD_CHARACTER.test(phrase)
      ? `(?<!${WORD_CHARACTER})`
      : '';
    const rightBoundary = ENDS_WITH_WORD_CHARACTER.test(phrase)
      ? `(?!${WORD_CHARACTER})`
      : '';
    const pattern = new RegExp(`${leftBoundary}${literal}${rightBoundary}`, 'giu');

    for (const match of source.matchAll(pattern)) {
      const start = match.index;
      const length = match[0].length;
      ranges.push({
        start,
        end: start + length,
        color: highlight.color,
        text: phrase,
        id: highlight.id,
        length
      });
    }
  }

  ranges.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;

    // Prefer the longest match when phrases overlap.
    return b.length - a.length;
  });

  return ranges;
}

/*
 * Returns the highlight touching a rendered text range.
 */

export function highlightAtRange(
  ranges,
  start,
  end
) {
  if (!Array.isArray(ranges)) return null;

  return (
    ranges.find((range) =>
      range.start < end &&
      range.end > start
    ) || null
  );
}

/*
 * Converts text to renderable pieces for the editor overlay.
 */

export function buildHighlightSegments(
  content,
  highlights = []
) {
  const source = String(content || '');

  if (!source) {
    return [];
  }

  const ranges = getHighlightRanges(
    source,
    highlights
  );

  if (!ranges.length) {
    return [{
      text: source,
      color: null
    }];
  }

  const segments = [];

  let cursor = 0;

  for (const range of ranges) {
    // Ignore ranges overlapping a previously rendered phrase.
    if (range.start < cursor) continue;

    if (range.start > cursor) {
      segments.push({
        text: source.slice(cursor, range.start),
        color: null
      });
    }

    segments.push({
      text: source.slice(range.start, range.end),
      color: range.color
    });

    cursor = range.end;
  }

  if (cursor < source.length) {
    segments.push({
      text: source.slice(cursor),
      color: null
    });
  }

  return segments;
}

export function addPhraseHighlight(
  currentHighlights,
  phrase,
  color = 'yellow'
) {
  const cleanPhrase = String(phrase || '')
    .replace(/\s+/g, ' ')
    .trim();
  const current = normalizeHighlights(currentHighlights);

  if (!cleanPhrase || cleanPhrase.length > MAX_PHRASE_LENGTH) return current;

  if (!VALID_COLORS.has(color)) {
    color = 'yellow';
  }

  const key = cleanPhrase.toLocaleLowerCase();
  const index = current.findIndex((item) => item.text.toLocaleLowerCase() === key);
  if (index !== -1) {
    current[index] = { ...current[index], color };
    return current;
  }

  return [
    ...current,
    {
      id: crypto.randomUUID(),
      text: cleanPhrase,
      color
    }
  ];
}

export function removePhraseHighlight(
  currentHighlights,
  phrase
) {
  const target = String(phrase || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase();

  return normalizeHighlights(currentHighlights).filter(
    (item) =>
      item.text.toLocaleLowerCase() !== target
  );
}
