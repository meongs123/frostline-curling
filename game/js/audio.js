// Procedural audio cues: createAudio synthesizes delivery glide, stone contact, sweep rush, and scoring stingers with no external media requests.
export function createAudio() {
  let context = null;
  let muted = false;
  let active = new Set();
  function ensure() {
    if (muted) return null;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume();
    return context;
  }
  function tone({ frequency = 220, endFrequency = frequency, duration = .18, type = 'sine', gain = .035, delay = 0 } = {}) {
    const audio = ensure();
    if (!audio) return;
    const now = audio.currentTime + delay;
    const oscillator = audio.createOscillator();
    const amp = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + duration);
    amp.gain.setValueAtTime(.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + .015);
    amp.gain.exponentialRampToValueAtTime(.0001, now + duration);
    oscillator.connect(amp).connect(audio.destination);
    oscillator.start(now); oscillator.stop(now + duration + .02);
    active.add(oscillator);
    oscillator.onended = () => active.delete(oscillator);
  }
  return {
    get muted() { return muted; },
    toggleMute() { muted = !muted; if (muted) { for (const node of active) try { node.stop(); } catch {} active.clear(); } return muted; },
    glide() { tone({ frequency: 460, endFrequency: 130, duration: .4, type: 'triangle', gain: .025 }); },
    clack() { tone({ frequency: 180, endFrequency: 72, duration: .075, type: 'square', gain: .03 }); },
    whoosh() { tone({ frequency: 260, endFrequency: 540, duration: .24, type: 'sawtooth', gain: .012 }); },
    score() { tone({ frequency: 523, endFrequency: 523, duration: .16, gain: .035 }); tone({ frequency: 659, endFrequency: 659, duration: .2, gain: .035, delay: .13 }); tone({ frequency: 784, endFrequency: 784, duration: .3, gain: .03, delay: .27 }); },
  };
}
