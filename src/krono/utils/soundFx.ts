// @ts-nocheck
export type SoundFxKind =
  | 'nav'
  | 'select'
  | 'filter'
  | 'dropdown'
  | 'pair_switch'
  | 'copy_clip'
  | 'toggle_on'
  | 'toggle_off'
  | 'trade_buy'
  | 'trade_sell'
  | 'win'
  | 'loss'
  | 'tie'
  | 'coin'
  | 'modal_open'
  | 'modal_close'
  | 'chat_send'
  | 'error'
  | 'slot_spin'
  | 'slot_stop'
  | 'slot_win'
  | 'slot_nothing';

let sharedCtx: AudioContext | null = null;
let globalSoundEnabled = true;
let winVariantCursor = 0;
let lossVariantCursor = 0;
let navPitchCursor = 0;
let filterPitchCursor = 0;
let tradePitchCursor = 0;

export function setSoundEffectsEnabled(enabled: boolean): void {
  globalSoundEnabled = enabled;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function scheduleTone(
  ctx: AudioContext,
  opts: {
    freq: number;
    endFreq?: number;
    delay?: number;
    duration?: number;
    gain?: number;
    type?: OscillatorType;
  }
): void {
  const {
    freq,
    endFreq,
    delay = 0,
    duration = 0.09,
    gain = 0.04,
    type = 'sine',
  } = opts;
  const startAt = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, startAt);
  if (endFreq && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, endFreq),
      startAt + duration
    );
  }

  amp.gain.setValueAtTime(0.0001, startAt);
  amp.gain.exponentialRampToValueAtTime(gain, startAt + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.02);
}

