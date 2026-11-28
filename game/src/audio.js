// audio.js — every sound is synthesized with WebAudio: little oscillator
// blips and filtered noise for the effects, and a step-sequenced cheerful
// loop for the music. Nothing is created before the first user gesture,
// and every call is safe when audio is unavailable or muted.
(function (G) {
  "use strict";

  var ctx = null;
  var master = null;
  var noiseBuffer = null;
  var muted = false;
  var musicTimer = null;
  var musicStep = 0;
  var nextNoteTime = 0;

  // A bouncy two-bar loop in C major (MIDI notes, 0 = rest), eighth notes.
  var MELODY = [72, 0, 76, 0, 79, 0, 76, 0, 81, 0, 79, 0, 76, 74, 72, 0,
                74, 0, 76, 0, 79, 0, 84, 0, 79, 0, 76, 0, 74, 0, 0, 0];
  var BASS = [48, 0, 55, 0, 50, 0, 55, 0, 53, 0, 55, 0, 48, 0, 55, 0,
              50, 0, 55, 0, 53, 0, 55, 0, 48, 0, 55, 0, 43, 0, 47, 0];
  var STEP_SECONDS = 60 / 138 / 2; // 138 BPM, eighth notes

  function midiHz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  // Creates the context on a user gesture; returns false when it cannot.
  function ensure() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume();
      return true;
    }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      var len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = noiseBuffer.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return true;
    } catch (e) {
      ctx = null;
      return false;
    }
  }

  // One oscillator note with an envelope; slideTo bends the pitch in Hz.
  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ctx || muted) return;
    try {
      var t0 = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type || "square";
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch (e) { /* audio is decoration; never break the game */ }
  }

  // A burst of filtered noise, for flaps, feathers and flame whooshes.
  function noise(dur, vol, freq, delay) {
    if (!ctx || muted || !noiseBuffer) return;
    try {
      var t0 = ctx.currentTime + (delay || 0);
      var src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      var filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = freq || 1200;
      var gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    } catch (e) { /* see tone() */ }
  }

  function scheduleMusic() {
    if (!ctx) return;
    while (nextNoteTime < ctx.currentTime + 0.18) {
      var step = musicStep % MELODY.length;
      var delay = Math.max(0, nextNoteTime - ctx.currentTime);
      var m = MELODY[step];
      var b = BASS[step];
      if (m) tone(midiHz(m), 0.16, "triangle", 0.16, 0, delay);
      if (b) tone(midiHz(b), 0.2, "sine", 0.2, 0, delay);
      if (step % 4 === 2) noise(0.03, 0.03, 6000, delay); // a soft hat tick
      nextNoteTime += STEP_SECONDS;
      musicStep++;
    }
  }

  var Audio = {
    ensure: ensure,
    isMuted: function () { return muted; },
    toggleMute: function () {
      muted = !muted;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.02);
      return muted;
    },
    startMusic: function () {
      if (!ensure() || musicTimer !== null) return;
      musicStep = 0;
      nextNoteTime = ctx.currentTime + 0.06;
      musicTimer = window.setInterval(scheduleMusic, 90);
    },
    stopMusic: function () {
      if (musicTimer !== null) { window.clearInterval(musicTimer); musicTimer = null; }
    },

    click: function () { tone(660, 0.07, "square", 0.15); tone(880, 0.09, "square", 0.12, 0, 0.04); },
    jump: function () { tone(300, 0.18, "square", 0.16, 640); },
    flap: function () { noise(0.14, 0.2, 900); tone(520, 0.12, "sine", 0.1, 760); },
    dash: function () { noise(0.22, 0.22, 2400); tone(220, 0.2, "sawtooth", 0.08, 520); },
    pickup: function (combo) {
      var base = 620 + Math.min(combo, 12) * 40;
      tone(base, 0.09, "square", 0.14);
      tone(base * 1.5, 0.12, "square", 0.12, 0, 0.05);
    },
    powerup: function () { tone(523, 0.1, "square", 0.14); tone(659, 0.1, "square", 0.14, 0, 0.07); tone(784, 0.16, "square", 0.14, 0, 0.14); },
    warn: function () { tone(196, 0.12, "sawtooth", 0.1); tone(196, 0.12, "sawtooth", 0.1, 0, 0.16); },
    hurt: function () { tone(320, 0.22, "sawtooth", 0.18, 110); noise(0.18, 0.2, 700); },
    shieldBreak: function () { tone(880, 0.14, "square", 0.14, 220); noise(0.12, 0.16, 3000); },
    throwWhoosh: function () { noise(0.16, 0.1, 3200); },
    caught: function () {
      tone(392, 0.22, "triangle", 0.2);
      tone(370, 0.22, "triangle", 0.2, 0, 0.2);
      tone(349, 0.22, "triangle", 0.2, 0, 0.4);
      tone(311, 0.5, "triangle", 0.22, 0, 0.6);
      noise(0.3, 0.1, 500, 0.55);
    },
    escaped: function () {
      var notes = [523, 659, 784, 1047, 784, 1047];
      for (var i = 0; i < notes.length; i++) tone(notes[i], 0.18, "square", 0.15, 0, i * 0.11);
      noise(0.4, 0.06, 5000, 0.2);
    }
  };

  G.Audio = Audio;
})(window.GGE = window.GGE || {});
