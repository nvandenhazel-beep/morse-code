/**
 * Klikvrije Web Audio API CW-sidetone, QSB/QRN-simulatie, haptiek & subtiele studio-UI-geluiden.
 * Gebruikt een 7 ms raised-cosine / smooth gain-ramp zodat er nul klikgeluiden optreden.
 */

export function createMorseAudio({ muted = false, toneHz = 620, haptics = true } = {}) {
  let isMutedState = Boolean(muted);
  let defaultToneHz = Number(toneHz) || 620;
  let hapticsEnabled = Boolean(haptics);
  let ctx = null;

  // Actieve handmatige Straight Key toon
  let liveOsc = null;
  let liveGain = null;

  // Actieve tijdlijn-playback handles (voor schoon stoppen/onderbreken)
  let activeTimers = [];
  let activeNodes = [];

  function ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function vibrate(ms) {
    if (!hapticsEnabled) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    } catch {
      // Negeer op apparaten zonder trilling
    }
  }

  function stopPlayback() {
    for (const id of activeTimers) {
      clearTimeout(id);
    }
    activeTimers = [];
    for (const node of activeNodes) {
      try {
        if (typeof node.stop === 'function') node.stop();
        if (typeof node.disconnect === 'function') node.disconnect();
      } catch {
        // Al gestopt
      }
    }
    activeNodes = [];
  }

  function startKeyTone(customFreqHz = null) {
    vibrate(12);
    if (isMutedState) return;
    const audio = ensureContext();
    if (!audio) return;
    if (liveOsc) return;

    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Number(customFreqHz) || defaultToneHz, now);

    // 7ms zachte opkomst (geen key-click)
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.007);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);

    liveOsc = osc;
    liveGain = gain;
  }

  function stopKeyTone() {
    if (!liveOsc || !liveGain || !ctx) {
      liveOsc = null;
      liveGain = null;
      return;
    }
    const now = ctx.currentTime;
    const osc = liveOsc;
    const gain = liveGain;
    liveOsc = null;
    liveGain = null;

    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.linearRampToValueAtTime(0.0001, now + 0.007);
      osc.stop(now + 0.012);
    } catch {
      // Al gestopt
    }
  }

  function createQrnNoise(audio, totalSec, intensity, centerHz) {
    const sampleRate = audio.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * (totalSec + 0.2)));
    const buffer = audio.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      // Lichte atmosferische ruis met subtiele tikjes
      const spike = Math.random() > 0.9985 ? (Math.random() * 2 - 1) * 1.8 : 0;
      data[i] = (Math.random() * 2 - 1) * 0.65 + spike;
    }

    const src = audio.createBufferSource();
    src.buffer = buffer;

    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = centerHz;
    filter.Q.value = 1.8;

    const gain = audio.createGain();
    gain.gain.value = Math.min(0.14, intensity * 0.25);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(audio.destination);
    return { src, filter, gain };
  }

  /**
   * Speelt een voorberekende signaaltijdlijn (van timing.js) klikvrij af met
   * gesynchroniseerde visuele/Aldis-lamp callbacks.
   */
  function playSignalTimeline(
    timeline,
    {
      freqHz = null,
      qsb = 0,
      qrn = 0,
      silentOptical = false,
      onPulseChange = null,
      onComplete = null,
    } = {}
  ) {
    stopPlayback();
    if (!timeline || !Array.isArray(timeline.events) || timeline.events.length === 0) {
      if (onComplete) onComplete();
      return;
    }

    const tone = Number(freqHz) || defaultToneHz;
    const shouldSound = !isMutedState && !silentOptical;
    const audio = shouldSound ? ensureContext() : null;

    if (audio) {
      const baseTime = audio.currentTime + 0.025;
      const totalSec = timeline.totalDurationMs / 1000;

      if (qrn > 0) {
        const qrnChain = createQrnNoise(audio, totalSec, qrn, tone);
        qrnChain.src.start(baseTime);
        qrnChain.src.stop(baseTime + totalSec + 0.05);
        activeNodes.push(qrnChain.src, qrnChain.filter, qrnChain.gain);
      }

      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(tone, baseTime);
      gain.gain.setValueAtTime(0.0001, baseTime);

      const rampSec = 0.007; // 7 ms anti-click envelope

      timeline.events.forEach((ev, idx) => {
        const tStart = baseTime + ev.startMs / 1000;
        const tEnd = baseTime + ev.endMs / 1000;
        const r = Math.min(rampSec, Math.max(0.001, (tEnd - tStart) * 0.3));
        // Optionele QSB fading (wisselend volume per golf)
        const qsbWave = qsb > 0 ? 1 - qsb * (0.5 + 0.5 * Math.sin(idx * 1.15)) : 1;
        const peak = Math.max(0.035, 0.16 * qsbWave);

        gain.gain.setValueAtTime(0.0001, tStart);
        gain.gain.linearRampToValueAtTime(peak, tStart + r);
        gain.gain.setValueAtTime(peak, Math.max(tStart + r, tEnd - r));
        gain.gain.linearRampToValueAtTime(0.0001, tEnd);
      });

      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(baseTime);
      osc.stop(baseTime + totalSec + 0.04);
      activeNodes.push(osc, gain);
    }

    // Gesynchroniseerde UI/lamp callbacks
    for (const ev of timeline.events) {
      const onTimer = setTimeout(() => {
        if (onPulseChange) onPulseChange(true, ev);
      }, Math.max(0, Math.round(ev.startMs)));
      const offTimer = setTimeout(() => {
        if (onPulseChange) onPulseChange(false, ev);
      }, Math.max(0, Math.round(ev.endMs)));
      activeTimers.push(onTimer, offTimer);
    }

    const doneTimer = setTimeout(() => {
      if (onPulseChange) onPulseChange(false, null);
      if (onComplete) onComplete();
    }, Math.max(40, Math.round(timeline.totalDurationMs + 30)));
    activeTimers.push(doneTimer);
  }

  function uiTone({ freqStart = 520, freqEnd = freqStart, duration = 0.09, type = 'sine', gain = 0.07, delay = 0 }) {
    if (isMutedState) return;
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const amp = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    isMuted: () => isMutedState,
    setMuted: (val) => {
      isMutedState = Boolean(val);
      if (isMutedState) {
        stopKeyTone();
        stopPlayback();
      }
    },
    toggleMute: () => {
      isMutedState = !isMutedState;
      if (isMutedState) {
        stopKeyTone();
        stopPlayback();
      }
      return isMutedState;
    },
    setToneHz: (hz) => {
      const n = Number(hz);
      if (Number.isFinite(n) && n >= 400 && n <= 1200) {
        defaultToneHz = n;
      }
    },
    getToneHz: () => defaultToneHz,
    setHaptics: (val) => {
      hapticsEnabled = Boolean(val);
    },
    startKeyTone,
    stopKeyTone,
    playSignalTimeline,
    stopPlayback,
    playUiClick() {
      uiTone({ freqStart: 420, freqEnd: 520, duration: 0.04, type: 'triangle', gain: 0.045 });
    },
    playUiSuccess() {
      vibrate(18);
      uiTone({ freqStart: 523.25, duration: 0.09, type: 'sine', gain: 0.065, delay: 0 });
      uiTone({ freqStart: 659.25, duration: 0.12, type: 'sine', gain: 0.065, delay: 0.07 });
    },
    playUiMistake() {
      vibrate([25, 30, 25]);
      uiTone({ freqStart: 230, freqEnd: 165, duration: 0.16, type: 'triangle', gain: 0.08 });
    },
    playUiDrill() {
      uiTone({ freqStart: 440, duration: 0.09, type: 'triangle', gain: 0.065, delay: 0 });
      uiTone({ freqStart: 587.33, duration: 0.11, type: 'triangle', gain: 0.065, delay: 0.08 });
    },
    playUiVictory(stars = 3) {
      vibrate([20, 40, 35]);
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const count = Math.min(notes.length, 1 + Math.max(1, stars));
      for (let i = 0; i < count; i += 1) {
        uiTone({
          freqStart: notes[i],
          duration: 0.19,
          type: 'triangle',
          gain: 0.085,
          delay: i * 0.085,
        });
      }
    },
  };
}
