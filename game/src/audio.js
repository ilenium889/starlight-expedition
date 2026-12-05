// Small synthesised sounds, all made with the Web Audio API — no audio files are shipped.
// The context starts on the first user gesture (browsers refuse audio before one), and
// every call is guarded, so a browser without audio still plays the game silently.

export function createAudio() {
  let context = null;
  let master = null;
  let thrustOscillator = null;
  let thrustGain = null;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.16;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function blip(frequency, duration, type, volume) {
    if (!ensure() || context.state === 'suspended') return;
    try {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
      oscillator.connect(gain);
      gain.connect(master);
      oscillator.start();
      oscillator.stop(context.currentTime + duration);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    /** Call from any gesture handler so later sounds are allowed to play. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    /** A short beep when a survey completes, rising into a little chime. */
    discovery() {
      blip(660, 0.14, 'sine', 0.5);
      setTimeout(() => blip(990, 0.22, 'sine', 0.4), 110);
    },
    /** A dull thud when the expedition ends badly. */
    thud() {
      blip(120, 0.3, 'triangle', 0.5);
    },
    /** A warning double-beep when fuel runs low. */
    warning() {
      blip(440, 0.1, 'square', 0.25);
      setTimeout(() => blip(440, 0.1, 'square', 0.25), 140);
    },
    /**
     * The engine hum: a sawtooth whose gain follows whether the ship is thrusting.
     * Called every frame with true while thrusting, false otherwise.
     */
    thrust(on) {
      if (!ensure()) return;
      try {
        if (on && context.state !== 'suspended') {
          if (thrustOscillator === null) {
            thrustOscillator = context.createOscillator();
            thrustGain = context.createGain();
            thrustOscillator.type = 'sawtooth';
            thrustOscillator.frequency.value = 52;
            thrustGain.gain.value = 0;
            thrustOscillator.connect(thrustGain);
            thrustGain.connect(master);
            thrustOscillator.start();
          }
          thrustGain.gain.setTargetAtTime(0.12, context.currentTime, 0.08);
        } else if (thrustOscillator !== null) {
          thrustGain.gain.setTargetAtTime(0, context.currentTime, 0.08);
        }
      } catch {
        // Sound is garnish: never let it break the game.
      }
    },
  };
}
