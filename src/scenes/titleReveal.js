export class TitleReveal {
  constructor(canvas, { audioCtx = null, onReady = () => {} } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audioCtx = audioCtx;
    this.onReady = onReady;
    this.running = false;
    this.embers = [];
    this.timers = [];
    this.elOld = document.getElementById('tr-old');
    this.elBeam = document.getElementById('tr-beam');
    this.elMain = document.getElementById('tr-main');
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this._loop = this._loop.bind(this);
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._initEmbers();
  }

  _initEmbers() {
    this.embers = [];
    const n = 42;
    for (let i = 0; i < n; i++) {
      this.embers.push({
        x: Math.random() * this.w,
        y: this.h * (0.3 + Math.random() * 0.7),
        vy: -(6 + Math.random() * 16),
        vx: (Math.random() - 0.5) * 6,
        size: 0.6 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        warm: Math.random() < 0.4,
      });
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.t0 = performance.now();
    this.last = this.t0;
    this.raf = requestAnimationFrame(this._loop);

    const t = (fn, ms) => this.timers.push(setTimeout(fn, ms));
    t(() => this.elOld.classList.add('show'), 140);
    t(() => {
      this.elBeam.classList.add('sweep');
      this._whoosh();
    }, 700);
    t(() => {
      this.elOld.classList.add('out');
      this._pad();
    }, 820);
    t(() => this.elMain.classList.add('show'), 980);
    t(() => this.onReady(), 1850);
  }

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.timers.forEach((id) => clearTimeout(id));
    this.timers = [];
    window.removeEventListener('resize', this._onResize);
  }

  _loop(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const t = (now - this.t0) / 1000;
    const c = this.ctx;

    c.fillStyle = '#000';
    c.fillRect(0, 0, this.w, this.h);

    c.globalCompositeOperation = 'lighter';
    for (const em of this.embers) {
      em.x += em.vx * dt;
      em.y += em.vy * dt;
      if (em.y < -8) {
        em.y = this.h + 8;
        em.x = Math.random() * this.w;
      }
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.6 + em.phase));
      c.fillStyle = em.warm
        ? `rgba(255, 176, 110, ${0.16 * tw})`
        : `rgba(150, 210, 255, ${0.14 * tw})`;
      c.fillRect(em.x, em.y, em.size, em.size);
    }
    c.globalCompositeOperation = 'source-over';

    this.raf = requestAnimationFrame(this._loop);
  }

  _whoosh() {
    const ac = this.audioCtx;
    if (!ac || ac.state !== 'running') return;
    try {
      const t0 = ac.currentTime;
      const dur = 0.5;
      const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const k = i / d.length;
        d[i] = (Math.random() * 2 - 1) * Math.sin(k * Math.PI) * 0.5;
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(900, t0);
      bp.frequency.exponentialRampToValueAtTime(4200, t0 + dur);
      bp.Q.value = 1.1;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.12, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(ac.destination);
      src.start(t0);
    } catch {}
  }

  _pad() {
    const ac = this.audioCtx;
    if (!ac || ac.state !== 'running') return;
    try {
      const t0 = ac.currentTime;
      [220, 277.18, 329.63, 440].forEach((f, i) => {
        const osc = ac.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        const g = ac.createGain();
        g.gain.setValueAtTime(0, t0 + i * 0.05);
        g.gain.linearRampToValueAtTime(0.035, t0 + i * 0.05 + 0.4);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 2.2);
        osc.connect(g);
        g.connect(ac.destination);
        osc.start(t0 + i * 0.05);
        osc.stop(t0 + 2.3);
      });
    } catch {}
  }
}
