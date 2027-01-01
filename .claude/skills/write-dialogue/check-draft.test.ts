import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { checkDraft } from './check-draft.ts';

test('the example has no errors', () => {
  expect(checkDraft(readFileSync(new URL('./example.md', import.meta.url), 'utf8'))).toEqual([]);
});

test('finds each broken limit', () => {
  const draft = [
    '## waiting',
    `GRANNY ASH (shy): ${'x'.repeat(91)}`,
    '* TIKK: One answer only.',
    'GRANNY ASH: Third bubble.',
    '* TIKK: A second choice.',
    'Tikk walks away.',
  ].join('\n');
  expect(checkDraft(draft)).toEqual([
    'line 2: 91 characters, the maximum is 90',
    'line 2: unknown expression "shy"',
    'line 5: a second choice in one conversation',
    'line 6: not a part or a bubble: Tikk walks away.',
    'waiting: 3/3 bubbles, not 1-2',
  ]);
});

test('accepts German letters, and a scene of any size', () => {
  expect(checkDraft('## cliffs\nBORR (shout): Großmütter, hört ihr das?')).toEqual([]);
});
