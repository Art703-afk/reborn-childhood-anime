const ICON_PATHS = {
  moon: '<path d="M12.6 9.6A5.4 5.4 0 0 1 6.4 3.4a5.4 5.4 0 1 0 6.2 6.2Z"/>',
  cone: '<path d="M2.6 13.4 6.2 5.2l4.6 4.6-8.2 3.6Z"/><path d="M9.2 7.2 13.4 3"/><path d="M10.2 10.2l3.2 1.6"/>',
  diamond: '<path d="M8 2.2 13.8 8 8 13.8 2.2 8Z"/><path d="M8 6.2v3.6"/>',
  shelter: '<path d="M2.6 12.2a5.4 5.4 0 0 1 10.8 0"/><path d="M4.8 13.4h6.4"/>',
  starShield:
    '<path d="M8 2 13 4.1v3.8c0 2.6-2.1 4.4-5 5.1-2.9-.7-5-2.5-5-5.1V4.1Z"/><path d="M8 5.4l.8 1.7 1.9.3-1.4 1.3.4 1.8L8 9.7l-1.7.8.4-1.8-1.4-1.3 1.9-.3Z"/>',
  dash: '<path d="M3 4.2 7 8l-4 3.8"/><path d="M8.6 4.2 12.6 8l-4 3.8"/>',
  radar: '<circle cx="8" cy="8" r="5.6"/><circle cx="8" cy="8" r="2.6"/><path d="M8 8 12.2 4.4"/>',
  notes:
    '<path d="M6.2 3v8.2"/><path d="M6.2 3l6-1.4v7.6"/><circle cx="4.6" cy="11.8" r="1.7"/><circle cx="10.6" cy="10.4" r="1.7"/>',
  expand:
    '<path d="M3 6.6V3h3.6"/><path d="M10.4 3H14v3.6"/><path d="M14 10.4V14h-3.6"/><path d="M6.6 14H3v-3.6"/>',
};

