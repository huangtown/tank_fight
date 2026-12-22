const sound = (() => {
  'use strict';

  let context;
  let noise;
  let output;
  let revision = 0;
  const lastPlayed = new Map();

  function init() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    context = new Audio();
    noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.35), context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }

  async function setEnabled(next) {
    const request = ++revision;
    if (!next) {
      // Cut queued arpeggios too, so re-enabling never revives a previous match.
      output?.disconnect();
      output = null;
      lastPlayed.clear();
      return false;
    }
    try {
      if (!context || context.state === 'closed') init();
      if (context.state !== 'running') await context.resume();
      if (request !== revision) return Boolean(output);
      if (context.state !== 'running') return false;
      if (!output) {
        output = context.createDynamicsCompressor();
        output.threshold.value = -14;
        output.knee.value = 8;
        output.ratio.value = 8;
        output.attack.value = 0.003;
        output.release.value = 0.12;
        output.connect(context.destination);
        play('select');
      }
      return true;
    } catch {
      if (request === revision) {
        output?.disconnect();
        output = null;
      }
      return Boolean(output);
    }
  }

  function voice(source, duration, peak, delay = 0, filter) {
    const start = context.currentTime + delay;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    if (filter) source.connect(filter).connect(gain);
    else source.connect(gain);
    gain.connect(output);
    source.start(start);
    source.stop(start + duration);
  }

  function tone(shape, from, to, duration, peak, delay = 0) {
    const oscillator = context.createOscillator();
    const start = context.currentTime + delay;
    oscillator.type = shape;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
    voice(oscillator, duration, peak, delay);
  }

  function burst(cutoff, duration, peak) {
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    voice(source, duration, peak, 0, filter);
  }

  function melody(notes, beat, peak = 0.045) {
    notes.forEach((hz, i) => {
      const length = beat * (i === notes.length - 1 ? 3 : 1.6);
      tone('square', hz, hz, length, peak, i * beat);
      tone('triangle', hz / 2, hz / 2, length, peak * 1.8, i * beat);
    });
  }

  function play(name) {
    if (!output || context.state !== 'running') return;
    switch (name) {
      case 'select': melody([659, 988], 0.044, 0.032); break;
      case 'start': melody([330, 494, 659, 988], 0.078); break;
      case 'pause': melody([587, 392], 0.075); break;
      case 'resume': melody([392, 587], 0.075); break;
      case 'win': melody([523, 659, 784, 1047, 784, 1047, 1319], 0.098, 0.06); break;
      case 'lose': melody([392, 330, 311, 233, 196], 0.135, 0.055); break;
    }
  }

  function ready(key, interval) {
    const now = context.currentTime;
    if (now - (lastPlayed.get(key) ?? -Infinity) < interval) return false;
    lastPlayed.set(key, now);
    return true;
  }

  function itemCue(kind) {
    switch (kind) {
      case 'laser':
        tone('sawtooth', 1480, 136, 0.24, 0.054);
        tone('triangle', 740, 68, 0.27, 0.13);
        break;
      case 'gatling':
        tone('triangle', 80, 380, 0.22, 0.11);
        burst(1700, 0.14, 0.095);
        break;
      case 'missile':
        burst(1150, 0.33, 0.19);
        tone('sawtooth', 96, 480, 0.29, 0.055);
        break;
      case 'frag':
        burst(2400, 0.085, 0.13);
        tone('square', 310, 82, 0.14, 0.047);
        break;
      case 'mine':
        tone('triangle', 125, 58, 0.12, 0.15);
        tone('square', 784, 784, 0.095, 0.035, 0.08);
        break;
      case 'reflect':
        melody([523, 784, 1047], 0.058, 0.035);
        tone('sine', 262, 1047, 0.26, 0.085);
        break;
      case 'infinite':
        melody([440, 659, 880, 1319], 0.05, 0.032);
        break;
    }
  }

  function abilityCue(skill) {
    switch (skill) {
      case 'dash':
        burst(1850, 0.26, 0.19);
        tone('sawtooth', 68, 320, 0.26, 0.065);
        break;
      case 'shield':
        tone('triangle', 166, 664, 0.36, 0.14);
        melody([330, 494, 660], 0.086, 0.04);
        break;
      case 'blast':
      case 'frost':
        tone('triangle', 240, 1200, 0.3, 0.14);
        melody(skill === 'frost' ? [1175, 988, 784, 587] : [587, 784, 1175], 0.067, 0.032);
        break;
      case 'timeRewind':
      case 'rewind':
        tone('sawtooth', 1080, 145, 0.42, 0.052);
        tone('triangle', 660, 196, 0.38, 0.075, 0.035);
        melody([1047, 784, 587, 392], 0.052, 0.022);
        break;
      case 'mirror':
      case 'reflection':
        tone('sine', 880, 1760, 0.17, 0.045);
        melody([784, 1175, 1568], 0.044, 0.023);
        tone('triangle', 1568, 784, 0.22, 0.037, 0.12);
        break;
      case 'shockwave':
      case 'pulse':
        burst(680, 0.33, 0.22);
        tone('sine', 74, 32, 0.38, 0.18);
        tone('triangle', 174, 55, 0.23, 0.06, 0.035);
        break;
      case 'rail':
        tone('sawtooth', 170, 2200, 0.12, 0.046);
        tone('square', 680, 210, 0.19, 0.028, 0.035);
        burst(3200, 0.12, 0.07);
        break;
      case 'overdrive':
        tone('sawtooth', 62, 390, 0.36, 0.055);
        tone('square', 124, 780, 0.31, 0.025, 0.045);
        melody([330, 494, 740], 0.062, 0.02);
        break;
      case 'reload':
        tone('square', 720, 380, 0.045, 0.024);
        tone('square', 1040, 560, 0.052, 0.02, 0.075);
        melody([659, 988], 0.055, 0.022);
        break;
      case 'repair':
        tone('sine', 330, 660, 0.42, 0.105);
        melody([523, 659, 784, 1047], 0.082, 0.028);
        break;
      case 'volley':
        burst(2300, 0.17, 0.16);
        tone('triangle', 230, 51, 0.21, 0.185);
        for (let i = 0; i < 3; i++) tone('square', 510 + i * 115, 135, 0.08, 0.03, i * 0.026);
        break;
    }
  }

  function event({ type, team, kind, source, index, skill }) {
    if (!output || context.state !== 'running') return;
    switch (type) {
      case 'pickup':
        if (team === 'player') melody([659, 880, 1319], 0.045, 0.032);
        break;
      case 'item':
        if (team === 'player') itemCue(kind);
        break;
      case 'empty':
        if (team === 'player' && ready('empty', 0.45)) tone('square', 245, 125, 0.05, 0.03);
        break;
      case 'reflect':
        if (team === 'player' && ready('reflect', 0.09)) {
          tone('triangle', 550, 1440, 0.115, 0.085);
          tone('square', 988, 1319, 0.07, 0.021);
        }
        break;
      case 'detonate':
        if (team !== 'player' || !ready('boom', 0.085)) return;
        burst(kind === 'frag' ? 2450 : 980, 0.32, 0.23);
        tone('sine', 152, 33, 0.33, 0.24);
        break;
      case 'fire':
        if (team !== 'player' || kind === 'orb' || kind === 'volley') return;
        if (kind === 'gatling') {
          if (!ready('gatling', 0.073)) return;
          tone('triangle', 214, 60, 0.073, 0.125);
          burst(2850, 0.04, 0.095);
          return;
        }
        tone('triangle', 182, 43, 0.16, 0.2);
        tone('square', kind === 'arcane' ? 900 : 420, 112, 0.082, 0.03);
        burst(2600, 0.072, 0.11);
        break;
      case 'hit':
        if (team === 'player' && ready('hurt', 0.13)) {
          tone('sawtooth', 156, 49, 0.17, 0.088);
          burst(1150, 0.13, 0.15);
        } else if ((team === 'enemy' || team === 'ally') && ready('hit', 0.145)) {
          tone('triangle', 550, 350, 0.055, 0.04);
        }
        break;
      case 'kill':
        if (ready('boom', 0.085)) {
          burst(1250, 0.31, 0.28);
          tone('sine', 127, 35, 0.28, 0.23);
        }
        if (source === 'player' && ready('ping', 0.12)) melody([784, 1175], 0.055, 0.035);
        break;
      case 'ability': {
        if (team !== 'player') return;
        const legacySlots = kind === 'mage' ? ['blast', 'frost'] : ['dash', 'shield'];
        abilityCue(skill ?? legacySlots[index ?? 0]);
        break;
      }
      case 'win':
      case 'lose':
        play(type);
        break;
    }
  }

  return { setEnabled, play, event };
})();

export const { setEnabled, play, event } = sound;
if (typeof window === 'object') window.ArcadeSound = sound;
export default sound;
