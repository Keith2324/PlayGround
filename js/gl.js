// IRON VEIL — custom WebGL2 renderer with batching, dynamic shadows and post FX.
import { M4, clamp } from './math.js';

export const STRIDE = 10; // pos3 normal3 color3 emissive1

function pushVertex(arr, p, n, c, e) {
  arr.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], e);
}

function shadeC(c, f) { return [c[0] * f, c[1] * f, c[2] * f]; }

export class Batch {
  constructor(dynamic = false) {
    this.data = [];
    this.dynamic = dynamic;
    this.buffer = null;
    this.count = 0;
  }
  clear() { this.data.length = 0; }
  get triangles() { return this.data.length / STRIDE / 3; }
  toArray() { return new Float32Array(this.data); }

  face(p0, p1, p2, p3, n, c, e) {
    const d = this.data;
    pushVertex(d, p0, n, c, e); pushVertex(d, p1, n, c, e); pushVertex(d, p2, n, c, e);
    pushVertex(d, p0, n, c, e); pushVertex(d, p2, n, c, e); pushVertex(d, p3, n, c, e);
  }

  addOrientedBox(c, h, ax, ay, az, color, emissive = 0) {
    const [cx, cy, cz] = c;
    const [hx, hy, hz] = h;
    const corner = (sx, sy, sz) => [
      cx + ax[0] * hx * sx + ay[0] * hy * sy + az[0] * hz * sz,
      cy + ax[1] * hx * sx + ay[1] * hy * sy + az[1] * hz * sz,
      cz + ax[2] * hx * sx + ay[2] * hy * sy + az[2] * hz * sz,
    ];
    const p = (x, y, z) => corner(x, y, z);
    const nx = (s) => [ax[0] * s, ax[1] * s, ax[2] * s];
    const ny = (s) => [ay[0] * s, ay[1] * s, ay[2] * s];
    const nz = (s) => [az[0] * s, az[1] * s, az[2] * s];
    this.face(p(1,-1,-1), p(1,1,-1), p(1,1,1), p(1,-1,1), nx(1), shadeC(color, .92), emissive);
    this.face(p(-1,-1,1), p(-1,1,1), p(-1,1,-1), p(-1,-1,-1), nx(-1), shadeC(color, .78), emissive);
    this.face(p(-1,1,-1), p(-1,1,1), p(1,1,1), p(1,1,-1), ny(1), shadeC(color, 1.06), emissive);
    this.face(p(-1,-1,1), p(-1,-1,-1), p(1,-1,-1), p(1,-1,1), ny(-1), shadeC(color, .62), emissive);
    this.face(p(-1,-1,1), p(1,-1,1), p(1,1,1), p(-1,1,1), nz(1), shadeC(color, .9), emissive);
    this.face(p(1,-1,-1), p(-1,-1,-1), p(-1,1,-1), p(1,1,-1), nz(-1), shadeC(color, .82), emissive);
  }

  addBox(cx, cy, cz, sx, sy, sz, color, yaw = 0, pitch = 0, roll = 0, emissive = 0) {
    // YXZ Euler. Right-handed axes, local +Z forward.
    const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    // local axes transformed by R = Ry * Rx * Rz
    const rot = (x, y, z) => {
      let x1 = x * cr - y * sr, y1 = x * sr + y * cr, z1 = z;
      let y2 = y1 * cp - z1 * sp, z2 = y1 * sp + z1 * cp;
      return [x1 * cyaw + z2 * syaw, y2, -x1 * syaw + z2 * cyaw];
    };
    const ax = rot(1, 0, 0), ay = rot(0, 1, 0), az = rot(0, 0, 1);
    this.addOrientedBox([cx, cy, cz], [sx / 2, sy / 2, sz / 2], ax, ay, az, color, emissive);
  }

