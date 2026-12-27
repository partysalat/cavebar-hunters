// PROTOTYPE - throwaway. Quick-time events (QTEs) for variant D (JK-6). No three.js imports.
// A QTE is a short list of prompts. The owner of the Hero presses ok at the right moment.
// All QTE times are in real milliseconds. World slow motion is only a look (the renderer reads
// QTE_TUNE.slow). So the slow-motion factor does not change how hard a press is.

import type { PlayerIndex } from './core';

export const QTE_TUNE = {
  window: 280, // ms: width of the press window on a ring or marker prompt
  dodgeWindow: 240, // ms: width of the press window on a "Dodge!" prompt
  ringLead: 900, // ms from prompt start to the perfect moment (ring closes)
  dodgeLead: 650, // ms from prompt start to the perfect moment on a dodge
  markerPeriod: 1800, // ms for one full sweep of the Eye Shot marker (there and back)
  mashNeed: 6, // presses needed on a mash prompt
  mashTime: 1500, // ms for a mash prompt
  slow: 0.2, // world time scale during a QTE (look only)
  aiRate: 0.6, // AI Heroes: chance that one prompt succeeds
  intro: 450, // ms of camera punch-in before the first prompt
  feedback: 380, // ms of "Nice!" or "Miss!" after each prompt
  outro: 420, // ms before the camera goes back
};

export type QteKind = 'ride' | 'eye' | 'snare' | 'leap' | 'dodge';
export type PromptKind = 'ring' | 'marker' | 'mash';

export interface Prompt {
  kind: PromptKind;
  label: string; // short text over the prompt, for example "Grab the neck!"
}

export interface Qte {
  kind: QteKind;
  owner: PlayerIndex | null; // null = AI Hero: auto result with QTE_TUNE.aiRate
  hero: string;
  dino: string;
  heroes: string[]; // dodge on an area attack: all Heroes of this owner in the area
  prompts: Prompt[];
  stopOnMiss: boolean; // Dino Ride: a miss throws the Hero off
  idx: number;
  phase: 'intro' | 'prompt' | 'feedback' | 'outro' | 'done';
  t: number; // ms in the current phase
  presses: number; // mash count
  results: boolean[];
  text: string; // feedback text
  offset: number; // ms: press time minus perfect time of the last press (for the HUD)
}

export const QTE_NAME: Record<QteKind, string> = {
  ride: 'Dino Ride',
  eye: 'Eye Shot',
  snare: 'Tail Snare',
  leap: 'Spirit Leap',
  dodge: 'Dodge!',
};

const PROMPTS: Record<QteKind, Prompt[]> = {
  ride: [
    { kind: 'ring', label: 'Jump on!' },
    { kind: 'ring', label: 'Grab the neck!' },
    { kind: 'mash', label: 'Hold on! MASH' },
  ],
  eye: [{ kind: 'marker', label: 'Aim for the eye!' }],
  snare: [
    { kind: 'ring', label: 'Throw the lasso!' },
    { kind: 'ring', label: 'Pull!' },
  ],
  leap: [{ kind: 'ring', label: 'Leap!' }],
  dodge: [{ kind: 'ring', label: 'DODGE!' }],
};

export function makeQte(kind: QteKind, owner: PlayerIndex | null, hero: string, dino: string, heroes: string[] = [hero]): Qte {
  return {
    kind,
    owner,
    hero,
    dino,
    heroes,
    prompts: PROMPTS[kind],
    stopOnMiss: kind === 'ride',
    idx: 0,
    phase: kind === 'dodge' ? 'prompt' : 'intro', // a dodge has no intro: it must be quick
    t: 0,
    presses: 0,
    results: [],
    text: '',
    offset: 0,
  };
}

const lead = (q: Qte) => (q.kind === 'dodge' ? QTE_TUNE.dodgeLead : QTE_TUNE.ringLead);
const win = (q: Qte) => (q.kind === 'dodge' ? QTE_TUNE.dodgeWindow : QTE_TUNE.window);

// Marker prompt: the marker sweeps from 0 to 1 and back. The eye is at 0.5, so the marker crosses
// it twice per period. The player has two full periods (four crossings).
export function markerPos(t: number): number {
  const p = (t % QTE_TUNE.markerPeriod) / QTE_TUNE.markerPeriod;
  return p < 0.5 ? p * 2 : 2 - p * 2;
}
// ms from t to the nearest eye crossing (crossings at period/4 and 3*period/4).
function markerOffset(t: number): number {
  const q = QTE_TUNE.markerPeriod / 2;
  const phase = (t - QTE_TUNE.markerPeriod / 4) % q;
  return phase > q / 2 ? phase - q : phase;
}

function finishPrompt(q: Qte, ok: boolean, text: string) {
  q.results.push(ok);
  q.text = text;
  q.phase = 'feedback';
  q.t = 0;
}

