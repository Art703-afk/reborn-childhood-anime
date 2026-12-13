export class Player {
  constructor(map) {
    this.map = map;
    this.reset();
  }

  reset() {
    this.x = this.map.spawn.x;
    this.y = this.map.spawn.y;
    this.r = 13;
    this.aim = -Math.PI / 2;
    this.hp = 3;
    this.hpMax = 3;
    this.stamina = 100;
    this.batteryMax = 100;
    this.battery = 100;
    this.flashOn = true;
    this.flickerT = 0;
    this.exhaustedLock = false;

    this.passives = { starcat: false, chaoren: false, luoluo: false };
    this.moveBonus = 1;
    this.coffeeT = 0;
    this.quietT = 0;
    this.cheatT = 0;
    this.adrenT = 0;
    this.cloakT = 0;
    this.regBonus = 1;
    this.actionLock = 0;

    this.invulnT = 0;
    this.slowT = 0;
    this.dashT = 0;
    this.starT = 0;
    this.shieldT = 0;
    this.radarT = 0;

    this.hidden = null;
    this.bedded = null;
    this.crouching = false;
    this.hidingCabinet = null;
    this.lastCabinet = null;
    this.vaultT = 0;
    this.vault = null;

    this.moving = false;
    this.sprinting = false;
    this.stepPhase = 0;
  }

  speed() {
    let s = 190 * (this.moveBonus || 1);
    if (this.sprinting) s = 320 * (this.moveBonus || 1);
    if (this.dashT > 0) s = 480;
    if (this.starT > 0) s = Math.max(s, 350);
    if (this.crouching) s *= 0.55;
    if (this.slowT > 0 && this.dashT <= 0) s *= 0.6;
    if (this.coffeeT > 0) s *= 1.25;
    if (this.adrenT > 0) s *= 1.15;
    return s;
  }

  update(dt, input, ctx) {
    const timers = ['invulnT', 'slowT', 'dashT', 'starT', 'shieldT', 'radarT', 'coffeeT', 'quietT', 'cheatT', 'adrenT', 'cloakT'];
    for (const k of timers) {
      if (this[k] > 0) this[k] = Math.max(0, this[k] - dt);
    }

    /* 电量 */
    if (this.flashOn && this.flickerT <= 0) {
      this.battery -= 4.2 * dt;
      if (this.battery <= 0) {
        this.battery = 0;
        this.flickerT = 4;
        this.flashOn = false;
        ctx.onFlashExhausted && ctx.onFlashExhausted();
      }
    } else if (this.passives.starcat && this.flickerT <= 0) {
      /* 星猫被动：关灯缓慢回电 */
      this.battery = Math.min(this.batteryMax, this.battery + 1.6 * dt);
    }
    if (this.flickerT > 0) {
      this.flickerT -= dt;
      if (this.flickerT <= 0) {
        this.flashOn = false;
        this.exhaustedLock = false;
      }
    }

    if (this.hidden || this.bedded || this.actionLock > 0) {
      if (this.actionLock > 0) this.actionLock -= dt;
      this.moving = false;
      this.sprinting = false;
      return;
    }

    /* 翻窗动画 */
    if (this.vault) {
      this.vault.t += dt;
      if (this.vault.t >= this.vault.dur) {
        this.x = this.vault.tx;
        this.y = this.vault.ty;
        this.vault = null;
        this.vaultT = 0;
      } else {
        const k = this.vault.t / this.vault.dur;
        this.x = this.vault.sx + (this.vault.tx - this.vault.sx) * k;
        this.y = this.vault.sy + (this.vault.ty - this.vault.sy) * k;
      }
      this.moving = true;
      return;
    }

    let mx = 0;
    let my = 0;
    if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) my -= 1;
    if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) my += 1;
    if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) mx -= 1;
    if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) mx += 1;
    mx += input.joy.x;
    my += input.joy.y;
    const len = Math.hypot(mx, my);
    this.moving = len > 0.08;
    this.crouching = input.keys.has('KeyC');

    const wantSprint =
      this.moving &&
      (input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || input.joy.sprint) &&
      this.stamina > 1 &&
      this.starT <= 0;
    this.sprinting = wantSprint;
    if (wantSprint) this.stamina = Math.max(0, this.stamina - 22 * dt);
    else this.stamina = Math.min(100, this.stamina + 20 * (this.regBonus || 1) * dt);

    if (this.moving) {
      const nx = mx / (len || 1);
      const ny = my / (len || 1);
      const sp = this.speed();
      const solids = this.map.solidsForPlayer();
      const oldX = this.x;
      const oldY = this.y;
      this.x += nx * sp * dt;
      this.y += ny * sp * dt;
      const solved = this.map.collideCircle(this.x, this.y, this.r, solids);
      this.x = solved.x;
      this.y = solved.y;
      this.stepPhase += dt * (this.sprinting ? 11 : 7.5);

      /* 疾跑/踩到杂物 → 噪声 */
      this._noiseAcc = (this._noiseAcc || 0) + dt;
      const onGlass = this.map.glassPatches.some(
        (g) => this.x > g.x && this.x < g.x + g.w && this.y > g.y && this.y < g.y + g.h
      );
      if (onGlass) {
        if (this._noiseAcc > 0.5) {
          this._noiseAcc = 0;
          ctx.emitNoise(this.x, this.y, 340, 'glass');
        }
      } else if (this.sprinting && this._noiseAcc > 0.35 && this.quietT <= 0 && !this.crouching) {
        this._noiseAcc = 0;
        ctx.emitNoise(this.x, this.y, 300, 'run');
      }
    }

    /* 星阵弹跳台 */
    for (const pad of this.map.pads) {
      if (pad.cd > 0) continue;
      if (Math.hypot(this.x - pad.x, this.y - pad.y) < pad.r) {
        pad.cd = 2;
        this.starT = 4;
        ctx.onStarPad && ctx.onStarPad();
      }
    }
    for (const pad of this.map.pads) if (pad.cd > 0) pad.cd -= dt;
  }

  takeHit(fromX, fromY) {
    if (this.invulnT > 0) return false;
    if (this.shieldT > 0) return 'shielded';
    this.hp -= 1;
    this.invulnT = 1.6;
    const dx = this.x - fromX;
    const dy = this.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    this.x += (dx / d) * 46;
    this.y += (dy / d) * 46;
    return true;
  }

  toggleFlash() {
    if (this.flickerT > 0) return false;
    if (!this.flashOn && this.battery <= 0) return false;
    this.flashOn = !this.flashOn;
    return true;
  }

  addBattery() {
    this.battery = Math.min(this.batteryMax, this.battery + 45);
    if (this.battery > 5) this.exhaustedLock = false;
    if (this.flickerT > 0) this.flickerT = 0;
  }

  heal() {
    if (this.hp < this.hpMax) {
      this.hp += 1;
      return true;
    }
    return false;
  }
}