  addCylinder(cx, cy, cz, radius, height, seg, color, emissive = 0, radiusTop = radius) {
    const d = this.data;
    const y0 = cy - height / 2, y1 = cy + height / 2;
    const ring0 = [], ring1 = [];
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2;
      ring0.push([cx + Math.cos(a) * radius, y0, cz + Math.sin(a) * radius, Math.cos(a), 0, Math.sin(a)]);
      ring1.push([cx + Math.cos(a) * radiusTop, y1, cz + Math.sin(a) * radiusTop, Math.cos(a), 0, Math.sin(a)]);
    }
    for (let i = 0; i < seg; i++) {
      const a0 = ring0[i], a1 = ring0[i + 1], b0 = ring1[i], b1 = ring1[i + 1];
      const n = [(a0[3] + a1[3]) * .5, 0, (a0[5] + a1[5]) * .5];
      const f = .88 + (i % 3) * .025;
      this.face([a0[0], a0[1], a0[2]], [a1[0], a1[1], a1[2]], [b1[0], b1[1], b1[2]], [b0[0], b0[1], b0[2]], n, shadeC(color, f), emissive);
    }
    // caps
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2, b = (i + 1) / seg * Math.PI * 2;
      const ca = [cx, y1, cz], cb = [cx + Math.cos(a) * radiusTop, y1, cz + Math.sin(a) * radiusTop], cc = [cx + Math.cos(b) * radiusTop, y1, cz + Math.sin(b) * radiusTop];
      pushVertex(d, ca, [0, 1, 0], color, emissive); pushVertex(d, cb, [0, 1, 0], color, emissive); pushVertex(d, cc, [0, 1, 0], color, emissive);
      const da = [cx, y0, cz], db = [cx + Math.cos(a) * radius, y0, cz + Math.sin(a) * radius], dc = [cx + Math.cos(b) * radius, y0, cz + Math.sin(b) * radius];
      pushVertex(d, da, [0, -1, 0], shadeC(color, .7), emissive); pushVertex(d, dc, [0, -1, 0], shadeC(color, .7), emissive); pushVertex(d, db, [0, -1, 0], shadeC(color, .7), emissive);
    }
  }

  addSphere(cx, cy, cz, radius, color, seg = 6, rings = 4, emissive = 0) {
    const pts = [];
    for (let r = 0; r <= rings; r++) {
      const phi = -Math.PI / 2 + r / rings * Math.PI;
      const row = [];
      for (let s = 0; s <= seg; s++) {
        const theta = s / seg * Math.PI * 2;
        row.push([
          cx + Math.cos(phi) * Math.cos(theta) * radius,
          cy + Math.sin(phi) * radius,
          cz + Math.cos(phi) * Math.sin(theta) * radius,
          Math.cos(phi) * Math.cos(theta), Math.sin(phi), Math.cos(phi) * Math.sin(theta),
        ]);
      }
      pts.push(row);
    }
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < seg; s++) {
        const a = pts[r][s], b = pts[r][s + 1], c = pts[r + 1][s + 1], d = pts[r + 1][s];
        const n = [(a[3] + b[3] + c[3] + d[3]) * .25, (a[4] + b[4] + c[4] + d[4]) * .25, (a[5] + b[5] + c[5] + d[5]) * .25];
        this.face([a[0], a[1], a[2]], [b[0], b[1], b[2]], [c[0], c[1], c[2]], [d[0], d[1], d[2]], n, color, emissive);
      }
    }
  }

  addCone(cx, cy, cz, radius, height, seg, color, emissive = 0) {
    const y0 = cy, y1 = cy + height;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const x0 = cx + Math.cos(a0) * radius, z0 = cz + Math.sin(a0) * radius;
      const x1 = cx + Math.cos(a1) * radius, z1 = cz + Math.sin(a1) * radius;
      const n = [Math.cos((a0 + a1) / 2), .3, Math.sin((a0 + a1) / 2)];
      this.face([x0, y0, z0], [x1, y0, z1], [cx, y1, cz], [cx, y1, cz], n, shadeC(color, .9 + (i % 2) * .05), emissive);
    }
  }

  addBeam(a, b, width, color, emissive = 0) {
    let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < .0001) return;
    dx /= len; dy /= len; dz /= len;
    let rx = -dz, ry = 0, rz = dx;
    const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
    const ux = ry * dz - rz * dy, uy = rz * dx - rx * dz, uz = rx * dy - ry * dx;
    this.addOrientedBox([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [width, width, len / 2],
      [rx, ry, rz], [ux, uy, uz], [dx, dy, dz], color, emissive);
  }

  addRing(cx, cy, cz, radius, width, seg, color, emissive = 0) {
    const d = this.data;
    const up = [0, 1, 0];
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const p0 = [cx + Math.cos(a0) * radius, cy, cz + Math.sin(a0) * radius];
      const p1 = [cx + Math.cos(a1) * radius, cy, cz + Math.sin(a1) * radius];
      const p2 = [cx + Math.cos(a1) * (radius + width), cy, cz + Math.sin(a1) * (radius + width)];
      const p3 = [cx + Math.cos(a0) * (radius + width), cy, cz + Math.sin(a0) * (radius + width)];
      this.face(p0, p1, p2, p3, up, color, emissive);
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Renderer                                                                    */
/* -------------------------------------------------------------------------- */

const MAIN_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColor;
layout(location=3) in float aEmissive;
uniform mat4 uView, uProj, uLightVP;
out vec3 vNormal; out vec3 vWorld; out vec3 vColor; out float vEmissive; out vec4 vShadow;
void main(){
  vec4 world = vec4(aPos, 1.0);
  vWorld = aPos; vNormal = aNormal; vColor = aColor; vEmissive = aEmissive;
  vShadow = uLightVP * world;
  gl_Position = uProj * uView * world;
}`;

const MAIN_FS = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec3 vNormal; in vec3 vWorld; in vec3 vColor; in float vEmissive; in vec4 vShadow;
uniform vec3 uSunDir, uSunColor, uAmbient, uFogColor, uCamPos, uGroundColor;
uniform float uFogDensity, uShadowStrength, uShadowTexel, uTime;
uniform sampler2D uShadowTex;
uniform int uShadowMode;
out vec4 outColor;

float shadowTap(vec2 uv, float compare, float bias, float radius){
  float d = texture(uShadowTex, uv).r;
  return step(compare - bias, d);
}
void main(){
  vec3 N = normalize(vNormal);
  vec3 L = normalize(uSunDir);
  float diff = max(dot(N, L), 0.0);
  float hemi = N.y * 0.5 + 0.5;
  vec3 ambient = mix(uGroundColor * 0.42, uAmbient, hemi);
  float shadow = 1.0;
  if (uShadowMode > 0) {
    vec3 sp = vShadow.xyz / vShadow.w;
    sp = sp * 0.5 + 0.5;
    if (sp.x > 0.002 && sp.x < 0.998 && sp.y > 0.002 && sp.y < 0.998 && sp.z < 1.0) {
      float bias = 0.0014 + 0.002 * (1.0 - diff);
      if (uShadowMode > 1) {
        float sum = 0.0;
        float r = uShadowTexel * 1.15;
        sum += shadowTap(sp.xy + vec2(-r,-r), sp.z, bias, r);
        sum += shadowTap(sp.xy + vec2( r,-r), sp.z, bias, r);
        sum += shadowTap(sp.xy + vec2(-r, r), sp.z, bias, r);
        sum += shadowTap(sp.xy + vec2( r, r), sp.z, bias, r);
        sum += shadowTap(sp.xy, sp.z, bias, r);
        shadow = mix(1.0, sum / 5.0, uShadowStrength);
      } else {
        shadow = mix(1.0, shadowTap(sp.xy, sp.z, bias, 0.0), uShadowStrength);
      }
    }
  }
  float rim = pow(1.0 - max(dot(N, normalize(uCamPos - vWorld)), 0.0), 3.0) * 0.09;
  vec3 col = vColor * (ambient + uSunColor * diff * shadow) + vColor * rim;
  col += vColor * vEmissive * 2.1;
  float d = length(uCamPos - vWorld);
  float fog = 1.0 - exp(-d * d * uFogDensity * uFogDensity);
  fog = clamp(fog, 0.0, 0.94);
  col = mix(col, uFogColor, fog);
  outColor = vec4(col, 1.0);
}`;

const SKY_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aPos;
out vec2 vNdc;
void main(){ vNdc = aPos; gl_Position = vec4(aPos, 0.9999, 1.0); }`;

const SKY_FS = `#version 300 es
precision highp float;
in vec2 vNdc;
uniform mat4 uInvVP;
uniform vec3 uCamPos, uSkyTop, uSkyHorizon, uSunDir, uSunColor, uFogColor;
uniform float uTime, uNight, uClouds, uFogAmount;
out vec4 outColor;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){ float v=0.0, a=.5; for(int i=0;i<4;i++){ v+=a*noise(p); p*=2.03; a*=.5; } return v; }

