// All instruments and effects are synthesized locally. Reuse mono samples so a
// burst of hits costs a few short BufferSource voices, even on mobile Safari.
const rate = 24000, tau = Math.PI * 2;
const clamp = n => Math.max(0, Math.min(1, Number(n) || 0));
const sin = Math.sin, exp = Math.exp;
const level = (ctx, destination, initial = 1) => {
  const g = ctx.createGain();
  g.gain.value = initial;
  g.connect(destination);
  return g;
};

function instruments() {
  const bank = Object.create(null);
  function sample(id, seconds, render, periodic = false) {
    bank[id] = () => {
      let seed = 7151 + id.charCodeAt(0);
      const data = new Float32Array(Math.round(seconds * rate));
      let low = 0, mid = 0;
      for (let i = 0; i < data.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const rnd = seed / 2147483648 - 1;
        low += .041 * (rnd - low);
        mid += .34 * (rnd - mid);
        const v = render(i / rate, low, mid - low, rnd - mid, tau * i / rate);
        // Prevent a discontinuity at either end of one-shot voices.
        const edge = periodic ? 1 : Math.min(1, i / 36, (data.length - 1 - i) / 320);
        data[i] = edge * .83 * v;
      }
      return data;
    };
  }
  // Exponential pitch drops, integrated to keep phase continuous.
  const sweep = (t, from, to, k) => tau * (to * t + (from - to) * (1 - exp(-t * k)) / k);
  const bell = (t, hz) => sin(tau * t * hz) + .23 * sin(tau * t * hz * 2.003) * exp(-10 * t);
  const chord = (id, notes, step, tail, k) => sample(id, notes.length * step + tail, t => {
    let v = 0;
    for (let i = 0; i < notes.length; i++) {
      const u = t - i * step;
      if (u >= 0 && u*k < 6) v += bell(u, notes[i]) * exp(-u * k) * Math.min(1, u * 170);
    }
    return v * .48;
  });

  chord('select', [660, 990], .043, .16, 29);
  chord('pickup', [587, 880, 1175], .074, .42, 11);
  chord('win', [293.66, 440, 523.25, 659.26, 783.99, 880, 1174.66], .134, 1.9, 3.5);
  chord('lose', [392, 329.63, 293.66, 220, 146.83], .23, 1.6, 3.3);
  sample('launch', 1.7, (t, low, mid) => {
    const a = sin(sweep(t, 36, 235, 1.35));
    return (1 - exp(-14*t)) * ((.43*a + 1.85*low + .47*mid) * exp(-2.75*t)
      + .19*sin(sweep(t, 100, 880, 1.1)) * exp(-3.2*t));
  });
  sample('fire', .24, (t, low, mid) => {
    const p = sweep(t, 1350, 153, 34);
    return (.56*sin(p + .34*sin(2*p)) + .17*sin(p*1.014)) * exp(-19*t)
      + .34*sin(sweep(t, 290, 69, 65)) * exp(-24*t) + .4*mid*exp(-65*t);
  });
  sample('enemy', .34, t => {
    const p = sweep(t, 630, 91, 10);
    return .69 * sin(p + .8*sin(p*1.53)) * exp(-10*t);
  });
  sample('hit', .18, (t, low, mid) => (.7*mid + .35*sin(sweep(t, 680, 148, 56))
    + .17*sin(1460*tau*t)) * exp(-27*t));
  sample('damage', .46, (t, low, mid) => {
    const p = sweep(t, 230, 55, 16);
    return (.44*sin(p + 1.8*sin(p*1.1)) + low*1.7 + mid*.62) * exp(-8*t);
  });
  sample('pulse', 1.12, (t, low, mid) => {
    const p = sweep(t, 58, 716, 2.6);
    return (.37*sin(p + 1.3*sin(p*.5)) + .38*mid) * exp(-3.9*t)
      + (.49*sin(sweep(t, 150, 38, 15)) + 1.15*low) * exp(-4.9*t);
  });
  sample('boost', .88, (t, low, mid) => (low*2 + mid*.65 + .4*sin(sweep(t, 51, 193, 4)))
    * (1-exp(-24*t)) * exp(-5.4*t));
  for (const [id, duration] of [['boom', 1], ['core', 2.45]]) {
    sample(id, duration, (t, low, mid) => {
      const u = t / duration;
      return .5*sin(sweep(t, 166, 42, 31)) * exp(-12*u) +
        (2.36*low + .58*mid*exp(-12*u)) * exp(-4.4*u) * (.84 + .16*sin(68*t));
    });
  }
  sample('thruster', 1, (t, low, mid, high, p) => .24*sin(61*p) + .19*sin(123*p)
    + .08*sin(181*p) + low*1.6 + mid*.18, true);

  sample('kick', .48, t => .85*sin(sweep(t, 198, 54, 50))*exp(-11*t));
  sample('snare', .34, (t, low, mid, high) => (.89*mid + .13*high)*exp(-14*t)
    + .41*sin(sweep(t, 275, 174, 34))*exp(-24*t));
  sample('hat', .14, (t, low, mid, high) => (high*.45 + mid*.25)*exp(-36*t));
  sample('bass', .44, t => {
    const p = tau * 65.406 * t;
    return (.68*sin(p) + (.26*sin(2*p) + .14*sin(3*p) + .09*sin(4*p))*exp(-16*t)) * exp(-8*t);
  });
  // One-second periodic, detuned partials. The sequencer shapes each chord.
  sample('pad', 1, (t, l, m, h, p) => .33*sin(261*p) + .29*sin(262*p)
    + .11*sin(522*p) + .09*sin(525*p) + .06*sin(785*p) + .04*sin(1044*p), true);
  sample('pluck', 1.15, t => {
    const p = tau * 523.25 * t;
    return (.63*sin(p + .77*sin(2*p)*exp(-17*t)) + .24*sin(1.005*p)) * exp(-6.7*t);
  });
  sample('lead', 1.7, t => {
    const p = tau*523.25*t + .19*sin(32*t);
    return (.35*sin(p) + .24*sin(p*1.004) + .16*sin(p*2) + .1*sin(3*p) + .06*sin(5*p))
      * Math.min(1, t*33) * exp(-3.1*t);
  });
  return bank;
}

