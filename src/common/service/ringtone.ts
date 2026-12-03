let audioCtx: AudioContext | null = null;
let activeOscillator: OscillatorNode | null = null;
let activeGain: GainNode | null = null;
let isPlaying = false;

function getContext(): AudioContext {
  if (!audioCtx) {
    audioCtx = new AudioContext();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function releaseNodes() {
  const oscillator = activeOscillator;
  const gain = activeGain;
  activeOscillator = null;
  activeGain = null;
  isPlaying = false;
  try {
    gain?.disconnect();
  } catch {}
  try {
    oscillator?.disconnect();
  } catch {}
}

export function playRingtone() {
  if (isPlaying) return;
  const ctx = getContext();
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(ctx.destination);

  const oscillator = ctx.createOscillator();
  oscillator.type = "sine";
  oscillator.frequency.value = 440;
  oscillator.connect(gain);

  const now = ctx.currentTime;
  const cycles = 4;
  const cycleLength = 2.5;
  for (let i = 0; i < cycles; i++) {
    const cycleStart = now + i * cycleLength;
    gain.gain.setValueAtTime(0.3, cycleStart);
    gain.gain.setValueAtTime(0, cycleStart + 0.4);
    gain.gain.setValueAtTime(0.3, cycleStart + 0.6);
    gain.gain.setValueAtTime(0, cycleStart + 1.0);
  }

  const endTime = now + cycles * cycleLength;
  gain.gain.setValueAtTime(0, endTime);
  oscillator.start(now);
  oscillator.stop(endTime);

  activeOscillator = oscillator;
  activeGain = gain;
  isPlaying = true;
  oscillator.onended = () => {
    if (activeOscillator === oscillator) releaseNodes();
  };
}

/**
 * One short "tút" when the call ends. The old version scheduled six beeps
 * and never stopped the oscillator, so the tone kept running (and blocked
 * every later ringtone) until the page was closed.
 */
export function playBusyTone() {
  stopRingtone();
  const ctx = getContext();
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(ctx.destination);

  const oscillator = ctx.createOscillator();
  oscillator.type = "sine";
  oscillator.frequency.value = 480;
  oscillator.connect(gain);

  const now = ctx.currentTime;
  const sustain = 0.3;
  const release = 0.08;
  gain.gain.setValueAtTime(0.28, now);
  gain.gain.setValueAtTime(0.28, now + sustain);
  gain.gain.linearRampToValueAtTime(0, now + sustain + release);
  oscillator.start(now);
  oscillator.stop(now + sustain + release);

  activeOscillator = oscillator;
  activeGain = gain;
  isPlaying = true;
  oscillator.onended = () => {
    if (activeOscillator === oscillator) releaseNodes();
  };
}

export function stopRingtone() {
  const oscillator = activeOscillator;
  if (oscillator) {
    try {
      oscillator.stop();
    } catch {}
  }
  releaseNodes();
}
