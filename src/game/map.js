export const MAP_W = 2600;
export const MAP_H = 2600;

const TAU = Math.PI * 2;

/* ---------- 工具 ---------- */
function rand(seed) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

export class GameMap {
  constructor() {
    this.walls = [];
    this.lowBlocks = [];
    this.shadowSegments = [];
    this.windows = [];
    this.planks = [];
    this.cabinets = [];
    this.pads = [];
    this.glassPatches = [];
    this.items = [];
    this.terminals = [];
    this.beds = [];
    this.decorLamps = [];
    this.gate = { x: 1198, y: 120, w: 204, h: 84, open: false };
    this.consoleBox = { x: 1372, y: 300, w: 56, h: 34, active: false };
    this.spawn = { x: 1300, y: 1450 };

    this._buildLayout();
    this._buildShadowSegments();
    this._buildStatic();
  }

  w(x, y, wd, ht, type = 'wall') {
    this.walls.push({ x, y, w: wd, h: ht, type });
  }

  low(x, y, wd, ht, type = 'desk') {
    this.lowBlocks.push({ x, y, w: wd, h: ht, type });
  }

  _buildLayout() {
    const R = rand(20261213);

    /* ---- 外围 ---- */
    this.w(0, 0, MAP_W, 40);
    this.w(0, MAP_H - 40, MAP_W, 40);
    this.w(0, 0, 40, MAP_H);
    this.w(MAP_W - 40, 0, 40, MAP_H);

    /* ---- 中央宿舍走廊废墟（950..1650 × 950..1650） ---- */
    this.w(950, 950, 32, 220);
    this.w(950, 1230, 32, 280);
    this.w(950, 1570, 32, 280);
    this.w(1618, 950, 32, 220);
    this.w(1618, 1230, 32, 280);
    this.w(1618, 1570, 32, 280);
    this.w(950, 950, 250, 32);
    this.w(1400, 950, 250, 32);
    this.w(950, 1618, 300, 32);
    this.w(1350, 1618, 300, 32);

    this.beds.push(
      { x: 1000, y: 1030, w: 175, h: 66, fall: false },
      { x: 1260, y: 1030, w: 175, h: 66, fall: false },
      { x: 1460, y: 1030, w: 130, h: 66, fall: true },
      { x: 1000, y: 1500, w: 175, h: 66, fall: false },
      { x: 1460, y: 1500, w: 130, h: 66, fall: true },
      { x: 1120, y: 1290, w: 230, h: 86, fall: true }
    );
    for (const b of this.beds) this.low(b.x, b.y, b.w, b.h, 'bed');

    this.decorLamps.push({ x: 1080, y: 1420, r: 120 }, { x: 1540, y: 1110, r: 100 });
    this.napBeds = [
      { x: 1087, y: 1063, cd: 0 },
      { x: 1087, y: 1533, cd: 0 },
    ];
    this.starTiles = { x: 1210, y: 1220, w: 190, h: 170 };

    /* ---- 西侧早八阶梯教室（60..950 × 950..1900） ---- */
    this.w(60, 950, 400, 32);
    this.w(550, 950, 150, 32);
    this.w(790, 950, 74, 32);
    this.windows.push(
      { x: 460, y: 946, w: 90, h: 44, axis: 'h' },
      { x: 700, y: 946, w: 90, h: 44, axis: 'h' },
      { x: 864, y: 946, w: 82, h: 44, axis: 'h' }
    );

    this.w(620, 950, 32, 140);
    this.w(620, 1140, 32, 120);
    this.w(620, 1320, 32, 140);
    this.w(620, 1520, 32, 180);
    this.w(620, 1760, 32, 140);

    this.w(60, 1868, 540, 32);
    this.w(820, 1868, 130, 32);
    this.w(60, 1200, 32, 300);

    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 4; col++) {
        const x = 180 + col * 170 + (row % 2) * 26;
        const y = 1105 + row * 135;
        if (col === 1 && row === 3) continue;
        this.low(x, y, 92, 54, 'desk');
      }
    }
    this.planks.push(
      { x: 604, y: 1082, w: 64, h: 18, dropped: false, broken: false, facing: 'h' },
      { x: 604, y: 1260, w: 64, h: 18, dropped: false, broken: false, facing: 'h' },
      { x: 604, y: 1462, w: 64, h: 18, dropped: false, broken: false, facing: 'h' },
      { x: 340, y: 1836, w: 18, h: 64, dropped: false, broken: false, facing: 'v' },
      { x: 780, y: 1836, w: 18, h: 64, dropped: false, broken: false, facing: 'v' }
    );

    this.glassPatches.push(
      { x: 200, y: 1600, w: 160, h: 90 },
      { x: 700, y: 1180, w: 120, h: 120 },
      { x: 430, y: 1000, w: 90, h: 90 }
    );

    /* ---- 东侧图书馆内卷迷宫（1650..2540 × 900..1900） ---- */
    this.w(1650, 900, 32, 250);
    this.w(1650, 1250, 32, 650);
    this.w(1650, 900, 430, 32);
    this.w(2250, 900, 290, 32);

    const shelf = (x, y, wd, ht) => this.w(x, y, wd, ht, 'shelf');
    shelf(1780, 980, 30, 300);
    shelf(1780, 1440, 30, 360);
    shelf(2050, 1040, 30, 260);
    shelf(2050, 1440, 30, 340);
    shelf(2320, 1000, 30, 300);
    shelf(2320, 1380, 30, 220);
    shelf(1750, 1360, 250, 30);
    shelf(1930, 1120, 240, 30);
    shelf(2200, 1640, 260, 30);
    shelf(1830, 1660, 30, 180);

    this.doors = [
      { x: 946, y: 1170, w: 40, h: 60, closed: false, broken: false, axis: 'v' },
      { x: 1614, y: 1170, w: 40, h: 60, closed: false, broken: false, axis: 'v' },
      { x: 1250, y: 946, w: 100, h: 40, closed: false, broken: false, axis: 'h' },
    ];
    this.cabinets.push(
      { x: 1935, y: 1180, w: 56, h: 56, used: 0 },
      { x: 2360, y: 1560, w: 56, h: 56, used: 0 },
      { x: 1790, y: 1690, w: 56, h: 56, used: 0 }
    );
    this.pads.push({ x: 1985, y: 1000, r: 30, cd: 0 }, { x: 2405, y: 1120, r: 30, cd: 0 });
    this.glassPatches.push({ x: 2100, y: 1350, w: 150, h: 110 }, { x: 1850, y: 1020, w: 110, h: 110 });

    /* ---- 北侧童年操场 & 终焉星门（y<950） ---- */
    this.w(60, 700, 320, 32);
    this.w(700, 560, 32, 220);
    this.w(2150, 640, 320, 32);
    this.w(2150, 640, 32, 160);
    this.glassPatches.push({ x: 1150, y: 620, w: 220, h: 130 });

    /* ---- 南侧废墟带（y>1900） ---- */
    this.w(950, 1900, 32, 280);
    this.w(1240, 1980, 320, 32);
    this.w(1450, 1900, 32, 240);
    this.w(1780, 1900, 32, 200);
    this.w(2050, 1980, 260, 32);
    this.glassPatches.push({ x: 1600, y: 2100, w: 140, h: 100 }, { x: 1000, y: 2050, w: 120, h: 90 });

    for (let i = 0; i < 26; i++) {
      const x = 120 + R() * 2360;
      const y = 120 + R() * 2360;
      if (x > 900 && x < 1700 && y > 900 && y < 1700) continue;
      this.low(x, y, 46 + R() * 60, 30 + R() * 36, 'rubble');
    }
  }

  _buildShadowSegments() {
    this.baseSegments = [];
    const seg = (x1, y1, x2, y2) => this.baseSegments.push([x1, y1, x2, y2]);
    for (const wl of this.walls) {
      seg(wl.x, wl.y, wl.x + wl.w, wl.y);
      seg(wl.x + wl.w, wl.y, wl.x + wl.w, wl.y + wl.h);
      seg(wl.x + wl.w, wl.y + wl.h, wl.x, wl.y + wl.h);
      seg(wl.x, wl.y + wl.h, wl.x, wl.y);
    }
    for (const wd of this.windows) {
      seg(wd.x, wd.y, wd.x + wd.w, wd.y);
      seg(wd.x + wd.w, wd.y, wd.x + wd.w, wd.y + wd.h);
      seg(wd.x + wd.w, wd.y + wd.h, wd.x, wd.y + wd.h);
      seg(wd.x, wd.y + wd.h, wd.x, wd.y);
    }
    this.refreshSegments();
  }

  refreshSegments() {
    this.shadowSegments = [...this.baseSegments];
    for (const d of this.doors || []) {
      if (!d.closed) continue;
      this.shadowSegments.push(
        [d.x, d.y, d.x + d.w, d.y],
        [d.x + d.w, d.y, d.x + d.w, d.y + d.h],
        [d.x + d.w, d.y + d.h, d.x, d.y + d.h],
        [d.x, d.y + d.h, d.x, d.y]
      );
    }
  }

  /* ---------- 静态世界预渲染（2.5D） ---------- */
  _buildStatic() {
    const cv = document.createElement('canvas');
    cv.width = MAP_W;
    cv.height = MAP_H;
    const c = cv.getContext('2d');
    const R = rand(777);

    c.fillStyle = '#0d111c';
    c.fillRect(0, 0, MAP_W, MAP_H);

    /* ---- 分区基色 ---- */
    const zone = (x, y, w, h, col) => {
      c.fillStyle = col;
      c.fillRect(x, y, w, h);
    };
    zone(60, 950, 890, 950, '#171512');
    zone(950, 950, 700, 700, '#181b24');
    zone(1650, 900, 890, 1000, '#131722');
    zone(60, 60, 2480, 890, '#141821');
    zone(60, 1900, 2480, 660, '#101320');

    /* ---- 西区木地板 ---- */
    for (let y = 960; y < 1900; y += 34) {
      const sh = 26 + R() * 16;
      c.fillStyle = `rgba(${sh + 14}, ${sh + 4}, ${sh - 6}, 0.55)`;
      c.fillRect(60, y, 890, 30);
      c.fillStyle = 'rgba(10, 8, 5, 0.5)';
      c.fillRect(60, y + 30, 890, 4);
    }
    for (let i = 0; i < 500; i++) {
      c.fillStyle = `rgba(${30 + R() * 40}, ${20 + R() * 24}, ${10 + R() * 14}, ${0.15 + R() * 0.2})`;
      c.fillRect(70 + R() * 860, 960 + R() * 930, 2 + R() * 18, 1);
    }

    /* ---- 中央水磨石 ---- */
    c.fillStyle = 'rgba(30, 34, 46, 0.5)';
    c.fillRect(950, 950, 700, 700);
    for (let gx = 950; gx <= 1650; gx += 87) {
      c.fillStyle = 'rgba(8,10,16,0.35)';
      c.fillRect(gx, 950, 2, 700);
    }
    for (let gy = 950; gy <= 1650; gy += 87) {
      c.fillStyle = 'rgba(8,10,16,0.35)';
      c.fillRect(950, gy, 700, 2);
    }
    for (let i = 0; i < 1400; i++) {
      const v = 60 + R() * 90;
      c.fillStyle = `rgba(${v},${v + 6},${v + 18},${0.05 + R() * 0.12})`;
      c.fillRect(950 + R() * 700, 950 + R() * 700, 1.5 + R() * 3, 1.5 + R() * 3);
    }

    /* ---- 东区条纹地毯 ---- */
    const stripe = (x, y, w, h) => {
      c.save();
      c.beginPath();
      c.rect(x, y, w, h);
      c.clip();
      for (let yy = y; yy < y + h; yy += 24) {
        const red = Math.floor((yy - y) / 24) % 2 === 0;
        c.fillStyle = red ? 'rgba(70, 22, 30, 0.4)' : 'rgba(22, 46, 36, 0.4)';
        c.fillRect(x, yy, w, 24);
        c.fillStyle = red ? 'rgba(120, 44, 52, 0.14)' : 'rgba(40, 90, 66, 0.14)';
        c.fillRect(x, yy, w, 3);
      }
      c.restore();
    };
    stripe(1700, 950, 320, 900);
    stripe(2050, 1240, 470, 190);

    /* ---- 北区操场跑道 + 跳房子 ---- */
    c.strokeStyle = 'rgba(220, 228, 240, 0.16)';
    c.lineWidth = 4;
    c.beginPath();
    c.roundRect(250, 120, 2100, 700, 90);
    c.stroke();
    c.strokeStyle = 'rgba(220, 228, 240, 0.1)';
    c.lineWidth = 3;
    c.beginPath();
    c.roundRect(310, 170, 1980, 600, 70);
    c.stroke();
    c.setLineDash([26, 22]);
    c.strokeStyle = 'rgba(230, 238, 250, 0.09)';
    c.beginPath();
    c.moveTo(250, 470);
    c.lineTo(2350, 470);
    c.stroke();
    c.setLineDash([]);

    const hopColors = ['#e06a6a', '#e0b45a', '#6ac08a', '#6a9ae0', '#b06ae0', '#e08a5a', '#5ad0d0', '#e0d05a'];
    for (let i = 0; i < 8; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 1130 + col * 46 + (row % 2) * 22;
      const y = 620 - row * 46;
      c.fillStyle = hopColors[i] + '30';
      c.strokeStyle = hopColors[i] + '60';
      c.lineWidth = 2;
      c.fillRect(x, y, 40, 40);
      c.strokeRect(x, y, 40, 40);
      c.fillStyle = 'rgba(240,244,255,0.22)';
      c.font = '700 16px sans-serif';
      c.textAlign = 'center';
      c.fillText(String(i + 1), x + 20, y + 26);
    }

    /* 星门祭坛石环 + 符文刻痕 */
    const gate = this.gate;
    const gx = gate.x + gate.w / 2;
    const gy = gate.y + gate.h / 2;
    c.save();
    c.translate(gx, gy);
    for (let r = 120; r <= 240; r += 40) {
      c.strokeStyle = 'rgba(150, 120, 220, ' + (0.1 - (r - 120) * 0.0002) + ')';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.stroke();
    }
    c.strokeStyle = 'rgba(170, 140, 240, 0.22)';
    c.lineWidth = 3;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      c.save();
      c.rotate(a);
      c.translate(0, -150);
      c.beginPath();
      c.moveTo(-8, -10);
      c.lineTo(8, 0);
      c.lineTo(-8, 10);
      c.stroke();
      c.restore();
    }
    c.restore();

    /* ---- 装饰散件 ---- */
    for (let i = 0; i < 46; i++) {
      const x = 120 + R() * 2360;
      const y = 120 + R() * 2360;
      c.save();
      c.translate(x, y);
      c.rotate((R() - 0.5) * 1.2);
      c.fillStyle = 'rgba(214,218,224,0.24)';
      c.fillRect(-14, -18, 28, 36);
      c.strokeStyle = 'rgba(120,126,140,0.4)';
      c.lineWidth = 1;
      for (let l = 0; l < 5; l++) {
        c.beginPath();
        c.moveTo(-10, -12 + l * 6);
        c.lineTo(10, -12 + l * 6);
        c.stroke();
      }
      c.restore();
    }
    for (let i = 0; i < 320; i++) {
      const x = 60 + R() * 2480;
      const y = 60 + R() * 2480;
      c.fillStyle = `rgba(${90 + R() * 60},${70 + R() * 40},${30 + R() * 20},0.35)`;
      c.beginPath();
      c.ellipse(x, y, 2.5 + R() * 2.5, 1.5 + R(), R() * TAU, 0, TAU);
      c.fill();
    }
    const cup = (x, y) => {
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.beginPath();
      c.ellipse(x + 3, y + 5, 8, 4, 0, 0, TAU);
      c.fill();
      c.fillStyle = '#c8a070';
      c.beginPath();
      c.arc(x, y, 7, 0, TAU);
      c.fill();
      c.fillStyle = '#e8e2d8';
      c.beginPath();
      c.arc(x, y, 5.4, 0, TAU);
      c.fill();
      c.strokeStyle = 'rgba(150,100,60,0.8)';
      c.lineWidth = 1;
      c.beginPath();
      c.arc(x, y, 5.4, 0, TAU);
      c.stroke();
    };
    cup(1010, 1190);
    cup(1560, 1380);
    cup(1180, 1560);
    const book = (x, y, col) => {
      c.save();
      c.translate(x, y);
      c.rotate((R() - 0.5) * 1.1);
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.fillRect(-9, -12, 22, 30);
      c.fillStyle = col;
      c.fillRect(-11, -15, 22, 30);
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fillRect(-11, -15, 22, 3);
      c.restore();
    };
    book(1210, 1100, '#3a5a8a');
    book(1470, 1230, '#6a3a5a');
    book(1070, 1440, '#3a6a4a');

    c.save();
    c.translate(1305, 1305);
    c.strokeStyle = 'rgba(96,150,220,0.4)';
    c.lineWidth = 2;
    for (let r = 30; r <= 130; r += 24) {
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.stroke();
    }
    for (let a = 0; a < 12; a++) {
      c.beginPath();
      c.moveTo(Math.cos((a / 12) * TAU) * 32, Math.sin((a / 12) * TAU) * 32);
      c.lineTo(Math.cos((a / 12) * TAU) * 126, Math.sin((a / 12) * TAU) * 126);
      c.strokeStyle = 'rgba(96,150,220,0.18)';
      c.stroke();
    }
    c.restore();

    for (const lamp of this.decorLamps) {
      const g = c.createRadialGradient(lamp.x, lamp.y, 4, lamp.x, lamp.y, lamp.r);
      g.addColorStop(0, 'rgba(255,190,110,0.2)');
      g.addColorStop(1, 'rgba(255,190,110,0)');
      c.fillStyle = g;
      c.fillRect(lamp.x - lamp.r, lamp.y - lamp.r, lamp.r * 2, lamp.r * 2);
      c.fillStyle = '#3a3f4e';
      c.beginPath();
      c.arc(lamp.x, lamp.y, 7, 0, TAU);
      c.fill();
      c.fillStyle = '#ffd9a0';
      c.beginPath();
      c.arc(lamp.x, lamp.y, 4, 0, TAU);
      c.fill();
    }
    const greenLamp = (x, y) => {
      const g = c.createRadialGradient(x, y, 2, x, y, 58);
      g.addColorStop(0, 'rgba(120,230,160,0.16)');
      g.addColorStop(1, 'rgba(120,230,160,0)');
      c.fillStyle = g;
      c.fillRect(x - 58, y - 58, 116, 116);
      c.fillStyle = '#2c3a30';
      c.beginPath();
      c.arc(x, y, 6, 0, TAU);
      c.fill();
      c.fillStyle = '#59c07e';
      c.beginPath();
      c.arc(x, y, 3.4, 0, TAU);
      c.fill();
    };
    greenLamp(2140, 1180);
    greenLamp(1900, 1300);

    for (const gp of this.glassPatches) {
      c.save();
      c.beginPath();
      c.rect(gp.x, gp.y, gp.w, gp.h);
      c.clip();
      for (let i = 0; i < 40; i++) {
        c.fillStyle = R() < 0.5 ? 'rgba(210,225,240,0.25)' : 'rgba(220,214,200,0.2)';
        c.fillRect(gp.x + R() * gp.w, gp.y + R() * gp.h, 2 + R() * 4, 1 + R() * 2);
      }
      c.restore();
    }

    /* ---- 伪 2.5D 实体 ---- */
    const shadowBlob = (x, y, w, h) => {
      c.fillStyle = 'rgba(0, 0, 0, 0.28)';
      c.fillRect(x + 7, y + 9, w, h);
      c.fillStyle = 'rgba(0, 0, 0, 0.2)';
      c.fillRect(x + 12, y + 15, w, h);
    };

    const drawWall = (wl) => {
      const facadeH = wl.type === 'shelf' ? 13 : 14;
      shadowBlob(wl.x, wl.y, wl.w, wl.h);
      c.fillStyle = wl.type === 'shelf' ? '#171019' : '#171b26';
      c.fillRect(wl.x, wl.y + wl.h - facadeH, wl.w, facadeH);
      if (wl.type === 'shelf') {
        const horizontal = wl.w > wl.h;
        const len = horizontal ? wl.w : wl.h;
        const count = Math.floor(len / 9);
        for (let i = 0; i < count; i++) {
          const hue = (i * 47 + wl.x) % 360;
          c.fillStyle = 'hsla(' + hue + ', 48%, ' + (42 + (i % 3) * 6) + '%, 0.55)';
          if (horizontal) c.fillRect(wl.x + 3 + i * 9, wl.y + wl.h - facadeH + 3, 6, facadeH - 5);
          else c.fillRect(wl.x + wl.w - facadeH + 3, wl.y + 3 + i * 9, facadeH - 5, 6);
        }
      } else {
        c.fillStyle = 'rgba(0,0,0,0.35)';
        c.fillRect(wl.x, wl.y + wl.h - facadeH, wl.w, 3);
      }
      c.fillStyle = wl.type === 'shelf' ? '#2c2438' : '#242a38';
      c.fillRect(wl.x, wl.y, wl.w, wl.h - facadeH + 1);
      if (wl.type === 'shelf') {
        const horizontal = wl.w > wl.h;
        const len = horizontal ? wl.w : wl.h;
        const count = Math.floor(len / 11);
        for (let i = 0; i < count; i++) {
          const hue = (i * 71 + wl.y) % 360;
          c.fillStyle = 'hsla(' + hue + ', 42%, 40%, 0.4)';
          if (horizontal) c.fillRect(wl.x + 4 + i * 11, wl.y + wl.h - facadeH - 8, 8, 8);
          else c.fillRect(wl.x + wl.w - facadeH - 8, wl.y + 4 + i * 11, 8, 8);
        }
      } else {
        for (let row = 0; row < (wl.h - facadeH) / 18; row++) {
          for (let col = 0; col < wl.w / 34; col++) {
            const off = row % 2 === 0 ? 0 : 17;
            c.fillStyle = `rgba(${40 + R() * 14},${46 + R() * 14},${60 + R() * 16},0.5)`;
            c.fillRect(wl.x + col * 34 + off + 1, wl.y + row * 18 + 1, 32, 16);
          }
        }
      }
      c.fillStyle = 'rgba(180, 200, 235, 0.18)';
      c.fillRect(wl.x, wl.y, wl.w, 2.5);
      c.strokeStyle = 'rgba(6, 8, 14, 0.85)';
      c.lineWidth = 1;
      c.strokeRect(wl.x + 0.5, wl.y + 0.5, wl.w - 1, wl.h - 1);
    };

    const drawDesk = (b) => {
      shadowBlob(b.x, b.y, b.w, b.h);
      const facadeH = 10;
      c.fillStyle = '#221a12';
      c.fillRect(b.x, b.y + b.h - facadeH, b.w, facadeH);
      c.fillStyle = 'rgba(0,0,0,0.5)';
      c.fillRect(b.x + b.w * 0.22, b.y + b.h - facadeH + 2, b.w * 0.56, facadeH - 3);
      c.fillStyle = '#4a3b28';
      c.fillRect(b.x, b.y, b.w, b.h - facadeH + 1);
      for (let i = 0; i < b.w / 16; i++) {
        c.fillStyle = `rgba(${70 + R() * 22},${52 + R() * 18},${30 + R() * 12},0.5)`;
        c.fillRect(b.x + i * 16 + 1, b.y + 2, 14, b.h - facadeH - 4);
      }
      c.fillStyle = 'rgba(220, 196, 150, 0.14)';
      c.fillRect(b.x, b.y, b.w, 2);
      c.strokeStyle = 'rgba(10, 7, 4, 0.85)';
      c.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
    };

    const drawBed = (b) => {
      shadowBlob(b.x, b.y, b.w, b.h);
      const facadeH = 8;
      c.fillStyle = b.fall ? '#1c1826' : '#1d2534';
      c.fillRect(b.x, b.y + b.h - facadeH, b.w, facadeH);
      c.fillStyle = b.fall ? '#2e2a3a' : '#313a4a';
      c.fillRect(b.x, b.y, b.w, b.h - facadeH + 1);
      c.fillStyle = 'rgba(200,214,235,0.22)';
      c.fillRect(b.x + 5, b.y + 4, b.w - 10, 14);
      c.strokeStyle = 'rgba(10,12,20,0.4)';
      for (let i = 0; i < b.w / 22; i++) {
        c.beginPath();
        c.moveTo(b.x + 8 + i * 22, b.y + 6);
        c.lineTo(b.x + 8 + i * 22, b.y + b.h - facadeH - 4);
        c.stroke();
      }
      c.strokeStyle = 'rgba(8,10,16,0.85)';
      c.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
      c.fillStyle = 'rgba(190,205,235,0.14)';
      c.fillRect(b.x, b.y, b.w, 2);
    };

    const drawRubble = (b) => {
      const g2 = 30 + R() * 16;
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.beginPath();
      c.ellipse(b.x + b.w / 2 + 5, b.y + b.h / 2 + 7, b.w / 2, b.h / 2, 0, 0, TAU);
      c.fill();
      c.fillStyle = `rgb(${g2},${g2 + 4},${g2 + 12})`;
      c.beginPath();
      c.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, R() * TAU, 0, TAU);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.06)';
      c.beginPath();
      c.ellipse(b.x + b.w / 2 - 3, b.y + b.h / 2 - 4, b.w / 3.2, b.h / 3.4, 0, 0, TAU);
      c.fill();
    };

    for (const b of this.lowBlocks) {
      if (b.type === 'desk') drawDesk(b);
      else drawRubble(b);
    }
    for (const b of this.beds) drawBed(b);
    for (const wl of this.walls) drawWall(wl);

    /* ---- 黑板（西区北墙南立面） ---- */
    c.save();
    c.translate(140, 982);
    c.fillStyle = '#3a2c1c';
    c.fillRect(-6, -4, 292, 40);
    c.fillStyle = '#152420';
    c.fillRect(0, 0, 280, 32);
    c.font = '13px "Courier New", monospace';
    c.fillStyle = 'rgba(220, 235, 225, 0.22)';
    c.fillText('∫ f(x)dx = F(b) − F(a)', 12, 13);
    c.fillText('lim x→0  sin x / x = 1', 12, 26);
    c.fillText('P(A|B) = P(B|A)P(A)/P(B)', 150, 20);
    const bg2 = c.createLinearGradient(0, -30, 0, 0);
    bg2.addColorStop(0, 'rgba(140,200,170,0)');
    bg2.addColorStop(1, 'rgba(140,200,170,0.06)');
    c.fillStyle = bg2;
    c.fillRect(0, -30, 280, 30);
    c.restore();

    /* ---- 破损矮窗窗台 ---- */
    for (const wd of this.windows) {
      c.fillStyle = '#2b3140';
      c.fillRect(wd.x, wd.y, wd.w, 6);
      c.fillRect(wd.x, wd.y + wd.h - 6, wd.w, 6);
      c.fillStyle = 'rgba(150,200,255,0.1)';
      c.fillRect(wd.x, wd.y + 6, wd.w, wd.h - 12);
    }

    /* ---- 星门基座 ---- */
    c.fillStyle = '#1b1630';
    c.fillRect(gate.x - 18, gate.y - 18, gate.w + 36, gate.h + 36);
    c.strokeStyle = 'rgba(150,110,220,0.5)';
    c.lineWidth = 3;
    c.strokeRect(gate.x - 14, gate.y - 14, gate.w + 28, gate.h + 28);
    c.strokeStyle = 'rgba(160,170,190,0.35)';
    c.lineWidth = 4;
    c.strokeRect(380, 240, 140, 80);
    c.beginPath();
    c.moveTo(2050, 200);
    c.lineTo(2050, 150);
    c.lineTo(2130, 150);
    c.lineTo(2130, 200);
    c.stroke();

    /* ---- M13 静态环境光池（烘焙进底图，零每帧开销） ---- */
    const lightPool = (x, y, r, rgb, a) => {
      const lg = c.createRadialGradient(x, y, 6, x, y, r);
      lg.addColorStop(0, `rgba(${rgb},${a})`);
      lg.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = lg;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    };
    c.save();
    c.globalCompositeOperation = 'lighter';
    /* 2 盏廊灯 */
    lightPool(1080, 1420, 135, '251,191,36', 0.12);
    lightPool(1540, 1110, 135, '251,191,36', 0.12);
    /* 3 台放映机（星猫金 / 超人红 / 洛洛蓝） */
    lightPool(330, 1730, 120, '251,191,36', 0.1);
    lightPool(2290, 1700, 120, '248,113,113', 0.1);
    lightPool(750, 470, 120, '56,189,248', 0.1);
    /* 北门祭坛 */
    lightPool(1300, 162, 175, '125,211,252', 0.1);
    c.restore();

    this.staticCanvas = cv;
  }

  /* ---------- 碰撞 ---------- */
  solidsForPlayer() {
    const list = [...this.walls, ...this.lowBlocks, ...this.windows, ...this.cabinets];
    for (const d of this.doors) if (d.closed) list.push(d);
    for (const p of this.planks) {
      if (p.dropped && !p.broken) list.push({ x: p.x - (p.facing === 'h' ? 26 : 0), y: p.y - (p.facing === 'v' ? 26 : 0), w: p.facing === 'h' ? p.w + 52 : 22, h: p.facing === 'v' ? p.h + 52 : 22 });
    }
    return list;
  }

  solidsForBoss() {
    const list = [...this.walls, ...this.windows, ...this.cabinets];
    for (const d of this.doors) if (d.closed) list.push(d);
    for (const p of this.planks) {
      if (p.dropped && !p.broken) list.push({ x: p.x, y: p.y, w: p.w, h: p.h, plank: p });
    }
    return list;
  }

  collideCircle(px, py, r, solids) {
    let x = px;
    let y = py;
    for (const s of solids) {
      const nx = Math.max(s.x, Math.min(x, s.x + s.w));
      const ny = Math.max(s.y, Math.min(y, s.y + s.h));
      const dx = x - nx;
      const dy = y - ny;
      const d2 = dx * dx + dy * dy;
      if (d2 < r * r) {
        const d = Math.sqrt(d2) || 0.001;
        if (d2 > 0.0001) {
          x = nx + (dx / d) * r;
          y = ny + (dy / d) * r;
        } else {
          x = s.x - r;
        }
      }
    }
    return { x, y };
  }

  lineBlocked(x1, y1, x2, y2) {
    for (const [ax, ay, bx, by] of this.shadowSegments) {
      if (segIntersect(x1, y1, x2, y2, ax, ay, bx, by)) return true;
    }
    return false;
  }
}

export function segIntersect(x1, y1, x2, y2, x3, y3, x4, y4) {
  const d = (x2 - x1) * (y4 - y3) - (y2 - y1) * (x4 - x3);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((x3 - x1) * (y4 - y3) - (y3 - y1) * (x4 - x3)) / d;
  const u = ((x3 - x1) * (y2 - y1) - (y3 - y1) * (x2 - x1)) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}
