// Tactile pseudo-haptics sound engine (Web Audio API) & Russian TTS (Web Speech API)

let audioCtx = null;
let cachedRuVoice = null;

function getAudioContext() {
  if (!audioCtx && typeof window !== 'undefined') {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(ctx, { freqStart, freqEnd = freqStart, duration = 0.06, type = 'sine', gain = 0.08, delay = 0 }) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
  }
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(gain, now + Math.min(0.008, duration * 0.25));
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.01);
}

function vibrate(pattern) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore on unsupported browsers
  }
}

export function playHapticSound(kind, enabled = true) {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    switch (kind) {
      case 'tap':
        playTone(ctx, { freqStart: 620, freqEnd: 410, duration: 0.028, type: 'triangle', gain: 0.055 });
        vibrate(6);
        break;
      case 'place':
        playTone(ctx, { freqStart: 460, freqEnd: 740, duration: 0.045, type: 'sine', gain: 0.075 });
        vibrate(10);
        break;
      case 'remove':
        playTone(ctx, { freqStart: 480, freqEnd: 290, duration: 0.038, type: 'sine', gain: 0.06 });
        vibrate(8);
        break;
      case 'correct':
        playTone(ctx, { freqStart: 523.25, duration: 0.09, type: 'sine', gain: 0.075, delay: 0 });
        playTone(ctx, { freqStart: 659.25, duration: 0.09, type: 'sine', gain: 0.075, delay: 0.065 });
        playTone(ctx, { freqStart: 783.99, duration: 0.16, type: 'sine', gain: 0.085, delay: 0.13 });
        vibrate([12, 24, 18]);
        break;
      case 'wrong':
        playTone(ctx, { freqStart: 220, freqEnd: 175, duration: 0.09, type: 'triangle', gain: 0.08, delay: 0 });
        playTone(ctx, { freqStart: 170, freqEnd: 135, duration: 0.12, type: 'triangle', gain: 0.08, delay: 0.1 });
        vibrate([24, 30, 24]);
        break;
      case 'flip':
        playTone(ctx, { freqStart: 360, freqEnd: 620, duration: 0.04, type: 'sine', gain: 0.055 });
        vibrate(8);
        break;
      case 'swipeRight':
        playTone(ctx, { freqStart: 587.33, duration: 0.08, type: 'sine', gain: 0.075, delay: 0 });
        playTone(ctx, { freqStart: 880.0, duration: 0.14, type: 'sine', gain: 0.08, delay: 0.06 });
        vibrate(15);
        break;
      case 'swipeLeft':
        playTone(ctx, { freqStart: 380, freqEnd: 270, duration: 0.09, type: 'triangle', gain: 0.07 });
        vibrate([10, 20, 10]);
        break;
      case 'swipeUp':
        playTone(ctx, { freqStart: 659.25, duration: 0.07, type: 'sine', gain: 0.065, delay: 0 });
        playTone(ctx, { freqStart: 830.61, duration: 0.07, type: 'sine', gain: 0.065, delay: 0.05 });
        playTone(ctx, { freqStart: 987.77, duration: 0.08, type: 'sine', gain: 0.065, delay: 0.1 });
        playTone(ctx, { freqStart: 1318.5, duration: 0.16, type: 'sine', gain: 0.075, delay: 0.15 });
        vibrate([8, 16, 12]);
        break;
      case 'stock':
        playTone(ctx, { freqStart: 783.99, duration: 0.06, type: 'sine', gain: 0.075, delay: 0 });
        playTone(ctx, { freqStart: 1046.5, duration: 0.14, type: 'sine', gain: 0.085, delay: 0.055 });
        vibrate([10, 18, 16]);
        break;
      default:
        playTone(ctx, { freqStart: 540, freqEnd: 420, duration: 0.03, type: 'sine', gain: 0.05 });
    }
  } catch {
    // Gracefully skip audio failures
  }
}

export function stripStressMarks(text) {
  if (!text) return '';
  return String(text).replace(/\u0301/g, '');
}

function resolveRussianVoice() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return cachedRuVoice;
  const preferred =
    voices.find((v) => v.lang.toLowerCase() === 'ru-ru' && /google|milena|yuri|irina|pavel|svetlana|dmitry/i.test(v.name)) ||
    voices.find((v) => v.lang.toLowerCase() === 'ru-ru') ||
    voices.find((v) => v.lang.toLowerCase().startsWith('ru'));
  cachedRuVoice = preferred || null;
  return cachedRuVoice;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  resolveRussianVoice();
  if (typeof window.speechSynthesis.addEventListener === 'function') {
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      resolveRussianVoice();
    });
  }
}

export function speakRussian(text, rate = 0.9) {
  const clean = stripStressMarks(text).trim();
  if (!clean) return { supported: false, spoken: false };
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { supported: false, spoken: false };
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = 'ru-RU';
    utterance.rate = Math.min(1.4, Math.max(0.5, Number(rate) || 0.9));
    utterance.pitch = 1.0;
    const voice = resolveRussianVoice();
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
    return { supported: true, spoken: true, clean };
  } catch {
    return { supported: false, spoken: false };
  }
}
