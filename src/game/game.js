import { GameMap, MAP_W, MAP_H } from './map.js';
import { Lighting } from './lighting.js';
import { Player } from './player.js';
import { createBosses } from './bossAI.js';
import { GameAudio } from './audio.js';
import { Hud } from './hud.js';

const TERMINAL_POS = {
  xingmao: { x: 330, y: 1730 },
  chaoren: { x: 2290, y: 1700 },
  luoluo: { x: 750, y: 470 },
};

const SKILL_DEFS = [
  { id: 'xingmao', name: '星猫守护', cd: 14 },
  { id: 'chaoren', name: '开心冲刺', cd: 10 },
  { id: 'luoluo', name: '洛洛机战雷达', cd: 18 },
];

const DIARY_LINES = [
  '放学狂奔回家抢遥控器的五点半',
  '用作业本折机车战士的晚自习',
  '和同桌争谁当开心超人队长的课间',
  '黑白雪花屏突然亮起主题曲的那一刻',
];

const AURA_R = 90;
const LIGHT_RANGE = 420;
const LIGHT_HALF = (27 * Math.PI) / 180;

export class Game2D {
  constructor(canvas, memories, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.memories = memories;
    this.cb = {
      onPrompt: callbacks.onPrompt || (() => {}),
      onOpenCard: callbacks.onOpenCard || (() => {}),
      onToast: callbacks.onToast || (() => {}),
      onWin: callbacks.onWin || (() => {}),
      onFail: callbacks.onFail || (() => {}),
      onLoading: callbacks.onLoading || (() => {}),
      onLoadProgress: callbacks.onLoadProgress || (() => {}),
      onRescue: callbacks.onRescue || (() => {}),
    };
    this.audioCtx = callbacks.audioCtx || null;

    this.map = new GameMap();
    this.lighting = new Lighting();
    this.player = new Player(this.map);
    this.bosses = createBosses(this.map);
    this.audio = new GameAudio(this.audioCtx);

    this.terminals = memories.map((mem) => {
      const pos = TERMINAL_POS[mem.id] || { x: 300, y: 1700 };
      return { mem, x: pos.x, y: pos.y, progress: 0, done: false, idleT: 0, qteDone: false };
    });

    this.skills = SKILL_DEFS.map((d) => ({ ...d, unlocked: false, cd: 0 }));
    this.items = this._buildItems();
    this.companions = [];
    this.ripples = [];
    this.fogs = [];
    this.shocks = [];

    this.qte = null;
    this.holdE = false;
    this.interact = null;
    this.deciphering = false;
    this.consoleT = 0;
    this.gateAlarmT = 0;
    this.gate = { open: false };
    this.time = 0;
    this.plankAction = null;
    this.minions = this._spawnMinions();
    this.starShots = [];
    this.pulseFx = [];
    this.pulseCd = 0;
    this.dispelBuffT = 0;
    this.startedDecipher = false;
    this.progressUI = null;
    this.hitstopT = 0;
    this.flashFxT = 0;
    this.bossPace = 1;
    this.bossGrace = 1;
    this.bossAtkCd = 1.7;
    this._graceAnnounced = false;
    this.offers = [];
    this.upgradeCounts = {};
    this.lightRange = 420;
    this.pulseRange = 360;
    this.pulseCost = 9;
    this.hackBonus = 0;
    this.companionCd = 3;
    this.bedT = 0;
    this.whisper = null;
    this.whisperCd = 3;
    this.dust = [];
    this.voiceFx = [];
    this.lampFlick = [1, 1];
    this.gateParticles = [];
    this.playerGhosts = [];
    this.footDust = [];
    this.motes = [];
    this.hintTimer = 0;
    this.hits = 0;
    this.hitsByBoss = {};
    this.lastBoss = null;
    this.state = 'play';
    this.uiPaused = false;
    this.pauseByUser = false;
    this.shakeT = 0;
    this.staticLevel = 0;
    this.heartLevel = 0;

    this.keys = new Set();
    this.joy = { x: 0, y: 0, sprint: false };
    this.mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    this.cam = { x: 0, y: 0 };
    this.vw = window.innerWidth;
    this.vh = window.innerHeight;
    this.isTouch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.lowFx = this.isTouch;
    try {
      if (localStorage.getItem('m13-lowfx') === '1') this.lowFx = true;
    } catch {}
    document.body.classList.toggle('touch-mode', this.isTouch);

    this.running = false;
    this.pauseOverlay = document.getElementById('pause-overlay');
    this._ac = new AbortController();
    const sig = { signal: this._ac.signal };

    this._resize = this._resize.bind(this);
    window.addEventListener('resize', this._resize, sig);
    this._resize();
    this._bindInput(sig);
    this.hud = new Hud(this, sig);
    this.gateAlarmEl = document.getElementById('gate-alarm');
    this.bgmBtn = document.getElementById('btn-bgm');
    if (this.bgmBtn) {
      const bgmLabel = this.bgmBtn.querySelector('#bgm-label');
      const syncBgm = () => {
        if (bgmLabel) bgmLabel.textContent = this.audio.bgmMuted ? 'BGM 关' : 'BGM 开';
      };
      syncBgm();
      this.bgmBtn.addEventListener(
        'click',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.audio.toggleBgm();
          syncBgm();
        },
        sig
      );
    }
    if (this.pauseOverlay) {
      this.pauseOverlay.addEventListener(
        'pointerdown',
        (e) => {
          e.preventDefault();
          if (e.target.closest('button')) return;
          this.resume();
        },
        sig
      );
    }
    this.cb.onLoading(false);
    this.cb.onLoadProgress(1);
    const hintEl = document.getElementById('hint-oneliner');
    if (hintEl) {
      hintEl.classList.remove('stage-hidden', 'hint-fade');
      this._hintHide = setTimeout(() => hintEl.classList.add('hint-fade'), 8000);
    }
    this.cam.x = this.player.x - this.vw / 2;
    this.cam.y = this.player.y - this.vh / 2;
    this._clampCam();
    window.__game = this;
  }

  _buildItems() {
    return [
      { kind: 'drink', x: 1250, y: 1265, taken: false },
      { kind: 'drink', x: 600, y: 1210, taken: false },
      { kind: 'drink', x: 2110, y: 1000, taken: false },
      { kind: 'battery', x: 1100, y: 1710, taken: false },
      { kind: 'battery', x: 420, y: 1500, taken: false },
      { kind: 'battery', x: 1900, y: 1770, taken: false },
      { kind: 'battery', x: 1300, y: 690, taken: false },
      { kind: 'diary', x: 1350, y: 1585, taken: false, text: DIARY_LINES[0] },
      { kind: 'diary', x: 720, y: 1460, taken: false, text: DIARY_LINES[1] },
      { kind: 'diary', x: 2210, y: 1290, taken: false, text: DIARY_LINES[2] },
      { kind: 'diary', x: 1200, y: 520, taken: false, text: DIARY_LINES[3] },
    ];
  }

  /* ---------- 输入 ---------- */

  _bindInput(sig) {
    this._onKeyDown = (e) => {
      const move = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyC'];
      if (move.includes(e.code)) {
        e.preventDefault();
        if (!this.uiPaused) this.keys.add(e.code);
      }
      if (e.code === 'Escape' && this.state === 'play' && !this.cardOpen) {
        if (this.uiPaused && this.pauseByUser) this.resume();
        else if (!this.uiPaused) this.pause();
      }
      if (e.code === 'KeyF' && !e.repeat) this.toggleFlash();
      if (e.code === 'KeyE' && !e.repeat) this._onEPress();
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) this._onSpace();
      }
      if (/^Digit[123]$/.test(e.code) && !e.repeat) {
        if (this.offers.length) this.selectUpgrade(Number(e.code.slice(5)) - 1);
        else this.useSkill(Number(e.code.slice(5)));
      }
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyE') this.holdE = false;
    };
    window.addEventListener('keydown', this._onKeyDown, sig);
    window.addEventListener('keyup', this._onKeyUp, sig);

    this._onMouseMove = (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    };
    window.addEventListener('mousemove', this._onMouseMove, sig);

    this._onMouseDown = (e) => {
      if (e.button === 0) this.firePulse();
    };
    this._onContext = (e) => e.preventDefault();
    this.canvas.addEventListener('mousedown', this._onMouseDown, sig);
    this.canvas.addEventListener('contextmenu', this._onContext, sig);

    /* 右键/侧键全局拦截：杜绝浏览器菜单与"返回"手势误触 */
    this._onWinMouseDown = (e) => {
      if (e.button === 3 || e.button === 4) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.button === 2) {
        e.preventDefault();
        if (this.state === 'play' && !this.uiPaused) this.toggleFlash();
      }
    };
    window.addEventListener('mousedown', this._onWinMouseDown, sig);
    window.addEventListener('contextmenu', this._onContext, sig);
    window.addEventListener('auxclick', (e) => {
      if (e.button >= 1) e.preventDefault();
    }, sig);
    window.addEventListener('mouseup', (e) => {
      if (e.button === 3 || e.button === 4) e.preventDefault();
    }, sig);

    document.getElementById('btn-touch-f') &&
      document.getElementById('btn-touch-f').addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.toggleFlash();
      }, sig);
    const btnPulse = document.getElementById('btn-touch-pulse');
    btnPulse &&
      btnPulse.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.firePulse();
      }, sig);
    const btnE = document.getElementById('btn-touch-e');
    btnE &&
      btnE.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this._onEPress();
        this.holdE = true;
      }, sig);
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) =>
      btnE && btnE.addEventListener(ev, () => (this.holdE = false), sig)
    );
    this._bindJoystick(sig);
  }

  _bindJoystick(sig) {
    const zone = document.getElementById('joy-zone');
    const knob = document.getElementById('joy-knob');
    if (!zone) return;
    let id = null;
    const update = (e) => {
      const r = zone.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const rad = Math.min(r.width, r.height) / 2 - 16;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const len = Math.hypot(dx, dy);
      if (len > rad) {
        dx = (dx / len) * rad;
        dy = (dy / len) * rad;
      }
      this.joy.x = dx / rad;
      this.joy.y = dy / rad;
      this.joy.sprint = Math.hypot(dx, dy) > rad * 0.85;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      id = e.pointerId;
      update(e);
      zone.classList.add('active');
      try {
        zone.setPointerCapture(e.pointerId);
      } catch {}
    }, sig);
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      update(e);
    }, sig);
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      this.joy.x = 0;
      this.joy.y = 0;
      this.joy.sprint = false;
      knob.style.transform = 'translate(0, 0)';
      zone.classList.remove('active');
    };
    zone.addEventListener('pointerup', end, sig);
    zone.addEventListener('pointercancel', end, sig);
  }

  _onEPress() {
    if (this.uiPaused || this.state !== 'play') return;
    const it = this.interact;
    if (this.player.hidden) {
      this._exitCabinet();
      return;
    }
    if (this.player.bedded) {
      this._ejectBed(false);
      return;
    }
    if (!it) return;
    if (it.kind === 'cabinet') this._enterCabinet(it.ref);
    else if (it.kind === 'window') this._vaultWindow(it.ref);
    else if (it.kind === 'bed') {
      if (it.ref.cd > 0) {
        this.cb.onToast(`被窝还凉着（${Math.ceil(it.ref.cd)}s）`);
        return;
      }
      this._diveBed(it.ref);
    } else if (it.kind === 'door') {
      const dr = it.ref;
      if (dr.broken) {
        this.cb.onToast('门已被撞坏，关不上了');
        return;
      }
      dr.closed = !dr.closed;
      this.map.refreshSegments();
      this.audio.plankDrop(false);
      this.emitNoise(dr.x + dr.w / 2, dr.y + dr.h / 2, 220, 'door');
      this.cb.onToast(dr.closed ? '🚪 门关上了 · 能挡一挡梦魇' : '🚪 门开了');
    } else if (it.kind === 'plank') {
      if (!this.plankAction) {
        const dur = this.player.passives.chaoren ? 0.3 : 0.42;
        this.plankAction = { plank: it.ref, t: 0, dur };
        this.player.actionLock = dur;
      }
    } else this.holdE = true;
  }

  _onSpace() {
    if (this.uiPaused || this.state !== 'play') return;
    if (this.qte) {
      this._resolveQte();
      return;
    }
    if (this.interact && this.interact.kind === 'plank' && !this.plankAction) {
      const dur = this.player.passives.chaoren ? 0.3 : 0.42;
      this.plankAction = { plank: this.interact.ref, t: 0, dur };
      this.player.actionLock = dur;
    }
  }

  _diveBed(bed) {
    const p = this.player;
    p.bedded = bed;
    this.bedT = 0;
    this._bedHealed = false;
    this.bedSeenAt = 0;
    p.x = bed.x;
    p.y = bed.y - 4;
    this.holdE = false;
    const seen = this.bosses.some(
      (b) =>
        b.state === 'chase' &&
        Math.hypot(b.x - p.x, b.y - p.y) < 320 &&
        !this.map.lineBlocked(b.x, b.y, p.x, p.y)
    );
    if (seen) this.bedSeenAt = this.time + 1.3;
    this.audio.tick();
    this.cb.onToast(seen ? '你被看到钻进被窝了！快躲好…' : '钻进被窝 · 屏住呼吸');
  }

  _ejectBed(forced) {
    const p = this.player;
    const bed = p.bedded;
    if (!bed) return;
    p.bedded = null;
    bed.cd = 8;
    this.bedSeenAt = 0;
    p.y = bed.y + 46;
    if (forced) {
      p.invulnT = Math.max(p.invulnT, 1.5);
      this.hud.showWarning('🫨 被子被掀开了！', 1100);
      this.shakeT = 0.3;
      this.staticLevel = 1;
      this.emitNoise(bed.x, bed.y, 620, 'bed');
      this.audio.plankBreak();
    } else {
      this.cb.onToast('钻出被窝');
    }
  }

  toggleFlash() {
    if (this.state !== 'play' || this.uiPaused) return;
    if (this.player.toggleFlash()) this.audio.toggle();
  }

  firePulse() {
    if (this.state !== 'play' || this.uiPaused) return;
    const p = this.player;
    if (this.pulseCd > 0) {
      this.hud.showWarning(`⚡ 脉冲冷却 ${this.pulseCd.toFixed(1)}s`, 800);
      return;
    }
    if (p.flickerT > 0 || p.battery < this.pulseCost) {
      this.cb.onToast('电量不足 · 无法释放强光脉冲');
      return;
    }
    this.pulseCd = 4.5;
    p.battery -= this.pulseCost;
    this.pulseFx.push({ x: p.x, y: p.y, aim: p.aim, t: 0 });
    this.audio.pulse();
    const half = 0.5;
    const range = this.pulseRange;
    const inWedge = (x, y) => {
      const dx = x - p.x;
      const dy = y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > range) return false;
      /* 贴身目标不讲究朝向：重叠在身上的小怪也能被脉冲清掉 */
      if (d > 42 && Math.abs(normAngle(Math.atan2(dy, dx) - p.aim)) > half) return false;
      return d < 6 || !this.map.lineBlocked(p.x, p.y, x, y);
    };
    let hitSomething = false;
    for (const mn of this.minions) {
      if (!mn.dead && inWedge(mn.x, mn.y)) {
        this._killMinion(mn);
        hitSomething = true;
      }
    }
    for (const b of this.bosses) {
      if (b.dispersedT > 0) continue;
      if (inWedge(b.x, b.y)) {
        const canStun = b.stunResistT <= 0;
        if (canStun) {
          b.stun(1.0);
          b.stunResistT = 8;
        }
        this._damageBoss(b, 35);
        this.juice(1.2);
        if (b.dispersedT <= 0) {
          this.hud.showWarning(
            canStun ? `⚡ 强光灼烧「${b.name}」-35 · 硬直 1 秒` : `⚡ 强光灼烧「${b.name}」-35 · 硬直抗性生效`,
            1000
          );
        }
        hitSomething = true;
        break;
      }
    }
    if (hitSomething) this.juice(1);
  }

  _spawnMinions() {
    const defs = [
      { type: 'hw', x: 900, y: 1500 },
      { type: 'hw', x: 420, y: 1680 },
      { type: 'hw', x: 1400, y: 700 },
      { type: 'msg', x: 1900, y: 1600 },
      { type: 'msg', x: 2260, y: 1180 },
    ];
    return defs.map((m) => ({
      ...m,
      hp: 1,
      dead: false,
      dir: Math.random() * Math.PI * 2,
      wanderT: 0,
      hitCd: 0,
      phase: Math.random() * 6,
    }));
  }

  _killMinion(mn) {
    mn.dead = true;
    this.audio.mobHit();
    this.juice(0.8, false);
    if (!mn.guardian) {
      this.mobKillCount = (this.mobKillCount || 0) + 1;
      if (this.mobKillCount % 6 === 0) {
        this.requestOffers();
        this.hud.showWarning('🏆 连杀奖励 · 三选一强化！', 1200);
      }
    }
    if (mn.guardian && mn.termRef && !mn.termRef.upgradeOffered) {
      const left = this.minions.some((m) => m.guardian && m.termRef === mn.termRef && !m.dead);
      if (!left) {
        mn.termRef.upgradeOffered = true;
        this.requestOffers();
      }
    }
    const roll = Math.random();
    const equipPool = ['coffee', 'headphone', 'cheat', 'powerbank', 'amulet'];
    const kind =
      roll < 0.35
        ? 'battery'
        : roll < 0.55
          ? 'drink'
          : equipPool[Math.floor(Math.random() * equipPool.length)];
    this.items.push({ kind, x: mn.x, y: mn.y, taken: false });
    this.ripples.push({ x: mn.x, y: mn.y, r: 160, t: 0, kind: 'kill', color: '180,240,255' });
    const dropNames = {
      battery: '电池',
      drink: '冰红茶',
      coffee: '速溶咖啡',
      headphone: '降噪耳机',
      cheat: '小抄',
      powerbank: '充电宝',
      amulet: '平安符',
    };
    this.cb.onToast(`清掉一只小怪 · 掉落${dropNames[kind] || '补给'}`);
  }

  useSkill(slot) {
    if (this.state !== 'play' || this.uiPaused) return;
    const sk = this.skills[slot - 1];
    if (!sk || !sk.unlocked) {
      if (sk) this.cb.onToast('先点亮对应放映机才能解锁技能');
      return;
    }
    if (sk.cd > 0) return;
    const p = this.player;
    if (slot === 1) {
      p.shieldT = 3;
      this.audio.shieldBlock();
      this.cb.onToast('星猫守护展开 · 3 秒护盾');
    } else if (slot === 2) {
      p.dashT = 2.5;
      this.audio.dash();
      document.body.classList.add('speed-boost');
      this.cb.onToast('开心冲刺 · 全速前进！');
    } else if (slot === 3) {
      p.radarT = 6;
      this.audio.qteGood();
      this.cb.onToast('洛洛机战雷达 · 全图透视 6 秒');
    }
    sk.cd = sk.cdMax;
    const mem = this.memories.find((m) => m.id === sk.id);
    if (mem && mem.castLine) {
      this.voiceFx.push({
        text: mem.castLine,
        x: p.x,
        y: p.y - 52,
        t: 0,
        life: 1.4,
        color: mem.color,
      });
    }
  }

  /* ---------- 交互对象 ---------- */

  _enterCabinet(cab) {
    const p = this.player;
    const entryX = p.x;
    const entryY = p.y;
    p.hidden = cab;
    p.hidingCabinet = cab;
    p.x = cab.x + cab.w / 2;
    p.y = cab.y + cab.h / 2;
    this.holdE = false;

    const seen = this.bosses.some(
      (b) =>
        b.state === 'chase' &&
        Math.hypot(b.x - p.x, b.y - p.y) < 360 &&
        !this.map.lineBlocked(b.x, b.y, p.x, p.y)
    );
    const consecutive = p.lastCabinet === cab;
    this.cabState = {
      seen,
      consecutive,
      t: 0,
      ripAt: seen || consecutive ? (seen ? 2.4 : 2.0) : 0,
      warned: false,
      distractAt: !seen && !consecutive ? 2.0 + Math.random() * 1.5 : 0,
      distracted: false,
      entryX,
      entryY,
    };
    this.cb.onToast(
      seen ? '它看见你躲进去了！柜子在发抖…' : '屏息躲入记忆书柜…（按 E 可随时钻出）'
    );
  }

  _exitCabinet(forced = false) {
    const p = this.player;
    if (!p.hidden) return;
    const cab = p.hidden;
    p.lastCabinet = cab;
    cab.used += 1;
    p.hidden = null;
    p.hidingCabinet = null;

    /* 朝"离最近 BOSS 最远"的一侧钻出 */
    const cx = cab.x + cab.w / 2;
    const cy = cab.y + cab.h / 2;
    let nearest = null;
    let nd = 1e9;
    for (const b of this.bosses) {
      const d = Math.hypot(b.x - cx, b.y - cy);
      if (d < nd) {
        nd = d;
        nearest = b;
      }
    }
    const dirs = [
      { x: -1, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: -1 },
      { x: 0, y: 1 },
    ];
    let best = dirs[0];
    let bestScore = -1e9;
    for (const dir of dirs) {
      const px = cx + dir.x * (cab.w / 2 + 40);
      const py = cy + dir.y * (cab.h / 2 + 40);
      const solved = this.map.collideCircle(px, py, p.r, this.map.solidsForPlayer());
      const score = nearest ? Math.hypot(solved.x - nearest.x, solved.y - nearest.y) : 0;
      if (score > bestScore) {
        bestScore = score;
        best = { x: solved.x, y: solved.y };
      }
    }
    p.x = best.x;
    p.y = best.y;
    p.invulnT = Math.max(p.invulnT, 1.0);
    p.cloakT = 0.9;
    p.adrenT = Math.max(p.adrenT, 1.2);
    this.cabState = null;
    if (forced) {
      this.hud.showWarning('🫨 书柜被掀开！趁机翻滚了出去！', 1100);
      this.shakeT = 0.3;
      this.staticLevel = 1;
      this.audio.plankBreak();
      this.emitNoise(cx, cy, 320, 'expose');
    } else {
      this.cb.onToast('🧹 战术翻滚出柜！');
      this.audio.tick();
    }
  }

  _vaultWindow(win) {
    const p = this.player;
    const cx = win.x + win.w / 2;
    const cy = win.y + win.h / 2;
    if (p.vault) return;
    let tx = p.x;
    let ty = p.y;
    if (win.axis === 'h') {
      tx = Math.max(win.x + 10, Math.min(win.x + win.w - 10, p.x));
      ty = p.y < cy ? win.y + win.h + 34 : win.y - 34;
    } else {
      ty = Math.max(win.y + 10, Math.min(win.y + win.h - 10, p.y));
      tx = p.x < cx ? win.x + win.w + 34 : win.x - 34;
    }
    p.vault = {
      sx: p.x,
      sy: p.y,
      tx,
      ty,
      t: 0,
      dur: 0.32 * (p.passives.chaoren ? 0.75 : 1),
    };
    this.emitNoise(p.x, p.y, 170, 'vault');
  }

  _dropPlank(plank) {
    if (plank.dropped) return;
    plank.dropped = true;
    const cx = plank.x + plank.w / 2;
    const cy = plank.y + plank.h / 2;
    let hit = false;
    let dispersedAny = false;
    for (const b of this.bosses) {
      if (b.dispersedT > 0) continue;
      if (Math.hypot(b.x - cx, b.y - cy) < 78) {
        b.stun(2.5);
        this._damageBoss(b, 25);
        if (b.dispersedT > 0) dispersedAny = true;
        hit = true;
      }
    }
    for (const mn of this.minions) {
      if (!mn.dead && Math.hypot(mn.x - cx, mn.y - cy) < 95) {
        this._killMinion(mn);
      }
    }
    this.audio.plankDrop(hit);
    if (hit) {
      this.juice(1.3);
      if (dispersedAny) {
        this.cb.onToast('木板砸中并驱散了梦魇！');
      } else {
        this.cb.onToast('木板砸中梦魇！-25 · 眩晕 2.5 秒');
        this.hud.showWarning('🪵 命中！梦魇被砸晕了', 1000);
      }
    } else {
      this.cb.onToast('木板已封路 · 梦魇需 2 秒踩碎');
    }
    this.emitNoise(cx, cy, 430, 'plank');
    this.holdE = false;
  }

  onDoorBroken(door) {
    this.audio.plankBreak();
    this.hud.showWarning('🚪 木门被撞破了！', 1000);
    this.emitNoise(door.x + door.w / 2, door.y + door.h / 2, 320, 'break');
  }

  onPlankBroken(plank) {
    this.audio.plankBreak();
    this.cb.onToast('路障被梦魇踩碎了！');
    this.emitNoise(plank.x, plank.y, 260, 'break');
  }

  /* ---------- 终端 / QTE ---------- */

  _startQte(term) {
    const center = Math.random() * Math.PI * 2;
    const zone = this.player.passives.luoluo ? 0.42 : 0.34;
    this.qte = {
      term,
      center,
      angle: center + Math.PI,
      speed: (Math.random() < 0.5 ? -1 : 1) * (3.2 + Math.random()),
      life: 1.6,
      zone,
    };
  }

  _resolveQte(timeout = false) {
    const q = this.qte;
    if (!q) return;
    this.qte = null;
    const term = q.term;
    term.qteDone = true;
    let delta = Math.abs(normAngle(q.angle - q.center));
    if (timeout) delta = 9;
    if (delta <= q.zone) {
      term.progress = Math.min(1, term.progress + 0.4);
      this.audio.qteGood();
      this.juice(0.6, false);
      this.cb.onToast('⚡ 完美校准 +40%！');
    } else {
      term.progress = Math.max(0, term.progress - 0.1);
      this.audio.qteFail();
      this.emitNoise(this.player.x, this.player.y, 1200, 'qte');
      this.hud.showWarning('⚡ 炸机！声波惊动了全场', 1200);
      this.shakeT = 0.3;
    }
    if (term.progress >= 1 && !term.done) this._rescueTerminal(term);
  }

  juice(strength = 1, withFlash = true) {
    this.hitstopT = Math.max(this.hitstopT, 0.045 * strength);
    this.shakeT = Math.max(this.shakeT, 0.08 + 0.08 * strength);
    if (withFlash) this.flashFxT = Math.max(this.flashFxT, 0.11);
    this.audio.boom(strength);
  }

  spawnOffers() {
    const pool = [
      { id: 'pulse', name: '脉冲增幅', desc: '强光范围 +80 · 耗电 -3' },
      { id: 'speed', name: '疾行强化', desc: '移动速度 +8%' },
      { id: 'battery', name: '电池改造', desc: '电量上限 +25 并充满' },
      { id: 'heart', name: '强心剂', desc: '立即恢复 1 颗心' },
      { id: 'maxhp', name: '强心扩容', desc: '生命上限 +1 并回满' },
      { id: 'focus', name: '手电聚焦', desc: '光锥射程 +80' },
      { id: 'star', name: '星尘弹幕', desc: '伙伴星弹频率加快' },
      { id: 'hack', name: '破译专家', desc: '放映机点亮速度 +15%' },
      { id: 'regen', name: '余温回响', desc: '体力恢复速度 +30%' },
    ];
    const picks = [];
    const copy = [...pool];
    while (picks.length < 3 && copy.length) {
      picks.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]);
    }
    this.offers = picks;
    this.hud.showOffers(picks);
  }

  requestOffers() {
    if (this.offers.length) this.pendingOffers = (this.pendingOffers || 0) + 1;
    else this.spawnOffers();
  }

  selectUpgrade(i) {
    const off = this.offers[i];
    if (!off) return;
    this.offers = [];
    this.hud.hideOffers();
    if (this.pendingOffers > 0) {
      this.pendingOffers -= 1;
      setTimeout(() => this.spawnOffers(), 300);
    }
    const p = this.player;
    this.upgradeCounts[off.id] = (this.upgradeCounts[off.id] || 0) + 1;
    const n = this.upgradeCounts[off.id];
    if (off.id === 'pulse') {
      this.pulseRange = 360 + 80 * n;
      this.pulseCost = Math.max(5, 9 - 3 * n);
    } else if (off.id === 'speed') {
      p.moveBonus = 1 + 0.08 * n;
    } else if (off.id === 'battery') {
      p.batteryMax += 25;
      p.battery = p.batteryMax;
    } else if (off.id === 'heart') {
      p.heal();
    } else if (off.id === 'maxhp') {
      p.hpMax += 1;
      p.hp = p.hpMax;
    } else if (off.id === 'regen') {
      p.regBonus = 1 + 0.3 * n;
    } else if (off.id === 'focus') {
      this.lightRange = 420 + 80 * n;
    } else if (off.id === 'star') {
      this.companionCd = Math.max(1.8, 3 - 0.4 * n);
    } else if (off.id === 'hack') {
      this.hackBonus = 0.15 * n;
    }
    this.audio.qteGood();
    this.cb.onToast(`获得强化：${off.name}！`);
  }

  spawnGuardians(term) {
    term.guardDone = true;
    const p = this.player;
    for (let k = 0; k < 2; k++) {
      const ang = Math.atan2(p.y - term.y, p.x - term.x) + Math.PI / 2 + (k === 0 ? 0 : Math.PI);
      const gx = term.x + Math.cos(ang) * 130;
      const gy = term.y + Math.sin(ang) * 130;
      const solved = this.map.collideCircle(gx, gy, 12, this.map.solidsForPlayer());
      this.minions.push({
        type: Math.random() < 0.5 ? 'hw' : 'msg',
        x: solved.x,
        y: solved.y,
        hp: 1,
        dead: false,
        dir: Math.random() * Math.PI * 2,
        wanderT: 0,
        hitCd: 0,
        phase: Math.random() * 6,
        guardian: true,
        termRef: term,
      });
    }
    this.audio.alarmPulse();
    this.hud.showWarning('⚠ 放映机守卫被惊动！边打边修', 1100);
  }

  _rescueTerminal(term) {
    term.done = true;
    term.progress = 1;
    const idx = this.terminals.filter((tm) => tm.done).length;
    const sk = this.skills.find((s) => s.id === term.mem.id);
    if (sk) sk.unlocked = true;
    for (const s of this.skills) s.cd = 0;

    /* 永久被动 */
    const p = this.player;
    if (term.mem.id === 'xingmao') {
      p.passives.starcat = true;
      p.batteryMax = 130;
      p.battery = Math.min(p.batteryMax, p.battery + 20);
    } else if (term.mem.id === 'chaoren') {
      p.passives.chaoren = true;
    } else if (term.mem.id === 'luoluo') {
      p.passives.luoluo = true;
    }

    this.companions.push({ mem: term.mem, x: p.x, y: p.y, phase: Math.random() * 6 });
    setTimeout(() => this.requestOffers(), 1400);
    this.audio.qteGood();
    this.cb.onRescue(term.mem);
    const passiveText = {
      xingmao: '电量上限+30 · 关灯缓回电',
      chaoren: '翻窗/砸板提速 25%',
      luoluo: '破译提速 20% · 完美区加宽',
    }[term.mem.id];
    this.hud.showRescue(
      `已唤醒【${term.mem.title}】「${term.mem.companionLine}」· 永久被动：${passiveText}`
    );
    this.emitNoise(term.x, term.y, 300, 'rescue');

    if (idx === 2) {
      const last = this.terminals.find((tm) => !tm.done);
      for (const b of this.bosses) b.setPhase2(last ? { x: last.x, y: last.y } : null);
      this.hud.showWarning('⚠ 梦魇进入二阶段 · 守卫最后一台放映机', 1100);
      setTimeout(() => this.cb.onToast('梦魇进入二阶段 · 它们在守护最后一台放映机！'), 1200);
    }
    if (idx >= 3) {
      this.player.heal();
      this.player.starT = 4;
      for (const b of this.bosses) b.rage = true;
      this.hud.showWarning('💗 大心脏！星门已通电，快去北门拉闸撤离！', 2600);
      this.audio.win();
    }
  }

  _openGate() {
    this.gate.open = true;
    this.map.gate.open = true;
    this.audio.gateOpen();
    this.hud.showWarning('🚪 星门已开启 · 冲入大门逃生！', 2200);
    for (const b of this.bosses) b.rage = true;
    this.shakeT = 0.5;
  }

  /* ---------- 声音 ---------- */

  emitNoise(x, y, radius, kind) {
    this.ripples.push({ x, y, r: radius, t: 0, kind, color: kind === 'boss' ? '200,40,50' : kind === 'qte' ? '255,60,80' : '220,235,255' });
    for (const b of this.bosses) b.onNoise(x, y, radius, kind);
  }

  onBossRipple(boss) {
    this.ripples.push({
      x: boss.x,
      y: boss.y,
      r: boss.state === 'chase' ? 130 : 90,
      t: 0,
      kind: 'boss',
      color: boss.type === 'lava' ? '190,40,35' : '140,70,200',
    });
  }

  spawnShockWarning(x, y) {
    this.shocks.push({ x, y, t: 0, blasted: false });
    this.audio.tick();
  }

  spawnShockBlast(x, y) {
    this.audio.shock();
    this.shakeT = 0.4;
    const p = this.player;
    const dist = Math.hypot(p.x - x, p.y - y);
    if (dist < 150 && !this.map.lineBlocked(x, y, p.x, p.y)) {
      if (p.shieldT > 0) {
        p.shieldT = 0;
        this.audio.shieldBlock();
        this.hud.showWarning('🛡 护盾抵挡了震荡波', 900);
      } else if (p.dashT <= 0) {
        p.slowT = Math.max(p.slowT, 1.5);
        this.staticLevel = Math.max(this.staticLevel, 1);
        this.hud.showWarning('💥 震荡波命中！减速 1.5 秒', 1000);
      }
    }
    this.ripples.push({ x, y, r: 160, t: 0, kind: 'shock', color: '255,50,60' });
  }

  addFog(x, y) {
    this.fogs.push({ x, y, t: 0, life: 4 });
  }

  playerHit(boss) {
    if (this.player.hidden || this.player.bedded) return;
    const res = this.player.takeHit(boss.x, boss.y);
    if (res === 'shielded') {
      this.player.shieldT = 0;
      boss.stun(1.0);
      const dx = boss.x - this.player.x;
      const dy = boss.y - this.player.y;
      const d = Math.hypot(dx, dy) || 1;
      boss.x += (dx / d) * 70;
      boss.y += (dy / d) * 70;
      this._damageBoss(boss, 20);
      this.audio.shieldBlock();
      if (boss.dispersedT <= 0) this.hud.showWarning('🛡 星猫守护震退了梦魇！-20', 900);
      return;
    }
    if (!res) return;
    this.hits += 1;
    this.hitsByBoss[boss.name] = (this.hitsByBoss[boss.name] || 0) + 1;
    this.lastBoss = boss.name;
    this.audio.hit();
    this.staticLevel = 1;
    this.shakeT = 0.35;
    this.hitstopT = Math.max(this.hitstopT, 0.05);
    this.flashFxT = Math.max(this.flashFxT, 0.09);
    this.emitNoise(this.player.x, this.player.y, 320, 'hit');
    this.cb.onToast(`「${boss.name}」抓住了你！`);
    if (this.player.hp <= 0) this._fail();
  }

  beamHitsBoss(boss) {
    const p = this.player;
    if (!p.flashOn) return false;
    const dx = boss.x - p.x;
    const dy = boss.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > this.lightRange) return false;
    const ang = Math.atan2(dy, dx);
    if (Math.abs(normAngle(ang - p.aim)) > LIGHT_HALF + 0.1) return false;
    return !this.map.lineBlocked(p.x, p.y, boss.x, boss.y);
  }

  /* 伙伴开火门槛：近身护主 或 被手电照亮 */
  allyEngageable(x, y) {
    const p = this.player;
    const d = Math.hypot(x - p.x, y - p.y);
    if (d <= 240) return true;
    if (!p.flashOn || d > this.lightRange) return false;
    const ang = Math.atan2(y - p.y, x - p.x);
    if (Math.abs(normAngle(ang - p.aim)) > LIGHT_HALF + 0.1) return false;
    return !this.map.lineBlocked(p.x, p.y, x, y);
  }

  _damageBoss(boss, dmg) {
    if (!boss || boss.dispersedT > 0) return;
    boss.hp = Math.max(0, boss.hp - dmg);
    boss.hitFlashT = 0.15;
    this.ripples.push({ x: boss.x, y: boss.y, r: 52, t: 0, kind: 'hit', color: '255,150,130' });
    if (boss.hp <= 0) this._disperseBoss(boss);
  }

  _disperseBoss(boss) {
    boss.dispersedT = 30;
    boss.state = 'patrol';
    boss.stunT = 0;
    boss.windup = 0;
    boss.shockPos = null;
    boss.trail.length = 0;
    boss.interfereCd = 0;
    this.juice(1.6);
    this.shakeT = Math.max(this.shakeT, 0.45);
    this.staticLevel = 1;
    this.audio.boom(1.4);
    this.dispelBuffT = 12;
    this.hud.showWarning('✨ 驱散成功！趁安全窗口加速破译', 2400);
    this.cb.onToast(`「${boss.name}」30 秒后卷土重来 · 破译速度 +35%（12s）`);
    this.items.push({
      kind: Math.random() < 0.5 ? 'drink' : 'powerbank',
      x: boss.x,
      y: boss.y,
      taken: false,
    });
    this.ripples.push({ x: boss.x, y: boss.y, r: 340, t: 0, kind: 'kill', color: '255,220,160' });
    this.emitNoise(boss.x, boss.y, 500, 'kill');
  }

  /* ---------- 主循环 ---------- */

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this._loop = this._loop.bind(this);
    this.raf = requestAnimationFrame(this._loop);
  }

  _loop(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;

    if (this.hitstopT > 0) this.hitstopT -= dt;
    if (this.flashFxT > 0) this.flashFxT -= dt;
    if (this.state === 'play' && !this.uiPaused && this.hitstopT <= 0) {
      this._update(dt);
    }
    this._render();
    this.hud.update(dt, this.time);

    this.raf = requestAnimationFrame(this._loop);
  }

  _update(dt) {
    const p = this.player;

    /* 面向鼠标 */
    const psx = p.x - this.cam.x;
    const psy = p.y - this.cam.y;
    if (this.isTouch && (Math.abs(this.joy.x) + Math.abs(this.joy.y) > 0.2)) {
      p.aim = Math.atan2(this.joy.y, this.joy.x);
    } else {
      p.aim = Math.atan2(this.mouse.y - psy, this.mouse.x - psx);
    }

    p.update(dt, { keys: this.keys, joy: this.joy }, {
      emitNoise: (x, y, r, k) => this.emitNoise(x, y, r, k),
      onFlashExhausted: () => {
        this.hud.showWarning('🔋 手电电量耗尽！4 秒暗淡闪烁…', 1600);
        this.audio.qteFail();
      },
      onStarPad: () => {
        this.audio.star();
        this.cb.onToast('童年弹跳星阵 · 高机动疾跑 4 秒！');
      },
    });

    /* 无敌闪烁 & 技能边缘效果 */
    if (p.dashT > 0 || p.starT > 0) document.body.classList.add('speed-boost');
    else document.body.classList.remove('speed-boost');

    /* 交互候选 */
    this.interact = this._findInteract();

    /* 书柜博弈：掀柜倒计时 + 概率引走 */
    if (p.hidden && this.cabState) {
      const cs = this.cabState;
      cs.t += dt;
      if (cs.distractAt && !cs.distracted && cs.t >= cs.distractAt) {
        cs.distracted = true;
        const cab = p.hidden;
        const cx = cab.x + cab.w / 2;
        const cy = cab.y + cab.h / 2;
        if (Math.random() < 0.6) {
          let farthest = { x: cx + 300, y: cy };
          let fd = -1;
          for (const b of this.bosses) {
            for (let k = 0; k < 6; k++) {
              const a = Math.random() * Math.PI * 2;
              const px = cx + Math.cos(a) * 300;
              const py = cy + Math.sin(a) * 300;
              const d = Math.hypot(px - b.x, py - b.y);
              if (d > fd) {
                fd = d;
                farthest = { x: px, y: py };
              }
            }
          }
          this.ripples.push({ x: farthest.x, y: farthest.y, r: 500, t: 0, kind: 'distract', color: '235,240,255' });
          for (const b of this.bosses) b.onNoise(farthest.x, farthest.y, 900, 'distract');
          this.hud.showWarning('🔔 远处传来响动 · 梦魇被引开了！', 1300);
          this.audio.alarmPulse();
        }
      }
      if (cs.ripAt) {
        const left = cs.ripAt - cs.t;
        if (left <= 0.6 && !cs.warned) {
          cs.warned = true;
          this.hud.showWarning('🪨 书柜剧烈晃动…快出来！', 700);
        }
        if (left <= 0) this._exitCabinet(true);
      }
    }

    /* 终端破译 / 拉闸 */
    let progressUI = null;
    let busy = false;
    const it = this.interact;
    if (!p.hidden && it && it.kind === 'terminal' && !it.ref.done) {
      const term = it.ref;
      if (this.holdE) {
        busy = true;
        this.startedDecipher = true;
        const decMul =
          (p.passives.luoluo ? 1.2 : 1) *
          (1 + this.hackBonus) *
          (p.cheatT > 0 ? 1.8 : 1) *
          (this.dispelBuffT > 0 ? 1.35 : 1);
        term.progress = Math.min(1, term.progress + (dt / 5.5) * decMul);
        term.idleT = 0;
        this._tickAcc = (this._tickAcc || 0) + dt;
        if (this._tickAcc > 0.32) {
          this._tickAcc = 0;
          this.audio.tick();
        }
        if (!term.qteDone && !this.qte && term.progress >= 0.35) this._startQte(term);
        if (term.progress >= 1 && !term.done) this._rescueTerminal(term);
      }
      progressUI = { pct: term.progress * 100, x: term.x, y: term.y - 64, color: term.mem.color };
    } else if (!p.hidden && it && it.kind === 'console' && !this.gate.open) {
      if (this.holdE) {
        busy = true;
        this.consoleT += dt;
        this.gateAlarmT -= dt;
        if (this.gateAlarmT <= 0) {
          this.gateAlarmT = 0.8;
          this.audio.alarmPulse();
          this.emitNoise(this.map.consoleBox.x, this.map.consoleBox.y, 1400, 'alarm');
        }
        if (this.consoleT >= 3) this._openGate();
      } else {
        this.consoleT = 0;
      }
      progressUI = { pct: Math.min(100, (this.consoleT / 3) * 100), x: this.map.consoleBox.x + 28, y: this.map.consoleBox.y - 26, color: '#ffd977' };
    } else {
      this.consoleT = 0;
      if (this.qte) this._resolveQte(true);
    }
    if (!p.hidden && it && it.kind === 'terminal' && !it.ref.done && !it.ref.guardDone) {
      this.spawnGuardians(it.ref);
    }

    this.deciphering = busy;
    this.progressUI = progressUI;
    for (const bed of this.map.napBeds) if (bed.cd > 0) bed.cd = Math.max(0, bed.cd - dt);

    /* 被窝潜伏 */
    if (p.bedded) {
      this.bedT += dt;
      if (!this._bedHealed && this.bedT >= 1.1) {
        this._bedHealed = true;
        const healed = p.hp < p.hpMax ? p.heal() : false;
        p.stamina = 100;
        this.audio.diary();
        this.cb.onToast(healed ? '被窝温暖 · 恢复 1 颗心' : '被窝温暖 · 体力回满');
      }
      if (this.bedSeenAt && this.time >= this.bedSeenAt) {
        this.bedSeenAt = 0;
        this._ejectBed(true);
      }
    }

    /* 放倒木板动作（超人被动 -25% 时间） */
    if (this.plankAction) {
      this.plankAction.t += dt;
      if (this.plankAction.t >= this.plankAction.dur) {
        this._dropPlank(this.plankAction.plank);
        this.plankAction = null;
      }
    }

    /* 终端进度回退 */
    for (const tm of this.terminals) {
      if (tm.done) continue;
      const held = it && it.kind === 'terminal' && it.ref === tm && this.holdE;
      if (!held) {
        tm.idleT += dt;
        if (tm.idleT > 3) tm.progress = Math.max(0, tm.progress - 0.012 * dt);
      }
    }
    if (this.qte) {
      this.qte.angle += this.qte.speed * dt;
      this.qte.life -= dt;
      if (this.qte.life <= 0) this._resolveQte(true);
    }

    /* 技能冷却 */
    for (const s of this.skills) if (s.cd > 0) s.cd = Math.max(0, s.cd - dt);

    /* BOSS */
    for (const b of this.bosses) b.update(dt, this);

    /* 游荡小怪 */
    for (const mn of this.minions) {
      if (mn.dead) continue;
      mn.hitCd = Math.max(0, mn.hitCd - dt);
      const dx = p.x - mn.x;
      const dy = p.y - mn.y;
      const d = Math.hypot(dx, dy);
      const aggro = mn.guardian ? 520 : 300;
      const pVisible = !p.hidden && !p.bedded;
      let mx = 0;
      let my = 0;
      if (pVisible && d < aggro && !this.map.lineBlocked(mn.x, mn.y, p.x, p.y)) {
        mx = dx / (d || 1);
        my = dy / (d || 1);
      } else {
        mn.wanderT -= dt;
        if (mn.wanderT <= 0) {
          mn.wanderT = 1.6 + Math.random() * 2.2;
          mn.dir = Math.random() * Math.PI * 2;
        }
        mx = Math.cos(mn.dir) * 0.5;
        my = Math.sin(mn.dir) * 0.5;
      }
      const sp = pVisible && d < aggro ? (mn.guardian ? 175 : 150) : 55;
      const solved = this.map.collideCircle(
        mn.x + mx * sp * dt,
        mn.y + my * sp * dt,
        12,
        this.map.solidsForPlayer()
      );
      mn.x = solved.x;
      mn.y = solved.y;
      mn.dir = Math.atan2(my, mx);
      if (d < 30 && mn.hitCd <= 0 && pVisible) {
        mn.hitCd = 2.2;
        p.slowT = Math.max(p.slowT, 0.8);
        const len = d || 1;
        p.x += (dx / len) * 18;
        p.y += (dy / len) * 18;
        mn.x -= (dx / len) * 24;
        mn.y -= (dy / len) * 24;
        this.audio.tick();
      }
      /* 软分离：贴身时不与玩家重叠（避免挡视线/脉冲打空） */
      if (pVisible) {
        const sx = p.x - mn.x;
        const sy = p.y - mn.y;
        const sd = Math.hypot(sx, sy);
        if (sd > 0.01 && sd < 34) {
          const push = Math.min(34 - sd, 260 * dt);
          const sep = this.map.collideCircle(
            mn.x - (sx / sd) * push,
            mn.y - (sy / sd) * push,
            12,
            this.map.solidsForPlayer()
          );
          mn.x = sep.x;
          mn.y = sep.y;
        }
      }
    }

    /* 伙伴自动星弹：躲藏时收声；只护卫近身威胁或被手电照亮的敌人 */
    if (!p.hidden && !p.bedded) {
      for (const cp of this.companions) {
        cp.fireT = (cp.fireT === undefined ? 1 + Math.random() * 2 : cp.fireT) - dt;
        if (cp.fireT > 0) continue;
        cp.fireT = this.companionCd;
        let best = null;
        let bestD = 430;
        for (const mn of this.minions) {
          if (mn.dead) continue;
          const dd = Math.hypot(mn.x - cp.x, mn.y - cp.y);
          if (dd < bestD && this.allyEngageable(mn.x, mn.y)) {
            bestD = dd;
            best = mn;
          }
        }
        if (!best) {
          for (const b of this.bosses) {
            if (b.dispersedT > 0) continue;
            const dd = Math.hypot(b.x - cp.x, b.y - cp.y);
            if (dd < bestD && this.allyEngageable(b.x, b.y)) {
              bestD = dd;
              best = b;
            }
          }
        }
        if (best) {
          this.starShots.push({
            x: cp.x,
            y: cp.y,
            tx: best.x,
            ty: best.y,
            t: 0,
            dur: Math.max(0.12, bestD / 560),
            color: cp.mem.color,
            target: best,
          });
          this.audio.starShot();
        }
      }
    } else {
      for (const cp of this.companions) cp.fireT = Math.max(cp.fireT || 0, 0.8);
    }
    for (let i = this.starShots.length - 1; i >= 0; i--) {
      const sh = this.starShots[i];
      sh.t += dt;
      if (sh.t >= sh.dur) {
        const tg = sh.target;
        if (tg && tg.hp !== undefined && tg.dead === false) {
          this._killMinion(tg);
        } else if (tg && tg.root !== undefined && tg.dispersedT <= 0) {
          this._damageBoss(tg, 6);
          tg.interfereCd = tg.interfereCd || 0;
          if (tg.interfereCd <= 0) {
            tg.stun(0.5);
            tg.interfereCd = 4;
          }
        }
        this.starShots.splice(i, 1);
      }
    }

    /* 强光脉冲特效计时 & 脉冲冷却 / 驱散红利 */
    this.pulseCd = Math.max(0, this.pulseCd - dt);
    this.dispelBuffT = Math.max(0, this.dispelBuffT - dt);
    for (let i = this.pulseFx.length - 1; i >= 0; i--) {
      const pf = this.pulseFx[i];
      pf.t += dt;
      if (pf.t > 0.4) this.pulseFx.splice(i, 1);
    }
    for (let i = this.voiceFx.length - 1; i >= 0; i--) {
      const vf = this.voiceFx[i];
      vf.t += dt;
      if (vf.t > vf.life) this.voiceFx.splice(i, 1);
    }

    /* 黑雾 */
    for (let i = this.fogs.length - 1; i >= 0; i--) {
      const f = this.fogs[i];
      f.t += dt;
      if (f.t > f.life) this.fogs.splice(i, 1);
    }
    this.inFog = this.fogs.some((f) => Math.hypot(p.x - f.x, p.y - f.y) < 74);
    if (this.inFog) {
      p.slowT = Math.max(p.slowT, 0.3);
    }

    /* 震荡波 */
    for (let i = this.shocks.length - 1; i >= 0; i--) {
      const s = this.shocks[i];
      s.t += dt;
      if (s.t >= 1.2 && !s.blasted) {
        s.blasted = true;
        this.spawnShockBlast(s.x, s.y);
      }
      if (s.t > 2.2) this.shocks.splice(i, 1);
    }

    /* 涟漪 */
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.t += dt;
      if (r.t > 0.9) this.ripples.splice(i, 1);
    }

    /* 道具拾取 */
    for (const item of this.items) {
      if (item.taken) continue;
      if (Math.hypot(p.x - item.x, p.y - item.y) > 30) continue;
      if (item.kind === 'drink') {
        if (!p.heal()) continue;
        this.audio.pickup('drink');
        this.cb.onToast('深夜冰红茶 · 恢复 1 格生命');
      } else if (item.kind === 'battery') {
        if (p.battery > 90 && p.flickerT <= 0) continue;
        p.addBattery();
        this.audio.pickup('battery');
        this.cb.onToast('5 号电池 · 手电电量 +45%');
      } else if (item.kind === 'coffee') {
        p.coffeeT = 8;
        this.audio.pickup('drink');
        this.cb.onToast('☕ 速溶咖啡 · 移速 +25%（8 秒）');
      } else if (item.kind === 'headphone') {
        p.quietT = 6;
        this.audio.pickup('battery');
        this.cb.onToast('🎧 降噪耳机 · 疾跑静音 6 秒');
      } else if (item.kind === 'cheat') {
        p.cheatT = 12;
        this.audio.pickup('drink');
        this.cb.onToast('📝 考场小抄 · 破译速度 +80%（12 秒）');
      } else if (item.kind === 'powerbank') {
        p.battery = p.batteryMax;
        this.audio.pickup('battery');
        this.cb.onToast('🔌 充电宝 · 手电电量回满');
      } else if (item.kind === 'amulet') {
        p.shieldT = Math.max(p.shieldT, 2.5);
        this.audio.shieldBlock();
        this.cb.onToast('🧿 平安符 · 2.5 秒护盾');
      } else if (item.kind === 'diary') {
        this.audio.diary();
        this.hud.showDiary(item.text);
      }
      item.taken = true;
    }

    /* 伙伴跟随 */
    for (let i = 0; i < this.companions.length; i++) {
      const cp = this.companions[i];
      const tx = p.x - Math.cos(p.aim) * (34 + i * 22) - Math.sin(p.aim) * (18 + i * 10);
      const ty = p.y - Math.sin(p.aim) * (34 + i * 22) + Math.cos(p.aim) * (18 + i * 10);
      cp.x += (tx - cp.x) * Math.min(1, dt * 4);
      cp.y += (ty - cp.y) * Math.min(1, dt * 4);
    }

    const nowChased = this.bosses.some((b) => b.state === 'chase');
    if (nowChased && !this._wasChased) {
      this.player.adrenT = 2;
      this.cb.onToast('💨 肾上腺素飙升 · 短暂加速！');
    }
    this._wasChased = nowChased;

    /* 渐进难度：未破译任何终端的前 120 秒为过渡期（梦魇限速） */
    const doneCount = this.terminals.filter((tm) => tm.done).length;
    const grace = doneCount === 0 && this.time < 120;
    this.bossPace = grace ? 0.78 : 1;
    this.bossGrace = grace ? 0.85 : 1;
    this.bossAtkCd = grace ? 2.2 : 2.0;
    if (!grace && !this._graceAnnounced) {
      this._graceAnnounced = true;
      this.hud.showWarning('热身结束 · 梦魇全速苏醒！', 1400);
      this.audio.alarmPulse();
    }

    /* 威胁度 / 心跳 / 雪花 / 低语 */
    let chased = false;
    let near = Infinity;
    let blindBoss = false;
    for (const b of this.bosses) {
      if (b.dispersedT > 0) continue;
      if (b.state === 'chase') chased = true;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      near = Math.min(near, d);
      if (d < 380 && (!p.flashOn || !this.beamHitsBoss(b))) blindBoss = true;
    }
    this.whisperCd -= dt;
    if (this.whisper) {
      this.whisper.t -= dt;
      if (this.whisper.t <= 0) this.whisper = null;
    } else if (this.whisperCd <= 0 && (blindBoss || this.inFog)) {
      this.whisperCd = 4.5 + Math.random() * 3;
      const texts = ['高数补考', '明日早八', 'DDL 还有 10 分钟', '论文查重 98%', '绩点 2.1'];
      this.whisper = {
        text: texts[Math.floor(Math.random() * texts.length)],
        t: 1.6,
        life: 1.6,
        side: Math.floor(Math.random() * 4),
        flick: Math.random() * 10,
      };
    }
    const hb = chased
      ? 1
      : this.inFog
        ? 0.75
        : blindBoss
          ? 0.6
          : near < 300
            ? 0.5
            : near < 600
              ? 0.25
              : 0.1;
    this.heartLevel = hb;
    this.audio.update(dt, hb, {
      chase: chased,
      gateWar: doneCount >= 3 || this.gate.open || this.consoleT > 0,
    });

    /* 拉闸/开门后：红色边缘倒计时警报脉冲 */
    if (this.gateAlarmEl) {
      this.gateAlarmEl.classList.toggle('active', this.consoleT > 0 || this.gate.open);
    }

    this.staticLevel = Math.max(0, this.staticLevel - dt * 1.5);
    const staticBase = chased ? 0.1 : near < 220 ? 0.06 : 0;
    const staticEl = document.getElementById('static-layer');
    if (staticEl) staticEl.style.opacity = Math.min(0.22, staticBase + this.staticLevel * 0.14).toFixed(3);
    const vig = document.getElementById('alert-vignette');
    if (vig) {
      vig.style.opacity = chased ? '' : String(Math.max(0, (near < 320 ? 0.35 : 0) + this.staticLevel * 0.3));
      vig.classList.toggle('chasing', chased);
      vig.classList.toggle('pulsing', !chased && near < 320);
    }

    /* 相机 */
    const targetX = p.x - this.vw / 2;
    const targetY = p.y - this.vh / 2;
    this.cam.x += (targetX - this.cam.x) * Math.min(1, dt * 8);
    this.cam.y += (targetY - this.cam.y) * Math.min(1, dt * 8);
    this._clampCam();
    if (this.shakeT > 0) this.shakeT -= dt;

    /* 冲刺残影 */
    if (p.dashT > 0 || p.starT > 0) {
      this._ghostT = (this._ghostT || 0) - dt;
      if (this._ghostT <= 0) {
        this._ghostT = 0.06;
        this.playerGhosts.push({ x: p.x, y: p.y, aim: p.aim, t: 0 });
      }
    }
    for (let i = this.playerGhosts.length - 1; i >= 0; i--) {
      const gh = this.playerGhosts[i];
      gh.t += dt;
      if (gh.t > 0.28) this.playerGhosts.splice(i, 1);
    }

    /* 脚步扬尘 */
    if (p.moving && !p.vault) {
      this._footT = (this._footT || 0) - dt;
      if (this._footT <= 0) {
        this._footT = p.sprinting ? 0.14 : 0.24;
        this.footDust.push({
          x: p.x + (Math.random() - 0.5) * 8,
          y: p.y + 7 + (Math.random() - 0.5) * 4,
          t: 0,
          life: 0.5,
          r: 1.6 + Math.random() * 2.2,
        });
      }
    }
    for (let i = this.footDust.length - 1; i >= 0; i--) {
      const d = this.footDust[i];
      d.t += dt;
      if (d.t > d.life) this.footDust.splice(i, 1);
    }

    /* 环境浮尘 */
    if (this.motes.length === 0) {
      for (let i = 0; i < 26; i++) {
        this.motes.push({
          x: p.x + (Math.random() - 0.5) * 480,
          y: p.y + (Math.random() - 0.5) * 480,
          vx: (Math.random() - 0.5) * 12,
          vy: (Math.random() - 0.5) * 9 - 3,
          phase: Math.random() * 6,
          size: 1 + Math.random() * 1.4,
        });
      }
    }
    for (const mo of this.motes) {
      mo.x += mo.vx * dt;
      mo.y += mo.vy * dt;
      const ddx = mo.x - p.x;
      const ddy = mo.y - p.y;
      if (Math.hypot(ddx, ddy) > 300) {
        mo.x = p.x + (Math.random() - 0.5) * 460;
        mo.y = p.y + (Math.random() - 0.5) * 460;
      }
    }

    /* 廊灯滋啦闪烁 */
    for (let i = 0; i < this.lampFlick.length; i++) {
      const target = Math.sin(this.time * 9 + i * 5.3) > 0.94 || Math.random() < 0.008 ? 0.22 : 1;
      this.lampFlick[i] += (target - this.lampFlick[i]) * Math.min(1, dt * 14);
    }

    /* 伙伴星尘拖尾 */
    for (const cp of this.companions) {
      cp.dustT = (cp.dustT || 0) - dt;
      if (cp.dustT <= 0) {
        cp.dustT = 0.12;
        this.dust.push({
          x: cp.x + (Math.random() - 0.5) * 8,
          y: cp.y + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 12,
          vy: (Math.random() - 0.5) * 12 - 8,
          t: 0,
          life: 0.8,
          color: cp.mem.color,
        });
      }
    }
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i];
      d.t += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.t > d.life) this.dust.splice(i, 1);
    }

    /* 星门开启：能量粒子 */
    if (this.gate.open) {
      if (Math.random() < dt * 22) {
        const gate2 = this.map.gate;
        this.gateParticles.push({
          x: gate2.x + Math.random() * gate2.w,
          y: gate2.y + gate2.h * (0.2 + Math.random() * 0.8),
          vy: -26 - Math.random() * 40,
          t: 0,
          life: 1.2 + Math.random() * 0.8,
        });
      }
    }
    for (let i = this.gateParticles.length - 1; i >= 0; i--) {
      const gp = this.gateParticles[i];
      gp.t += dt;
      gp.y += gp.vy * dt;
      if (gp.t > gp.life) this.gateParticles.splice(i, 1);
    }

    /* 胜利 / 失败 */
    if (this.gate.open) {
      const g = this.map.gate;
      if (p.x > g.x && p.x < g.x + g.w && p.y > g.y && p.y < g.y + g.h) this._win();
    }
  }

  _findInteract() {
    const p = this.player;
    let best = null;
    for (const tm of this.terminals) {
      if (tm.done) continue;
      const d = Math.hypot(p.x - tm.x, p.y - tm.y);
      if (d < 72 && (!best || d < best.d)) best = { kind: 'terminal', ref: tm, d };
    }
    if (best) return best;

    if (this.terminals.every((t) => t.done) && !this.gate.open) {
      const cb = this.map.consoleBox;
      const d = Math.hypot(p.x - (cb.x + cb.w / 2), p.y - (cb.y + cb.h / 2));
      if (d < 86) return { kind: 'console', ref: cb, d };
    }
    for (const cab of this.map.cabinets) {
      const d = Math.hypot(p.x - (cab.x + cab.w / 2), p.y - (cab.y + cab.h / 2));
      if (d < 58) return { kind: 'cabinet', ref: cab, d };
    }
    for (const dr of this.map.doors) {
      const d = Math.hypot(p.x - (dr.x + dr.w / 2), p.y - (dr.y + dr.h / 2));
      if (d < 92) return { kind: 'door', ref: dr, d };
    }
    for (const wd of this.map.windows) {
      const d = Math.hypot(p.x - (wd.x + wd.w / 2), p.y - (wd.y + wd.h / 2));
      if (d < 64) return { kind: 'window', ref: wd, d };
    }
    for (const pl of this.map.planks) {
      if (pl.dropped) continue;
      const d = Math.hypot(p.x - (pl.x + pl.w / 2), p.y - (pl.y + pl.h / 2));
      if (d < 66) return { kind: 'plank', ref: pl, d };
    }
    for (const bed of this.map.napBeds) {
      const d = Math.hypot(p.x - bed.x, p.y - bed.y);
      if (d < 150) return { kind: 'bed', ref: bed, d };
    }
    return null;
  }

  _clampCam() {
    this.cam.x = Math.max(0, Math.min(MAP_W - this.vw, this.cam.x));
    this.cam.y = Math.max(0, Math.min(MAP_H - this.vh, this.cam.y));
  }

  _interactBubble() {
    const p = this.player;
    if (p.hidden) {
      const cab = p.hidingCabinet || p.hidden;
      return cab
        ? { text: this.cabState && this.cabState.warned ? '[E] 快钻出书柜！' : '[E] 钻出书柜（自动翻滚到安全侧）', x: cab.x + cab.w / 2, y: cab.y - 8 }
        : null;
    }
    if (p.bedded) {
      return { text: '[E] 钻出被窝', x: p.bedded.x, y: p.bedded.y - 34 };
    }
    if (this.qte || this.state !== 'play' || this.uiPaused) return null;
    const it = this.interact;
    if (!it) return null;
    if (it.kind === 'terminal') {
      return { text: it.ref.done ? '' : '[E] 点亮放映机 · ' + it.ref.mem.title, x: it.ref.x, y: it.ref.y - 44 };
    }
    if (it.kind === 'console') {
      const cb = this.map.consoleBox;
      return { text: '[E] 拉闸开门（长按 3 秒）', x: cb.x + cb.w / 2, y: cb.y - 12 };
    }
    if (it.kind === 'cabinet') {
      return { text: '[E] 进柜躲藏', x: it.ref.x + it.ref.w / 2, y: it.ref.y - 8 };
    }
    if (it.kind === 'window') {
      return { text: '[E] 翻越矮窗', x: it.ref.x + it.ref.w / 2, y: it.ref.y - 4 };
    }
    if (it.kind === 'plank') {
      return { text: '[E] 放倒木板', x: it.ref.x + it.ref.w / 2, y: it.ref.y - 12 };
    }
    if (it.kind === 'bed') {
      return {
        text: it.ref.cd > 0 ? `被窝凉着 ${Math.ceil(it.ref.cd)}s` : '[E] 钻被窝躲藏 · 回 1 心',
        x: it.ref.x,
        y: it.ref.y - 30,
      };
    }
    if (it.kind === 'door') {
      return {
        text: it.ref.broken ? '门已损坏' : it.ref.closed ? '[E] 开门' : '[E] 关门',
        x: it.ref.x + it.ref.w / 2,
        y: it.ref.y - 12,
      };
    }
    return null;
  }

  _win() {
    if (this.state !== 'play') return;
    this.state = 'win';
    this.audio.win();
    const time = Math.round(this.time);
    let rank = 'B';
    if (this.hits === 0 && time <= 240) rank = 'S';
    else if (this.hits <= 2 && time <= 420) rank = 'A';
    this.cb.onWin({
      time,
      hits: this.hits,
      deciphered: this.terminals.filter((t) => t.done).length,
      hitsByBoss: this.hitsByBoss,
      lastBoss: this.lastBoss,
      rank,
    });
  }

  _fail() {
    this.state = 'fail';
    this.audio.fail();
    this.cb.onFail({
      time: Math.round(this.time),
      deciphered: this.terminals.filter((t) => t.done).length,
      hits: this.hits,
      hitsByBoss: this.hitsByBoss,
      cause: this.lastBoss || '噩梦',
    });
  }

  /* ---------- 渲染 ---------- */

  _render() {
    const c = this.ctx;
    const p = this.player;
    const W = this.vw;
    const H = this.vh;
    let ox = 0;
    let oy = 0;
    if (this.shakeT > 0) {
      ox = (Math.random() - 0.5) * 10 * this.shakeT * 3;
      oy = (Math.random() - 0.5) * 10 * this.shakeT * 3;
    }
    const camX = Math.round(this.cam.x + ox);
    const camY = Math.round(this.cam.y + oy);

    /* 1. 常亮地形（低亮度） */
    c.clearRect(0, 0, W, H);
    c.drawImage(this.map.staticCanvas, camX, camY, W, H, 0, 0, W, H);
    c.fillStyle = 'rgba(3,5,11,0.58)';
    c.fillRect(0, 0, W, H);

    c.save();
    c.translate(-camX, -camY);

    /* 2. 光圈遮罩：光锥多边形 + 护身圈 */
    const conePts = p.flashOn
      ? this.lighting.castCone(p.x, p.y, p.aim, LIGHT_HALF, this.lightRange, this.map.shadowSegments, 96)
      : null;
    c.save();
    c.beginPath();
    if (conePts) {
      c.moveTo(p.x, p.y);
      for (let i = 0; i < conePts.length; i += 2) c.lineTo(conePts[i], conePts[i + 1]);
      c.closePath();
    }
    c.moveTo(p.x + AURA_R, p.y);
    c.arc(p.x, p.y, AURA_R, 0, Math.PI * 2);
    c.clip();

    /* 光内：亮层重绘 */
    c.drawImage(this.map.staticCanvas, camX, camY, W, H, camX, camY, W, H);

    /* 光内才显形的恐怖元素 */
    for (const f of this.fogs) drawFog(c, f, this.time);
    for (const s of this.shocks) drawShock(c, s);
    for (const b of this.bosses) b.draw(c, this.time);
    for (const mn of this.minions) if (!mn.dead) drawMinion(c, mn, this.time);
    c.restore();

    /* 2.5 手电半影羽化 + 护身圈外晕（低画质仅保留主光锥） */
    this._drawSoftBeam(c, conePts);

    /* 3. 常驻可见的物件（低亮） */
    this._drawAlwaysEntities(c, camX, camY);

    /* 4. 半径 > 光界的元素：涟漪（听觉可视化，黑暗中可见） */
    for (const r of this.ripples) drawRipple(c, r, this.time);
    for (const f of this.fogs) {
      /* 黑雾在黑暗中留极淡轮廓，踩上才知道危险 */
      c.globalAlpha = 0.1;
      c.fillStyle = '#1a1030';
      c.beginPath();
      c.arc(f.x, f.y, 66, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
    }

    /* 4.4 黑暗中 BOSS 的微光眼点（90 < 距离 ≤ 340 且在光外） */
    this._drawDarkBossEyes(c);

    /* 环境浮尘 */
    for (const mo of this.motes) {
      const tw = 0.5 + 0.5 * Math.sin(this.time * 1.8 + mo.phase);
      c.globalAlpha = 0.06 + tw * 0.08;
      c.fillStyle = '#cfe2ff';
      c.fillRect(mo.x, mo.y, mo.size, mo.size);
    }
    c.globalAlpha = 1;

    /* 伙伴星弹 & 强光脉冲特效 */
    for (const sh of this.starShots) {
      const k = sh.t / sh.dur;
      const x = sh.x + (sh.tx - sh.x) * k;
      const y = sh.y + (sh.ty - sh.y) * k;
      c.globalAlpha = 0.9;
      c.fillStyle = sh.color;
      c.beginPath();
      c.arc(x, y, 4.5, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 0.35;
      c.beginPath();
      c.arc(x - (sh.tx - sh.x) * 0.03, y - (sh.ty - sh.y) * 0.03, 7, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
    }
    for (const pf of this.pulseFx) {
      const k = pf.t / 0.4;
      const R = 30 + k * 330;
      c.strokeStyle = `rgba(235,246,255,${0.8 * (1 - k)})`;
      c.lineWidth = 6 * (1 - k) + 1;
      c.beginPath();
      c.arc(pf.x, pf.y, R, pf.aim - 0.55, pf.aim + 0.55);
      c.stroke();
      c.strokeStyle = `rgba(160,220,255,${0.5 * (1 - k)})`;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(pf.x, pf.y, R * 0.7, pf.aim - 0.65, pf.aim + 0.65);
      c.stroke();
    }

    /* 星尘拖尾 */
    for (const d of this.dust) {
      const a = 1 - d.t / d.life;
      c.globalAlpha = Math.max(0, a * 0.7);
      c.fillStyle = d.color;
      c.fillRect(d.x, d.y, 2.2, 2.2);
    }
    c.globalAlpha = 1;

    /* 星轨引路：3/3 后指向星门；开局/迷路阶段指向最近未破译终端 */
    if (this.terminals.every((tm) => tm.done)) {
      if (!this.gate.open) this._drawGuideLine(c);
    } else {
      this._drawTerminalGuide(c);
    }

    /* 5. 玩家与伙伴 */
    if (this.state !== 'win') this._drawPlayer(c, camX, camY);
    for (const cp of this.companions) this._drawCompanion(c, cp);

    /* 经典招式浮字（释放技能时在主角身旁飘出） */
    for (const vf of this.voiceFx) {
      const k = Math.max(0, 1 - vf.t / vf.life);
      c.save();
      c.globalAlpha = Math.min(1, k * 1.8) * 0.95;
      c.fillStyle = vf.color;
      c.font = '900 15px "Microsoft YaHei", sans-serif';
      c.textAlign = 'center';
      c.shadowColor = vf.color;
      c.shadowBlur = 14;
      c.fillText(vf.text, vf.x, vf.y - vf.t * 30);
      c.restore();
    }

    /* 6. 手电体积光 */
    if (conePts && p.flashOn) {
      const g = c.createRadialGradient(p.x, p.y, 12, p.x, p.y, this.lightRange);
      g.addColorStop(0, `rgba(205,228,255,${p.flickerT > 0 ? 0.1 + Math.random() * 0.08 : 0.13})`);
      g.addColorStop(1, 'rgba(205,228,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(p.x, p.y);
      for (let i = 0; i < conePts.length; i += 2) c.lineTo(conePts[i], conePts[i + 1]);
      c.closePath();
      c.fill();
    }

    /* 7. 终端边缘方向微光 */
    this._drawEdgeBeacons(c, camX, camY, W, H);

    /* 8. 黑暗低语（压迫文字一闪而过） */
    if (this.whisper) {
      const w = this.whisper;
      const alpha = Math.sin(Math.min(1, (w.life - w.t) / 0.3 + 0.25) * Math.PI) * (0.5 + 0.5 * Math.sin(this.time * 30 + w.flick));
      const posMap = [
        [camX + 90, camY + H - 150],
        [camX + W - 230, camY + 130],
        [camX + 120, camY + 120],
        [camX + W - 250, camY + H - 160],
      ];
      const [wx, wy] = posMap[w.side];
      c.save();
      c.globalAlpha = Math.max(0, Math.min(0.42, alpha * 0.42));
      c.fillStyle = '#c9a6ff';
      c.font = '900 22px "Microsoft YaHei", sans-serif';
      c.shadowColor = 'rgba(150,80,220,0.8)';
      c.shadowBlur = 18;
      c.fillText(w.text, wx, wy);
      c.restore();
    }

    c.restore();
    if (this.flashFxT > 0) {
      c.fillStyle = `rgba(255,255,255,${(this.flashFxT / 0.11) * 0.12})`;
      c.fillRect(0, 0, W, H);
    }
  }

  /* ---------- M13 画面精修 ---------- */

  _drawSoftBeam(c, conePts) {
    const p = this.player;
    /* 护身圈外晕：90px → 128px 环带极淡渐变 */
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.beginPath();
    c.arc(p.x, p.y, 128, 0, Math.PI * 2);
    c.arc(p.x, p.y, 90, 0, Math.PI * 2, true);
    const aura = c.createRadialGradient(p.x, p.y, 90, p.x, p.y, 128);
    aura.addColorStop(0, 'rgba(125,211,252,0.08)');
    aura.addColorStop(1, 'rgba(125,211,252,0)');
    c.fillStyle = aura;
    c.fill('evenodd');
    c.restore();

    /* 低画质/touch：仅保留主光锥与静态光池 */
    if (!p.flashOn || !conePts || this.lowFx) return;

    /* 外层冷青半影：33° / 450px，墙体遮挡（48 射线） */
    const softPts = this.lighting.castCone(
      p.x,
      p.y,
      p.aim,
      (33 * Math.PI) / 180,
      450,
      this.map.shadowSegments,
      48
    );
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.beginPath();
    c.moveTo(p.x, p.y);
    for (let i = 0; i < softPts.length; i += 2) c.lineTo(softPts[i], softPts[i + 1]);
    c.closePath();
    c.clip();
    const gOut = c.createRadialGradient(p.x, p.y, 20, p.x, p.y, 450);
    gOut.addColorStop(0, 'rgba(125,211,252,0.065)');
    gOut.addColorStop(1, 'rgba(125,211,252,0)');
    c.fillStyle = gOut;
    c.fillRect(p.x - 460, p.y - 460, 920, 920);
    c.restore();

    /* 内层暖白核心束：16° / 390px，裁在主光锥内 */
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.beginPath();
    c.moveTo(p.x, p.y);
    for (let i = 0; i < conePts.length; i += 2) c.lineTo(conePts[i], conePts[i + 1]);
    c.closePath();
    c.clip();
    const gIn = c.createRadialGradient(p.x, p.y, 10, p.x, p.y, 390);
    gIn.addColorStop(0, 'rgba(255,244,214,0.095)');
    gIn.addColorStop(1, 'rgba(255,244,214,0)');
    c.fillStyle = gIn;
    c.fillRect(p.x - 400, p.y - 400, 800, 800);
    c.restore();

    /* 光锥边界内侧 2px 柔光描边，消除硬切剪纸感 */
    c.save();
    c.beginPath();
    c.moveTo(p.x, p.y);
    for (let i = 0; i < conePts.length; i += 2) c.lineTo(conePts[i], conePts[i + 1]);
    c.closePath();
    c.clip();
    c.strokeStyle = 'rgba(180,220,255,0.12)';
    c.lineWidth = 2;
    c.shadowColor = 'rgba(160,210,255,0.3)';
    c.shadowBlur = 8;
    c.beginPath();
    c.moveTo(p.x, p.y);
    for (let i = 0; i < conePts.length; i += 2) c.lineTo(conePts[i], conePts[i + 1]);
    c.closePath();
    c.stroke();
    c.restore();
  }

  _drawDarkBossEyes(c) {
    const p = this.player;
    const t = this.time;
    for (const b of this.bosses) {
      if (b.dispersedT > 0) continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d <= AURA_R || d > 340) continue;
      if (p.flashOn && this.beamHitsBoss(b)) continue;
      const ang = Math.atan2(p.y - b.y, p.x - b.x);
      const px = -Math.sin(ang);
      const py = Math.cos(ang);
      if (b.type === 'lava') {
        /* DDL：朝向玩家的一对炽热眼点（间距 10px）+ 极淡外晕 */
        const halo = 0.14 + 0.08 * Math.sin(t * 7);
        const hg = c.createRadialGradient(b.x, b.y, 2, b.x, b.y, 14);
        hg.addColorStop(0, `rgba(255,90,46,${halo.toFixed(3)})`);
        hg.addColorStop(1, 'rgba(255,90,46,0)');
        c.fillStyle = hg;
        c.beginPath();
        c.arc(b.x, b.y, 14, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#ff6a2e';
        c.shadowColor = 'rgba(255,90,46,0.85)';
        c.shadowBlur = 7;
        c.beginPath();
        c.arc(b.x - px * 5, b.y - py * 5, 2.2, 0, Math.PI * 2);
        c.arc(b.x + px * 5, b.y + py * 5, 2.2, 0, Math.PI * 2);
        c.fill();
        c.shadowBlur = 0;
      } else {
        /* 幽灵：3 个错落鬼眼微点，透明度 0.10~0.26 呼吸 */
        const fx = Math.cos(ang);
        const fy = Math.sin(ang);
        const offs = [
          [-4, -5, 0],
          [3.5, -1, 1.3],
          [-1.5, 4.5, 2.1],
        ];
        c.shadowColor = 'rgba(255,77,109,0.7)';
        c.shadowBlur = 4;
        for (const [side, fwd, ph] of offs) {
          const a = 0.1 + 0.16 * (0.5 + 0.5 * Math.sin(t * 2.6 + ph));
          c.fillStyle = `rgba(255,77,109,${a.toFixed(3)})`;
          c.beginPath();
          c.arc(b.x + px * side + fx * fwd, b.y + py * side + fy * fwd, 1.8, 0, Math.PI * 2);
          c.fill();
        }
        c.shadowBlur = 0;
      }
    }
  }

  _drawGuideLine(c) {
    const p = this.player;
    const g = this.map.gate;
    const tx = g.x + g.w / 2;
    const ty = g.y + g.h;
    const mx = (p.x + tx) / 2 + 70;
    const my = (p.y + ty) / 2 - 50;
    c.save();
    c.setLineDash([16, 20]);
    c.lineWidth = 2.6;
    c.lineDashOffset = -this.time * 90;
    c.strokeStyle = `rgba(140, 232, 255, ${0.2 + 0.1 * Math.sin(this.time * 2.4)})`;
    c.beginPath();
    c.moveTo(p.x, p.y);
    c.quadraticCurveTo(mx, my, tx, ty);
    c.stroke();
    c.lineDashOffset = -this.time * 90 - 12;
    c.strokeStyle = `rgba(255, 214, 110, ${0.14 + 0.08 * Math.sin(this.time * 2.4 + 1)})`;
    c.beginPath();
    c.moveTo(p.x, p.y);
    c.quadraticCurveTo(mx, my, tx, ty);
    c.stroke();
    c.restore();
  }

  _drawTerminalGuide(c) {
    const p = this.player;
    if (p.hidden || p.bedded) return;
    let best = null;
    let bd = Infinity;
    for (const tm of this.terminals) {
      if (tm.done) continue;
      const d = Math.hypot(tm.x - p.x, tm.y - p.y);
      if (d < bd) {
        bd = d;
        best = tm;
      }
    }
    if (!best) return;
    /* 开局前 8 秒必显；之后仅在尚未开始破译且距离 >350 时淡青色引导 */
    if (!(this.time < 8 || (!this.startedDecipher && bd > 350))) return;
    const mx = (p.x + best.x) / 2 + 46;
    const my = (p.y + best.y) / 2 - 52;
    c.save();
    c.setLineDash([10, 18]);
    c.lineWidth = 2;
    c.lineDashOffset = -this.time * 64;
    c.strokeStyle = `rgba(150, 238, 255, ${0.14 + 0.07 * Math.sin(this.time * 2.2)})`;
    c.beginPath();
    c.moveTo(p.x, p.y);
    c.quadraticCurveTo(mx, my, best.x, best.y);
    c.stroke();
    c.restore();
  }

  _drawAlwaysEntities(c, camX, camY) {
    const t = this.time;
    const inView = (x, y, m = 200) =>
      x > camX - m && x < camX + this.vw + m && y > camY - m && y < camY + this.vh + m;

    /* 记忆放映机（老式电视）：进度越高雪花越少、主题光越亮 */
    for (const tm of this.terminals) {
      if (!inView(tm.x, tm.y)) continue;
      c.save();
      c.translate(tm.x, tm.y);
      const pulse = 1 + Math.sin(t * 2.4) * 0.06;
      const prog = tm.done ? 1 : tm.progress;
      const breathe = tm.done ? 0.07 : 0.1 + 0.05 * Math.sin(t * 2.2 + tm.x);
      c.globalAlpha = breathe;
      c.fillStyle = tm.mem.color;
      c.beginPath();
      c.arc(0, 0, 52, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;

      /* 地面投影 */
      c.fillStyle = 'rgba(0,0,0,0.45)';
      c.beginPath();
      c.ellipse(0, 20, 30, 9, 0, 0, Math.PI * 2);
      c.fill();

      /* 天线 */
      c.strokeStyle = 'rgba(200,215,240,0.75)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(-6, -14);
      c.lineTo(-16, -33);
      c.moveTo(7, -14);
      c.lineTo(14, -35);
      c.stroke();
      c.fillStyle = 'rgba(225,238,255,0.9)';
      c.beginPath();
      c.arc(-16, -33, 2, 0, Math.PI * 2);
      c.arc(14, -35, 2, 0, Math.PI * 2);
      c.fill();

      /* 电视机身 */
      c.fillStyle = '#161b28';
      c.strokeStyle = tm.done ? 'rgba(140,255,190,0.85)' : `rgba(130,175,225,${0.4 + prog * 0.45})`;
      c.lineWidth = 2;
      roundRectPath(c, -25, -16, 50, 34, 5);
      c.fill();
      c.stroke();

      /* 屏幕 */
      c.fillStyle = '#070a12';
      c.fillRect(-20, -11, 34, 24);

      /* 主题色光影：进度越高越亮 */
      if (prog > 0.02) {
        const gl = c.createRadialGradient(-3, 1, 2, -3, 1, 27);
        gl.addColorStop(0, hexA(tm.mem.color, 0.1 + 0.55 * prog));
        gl.addColorStop(1, hexA(tm.mem.color, 0));
        c.fillStyle = gl;
        c.fillRect(-20, -11, 34, 24);
      }

      /* 雪花噪点：进度越高越少；点亮后变成稳定星芒 */
      if (!tm.done) {
        const n = Math.round(16 * (1 - prog)) + 2;
        for (let i = 0; i < n; i++) {
          c.fillStyle = `rgba(235,245,255,${0.1 + Math.random() * 0.28})`;
          c.fillRect(-19 + Math.random() * 32, -10 + Math.random() * 22, 1.4, 1.4);
        }
        c.fillStyle = 'rgba(200,230,255,0.06)';
        c.fillRect(-20, ((t * 26) % 24) - 11, 34, 1.2);
      } else {
        c.fillStyle = hexA(tm.mem.color, 0.9);
        c.beginPath();
        c.arc(-3, 1, 3.2, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = hexA(tm.mem.color, 0.5);
        c.lineWidth = 1.5;
        c.beginPath();
        c.arc(-3, 1, 6.5 + Math.sin(t * 3) * 1.1, 0, Math.PI * 2);
        c.stroke();
      }

      /* 旋钮 */
      c.fillStyle = '#2a3245';
      c.beginPath();
      c.arc(19, -4, 2.4, 0, Math.PI * 2);
      c.arc(19, 4, 2.4, 0, Math.PI * 2);
      c.fill();

      /* 外圈进度环 */
      c.strokeStyle = tm.done ? 'rgba(140,255,190,0.9)' : tm.mem.color;
      c.lineWidth = 2;
      c.globalAlpha = 0.32;
      c.beginPath();
      c.arc(0, 0, 32 * pulse, 0, Math.PI * 2);
      c.stroke();
      if (!tm.done) {
        c.globalAlpha = 0.85;
        c.beginPath();
        c.arc(0, 0, 36, -Math.PI / 2, -Math.PI / 2 + tm.progress * Math.PI * 2);
        c.stroke();
      }
      c.globalAlpha = 1;
      c.fillStyle = tm.done ? 'rgba(200,255,220,0.9)' : 'rgba(230,240,255,0.9)';
      c.font = '600 11px "Microsoft YaHei", sans-serif';
      c.textAlign = 'center';
      c.fillText(tm.mem.title, 0, -46);
      c.restore();
    }

    /* 星门 */
    const g = this.map.gate;
    if (inView(g.x + g.w / 2, g.y + g.h / 2, 300)) {
      c.save();
      c.translate(g.x + g.w / 2, g.y + g.h / 2);
      const open = this.map.gate.open;
      c.fillStyle = open ? 'rgba(255,222,140,0.16)' : 'rgba(120,70,200,0.12)';
      c.fillRect(-g.w / 2 - 6, -g.h / 2 - 6, g.w + 12, g.h + 12);
      c.strokeStyle = open ? 'rgba(255,214,110,0.95)' : 'rgba(150,100,230,0.7)';
      c.lineWidth = 3;
      c.strokeRect(-g.w / 2, -g.h / 2, g.w, g.h);
      if (open) {
        for (let i = 0; i < 3; i++) {
          c.strokeStyle = `rgba(${120 + i * 40},${230 - i * 30},255,${0.5 - i * 0.12})`;
          c.beginPath();
          c.arc(0, 0, 26 + i * 16 + Math.sin(t * 3 + i) * 4, t * 2 + i, t * 2 + i + 4.4);
          c.stroke();
        }
        /* 旋转光环 */
        for (let i = 0; i < 2; i++) {
          c.strokeStyle = i === 0 ? 'rgba(140,235,255,0.55)' : 'rgba(255,214,110,0.5)';
          c.lineWidth = 2;
          c.beginPath();
          c.arc(0, 0, 64 + i * 18, t * (1.4 - i * 0.5), t * (1.4 - i * 0.5) + 5.2);
          c.stroke();
        }
        c.lineWidth = 3;
      } else {
        c.setLineDash([8, 10]);
        c.strokeStyle = 'rgba(180,140,255,0.4)';
        c.beginPath();
        c.arc(0, 0, 40, t * 0.6, t * 0.6 + 4.4);
        c.stroke();
        c.setLineDash([]);
      }
      c.restore();
    }

    /* 拉闸控制台 */
    const cb = this.map.consoleBox;
    if (inView(cb.x, cb.y, 160)) {
      c.save();
      c.translate(cb.x + cb.w / 2, cb.y + cb.h / 2);
      c.fillStyle = '#232838';
      c.fillRect(-cb.w / 2, -cb.h / 2, cb.w, cb.h);
      c.fillStyle = this.terminals.every((tm) => tm.done) ? '#ffd977' : '#3a4054';
      c.fillRect(-cb.w / 2 + 6, -cb.h / 2 + 6, 10, 8);
      c.fillStyle = 'rgba(230,240,255,0.75)';
      c.font = '10px "Microsoft YaHei", sans-serif';
      c.textAlign = 'center';
      c.fillText('拉闸', 8, 4);
      c.restore();
    }

    /* 木板/矮窗/书柜 */
    for (const pl of this.map.planks) {
      if (!inView(pl.x, pl.y, 120)) continue;
      const cx = pl.x + pl.w / 2;
      const cy = pl.y + pl.h / 2;
      if (pl.broken) {
        c.fillStyle = 'rgba(120,100,80,0.35)';
        c.fillRect(pl.x - 8, pl.y - 8, pl.w + 16, pl.h + 16);
      } else if (pl.dropped) {
        c.fillStyle = '#6b5433';
        c.fillRect(pl.x, pl.y, pl.w, pl.h);
        c.strokeStyle = 'rgba(40,28,14,0.9)';
        c.strokeRect(pl.x + 0.5, pl.y + 0.5, pl.w - 1, pl.h - 1);
      } else {
        c.save();
        c.translate(cx, cy);
        c.rotate(-0.6);
        c.fillStyle = 'rgba(120,96,60,0.85)';
        c.fillRect(-pl.w / 2, -5, pl.w, 10);
        c.restore();
        c.fillStyle = 'rgba(255,230,150,0.35)';
        c.fillRect(cx - 2, cy - 2, 4, 4);
      }
    }
    for (const wd of this.map.windows) {
      if (!inView(wd.x, wd.y, 120)) continue;
      c.strokeStyle = 'rgba(150,200,255,0.4)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(wd.x + 6, wd.y + wd.h / 2);
      c.lineTo(wd.x + wd.w - 6, wd.y + wd.h / 2);
      c.stroke();
    }
    for (const cab of this.map.cabinets) {
      if (!inView(cab.x, cab.y, 120)) continue;
      let shakeX = 0;
      let shakeY = 0;
      if (this.player.hidden === cab && this.cabState && this.cabState.warned) {
        shakeX = (Math.random() - 0.5) * 3;
        shakeY = (Math.random() - 0.5) * 2;
      }
      c.save();
      c.translate(shakeX, shakeY);
      c.fillStyle = '#33283f';
      c.fillRect(cab.x, cab.y, cab.w, cab.h);
      c.strokeStyle = 'rgba(190,160,230,0.5)';
      c.lineWidth = 1.5;
      c.strokeRect(cab.x + 0.5, cab.y + 0.5, cab.w - 1, cab.h - 1);
      c.fillStyle = 'rgba(220,210,240,0.6)';
      c.fillRect(cab.x + cab.w / 2 - 2, cab.y + cab.h / 2 - 4, 4, 8);
      c.font = '10px "Microsoft YaHei", sans-serif';
      c.textAlign = 'center';
      c.fillStyle = 'rgba(200,180,240,0.5)';
      c.fillText('记忆书柜', cab.x + cab.w / 2, cab.y - 6);
      c.restore();
    }

    /* 木门 */
    for (const dr of this.map.doors) {
      if (!inView(dr.x, dr.y, 120)) continue;
      if (dr.broken) {
        c.fillStyle = 'rgba(120,96,60,0.4)';
        c.fillRect(dr.x + dr.w / 2 - 6, dr.y + dr.h / 2 - 6, 12, 12);
        c.fillStyle = 'rgba(200,170,120,0.45)';
        c.fillRect(dr.x + 2, dr.y + 2, 5, 5);
        c.fillRect(dr.x + dr.w - 7, dr.y + dr.h - 7, 5, 5);
      } else if (dr.closed) {
        c.fillStyle = 'rgba(0,0,0,0.4)';
        c.fillRect(dr.x + 4, dr.y + 6, dr.w, dr.h);
        c.fillStyle = '#5d4530';
        c.fillRect(dr.x, dr.y, dr.w, dr.h);
        c.strokeStyle = 'rgba(24,16,8,0.9)';
        c.lineWidth = 2;
        c.strokeRect(dr.x + 1, dr.y + 1, dr.w - 2, dr.h - 2);
        c.strokeStyle = 'rgba(150,120,80,0.5)';
        c.lineWidth = 1;
        for (let i = 1; i < 4; i++) {
          c.beginPath();
          if (dr.axis === 'v') {
            c.moveTo(dr.x + 3, dr.y + (dr.h / 4) * i);
            c.lineTo(dr.x + dr.w - 3, dr.y + (dr.h / 4) * i);
          } else {
            c.moveTo(dr.x + (dr.w / 4) * i, dr.y + 3);
            c.lineTo(dr.x + (dr.w / 4) * i, dr.y + dr.h - 3);
          }
          c.stroke();
        }
        c.fillStyle = '#ffd977';
        c.beginPath();
        c.arc(dr.x + dr.w / 2, dr.y + dr.h / 2, 3, 0, Math.PI * 2);
        c.fill();
      } else {
        c.strokeStyle = 'rgba(150,120,80,0.35)';
        c.lineWidth = 2;
        c.setLineDash([6, 6]);
        c.strokeRect(dr.x, dr.y, dr.w, dr.h);
        c.setLineDash([]);
      }
    }

    /* 弹跳星阵 */
    for (const pad of this.map.pads) {
      if (!inView(pad.x, pad.y, 100)) continue;
      c.save();
      c.translate(pad.x, pad.y);
      c.strokeStyle = `rgba(120,230,255,${0.5 + Math.sin(t * 4) * 0.2})`;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, pad.r, 0, Math.PI * 2);
      c.stroke();
      c.rotate(t * 1.4);
      for (let i = 0; i < 5; i++) {
        c.rotate((Math.PI * 2) / 5);
        c.beginPath();
        c.moveTo(pad.r - 8, 0);
        c.lineTo(pad.r + 6, 0);
        c.stroke();
      }
      c.restore();
    }

    /* 道具微光图标（放大 + 呼吸光环 + 漂浮标签） */
    for (const item of this.items) {
      if (item.taken || !inView(item.x, item.y, 90)) continue;
      const glow = 0.5 + Math.sin(t * 3 + item.x) * 0.35;
      c.save();
      c.translate(item.x, item.y);
      /* 呼吸光环 */
      c.strokeStyle = `rgba(255,255,255,${0.12 + 0.12 * glow})`;
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(0, 0, 18 + glow * 5, 0, Math.PI * 2);
      c.stroke();
      const colors = {
        drink: '#ffb066',
        battery: '#8fe3a8',
        diary: '#dfe7ff',
        coffee: '#d8a06a',
        headphone: '#9fb3d9',
        cheat: '#f4e9c8',
        powerbank: '#8fd8e3',
        amulet: '#ffd977',
      };
      const labels = {
        drink: '冰红茶',
        battery: '5号电池',
        diary: '记忆碎片',
        coffee: '速溶咖啡',
        headphone: '降噪耳机',
        cheat: '考场小抄',
        powerbank: '充电宝',
        amulet: '平安符',
      };
      c.fillStyle = `rgba(255,255,255,${0.05 * glow})`;
      c.beginPath();
      c.arc(0, 0, 20, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = colors[item.kind] || '#dfe7ff';
      c.globalAlpha = 0.95;
      if (item.kind === 'drink') {
        c.fillRect(-7, -10, 14, 20);
        c.fillStyle = '#5b3a20';
        c.fillRect(-3, -13, 6, 5);
        c.fillStyle = 'rgba(255,255,255,0.5)';
        c.fillRect(-5, -6, 3, 8);
      } else if (item.kind === 'battery') {
        c.fillRect(-9, -5, 18, 12);
        c.fillRect(9, -2, 4, 6);
        c.fillStyle = 'rgba(10,20,14,0.6)';
        c.fillRect(-6, -2, 12, 3);
      } else if (item.kind === 'coffee') {
        c.fillRect(-7, -6, 14, 14);
        c.fillStyle = 'rgba(255,255,255,0.5)';
        c.fillRect(-7, -6, 14, 3);
        c.strokeStyle = 'rgba(180,220,255,0.7)';
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(-2, -10);
        c.quadraticCurveTo(0, -13, 2, -10);
        c.stroke();
      } else if (item.kind === 'headphone') {
        c.strokeStyle = c.fillStyle;
        c.lineWidth = 2.6;
        c.beginPath();
        c.arc(0, 0, 7, Math.PI, Math.PI * 2);
        c.stroke();
        c.fillRect(-9, -1, 4, 8);
        c.fillRect(5, -1, 4, 8);
      } else if (item.kind === 'cheat') {
        c.fillRect(-6, -9, 12, 18);
        c.fillStyle = 'rgba(80,70,50,0.7)';
        c.fillRect(-4, -6, 8, 1.6);
        c.fillRect(-4, -2, 8, 1.6);
        c.fillRect(-4, 2, 6, 1.6);
      } else if (item.kind === 'powerbank') {
        c.fillRect(-7, -6, 14, 12);
        c.fillStyle = 'rgba(10,26,30,0.8)';
        c.beginPath();
        c.moveTo(1, -4);
        c.lineTo(-3, 1);
        c.lineTo(0, 1);
        c.lineTo(-1, 4);
        c.lineTo(3, -1);
        c.lineTo(0, -1);
        c.closePath();
        c.fill();
      } else if (item.kind === 'amulet') {
        c.beginPath();
        c.moveTo(0, -8);
        c.lineTo(7, 6);
        c.lineTo(-7, 6);
        c.closePath();
        c.fill();
        c.fillStyle = 'rgba(120,40,30,0.85)';
        c.beginPath();
        c.arc(0, 1, 2.4, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillRect(-8, -10, 16, 20);
        c.fillStyle = '#8a92b8';
        c.fillRect(-5, -6, 10, 2);
        c.fillRect(-5, -2, 10, 2);
        c.fillRect(-5, 2, 10, 2);
      }
      c.globalAlpha = 1;
      c.fillStyle = 'rgba(226,236,255,0.75)';
      c.font = '600 10px "Microsoft YaHei", sans-serif';
      c.textAlign = 'center';
      c.fillText(labels[item.kind] || '', 0, -26);
      c.restore();
    }

    /* 世界内进度条（单层紧凑） */
    if (this.progressUI) {
      const pu = this.progressUI;
      const w = 76;
      const h = 6;
      c.save();
      c.globalAlpha = 0.95;
      c.fillStyle = 'rgba(6,10,20,0.8)';
      c.fillRect(pu.x - w / 2, pu.y, w, h);
      c.fillStyle = pu.color || '#7dd3fc';
      c.fillRect(pu.x - w / 2 + 1, pu.y + 1, (w - 2) * (pu.pct / 100), h - 2);
      c.strokeStyle = 'rgba(255,255,255,0.25)';
      c.lineWidth = 1;
      c.strokeRect(pu.x - w / 2 + 0.5, pu.y + 0.5, w - 1, h - 1);
      c.fillStyle = 'rgba(230,240,255,0.9)';
      c.font = '600 10px "Microsoft YaHei", sans-serif';
      c.textAlign = 'center';
      c.fillText(`${Math.round(pu.pct)}%`, pu.x, pu.y - 5);
      c.restore();
    }

    /* [E] 交互气泡（世界内大字） */
    const bubble = this._interactBubble();
    if (bubble) {
      c.save();
      c.font = '700 14px "Microsoft YaHei", sans-serif';
      const tw = c.measureText(bubble.text).width;
      const bw = tw + 26;
      const bh = 26;
      const bx = bubble.x - bw / 2;
      const by = bubble.y - bh + Math.sin(t * 3.2) * 2;
      c.fillStyle = 'rgba(8,14,28,0.85)';
      c.beginPath();
      c.roundRect(bx, by, bw, bh, 7);
      c.fill();
      c.strokeStyle = 'rgba(125,211,252,0.65)';
      c.lineWidth = 1.5;
      c.stroke();
      c.fillStyle = '#eaf4ff';
      c.textAlign = 'center';
      c.fillText(bubble.text, bubble.x, by + 18);
      c.restore();
    }

    /* 廊灯滋啦闪烁 */
    for (let i = 0; i < this.map.decorLamps.length; i++) {
      const lamp = this.map.decorLamps[i];
      if (!inView(lamp.x, lamp.y, lamp.r + 60)) continue;
      const a = 0.11 * (this.lampFlick[i] || 1);
      const g = c.createRadialGradient(lamp.x, lamp.y, 4, lamp.x, lamp.y, lamp.r);
      g.addColorStop(0, `rgba(255,196,120,${a})`);
      g.addColorStop(1, 'rgba(255,196,120,0)');
      c.fillStyle = g;
      c.fillRect(lamp.x - lamp.r, lamp.y - lamp.r, lamp.r * 2, lamp.r * 2);
    }

    /* 雷达技能：穿透黑暗标记 */
    if (this.player.radarT > 0) {
      for (const b of this.bosses) {
        c.save();
        c.strokeStyle = `rgba(255,60,80,${0.5 + Math.sin(t * 8) * 0.3})`;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(b.x, b.y, 46, 0, Math.PI * 2);
        c.stroke();
        c.fillStyle = 'rgba(255,90,110,0.9)';
        c.font = '600 11px "Microsoft YaHei", sans-serif';
        c.textAlign = 'center';
        c.fillText(b.name, b.x, b.y - 54);
        c.restore();
      }
    }
  }

  _drawPlayer(c, camX, camY) {
    const p = this.player;
    const t = this.time;
    if (p.hidden && !p.flashOn) {
      const cab = p.hidden;
      c.strokeStyle = 'rgba(220,200,255,0.25)';
      c.strokeRect(cab.x - 2, cab.y - 2, cab.w + 4, cab.h + 4);
      return;
    }
    if (p.bedded) {
      const bed = p.bedded;
      c.save();
      c.translate(bed.x, bed.y);
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.beginPath();
      c.ellipse(0, 10, 34, 12, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#3d4a66';
      c.beginPath();
      c.ellipse(0, 0, 30, 14, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(220,230,250,0.35)';
      c.beginPath();
      c.ellipse(-6, -3, 16, 7, -0.2, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(230,240,255,0.7)';
      c.font = '600 12px "Microsoft YaHei", sans-serif';
      c.textAlign = 'center';
      c.fillText('Zzz…', 22, -20 + Math.sin(this.time * 2) * 3);
      c.restore();
      return;
    }

    /* 冲刺残影 */
    for (const gh of this.playerGhosts) {
      const a = 1 - gh.t / 0.28;
      c.globalAlpha = a * 0.22;
      c.fillStyle = '#9fc4ff';
      c.beginPath();
      c.arc(gh.x, gh.y, 11, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;

    /* 脚步扬尘 */
    for (const d of this.footDust) {
      const k = 1 - d.t / d.life;
      c.globalAlpha = k * 0.3;
      c.fillStyle = '#aab4c8';
      c.beginPath();
      c.arc(d.x, d.y, d.r * (1.4 - k * 0.4), 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;

    const flick = p.flickerT > 0 ? 0.4 + Math.random() * 0.6 : 1;
    c.save();
    c.translate(p.x, p.y);

    /* 护身幽光 */
    const aura = c.createRadialGradient(0, 0, 4, 0, 0, AURA_R);
    aura.addColorStop(0, `rgba(150,190,255,${0.1 * flick})`);
    aura.addColorStop(1, 'rgba(150,190,255,0)');
    c.fillStyle = aura;
    c.beginPath();
    c.arc(0, 0, AURA_R, 0, Math.PI * 2);
    c.fill();

    /* 影子 */
    c.fillStyle = 'rgba(0,0,0,0.4)';
    c.beginPath();
    c.ellipse(0, 10, 11, 4.5, 0, 0, Math.PI * 2);
    c.fill();

    /* 星阵加速拖尾 */
    if (p.starT > 0) {
      c.strokeStyle = 'rgba(120,230,255,0.5)';
      c.lineWidth = 2;
      for (let i = 1; i <= 3; i++) {
        c.beginPath();
        c.arc(0, 0, 16 + i * 8, p.aim + Math.PI - 0.5, p.aim + Math.PI + 0.5);
        c.stroke();
      }
    }

    const blink = p.invulnT > 0 && Math.floor(t * 12) % 2 === 0;
    if (blink) c.globalAlpha = 0.55;

    const moving = p.moving;
    const bob = moving ? Math.sin(p.stepPhase) * 1.5 : Math.sin(t * 2.2) * 0.7;
    const swing = moving ? Math.sin(p.stepPhase) * 3.4 : 0;
    const ax = Math.cos(p.aim);
    const ay = Math.sin(p.aim);

    c.save();
    c.translate(0, bob);
    if (p.crouching) c.scale(0.9, 0.9);

    /* 双腿 */
    c.fillStyle = '#20263a';
    c.beginPath();
    c.roundRect(-6.5, 5 + swing * 0.55, 4.6, 7.5, 2);
    c.fill();
    c.beginPath();
    c.roundRect(1.9, 5 - swing * 0.55, 4.6, 7.5, 2);
    c.fill();

    /* 背包（背向准星一侧） */
    c.fillStyle = '#5a4128';
    c.beginPath();
    c.roundRect(-ax * 8 - 4, -ay * 8 - 4, 8, 8, 2.5);
    c.fill();
    c.strokeStyle = 'rgba(30,20,10,0.8)';
    c.lineWidth = 1;
    c.stroke();

    /* 卫衣身体 */
    const bodyG = c.createRadialGradient(-2, -3, 2, 0, 0, 12);
    bodyG.addColorStop(0, '#3f5f96');
    bodyG.addColorStop(1, '#27385c');
    c.fillStyle = bodyG;
    c.beginPath();
    c.roundRect(-8, -6, 16, 14, 5.5);
    c.fill();
    c.strokeStyle = 'rgba(12,18,34,0.9)';
    c.lineWidth = 1.4;
    c.stroke();
    /* 连帽绳高光 */
    c.fillStyle = 'rgba(200,220,255,0.25)';
    c.fillRect(-3.5, -5, 7, 2);

    /* 手臂 + 手电（朝准星） */
    c.save();
    c.rotate(p.aim);
    c.fillStyle = '#2c4270';
    c.beginPath();
    c.roundRect(3, -2.6, 10, 5.2, 2.2);
    c.fill();
    c.fillStyle = '#e9d3b4';
    c.beginPath();
    c.arc(14.5, 0, 2.2, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#cfd9ea';
    c.fillRect(14.5, -2, 7, 4);
    if (p.flashOn) {
      c.fillStyle = `rgba(205,230,255,${0.7 + Math.sin(t * 15) * 0.2})`;
      c.beginPath();
      c.arc(22, 0, 2.6, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();

    /* 头部 */
    c.fillStyle = '#f0cfae';
    c.beginPath();
    c.arc(0, -9, 6.2, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(60,40,26,0.5)';
    c.lineWidth = 1;
    c.stroke();
    /* 头发：背向准星覆盖 */
    c.fillStyle = '#1d2230';
    c.beginPath();
    c.arc(0, -9, 6.2, p.aim + Math.PI - 1.35, p.aim + Math.PI + 1.35);
    c.fill();
    /* 方向眉线 */
    c.strokeStyle = '#2a2f40';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(ax * 4.6 - ay * 2.6, -9 + ay * 4.6 + ax * 2.6);
    c.lineTo(ax * 4.6 + ay * 2.6, -9 + ay * 4.6 - ax * 2.6);
    c.stroke();

    c.restore();
    c.globalAlpha = 1;

    /* 护盾 */
    if (p.shieldT > 0) {
      c.strokeStyle = `rgba(251,191,36,${0.55 + Math.sin(t * 8) * 0.25})`;
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(0, 0, 22 + Math.sin(t * 6) * 2, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  }

  _drawCompanion(c, cp) {
    const t = this.time;
    const bob = Math.sin(t * 3 + cp.phase) * 3;
    c.save();
    c.translate(cp.x, cp.y + bob);
    const col = cp.mem.color;
    const g = c.createRadialGradient(0, 0, 2, 0, 0, 18);
    g.addColorStop(0, `${col}aa`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, 18, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = col;
    c.beginPath();
    c.arc(0, 0, 7, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#0d1020';
    c.beginPath();
    c.arc(-2.4, -1, 1.4, 0, Math.PI * 2);
    c.arc(2.4, -1, 1.4, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = `${col}cc`;
    c.lineWidth = 1.6;
    c.beginPath();
    c.arc(0, 1, 3.4, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();
    c.restore();
  }

  _drawEdgeBeacons(c, camX, camY, W, H) {
    const targets = [];
    for (const tm of this.terminals) {
      if (!tm.done) targets.push({ x: tm.x, y: tm.y, color: tm.mem.color, title: tm.mem.title });
    }
    if (this.terminals.every((tm) => tm.done) && !this.gate.open) {
      const g = this.map.gate;
      targets.push({ x: g.x + g.w / 2, y: g.y + g.h / 2, color: 'rgba(255,214,110,1)', title: '终焉星门' });
    }
    for (const tg of targets) {
      const dx = tg.x - this.player.x;
      const dy = tg.y - this.player.y;
      const d = Math.hypot(dx, dy);
      if (d < 420) continue;
      const ang = Math.atan2(dy, dx);
      const sx = clampNum(this.player.x + Math.cos(ang) * 320, this.cam.x + 48, this.cam.x + W - 48);
      const sy = clampNum(this.player.y + Math.sin(ang) * 320, this.cam.y + 48, this.cam.y + H - 48);
      c.save();
      c.translate(sx, sy);
      c.rotate(ang);
      c.fillStyle = tg.color;
      c.globalAlpha = 0.75 + Math.sin(this.time * 2.4) * 0.25;
      c.beginPath();
      c.moveTo(20, 0);
      c.lineTo(-8, 9);
      c.lineTo(-2, 0);
      c.lineTo(-8, -9);
      c.closePath();
      c.fill();
      c.restore();
      c.globalAlpha = 1;
      c.save();
      c.fillStyle = tg.color;
      c.globalAlpha = 0.85;
      c.font = '700 11px "Microsoft YaHei", sans-serif';
      c.textAlign = 'center';
      const lx = clampNum(sx - Math.cos(ang) * 34, this.cam.x + 40, this.cam.x + W - 40);
      const ly = clampNum(sy - Math.sin(ang) * 24 + 20, this.cam.y + 30, this.cam.y + H - 24);
      c.fillText(tg.title, lx, ly);
      c.restore();
    }
  }

  /* ---------- 生命周期 ---------- */

  pause() {
    if (this.uiPaused) return;
    this.uiPaused = true;
    this.pauseByUser = true;
    if (this.pauseOverlay) this.pauseOverlay.classList.remove('stage-hidden');
  }

  resume() {
    if (!this.uiPaused) return;
    this.uiPaused = false;
    this.pauseByUser = false;
    if (this.pauseOverlay) this.pauseOverlay.classList.add('stage-hidden');
  }

  _resumeFromPause() {
    this.resume();
  }

  setInputEnabled(v) {
    this.cardOpen = !v;
    this.uiPaused = !v;
    if (!v) {
      this.keys.clear();
      this.joy.x = 0;
      this.joy.y = 0;
      this.holdE = false;
      this.player.vault = null;
      if (this.qte) {
        this.qte = null;
        this.hud.qtePanel.classList.add('stage-hidden');
      }
    }
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.vw = window.innerWidth;
    this.vh = window.innerHeight;
    this.canvas.width = Math.round(this.vw * dpr);
    this.canvas.height = Math.round(this.vh * dpr);
    this.canvas.style.width = `${this.vw}px`;
    this.canvas.style.height = `${this.vh}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._clampCam();
  }

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    clearTimeout(this._hintHide);
    this._ac.abort();
    this.audio.dispose();
    document.body.classList.remove('touch-mode', 'speed-boost');
  }
}

function normAngle(a) {
  a = a % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clampNum(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function roundRectPath(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function drawRipple(c, r, t) {
  const k = r.t / 0.9;
  const rad = 20 + (r.r * 0.5) * k;
  c.strokeStyle = `rgba(${r.color},${0.5 * (1 - k)})`;
  c.lineWidth = r.kind === 'boss' ? 2 : 1.5;
  c.beginPath();
  c.arc(r.x, r.y, rad, 0, Math.PI * 2);
  c.stroke();
}

function drawFog(c, f, t) {
  const a = Math.min(1, f.t * 2, (f.life - f.t) * 1.2);
  const g = c.createRadialGradient(f.x, f.y, 6, f.x, f.y, 70);
  g.addColorStop(0, `rgba(48,24,80,${0.5 * a})`);
  g.addColorStop(0.7, `rgba(24,12,44,${0.32 * a})`);
  g.addColorStop(1, 'rgba(16,8,30,0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(f.x, f.y, 70, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = `rgba(160,90,255,${0.25 * a})`;
  c.beginPath();
  c.arc(f.x + Math.sin(t * 2) * 8, f.y + Math.cos(t * 2.6) * 8, 10, 0, Math.PI * 2);
  c.fill();
}

function drawShock(c, s) {
  if (s.t < 1.2) {
    const k = s.t / 1.2;
    c.strokeStyle = `rgba(255,40,50,${0.4 + 0.3 * Math.sin(s.t * 22)})`;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(s.x, s.y, 40 + k * 110, 0, Math.PI * 2);
    c.stroke();
  } else {
    const k = Math.min(1, (s.t - 1.2) / 0.8);
    c.strokeStyle = `rgba(255,70,60,${0.8 * (1 - k)})`;
    c.lineWidth = 5 * (1 - k) + 1;
    c.beginPath();
    c.arc(s.x, s.y, 150 + k * 60, 0, Math.PI * 2);
    c.stroke();
  }
}

function drawMinion(c, mn, t) {
  const bob = Math.sin(t * 4 + mn.phase) * 2.5;
  c.save();
  c.translate(mn.x, mn.y + bob);
  /* 地面影 */
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.beginPath();
  c.ellipse(0, 10, 11, 4.5, 0, 0, Math.PI * 2);
  c.fill();

  const hot = Math.sin(t * 5 + mn.phase) * 0.5 + 0.5;
  if (mn.type === 'hw') {
    /* 高数作业怪：飘浮试卷 */
    c.rotate(Math.sin(t * 2 + mn.phase) * 0.12);
    c.fillStyle = '#e8e4da';
    c.fillRect(-11, -14, 22, 28);
    c.strokeStyle = 'rgba(110,100,90,0.7)';
    c.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(-8, -9 + i * 6);
      c.lineTo(i === 3 ? 1 : 8, -9 + i * 6);
      c.stroke();
    }
    c.fillStyle = `rgba(255,70,60,${0.6 + hot * 0.4})`;
    c.beginPath();
    c.arc(-4, -2, 2.2, 0, Math.PI * 2);
    c.arc(4, -2, 2.2, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(180,40,40,0.8)';
    c.beginPath();
    c.moveTo(-5, 6);
    c.lineTo(5, 4);
    c.stroke();
  } else {
    /* 未读消息怪：红色通知气泡 */
    c.fillStyle = `rgba(220,60,70,${0.85 + hot * 0.15})`;
    c.beginPath();
    c.arc(0, -4, 13, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.moveTo(-4, 7);
    c.lineTo(2, 7);
    c.lineTo(-2, 14);
    c.closePath();
    c.fill();
    c.fillStyle = '#fff';
    c.font = '900 15px sans-serif';
    c.textAlign = 'center';
    c.fillText('!', 0, 2);
    c.fillStyle = '#1a0508';
    c.beginPath();
    c.arc(-5, -8, 1.6, 0, Math.PI * 2);
    c.arc(5, -8, 1.6, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();

  c.fillStyle = 'rgba(220,230,250,0.55)';
  c.font = '9px "Microsoft YaHei", sans-serif';
  c.textAlign = 'center';
  c.fillText(mn.type === 'hw' ? '高数作业怪' : '未读消息怪', mn.x, mn.y - 22 + bob);
}
