function makeLavaSprite() {
  const S = 200;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const c = cv.getContext('2d');
  const cx = S / 2;
  const cy = S / 2 + 8;

  c.save();
  c.translate(cx, cy);

  /* 熔岩躯体 */
  const body = c.createRadialGradient(0, -10, 10, 0, 0, 84);
  body.addColorStop(0, '#8e1f14');
  body.addColorStop(0.55, '#5c1410');
  body.addColorStop(1, '#2c0a0c');
  c.fillStyle = body;
  c.beginPath();
  c.ellipse(0, 0, 66, 74, 0, 0, Math.PI * 2);
  c.fill();

  /* 岩石尖刺 */
  c.fillStyle = '#1d0808';
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const r = 62 + (i % 3) * 8;
    c.save();
    c.rotate(a);
    c.beginPath();
    c.moveTo(r, -9);
    c.lineTo(r + 20, 0);
    c.lineTo(r, 9);
    c.closePath();
    c.fill();
    c.restore();
  }

  /* 熔岩裂纹 */
  c.strokeStyle = 'rgba(255, 120, 50, 0.95)';
  c.lineWidth = 2.5;
  c.shadowColor = 'rgba(255, 90, 30, 0.9)';
  c.shadowBlur = 10;
  const cracks = [
    [[-34, -30], [-16, -6], [-24, 16], [-8, 36]],
    [[22, -40], [12, -12], [26, 8], [14, 30]],
    [[-6, -52], [2, -24], [-2, 2], [6, 26]],
    [[40, 8], [22, 18], [30, 38]],
    [[-48, 10], [-30, 22], [-38, 40]],
  ];
  for (const path of cracks) {
    c.beginPath();
    path.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
    c.stroke();
  }
  c.shadowBlur = 0;

  /* 双眼 */
  c.fillStyle = '#ffdf9e';
  c.shadowColor = '#ffb347';
  c.shadowBlur = 12;
  c.beginPath();
  c.ellipse(-20, -26, 9, 5, -0.2, 0, Math.PI * 2);
  c.ellipse(20, -26, 9, 5, 0.2, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#ff6a2e';
  c.beginPath();
  c.arc(-20, -26, 3.2, 0, Math.PI * 2);
  c.arc(20, -26, 3.2, 0, Math.PI * 2);
  c.fill();
  c.shadowBlur = 0;

  /* 獠牙 */
  c.fillStyle = '#0f0505';
  c.beginPath();
  c.moveTo(-22, 22);
  c.lineTo(-12, 34);
  c.lineTo(-4, 22);
  c.closePath();
  c.moveTo(22, 22);
  c.lineTo(12, 34);
  c.lineTo(4, 22);
  c.closePath();
  c.fill();

  c.restore();
  return cv;
}

