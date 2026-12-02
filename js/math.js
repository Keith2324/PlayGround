// IRON VEIL — compact math toolkit
export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length) % arr.length];
export const dist2 = (ax, az, bx, bz) => { const dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; };
export const dist = (ax, az, bx, bz) => Math.sqrt(dist2(ax, az, bx, bz));
export const angleDiff = (a, b) => {
  let d = (b - a + Math.PI) % TAU;
  if (d < 0) d += TAU;
  return d - Math.PI;
};
export const approach = (a, b, step) => a < b ? Math.min(a + step, b) : Math.max(a - step, b);
export const expDamp = (current, target, lambda, dt) => lerp(current, target, 1 - Math.exp(-lambda * dt));

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function hash3(x, y, z) {
  let h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return h - Math.floor(h);
}

/* ------------------------------------------------------------------ */
/* Mat4 — column-major Float32Array                                     */
/* ------------------------------------------------------------------ */
export const M4 = {
  create() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
  identity(out) { out.fill(0); out[0] = out[5] = out[10] = out[15] = 1; return out; },
  copy(out, a) { out.set(a); return out; },
  multiply(out, a, b) {
    const a00=a[0],a01=a[1],a02=a[2],a03=a[3],a10=a[4],a11=a[5],a12=a[6],a13=a[7],
      a20=a[8],a21=a[9],a22=a[10],a23=a[11],a30=a[12],a31=a[13],a32=a[14],a33=a[15];
    const b00=b[0],b01=b[1],b02=b[2],b03=b[3],b10=b[4],b11=b[5],b12=b[6],b13=b[7],
      b20=b[8],b21=b[9],b22=b[10],b23=b[11],b30=b[12],b31=b[13],b32=b[14],b33=b[15];
    out[0]=b00*a00+b01*a10+b02*a20+b03*a30; out[1]=b00*a01+b01*a11+b02*a21+b03*a31;
    out[2]=b00*a02+b01*a12+b02*a22+b03*a32; out[3]=b00*a03+b01*a13+b02*a23+b03*a33;
    out[4]=b10*a00+b11*a10+b12*a20+b13*a30; out[5]=b10*a01+b11*a11+b12*a21+b13*a31;
    out[6]=b10*a02+b11*a12+b12*a22+b13*a32; out[7]=b10*a03+b11*a13+b12*a23+b13*a33;
    out[8]=b20*a00+b21*a10+b22*a20+b23*a30; out[9]=b20*a01+b21*a11+b22*a21+b23*a31;
    out[10]=b20*a02+b21*a12+b22*a22+b23*a32; out[11]=b20*a03+b21*a13+b22*a23+b23*a33;
    out[12]=b30*a00+b31*a10+b32*a20+b33*a30; out[13]=b30*a01+b31*a11+b32*a21+b33*a31;
    out[14]=b30*a02+b31*a12+b32*a22+b33*a32; out[15]=b30*a03+b31*a13+b32*a23+b33*a33;
    return out;
  },
  perspective(out, fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    out.fill(0);
    out[0] = f / aspect; out[5] = f; out[10] = (far + near) * nf; out[11] = -1;
    out[14] = 2 * far * near * nf;
    return out;
  },
  ortho(out, left, right, bottom, top, near, far) {
    out.fill(0);
    const lr = 1 / (left - right), bt = 1 / (bottom - top), nf = 1 / (near - far);
    out[0] = -2 * lr; out[5] = -2 * bt; out[10] = 2 * nf;
    out[12] = (left + right) * lr; out[13] = (top + bottom) * bt; out[14] = (far + near) * nf;
    out[15] = 1;
    return out;
  },
  lookAt(out, eye, center, up) {
    let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
    let len = Math.hypot(zx, zy, zz) || 1; zx /= len; zy /= len; zz /= len;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1; xx /= len; xy /= len; xz /= len;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[15] = 1;
    return out;
  },
  invert(out, a) {
    const a00=a[0],a01=a[1],a02=a[2],a03=a[3],a10=a[4],a11=a[5],a12=a[6],a13=a[7],
      a20=a[8],a21=a[9],a22=a[10],a23=a[11],a30=a[12],a31=a[13],a32=a[14],a33=a[15];
    const b00=a00*a11-a01*a10,b01=a00*a12-a02*a10,b02=a00*a13-a03*a10,b03=a01*a12-a02*a11,
      b04=a01*a13-a03*a11,b05=a02*a13-a03*a12,b06=a20*a31-a21*a30,b07=a20*a32-a22*a30,
      b08=a20*a33-a23*a30,b09=a21*a32-a22*a31,b10=a21*a33-a23*a31,b11=a22*a33-a23*a32;
    let det = b00*b11-b01*b10+b02*b09+b03*b08-b04*b07+b05*b06;
    if (!det) { return M4.identity(out); }
    det = 1 / det;
    out[0]=(a11*b11-a12*b10+a13*b09)*det; out[1]=(a02*b10-a01*b11-a03*b09)*det;
    out[2]=(a31*b05-a32*b04+a33*b03)*det; out[3]=(a22*b04-a21*b05-a23*b03)*det;
    out[4]=(a12*b08-a10*b11-a13*b07)*det; out[5]=(a00*b11-a02*b08+a03*b07)*det;
    out[6]=(a32*b02-a30*b05-a33*b01)*det; out[7]=(a20*b05-a22*b02+a23*b01)*det;
    out[8]=(a10*b10-a11*b08+a13*b06)*det; out[9]=(a01*b08-a00*b10-a03*b06)*det;
    out[10]=(a30*b04-a31*b02+a33*b00)*det; out[11]=(a21*b02-a20*b04-a23*b00)*det;
    out[12]=(a11*b07-a10*b09-a12*b06)*det; out[13]=(a00*b09-a01*b07+a02*b06)*det;
    out[14]=(a31*b01-a30*b03-a32*b00)*det; out[15]=(a20*b03-a21*b01+a22*b00)*det;
    return out;
  },
  transformPoint(out, m, p) {
    const x = p[0], y = p[1], z = p[2], w = m[3]*x + m[7]*y + m[11]*z + m[15];
    out[0] = (m[0]*x + m[4]*y + m[8]*z + m[12]) / w;
    out[1] = (m[1]*x + m[5]*y + m[9]*z + m[13]) / w;
    out[2] = (m[2]*x + m[6]*y + m[10]*z + m[14]) / w;
    out[3] = w;
    return out;
  }
};