// A sixteenth-note grid. Each two-bar phrase has a bass note, a four-note
// voicing, and a response melody. The second pass changes the rhythm and register.
const phrases = [
  [38, [53,57,60,64], [81,79,77,76,74]],
  [34, [53,57,58,62], [77,76,74,72,69]],
  [41, [53,57,60,67], [72,76,77,79,81]],
  [36, [52,55,60,62], [79,76,74,72,67]],
  [38, [50,53,57,64], [69,72,76,77,81]],
  [34, [50,53,57,58], [82,81,77,74,72]],
  [31, [50,53,55,58], [74,77,79,82,81]],
  [33, [52,55,57,61], [76,74,73,69,73]]
];
const fxLevels = {
  select:.33, launch:.82, fire:.44, hit:.39, enemy:.33, damage:.72,
  boom:.81, core:1, pickup:.54, pulse:.8, win:.67, lose:.67, boost:.58
};
const gaps = { fire:.047, enemy:.089, hit:.04, damage:.1, boom:.065, core:.16, boost:.2 };

export class Sound {
  constructor() {
    this.ctx = null;
    this.musicVol = .45;
    this.sfxVol = .7;
    this.state = 'menu';
    this.boost = 0;
    this.hidden = false;
    this.last = {};
    this.active = new Set();
    this.musicians = new Set();
    this.timer = null;
    this.bank = Object.create(null);
    this.make = instruments();
    this.pcm = Object.create(null);
    // Warm one sound at a time while the title screen is idle. An early tap
    // only has to render the voices that will actually be heard immediately.
    if (typeof document !== 'undefined') {
      const queue = ['select','thruster','pad','bass','lead','launch','fire','hit',
        ...Object.keys(this.make)];
      const warm = () => {
        const id = queue.shift();
        if (!this.pcm[id] && !this.bank[id]) this.pcm[id] = this.make[id]();
        if (queue.length) later();
      };
      const later = () => globalThis.requestIdleCallback
        ? globalThis.requestIdleCallback(warm, {timeout: 140})
        : setTimeout(warm, 32);
      later();
    }
  }

  buffer(id) {
    if (this.bank[id]) return this.bank[id];
    const data = this.pcm[id] || this.make[id]();
    const b = this.ctx.createBuffer(1, data.length, rate);
    b.getChannelData(0).set(data);
    delete this.pcm[id];
    return (this.bank[id] = b);
  }