function makeGhostSprite() {
  const S = 180;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const c = cv.getContext('2d');
  const cx = S / 2;
  const cy = S / 2;

  c.save();
  c.translate(cx, cy);

  /* 修长暗紫残影 */
  const body = c.createLinearGradient(0, -70, 0, 84);
  body.addColorStop(0, 'rgba(52, 28, 82, 0.95)');
  body.addColorStop(0.5, 'rgba(30, 16, 52, 0.9)');
  body.addColorStop(1, 'rgba(12, 6, 22, 0.05)');
  c.fillStyle = body;
  c.beginPath();
  c.moveTo(0, -78);
  c.bezierCurveTo(30, -66, 34, -20, 24, 18);
  c.bezierCurveTo(20, 44, 30, 62, 14, 82);
  c.bezierCurveTo(4, 70, -2, 62, -12, 80);
  c.bezierCurveTo(-26, 56, -18, 40, -24, 16);
  c.bezierCurveTo(-34, -22, -28, -64, 0, -78);
  c.closePath();
  c.fill();

  /* 边缘微光 */
  c.strokeStyle = 'rgba(168, 112, 255, 0.5)';
  c.lineWidth = 2;
  c.shadowColor = 'rgba(150, 90, 255, 0.8)';
  c.shadowBlur = 12;
  c.stroke();

  /* 多只紫红鬼眼 */
  const eyes = [
    [-12, -34, 5], [10, -40, 4], [18, -22, 3.4], [-20, -18, 3.2],
    [0, -12, 4.4], [-6, 4, 2.6], [12, -2, 3],
  ];
  for (const [ex, ey, er] of eyes) {
    c.fillStyle = '#ff4d6d';
    c.shadowColor = '#ff2d55';
    c.shadowBlur = 10;
    c.beginPath();
    c.arc(ex, ey, er, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#b04dff';
    c.beginPath();
    c.arc(ex, ey, er * 0.45, 0, Math.PI * 2);
    c.fill();
  }
  c.shadowBlur = 0;

  c.restore();
  return cv;
}

export class Boss {
  constructor(map, cfg) {
    this.map = map;
    this.type = cfg.type;
    this.name = cfg.name;
    this.r = 22;
    this.detect = cfg.detect;
    this.speedPatrol = cfg.speedPatrol;
    this.speedChase = cfg.speedChase;
    this.patrol = cfg.patrol.map(([x, y]) => ({ x, y }));
    this.x = this.patrol[0].x;
    this.y = this.patrol[0].y;
    this.wp = 1;

    this.state = 'patrol';
    this.lastNoise = null;
    this.alertT = 0;
    this.chaseT = 0;
    this.stunT = 0;
    this.attackCd = 0;
    this.alertCd = 0;
    this.face = 0;
    this.moving = false;

    this.stepTimer = 0.6;
    this.fogTimer = 1.6;
    this.blinkCd = 3;
    this.shockTimer = 10;
    this.windup = 0;
    this.shockPos = null;

    this.phase2 = false;
    this.rage = false;
    this.guardPos = null;

    this.hpMax = this.type === 'lava' ? 120 : 95;
    this.hp = this.hpMax;
    this.hitFlashT = 0;
    this.stunResistT = 0;
    this.dispersedT = 0;

    this.breakT = 0;
    this.windowT = 0;
    this._stuckT = 0;
    this.interfereCd = 0;
    this.chaseTime = 0;

    this.sprite = this.type === 'lava' ? makeLavaSprite() : makeGhostSprite();
    this.darkEyes =
      this.type === 'lava'
        ? { kind: 'pair', color: '#ff6a2e', r: 2.2, spread: 10 }
        : { kind: 'triple', color: '#ff4d6d', r: 1.8, spread: 9 };
    this.trail = [];
    this._trailTimer = 0;
  }

  onNoise(x, y, radius, kind = 'run') {
    if (this.stunT > 0) return;
    const d = Math.hypot(this.x - x, this.y - y);
    if (d > radius) return;
    this.lastNoise = { x, y };
    if (this.state !== 'chase') {
      this.state = 'alert';
      this.alertT = 6.5;
    }
    if (this.type === 'ghost' && d > 150 && this.blinkCd <= 0) this._blinkToward(x, y);
  }

  _blinkToward(tx, ty) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const step = Math.min(110, d * 0.4);
    const solids = this.map.solidsForBoss();
    const solved = this.map.collideCircle(this.x + (dx / d) * step, this.y + (dy / d) * step, this.r, solids);
    this.x = solved.x;
    this.y = solved.y;
    this.blinkCd = 4.2;
    this.trail.length = 0;
  }

  stun(sec) {
    this.stunT = Math.max(this.stunT, sec);
    this.state = 'stunned';
    this.windup = 0;
  }

  setPhase2(guardPos) {
    this.phase2 = true;
    this.speedPatrol *= 1.15;
    this.speedChase *= 1.15;
    this.detect *= 1.1;
    if (guardPos) this.guardPos = guardPos;
  }

  update(dt, game) {
    const p = game.player;
    if (this.hitFlashT > 0) this.hitFlashT = Math.max(0, this.hitFlashT - dt);
    if (this.stunResistT > 0) this.stunResistT = Math.max(0, this.stunResistT - dt);
    if (this.dispersedT > 0) {
      this.dispersedT -= dt;
      this.moving = false;
      if (this.dispersedT <= 0) {
        this.hp = this.hpMax;
        this.stunResistT = 0;
        this.x = this.patrol[0].x;
        this.y = this.patrol[0].y;
        this.wp = 1;
        this.state = 'alert';
        this.lastNoise = null;
        this.alertT = 0;
        this.stunT = 0;
        this.windup = 0;
        game.hud.showWarning(`💀 「${this.name}」卷土重来…`, 1600);
        game.emitNoise(this.x, this.y, 380, 'boss');
      }
      return;
    }
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.alertCd = Math.max(0, this.alertCd - dt);
    this.blinkCd = Math.max(0, this.blinkCd - dt);
    this.interfereCd = Math.max(0, this.interfereCd - dt);
    if (this.stunT > 0) {
      this.stunT -= dt;
      if (this.stunT <= 0) this.state = 'alert';
      this.moving = false;
      return;
    }

    const dist = Math.hypot(p.x - this.x, p.y - this.y);
    const los = !this.map.lineBlocked(this.x, this.y, p.x, p.y);
    const detectR =
      this.detect * (game.bossGrace || 1) * (p.flashOn ? 1 : 0.5) * (this.rage ? 1.25 : 1) * (p.crouching ? 0.8 : 1);
    const hides = p.hidden || p.bedded || p.cloakT > 0;
    const sees = !hides && los && dist < detectR;

    if (sees) {
      this.state = 'chase';
      this.chaseT = 1.8;
    } else if (this.state === 'chase') {
      this.chaseT -= dt;
      if (this.chaseT <= 0) this.state = this.lastNoise ? 'alert' : 'patrol';
    }
    if (this.state === 'chase') this.chaseTime += dt;
    else this.chaseTime = 0;
    if (!hides && p.flashOn && this.alertCd <= 0 && game.beamHitsBoss(this)) {
      this.alertCd = 2.4;
      this.onNoise(p.x, p.y, 9999, 'flash');
    }
    if (this.rage && !hides) {
      this.state = 'chase';
      this.chaseT = 2.2;
    }

    let tx = null;
    let ty = null;
    let sp = this.speedPatrol;

    if (this.state === 'patrol') {
      if (this.phase2 && this.guardPos) {
        const t = game.time;
        tx = this.guardPos.x + Math.cos(t * 0.4) * 90;
        ty = this.guardPos.y + Math.sin(t * 0.4) * 90;
        sp = this.speedPatrol;
      } else {
        const wp = this.patrol[this.wp];
        tx = wp.x;
        ty = wp.y;
        if (Math.hypot(tx - this.x, ty - this.y) < 40) {
          this.wp = (this.wp + 1) % this.patrol.length;
        }
      }
    } else if (this.state === 'alert') {
      this.alertT -= dt;
      if (this.lastNoise) {
        tx = this.lastNoise.x;
        ty = this.lastNoise.y;
        sp = this.speedChase * 0.72;
        if (Math.hypot(tx - this.x, ty - this.y) < 36 || this.alertT <= 0) {
          this.state = 'patrol';
        }
      } else {
        this.state = 'patrol';
      }
    } else if (this.state === 'chase') {
      tx = p.x;
      ty = p.y;
      sp = this.speedChase;
      if (!hides && dist < this.r + p.r + 8 && this.attackCd <= 0) {
        this.attackCd = game.bossAtkCd || 1.7;
        game.playerHit(this);
      }
    }

    this.moving = false;
    if (tx !== null) {
      const fatigue = this.state === 'chase' && this.chaseTime > 5 ? 0.85 : 1;
      this._moveToward(tx, ty, sp * (game.bossPace || 1) * fatigue, dt, game);
    }

    if (this.moving) {
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = this.type === 'ghost' ? 0.75 : 0.6;
        game.onBossRipple(this);
      }
      this._trailTimer += dt;
      if (this._trailTimer > 0.08) {
        this._trailTimer = 0;
        this.trail.push({ x: this.x, y: this.y });
        if (this.trail.length > 5) this.trail.shift();
      }
    }

    /* 熔岩暴君：DDL 压力震荡波 */
    if (this.type === 'lava') {
      const fighting = this.state === 'chase' || (this.phase2 && this.state === 'patrol' && this.guardPos);
      if (this.windup > 0) {
        this.windup -= dt;
        if (this.windup <= 0) {
          game.spawnShockBlast(this.x, this.y);
          this.shockTimer = 10;
        }
      } else if (fighting) {
        this.shockTimer -= dt;
        if (this.shockTimer <= 0) {
          this.windup = 1.2;
          this.shockPos = { x: this.x, y: this.y };
          game.spawnShockWarning(this.x, this.y);
        }
      }
    }

    /* 内卷幽灵：焦虑黑雾 + 暗影闪烁 */
    if (this.type === 'ghost') {
      if (this.moving) {
        this.fogTimer -= dt;
        if (this.fogTimer <= 0) {
          this.fogTimer = 2.2;
          game.addFog(this.x, this.y);
        }
      }
      if ((this.state === 'alert' || this.state === 'chase') && this.blinkCd <= 0 && dist > 170) {
        this._blinkToward(p.x, p.y);
        game.onBossRipple(this);
      }
    }
  }

  _moveToward(tx, ty, sp, dt, game) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 1) return;
    const step = Math.min(d, sp * dt);
    const solids = this.map.solidsForBoss();
    const tryX = this.x + (dx / d) * step;
    const tryY = this.y + (dy / d) * step;
    const solved = this.map.collideCircle(tryX, tryY, this.r, solids);
    const moved = Math.hypot(solved.x - this.x, solved.y - this.y);

    if (moved < step * 0.3) {
      this._stuckT += dt;
      /* 木板路障：2 秒踩碎 */
      const plank = this._nearPlank(60);
      if (plank) {
        this.breakT += dt;
        if (this.breakT >= 2) {
          plank.broken = true;
          this.breakT = 0;
          game.onPlankBroken(plank);
        }
      }
      const door = this._nearDoor(64);
      if (door && door.closed && !door.broken) {
        this.doorBreakT = (this.doorBreakT || 0) + dt;
        if (this.doorBreakT >= 2) {
          door.closed = false;
          door.broken = true;
          this.doorBreakT = 0;
          this.map.refreshSegments();
          game.onDoorBroken(door);
        }
      } else {
        this.doorBreakT = Math.max(0, (this.doorBreakT || 0) - dt * 2);
      }
      /* 矮窗：极慢翻越 2.5 秒 */
      const win = this._nearWindow(50);
      if (win) {
        this.windowT += dt;
        if (this.windowT >= 2.5) {
          const cx = win.x + win.w / 2;
          const cy = win.y + win.h / 2;
          const len = Math.hypot(dx, dy) || 1;
          this.x = cx + (dx / len) * Math.max(win.w, win.h) * 0.85;
          this.y = cy + (dy / len) * Math.max(win.w, win.h) * 0.85;
          this.windowT = 0;
          this._stuckT = 0;
          game.emitNoise(this.x, this.y, 240, 'vault');
        }
      }
    } else {
      this._stuckT = 0;
      this.breakT = Math.max(0, this.breakT - dt * 2);
      this.windowT = Math.max(0, this.windowT - dt);
    }

    this.x = solved.x;
    this.y = solved.y;
    this.face = Math.atan2(dy, dx);
    this.moving = moved > 0.1;
  }

  _nearPlank(rng) {
    for (const pl of this.map.planks) {
      if (!pl.dropped || pl.broken) continue;
      const cx = pl.x + pl.w / 2;
      const cy = pl.y + pl.h / 2;
      if (Math.hypot(this.x - cx, this.y - cy) < rng + Math.max(pl.w, pl.h)) return pl;
    }
    return null;
  }

  _nearDoor(rng) {
    for (const dr of this.map.doors || []) {
      if (!dr.closed) continue;
      const cx = dr.x + dr.w / 2;
      const cy = dr.y + dr.h / 2;
      if (Math.hypot(this.x - cx, this.y - cy) < rng + Math.max(dr.w, dr.h) / 2 + this.r) return dr;
    }
    return null;
  }

  _nearWindow(rng) {
    for (const wd of this.map.windows) {
      const cx = wd.x + wd.w / 2;
      const cy = wd.y + wd.h / 2;
      if (Math.hypot(this.x - cx, this.y - cy) < rng + Math.max(wd.w, wd.h) / 2 + this.r) return wd;
    }
    return null;
  }

  draw(ctx, t) {
    if (this.dispersedT > 0) return;
    /* 残影 */
    if (this.type === 'lava' && this.state === 'chase') {
      for (let i = 0; i < this.trail.length; i++) {
        const tr = this.trail[i];
        ctx.globalAlpha = 0.05 + i * 0.02;
        ctx.fillStyle = '#ff5a2e';
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, 40, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    const bob = Math.sin(t * 3.2 + (this.type === 'ghost' ? 2 : 0)) * 3;
    const breathe = 1 + Math.sin(t * 2.6) * 0.045;

    /* 血红压迫光环 */
    const ringPulse = 0.7 + 0.3 * Math.sin(t * 4.2);
    ctx.strokeStyle = `rgba(255, 40, 55, ${0.5 * ringPulse})`;
    ctx.lineWidth = 3;
    ctx.shadowColor = 'rgba(255,30,40,0.9)';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(this.x, this.y, 64 + Math.sin(t * 3) * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    /* 光环 */
    const auraCol = this.type === 'lava' ? 'rgba(255,60,30,' : 'rgba(150,80,255,';
    const auraR = 58 + Math.sin(t * 4) * 6 + (this.rage ? 18 : 0);
    const g = ctx.createRadialGradient(this.x, this.y, 6, this.x, this.y, auraR + 26);
    g.addColorStop(0, auraCol + '0.32)');
    g.addColorStop(1, auraCol + '0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(this.x, this.y, auraR + 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(this.x, this.y + bob);
    ctx.scale(breathe * 1.08, breathe * 1.08);

    ctx.drawImage(this.sprite, -this.sprite.width / 2, -this.sprite.height / 2);

    if (this.stunT > 0) {
      ctx.strokeStyle = 'rgba(255,220,120,0.8)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const a = t * 6 + (i / 3) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 34, -52 + Math.sin(a) * 6, 3, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (this.hitFlashT > 0) {
      ctx.globalAlpha = (this.hitFlashT / 0.15) * 0.45;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 72, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    /* 震荡波蓄力预警 */
    if (this.windup > 0) {
      const k = 1 - this.windup / 1.2;
      ctx.strokeStyle = `rgba(255,40,50,${0.5 + 0.3 * Math.sin(t * 20)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(this.x, this.y, 40 + k * 120, 0, Math.PI * 2);
      ctx.stroke();
    }

    /* 名牌 */
    ctx.fillStyle = 'rgba(255, 170, 180, 0.9)';
    ctx.font = '700 12px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(this.name, this.x, this.y + 66);

    /* 血条（仅光内可见时随 BOSS 一起显形） */
    const bw = 68;
    const bh = 5;
    const bx = this.x - bw / 2;
    const by = this.y + 74;
    ctx.fillStyle = 'rgba(8,10,18,0.78)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = this.type === 'lava' ? 'rgba(255,90,60,0.95)' : 'rgba(190,120,255,0.95)';
    ctx.fillRect(bx, by, bw * Math.max(0, this.hp / this.hpMax), bh);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx - 1, by - 1, bw + 2, bh + 2);
  }
}

export function createBosses(map) {
  const a = new Boss(map, {
    type: 'lava',
    name: 'DDL 截止日',
    detect: 260,
    speedPatrol: 120,
    speedChase: 212,
    patrol: [
      [500, 1320],
      [860, 1120],
      [1260, 1260],
      [1560, 1500],
      [1000, 1700],
      [660, 1540],
    ],
  });
  const b = new Boss(map, {
    type: 'ghost',
    name: '早八 / 内卷',
    detect: 460,
    speedPatrol: 95,
    speedChase: 200,
    patrol: [
      [2010, 1010],
      [2300, 1300],
      [2050, 1600],
      [1300, 820],
      [920, 600],
      [1820, 620],
    ],
  });
  return [a, b];
}