void main(){
  vec4 far = uInvVP * vec4(vNdc, 1.0, 1.0);
  vec3 dir = normalize(far.xyz / far.w - uCamPos);
  float h = clamp(dir.y, -0.1, 1.0);
  vec3 sky = mix(uSkyHorizon, uSkyTop, pow(max(h,0.0), .62));
  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
  sky += uSunColor * pow(sunDot, 7.0) * .28;
  sky += uSunColor * pow(sunDot, 420.0) * 2.0;
  float horizonGlow = exp(-abs(dir.y) * 12.0) * .14;
  sky += uSunColor * horizonGlow;
  if (dir.y > -0.05) {
    vec2 cp = dir.xz / (max(dir.y, .02) + .16) * .7 + vec2(uTime*.003, uTime*.0012);
    float cloud = fbm(cp * 1.4);
    cloud = smoothstep(.53, .78, cloud) * smoothstep(-.03, .2, dir.y) * uClouds;
    vec3 cloudCol = mix(uFogColor*1.02, uSunColor*1.1, .35);
    sky = mix(sky, cloudCol, cloud * .65);
  }
  if (uNight > .4) {
    vec2 sp = dir.xz / (max(dir.y,.03) + .3) * 12.0;
    float star = step(.994, hash(floor(sp*18.0))) * smoothstep(.1,.4,dir.y);
    sky += vec3(star) * (.5 + .5*sin(uTime*.8 + hash(floor(sp*18.0))*20.0)) * uNight;
  }
  sky = mix(sky, uFogColor, clamp(uFogAmount * (1.0 - clamp(dir.y,0.0,1.0)*.25), 0.0, .88));
  outColor = vec4(sky, 1.0);
}`;

const PART_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aColor;
layout(location=2) in float aSize;
layout(location=3) in float aAlpha;
uniform mat4 uView, uProj;
uniform float uProjScale;
out vec3 vColor; out float vAlpha;
void main(){
  vec4 view = uView * vec4(aPos, 1.0);
  gl_Position = uProj * view;
  gl_PointSize = clamp(aSize * uProjScale / max(0.1, -view.z), 1.0, 90.0);
  vColor = aColor; vAlpha = aAlpha;
}`;

