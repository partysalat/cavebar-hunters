// Checks a dialogue draft against the limits in docs/agents/quests.md.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const EXPRESSIONS = ['calm', 'happy', 'fierce', 'shout', 'hurt', 'surprised', 'worried'];
const BUBBLES: Record<string, [min: number, max: number]> = {
  offer: [6, 10],
  waiting: [1, 2],
  served: [4, 6],
  later: [1, 2],
  after_feast: [1, 2],
};

export function checkDraft(draft: string): string[] {
  const errors: string[] = [];
  const parts: { name: string; shared: number; answers: number[]; joined: boolean }[] = [];

  draft.split(/\r?\n/).forEach((line, i) => {
    const error = (text: string) => errors.push(`line ${i + 1}: ${text}`);
    if (!line.trim()) return;
    if (line.startsWith('## ')) {
      parts.push({ name: line.slice(3).trim(), shared: 0, answers: [], joined: false });
      return;
    }
    const part = parts.at(-1);
    const bubble = /^(\* | {2})?\p{Lu}[\p{Lu} ]*(?: \((\w+)\))?: (.+)$/u.exec(line);
    if (!part || !bubble) return error(`not a part or a bubble: ${line}`);

    const [, prefix, expression, text] = bubble;
    if (text.length > 90) error(`${text.length} characters, the maximum is 90`);
    if (expression && !EXPRESSIONS.includes(expression)) error(`unknown expression "${expression}"`);
    if (prefix === '* ') {
      if (part.joined) error('a second choice in one conversation');
      part.answers.push(1);
    } else if (prefix) {
      if (!part.answers.length || part.joined) error('a reaction without an answer');
      else part.answers[part.answers.length - 1]++;
    } else {
      part.shared++;
      part.joined = part.answers.length > 0;
    }
  });

  if (!parts.length) errors.push('no conversation');
  for (const { name, shared, answers } of parts) {
    if (answers.length === 1 || answers.length > 3) errors.push(`${name}: ${answers.length} answers, not 2-3`);
    const [min, max] = BUBBLES[name] ?? [1, Infinity];
    const paths = (answers.length ? answers : [0]).map((n) => shared + n);
    if (Math.min(...paths) < min || Math.max(...paths) > max) {
      errors.push(`${name}: ${paths.join('/')} bubbles, not ${min}-${max}`);
    }
  }
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const errors = checkDraft(readFileSync(process.argv[2], 'utf8'));
  console.log(errors.join('\n') || 'No errors');
  process.exitCode = errors.length ? 1 : 0;
}