/* Camera basis. yaw=0 looks toward -Z. */
export function cameraBasis(yaw, pitch) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  const forward = [sy * cp, sp, -cy * cp];
  const right = [cy, 0, sy];
  const up = [right[1] * forward[2] - right[2] * forward[1],
              right[2] * forward[0] - right[0] * forward[2],
              right[0] * forward[1] - right[1] * forward[0]];
  return { forward, right, up };
}

export function yawToVec(yaw, out = [0, 0, 0]) {
  out[0] = Math.sin(yaw); out[1] = 0; out[2] = -Math.cos(yaw); return out;
}

/* 2D circle vs axis aligned rectangle (x/z plane). Returns corrected position. */
export function resolveCircleAABB(x, z, r, box) {
  const cx = clamp(x, box.minX, box.maxX);
  const cz = clamp(z, box.minZ, box.maxZ);
  let dx = x - cx, dz = z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return null;
  if (d2 > 0.000001) {
    const d = Math.sqrt(d2), push = r - d;
    return { x: x + dx / d * push, z: z + dz / d * push };
  }
  // Center inside the box: push out on the nearest face.
  const l = x - box.minX, rr = box.maxX - x, t = z - box.minZ, b = box.maxZ - z;
  const m = Math.min(l, rr, t, b);
  if (m === l) return { x: box.minX - r, z };
  if (m === rr) return { x: box.maxX + r, z };
  if (m === t) return { x, z: box.minZ - r };
  return { x, z: box.maxZ + r };
}

/* Segment vs AABB (3D). Returns t in [0,1] or -1. */
export function segmentAABB(ax, ay, az, bx, by, bz, box) {
  let tmin = 0, tmax = 1;
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  if (Math.abs(dx) < 1e-9) {
    if (ax < box.minX || ax > box.maxX) return -1;
  } else {
    let t1 = (box.minX - ax) / dx, t2 = (box.maxX - ax) / dx;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }
  if (Math.abs(dy) < 1e-9) {
    if (ay < box.minY || ay > box.maxY) return -1;
  } else {
    let t1 = (box.minY - ay) / dy, t2 = (box.maxY - ay) / dy;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }
  if (Math.abs(dz) < 1e-9) {
    if (az < box.minZ || az > box.maxZ) return -1;
  } else {
    let t1 = (box.minZ - az) / dz, t2 = (box.maxZ - az) / dz;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }
  return tmin;
}

export function segmentSphere(ax, ay, az, bx, by, bz, cx, cy, cz, r) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const fx = ax - cx, fy = ay - cy, fz = az - cz;
  const a = dx*dx + dy*dy + dz*dz;
  if (a < 1e-9) return -1;
  const b = 2 * (fx*dx + fy*dy + fz*dz);
  const c = fx*fx + fy*fy + fz*fz - r*r;
  let disc = b*b - 4*a*c;
  if (disc < 0) return -1;
  disc = Math.sqrt(disc);
  const t1 = (-b - disc) / (2*a), t2 = (-b + disc) / (2*a);
  if (t1 >= 0 && t1 <= 1) return t1;
  if (t2 >= 0 && t2 <= 1) return t2;
  return -1;
}

export function pointAABB(x, y, z, box) {
  return x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY && z >= box.minZ && z <= box.maxZ;
}

export function insideRect(x, z, box, pad = 0) {
  return x > box.minX - pad && x < box.maxX + pad && z > box.minZ - pad && z < box.maxZ + pad;
}

export function terrainNoise(x, z) {
  return Math.sin(x * .31) * Math.cos(z * .27) * .5 + Math.sin(x * .13 + z * .19) * .5;
}

export function colorHex(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}

export function shade(hex, f) {
  const c = colorHex(hex);
  return [clamp(c[0] * f, 0, 1), clamp(c[1] * f, 0, 1), clamp(c[2] * f, 0, 1)];
}

export function projectPoint(vp, p, w, h) {
  const x = vp[0]*p[0] + vp[4]*p[1] + vp[8]*p[2] + vp[12];
  const y = vp[1]*p[0] + vp[5]*p[1] + vp[9]*p[2] + vp[13];
  const z = vp[2]*p[0] + vp[6]*p[1] + vp[10]*p[2] + vp[14];
  const ww = vp[3]*p[0] + vp[7]*p[1] + vp[11]*p[2] + vp[15];
  if (ww <= 0.001) return null;
  const nx = x / ww, ny = y / ww, nz = z / ww;
  if (nz < -1 || nz > 1) return null;
  return { x: (nx * .5 + .5) * w, y: (1 - (ny * .5 + .5)) * h, z: nz };
}