const PART_FS = `#version 300 es
precision highp float;
in vec3 vColor; in float vAlpha;
out vec4 outColor;
void main(){
  vec2 p = gl_PointCoord - .5;
  float d = length(p);
  float a = smoothstep(.5, .18, d) * vAlpha;
  if (a < .01) discard;
  outColor = vec4(vColor, a);
}`;

const POST_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos * .5 + .5; gl_Position = vec4(aPos,0.,1.); }`;

const POST_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene, uBloom;
uniform vec2 uTexel;
uniform float uTime, uBloomAmt, uGrade, uVignette, uDamage, uAA, uExposure, uNV;
out vec4 outColor;

float luma(vec3 c){ return dot(c, vec3(.299,.587,.114)); }
vec3 fxaa(vec2 uv){
  vec3 nw = texture(uScene, uv + vec2(-1.,-1.)*uTexel).rgb;
  vec3 ne = texture(uScene, uv + vec2( 1.,-1.)*uTexel).rgb;
  vec3 sw = texture(uScene, uv + vec2(-1., 1.)*uTexel).rgb;
  vec3 se = texture(uScene, uv + vec2( 1., 1.)*uTexel).rgb;
  vec3 m = texture(uScene, uv).rgb;
  float lNW=luma(nw), lNE=luma(ne), lSW=luma(sw), lSE=luma(se), lM=luma(m);
  float lMin=min(lM,min(min(lNW,lNE),min(lSW,lSE)));
  float lMax=max(lM,max(max(lNW,lNE),max(lSW,lSE)));
  if (lMax - lMin < .075) return m;
  vec2 dir = vec2(-((lNW+lNE)-(lSW+lSE)), ((lNW+lSW)-(lNE+lSE)));
  float dirReduce = max((lNW+lNE+lSW+lSE) * .03125, .0078125);
  float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
  dir = clamp(dir * rcpDirMin, vec2(-8.), vec2(8.)) * uTexel;
  vec3 a = .5*(texture(uScene, uv + dir*(1./3.-.5)).rgb + texture(uScene, uv + dir*(2./3.-.5)).rgb);
  vec3 b = a*.5 + .25*(texture(uScene, uv + dir*-.5).rgb + texture(uScene, uv + dir*.5).rgb);
  float lB=luma(b);
  return (lB < lMin || lB > lMax) ? a : b;
}
void main(){
  vec3 col = uAA > .5 ? fxaa(vUv) : texture(uScene, vUv).rgb;
  if (uBloomAmt > .001) {
    vec3 bloom = texture(uBloom, vUv).rgb;
    col += bloom * uBloomAmt;
  }
  if (uGrade > .5) {
    col = (col - .5) * 1.075 + .5;
    col *= vec3(1.025, 1.0, .955);
    float l = luma(col);
    col = mix(vec3(l), col, 1.1);
    col = mix(col, col * vec3(.96,1.03,.98), .32);
  }
  col = col * uExposure;
  if (uNV > .5) {
    float l = luma(col);
    col = mix(vec3(l*.26, l*1.38, l*.34), col*.55, .3);
  }
  vec2 v = vUv - .5;
  float vig = smoothstep(.78, .24, length(v * vec2(1.05,.92)));
  col *= mix(1.0, vig, uVignette);
  float grain = fract(sin(dot(vUv*vec2(1024.,768.) + uTime, vec2(12.9898,78.233))) * 43758.5453) - .5;
  col += grain * .012;
  col = mix(col, vec3(.38, .02, .015), uDamage * .3);
  outColor = vec4(clamp(col, 0., 1.4), 1.0);
}`;

const BRIGHT_FS = `#version 300 es
precision highp float;
in vec2 vUv; uniform sampler2D uScene; uniform float uThreshold; out vec4 outColor;
void main(){
  vec3 c = texture(uScene, vUv).rgb;
  float l = dot(c, vec3(.299,.587,.114));
  float b = smoothstep(uThreshold, uThreshold + .18, l);
  outColor = vec4(c * b, 1.0);
}`;

