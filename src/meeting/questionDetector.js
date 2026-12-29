
const QUESTION_PATTERNS = [
  /^(what|why|how|when|where|who|whom|whose|which)\b/i,

  /^(can|could|would|will|should|do|does|did|is|are|was|were|have|has|had)\s+(you|i|we|they|it|he|she|there|this|that)\s/i,

  /^(tell me|explain|describe|walk me through|give me|list|name|compare)\b/i
];

function cleanText(value) {
  return String(value || '')
    .replace(/^[\s"'“”‘’\-–—]+/, '')
    .replace(/[\s"'“”‘’]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isQuestionLike(text) {
  const words = text.match(/[\p{L}\p{N}]+/gu) || [];

  return words.length >= 3 && QUESTION_PATTERNS.some(
    (pattern) => pattern.test(text)
  );
}

export function extractQuestionCandidate(transcript) {
  // Split into sentences while preserving the actual question wording.
  const sentences = String(transcript || '')
    .split(/(?<=[.!?؟。！？])["'”’]*\s+|[\r\n]+/u)
    .map(cleanText)
    .filter(Boolean);

  const explicitQuestion = sentences.findLast(
    (sentence) => /[?؟？]$/u.test(sentence) && /[\p{L}\p{N}]/u.test(sentence)
  );
  return explicitQuestion ?? sentences.findLast(isQuestionLike) ?? null;
}