// Advances the QTE by realMs. `press` = the owner pressed ok this frame.
// `auto` = a success rate for an AI Hero or a headless run: the prompt resolves at once.
// Returns true when the QTE is done.
export function stepQte(q: Qte, realMs: number, press: boolean, auto: number | null = null): boolean {
  if (q.phase === 'done') return true;
  q.t += realMs;
  const p = q.prompts[q.idx];
  if (q.phase === 'intro') {
    if (q.t >= QTE_TUNE.intro) {
      q.phase = 'prompt';
      q.t = 0;
      q.presses = 0;
    }
    return false;
  }
  if (q.phase === 'prompt') {
    if (auto !== null) {
      // Auto result: wait until the perfect moment, so the camera still shows the move.
      const at = p.kind === 'marker' ? QTE_TUNE.markerPeriod / 4 : p.kind === 'mash' ? QTE_TUNE.mashTime * 0.6 : lead(q);
      if (q.t >= at) {
        const ok = Math.random() < auto;
        finishPrompt(q, ok, ok ? 'Nice!' : 'Miss!');
      }
      return false;
    }
    if (p.kind === 'ring') {
      const off = q.t - lead(q);
      if (press) {
        q.offset = off;
        const ok = Math.abs(off) <= win(q) / 2;
        finishPrompt(q, ok, ok ? (Math.abs(off) < win(q) / 6 ? 'Perfect!' : 'Nice!') : off < 0 ? 'Too early!' : 'Too late!');
      } else if (off > win(q) / 2) finishPrompt(q, false, 'Too late!');
    } else if (p.kind === 'marker') {
      if (press) {
        const off = markerOffset(q.t);
        q.offset = off;
        const ok = Math.abs(off) <= QTE_TUNE.window / 2;
        finishPrompt(q, ok, ok ? (Math.abs(off) < QTE_TUNE.window / 6 ? 'Bullseye!' : 'Hit the eye!') : 'Missed the eye!');
      } else if (q.t > QTE_TUNE.markerPeriod * 2) finishPrompt(q, false, 'Too slow!');
    } else {
      if (press) q.presses++;
      if (q.presses >= QTE_TUNE.mashNeed) finishPrompt(q, true, 'Held on!');
      else if (q.t > QTE_TUNE.mashTime) finishPrompt(q, false, 'Thrown off!');
    }
    return false;
  }
  if (q.phase === 'feedback') {
    if (q.t < QTE_TUNE.feedback) return false;
    const last = q.results[q.results.length - 1];
    q.idx++;
    q.t = 0;
    q.presses = 0;
    if (q.idx >= q.prompts.length || (q.stopOnMiss && !last)) q.phase = q.kind === 'dodge' ? 'done' : 'outro';
    else q.phase = 'prompt';
    return q.phase === 'done';
  }
  if (q.phase === 'outro' && q.t >= QTE_TUNE.outro) q.phase = 'done';
  return q.phase === 'done';
}

export const qteSuccesses = (q: Qte) => q.results.filter(Boolean).length;
export const qteAllOk = (q: Qte) => q.results.length === q.prompts.length && q.results.every(Boolean);

// For the renderer: what to draw for the current prompt.
export interface QteView {
  title: string;
  label: string;
  kind: PromptKind | null; // null in intro, feedback and outro
  ring: number; // ring prompt: 1 = start size, 0 = closed (perfect). Below 0 = late.
  inWindow: boolean;
  marker: number; // marker prompt: 0..1, the eye is at 0.5
  zone: number; // marker prompt: half width of the eye zone in 0..1 units
  mash: number; // mash prompt: 0..1 of the presses needed
  timeLeft: number; // 0..1 for mash and marker prompts
  text: string;
  ok: boolean | null; // result of the last prompt in feedback
  step: string; // "2/3"
}

export function qteView(q: Qte): QteView {
  const p = q.prompts[Math.min(q.idx, q.prompts.length - 1)];
  const v: QteView = {
    title: QTE_NAME[q.kind],
    label: p.label,
    kind: q.phase === 'prompt' ? p.kind : null,
    ring: 1,
    inWindow: false,
    marker: 0,
    zone: QTE_TUNE.window / 2 / (QTE_TUNE.markerPeriod / 2),
    mash: 0,
    timeLeft: 1,
    text: q.phase === 'feedback' || q.phase === 'outro' ? q.text : '',
    ok: q.phase === 'feedback' || q.phase === 'outro' ? (q.results[q.results.length - 1] ?? null) : null,
    step: `${Math.min(q.idx + 1, q.prompts.length)}/${q.prompts.length}`,
  };
  if (q.phase !== 'prompt') return v;
  if (p.kind === 'ring') {
    v.ring = 1 - q.t / lead(q);
    v.inWindow = Math.abs(q.t - lead(q)) <= win(q) / 2;
  } else if (p.kind === 'marker') {
    v.marker = markerPos(q.t);
    v.inWindow = Math.abs(markerOffset(q.t)) <= QTE_TUNE.window / 2;
    v.timeLeft = Math.max(0, 1 - q.t / (QTE_TUNE.markerPeriod * 2));
  } else {
    v.mash = q.presses / QTE_TUNE.mashNeed;
    v.timeLeft = Math.max(0, 1 - q.t / QTE_TUNE.mashTime);
  }
  return v;
}