const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv; uniform sampler2D uTex; uniform vec2 uDir; out vec4 outColor;
void main(){
  vec3 c = texture(uTex, vUv).rgb * .227027;
  c += texture(uTex, vUv + uDir * 1.3846).rgb * .316216;
  c += texture(uTex, vUv - uDir * 1.3846).rgb * .316216;
  c += texture(uTex, vUv + uDir * 3.2307).rgb * .070270;
  c += texture(uTex, vUv - uDir * 3.2307).rgb * .070270;
  outColor = vec4(c, 1.);
}`;

function makeProgram(gl, vsSrc, fsSrc, label) {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(vs, vsSrc); gl.compileShader(vs);
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) throw new Error(label + ' VS: ' + gl.getShaderInfoLog(vs));
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(fs, fsSrc); gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) throw new Error(label + ' FS: ' + gl.getShaderInfoLog(fs));
  const p = gl.createProgram();
  gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(label + ' link: ' + gl.getProgramInfoLog(p));
  return p;
}

function uniforms(gl, program) {
  const u = {};
  const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(program, i);
    const name = info.name.replace(/\[0\]$/, '');
    u[name] = gl.getUniformLocation(program, name);
  }
  return u;
}

export class Renderer {
  constructor(canvas, settings) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: false, alpha: false, depth: true, stencil: false,
      powerPreference: 'high-performance', preserveDrawingBuffer: false,
      desynchronized: true,
    });
    if (!gl) throw new Error('WebGL2 is required to run Iron Veil. Please update Chrome on Android.');
    this.gl = gl;
    this.settings = settings;
    this.width = 1; this.height = 1;
    this.dpr = 1;
    this.drawCalls = 0; this.triangles = 0;
    this.shadowSize = 1024;
    this.shadowMode = 1;
    this.shadowStrength = .82;
    this.time = 0;
    this.lastQualityKey = '';

    this.main = makeProgram(gl, MAIN_VS, MAIN_FS, 'main');
    this.mainU = uniforms(gl, this.main);
    this.sky = makeProgram(gl, SKY_VS, SKY_FS, 'sky');
    this.skyU = uniforms(gl, this.sky);
    this.part = makeProgram(gl, PART_VS, PART_FS, 'particles');
    this.partU = uniforms(gl, this.part);
    this.post = makeProgram(gl, POST_VS, POST_FS, 'post');
    this.postU = uniforms(gl, this.post);
    this.bright = makeProgram(gl, POST_VS, BRIGHT_FS, 'bright');
    this.brightU = uniforms(gl, this.bright);
    this.blur = makeProgram(gl, POST_VS, BLUR_FS, 'blur');
    this.blurU = uniforms(gl, this.blur);

    this.quadVao = gl.createVertexArray();
    const quadBuf = gl.createBuffer();
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.buffers = { world: gl.createBuffer(), dynamic: gl.createBuffer(), view: gl.createBuffer(), particles: gl.createBuffer() };
    this.particleVao = gl.createVertexArray();
    gl.bindVertexArray(this.particleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.particles);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 8 * 4, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 8 * 4, 3 * 4);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 8 * 4, 6 * 4);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 8 * 4, 7 * 4);
    gl.bindVertexArray(null);

    this.sceneFbo = null; this.sceneTex = null; this.sceneDepth = null;
    this.bloomA = null; this.bloomB = null; this.bloomTexA = null; this.bloomTexB = null;
    this.shadowFbo = null; this.shadowTex = null;
    this.shadowVP = M4.create();
    this.identity = M4.create();
    this.view = M4.create(); this.proj = M4.create(); this.vp = M4.create(); this.invVP = M4.create();

    this.createShadowFbo(1024);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(.03, .05, .045, 1);
    this.resize();
  }

  get glInfo() {
    const gl = this.gl;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'WebGL2';
  }

  setQuality(settings) {
    this.settings = settings;
    const key = `${settings.shadows}|${settings.renderScale}|${settings.aa}|${settings.post}|${settings.detail}`;
    if (key === this.lastQualityKey) return;
    this.lastQualityKey = key;
    const size = settings.shadows === 'high' ? 2048 : settings.shadows === 'medium' ? 1024 : 512;
    this.shadowMode = settings.shadows === 'off' ? 0 : settings.shadows === 'low' ? 1 : 2;
    this.shadowStrength = settings.shadows === 'high' ? .9 : settings.shadows === 'medium' ? .8 : .65;
    if (size !== this.shadowSize) this.createShadowFbo(size);
    this.resize();
    // Post/AA can be toggled without a size change. Ensure the scene target
    // exists as soon as either path becomes active.
    const post = settings.aa !== 'off' || (settings.post && settings.post !== 'off');
    if (post && !this.sceneFbo) this.createSceneTargets(this.width, this.height);
  }

  createShadowFbo(size) {
    const gl = this.gl;
    if (this.shadowFbo) { gl.deleteFramebuffer(this.shadowFbo); gl.deleteTexture(this.shadowTex); }
    this.shadowSize = size;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) console.warn('Shadow framebuffer incomplete');
    this.shadowFbo = fbo; this.shadowTex = tex;
  }

  resize() {
    const gl = this.gl;
    const cw = this.canvas.clientWidth || window.innerWidth;
    const ch = this.canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = clamp(this.settings?.renderScale || 1, .5, 1.5);
    let w = Math.max(320, Math.floor(cw * dpr * scale));
    let h = Math.max(180, Math.floor(ch * dpr * scale));
    const cap = 2800;
    if (w > cap) { h = Math.floor(h * cap / w); w = cap; }
    if (w === this.width && h === this.height && cw === this.cssW && ch === this.cssH) return;
    this.width = w; this.height = h; this.cssW = cw; this.cssH = ch;
    this.canvas.width = w; this.canvas.height = h;
    const post = this.settings?.aa !== 'off' || (this.settings?.post && this.settings.post !== 'off');
    if (post) this.createSceneTargets(w, h);
    gl.viewport(0, 0, w, h);
  }

  createSceneTargets(w, h) {
    const gl = this.gl;
    if (this.sceneFbo) {
      gl.deleteFramebuffer(this.sceneFbo); gl.deleteTexture(this.sceneTex); gl.deleteRenderbuffer(this.sceneDepth);
      gl.deleteFramebuffer(this.bloomA); gl.deleteFramebuffer(this.bloomB);
      gl.deleteTexture(this.bloomTexA); gl.deleteTexture(this.bloomTexB);
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const mw = Math.max(1, Math.floor(w / 4)), mh = Math.max(1, Math.floor(h / 4));
    const makeBloom = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, mw, mh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { f, t };
    };
    const a = makeBloom(), b = makeBloom();
    this.sceneFbo = fbo; this.sceneTex = tex; this.sceneDepth = depth;
    this.bloomA = a.f; this.bloomB = b.f; this.bloomTexA = a.t; this.bloomTexB = b.t;
    this.bloomW = mw; this.bloomH = mh;
  }

  uploadBatch(batch, buffer) {
    const gl = this.gl;
    if (!batch || batch.data.length === 0) return 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, batch.data instanceof Float32Array ? batch.data : new Float32Array(batch.data), gl.DYNAMIC_DRAW);
    return batch.data.length / STRIDE;
  }

  setMainUniforms(camera, env) {
    const gl = this.gl, u = this.mainU;
    gl.uniformMatrix4fv(u.uView, false, this.view);
    gl.uniformMatrix4fv(u.uProj, false, this.proj);
    gl.uniformMatrix4fv(u.uLightVP, false, this.shadowVP);
    gl.uniform3fv(u.uSunDir, env.sunDir);
    gl.uniform3fv(u.uSunColor, env.sunColor);
    gl.uniform3fv(u.uAmbient, env.ambient);
    gl.uniform3fv(u.uGroundColor, env.groundAmbient || [.18,.2,.16]);
    gl.uniform3fv(u.uFogColor, env.fogColor);
    gl.uniform3fv(u.uCamPos, camera.pos);
    gl.uniform1f(u.uFogDensity, env.fogDensity);
    gl.uniform1f(u.uShadowStrength, this.shadowStrength);
    gl.uniform1f(u.uShadowTexel, 1 / this.shadowSize);
    gl.uniform1i(u.uShadowMode, this.shadowMode);
    gl.uniform1f(u.uTime, this.time);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.uniform1i(u.uShadowTex, 0);
  }

  vertexAttribs() {
    const gl = this.gl;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE * 4, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, STRIDE * 4, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, STRIDE * 4, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, STRIDE * 4, 36);
  }

  drawBatch(batch, buffer, setupUniforms = true) {
    if (!batch || batch.data.length === 0) return;
    const gl = this.gl;
    // Geometry uses the default VAO with per-draw attribute pointers. The sky
    // and post passes bind their own VAOs, so restore the default one here or
    // the next batch would inherit the fullscreen-quad layout.
    gl.bindVertexArray(null);
    const count = this.uploadBatch(batch, buffer);
    this.vertexAttribs();
    gl.drawArrays(gl.TRIANGLES, 0, count);
    this.drawCalls++;
    this.triangles += count / 3;
  }

  buildCamera(camera) {
    const yaw = camera.yaw, pitch = camera.pitch;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const fwd = [sy * cp, sp, -cy * cp];
    const right = [cy, 0, sy];
    let up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
    const roll = camera.roll || 0;
    if (roll) {
      // Rotate camera up around forward.
      const c = Math.cos(roll), s = Math.sin(roll);
      const up2 = [up[0]*c + right[0]*s, up[1]*c + right[1]*s, up[2]*c + right[2]*s];
      up = up2;
    }
    const center = [camera.pos[0] + fwd[0], camera.pos[1] + fwd[1], camera.pos[2] + fwd[2]];
    M4.lookAt(this.view, camera.pos, center, up);
    const aspect = this.width / Math.max(1, this.height);
    M4.perspective(this.proj, camera.fov * Math.PI / 180, aspect, 0.045, 260);
    M4.multiply(this.vp, this.proj, this.view);
    return { fwd, right, up };
  }

  updateShadowVP(camera) {
    const gl = this.gl;
    if (this.shadowMode === 0) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); return; }
    const fwd = [Math.sin(camera.yaw), 0, -Math.cos(camera.yaw)];
    const center = [camera.pos[0] + fwd[0] * 19, Math.max(0, camera.pos[1] - .7), camera.pos[2] + fwd[2] * 19];
    const sun = this.currentEnv?.sunDir || [.4,.8,.2];
    const extent = this.settings.drawDistance > 110 ? 52 : 42;
    const eye = [center[0] + sun[0] * 70, center[1] + sun[1] * 70, center[2] + sun[2] * 70];
    const v = M4.create(), p = M4.create();
    M4.lookAt(v, eye, center, [0,1,0]);
    M4.ortho(p, -extent, extent, -extent, extent, 1, 150);
    M4.multiply(this.shadowVP, p, v);
  }

  renderScene(scene) {
    const gl = this.gl;
    this.time += .016;
    this.drawCalls = 0; this.triangles = 0;
    this.currentEnv = scene.env;
    this.resize();
    this.buildCamera(scene.camera);
    this.updateShadowVP(scene.camera);

    // Shadow depth pass
    if (this.shadowMode > 0 && scene.castShadows !== false) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
      gl.viewport(0, 0, this.shadowSize, this.shadowSize);
      gl.colorMask(false, false, false, false);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.main);
      gl.uniformMatrix4fv(this.mainU.uLightVP, false, this.shadowVP);
      // Depth must be written from the light's point of view. The main shader
      // builds gl_Position as uProj * uView * world, so feed it the light
      // projection and an identity view (aPos is already world space).
      gl.uniformMatrix4fv(this.mainU.uView, false, this.identity);
      gl.uniformMatrix4fv(this.mainU.uProj, false, this.shadowVP);
      gl.uniform1i(this.mainU.uShadowMode, 0);
      gl.disable(gl.CULL_FACE);
      this.drawBatch(scene.world, this.buffers.world);
      this.drawBatch(scene.units, this.buffers.dynamic);
      gl.colorMask(true, true, true, true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    const usePost = this.settings.aa !== 'off' || (this.settings.post && this.settings.post !== 'off');
    if (usePost && this.sceneFbo) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFbo);
      gl.viewport(0, 0, this.width, this.height);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.width, this.height);
    }
    gl.clearColor(scene.env.fogColor[0], scene.env.fogColor[1], scene.env.fogColor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Sky
    const invView = M4.create();
    M4.invert(invView, this.view);
    const invVP = M4.invert(this.invVP, this.vp);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.useProgram(this.sky);
    gl.uniformMatrix4fv(this.skyU.uInvVP, false, this.invVP);
    gl.uniform3fv(this.skyU.uCamPos, scene.camera.pos);
    gl.uniform3fv(this.skyU.uSkyTop, scene.env.skyTop);
    gl.uniform3fv(this.skyU.uSkyHorizon, scene.env.skyHorizon);
    gl.uniform3fv(this.skyU.uSunDir, scene.env.sunDir);
    gl.uniform3fv(this.skyU.uSunColor, scene.env.sunColor);
    gl.uniform3fv(this.skyU.uFogColor, scene.env.fogColor);
    gl.uniform1f(this.skyU.uTime, this.time);
    gl.uniform1f(this.skyU.uNight, scene.env.night || 0);
    gl.uniform1f(this.skyU.uClouds, scene.env.clouds ?? .5);
    gl.uniform1f(this.skyU.uFogAmount, scene.env.fogAmount ?? 0);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    // Main geometry
    gl.useProgram(this.main);
    this.setMainUniforms(scene.camera, scene.env);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    this.drawBatch(scene.world, this.buffers.world);
    this.drawBatch(scene.units, this.buffers.dynamic);
    if (scene.viewmodel && scene.viewmodel.data.length) this.drawBatch(scene.viewmodel, this.buffers.view);

    // Particles
    if (scene.particles && scene.particles.length) {
      const arr = scene.particles;
      gl.useProgram(this.part);
      gl.uniformMatrix4fv(this.partU.uView, false, this.view);
      gl.uniformMatrix4fv(this.partU.uProj, false, this.proj);
      gl.uniform1f(this.partU.uProjScale, this.height / (2 * Math.tan(scene.camera.fov * Math.PI / 360)));
      gl.bindVertexArray(this.particleVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.particles);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.drawArrays(gl.POINTS, 0, arr.length / 8);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      this.drawCalls++;
    }

    // Final composite
    if (usePost && this.sceneFbo) {
      const gl2 = this.gl;
      const postEnabled = this.settings.post && this.settings.post !== 'off';
      const bloomEnabled = this.settings.post === 'full';
      gl2.bindFramebuffer(gl2.FRAMEBUFFER, null);
      gl2.viewport(0, 0, this.width, this.height);
      gl2.disable(gl2.DEPTH_TEST); gl2.depthMask(false);
      gl2.disable(gl2.BLEND);
      if (bloomEnabled) {
        gl2.bindFramebuffer(gl2.FRAMEBUFFER, this.bloomA);
        gl2.viewport(0, 0, this.bloomW, this.bloomH);
        gl2.useProgram(this.bright);
        gl2.activeTexture(gl2.TEXTURE0); gl2.bindTexture(gl2.TEXTURE_2D, this.sceneTex);
        gl2.uniform1i(this.brightU.uScene, 0); gl2.uniform1f(this.brightU.uThreshold, .68);
        gl2.bindVertexArray(this.quadVao); gl2.drawArrays(gl2.TRIANGLES, 0, 3);
        // blur x
        for (let pass = 0; pass < 2; pass++) {
          gl2.bindFramebuffer(gl2.FRAMEBUFFER, this.bloomB);
          gl2.useProgram(this.blur);
          gl2.activeTexture(gl2.TEXTURE0); gl2.bindTexture(gl2.TEXTURE_2D, this.bloomTexA);
          gl2.uniform1i(this.blurU.uTex, 0);
          gl2.uniform2f(this.blurU.uDir, (pass + 1) * .7 / this.bloomW, 0);
          gl2.drawArrays(gl2.TRIANGLES, 0, 3);
          gl2.bindFramebuffer(gl2.FRAMEBUFFER, this.bloomA);
          gl2.bindTexture(gl2.TEXTURE_2D, this.bloomTexB);
          gl2.uniform1i(this.blurU.uTex, 0);
          gl2.uniform2f(this.blurU.uDir, 0, (pass + 1) * .7 / this.bloomH);
          gl2.drawArrays(gl2.TRIANGLES, 0, 3);
        }
      }
      gl2.bindFramebuffer(gl2.FRAMEBUFFER, null);
      gl2.viewport(0, 0, this.width, this.height);
      gl2.useProgram(this.post);
      gl2.activeTexture(gl2.TEXTURE0); gl2.bindTexture(gl2.TEXTURE_2D, this.sceneTex);
      gl2.uniform1i(this.postU.uScene, 0);
      gl2.activeTexture(gl2.TEXTURE1); gl2.bindTexture(gl2.TEXTURE_2D, bloomEnabled ? this.bloomTexA : this.sceneTex);
      gl2.uniform1i(this.postU.uBloom, 1);
      gl2.uniform2f(this.postU.uTexel, 1 / this.width, 1 / this.height);
      gl2.uniform1f(this.postU.uTime, this.time);
      gl2.uniform1f(this.postU.uBloomAmt, bloomEnabled ? .65 : 0);
      gl2.uniform1f(this.postU.uGrade, postEnabled ? 1 : 0);
      gl2.uniform1f(this.postU.uVignette, .4);
      gl2.uniform1f(this.postU.uDamage, scene.damage || 0);
      gl2.uniform1f(this.postU.uAA, this.settings.aa === 'fxaa' ? 1 : 0);
      gl2.uniform1f(this.postU.uExposure, scene.env.exposure || 1);
      gl2.uniform1f(this.postU.uNV, scene.nv ? 1 : 0);
      gl2.bindVertexArray(this.quadVao);
      gl2.drawArrays(gl2.TRIANGLES, 0, 3);
      gl2.depthMask(true); gl2.enable(gl2.DEPTH_TEST);
    }
    this.lastMatrix = this.vp;
    this.lastView = this.view;
  }
}

// Convenience builder for flat ground quads and props.
export function addGround(batch, cx, cz, w, d, y, color, emissive = 0) {
  batch.addBox(cx, y - .08, cz, w, .16, d, color, 0, 0, 0, emissive);
}
