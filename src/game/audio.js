export class GameAudio {
  constructor(ac = null) {
    this.ac = ac;
    this.hbTimer = 0;
    this.bgmMuted = false;
    try {
      this.bgmMuted = localStorage.getItem('m12-bgm-muted') === '1';
    } catch {}
    this._bgm = null;
    this._l2 = 0;
    this._l3 = 0;
    this._kick2Next = 0;
    this._kick3Next = 0;
    this._hat3Next = 0;
    this._bass3Next = 0;
    this._bassIdx = 0;
  }

  ok() {
    return this.ac && this.ac.state === 'running';
  }

  /* ---------- M12 三层动态氛围 BGM（纯 WebAudio 合成） ---------- */

  _ensureBgm() {
    if (!this.ok() || this._bgm) return;
    try {
      const ac = this.ac;
      const master = ac.createGain();
      master.gain.value = this.bgmMuted ? 0 : 1;
      master.connect(ac.destination);

      /* L1 探索层：55Hz / 82.5Hz 微失谐深渊 Drone + 低通呼吸 + 空气底噪 */
      const l1g = ac.createGain();
      l1g.gain.value = 0.03;
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 150;
      lp.Q.value = 0.9;
      const o1 = ac.createOscillator();
      o1.type = 'sine';
      o1.frequency.value = 55;
      const o2 = ac.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = 82.5;
      o2.detune.value = 7;
      o1.connect(lp);
      o2.connect(lp);
      lp.connect(l1g);
      l1g.connect(master);
      o1.start();
      o2.start();

      const lfo = ac.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.055;
      const lfoGain = ac.createGain();
      lfoGain.gain.value = 58;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);
      lfo.start();

      const nbuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 2), ac.sampleRate);
      const nd = nbuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < nd.length; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        nd[i] = last * 3.2;
      }
      const ns = ac.createBufferSource();
      ns.buffer = nbuf;
      ns.loop = true;
      const nf = ac.createBiquadFilter();
      nf.type = 'lowpass';
      nf.frequency.value = 320;
      const ng = ac.createGain();
      ng.gain.value = 0.016;
      ns.connect(nf);
      nf.connect(ng);
      ng.connect(master);
      ns.start();

      /* L2 追击层 / L3 开门战层 的独立增益 */
      const l2g = ac.createGain();
      l2g.gain.value = 0;
      l2g.connect(master);
      const l3g = ac.createGain();
      l3g.gain.value = 0;
      l3g.connect(master);

      this._bgm = { master, l2g, l3g, nodes: [o1, o2, lfo, ns] };
    } catch {
      this._bgm = null;
    }
  }

  _kick(dest, t, gain) {
    try {
      const ac = this.ac;
      const osc = ac.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      const g = ac.createGain();
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.2);
    } catch {}
  }

  _hat(dest, t, gain) {
    try {
      const ac = this.ac;
      const dur = 0.05;
      const buf = ac.createBuffer(1, Math.max(8, Math.floor(ac.sampleRate * dur)), ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const src = ac.createBufferSource();
      src.buffer = buf;
      const hp = ac.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6200;
      const g = ac.createGain();
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(hp);
      hp.connect(g);
      g.connect(dest);
      src.start(t);
    } catch {}
  }

  _bass(dest, t, freq, gain) {
    try {
      const ac = this.ac;
      const osc = ac.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(300, t);
      lp.frequency.exponentialRampToValueAtTime(120, t + 0.34);
      const g = ac.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(lp);
      lp.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.4);
    } catch {}
  }

  _updateBgm(dt, env) {
    this._ensureBgm();
    const b = this._bgm;
    if (!b || !this.ok()) return;
    const ac = this.ac;
    const now = ac.currentTime;
    const gateWar = !!env.gateWar;
    const chase = !!env.chase;
    const want2 = chase && !gateWar ? 1 : 0;
    const want3 = gateWar ? 1 : 0;
    this._l2 += (want2 - this._l2) * Math.min(1, dt * (want2 ? 2.2 : 1.4));
    this._l3 += (want3 - this._l3) * Math.min(1, dt * (want3 ? 1.8 : 2.4));

    b.l2g.gain.value = this._l2 * 0.55;
    b.l3g.gain.value = this._l3 * 0.6;
    const masterTarget = this.bgmMuted ? 0 : 1;
    if (Math.abs(b.master.gain.value - masterTarget) > 0.002) {
      b.master.gain.setTargetAtTime(masterTarget, now, 0.12);
    }
    if (this.bgmMuted) return;

    /* L2：128 BPM 紧张脉冲底鼓（追击中） */
    if (this._l2 > 0.03) {
      const beat2 = 60 / 128;
      if (this._kick2Next < now) this._kick2Next = now + 0.06;
      while (this._kick2Next < now + 0.16) {
        this._kick(b.l2g, this._kick2Next, 0.34);
        this._kick2Next += beat2;
      }
    } else {
      this._kick2Next = now + 60 / 128;
    }

    /* L3：148 BPM 高燃倒计时节拍（3/3 通电 / 拉闸 / 开门后） */
    if (this._l3 > 0.03) {
      const beat3 = 60 / 148;
      if (this._kick3Next < now) this._kick3Next = now + 0.06;
      while (this._kick3Next < now + 0.14) {
        this._kick(b.l3g, this._kick3Next, 0.38);
        this._kick3Next += beat3;
      }
      const half3 = beat3 / 2;
      if (this._hat3Next < now) this._hat3Next = now + 0.04;
      while (this._hat3Next < now + 0.1) {
        this._hat(b.l3g, this._hat3Next, 0.09);
        this._hat3Next += half3;
      }
      if (this._bass3Next < now) this._bass3Next = now + 0.02;
      const notes = [55, 55, 65.41, 49, 55, 73.42, 65.41, 49];
      while (this._bass3Next < now + 0.3) {
        this._bass(b.l3g, this._bass3Next, notes[this._bassIdx % notes.length], 0.22);
        this._bassIdx += 1;
        this._bass3Next += beat3 * 2;
      }
    } else {
      this._kick3Next = now + 60 / 148;
      this._hat3Next = now + 30 / 148;
      this._bass3Next = now + 60 / 148;
    }
  }

  toggleBgm() {
    this.bgmMuted = !this.bgmMuted;
    try {
      localStorage.setItem('m12-bgm-muted', this.bgmMuted ? '1' : '0');
    } catch {}
    return !this.bgmMuted;
  }

  dispose() {
    const b = this._bgm;
    if (!b) return;
    try {
      for (const n of b.nodes) {
        try {
          n.stop();
        } catch {}
      }
      b.master.disconnect();
    } catch {}
    this._bgm = null;
  }

  _tone(freqA, freqB, dur, gain, type = 'sine', when = 0) {
    if (!this.ok()) return;
    try {
      const ac = this.ac;
      const t = ac.currentTime + when;
      const osc = ac.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freqA, t);
      if (freqB !== freqA) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqB), t + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    } catch {}
  }

  _noise(dur, gain, f0, f1, sweepType = 'bandpass', when = 0) {
    if (!this.ok()) return;
    try {
      const ac = this.ac;
      const t = ac.currentTime + when;
      const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 1.6);
      const src = ac.createBufferSource();
      src.buffer = buf;
      const f = ac.createBiquadFilter();
      f.type = sweepType;
      f.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(f);
      f.connect(g);
      g.connect(ac.destination);
      src.start(t);
    } catch {}
  }

  update(dt, hbLevel, env = {}) {
    this._updateBgm(dt, env);
    if (!this.ok() || hbLevel <= 0.08) {
      this.hbTimer = 0;
      return;
    }
    this.hbTimer -= dt;
    if (this.hbTimer <= 0) {
      this.hbTimer = hbLevel > 0.6 ? 0.5 : 0.95;
      const amp = 0.08 + hbLevel * 0.14;
      this._tone(64, 38, 0.15, amp);
      this._tone(56, 34, 0.13, amp * 0.6, 'sine', 0.16);
    }
  }

  toggle() {
    this._tone(920, 980, 0.06, 0.05, 'square');
  }

  tick() {
    this._tone(1180 + Math.random() * 220, 940, 0.05, 0.026, 'square');
  }

  qteGood() {
    this._tone(880, 1420, 0.18, 0.1);
    this._tone(1320, 1760, 0.2, 0.06, 'sine', 0.08);
  }

  qteNormal() {
    this._tone(660, 880, 0.14, 0.08);
  }

  qteFail() {
    this._tone(240, 96, 0.3, 0.14, 'sawtooth');
    this._noise(0.35, 0.1, 2200, 400);
  }

  plankDrop(hit) {
    this._noise(0.18, 0.2, 900, 240, 'lowpass');
    this._tone(180, 90, 0.15, hit ? 0.16 : 0.1, 'square');
  }

  plankBreak() {
    this._noise(0.3, 0.22, 1400, 300, 'lowpass');
  }

  alarmPulse() {
    this._tone(680, 460, 0.16, 0.05, 'sawtooth');
    this._tone(680, 460, 0.16, 0.05, 'sawtooth', 0.2);
  }

  gateOpen() {
    this._tone(160, 640, 1.2, 0.12, 'sine');
    this._noise(1.0, 0.08, 400, 3200);
  }

  shock() {
    this._tone(72, 26, 0.8, 0.3);
    this._noise(0.5, 0.24, 320, 80, 'lowpass');
  }

  snap() {
    this._tone(900, 220, 0.12, 0.12, 'square');
    this._noise(0.1, 0.12, 1800, 600);
  }

  pickup(kind) {
    if (kind === 'drink') this._tone(520, 780, 0.16, 0.08);
    else if (kind === 'battery') this._tone(420, 620, 0.12, 0.07, 'triangle');
    else if (kind === 'plane') this._tone(760, 1120, 0.14, 0.06, 'triangle');
    else this._tone(700, 1050, 0.12, 0.06);
  }

  whooshPlane() {
    this._noise(0.25, 0.08, 800, 2600);
  }

  pulse() {
    this._tone(1600, 320, 0.28, 0.12, 'sawtooth');
    this._noise(0.22, 0.1, 3200, 700);
  }

  mobHit() {
    this._tone(520, 180, 0.16, 0.1, 'square');
    this._noise(0.12, 0.08, 1400, 400);
  }

  starShot() {
    this._tone(980, 1400, 0.09, 0.035, 'sine');
  }

  boom(strength = 1) {
    this._tone(90 * Math.max(0.7, strength), 30, 0.22, 0.16 * strength, 'sine');
    this._noise(0.16, 0.1 * strength, 260, 70, 'lowpass');
  }

  diary() {
    this._tone(980, 980, 0.08, 0.05, 'sine');
    this._tone(1240, 1240, 0.1, 0.04, 'sine', 0.09);
  }

  hit() {
    this._tone(130, 50, 0.35, 0.26, 'sawtooth');
    this._noise(0.3, 0.2, 700, 120, 'lowpass');
  }

  shieldBlock() {
    this._tone(1040, 640, 0.2, 0.1, 'triangle');
  }

  dash() {
    this._noise(0.3, 0.12, 600, 2400);
  }

  star() {
    this._tone(460, 1380, 0.35, 0.09);
  }

  win() {
    [523, 659, 784, 1047].forEach((f, i) => this._tone(f, f, 0.5, 0.07, 'sine', i * 0.16));
  }

  fail() {
    this._tone(220, 55, 1.1, 0.18, 'sawtooth');
  }
}