  // Call synchronously in a tap, pointer or keyboard handler, before awaiting
  // other work. A silent one-frame source also unlocks older mobile WebKit.
  unlock() {
    try {
      if (this.ctx && this.ctx.state !== 'closed') {
        this.resume();
        return;
      }
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Context) return;
      const ctx = this.ctx = new Context({latencyHint:'interactive'});
      this.resume();
      const silent = ctx.createBufferSource();
      silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      silent.connect(ctx.destination);
      silent.start();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -9;
      limiter.knee.value = 8;
      limiter.ratio.value = 6;
      limiter.attack.value = .003;
      limiter.release.value = .17;
      limiter.connect(ctx.destination);
      this.master = level(ctx, limiter, 1);
      this.music = level(ctx, this.master, this.musicVol);
      this.effects = level(ctx, this.master, this.sfxVol);
      this.score = level(ctx, this.music, 0);
      this.notes = level(ctx, this.score);
      const delay = ctx.createDelay(1);
      const filter = ctx.createBiquadFilter();
      filter.frequency.value = 2950;
      delay.delayTime.value = 45/112;
      this.notes.connect(delay);
      delay.connect(filter);
      const wet = level(ctx, this.score, .29);
      filter.connect(wet);
      wet.connect(delay);
      this.thrust = level(ctx, this.effects, 0);
      this.motor = ctx.createBufferSource();
      this.motor.buffer = this.buffer('thruster');
      this.motor.loop = true;
      this.motor.connect(this.thrust);
      this.motor.start();
      this.last = {};
      this.active.clear();
      this.musicians.clear();
      this.track = null;
      ctx.onstatechange = () => this.sync();
      if (!this.hooked && typeof document !== 'undefined') {
        this.hooked = true;
        this.hidden = document.hidden;
        const recover = () => this.resume();
        document.addEventListener('visibilitychange', () => {
          this.hidden = document.hidden;
          this.sync();
          if (!this.hidden) recover();
        });
        // Safari may leave a context interrupted after calls or screen lock.
        document.addEventListener('pointerdown', recover, {capture:true, passive:true});
        document.addEventListener('keydown', recover, true);
        globalThis.addEventListener?.('pageshow', recover);
      }
      this.sync();
    } catch {
      // Gameplay remains available in embedded browsers without audio support.
      this.ctx?.close?.().catch(() => {});
      this.ctx = null;
    }
  }

  resume() {
    const c = this.ctx;
    if (!this.hidden && c && c.state !== 'running' && c.state !== 'closed') {
      try { c.resume().catch(() => {}); } catch {}
    }
  }

  setVolume(music, sfx) {
    const wasMuted = !this.musicVol;
    this.musicVol = clamp(music);
    this.sfxVol = clamp(sfx);
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.music.gain.setTargetAtTime(this.musicVol, now, .025);
    this.effects.gain.setTargetAtTime(this.sfxVol, now, .025);
    if (wasMuted !== !this.musicVol) this.sync();
  }

  mode(next) {
    if (this.state === next) return;
    if (next === 'menu' || next === 'end') this.restartAt = 0;
    this.state = next;
    this.boost = 0;
    this.sync();
  }

  engine(amount) {
    const boost = clamp(amount);
    if (Math.abs(boost - this.boost) < .015) return;
    this.boost = boost;
    this.motorLevel();
  }

  motorLevel() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.motor.playbackRate.setTargetAtTime(.95 + this.boost*.85, t, .105);
    this.thrust.gain.setTargetAtTime(this.state === 'play' ? .105 + this.boost*.18 : 0, t, .065);
  }

  sync() {
    if (!this.ctx) return;
    this.motorLevel();
    const now = this.ctx.currentTime;
    const running = !this.hidden && this.ctx.state === 'running';
    const playing = running && this.musicVol > 0 && (this.state === 'play' || this.state === 'menu');
    this.master.gain.setTargetAtTime(running ? 1 : 0, now, .014);
    const track = playing ? this.state : null;
    if (track === this.track) return;
    if (this.track === 'play' && (this.state === 'paused' || this.state === 'play')) {
      this.restartAt = Math.max(0, (this.index - 2) & ~3);
    }
    this.track = track;
    for (const {src, g, at} of this.musicians) {
      const v = g.gain.value;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(v, now);
      g.gain.linearRampToValueAtTime(0, now + .04);
      src.stop(at > now ? now : now + .045);
    }
    this.musicians.clear();
    this.score.gain.setTargetAtTime(playing ? 1 : 0, now, playing ? .12 : .038);
    clearInterval(this.timer);
    this.timer = null;
    if (playing) {
      this.index = track === 'play' ? this.restartAt || 0 : 0;
      this.next = now + .025;
      this.sequence();
      this.timer = setInterval(() => this.sequence(), 85);
    }
  }

  voice(name, bus, at, volume, speed = 1, pan = 0, sustain = 0) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.buffer(name);
    src.playbackRate.value = speed;
    const g = level(ctx, bus, volume);
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      src.connect(p);
      p.connect(g);
    } else src.connect(g);
    if (sustain) {
      src.loop = true;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(volume, at + .68);
      g.gain.setValueAtTime(volume, at + sustain - .36);
      g.gain.linearRampToValueAtTime(0, at + sustain + .48);
    }
    src.start(at);
    if (sustain) src.stop(at + sustain + .49);
    if (bus !== this.effects) {
      const voice = {src, g, at};
      this.musicians.add(voice);
      src.onended = () => this.musicians.delete(voice);
    }
    return src;
  }

  fx(name, pan = 0) {
    const c = this.ctx;
    if (!c || !this.sfxVol || this.hidden || !Object.hasOwn(fxLevels, name) ||
        c.state === 'closed' || c.state === 'interrupted') return;
    const t = c.currentTime;
    if (t - (this.last[name] ?? -1) < (gaps[name] || .028)) return;
    const varied = name in gaps;
    if (this.active.size >= 15 && varied && name !== 'core') return;
    this.last[name] = t;
    const v = this.voice(name, this.effects, t, fxLevels[name], varied ? .95 + Math.random()*.1 : 1, pan*.74);
    this.active.add(v);
    v.onended = () => this.active.delete(v);
  }

  sequence() {
    const now = this.ctx.currentTime;
    const battle = this.state === 'play';
    const step = 15 / (battle ? 112 : 84);
    if (this.next < now - .05) {
      // Drop missed beats after a long frame instead of playing them at once.
      const skip = Math.ceil((now - this.next) / step);
      this.next += skip * step;
      this.index += skip;
    }
    while (this.next < now + .265) {
      const i = this.index++, t = this.next;
      this.next += step;
      const n = i % 32, b = n % 16;
      const alt = (i & 256) !== 0;
      const [root, keys, tune] = phrases[(i >> 5) % phrases.length];
      const pitch = (m, ref) => 2 ** ((m - ref)/12);
      if (!n) keys.forEach((m, j) => this.voice('pad', this.score, t, battle ? .17 : .23,
        pitch(m, 60), (j - 1.5)*.43, 32*step));
      if (battle) {
        if (!(b % 4) || (n === 30 && alt)) this.voice('kick', this.score, t, .69);
        if (b === 4 || b === 12) this.voice('snare', this.score, t, .48);
        if (b % 2 === 0 || (n >= 28 && alt)) this.voice('hat', this.score, t,
          b % 4 === 2 ? .25 : .10, b % 4 === 2 ? .94 : 1.17, .24);
        if (!(b % 2)) this.voice('bass', this.score, t, b % 4 ? .46 : .29,
          pitch(root + (b === 14 || (alt && b === 6) ? 12 : 0), 36));
      } else if (!(b % 8)) this.voice('bass', this.score, t, .32, pitch(root, 36));
      if (n % 4 === 2 || (battle && (b === 5 || b === 13))) {
        const j = (alt ? [2,1,0,3,1,2,3,1] : [0,2,3,1,2,3,1,3])[n >> 2];
        this.voice('pluck', this.notes, t, battle ? .21 : .24, pitch(keys[j] + 12, 72), n%8 < 4 ? -.42 : .42);
      }
      const k = (alt ? [0,5,10,16,26] : [0,6,12,19,24]).indexOf(n);
      if (k >= 0 && (!battle || (i & 127) >= 32)) {
        this.voice('lead', this.notes, t, battle ? .29 : .31, pitch(tune[k], 72), -.07);
      }
    }
  }
}
