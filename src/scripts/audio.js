'use strict';

const AudioManager = (() => {
  let context = null;
  let enabled = true;
  let masterGain = null;

  function init() {
    try {
      context = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = context.createGain();
      masterGain.gain.setValueAtTime(0.4, context.currentTime);
      masterGain.connect(context.destination);
    } catch (e) {
      console.warn('Web Audio API not supported:', e);
    }
  }

  function resume() {
    if (context && context.state === 'suspended') {
      context.resume();
    }
  }

  function createEnvelope(gainNode, attack, decay, sustain, release, duration) {
    const now = context.currentTime;
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(1, now + attack);
    gainNode.gain.linearRampToValueAtTime(sustain, now + attack + decay);
    gainNode.gain.setValueAtTime(sustain, now + duration - release);
    gainNode.gain.linearRampToValueAtTime(0, now + duration);
  }

  function playTone(frequency, type, duration, volume, attack, decay, sustain, release) {
    if (!context || !enabled) return;
    resume();

    const osc = context.createOscillator();
    const gain = context.createGain();

    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(frequency, context.currentTime);

    gain.gain.setValueAtTime(0, context.currentTime);
    createEnvelope(gain, attack || 0.01, decay || 0.05, sustain || 0.3, release || 0.1, duration || 0.3);

    const volGain = context.createGain();
    volGain.gain.setValueAtTime(volume || 0.5, context.currentTime);

    osc.connect(gain);
    gain.connect(volGain);
    volGain.connect(masterGain);

    osc.start(context.currentTime);
    osc.stop(context.currentTime + (duration || 0.3) + 0.01);
  }

  function playMove() {
    if (!context || !enabled) return;
    resume();
    playTone(440, 'sine', 0.12, 0.3, 0.005, 0.02, 0.1, 0.08);
    setTimeout(() => playTone(550, 'sine', 0.08, 0.2, 0.005, 0.02, 0.1, 0.05), 60);
  }

  function playCapture() {
    if (!context || !enabled) return;
    resume();

    // Swoosh: frequency sweep down
    const osc = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.3);

    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.4, now + 0.02);
    gain.gain.linearRampToValueAtTime(0, now + 0.3);

    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200, now);
    filter.frequency.exponentialRampToValueAtTime(400, now + 0.3);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc.start(now);
    osc.stop(now + 0.35);
  }

  function playWin() {
    if (!context || !enabled) return;
    resume();
    const notes = [262, 330, 392, 523, 659];
    notes.forEach((freq, i) => {
      setTimeout(() => playTone(freq, 'triangle', 0.4, 0.5, 0.02, 0.05, 0.4, 0.15), i * 130);
    });
  }

  function playLose() {
    if (!context || !enabled) return;
    resume();
    const notes = [494, 392, 330, 262, 196];
    notes.forEach((freq, i) => {
      setTimeout(() => playTone(freq, 'triangle', 0.4, 0.4, 0.02, 0.05, 0.35, 0.15), i * 140);
    });
  }

  function playIntro() {
    if (!context || !enabled) return;
    resume();
    const notes = [330, 392, 440, 523];
    notes.forEach((freq, i) => {
      setTimeout(() => playTone(freq, 'sine', 0.6, 0.25, 0.05, 0.1, 0.5, 0.25), i * 200);
    });
  }

  function playSelect() {
    if (!context || !enabled) return;
    resume();
    playTone(660, 'sine', 0.1, 0.25, 0.005, 0.02, 0.1, 0.05);
  }

  function playKing() {
    if (!context || !enabled) return;
    resume();
    const notes = [523, 659, 784];
    notes.forEach((freq, i) => {
      setTimeout(() => playTone(freq, 'sine', 0.5, 0.4, 0.02, 0.05, 0.4, 0.2), i * 100);
    });
  }

  function toggle() {
    enabled = !enabled;
    if (masterGain) {
      masterGain.gain.setValueAtTime(enabled ? 0.4 : 0, context.currentTime);
    }
    return enabled;
  }

  function isEnabled() {
    return enabled;
  }

  return {
    init,
    playMove,
    playCapture,
    playWin,
    playLose,
    playIntro,
    playSelect,
    playKing,
    toggle,
    isEnabled,
    get context() { return context; }
  };
})();

window.AudioManager = AudioManager;