export function playSoundFx(
  kind: SoundFxKind,
  options?: { stepIndex?: number; force?: boolean }
): void {
  if (!globalSoundEnabled && !options?.force) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    switch (kind) {
      case 'nav': {
        const pitches = [460, 500, 540, 485];
        const f = pitches[navPitchCursor % pitches.length];
        navPitchCursor += 1;
        scheduleTone(ctx, {
          freq: f,
          endFreq: f * 1.13,
          duration: 0.052,
          gain: 0.022,
          type: 'triangle',
        });
        break;
      }

      case 'select': {
        const stepOffset = (options?.stepIndex ?? 0) * 28;
        scheduleTone(ctx, {
          freq: 520 + stepOffset,
          endFreq: 615 + stepOffset,
          duration: 0.046,
          gain: 0.021,
          type: 'sine',
        });
        break;
      }

      case 'filter': {
        const tones = [580, 620, 600, 645];
        const f = tones[filterPitchCursor % tones.length];
        filterPitchCursor += 1;
        scheduleTone(ctx, {
          freq: f,
          endFreq: f * 1.07,
          duration: 0.038,
          gain: 0.017,
          type: 'sine',
        });
        break;
      }

      case 'dropdown': {
        scheduleTone(ctx, {
          freq: 410,
          endFreq: 545,
          duration: 0.055,
          gain: 0.02,
          type: 'sine',
        });
        break;
      }

      case 'pair_switch': {
        const base = 490 + (tradePitchCursor % 3) * 24;
        tradePitchCursor += 1;
        scheduleTone(ctx, {
          freq: base,
          duration: 0.048,
          gain: 0.022,
          type: 'triangle',
        });
        scheduleTone(ctx, {
          freq: base * 1.33,
          delay: 0.036,
          duration: 0.07,
          gain: 0.024,
          type: 'sine',
        });
        break;
      }

      case 'copy_clip': {
        scheduleTone(ctx, {
          freq: 880,
          duration: 0.05,
          gain: 0.024,
          type: 'sine',
        });
        scheduleTone(ctx, {
          freq: 1174.66,
          delay: 0.042,
          duration: 0.09,
          gain: 0.028,
          type: 'sine',
        });
        break;
      }

      case 'toggle_on': {
        scheduleTone(ctx, {
          freq: 440,
          endFreq: 620,
          duration: 0.062,
          gain: 0.024,
          type: 'triangle',
        });
        break;
      }

      case 'toggle_off': {
        scheduleTone(ctx, {
          freq: 560,
          endFreq: 390,
          duration: 0.062,
          gain: 0.022,
          type: 'triangle',
        });
        break;
      }

      case 'trade_buy': {
        const shift = [1, 1.03, 0.98][tradePitchCursor % 3];
        tradePitchCursor += 1;
        scheduleTone(ctx, {
          freq: 493.88 * shift,
          duration: 0.075,
          gain: 0.04,
          type: 'triangle',
        });
        scheduleTone(ctx, {
          freq: 659.25 * shift,
          endFreq: 739.99 * shift,
          delay: 0.045,
          duration: 0.11,
          gain: 0.044,
          type: 'sine',
        });
        break;
      }

      case 'trade_sell': {
        const shift = [1, 0.97, 1.02][tradePitchCursor % 3];
        tradePitchCursor += 1;
        scheduleTone(ctx, {
          freq: 440 * shift,
          duration: 0.075,
          gain: 0.04,
          type: 'triangle',
        });
        scheduleTone(ctx, {
          freq: 329.63 * shift,
          endFreq: 293.66 * shift,
          delay: 0.045,
          duration: 0.11,
          gain: 0.043,
          type: 'sine',
        });
        break;
      }

      case 'win': {
        const chords = [
          [587.33, 739.99, 880, 1174.66],
          [523.25, 659.25, 783.99, 1046.5],
          [659.25, 830.61, 987.77, 1318.51],
        ];
        const notes = chords[winVariantCursor % chords.length];
        winVariantCursor += 1;
        notes.forEach((freq, idx) => {
          scheduleTone(ctx, {
            freq,
            delay: idx * 0.058,
            duration: idx === notes.length - 1 ? 0.24 : 0.11,
            gain: idx === notes.length - 1 ? 0.052 : 0.042,
            type: idx === notes.length - 1 ? 'sine' : 'triangle',
          });
        });
        break;
      }

      case 'loss': {
        const patterns = [
          [311.13, 246.94],
          [293.66, 220],
          [277.18, 207.65],
        ];
        const notes = patterns[lossVariantCursor % patterns.length];
        lossVariantCursor += 1;
        notes.forEach((freq, idx) => {
          scheduleTone(ctx, {
            freq,
            endFreq: freq * 0.92,
            delay: idx * 0.08,
            duration: 0.13,
            gain: 0.034,
            type: 'sine',
          });
        });
        break;
      }

      case 'tie': {
        scheduleTone(ctx, {
          freq: 440,
          duration: 0.12,
          gain: 0.03,
          type: 'sine',
        });
        break;
      }

      case 'coin': {
        scheduleTone(ctx, {
          freq: 987.77,
          duration: 0.075,
          gain: 0.036,
          type: 'sine',
        });
        scheduleTone(ctx, {
          freq: 1318.51,
          delay: 0.05,
          duration: 0.13,
          gain: 0.042,
          type: 'sine',
        });
        scheduleTone(ctx, {
          freq: 1760,
          delay: 0.095,
          duration: 0.16,
          gain: 0.025,
          type: 'sine',
        });
        break;
      }

      case 'modal_open': {
        scheduleTone(ctx, {
          freq: 380,
          endFreq: 560,
          duration: 0.082,
          gain: 0.025,
          type: 'sine',
        });
        break;
      }

      case 'modal_close': {
        scheduleTone(ctx, {
          freq: 500,
          endFreq: 340,
          duration: 0.078,
          gain: 0.021,
          type: 'sine',
        });
        break;
      }

      case 'chat_send': {
        scheduleTone(ctx, {
          freq: 620,
          endFreq: 775,
          duration: 0.052,
          gain: 0.021,
          type: 'sine',
        });
        break;
      }

      case 'error': {
        scheduleTone(ctx, {
          freq: 240,
          delay: 0,
          duration: 0.072,
          gain: 0.03,
          type: 'triangle',
        });
        scheduleTone(ctx, {
          freq: 196,
          delay: 0.07,
          duration: 0.09,
          gain: 0.03,
          type: 'triangle',
        });
        break;
      }

      case 'slot_spin': {
        scheduleTone(ctx, {
          freq: 330,
          delay: 0,
          duration: 0.068,
          gain: 0.032,
          type: 'triangle',
        });
        scheduleTone(ctx, {
          freq: 465,
          delay: 0.052,
          duration: 0.082,
          gain: 0.036,
          type: 'triangle',
        });
        break;
      }

      case 'slot_stop': {
        const idx = options?.stepIndex ?? 0;
        const base = 225 + idx * 48;
        scheduleTone(ctx, {
          freq: base,
          endFreq: base * 0.84,
          duration: 0.072,
          gain: 0.042,
          type: 'triangle',
        });
        break;
      }

      case 'slot_win': {
        [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, idx) => {
          scheduleTone(ctx, {
            freq,
            delay: idx * 0.068,
            duration: idx === 4 ? 0.28 : 0.13,
            gain: idx === 4 ? 0.054 : 0.046,
            type: 'sine',
          });
        });
        break;
      }

      case 'slot_nothing': {
        scheduleTone(ctx, {
          freq: 240,
          endFreq: 190,
          duration: 0.14,
          gain: 0.03,
          type: 'sine',
        });
        break;
      }
    }
  } catch {
    // Ignore blocked audio contexts before first gesture
  }
}
