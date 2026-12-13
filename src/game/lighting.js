export class Lighting {
  constructor() {
    this.polyCache = [];
  }

  /* 射线光锥：返回多边形顶点（世界坐标），遇墙产生真实阴影 */
  castCone(px, py, angle, halfAngle, range, segments, rays = 96) {
    const pts = [];
    const start = angle - halfAngle;
    const step = (halfAngle * 2) / rays;
    for (let i = 0; i <= rays; i++) {
      const a = start + step * i;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      let t = range;
      for (let s = 0; s < segments.length; s++) {
        const seg = segments[s];
        const tt = raySeg(px, py, dx, dy, seg[0], seg[1], seg[2], seg[3], t);
        if (tt < t) t = tt;
      }
      pts.push(px + dx * t, py + dy * t);
    }
    return pts;
  }
}

function raySeg(px, py, dx, dy, x1, y1, x2, y2, maxT) {
  const ex = x2 - x1;
  const ey = y2 - y1;
  const denom = dx * ey - dy * ex;
  if (Math.abs(denom) < 1e-9) return maxT;
  const qx = x1 - px;
  const qy = y1 - py;
  const t = (qx * ey - qy * ex) / denom;
  const u = (qx * dy - qy * dx) / denom;
  if (t > 0 && t < maxT && u >= 0 && u <= 1) return t;
  return maxT;
}
