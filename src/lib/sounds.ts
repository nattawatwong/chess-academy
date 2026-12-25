import { readStore, writeStore } from './storage';

export type SoundKind = 'move' | 'capture' | 'check' | 'castle' | 'promote' | 'win' | 'lose' | 'click' | 'correct' | 'wrong' | 'notify';

let enabled = readStore<boolean>('sound', true);
let ctx: AudioContext | null = null;

export function isSoundEnabled(): boolean {
  return enabled;
}

export function setSoundEnabled(on: boolean) {
  enabled = on;
  writeStore('sound', on);
  if (on) playSound('click');
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, duration: number, type: OscillatorType, gain: number, slideTo?: number) {
  const c = getCtx();
  if (!c) return;
  const t0 = c.currentTime + start;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(g).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function noise(start: number, duration: number, gain: number, freq: number, q = 1) {
  const c = getCtx();
  if (!c) return;
  const t0 = c.currentTime + start;
  const len = Math.max(1, Math.floor(c.sampleRate * duration));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  src.connect(filter).connect(g).connect(c.destination);
  src.start(t0);
}

export function playSound(kind: SoundKind) {
  if (!enabled) return;
  try {
    switch (kind) {
      case 'move':
        noise(0, 0.055, 0.22, 950, 1.2);
        tone(190, 0, 0.07, 'sine', 0.1, 120);
        break;
      case 'capture':
        noise(0, 0.09, 0.32, 620, 0.9);
        tone(140, 0, 0.11, 'triangle', 0.18, 70);
        break;
      case 'castle':
        noise(0, 0.055, 0.2, 950, 1.2);
        noise(0.09, 0.06, 0.22, 800, 1.1);
        break;
      case 'check':
        tone(660, 0, 0.11, 'triangle', 0.11);
        tone(880, 0.1, 0.16, 'triangle', 0.11);
        break;
      case 'promote':
        tone(523, 0, 0.12, 'sine', 0.12);
        tone(659, 0.09, 0.12, 'sine', 0.12);
        tone(784, 0.18, 0.2, 'sine', 0.13);
        break;
      case 'win':
        [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.24, 'triangle', 0.12));
        break;
      case 'lose':
        [392, 330, 262].forEach((f, i) => tone(f, i * 0.14, 0.3, 'sine', 0.12));
        break;
      case 'click':
        noise(0, 0.025, 0.1, 1600, 1.5);
        break;
      case 'correct':
        tone(660, 0, 0.1, 'sine', 0.1);
        tone(990, 0.08, 0.16, 'sine', 0.1);
        break;
      case 'wrong':
        tone(220, 0, 0.14, 'sawtooth', 0.05, 160);
        break;
      case 'notify':
        tone(740, 0, 0.09, 'sine', 0.08);
        tone(988, 0.08, 0.12, 'sine', 0.08);
        break;
    }
  } catch {
    /* audio not available */
  }
}

export function soundForMove(move: { captured?: string; san?: string; promotion?: string; flags?: string }): SoundKind {
  const san = move.san ?? '';
  if (san.includes('#')) return 'check';
  if (san.includes('+')) return 'check';
  if (san.includes('O-O')) return 'castle';
  if (move.promotion || san.includes('=')) return 'promote';
  if (move.captured || san.includes('x')) return 'capture';
  return 'move';
}
