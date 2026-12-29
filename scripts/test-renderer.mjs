import assert from 'node:assert/strict';
import test from 'node:test';
import { extractQuestionCandidate } from '../src/meeting/questionDetector.js';
import {
  addPhraseHighlight,
  buildHighlightSegments,
  getHighlightRanges,
  highlightAtRange
} from '../src/scripts/highlightUtils.js';

test('explicit questions take priority even when short', () => {
  assert.equal(extractQuestionCandidate('Why?'), 'Why?');
  assert.equal(
    extractQuestionCandidate('Does it work? We know how it works.'),
    'Does it work?'
  );
  assert.equal(
    extractQuestionCandidate('Does it work? “When does it start?” Explain the setup.'),
    'When does it start?'
  );
  assert.equal(extractQuestionCandidate('???'), null);
});

test('question detection keeps direct unpunctuated requests and skips statements', () => {
  assert.equal(extractQuestionCandidate('Does it work'), 'Does it work');
  assert.equal(extractQuestionCandidate('I already know how it works.'), null);
  assert.equal(extractQuestionCandidate('This is what we plan to ship.'), null);
  assert.equal(
    extractQuestionCandidate('Thanks everyone\nWalk me through the setup'),
    'Walk me through the setup'
  );
  assert.equal(extractQuestionCandidate('Can you explain the setup'), 'Can you explain the setup');
});

test('highlight matching keeps original offsets and treats phrases as literal text', () => {
  const source = 'İstanbul, THIS  LINE, this\nline, this liner, and C++.';
  const highlights = addPhraseHighlight(addPhraseHighlight([], 'this line'), 'C++', 'green');
  const ranges = getHighlightRanges(source, highlights);

  assert.deepEqual(
    ranges.map(({ start, end }) => source.slice(start, end)),
    ['THIS  LINE', 'this\nline', 'C++']
  );
  assert.equal(highlightAtRange(ranges, 10, 14)?.color, 'yellow');
  const segments = buildHighlightSegments(source, highlights);
  assert.equal(segments.map(({ text }) => text).join(''), source);
  assert.deepEqual(segments.filter(({ color }) => color).map(({ text }) => text), [
    'THIS  LINE', 'this\nline', 'C++'
  ]);
});

test('recoloring replaces a phrase color and resolves older duplicate entries', () => {
  const yellow = { id: 'original', text: 'Deployment Plan', color: 'yellow' };
  const green = { id: 'other', text: 'Testing', color: 'green' };
  const current = [yellow, green];
  const recolored = addPhraseHighlight(current, 'deployment\n plan', 'blue');
  assert.deepEqual(recolored, [{ ...yellow, color: 'blue' }, green]);
  assert.equal(yellow.color, 'yellow');

  const old = [...current, { id: 'older-blue', text: 'deployment plan', color: 'blue' }];
  const ranges = getHighlightRanges('Deployment plan and testing', old);
  assert.deepEqual(ranges.map(({ color }) => color), ['blue', 'green']);
  assert.deepEqual(
    addPhraseHighlight(old, 'Deployment plan', 'pink').map(({ color }) => color),
    ['pink', 'green']
  );
});