function svgIcon(name, size = 14) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${
    ICON_PATHS[name] || ''
  }</svg>`;
}

export class Hud {
  constructor(game, sig = {}) {
    this.game = game;
    this.$ = (id) => document.getElementById(id);
    this.statusPill = this.$('status-pill');
    this.statusIcon = this.$('status-icon');
    this.statusText = this.$('status-text');
    this.hearts = this.$('hud-hp');
    this.batteryFill = this.$('battery-fill');
    this.staminaFill = this.$('stamina-fill');
    this.objective = this.$('hud-objective');
    this.diaryToast = this.$('diary-toast');
    this.rescueBanner = this.$('rescue-banner');
    this.warningBanner = this.$('warning-banner');
    this.qtePanel = this.$('qte-panel');
    this.upgradeBar = this.$('upgrade-bar');
    this.qteCanvas = this.$('qte-canvas');
    this.qteCtx = this.qteCanvas.getContext('2d');
    this.radarCanvas = this.$('radar-canvas');
    this.radarCtx = this.radarCanvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.radarCanvas.width = 140 * dpr;
    this.radarCanvas.height = 140 * dpr;
    this.radarCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._acc = 0;
    this._diaryTimer = 0;
    this._warnTimer = 0;
    this._rescueTimer = 0;

    this.skillSlots = Array.from(document.querySelectorAll('.skill-slot'));
    const skillIcons = { xingmao: 'starShield', chaoren: 'dash', luoluo: 'radar' };
    this.skillSlots.forEach((slot) => {
      const iconEl = slot.querySelector('.skill-icon');
      if (iconEl) iconEl.innerHTML = svgIcon(skillIcons[slot.dataset.skill] || 'radar', 16);
    });
    this.skillSlots.forEach((slot) => {
      slot.addEventListener(
        'pointerdown',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          game.useSkill(Number(slot.dataset.slot));
        },
        sig
      );
    });
  }

  showDiary(text) {
    this.diaryToast.textContent = `📝 ${text}`;
    this.diaryToast.classList.remove('stage-hidden');
    clearTimeout(this._diaryTimer);
    this._diaryTimer = setTimeout(() => this.diaryToast.classList.add('stage-hidden'), 3600);
  }

  showRescue(text) {
    const el = this.rescueBanner.querySelector('.rb-text');
    el.textContent = text;
    this.rescueBanner.classList.remove('stage-hidden');
    clearTimeout(this._rescueTimer);
    this._rescueTimer = setTimeout(() => this.rescueBanner.classList.add('stage-hidden'), 2200);
  }

  showWarning(text, ms = 1200) {
    this.warningBanner.textContent = text;
    this.warningBanner.classList.remove('stage-hidden');
    clearTimeout(this._warnTimer);
    this._warnTimer = setTimeout(() => this.warningBanner.classList.add('stage-hidden'), ms);
  }

  showOffers(list) {
    if (!this.upgradeBar) return;
    this.upgradeBar.innerHTML = '';
    list.forEach((o, i) => {
      const btn = document.createElement('button');
      btn.className = 'upgrade-card';
      btn.innerHTML = `<span class="uc-key">${i + 1}</span><span class="uc-name">${o.name}</span><span class="uc-desc">${o.desc}</span>`;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.game.selectUpgrade(i);
      });
      this.upgradeBar.appendChild(btn);
    });
    this.upgradeBar.classList.remove('stage-hidden');
  }

  hideOffers() {
    if (!this.upgradeBar) return;
    this.upgradeBar.classList.add('stage-hidden');
    this.upgradeBar.innerHTML = '';
  }

  update(dt, t) {
    const g = this.game;
    const p = g.player;

    this.hearts.textContent = '❤'.repeat(Math.max(0, p.hp)) + '♡'.repeat(Math.max(0, p.hpMax - p.hp));
    if (this.batteryFill) {
      this.batteryFill.style.width = `${((p.battery / p.batteryMax) * 100).toFixed(0)}%`;
      this.batteryFill.classList.toggle('low', p.battery < p.batteryMax * 0.25 || p.flickerT > 0);
    }
    if (this.staminaFill) this.staminaFill.style.width = `${p.stamina.toFixed(0)}%`;

    this._acc += dt;
    if (this._acc > 0.1) {
      this._acc = 0;

      const chased = g.bosses.some((b) => b.state === 'chase');
      const st = chased ? 'chase' : p.flashOn ? 'light' : 'stealth';
      if (this.statusPill) {
        this.statusPill.dataset.state = st;
        const iconName = chased ? 'diamond' : p.bedded ? 'shelter' : p.flashOn ? 'cone' : 'moon';
        if (this._statusIconName !== iconName) {
          this._statusIconName = iconName;
          this.statusIcon.innerHTML = svgIcon(iconName, 14);
        }
        this.statusText.textContent = chased
          ? '被追击！'
          : p.bedded
            ? '被窝潜伏'
            : p.flashOn
              ? '灯光暴露'
              : p.crouching
                ? '蹲行潜行'
                : '暗影潜行';
      }

      const done = g.terminals.filter((tm) => tm.done).length;
      if (this.objective) {
        this.objective.textContent = g.gate.open
          ? '星门已开启 · 冲入大门逃生！'
          : done >= 3
            ? '三台放映机全部点亮 · 到北门长按 E 拉闸 3 秒'
            : `点亮记忆放映机 ${done}/3 · 唤醒童年伙伴`;
      }

      this.skillSlots.forEach((slot) => {
        const v = slot.dataset.slot;
        const stateEl = slot.querySelector('.skill-state');
        const i = Number(v) - 1;
        const sk = g.skills[i];
        slot.classList.toggle('locked', !sk.unlocked);
        if (!sk.unlocked) {
          slot.classList.remove('ready', 'cooling');
          if (stateEl) stateEl.textContent = '未唤醒';
        } else if (sk.cd > 0) {
          slot.classList.add('cooling');
          slot.classList.remove('ready');
          if (stateEl) stateEl.textContent = `冷却 ${Math.ceil(sk.cd)}s`;
        } else {
          slot.classList.add('ready');
          slot.classList.remove('cooling');
          if (stateEl) stateEl.textContent = '就绪';
        }
      });
    }
    /* 雷达每帧绘制（扫描扇形动画） */
    this.drawRadar(g);

    /* QTE */
    if (g.qte) {
      this.qtePanel.classList.remove('stage-hidden');
      this.drawQte(g.qte);
    } else {
      this.qtePanel.classList.add('stage-hidden');
    }
    /* 校准/破译期间临时收起升级卡，避免遮挡；结束后自动恢复 */
    if (this.upgradeBar) {
      this.upgradeBar.classList.toggle('stage-hidden', !g.offers.length || !!g.qte || !!g.deciphering);
    }
  }

  drawQte(qte) {
    const c = this.qteCtx;
    const S = 190;
    const cx = S / 2;
    const cy = S / 2;
    c.clearRect(0, 0, S, S);

    c.beginPath();
    c.arc(cx, cy, 78, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(125,211,252,0.2)';
    c.lineWidth = 10;
    c.stroke();

    const zone = qte.zone || 0.34;
    c.beginPath();
    c.arc(cx, cy, 78, qte.center - zone, qte.center + zone);
    c.strokeStyle = 'rgba(251,191,36,0.95)';
    c.lineWidth = 11;
    c.shadowColor = 'rgba(251,191,36,0.8)';
    c.shadowBlur = 12;
    c.stroke();
    c.shadowBlur = 0;

    c.save();
    c.translate(cx, cy);
    c.rotate(qte.angle);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3;
    c.shadowColor = 'rgba(160,220,255,0.9)';
    c.shadowBlur = 8;
    c.beginPath();
    c.moveTo(64, 0);
    c.lineTo(88, 0);
    c.stroke();
    c.restore();

    c.fillStyle = 'rgba(190,215,255,0.9)';
    c.font = '600 12px "Microsoft YaHei", sans-serif';
    c.textAlign = 'center';
    c.fillText('SPACE', cx, cy + 1);
    c.font = '10px "Microsoft YaHei", sans-serif';
    c.fillStyle = 'rgba(150,175,215,0.7)';
    c.fillText('信号校准', cx, cy + 16);
  }

  drawRadar(g) {
    const c = this.radarCtx;
    const S = 140;
    const scale = S / 2600;
    const t = g.time;
    c.clearRect(0, 0, S, S);

    /* 径向渐变底 */
    const bg = c.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S / 2);
    bg.addColorStop(0, 'rgba(11,20,51,0.88)');
    bg.addColorStop(1, 'rgba(3,6,20,0.95)');
    c.fillStyle = bg;
    c.beginPath();
    c.arc(S / 2, S / 2, S / 2 - 3, 0, Math.PI * 2);
    c.fill();

    /* 外框 */
    c.strokeStyle = 'rgba(125,211,252,0.35)';
    c.lineWidth = 1.5;
    c.stroke();

    /* 2 圈虚线刻度环 + 十字准线 */
    c.save();
    c.setLineDash([3, 4]);
    c.strokeStyle = 'rgba(125,211,252,0.14)';
    c.lineWidth = 1;
    for (const r of [S / 6, S / 3]) {
      c.beginPath();
      c.arc(S / 2, S / 2, r, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
    c.strokeStyle = 'rgba(125,211,252,0.1)';
    c.beginPath();
    c.moveTo(S / 2, 6);
    c.lineTo(S / 2, S - 6);
    c.moveTo(6, S / 2);
    c.lineTo(S - 6, S / 2);
    c.stroke();

    /* 0.5 rad/s 旋转青色扫描扇形（低画质关闭） */
    if (!g.lowFx) {
      const a = t * 0.5;
      const half = 0.275;
      const sg = c.createRadialGradient(S / 2, S / 2, 6, S / 2, S / 2, S / 2 - 4);
      sg.addColorStop(0, 'rgba(125,211,252,0.12)');
      sg.addColorStop(1, 'rgba(125,211,252,0)');
      c.fillStyle = sg;
      c.beginPath();
      c.moveTo(S / 2, S / 2);
      c.arc(S / 2, S / 2, S / 2 - 4, a - half, a + half);
      c.closePath();
      c.fill();
    }

    /* 墙体简图 */
    c.strokeStyle = 'rgba(120,150,200,0.22)';
    c.lineWidth = 1;
    for (const wl of g.map.walls) {
      if (wl.w < 6 && wl.h < 6) continue;
      c.strokeRect(wl.x * scale, wl.y * scale, Math.max(0.6, wl.w * scale), Math.max(0.6, wl.h * scale));
    }
    /* 星门 */
    c.fillStyle = g.gate.open ? 'rgba(255,214,110,0.95)' : 'rgba(150,90,255,0.65)';
    c.fillRect(g.map.gate.x * scale - 1, g.map.gate.y * scale - 1, g.map.gate.w * scale + 2, g.map.gate.h * scale + 2);

    /* 记忆放映机：未点亮呼吸圈 */
    for (const tm of g.terminals) {
      const x = tm.x * scale;
      const y = tm.y * scale;
      if (tm.done) {
        c.fillStyle = 'rgba(120,255,190,0.85)';
        c.beginPath();
        c.arc(x, y, 1.8, 0, Math.PI * 2);
        c.fill();
      } else {
        c.strokeStyle = tm.mem.color;
        c.globalAlpha = 0.7;
        c.lineWidth = 1.2;
        c.beginPath();
        c.arc(x, y, 4 + Math.sin(t * 4) * 1.2, 0, Math.PI * 2);
        c.stroke();
        c.globalAlpha = 1;
        c.fillStyle = tm.mem.color;
        c.beginPath();
        c.arc(x, y, 1.6, 0, Math.PI * 2);
        c.fill();
      }
    }

    /* BOSS：雷达技能/近距离时显示 */
    const radarOn = g.player.radarT > 0;
    for (const b of g.bosses) {
      if (b.dispersedT > 0) continue;
      const d = Math.hypot(b.x - g.player.x, b.y - g.player.y);
      if (!radarOn && d > 520) continue;
      c.fillStyle = radarOn ? 'rgba(255,60,80,1)' : `rgba(255,60,80,${0.35 + 0.3 * Math.sin(g.time * 6)})`;
      c.beginPath();
      c.arc(b.x * scale, b.y * scale, radarOn ? 3.2 : 2.2, 0, Math.PI * 2);
      c.fill();
    }
    /* 雷达技能：陷阱与道具 */
    if (radarOn) {
      c.fillStyle = 'rgba(140,240,255,0.8)';
      for (const it of g.items) {
        if (!it.taken && it.kind !== 'diary') c.fillRect(it.x * scale - 1, it.y * scale - 1, 2, 2);
      }
    }

    /* 玩家朝向 */
    c.save();
    c.translate(g.player.x * scale, g.player.y * scale);
    c.rotate(g.player.aim);
    c.fillStyle = '#d9f0ff';
    c.beginPath();
    c.moveTo(4, 0);
    c.lineTo(-3, 2.6);
    c.lineTo(-3, -2.6);
    c.closePath();
    c.fill();
    c.restore();
  }
}
