// What bodies are made of inside. Every texture here is drawn once by the GPU
// when the game loads (bakeInsides): a colour picture, plus a bump map worked
// out from the same surface, so wet flesh catches the light. After that they
// are ordinary textures. All sizes in the shaders are centimetres.
import * as THREE from '../vendor/three.module.js';

const LIB = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform vec2 uSize;   // size of the picture in cm
uniform vec2 uTexel;
uniform float uSeed, uLevel;
#define PI 3.14159265
struct T { vec3 c; float h; };

float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return s / 0.9375; }
float vn3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm3(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vn3(p); p = p.yzx * 2.03 + 5.1; a *= 0.5; } return s / 0.9375; }
// distance to the nearest cell, gap to the next one (0 on a border), cell id
vec3 vor(vec2 p) {
  vec2 n = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)); float d = length(g + h22(n + g) - f);
    if (d < a) { b = a; a = d; id = h21(n + g + 3.7); } else if (d < b) b = d;
  }
  return vec3(a, b - a, id);
}
vec3 vor3(vec3 p) {
  vec3 n = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec3 g = vec3(float(i), float(j), float(k)); float d = length(g + h33(n + g) - f);
    if (d < a) { b = a; a = d; id = h31(n + g + 3.7); } else if (d < b) b = d;
  }
  return vec3(a, b - a, id);
}
float below(float d, float e) { return 1.0 - smoothstep(-e, e, d); }
float ell(vec2 p, vec2 c, vec2 r) { return (length((p - c) / r) - 1.0) * min(r.x, r.y); }
float box(vec2 p, vec2 c, vec2 b, float r) { vec2 q = abs(p - c) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, e = b - a; return length(q - e * clamp(dot(q, e) / dot(e, e), 0.0, 1.0)); }
float vein(float n, float w) { return smoothstep(1.0 - w, 1.0 - w * 0.25, 1.0 - abs(2.0 * n - 1.0)); }

// lay tissue o over t wherever d < 0: dark wet crease round it, rounded lip
void lay(inout T t, T o, float d, float lift) {
  t.c *= 1.0 - 0.6 * exp(-max(d, 0.0) * 4.5);
  o.h += lift * (1.0 - exp(min(d, 0.0) * 3.0));
  o.c *= 0.68 + 0.32 * smoothstep(0.0, 0.22, -d);
  float m = below(d, 0.035);
  t.c = mix(t.c, o.c, m); t.h = mix(t.h, o.h, m);
}

// ---- tissues ----
T skinT(vec2 p) { float n = fbm(p * 4.0); return T(vec3(0.80, 0.58, 0.46) * (0.82 + 0.25 * n), 0.02 * n); }
// muscle cut across: bundles of fibres wrapped in pale sheaths
T muscleX(vec2 p) {
  vec2 q = p + 0.35 * vec2(vn(p * 1.1), vn(p * 1.1 + 9.0));
  vec3 a = vor(q * 1.25), b = vor(q * 5.0);
  vec3 c = mix(vec3(0.36, 0.045, 0.05), vec3(0.60, 0.11, 0.10), a.z * 0.65 + b.z * 0.35);
  c *= 0.75 + 0.3 * smoothstep(0.0, 0.3, b.y);
  float sheath = 1.0 - smoothstep(0.02, 0.10, a.y);
  c = mix(c, vec3(0.80, 0.50, 0.44), sheath * 0.6);
  c = mix(c, vec3(0.86, 0.72, 0.48), smoothstep(0.64, 0.78, fbm(p * 1.7 + 4.0)) * 0.45);   // marbling
  return T(c, 0.06 * smoothstep(0.0, 0.5, a.y) + 0.014 * smoothstep(0.0, 0.35, b.y));
}
// muscle seen along its fibres, which run up y
T muscleL(vec2 p) {
  vec2 q = vec2(p.x + 0.25 * fbm(p * vec2(0.8, 0.45)), p.y);
  float big = vn(vec2(q.x * 2.6, q.y * 0.22)), fine = vn(vec2(q.x * 12.0, q.y * 0.9)), hair = vn(vec2(q.x * 30.0, q.y * 1.8));
  vec3 c = mix(vec3(0.34, 0.035, 0.04), vec3(0.66, 0.14, 0.12), big * 0.45 + fine * 0.4 + hair * 0.15);
  c = mix(c, vec3(0.82, 0.56, 0.48), vein(vn(vec2(q.x * 2.1 + 5.0, q.y * 0.16)), 0.12) * 0.55);
  return T(c, 0.10 * big + 0.05 * fine + 0.015 * hair);
}
T fatT(vec2 p) {
  vec2 q = p + 0.2 * vec2(vn(p * 2.0), vn(p * 2.0 + 5.0));
  vec3 a = vor(q * 2.6), b = vor(q * 7.0);
  vec3 c = mix(vec3(0.84, 0.62, 0.28), vec3(0.95, 0.82, 0.50), a.z * 0.5 + b.z * 0.3 + 0.2 * vn(p * 3.0));
  c = mix(vec3(0.62, 0.20, 0.12), c, smoothstep(0.0, 0.12, a.y) * 0.8 + 0.2);
  c = mix(c, vec3(0.55, 0.06, 0.05), vein(fbm(p * 1.4 + 3.0), 0.05) * 0.7);
  return T(c, 0.10 * smoothstep(0.0, 0.45, a.y) + 0.03 * smoothstep(0.0, 0.3, b.y));
}
// hard outer bone
T boneT(vec2 p) {
  float n = fbm(p * vec2(5.0, 2.0)), pit = smoothstep(0.12, 0.04, vor(p * 5.0).x);
  vec3 c = mix(vec3(0.80, 0.70, 0.54), vec3(0.94, 0.88, 0.74), n);
  c = mix(c, vec3(0.48, 0.14, 0.10), pit * 0.7);
  c = mix(c, vec3(0.62, 0.16, 0.11), smoothstep(0.55, 0.8, fbm(p * 1.3 + 8.0)) * 0.4);
  return T(c, 0.03 * n - 0.04 * pit);
}
// spongy bone: a lattice with red marrow in the holes
T sponge(vec2 p) {
  vec2 q = p + 0.12 * vec2(vn(p * 4.0), vn(p * 4.0 + 5.0));
  vec3 a = vor(q * 4.2); float wall = 1.0 - smoothstep(0.08, 0.26, a.y);
  return T(mix(mix(vec3(0.34, 0.05, 0.05), vec3(0.56, 0.12, 0.09), a.z), vec3(0.88, 0.74, 0.56), wall), 0.12 * wall);
}
T marrow(vec2 p) { float n = fbm(p * 4.0); return T(mix(vec3(0.36, 0.05, 0.04), vec3(0.74, 0.36, 0.18), n), 0.06 * n); }
// slick dark lining of the body cavity, with pooled blood
T cavity(vec2 p) {
  float n = fbm(p * 0.9);
  vec3 c = mix(vec3(0.17, 0.012, 0.015), vec3(0.40, 0.06, 0.06), n);
  c = mix(c, vec3(0.55, 0.14, 0.12), vein(fbm(p * 1.1 + 2.0), 0.07) * 0.5);
  return T(c, 0.25 * n);
}
// a packed mass of small intestine
T bowel(vec2 p) {
  vec2 q = p + 1.3 * vec2(vn(p * 0.42 + 1.0), vn(p * 0.42 + 8.0)) + 0.25 * vec2(vn(p * 1.5), vn(p * 1.5 + 4.0));
  float a = q.y * 0.46 + 0.42 * sin(q.x * 0.85 + 2.0 * vn(q * 0.2)), f = fract(a) - 0.5, id = floor(a);
  float tube = sqrt(max(0.0, 1.0 - 3.9 * f * f));
  float ring = sin(q.x * 6.0 + id * 2.1 + 2.5 * vn(q * 1.5) + f * 2.0);
  vec3 c = mix(vec3(0.66, 0.30, 0.30), vec3(0.90, 0.62, 0.56), 0.5 * vn(q * 1.3 + id) + 0.25 + 0.12 * ring);
  c = mix(c, vec3(0.50, 0.05, 0.08), vein(fbm(p * 1.9 + id), 0.08) * 0.75);
  c = mix(c, vec3(0.86, 0.70, 0.36), smoothstep(0.62, 0.78, fbm(p * 0.8 + 11.0)) * 0.7 * (1.0 - tube * 0.5));   // mesentery fat
  c = mix(vec3(0.20, 0.015, 0.02), c, smoothstep(0.02, 0.62, tube));
  return T(c, 0.62 * tube + 0.035 * ring * tube);
}
// one loop of gut cut open: muscle wall, frilly pink lining, dark middle
void gutCut(inout T t, vec2 p, vec2 c, float r) {
  vec2 q = p - c; float an = atan(q.y, q.x), l = length(q) + 0.12 * (vn(q * 2.0 + c) - 0.5);
  lay(t, T(vec3(0.78, 0.44, 0.40) * (0.8 + 0.3 * vn(p * 6.0)), 0.5), l - r, 0.18);
  float frill = 0.10 * sin(an * 17.0 + c.x) + 0.06 * sin(an * 31.0);
  lay(t, T(mix(vec3(0.62, 0.20, 0.20), vec3(0.88, 0.50, 0.46), 0.5 + 0.5 * sin(an * 17.0 + c.x)), 0.42), l - r * 0.78, 0.05);
  lay(t, T(vec3(0.16, 0.03, 0.02), -0.1), l - r * (0.48 + frill), -0.1);
}
// solid organs, cut
T liverX(vec2 p) {
  vec3 a = vor((p + 0.1 * vn(p * 5.0)) * 5.5);
  vec3 c = mix(vec3(0.30, 0.07, 0.05), vec3(0.46, 0.14, 0.09), a.z * 0.4 + 0.6 * fbm(p * 1.2));
  c *= 0.82 + 0.2 * smoothstep(0.0, 0.2, a.y);
  T t = T(c, 0.03 * smoothstep(0.0, 0.3, a.y) + 0.05 * fbm(p));
  vec3 v = vor(p * 0.62 + 3.0); float d = (v.x - 0.10 - 0.09 * v.z) / 0.62;   // cut vessels
  lay(t, T(vec3(0.74, 0.46, 0.38), 0.10), d, 0.04);
  lay(t, T(vec3(0.10, 0.005, 0.01), -0.15), d + 0.09, -0.1);
  return t;
}
T lungX(vec2 p) {
  vec3 a = vor(p * 1.1 + 0.3 * vn(p * 2.0)), b = vor(p * 6.5);
  vec3 c = mix(vec3(0.60, 0.22, 0.24), vec3(0.88, 0.58, 0.56), 0.6 * fbm(p * 0.8) + 0.4 * b.z);
  float hole = smoothstep(0.34, 0.12, b.x);
  c = mix(c, vec3(0.30, 0.04, 0.06), hole * 0.75);
  c = mix(vec3(0.42, 0.16, 0.20), c, 0.45 + 0.55 * smoothstep(0.0, 0.07, a.y));
  c = mix(c, vec3(0.16, 0.12, 0.14), smoothstep(0.72, 0.84, vn(p * 3.2 + 5.0)) * 0.5);
  T t = T(c, 0.05 * smoothstep(0.0, 0.2, a.y) - 0.09 * hole);
  vec3 v = vor(p * 0.42 + 6.0); float d = (v.x - 0.09 - 0.10 * v.z) / 0.42;   // airways ringed in cartilage
  lay(t, T(vec3(0.90, 0.84, 0.78), 0.10), d, 0.06);
  lay(t, T(vec3(0.72, 0.28, 0.28), 0.02), d + 0.10, 0.0);
  lay(t, T(vec3(0.08, 0.01, 0.015), -0.2), d + 0.18, -0.1);
  return t;
}
T kidneyX(vec2 p, vec2 c, vec2 r) {
  vec2 q = (p - c) / r; float l = length(q), an = atan(q.y, q.x);
  float pyr = smoothstep(-0.1, 0.5, cos(an * 8.0)) * smoothstep(0.28, 0.42, l) * (1.0 - smoothstep(0.66, 0.76, l));
  float ray = vn(vec2(an * 22.0, l * 2.0));
  vec3 k = mix(vec3(0.46, 0.15, 0.11), vec3(0.60, 0.24, 0.17), ray);
  k = mix(k, mix(vec3(0.28, 0.04, 0.06), vec3(0.50, 0.10, 0.11), ray), pyr);
  k = mix(vec3(0.90, 0.78, 0.52), k, smoothstep(0.20, 0.32, l + 0.1 * vn(p * 5.0)));
  return T(k, 0.08 * pyr + 0.03 * ray);
}
T wallT(vec2 p, vec3 base) { float n = fbm(p * 3.0); return T(base * (0.75 + 0.5 * n), 0.08 * n); }
void vessel(inout T t, vec2 p, vec2 c, float r, vec3 wall) {
  float d = length(p - c) - r + 0.08 * (vn(p * 4.0) - 0.5);
  lay(t, wallT(p * 2.0, wall), d, 0.16);
  lay(t, T(vec3(0.22, 0.0, 0.01), -0.15), d + r * 0.34, -0.12);
  lay(t, T(vec3(0.36, 0.01, 0.02) * (0.7 + 0.6 * vn(p * 5.0)), -0.05), d + r * 0.62, 0.08);   // clot
}
// brain surface / grey and white matter
T brainT(vec2 p) {
  float n = vn(p * 0.36 + 2.0) + 0.30 * vn(p * 0.8 + 6.0), g = abs(sin(n * 13.0)), fold = smoothstep(0.02, 0.5, g);
  vec3 c = mix(vec3(0.46, 0.14, 0.17), mix(vec3(0.82, 0.54, 0.52), vec3(0.93, 0.74, 0.68), vn(p * 2.4)), fold);
  c = mix(c, vec3(0.54, 0.04, 0.08), vein(fbm(p * 1.1 + 7.0), 0.07) * 0.8);
  return T(c, 0.42 * pow(g, 0.55));
}
// blood lying over everything, thickest in the low spots
void bloody(inout T t, vec2 p, float amt) {
  float n = fbm(p * 0.55 + 31.0 + uSeed) + 0.25 * fbm(p * 2.2) - 0.35 * t.h;
  float m = smoothstep(0.66 - amt * 0.3, 0.92 - amt * 0.3, n);
  t.c = mix(t.c, vec3(0.34, 0.008, 0.015), m * 0.82);
  t.h = mix(t.h, t.h * 0.5 + 0.06, m * 0.7);
}
`;

// Each recipe fills in the surface at a point in the picture (uv) and how solid it is.
const RECIPES = {
  // Looking down on a body cut at the waist. Top of the picture is the belly.
  waist: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  vec2 p = (uv - 0.5) * uSize;
  float k = pow(pow(abs(p.x) / 20.0, 3.2) + pow(abs(p.y) / 10.5, 3.2), 1.0 / 3.2);
  float edge = (k - 1.0) * length(p) / max(k, 0.01);
  alpha = edge < 0.0 ? 1.0 : 0.0;
  float w = 0.35 * (fbm(p * 0.8) - 0.5), d = edge + w;
  t = skinT(p);
  lay(t, fatT(p), d + 0.35, 0.05);
  lay(t, muscleX(p), d + 1.35 + w, 0.10);
  lay(t, cavity(p), d + 2.75 + w, -0.25);
  float b = 0.5 * (fbm(p * 1.1 + 4.0) - 0.5);
  for (int i = 0; i < 2; i++) {
    float s = i == 0 ? -1.0 : 1.0;
    lay(t, muscleX(p * 1.15 + s * 9.0), ell(p, vec2(5.0 * s, -6.3), vec2(3.4, 1.9)) + b, 0.18);
    vec2 kc = vec2(9.2 * s, -3.4), kr = vec2(2.7, 1.9);
    lay(t, fatT(p + 5.0), ell(p, kc, kr + 0.6) + b, 0.12);
    lay(t, kidneyX(p, kc, kr), ell(p, kc, kr) + b * 0.3, 0.14);
  }
  lay(t, bowel(p), ell(p, vec2(0.5, 2.0), vec2(11.5, 5.0)) + b * 2.0, 0.45);
  lay(t, liverX(p), ell(p, vec2(-9.6, 1.8), vec2(5.8, 4.2)) + b, 0.30);
  float st = ell(p, vec2(9.8, 2.2), vec2(4.2, 3.3)) + b;
  lay(t, wallT(p, vec3(0.80, 0.42, 0.40)), st, 0.30);
  float rug = sin(atan(p.y - 2.2, p.x - 9.8) * 13.0 + 3.0 * vn(p));
  lay(t, T(mix(vec3(0.48, 0.13, 0.13), vec3(0.82, 0.44, 0.38), 0.5 + 0.5 * rug), 0.14 * rug), st + 0.55, -0.1);
  lay(t, T(vec3(0.20, 0.07, 0.02), -0.3), st + 1.75 + 0.25 * rug, -0.1);
  gutCut(t, p, vec2(-2.2, 3.4), 1.35); gutCut(t, p, vec2(3.0, 1.2), 1.25); gutCut(t, p, vec2(1.2, 4.9), 1.15);
  vessel(t, p, vec2(1.35, -1.75), 0.95, vec3(0.86, 0.50, 0.42));
  vessel(t, p, vec2(-1.35, -1.75), 1.0, vec3(0.46, 0.30, 0.42));
  lay(t, boneT(p), min(min(ell(p, vec2(0.0, -6.5), vec2(1.7, 1.5)), seg(p, vec2(0.0, -7.2), vec2(0.0, -8.7)) - 0.42), seg(p, vec2(-3.4, -6.9), vec2(3.4, -6.9)) - 0.34), 0.16);
  float ve = ell(p, vec2(0.0, -4.3), vec2(2.5, 1.95)) + b * 0.25;
  lay(t, boneT(p), ve, 0.22);
  lay(t, sponge(p), ve + 0.28, 0.0);
  lay(t, T(vec3(0.90, 0.80, 0.62), 0.0), ell(p, vec2(0.0, -6.75), vec2(0.95, 0.75)), -0.05);
  lay(t, T(vec3(0.94, 0.87, 0.74), 0.05), ell(p, vec2(0.0, -6.75), vec2(0.62, 0.5)), 0.1);
  float horn = min(seg(p, vec2(-0.25, -6.5), vec2(-0.25, -7.0)), seg(p, vec2(0.25, -6.5), vec2(0.25, -7.0))) - 0.09;
  lay(t, T(vec3(0.66, 0.48, 0.44), 0.1), min(horn, seg(p, vec2(-0.25, -6.75), vec2(0.25, -6.75)) - 0.07), 0.0);
  bloody(t, p, 0.30);
}`,

  // A body cut from crown to crotch, seen from the side. Left is the back. uLevel 1 = heart still there.
  side: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  vec2 p = (uv - 0.5) * uSize;
  float u = (p.y + 30.0) / 60.0, dep = 10.5;
  if (u > 0.82) { float a = (u - 0.82) / 0.18; dep *= 0.6 + 0.4 * sqrt(max(0.0, 1.0 - a * a)); }
  if (u < 0.3) dep *= 1.0 + 0.12 * (1.0 - u / 0.3);
  float edge = abs(p.x) - dep;
  alpha = edge < 0.0 ? 1.0 : 0.0;
  float w = 0.35 * (fbm(p * 0.8) - 0.5), d = edge + w, b = 0.6 * (fbm(p * 0.9 + 4.0) - 0.5);
  t = skinT(p);
  lay(t, fatT(p), d + 0.3, 0.05);
  lay(t, muscleL(p), d + 0.3 + mix(1.1, 0.6, smoothstep(0.35, 0.6, u)) + w, 0.08);
  lay(t, cavity(p), max(d + 2.1, abs(p.y) - 28.0) + w, -0.25);
  // breastbone, and the ribs cut end-on
  lay(t, boneT(p), box(p, vec2(8.1, 16.0), vec2(0.5, 8.0), 0.35), 0.15);
  lay(t, sponge(p), box(p, vec2(8.1, 16.0), vec2(0.28, 7.8), 0.2), 0.0);
  // lung, heart and the sheet of muscle under them
  lay(t, lungX(p), ell(p, vec2(1.1, 16.3), vec2(5.6, 10.3)) + b, 0.35);
  float he = ell(p, vec2(3.4, 12.4), vec2(3.2, 4.1)) + b * 0.6;
  if (uLevel > 0.5) {
    lay(t, fatT(p + 3.0), he - 0.15, 0.25);
    lay(t, muscleX(p * 1.4), he + 0.2, 0.30);
    for (int i = 0; i < 2; i++) {   // the two chambers, ridged inside, with valve strings
      vec2 c = i == 0 ? vec2(2.5, 12.0) : vec2(4.7, 13.2);
      float an = atan(p.y - c.y, p.x - c.x), rid = 0.14 * sin(an * 13.0) + 0.08 * sin(an * 29.0);
      float ch = ell(p, c, i == 0 ? vec2(0.95, 2.3) : vec2(0.65, 1.7)) + rid;
      lay(t, T(vec3(0.15, 0.0, 0.01), -0.3), ch, -0.25);
      lay(t, T(vec3(0.90, 0.76, 0.66), 0.1), max(ch, abs(fract((p.x + 0.16 * p.y) * 2.6) - 0.5) / 2.6 - 0.035), 0.0);
    }
    vessel(t, p, vec2(2.6, 17.1), 1.15, vec3(0.88, 0.52, 0.44));
    vessel(t, p, vec2(4.7, 16.8), 0.85, vec3(0.54, 0.34, 0.46));
  } else {
    lay(t, T(vec3(0.46, 0.05, 0.06) * (0.6 + 0.6 * fbm(p * 2.0)), 0.0), he - 0.3 + b, -0.2);
    lay(t, T(vec3(0.07, 0.0, 0.005), -0.6), he + 0.5 + b, -0.5);
    vessel(t, p, vec2(2.6, 16.2), 0.95, vec3(0.88, 0.52, 0.44));
  }
  float dy = p.y - 3.6 + 0.05 * (p.x - 1.0) * (p.x - 1.0);
  lay(t, muscleX(p * 2.0), max(abs(dy) - 0.35, abs(p.x) - 8.4), 0.15);
  lay(t, bowel(p), ell(p, vec2(1.8, -14.0), vec2(6.6, 8.6)) + b * 1.5, 0.45);
  gutCut(t, p, vec2(2.2, -11.0), 1.3); gutCut(t, p, vec2(4.4, -15.4), 1.2); gutCut(t, p, vec2(0.2, -17.6), 1.35);
  lay(t, liverX(p), ell(p, vec2(1.8, -0.6), vec2(6.0, 3.5)) + b, 0.30);
  float st = ell(p, vec2(3.4, -6.0), vec2(4.1, 2.5)) + b;
  lay(t, wallT(p, vec3(0.80, 0.42, 0.40)), st, 0.30);
  float rug = sin(atan(p.y + 6.0, p.x - 3.4) * 13.0 + 3.0 * vn(p));
  lay(t, T(mix(vec3(0.48, 0.13, 0.13), vec3(0.82, 0.44, 0.38), 0.5 + 0.5 * rug), 0.14 * rug), st + 0.5, -0.1);
  lay(t, T(vec3(0.20, 0.07, 0.02), -0.3), st + 1.4 + 0.2 * rug, -0.1);
  float bl = ell(p, vec2(4.2, -24.4), vec2(2.3, 1.7)) + b * 0.4;
  lay(t, wallT(p, vec3(0.84, 0.56, 0.48)), bl, 0.25);
  lay(t, T(vec3(0.42, 0.27, 0.07), -0.2), bl + 0.42, -0.15);
  float pb = min(ell(p, vec2(7.0, -26.4), vec2(1.8, 1.2)), ell(p, vec2(-5.0, -26.2), vec2(2.2, 2.4))) + b * 0.3;
  lay(t, boneT(p), pb, 0.2); lay(t, sponge(p), pb + 0.3, 0.0);
  vessel(t, vec2(p.x * 1.0, 0.0), vec2(-2.4 + 0.3 * sin(p.y * 0.2), 0.0), p.y > -20.0 && p.y < 14.0 ? 0.6 : 0.001, vec3(0.84, 0.46, 0.40));   // aorta, sliced lengthways
  // the spine, gently curved: blocks of spongy bone, discs between, the cord behind
  vec2 s = vec2(p.x + 5.2 - 0.9 * sin(p.y * 0.105 + 0.4), p.y);
  float span = abs(s.y - 2.0) - 27.0, cell = fract(s.y / 3.3) * 3.3 - 1.65;
  float disc = max(abs(s.x) - 1.5, span);
  float ring = abs(sin(s.x * 5.0));
  lay(t, T(mix(vec3(0.62, 0.66, 0.66), vec3(0.86, 0.88, 0.84), ring), 0.03 * ring), disc, 0.15);
  float vb = max(box(vec2(s.x, cell), vec2(0.0), vec2(1.5 - 0.12 * (1.0 - abs(cell)), 1.28), 0.3), span);
  lay(t, boneT(p), vb, 0.2); lay(t, sponge(p), vb + 0.24, 0.0);
  lay(t, T(vec3(0.60, 0.30, 0.24), -0.1), max(abs(s.x + 2.15) - 0.6, span), -0.15);
  lay(t, T(mix(vec3(0.86, 0.76, 0.58), vec3(0.97, 0.91, 0.78), vn(vec2(s.x * 16.0, s.y * 0.8))), 0.0), max(abs(s.x + 2.15) - 0.36, span), 0.18);
  float sp = max(box(vec2(s.x + 3.5, cell + 0.35 * (s.x + 3.5)), vec2(0.0), vec2(0.85, 0.62), 0.3), span);
  lay(t, boneT(p), sp, 0.2); lay(t, sponge(p), sp + 0.22, 0.0);
  bloody(t, p, 0.30);
}`,

  // A head cut down the middle. Left is the back, right is the face.
  brain: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  vec2 p = (uv - 0.5) * uSize;
  float edge = length(p) - 11.3, b = 0.35 * (fbm(p * 1.2) - 0.5);
  alpha = 1.0;
  t = skinT(p);
  lay(t, fatT(p * 1.4), edge + 0.22 + b * 0.3, 0.04);
  lay(t, muscleX(p * 1.5), edge + 0.55 + b * 0.4, 0.06);
  float sk = ell(p, vec2(-0.4, 1.6), vec2(10.1, 8.7));
  lay(t, boneT(p), sk + b * 0.3, 0.16);
  lay(t, sponge(p * 1.6), max(sk + 0.28, -(sk + 0.78)), 0.0);
  lay(t, T(vec3(0.74, 0.40, 0.38), 0.0), sk + 1.08, -0.1);   // the membrane round the brain
  float br = ell(p, vec2(-0.4, 2.5), vec2(8.7, 6.4)) + b * 0.8;
  lay(t, T(vec3(0.22, 0.02, 0.03), -0.3), sk + 1.28, -0.1);
  lay(t, brainT(p), br, 0.35);
  // white matter arch over the ventricle, then the core
  vec2 q = (p - vec2(-0.3, 0.6)) / vec2(1.25, 1.0); float l = length(q);
  float arch = max(abs(l - 3.3) - 0.42, -q.y - 0.2);
  lay(t, T(mix(vec3(0.86, 0.76, 0.66), vec3(0.96, 0.90, 0.82), vn(vec2(atan(q.y, q.x) * 20.0, l))), 0.1), arch, 0.12);
  lay(t, T(vec3(0.16, 0.02, 0.03), -0.3), max(abs(l - 2.55) - 0.3, -q.y + 0.1), -0.25);
  lay(t, T(mix(vec3(0.74, 0.50, 0.46), vec3(0.88, 0.68, 0.60), fbm(p * 2.0)), 0.1), ell(p, vec2(-0.4, 0.3), vec2(2.4, 1.6)) + b, 0.2);
  // brain stem and the cerebellum with its branching white tree
  float stem = min(seg(p, vec2(-0.9, -1.2), vec2(-2.4, -5.0)) - 1.05, seg(p, vec2(-2.4, -5.0), vec2(-2.7, -11.0)) - 0.62);
  stem = min(stem, ell(p, vec2(-0.9, -2.8), vec2(1.7, 1.6)));
  lay(t, T(mix(vec3(0.80, 0.64, 0.54), vec3(0.94, 0.86, 0.74), vn(vec2(p.x * 8.0, p.y))), 0.1), stem, 0.2);
  vec2 cq = p - vec2(-5.4, -3.6); float ca = atan(cq.y, cq.x - 2.0), cl = length(cq - vec2(2.0, 0.0));
  float ce = ell(p, vec2(-5.4, -3.6), vec2(3.0, 2.3)) + b * 0.4, leaf = abs(sin(cl * 7.0 + 1.5 * sin(ca * 6.0)));
  T cb = T(mix(vec3(0.52, 0.22, 0.23), vec3(0.84, 0.58, 0.52), leaf), 0.10 * leaf);
  float tree = smoothstep(0.78, 0.97, abs(cos(ca * 4.5))) * smoothstep(4.6, 1.0, cl);
  cb.c = mix(cb.c, vec3(0.95, 0.88, 0.78), tree); lay(t, cb, ce, 0.25);
  // nose passages, mouth, tongue, teeth, jaw
  float na = ell(p, vec2(7.0, -3.2), vec2(3.0, 1.7)) + b;
  lay(t, T(vec3(0.15, 0.01, 0.02), -0.4), na, -0.3);
  for (int i = 0; i < 3; i++) {
    float y = -2.2 - float(i) * 0.95;
    lay(t, wallT(p * 2.0, vec3(0.82, 0.36, 0.36)), max(seg(p, vec2(5.3, y), vec2(8.6, y - 0.25)) - 0.27, na), 0.2);
  }
  lay(t, T(vec3(0.13, 0.01, 0.015), -0.4), ell(p, vec2(4.6, -6.7), vec2(4.6, 1.9)) + b * 0.5, -0.3);
  lay(t, boneT(p), seg(p, vec2(2.8, -5.05), vec2(8.4, -5.05)) - 0.26, 0.15);
  lay(t, muscleL(p.yx * 1.6), ell(p, vec2(3.9, -7.4), vec2(3.7, 1.35)) + b * 0.5, 0.35);
  float jaw = ell(p, vec2(7.0, -8.4), vec2(0.85, 1.05));
  lay(t, boneT(p), jaw, 0.2); lay(t, sponge(p * 1.4), jaw + 0.25, 0.0);
  float teeth = min(box(p, vec2(8.3, -5.75), vec2(0.28, 0.62), 0.2), box(p, vec2(7.9, -7.1), vec2(0.27, 0.6), 0.2));
  lay(t, T(vec3(0.95, 0.90, 0.78), 0.2), teeth, 0.2);
  bloody(t, p, 0.22);
}`,

  // Skin that's been struck rather than cut: a few short ragged splits where it
  // burst, and a scraped patch round them. uLevel 2 = through cloth: a frayed
  // hole, with bruised, split skin showing in it.
  tear: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  vec2 p = (uv - 0.5) * 2.0; float l = length(p); vec2 dir = p / max(l, 0.001);
  float n = fbm(p * 2.4 + uSeed), m = vn(p * 9.0 + uSeed * 2.0);
  // the splits, spreading from near the middle, each one tapering and wandering
  float d = 1.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i), a = uSeed * 2.3 + fi * 1.75 + 0.7 * h21(vec2(fi, uSeed)), len = 0.20 + 0.36 * h21(vec2(uSeed, fi + 3.0));
    vec2 q = vec2(cos(a) * p.x + sin(a) * p.y, -sin(a) * p.x + cos(a) * p.y);
    q.y += 0.09 * (vn(vec2(q.x * 6.0 + fi * 9.0, uSeed)) - 0.5);
    float k = clamp(q.x / len, 0.0, 1.0), wide = 0.062 * (1.0 - k) * (0.55 + 0.9 * vn(vec2(q.x * 11.0, fi + uSeed)));
    d = min(d, max(abs(q.y) - wide, max(-q.x - 0.03, q.x - len)));
  }
  d += 0.014 * (m - 0.5);
  float a2 = uSeed * 1.9; vec2 g = vec2(cos(a2) * p.x + sin(a2) * p.y, -sin(a2) * p.x + cos(a2) * p.y);
  float graze = smoothstep(0.50, 0.74, 0.6 * vn(g * vec2(5.0, 34.0) + uSeed) + 0.4 * vn(g * vec2(14.0, 60.0))) * smoothstep(0.86, 0.30, l + 0.3 * (n - 0.5));
  vec3 bruised = mix(vec3(0.46, 0.20, 0.27), vec3(0.25, 0.10, 0.23), smoothstep(0.35, 0.7, n));
  if (uLevel < 1.5) {
    t = T(mix(vec3(0.50, 0.10, 0.09), vec3(0.32, 0.03, 0.04), m), 0.02 * m);
    alpha = max(graze * 0.62, 0.75 * smoothstep(0.10, 0.0, d));
  } else {
    float hole = l - 0.62 - 0.75 * (fbm(dir * 1.7 + uSeed) - 0.5) - 0.07 * (vn(p * 13.0 + uSeed) - 0.5);
    float thread = 0.07 * smoothstep(0.66, 0.8, vn(vec2(p.x * 30.0, p.y * 7.0) + uSeed)) + 0.07 * smoothstep(0.66, 0.8, vn(vec2(p.x * 7.0, p.y * 30.0) - uSeed));
    alpha = below(hole, 0.02);
    t = T(mix(vec3(0.74, 0.50, 0.40), bruised, smoothstep(0.62, 0.15, l + 0.35 * (n - 0.5))), 0.0);
    t.c = mix(t.c, vec3(0.46, 0.07, 0.07), graze * 0.7);
    t.c *= 1.0 - 0.75 * smoothstep(-0.16, -0.01, hole + thread);   // the cloth's shadow, and its loose threads
  }
  float in1 = below(d, 0.012);
  alpha = max(alpha, in1);
  t.c = mix(t.c, mix(vec3(0.74, 0.34, 0.30), vec3(0.55, 0.10, 0.10), m), in1); t.h = mix(t.h, 0.10, in1);       // raised pink lips
  float in2 = below(d + 0.016, 0.010);
  t.c = mix(t.c, mix(vec3(0.36, 0.02, 0.025), vec3(0.13, 0.002, 0.006), smoothstep(0.0, 0.03, -d - 0.016)), in2); t.h = mix(t.h, -0.25, in2);
  alpha *= smoothstep(1.0, 0.9, l);
}`,

  // the underside of skin that's been pulled off: wet, yellow with fat, with torn
  // threads and little vessels
  underskin: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  alpha = 1.0; vec2 p = uv * uSize;
  T f = fatT(p * 1.2); t = T(mix(vec3(0.62, 0.30, 0.26), vec3(0.80, 0.50, 0.43), fbm(p * 1.1)), 0.05 * fbm(p * 4.0));
  float m = smoothstep(0.36, 0.56, fbm(p * 0.8 + 3.0));
  t.c = mix(t.c, f.c * 0.92, m); t.h = mix(t.h, f.h, m);
  t.c = mix(t.c, vec3(0.50, 0.03, 0.05), vein(fbm(p * 0.9 + 7.0), 0.06) * 0.9);
  t.c = mix(t.c, vec3(0.92, 0.80, 0.74), smoothstep(0.80, 0.90, vn(vec2(p.x * 1.2, p.y * 9.0))) * 0.5);
  bloody(t, p, 0.42);
}`,

  // living bone, scraped and bloody
  rawbone: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  alpha = 1.0;
  vec2 p = uv * uSize; t = boneT(p);
  t.c = mix(t.c, vec3(0.50, 0.10, 0.08), smoothstep(0.45, 0.75, fbm(p * vec2(1.6, 0.8) + uSeed)) * 0.7);
  bloody(t, p, 0.3);
}`,

  // The raw end of a limb. uLevel 1 = one bone, 2 = two bones, 3 = a neck. Drawn in a circle of radius 5.
  stump: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  alpha = 1.0;
  vec2 p = (uv - 0.5) * uSize; float l = length(p), an = atan(p.y, p.x);
  vec2 dir = p / max(l, 0.01);
  float w = 0.9 * (fbm(dir * 2.6 + uSeed) - 0.5) + 0.4 * (vn(dir * 9.0) - 0.5);
  t = T(mix(vec3(0.34, 0.015, 0.02), vec3(0.62, 0.22, 0.18), fbm(p * 1.4)), 0.15 * fbm(p * 3.0));   // torn edge
  lay(t, fatT(p), l - 4.45 + w * 0.5, 0.12);
  lay(t, muscleX(p * 1.1), l - 3.85 + w, 0.22);
  // sheets of white connective tissue between the muscle groups
  float split = abs(sin(an * 2.0 + 0.5 * vn(p) + uSeed)) * l;
  lay(t, T(vec3(0.86, 0.68, 0.60), 0.0), max(split - 0.10, max(l - 3.5, 1.3 - l)), -0.05);
  if (uLevel < 2.5) {
    for (int i = 0; i < 2; i++) {
      vec2 c = uLevel < 1.5 ? vec2(0.0) : (i == 0 ? vec2(-1.35, 0.0) : vec2(1.45, 0.3));
      if (uLevel < 1.5 && i == 1) break;
      float r = uLevel < 1.5 ? 1.3 : 0.95 - 0.15 * float(i), bd = length(p - c) - r + 0.12 * (vn(p * 5.0) - 0.5);
      lay(t, boneT(p), bd, 0.25);
      lay(t, sponge(p * 1.3), bd + r * 0.34, -0.1);
      lay(t, marrow(p), bd + r * 0.56, -0.12);
    }
    vessel(t, p, vec2(0.3, 2.35), 0.36, vec3(0.88, 0.48, 0.40));
    vessel(t, p, vec2(-0.6, 2.45), 0.38, vec3(0.50, 0.34, 0.46));
    lay(t, T(vec3(0.95, 0.88, 0.66) * (0.8 + 0.2 * vor(p * 9.0).z), 0.1), length(p - vec2(1.15, 2.1)) - 0.3, 0.2);   // nerve
  } else {
    float ve = ell(p, vec2(0.0, -0.9), vec2(1.35, 1.0));
    lay(t, boneT(p), min(ve, seg(p, vec2(0.0, -2.2), vec2(0.0, -3.3)) - 0.3), 0.25);
    lay(t, boneT(p), ell(p, vec2(0.0, -2.2), vec2(1.2, 0.75)), 0.2);
    lay(t, sponge(p * 1.3), ve + 0.24, -0.05);
    lay(t, T(vec3(0.95, 0.88, 0.74), 0.1), ell(p, vec2(0.0, -2.2), vec2(0.6, 0.4)), 0.15);
    float tr = length(p - vec2(0.0, 1.9)) - 1.05;   // windpipe
    lay(t, T(vec3(0.88, 0.86, 0.80), 0.1), tr, 0.25);
    lay(t, T(vec3(0.74, 0.26, 0.26), 0.0), tr + 0.24, -0.1);
    lay(t, T(vec3(0.06, 0.0, 0.005), -0.6), tr + 0.38, -0.4);
    lay(t, wallT(p, vec3(0.72, 0.32, 0.30)), ell(p, vec2(0.0, 0.5), vec2(0.85, 0.32)), 0.15);   // gullet
    lay(t, T(vec3(0.12, 0.0, 0.01), -0.2), ell(p, vec2(0.0, 0.5), vec2(0.5, 0.09)), -0.1);
    for (int i = 0; i < 2; i++) {
      float s = i == 0 ? -1.0 : 1.0;
      vessel(t, p, vec2(1.95 * s, 0.75), 0.42, vec3(0.88, 0.48, 0.40));
      vessel(t, p, vec2(2.7 * s, 1.1), 0.5, vec3(0.50, 0.34, 0.46));
    }
  }
  bloody(t, p, 0.36);
}`,

  // Bullet wounds, 2 units across. uLevel 1 = through the skin, 2 = into muscle, 3 = to the bone, 4 = chest torn open.
  wound: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  vec2 p = (uv - 0.5) * 2.0; float l = length(p); vec2 dir = p / max(l, 0.001), m = p * 4.0 + uSeed * 3.0;
  float tear = 0.34 * (fbm(dir * 2.2 + uSeed) - 0.5) + 0.16 * (vn(dir * 8.0 + uSeed) - 0.5);
  float d = l - 0.72 + tear;
  float smear = smoothstep(1.0, 0.72, l + 0.25 * (vn(p * 7.0 + uSeed) - 0.5));
  alpha = max(below(d, 0.03), smear * 0.75) * smoothstep(1.0, 0.93, l);
  t = T(vec3(0.36, 0.01, 0.015), 0.0);
  float lip = exp(-abs(d + 0.05) * 14.0);
  t.h = 0.14 * lip;
  vec3 sk = mix(vec3(0.46, 0.07, 0.06), vec3(0.82, 0.48, 0.40), fbm(p * 9.0 + uSeed));
  T s0 = T(sk, t.h); t.c = mix(t.c, s0.c, below(d, 0.03));
  if (uLevel > 1.5) { T f = fatT(m); f.h = f.h * 0.5; t.c = mix(t.c, f.c * 0.9, below(d + 0.10, 0.02)); t.h = mix(t.h, f.h, below(d + 0.10, 0.02)); }
  float rim = uLevel > 1.5 ? 0.19 : 0.11, in0 = d + rim + 0.06 * vn(p * 10.0);
  T mu = muscleL(m); float bowl = smoothstep(0.0, 0.5, -in0);
  mu.h = mu.h * 0.6 - 0.34 * bowl; mu.c *= 1.0 - 0.35 * bowl;
  t.c *= 1.0 - 0.45 * exp(-max(in0, 0.0) * 22.0);
  float mm = below(in0, 0.025); t.c = mix(t.c, mu.c, mm); t.h = mix(t.h, mu.h, mm);
  if (uLevel < 2.5) {
    float r = uLevel < 1.5 ? 0.24 : 0.28, hd = l - r + 0.6 * tear;
    float hm = below(hd, 0.07); t.c = mix(t.c, vec3(0.055, 0.0, 0.004), hm); t.h = mix(t.h, -0.75, hm);
    // shreds hanging over the edge of the hole
    float shred = smoothstep(0.66, 0.8, vn(vec2(atan(p.y, p.x) * 5.0 + uSeed, l * 2.5))) * smoothstep(r * 0.4, r, l) * below(hd - 0.05, 0.05);
    t.c = mix(t.c, vec3(0.64, 0.10, 0.09), shred * 0.8); t.h += 0.3 * shred;
  } else if (uLevel < 3.5) {
    // splintered bone at the bottom of it
    vec3 v = vor(p * 4.4 + uSeed * 5.0); float bd = l - 0.36 + 0.7 * tear;
    T bn = boneT(m); bn.h = bn.h + 0.22 * (v.z - 0.5) - 0.12; float crack = 1.0 - smoothstep(0.02, 0.11, v.y);
    bn.c *= 0.75 + 0.35 * v.z; bn.c = mix(bn.c, vec3(0.22, 0.01, 0.015), crack); bn.h -= 0.25 * crack;
    if (v.z < 0.22) { bn.c = marrow(m).c * 0.5; bn.h -= 0.3; }
    t.c *= 1.0 - 0.6 * exp(-max(bd, 0.0) * 16.0);
    float bm = below(bd, 0.02); t.c = mix(t.c, bn.c, bm); t.h = mix(t.h, bn.h, bm);
  } else {
    // a hole through the ribs: snapped ends either side, dark wet cavity with lung behind
    float hd = l - 0.50 + 0.6 * tear, hm = below(hd, 0.03);
    vec3 deep = mix(vec3(0.06, 0.0, 0.005), lungX(m * 1.2).c * 0.42, smoothstep(0.05, 0.4, l));
    t.c *= 1.0 - 0.6 * exp(-max(hd, 0.0) * 14.0);
    t.c = mix(t.c, deep, hm); t.h = mix(t.h, -0.8, hm);
    float y = p.y + 0.12 * p.x * p.x, row = floor(y / 0.34 + 0.5), ry = y - row * 0.34;
    float stop = 0.16 + 0.22 * h21(vec2(row, sign(p.x) + uSeed)) + 0.07 * sin(ry * 70.0);
    float rd = max(max(abs(ry) - 0.072, stop - abs(p.x)), max(l - 0.60, abs(row) - 1.5));
    T rb = boneT(m); rb.h = 0.35 * sqrt(max(0.0, 1.0 - pow(ry / 0.075, 2.0))); rb.c *= 0.65 + rb.h;
    rb.c = mix(marrow(m).c, rb.c, smoothstep(0.0, 0.05, abs(p.x) - stop));
    float rm = below(rd, 0.012); t.c *= 1.0 - 0.5 * exp(-max(rd, 0.0) * 25.0) * hm;
    t.c = mix(t.c, rb.c, rm); t.h = mix(t.h, rb.h, rm);
  }
  float pool = smoothstep(0.56, 0.78, fbm(p * 3.0 + uSeed * 2.0));
  t.c = mix(t.c, vec3(0.32, 0.005, 0.012), pool * 0.6);
}`,

  // A throat cut from side to side, laid open: skin, a little fat, the strap muscles
  // cut through, the windpipe open in the middle and the big vessels either side.
  throat: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  vec2 p = (uv - 0.5) * uSize; float L = uSize.x * 0.5, x = p.x / (L * 0.97);
  float wid = uSize.y * 0.43 * pow(max(0.0, 1.0 - x * x), 0.6) * (0.88 + 0.24 * vn(vec2(p.x * 1.3, uSeed)));
  float y = p.y + 0.16 * (vn(vec2(p.x * 1.1, uSeed + 4.0)) - 0.5), d = abs(y) - wid + 0.07 * (vn(p * 7.0) - 0.5);
  alpha = max(below(d, 0.03), 0.75 * smoothstep(0.28, 0.0, d + 0.14 * vn(p * 5.0))) * smoothstep(1.0, 0.93, abs(p.y) / (uSize.y * 0.5)) * smoothstep(1.04, 0.96, abs(x));
  t = T(vec3(0.36, 0.01, 0.015), 0.16 * exp(-abs(d + 0.04) * 14.0));
  t.c = mix(t.c, mix(vec3(0.56, 0.12, 0.10), vec3(0.82, 0.50, 0.41), vn(p * 8.0)), below(d, 0.025));
  T f = fatT(p * 2.0); float fm = below(d + 0.09, 0.02);
  t.c = mix(t.c, f.c * 0.88, fm); t.h = mix(t.h, f.h * 0.5, fm);
  float in0 = d + 0.20, bowl = smoothstep(0.0, 1.1, -in0);
  T mu = muscleL(p * vec2(1.5, 1.2) + uSeed);
  mu.c *= 1.0 - 0.6 * bowl; mu.h = mu.h * 0.6 - 0.5 * bowl;
  float mm = below(in0, 0.03); t.c *= 1.0 - 0.45 * exp(-max(in0, 0.0) * 18.0);
  t.c = mix(t.c, mu.c, mm); t.h = mix(t.h, mu.h, mm);
  // the thick muscles at the sides of the neck, cut straight across
  for (int i = 0; i < 2; i++) {
    float s = i == 0 ? -1.0 : 1.0;
    lay(t, muscleX(p * 1.6), max(ell(p, vec2(4.9 * s, 0.0), vec2(1.15, 0.8)), in0 + 0.04), 0.2);
    vessel(t, p, vec2(2.55 * s, 0.12), 0.36, vec3(0.88, 0.48, 0.40));
    vessel(t, p, vec2(3.4 * s, -0.10), 0.40, vec3(0.50, 0.34, 0.46));
  }
  // the windpipe: a pale ring of gristle, its wet lining, and the dark inside
  float tr = ell(p, vec2(0.0, 0.05), vec2(1.25, 0.95)) + 0.07 * (vn(p * 3.0 + 2.0) - 0.5);
  lay(t, T(vec3(0.88, 0.84, 0.76) * (0.85 + 0.2 * vn(p * 5.0)), 0.1), tr, 0.26);
  lay(t, T(vec3(0.72, 0.22, 0.22), 0.0), tr + 0.24, -0.1);
  lay(t, T(vec3(0.05, 0.0, 0.004), -0.6), tr + 0.40, -0.4);
  bloody(t, p, 0.36);
}`,

  // Blood that has landed. Four pictures in one: two round splashes with ragged
  // edges and flecks, one that hit at an angle (its tail points up the picture),
  // and one running down a wall.
  spat: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  vec2 cell = floor(uv * 2.0), p = (fract(uv * 2.0) - 0.5) * 2.0; float k = cell.x + cell.y * 2.0;
  vec2 sd = vec2(k * 7.3 + 1.0, k * 3.1 + uSeed);
  float d;
  if (k < 1.5) {
    float an = atan(p.y, p.x), l = length(p); vec2 dir = p / max(l, 0.001);
    // thin spines thrown out round the rim, of all lengths
    float sp = pow(vn(dir * 6.5 + sd), 6.0) * 0.40 + 0.045 * vn(dir * 9.0 + sd);
    d = l - 0.36 - sp * (k < 0.5 ? 1.0 : 0.6) - 0.16 * (vn(dir * 1.6 + sd) - 0.5) - 0.04 * (vn(p * 6.0 + sd) - 0.5);
  } else if (k < 2.5) {
    float yy = (p.y + 0.25) / 0.5, w = 0.24 * sqrt(max(0.0, 1.0 - min(1.0, yy * yy))) ;
    float tail = 0.11 * smoothstep(0.86, -0.1, p.y) * step(-0.2, p.y);
    d = abs(p.x + 0.02 * sin(p.y * 7.0)) - max(yy < 1.0 ? w : 0.0, tail) + 0.04 * (vn(p * 8.0 + sd) - 0.5);
  } else {
    float l = length((p - vec2(0.0, 0.58)) * vec2(1.0, 1.15)) - 0.20 - 0.07 * (vn(p * 5.0 + sd) - 0.5);
    d = l;
    for (int i = 0; i < 3; i++) {
      float fi = float(i), x = (fi - 1.0) * 0.13 + 0.015 * sin(p.y * 6.0 + fi * 2.0), end = i == 1 ? -0.72 : (i == 0 ? -0.1 : -0.35);
      d = min(d, min(max(abs(p.x - x) - 0.022, max(p.y - 0.6, end - p.y)), length((p - vec2(x, end)) * vec2(1.0, 0.7)) - 0.04));
    }
  }
  // flecks thrown out round it
  if (k < 2.5) {
    vec3 v = vor(p * 7.0 + sd); float keep = step(0.76, v.z) * smoothstep(0.95, 0.75, length(p));
    if (k > 1.5) keep *= step(0.0, p.y) * smoothstep(0.42, 0.2, abs(p.x));
    d = min(d, keep > 0.5 ? (v.x - 0.10 - 0.24 * (v.z - 0.76) / 0.24) / 7.0 : 1.0);
  }
  alpha = below(d, 0.014) * smoothstep(1.0, 0.94, max(abs(p.x), abs(p.y)));
  // thin and bright at the edge, dark and thick in the middle, with a raised rim
  float deep = smoothstep(0.0, 0.20, -d);
  t = T(mix(vec3(0.60, 0.03, 0.03), vec3(0.27, 0.004, 0.010), deep * (0.75 + 0.25 * vn(p * 5.0 + sd))), 0.0);
  t.c *= 0.80 + 0.20 * smoothstep(0.0, 0.03, -d) ;
  t.h = 0.05 * smoothstep(0.0, 0.05, -d) - 0.018 * deep + 0.015 * vn(p * 9.0);
}`,

  // A long cut running up the picture. uLevel 1 = stab or slash, 2 = laid open to the ribs.
  slit: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  vec2 p = (uv - 0.5) * uSize; float L = uSize.y * 0.5, y = p.y / (L * 0.96);
  vec2 m = p * 2.0 + uSeed * 3.0;
  float wid = 0.60 * pow(max(0.0, 1.0 - y * y), 0.65) * (0.82 + 0.36 * vn(vec2(p.y * 2.2, uSeed)));
  float x = p.x + 0.10 * (vn(vec2(p.y * 1.6, uSeed + 4.0)) - 0.5), d = abs(x) - wid + 0.05 * (vn(p * 9.0) - 0.5);
  alpha = max(below(d, 0.03), 0.7 * smoothstep(0.30, 0.0, d + 0.12 * vn(p * 6.0))) * smoothstep(1.0, 0.90, abs(p.x)) * smoothstep(1.04, 0.94, abs(y));
  t = T(vec3(0.36, 0.01, 0.015), 0.16 * exp(-abs(d + 0.04) * 14.0));
  t.c = mix(t.c, mix(vec3(0.56, 0.12, 0.10), vec3(0.84, 0.52, 0.43), vn(p * 8.0)), below(d, 0.025));
  T f = fatT(m); float fm = below(d + 0.10, 0.02);
  t.c = mix(t.c, f.c * 0.92, fm); t.h = mix(t.h, f.h * 0.5, fm);
  float in0 = d + (uLevel > 1.5 ? 0.18 : 0.20);
  T mu = muscleL(vec2(p.y, p.x) * 2.4 + uSeed); float bowl = smoothstep(0.0, 0.35, -in0);
  mu.h = mu.h * 0.5 - 0.4 * bowl; mu.c *= 1.0 - 0.45 * bowl;
  float mm = below(in0, 0.02); t.c *= 1.0 - 0.4 * exp(-max(in0, 0.0) * 22.0);
  t.c = mix(t.c, mu.c, mm); t.h = mix(t.h, mu.h, mm);
  float cut = abs(x) - wid * (uLevel > 1.5 ? 0.46 : 0.26) + 0.05 * (vn(p * vec2(4.0, 9.0)) - 0.5);
  float cm = below(cut, 0.05) * smoothstep(1.0, 0.8, abs(y));
  t.c = mix(t.c, vec3(0.07, 0.0, 0.005), cm); t.h = mix(t.h, -0.8, cm);
  if (uLevel > 1.5) {
    float ry = fract(p.y * 0.9) - 0.5, stop = 0.07 + 0.12 * h21(vec2(floor(p.y * 0.9), sign(x)));
    float rd = max(max(abs(ry) / 0.9 - 0.15, stop - abs(x)), in0 + 0.04);
    T rb = boneT(m); rb.h = 0.3 * sqrt(max(0.0, 1.0 - pow(ry / 0.145, 2.0))); rb.c *= 0.7 + rb.h;
    rb.c = mix(marrow(m).c, rb.c, smoothstep(0.0, 0.05, abs(x) - stop));
    t.c = mix(t.c, rb.c, below(rd, 0.015)); t.h = mix(t.h, rb.h, below(rd, 0.015));
  }
  t.c = mix(t.c, vec3(0.32, 0.005, 0.012), smoothstep(0.56, 0.78, fbm(p * 2.4 + uSeed)) * 0.6);
}`,

  // blood soaking into cloth and running down
  stain: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  vec2 p = (uv - 0.5) * 2.0, q = p - vec2(0.0, 0.3);
  float n = fbm(p * 3.2), d = length(q) - 0.50 + 0.34 * (n - 0.5);
  for (int i = 0; i < 5; i++) {
    float f = float(i), x = -0.28 + 0.14 * f + 0.05 * sin(f * 4.0) + 0.03 * sin(p.y * 6.0 + f), e = -0.35 - 0.55 * h21(vec2(f, 3.0));
    d = min(d, seg(p, vec2(x, 0.2), vec2(x, e)) - 0.030 - 0.018 * h21(vec2(f, 8.0)));
  }
  alpha = smoothstep(0.09, -0.07, d) * (0.82 + 0.16 * vn(p * 24.0)) * smoothstep(1.0, 0.9, max(abs(p.x), abs(p.y)));
  t = T(mix(vec3(0.40, 0.012, 0.016), vec3(0.22, 0.0, 0.006), smoothstep(0.0, -0.25, d)), 0.02 * n);
}`,

  // Whole organs, wrapped round a ball. uLevel 0 liver, 1 stomach, 2 kidney, 3 heart, 4 lung, 5 torn head under the scalp
  organ: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  alpha = 1.0;
  float ph = uv.x * 2.0 * PI, th = (1.0 - uv.y) * PI;
  vec3 n = vec3(-cos(ph) * sin(th), cos(th), sin(ph) * sin(th)), p = n * uSize.y / PI;
  float f = fbm3(p * 0.8), g = fbm3(p * 2.6 + 4.0);
  float vs = max(vein(fbm3(p * 0.55 + 3.0), 0.045), 0.7 * vein(fbm3(p * 1.2 + 9.0), 0.05));
  if (uLevel < 0.5) {
    vec3 v = vor3(p * 3.2);
    t = T(mix(vec3(0.27, 0.05, 0.04), vec3(0.47, 0.14, 0.09), f) * (0.86 + 0.2 * smoothstep(0.0, 0.25, v.y)), 0.07 * f + 0.02 * smoothstep(0.0, 0.3, v.y));
    t.c = mix(t.c, vec3(0.62, 0.36, 0.28), smoothstep(0.66, 0.78, g) * 0.35);
  } else if (uLevel < 1.5) {
    float fold = sin(p.y * 3.4 + 5.0 * f);
    t = T(mix(vec3(0.66, 0.30, 0.29), vec3(0.90, 0.62, 0.54), 0.6 * g + 0.25 + 0.15 * fold), 0.07 * fold + 0.05 * g + 0.05 * vs);
    t.c = mix(t.c, vec3(0.50, 0.04, 0.08), vs * 0.85);
  } else if (uLevel < 2.5) {
    t = T(mix(vec3(0.36, 0.08, 0.07), vec3(0.56, 0.18, 0.13), g), 0.05 * f + 0.03 * vs);
    t.c = mix(t.c, vec3(0.24, 0.02, 0.05), vs * 0.6);
    float fat = smoothstep(0.50, 0.62, f + 0.28 * n.x); vec3 v = vor3(p * 3.0);
    t.c = mix(t.c, mix(vec3(0.70, 0.36, 0.18), vec3(0.94, 0.80, 0.48), smoothstep(0.0, 0.2, v.y)), fat);
    t.h += fat * (0.10 + 0.08 * smoothstep(0.0, 0.4, v.y));
  } else if (uLevel < 3.5) {
    vec3 q = p + 0.4 * vec3(f, g, f);
    float fib = vn3(vec3(q.x * 4.0 + q.y * 3.2, q.y * 1.2 - q.x, q.z * 4.0 + q.y * 3.2));
    t = T(mix(vec3(0.38, 0.035, 0.04), vec3(0.66, 0.15, 0.13), fib), 0.06 * fib);
    // fat along the grooves, with the coronary arteries running through it
    float gr = min(abs(n.y - 0.32 + 0.12 * (f - 0.5)), abs(n.x * 0.9 + n.y * 0.35 - 0.1 + 0.25 * (f - 0.5)) + step(n.z, -0.1));
    float fat = smoothstep(0.24, 0.10, gr + 0.22 * (g - 0.3)); vec3 v = vor3(p * 3.4);
    t.c = mix(t.c, mix(vec3(0.74, 0.40, 0.20), vec3(0.96, 0.84, 0.54), smoothstep(0.0, 0.22, v.y)), fat);
    t.h += fat * (0.06 + 0.08 * smoothstep(0.0, 0.4, v.y));
    float art = max(smoothstep(0.045, 0.015, gr), vs);
    t.c = mix(t.c, vec3(0.56, 0.02, 0.05), art * 0.9); t.h += 0.10 * art;
  } else if (uLevel < 4.5) {
    vec3 v = vor3(p * 1.15 + 0.3 * f), b = vor3(p * 4.0);
    t = T(mix(vec3(0.64, 0.30, 0.31), vec3(0.90, 0.65, 0.61), 0.5 * f + 0.3 * v.z + 0.2 * b.z), 0.10 * smoothstep(0.0, 0.3, v.y) + 0.03 * smoothstep(0.0, 0.3, b.y));
    t.c = mix(vec3(0.36, 0.16, 0.21), t.c, 0.35 + 0.65 * smoothstep(0.0, 0.10, v.y));
    t.c = mix(t.c, vec3(0.17, 0.13, 0.16), smoothstep(0.62, 0.76, g) * 0.6);
    t.c = mix(t.c, vec3(0.48, 0.03, 0.06), smoothstep(0.58, 0.74, fbm3(p * 0.6 + 14.0)) * 0.6);
  } else {
    vec3 q = p + f;
    float fib = vn3(vec3(q.x * 4.5, q.y * 0.8, q.z * 4.5));
    t = T(mix(vec3(0.34, 0.03, 0.035), vec3(0.64, 0.14, 0.12), fib), 0.08 * fib);
    // skull showing through, cracked
    float sk = 0.62 - f - 0.30 * smoothstep(-0.5, 0.2, n.y); vec3 v = vor3(p * 0.55 + 2.0);
    float crack = 1.0 - smoothstep(0.01, 0.05, v.y), bm = below(sk, 0.02);
    vec3 bc = mix(vec3(0.76, 0.65, 0.48), vec3(0.94, 0.88, 0.74), g);
    bc = mix(bc, vec3(0.20, 0.01, 0.015), crack);
    t.c *= 1.0 - 0.5 * exp(-max(sk, 0.0) * 18.0);
    t.c = mix(t.c, bc, bm); t.h = mix(t.h, 0.16 - 0.18 * crack + 0.02 * g, bm);
    // brain at the crown, through a broken edge of bone
    float br = 0.60 - n.y + 0.30 * (f - 0.5), gy = abs(sin(fbm3(p * 0.5 + 5.0) * 22.0)), m2 = below(br, 0.015);
    vec3 cc = mix(vec3(0.44, 0.12, 0.16), mix(vec3(0.80, 0.52, 0.50), vec3(0.93, 0.74, 0.68), g), smoothstep(0.02, 0.5, gy));
    cc = mix(cc, vec3(0.54, 0.03, 0.07), vs * 0.8);
    t.c *= 1.0 - 0.6 * exp(-max(br, 0.0) * 30.0);
    t.c = mix(t.c, cc, m2); t.h = mix(t.h, -0.2 + 0.40 * pow(gy, 0.55), m2);
  }
  t.c = mix(t.c, vec3(0.36, 0.008, 0.015), smoothstep(0.56, 0.74, fbm3(p * 0.7 + 21.0 + uSeed)) * 0.65);
}`,

  // A head, wrapped like the faces are (256 x 128 layout, face centred on x = 64).
  // uLevel 0 = burned to a crust, 1 = bare scorched skull.
  burnhead: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  alpha = 1.0;
  float ph = uv.x * 2.0 * PI, th = (1.0 - uv.y) * PI;
  vec3 n = vec3(-cos(ph) * sin(th), cos(th), sin(ph) * sin(th)), p = n * 11.5;
  vec2 q = vec2(uv.x * 256.0 - 64.0, (1.0 - uv.y) * 128.0);   // x from the middle of the face, y down
  float f = fbm3(p * 0.55), g = fbm3(p * 2.2 + 4.0), side = abs(q.x);
  float wob = 2.2 * (vn3(p * 1.6) - 0.5);
  if (uLevel < 0.5) {
    vec3 v = vor3(p * 0.85 + 0.5 * g), v2 = vor3(p * 2.6);
    float fib = vn3(vec3(p.x * 5.0, p.y * 1.0 + g, p.z * 5.0));
    vec3 flesh = mix(vec3(0.16, 0.025, 0.02), vec3(0.50, 0.13, 0.085), fib);
    vec3 crust = mix(vec3(0.05, 0.04, 0.035), vec3(0.27, 0.19, 0.145), g * 0.7 + 0.3 * v2.z);
    crust = mix(crust, vec3(0.46, 0.43, 0.40), smoothstep(0.66, 0.82, fbm3(p * 1.3 + 30.0)) * 0.5);   // ash
    float crack = (1.0 - smoothstep(0.01, 0.07, v.y)) * smoothstep(0.35, 0.6, f), open = 0.9 * smoothstep(0.60, 0.67, fbm3(p * vec3(0.8, 0.45, 0.8) + 40.0));
    t = T(crust * (0.7 + 0.3 * smoothstep(0.0, 0.2, v2.y)), 0.20 * smoothstep(0.0, 0.4, v.y) + 0.06 * smoothstep(0.0, 0.3, v2.y));
    t.c = mix(t.c, flesh, max(crack, open)); t.h = mix(t.h, 0.04 * fib - 0.05, max(crack, open));
    // bone showing on the brow and cheeks
    float bone = min(length((q - vec2(9.0, 35.0)) / vec2(9.0, 4.5)), length((q - vec2(-28.0, 72.0)) / vec2(5.0, 3.0))) - 0.75 + 2.2 * (g - 0.5) + wob * 0.2;
    t.c *= 1.0 - 0.5 * exp(-max(bone, 0.0) * 6.0);
    t.c = mix(t.c, mix(vec3(0.20, 0.13, 0.085), vec3(0.58, 0.46, 0.31), g), below(bone, 0.12)); t.h = mix(t.h, -0.06, below(bone, 0.05));
    // lidless eyes, cooked white, deep in their sockets
    vec2 e = vec2(side - 15.5, q.y - 58.0); float so = length(e / vec2(9.5, 7.5)) - 1.0 + wob * 0.16, ey = length(e / vec2(1.0, 0.8)) - 4.4 + wob * 0.35;
    t.c = mix(t.c, vec3(0.09, 0.015, 0.012), below(so, 0.12)); t.h = mix(t.h, -0.6, below(so, 0.15));
    vec3 ec = mix(vec3(0.50, 0.44, 0.36), vec3(0.34, 0.31, 0.29), 1.0 - smoothstep(1.2, 2.4, length(e - vec2(0.0, 0.5))));
    ec *= 0.55 + 0.45 * (1.0 - smoothstep(1.5, 4.2, length(e)));
    ec = mix(ec, vec3(0.46, 0.05, 0.04), vein(vn3(p * 3.4), 0.22) * 0.7);
    t.c = mix(t.c, ec, below(ey, 0.5)); t.h = mix(t.h, -0.35 + 0.35 * sqrt(max(0.0, 1.0 - dot(e, e) / 32.0)), below(ey, 0.5));
    float no = min(length((vec2(side - 2.6, q.y - 76.0)) / vec2(2.1, 5.0)), length((q - vec2(0.0, 80.0)) / vec2(4.0, 2.5))) - 1.0;
    t.c = mix(t.c, vec3(0.05, 0.006, 0.006), below(no, 0.15)); t.h = mix(t.h, -0.5, below(no, 0.2));
    // lips burned back off the teeth
    float m0 = length((q - vec2(0.0, 91.0)) / vec2(17.0, 9.0)) - 1.0 + wob * 0.16;
    t.c = mix(t.c, flesh * 0.55, below(m0, 0.08)); t.h = mix(t.h, -0.2, below(m0, 0.12));
  } else {
    vec3 c = mix(vec3(0.60, 0.49, 0.33), vec3(0.90, 0.82, 0.64), 0.6 * f + 0.4 * g);
    c = mix(c, vec3(0.13, 0.09, 0.065), smoothstep(0.42, 0.68, f + 0.22 * (g - 0.5)) * 0.85);   // soot
    float sut = abs(q.y - 24.0 + 2.6 * sin(q.x * 1.3) + 1.5 * sin(q.x * 3.1)) - 0.45, crk = 1.0 - smoothstep(0.004, 0.03, vor3(p * 0.28 + 0.14 * g).y);
    float line = max(below(sut, 0.35), crk * 0.8);
    c = mix(c, vec3(0.10, 0.06, 0.04), line);
    t = T(c, 0.05 * g - 0.12 * line);
    // scraps of burned flesh still stuck to it
    float meat = smoothstep(0.60, 0.68, fbm3(p * 0.75 + 17.0));
    t.c = mix(t.c, mix(vec3(0.07, 0.03, 0.025), vec3(0.34, 0.07, 0.05), vn3(p * 4.0)), meat); t.h += 0.12 * meat;
    float so = length(vec2(side - 16.0, q.y - 58.0) / vec2(11.0, 9.5)) - 1.0 + wob * 0.05;
    t.c *= 1.0 - 0.6 * exp(-max(so, 0.0) * 7.0);
    t.c = mix(t.c, vec3(0.035, 0.02, 0.016), below(so, 0.14)); t.h = mix(t.h, -0.5, below(so, 0.15));
    float no = max(length(vec2(side * 1.0, q.y - 73.0) / vec2(5.6, 8.5)) - 1.0, side * 0.13 - (q.y - 63.0) * 0.07);
    t.c = mix(t.c, vec3(0.035, 0.02, 0.016), below(no, 0.1)); t.h = mix(t.h, -0.4, below(no, 0.12));
    float m0 = length((q - vec2(0.0, 91.0)) / vec2(19.0, 8.5)) - 1.0;
    t.c *= 1.0 - 0.55 * below(m0, 0.2);
  }
  // both rows of teeth, curving round the jaw
  for (int r = 0; r < 2; r++) {
    float yc = (r == 0 ? 87.6 : 95.0) - 0.008 * q.x * q.x, w = 3.5, id = floor(q.x / w), tx = (fract(q.x / w) - 0.5) * w;
    float tl = (r == 0 ? 3.7 : 3.2) - 0.06 * abs(id + 0.5);
    float td = max(box(vec2(tx, q.y - yc), vec2(0.0), vec2(1.55, tl), 0.9), side - 14.0);
    vec3 tc = mix(vec3(0.82, 0.72, 0.53), vec3(0.28, 0.19, 0.12), clamp(0.6 * h21(vec2(id, float(r) + 2.0)) + 0.7 * g - 0.15 + (uLevel < 0.5 ? 0.18 : 0.0), 0.0, 1.0));
    t.c *= 1.0 - 0.55 * exp(-max(td, 0.0) * 2.0) * step(side, 15.0);
    t.c = mix(t.c, tc * (1.0 - 0.3 * smoothstep(0.6, 1.5, abs(tx))), below(td, 0.25)); t.h = mix(t.h, 0.18 - 0.05 * tx * tx, below(td, 0.3));
  }
}`,

  // Bone that's been through a fire, wrapped round a shaft. u runs round it, v along it.
  burnbone: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  alpha = 1.0;
  float a = uv.x * 2.0 * PI; vec3 p = vec3(cos(a) * 1.8, uv.y * uSize.y, sin(a) * 1.8);
  float f = fbm3(p * 0.5), g = fbm3(p * 2.4 + 4.0), grain = vn3(vec3(p.x * 6.0, p.y * 0.8, p.z * 6.0));
  vec3 c = mix(vec3(0.58, 0.47, 0.32), vec3(0.90, 0.82, 0.65), 0.5 * g + 0.5 * grain);
  float ends = smoothstep(0.30, 0.48, abs(uv.y - 0.5));
  c = mix(c, vec3(0.12, 0.085, 0.06), smoothstep(0.44, 0.68, f + 0.16 * ends + 0.2 * (g - 0.5)) * 0.88);
  float crk = 1.0 - smoothstep(0.01, 0.07, vor3(vec3(p.x * 0.9, p.y * 0.28, p.z * 0.9)).y);
  c = mix(c, vec3(0.08, 0.045, 0.03), crk);
  t = T(c, 0.04 * grain + 0.04 * g - 0.12 * crk);
  float meat = smoothstep(0.54, 0.62, fbm3(vec3(p.x * 0.8, p.y * 0.35, p.z * 0.8) + 11.0) + 0.08 * ends);
  vec3 mc = mix(vec3(0.06, 0.025, 0.02), vec3(0.38, 0.08, 0.055), vn3(vec3(p.x * 5.0, p.y * 1.2, p.z * 5.0)));
  t.c = mix(t.c, mc, meat); t.h += meat * (0.10 + 0.08 * grain);
}`,

  // The outside of a length of gut. u runs round it, v along it.
  gut: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  alpha = 1.0;
  float a = uv.x * 2.0 * PI; vec3 p = vec3(cos(a) * 2.7, uv.y * uSize.y, sin(a) * 2.7);
  float f = fbm3(p * 0.7), g = fbm3(p * 2.2 + 5.0);
  float ring = sin(p.y * 4.2 + 3.5 * f + 0.6 * cos(a)), vs = max(vein(fbm3(p * 0.8 + 3.0), 0.05), 0.7 * vein(fbm3(p * 1.9 + 9.0), 0.06));
  t = T(mix(vec3(0.62, 0.27, 0.28), vec3(0.92, 0.65, 0.58), 0.45 * f + 0.35 * g + 0.12 + 0.10 * ring), 0.09 * ring + 0.05 * g + 0.06 * vs);
  t.c = mix(t.c, vec3(0.46, 0.03, 0.08), vs * 0.85);
  // the strip of fat where it was attached
  float fat = smoothstep(0.86, 1.08, cos(a) + 0.6 * (f - 0.5)); vec3 v = vor3(p * 2.4);
  t.c = mix(t.c, mix(vec3(0.72, 0.36, 0.20), vec3(0.95, 0.80, 0.48), smoothstep(0.0, 0.22, v.y)), fat * 0.9);
  t.h += fat * 0.14 * smoothstep(0.0, 0.4, v.y);
  t.c = mix(t.c, vec3(0.36, 0.008, 0.015), smoothstep(0.54, 0.72, fbm3(p * 0.55 + 21.0)) * 0.7);
}`,

  // Loose chunks. Pale, because each chunk is tinted as meat, skin, bone or brain; blood sits in the creases.
  chunk: /* glsl */`
void recipe(vec2 uv, out T t, out float alpha) {
  alpha = 1.0;
  float ph = uv.x * 2.0 * PI, th = (1.0 - uv.y) * PI;
  vec3 p = vec3(-cos(ph) * sin(th), cos(th), sin(ph) * sin(th)) * uSize.y / PI;
  float f = fbm3(p * 1.2), fib = vn3(vec3(p.x * 5.0 + f, p.y * 1.0, p.z * 5.0)); vec3 v = vor3(p * 1.6 + f);
  float cr = smoothstep(0.0, 0.22, v.y);
  t = T(vec3(0.70 + 0.30 * fib) * (0.75 + 0.25 * v.z), 0.12 * cr + 0.08 * fib);
  t.c = mix(vec3(0.42, 0.10, 0.10), t.c, 0.25 + 0.75 * cr);
  t.c = mix(t.c, vec3(0.62, 0.06, 0.07), smoothstep(0.5, 0.7, fbm3(p * 0.9 + 8.0)) * 0.7);
}`,
};

const COLOUR_MAIN = /* glsl */`
void main() {
  T t; float a; recipe(vUv, t, a);
  gl_FragColor = vec4(pow(clamp(t.c, 0.0, 1.0), vec3(2.2)), a);
}`;
const BUMP_MAIN = /* glsl */`
float hAt(vec2 uv) { T t; float a; recipe(uv, t, a); return t.h; }
void main() {
  vec2 e = uTexel, cm = uSize * e * 2.0;
  vec2 s = vec2(hAt(vUv + vec2(e.x, 0.0)) - hAt(vUv - vec2(e.x, 0.0)), hAt(vUv + vec2(0.0, e.y)) - hAt(vUv - vec2(0.0, e.y))) / cm;
  s *= min(1.0, 2.2 / max(length(s), 0.001));   // no razor-sharp cliffs: they sparkle in a headset
  gl_FragColor = vec4(normalize(vec3(-s, 1.0)) * 0.5 + 0.5, 1.0);
}`;

const jobs = [];
function picture(recipe, w, h, cmW, cmH, level = 0, seed = 0, bumps = true) {
  const make = colorSpace => {
    const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace });
    rt.texture.anisotropy = 4;
    return rt;
  };
  const job = { recipe, w, h, size: [cmW, cmH], level, seed, colour: make(THREE.SRGBColorSpace), bump: bumps ? make(THREE.NoColorSpace) : null };
  jobs.push(job);
  return { map: job.colour.texture, normalMap: job.bump?.texture ?? null };
}

// Draw everything. Call once, before the first frame and before entering VR.
export function bakeInsides(renderer) {
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
  const before = renderer.getRenderTarget(), xr = renderer.xr.enabled, mats = {};
  renderer.xr.enabled = false;
  for (const j of jobs) for (const [kind, rt, main] of [['c', j.colour, COLOUR_MAIN], ['b', j.bump, BUMP_MAIN]]) {
    if (!rt) continue;
    const mat = mats[kind + j.recipe] ??= new THREE.ShaderMaterial({
      uniforms: { uSize: { value: new THREE.Vector2() }, uTexel: { value: new THREE.Vector2() }, uSeed: { value: 0 }, uLevel: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: LIB + RECIPES[j.recipe] + main, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    });
    mat.uniforms.uSize.value.fromArray(j.size); mat.uniforms.uTexel.value.set(1 / j.w, 1 / j.h);
    mat.uniforms.uSeed.value = j.seed; mat.uniforms.uLevel.value = j.level;
    quad.material = mat;
    renderer.setRenderTarget(rt); renderer.render(scene, cam);
  }
  renderer.setRenderTarget(before); renderer.xr.enabled = xr;
  for (const k in mats) mats[k].dispose();
  quad.geometry.dispose();
}

// ---------------------------------------------------------------- materials
// Wet: a tight bright highlight, and a little glow so it still reads on the dark maps.
const wet = (tex, opts = {}) => new THREE.MeshPhongMaterial({
  ...tex, normalScale: new THREE.Vector2(0.7, 0.7), specular: 0x6e6060, shininess: 60, emissive: 0xffffff, emissiveMap: tex.map, emissiveIntensity: 0.1, ...opts,
});
const decal = (tex, factor, opts = {}) => wet(tex, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: factor, polygonOffsetUnits: factor, ...opts });
const cap = tex => wet(tex, { alphaTest: 0.5, side: THREE.DoubleSide });

export const waistMat = cap(picture('waist', 1024, 544, 40, 21));
export const sideMat = cap(picture('side', 512, 1280, 23.6, 60, 1));
export const sideMatNH = cap(picture('side', 512, 1280, 23.6, 60, 0));
export const brainMat = cap(picture('brain', 512, 512, 22.6, 22.6));
// three versions of each bullet wound, so no two next to each other match
export const woundMats = [1, 2, 3].map(level => [1, 2, 3].map(seed => decal(picture('wound', 256, 256, 2, 2, level, seed * 3.7 + level), -5 - level)));
export const stabMat = decal(picture('slit', 128, 256, 2, 5, 1, 2), -6);
export const slashMat = decal(picture('slit', 128, 512, 2, 14, 1, 5), -6);
export const throatMat = decal(picture('throat', 1024, 288, 15, 4.2, 1, 3), -7, { shininess: 38, specular: 0x4a3a3a });
// blood on floors and walls, and on you
const spatPic = picture('spat', 512, 512, 4, 4, 0, 5);
export const bodySpatMat = wet(spatPic, { alphaTest: 0.4, shininess: 90, specular: 0x8a7070, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
export const floorSpatMat = wet(spatPic, { alphaTest: 0.4, shininess: 80, specular: 0x3a2020, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
// each splash on the floor shows one of the four pictures (its instance's aCell)
floorSpatMat.onBeforeCompile = sh => {
  sh.vertexShader = 'attribute vec2 aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>',
    '#include <uv_vertex>\n' + ['vMapUv', 'vNormalMapUv', 'vEmissiveMapUv'].map(v => `${v} = ${v} * 0.5 + aCell;`).join('\n'));
};
export const gashMat = decal(picture('slit', 256, 1024, 2, 10, 2, 8), -6);
export const chestHoleMat = decal(picture('wound', 512, 512, 2, 2, 4, 6), -8);
export const stainMat = decal(picture('stain', 256, 256, 2, 2, 0, 0, false), -3, { shininess: 25, specular: 0x2a1414 });
export const stumpMats = [1, 2, 3].map(level => wet(picture('stump', 256, 256, 10, 10, level, level * 2.3)));
// [on skin, through cloth], three of each
export const tearMats = [1, 2].map(level => [1, 2, 3].map(seed => { const m = decal(picture('tear', 256, 256, 2, 2, level, seed * 2.9 + level), -4, { shininess: 45, specular: 0x4a3838 }); m.userData.tear = true; return m; }));
export const underSkinMat = wet(picture('underskin', 256, 256, 7, 7, 0, 2), { side: THREE.BackSide });
export const cuffSkinMat = wet(picture('underskin', 256, 128, 14, 5, 0, 6), { side: THREE.DoubleSide });
export const rawBoneMat = wet(picture('rawbone', 128, 256, 6, 12, 0, 4));
export const organMats = Object.fromEntries(['liver', 'stomach', 'kidney', 'heart', 'lung'].map((k, i) => [k, wet(picture('organ', 512, 256, 31, 15.5, i, i))]));
export const coreMat = wet(picture('organ', 512, 256, 62, 31, 5, 3));
export const gutMat = wet(picture('gut', 128, 1024, 17, 100));
export const chunkMat = wet(picture('chunk', 256, 128, 20, 10), { emissiveIntensity: 0 });

// burned: dry and dull
export const scorchedFace = picture('burnhead', 1024, 512, 72.2, 36.1, 0);
export const skullFace = picture('burnhead', 1024, 512, 72.2, 36.1, 1);
export const burnBoneMat = wet(picture('burnbone', 256, 512, 11.3, 30), { specular: 0x1c1a18, shininess: 18, emissiveIntensity: 0.05 });

// ---------------------------------------------------------------- shapes
const bump = (x, w) => Math.exp(-((x / w) ** 2));
// a ball pushed into a new shape; seams and poles smoothed over
function sculpt(fn, ws = 26, hs = 18) {
  const g = new THREE.SphereGeometry(1, ws, hs), p = g.attributes.position, v = new THREE.Vector3();
  const key = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    key.push(`${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`.replace(/-0\.0000/g, '0.0000'));
    fn(v); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const nm = g.attributes.normal, sum = {};
  for (let i = 0; i < p.count; i++) (sum[key[i]] ??= new THREE.Vector3()).add(v.fromBufferAttribute(nm, i));
  for (const k in sum) sum[k].normalize();
  for (let i = 0; i < p.count; i++) { const s = sum[key[i]]; nm.setXYZ(i, s.x, s.y, s.z); }
  return g;
}
// each fits the same space the old ball did: one unit, then scaled to the organ's size
export const organGeos = {
  // a wedge: thick at one end, thin at the other, with the notch between its lobes
  liver: sculpt(v => { const t = (v.x + 1) / 2, thick = 1.15 - 0.75 * t; v.y *= thick * (v.y < 0 ? 0.7 : 1); v.z *= 1 - 0.25 * t - 0.22 * bump(v.x - 0.25, 0.14) * Math.max(0, v.z); v.y += 0.12 * (1 - v.x * v.x); }),
  // a J-shaped bag
  stomach: sculpt(v => { const t = v.x, w = 1 - 0.4 * Math.max(0, t); v.y = v.y * w + 0.35 * t * t - 0.15; v.z *= w; v.x *= 1.05; }),
  // a bean
  kidney: sculpt(v => { v.x -= 0.5 * bump(v.y, 0.42) * Math.max(0, v.x); v.x -= 0.22 * (1 - v.y * v.y) - 0.12; }),
  // a blunt cone, with the stumps of the great vessels on top
  heart: sculpt(v => {
    const t = (1 - v.y) / 2, w = 1.02 - 0.5 * t * t, up = Math.max(0, v.y);
    const tubes = bump(Math.hypot(v.x - 0.32, v.z - 0.1), 0.2) + 0.8 * bump(Math.hypot(v.x + 0.28, v.z + 0.12), 0.18);
    v.x = v.x * w + 0.18 * t * t; v.z *= w * (1 - 0.1 * bump(v.x - 0.05, 0.12) * Math.max(0, v.z)); v.y += 0.5 * tubes * up * up;
  }, 32, 24),
  // a tall half-cone, hollow on the inner side, with the groove between its lobes
  lung: sculpt(v => {
    const t = (v.y + 1) / 2, w = 1.1 - 0.5 * t * t, crease = 1 - 0.14 * bump(v.y - 0.45 * v.z + 0.05, 0.1);
    if (v.x > 0) v.x *= 0.55; v.x *= w * crease; v.z *= w * crease; if (v.y < -0.4) v.y = -0.4 + (v.y + 0.4) * 0.6;
  }, 28, 26),
};

// The raw end of a limb: a torn dome, picture laid flat over it, broken bone
// sticking out. +y points out of the body.
function stumpShape(bones) {
  const pos = [], uv = [], idx = [], RINGS = 10, SEG = 22;
  const lump = (x, z) => 0.05 * Math.sin(x * 9 + z * 5) + 0.04 * Math.sin(z * 13 - x * 7);
  for (let j = 0; j <= RINGS; j++) for (let i = 0; i <= SEG; i++) {
    const th = j / RINGS * 2.3, ph = (i % SEG) / SEG * Math.PI * 2, r = Math.sin(th);
    const x = Math.cos(ph) * r, z = Math.sin(ph) * r, y = Math.cos(th), out = 1 + lump(x, z) * Math.max(0, y);
    pos.push(x * out, y * out, z * out);
    const k = th < Math.PI / 2 ? r : 1 + (1 - r) * 0.02;
    uv.push(0.5 + Math.cos(ph) * k * 0.49, 0.5 + Math.sin(ph) * k * 0.49);
  }
  for (let j = 0; j < RINGS; j++) for (let i = 0; i < SEG; i++) {
    const a = j * (SEG + 1) + i, b = a + SEG + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  for (const [bx, bz, r, top] of bones) {
    const N = 11, base = pos.length / 3;
    // rings: foot, jagged rim, then down into the marrow
    for (const [k, y] of [[1, 0.55], [1, top], [0.6, top - 0.03], [0.02, top - 0.14]]) for (let i = 0; i <= N; i++) {
      const a = (i % N) / N * Math.PI * 2, jag = y > 0.6 && k > 0.5 ? 0.12 * Math.abs(Math.sin(i % N * 2.7)) : 0;
      const x = bx + Math.cos(a) * r * k, z = bz + Math.sin(a) * r * k;
      pos.push(x, y + jag, z);
      const pull = k === 1 ? (y > 0.6 ? 0.86 : 0.97) : k;   // keep the sides on the hard bone in the picture
      uv.push(0.5 + (bx + Math.cos(a) * r * pull) * 0.49, 0.5 + (bz + Math.sin(a) * r * pull) * 0.49);
    }
    for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) { const a = base + j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
export const stumpGeos = [
  stumpShape([[0, 0, 0.26, 1.3]]),
  stumpShape([[-0.27, 0, 0.19, 1.28], [0.29, 0.06, 0.16, 1.2]]),
  stumpShape([[0, -0.18, 0.2, 1.12]]),
];

// a ragged lump of meat
export const chunkGeo = sculpt(v => {
  const k = 0.62 * (1 + 0.22 * Math.sin(v.x * 5 + v.y * 3) + 0.18 * Math.sin(v.y * 7 - v.z * 4) + 0.12 * Math.sin(v.z * 9 + v.x * 6));
  v.multiplyScalar(k);
}, 10, 8);

// A splash of blood: an uneven blob with fingers and a few flecks thrown clear.
export const splatGeo = new THREE.PlaneGeometry(2.8, 2.8);

// A skull, made from the same ball as the head so the picture still fits: deep
// sockets, nose hole, hollow cheeks and temples, narrow jaw. Face toward +z.
const skullShape = (v, amt) => {
  const x0 = v.x, y0 = v.y, z0 = v.z;
  const front = Math.max(0, v.z), ax = Math.abs(v.x), low = Math.max(0, -v.y - 0.1);
  let k = 1 - 0.26 * bump(Math.hypot(ax - 0.38, (v.y - 0.14) * 1.15), 0.17) * front;
  k -= 0.17 * bump(Math.hypot(v.x * 1.3, v.y + 0.2), 0.11) * front;
  k += 0.05 * bump(v.y - 0.36, 0.1) * front;                                   // brow
  k += 0.05 * bump(Math.hypot(ax - 0.56, v.y + 0.14), 0.13) * front;           // cheekbones
  k -= 0.15 * bump(Math.hypot(ax - 0.7, v.y + 0.46), 0.2);                     // hollow cheeks
  k -= 0.08 * bump(Math.hypot(ax - 0.88, v.y - 0.15), 0.25);                   // temples
  v.multiplyScalar(k);
  v.x *= 0.96 - 0.32 * low; v.z = v.z < 0 ? v.z * (1.06 - 0.55 * low) : v.z * (1 + 0.04 * low); v.y *= 1.03;
  v.set(x0 + (v.x - x0) * amt, y0 + (v.y - y0) * amt, z0 + (v.z - z0) * amt).multiplyScalar(0.115);
};
export const skullGeo = sculpt(v => skullShape(v, 1), 56, 40);
export const scorchedGeo = sculpt(v => {   // the same shape starting to show: skin shrunk tight over it, a stub of nose left
  const nose = 0.10 * bump(Math.hypot(v.x * 1.5, v.y + 0.1), 0.13) * Math.max(0, v.z), lump = 1 + 0.012 * Math.sin(v.x * 17 + v.y * 9) * Math.sin(v.y * 15 - v.z * 11);
  skullShape(v, 0.62); v.multiplyScalar(lump); v.z += nose * 0.115;
}, 56, 40);

// A long bone: a slim shaft that swells into a knobbly joint at each end.
const longBones = {};
export function longBone(r, len) {
  return longBones[r.toFixed(4) + '_' + len.toFixed(2)] ??= (() => {
    const pts = [], N = 22, L = len + r * 1.6;
    for (let i = 0; i <= N; i++) {
      const t = i / N, e = Math.min(t, 1 - t), knob = Math.exp(-(((e - 0.055) / 0.06) ** 2));
      pts.push(new THREE.Vector2(i === 0 || i === N ? 1e-4 : r * (0.66 + 0.9 * knob) * Math.min(1, Math.sqrt(e / 0.03)), (t - 0.5) * L));
    }
    const g = new THREE.LatheGeometry(pts, 12), p = g.attributes.position;
    // each end is two rounded knuckles, not one ball
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), t = Math.abs(p.getY(i)) / (L / 2), end = Math.max(0, (t - 0.8) / 0.2);
      p.setX(i, x * (1 + 0.3 * end)); p.setZ(i, z * (1 - 0.2 * end));
      p.setY(i, p.getY(i) - Math.sign(p.getY(i)) * end * r * 0.35 * Math.exp(-((x / (r * 0.5)) ** 2)));
    }
    g.computeVertexNormals();
    return g;
  })();
}
// One bone of the spine: a waisted drum with a spike behind and one each side.
export const vertebraGeos = [
  new THREE.LatheGeometry([[0.0001, -0.024], [0.023, -0.023], [0.019, -0.008], [0.019, 0.008], [0.023, 0.023], [0.0001, 0.024]].map(([x, y]) => new THREE.Vector2(x, y)), 12),
  new THREE.ConeGeometry(0.0095, 0.05, 7).rotateX(-Math.PI / 2 - 0.5).translate(0, -0.012, -0.04),
  new THREE.ConeGeometry(0.0085, 0.042, 7).rotateZ(-Math.PI / 2).translate(0.034, 0, -0.016),
  new THREE.ConeGeometry(0.0085, 0.042, 7).rotateZ(Math.PI / 2).translate(-0.034, 0, -0.016),
];

// One smooth, unbroken length of gut running through a chain of particles.
const SIDES = 10, STEPS = 5;
const A = new THREE.Vector3(), B = new THREE.Vector3(), N1 = new THREE.Vector3(), N2 = new THREE.Vector3(), TAN = new THREE.Vector3();
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
export class GutTube {
  constructor(chain, r = 0.027) {
    this.chain = chain; this.r = r;
    this.rings = (chain.length - 1) * STEPS + 1;
    const total = this.rings + 2, uv = [], idx = [];   // one extra ring at each end, pinched shut
    for (let j = 0; j < total; j++) for (let i = 0; i <= SIDES; i++) uv.push(i / SIDES, Math.max(0, Math.min(this.rings - 1, j - 1)) / STEPS * 0.075);
    for (let j = 0; j < total - 1; j++) for (let i = 0; i < SIDES; i++) { const a = j * (SIDES + 1) + i, b = a + SIDES + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(total * (SIDES + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.nor = new THREE.BufferAttribute(new Float32Array(total * (SIDES + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, gutMat); this.mesh.frustumCulled = false;
    this.last = new Float32Array(chain.length * 3).fill(1e9);
  }
  _point(s, out) {
    const c = this.chain, n = c.length - 1, i = Math.min(n - 1, Math.floor(s)), t = s - i;
    const a = c[Math.max(0, i - 1)].pos, b = c[i].pos, d = c[i + 1].pos, e = c[Math.min(n, i + 2)].pos;
    return out.set(cr(a.x, b.x, d.x, e.x, t), cr(a.y, b.y, d.y, e.y, t), cr(a.z, b.z, d.z, e.z, t));
  }
  update() {
    // lying still: nothing to do
    let moved = false;
    for (let i = 0; i < this.chain.length; i++) {
      const p = this.chain[i].pos, k = i * 3, L = this.last;
      if (Math.abs(p.x - L[k]) + Math.abs(p.y - L[k + 1]) + Math.abs(p.z - L[k + 2]) > 5e-4) { moved = true; break; }
    }
    if (!moved) return;
    for (let i = 0; i < this.chain.length; i++) this.chain[i].pos.toArray(this.last, i * 3);
    const P = this.pos.array, N = this.nor.array, W = SIDES + 1;
    N1.set(0, 0, 0);
    for (let j = 0; j < this.rings; j++) {
      const s = j / STEPS;
      this._point(s, A); this._point(Math.min(this.chain.length - 1, s + 0.05), TAN); this._point(Math.max(0, s - 0.05), B);
      TAN.sub(B);
      if (TAN.lengthSq() < 1e-10) TAN.set(0, 1, 0); else TAN.normalize();
      // carry the same sideways direction along, so the tube never twists
      if (j === 0) N1.set(Math.abs(TAN.y) < 0.9 ? 0 : 1, Math.abs(TAN.y) < 0.9 ? 1 : 0, 0);
      N1.addScaledVector(TAN, -N1.dot(TAN));
      if (N1.lengthSq() < 1e-6) N1.set(TAN.z, TAN.x, TAN.y).addScaledVector(TAN, -(TAN.z * TAN.x + TAN.x * TAN.y + TAN.y * TAN.z));
      N1.normalize(); N2.crossVectors(TAN, N1);
      const r = this.r * (1 + 0.10 * Math.sin(j * 1.7) + 0.06 * Math.sin(j * 0.6 + 2));
      for (let i = 0; i <= SIDES; i++) {
        const a = i / SIDES * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), k = ((j + 1) * W + i) * 3;
        const x = N1.x * c + N2.x * sn, y = N1.y * c + N2.y * sn, z = N1.z * c + N2.z * sn;
        P[k] = A.x + x * r; P[k + 1] = A.y + y * r; P[k + 2] = A.z + z * r; N[k] = x; N[k + 1] = y; N[k + 2] = z;
        const end = j === 0 ? 0 : j === this.rings - 1 ? this.rings + 1 : -1;
        if (end >= 0) {
          const e = (end * W + i) * 3, out = (j === 0 ? -1 : 1);
          P[e] = A.x + TAN.x * out * r * 0.7; P[e + 1] = A.y + TAN.y * out * r * 0.7; P[e + 2] = A.z + TAN.z * out * r * 0.7;
          N[e] = TAN.x * out; N[e + 1] = TAN.y * out; N[e + 2] = TAN.z * out;
        }
      }
    }
    this.pos.needsUpdate = true; this.nor.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); }
}

// ---------------------------------------------------------------- blood soaking into a body part
// Not a sticker: the cloth or skin itself is coloured near each wound, so it
// wraps round arms and legs. Spots are kept in the part's own space (metres).
// Holes torn right through a body (see Opening): each is a capsule from A to B, and w is its radius.
const HOLES = 6, HOLE_GLSL = /* glsl */`
uniform vec4 uHoleA[${HOLES}];
uniform vec3 uHoleB[${HOLES}];
float holeR = 0.0;
// how far p is from the nearest hole's edge (below 0 inside it)
float holeAt(vec3 p, float size) {
  float d = 1.0;
  for (int i = 0; i < ${HOLES}; i++) {
    float r = uHoleA[i].w;
    if (r > 0.0) {
      vec3 q = p - uHoleA[i].xyz, e = uHoleB[i] - uHoleA[i].xyz; float l = dot(e, e);
      float k = length(q - e * (l > 1e-7 ? clamp(dot(q, e) / l, 0.0, 1.0) : 0.0)) - r * size;
      if (k < d) { d = k; holeR = r; }
    }
  }
  return d;
}`;
const NOISE_GLSL = /* glsl */`
float sH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float sN(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sH(i), sH(i + vec3(1, 0, 0)), f.x), mix(sH(i + vec3(0, 1, 0)), sH(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(sH(i + vec3(0, 0, 1)), sH(i + vec3(1, 0, 1)), f.x), mix(sH(i + vec3(0, 1, 1)), sH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;
const MARKS = 5, PEELS = 3;   // bruises on each part, and places the skin's been pulled off it
const SPOTS = 8, tmpM = new THREE.Vector3(), sclM = new THREE.Matrix4();
// Fire works on the same surfaces: skin (kind 1) reddens, blisters, splits open and
// chars to a cracked crust; cloth (kind 0) scorches and burns into holes with
// charred flesh under them. It spreads in patches, and embers glow in the
// cracks while the body is alight.
export class Soak {
  // down: which way along y the blood runs (-1 torso and head, 1 limbs, whose +y points to the hand or foot)
  constructor(mesh, down = -1, kind = 0) {
    this.burn = { value: 0 }; this.glow = { value: 0 }; this.mats = [];
    this.down = { value: down };
    this.mesh = mesh; this.born = []; this.size = []; this.next = 0;
    this.spots = Array.from({ length: SPOTS }, () => new THREE.Vector4(0, 0, 0, 0));
    this.peelA = Array.from({ length: PEELS }, () => new THREE.Vector4(0, 0, 0, 0)); this.peelB = Array.from({ length: PEELS }, () => new THREE.Vector4(0, 0, 0, 0)); this.peeled = { value: 0 }; this.peelN = 0;
    this.marks = Array.from({ length: MARKS }, () => new THREE.Vector4(0, 0, 0, 0)); this.ages = new Array(MARKS).fill(0); this.hits = []; this.bruised = { value: 0 };
    this.inv = new THREE.Matrix4(); this.on = { value: 0 };
    if (mesh.material) this.attach(mesh.material, kind);
  }
  // colour this material too (hair, neck: anything that moves with the part)
  attach(mat, kind = 0) {
    this.mats.push(mat);
    mat.onBeforeCompile = sh => {
      if (kind === 1) { sh.uniforms.uBruise = { value: this.marks }; sh.uniforms.uBruiseAge = { value: this.ages }; sh.uniforms.uBruised = this.bruised; }
      sh.uniforms.uPeelA = { value: this.peelA }; sh.uniforms.uPeelB = { value: this.peelB }; sh.uniforms.uPeeled = this.peeled;
      sh.uniforms.uSoakDown = this.down; sh.uniforms.uBurn = this.burn; sh.uniforms.uGlow = this.glow;
      sh.uniforms.uSpots = { value: this.spots }; sh.uniforms.uSoakInv = { value: this.inv }; sh.uniforms.uSoakOn = this.on;
      if (this.kerf) { sh.uniforms.uKerf = { value: this.kerf.k }; sh.uniforms.uKerfN = { value: this.kerf.n }; }
      if (this.cut) { sh.uniforms.uHoleA = { value: this.cut.a }; sh.uniforms.uHoleB = { value: this.cut.b }; }
      sh.vertexShader = 'uniform mat4 uSoakInv;\nvarying vec3 vSoak;\n' + sh.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nvSoak = (uSoakInv * modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = `uniform vec4 uSpots[${SPOTS}];
#if BURN_KIND == 1
uniform vec4 uBruise[${MARKS}];
uniform float uBruiseAge[${MARKS}];
uniform float uBruised;
#endif
uniform float uSoakOn, uSoakDown, uBurn, uGlow, uPeeled;
uniform vec4 uPeelA[${PEELS}], uPeelB[${PEELS}];
varying vec3 vSoak;
float sH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float sN(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sH(i), sH(i + vec3(1, 0, 0)), f.x), mix(sH(i + vec3(0, 1, 0)), sH(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(sH(i + vec3(0, 0, 1)), sH(i + vec3(1, 0, 1)), f.x), mix(sH(i + vec3(0, 1, 1)), sH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// gap to the nearest edge between cells (0 on the edge), and which cell
vec2 sV(vec3 p) {
  vec3 n = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec3 g = vec3(float(i), float(j), float(k)), c = n + g;
    float d = length(g + vec3(sH(c), sH(c + 17.3), sH(c + 41.7)) - f);
    if (d < a) { b = a; a = d; id = sH(c + 7.9); } else if (d < b) b = d;
  }
  return vec2(b - a, id);
}
#ifdef HOLES
${HOLE_GLSL}
#endif
#ifdef KERF
uniform vec4 uKerf; // where along it, half its width, how far from the middle it has got
uniform vec2 uKerfN;
#endif
` + sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (uBurn > 0.001 || uPeeled > 0.5) {
  // bumps for the crust, the split flesh and bare muscle and the split flesh
  vec3 bX = dFdx(-vViewPosition), bY = dFdy(-vViewPosition), r1 = cross(bY, normal), r2 = cross(normal, bX);
  float bD = dot(bX, r1) * faceDirection;
  vec3 bG = sign(bD) * (dFdx(burnH) * r1 + dFdy(burnH) * r2);
  normal = normalize(abs(bD) * normal - bG);
}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += vec3(1.0, 0.13, 0.012) * burnGlow;
// bare muscle is wet
if (peelM > 0.01) { float gl = max(dot(normalize(normal), normalize(vViewPosition + vec3(0.25, 0.5, 0.0) * length(vViewPosition))), 0.0); totalEmissiveRadiance += vec3(0.95, 0.86, 0.84) * (0.30 * pow(gl, 42.0) + 0.05 * pow(gl, 8.0)) * peelM; }`).replace('#include <color_fragment>', `#include <color_fragment>
float burnH = 0.0, burnGlow = 0.0, peelM = 0.0;
if (uBurn > 0.001) {
  vec3 bp = vSoak + 50.0;
  float n1 = sN(bp * 13.0), n2 = sN(bp * 41.0), n3 = sN(bp * 140.0);
  float front = uBurn * 1.55 - (0.50 * n1 + 0.32 * n2 + 0.18 * n3);   // how long ago the fire got here
  float fib = 0.6 * sN(bp * vec3(170.0, 26.0, 170.0)) + 0.4 * n3;
  vec3 flesh = mix(vec3(0.07, 0.004, 0.004), vec3(0.36, 0.045, 0.028), fib);
  // plates of crust with cracks between them
  vec2 plate = sV(bp * vec3(52.0, 36.0, 52.0) + 0.9 * vec3(n2, n3, n1));
  float crack = 1.0 - smoothstep(0.02, 0.05 + 0.16 * n1 * n1, plate.x);
  // long ragged splits down to the flesh, with a blackened, curled lip
  float sd = 0.62 * sN(bp * vec3(30.0, 13.0, 30.0) + 5.0) + 0.24 * sN(bp * vec3(85.0, 50.0, 85.0)) + 0.14 * n3;
  float split = smoothstep(0.615, 0.635, sd), lip = smoothstep(0.565, 0.61, sd) * (1.0 - split);
  crack *= (0.35 + 0.65 * smoothstep(0.35, 0.6, n1)) * (1.0 - split);
  float ember = smoothstep(0.60, 0.80, sN(bp * 9.0 + 33.0)) * (0.4 + 0.6 * n3);   // only a few places still glow
  vec3 crust = mix(vec3(0.004, 0.003, 0.003), vec3(0.050, 0.030, 0.021), n2 * 0.35 + n3 * 0.35 + plate.y * 0.3);
  crust = mix(crust, vec3(0.13, 0.12, 0.108), smoothstep(0.62, 0.95, 0.6 * sN(bp * 70.0 + 20.0) + 0.5 * n3) * 0.4);   // ash
  vec3 charred = mix(crust * (1.0 - 0.6 * lip), flesh * 0.75, crack * 0.85);
  vec3 deep = mix(flesh * 0.45, flesh * 0.85 + vec3(0.015, 0.002, 0.001), smoothstep(0.635, 0.72, sd));
  charred = mix(charred, deep, split);
  float bump = mix(0.0016 * (1.0 - crack) + 0.0005 * n3 + 0.0010 * lip, 0.0005 * fib, split);
#if BURN_KIND == 1
  float red = smoothstep(-0.36, 0.02, front), raw = smoothstep(0.06, 0.15, front), black = smoothstep(0.26, 0.46, front);
  vec3 bc = diffuseColor.rgb * mix(vec3(1.0), vec3(0.86, 0.34, 0.27), red);
  float blister = smoothstep(0.62, 0.74, sN(bp * 95.0 + 3.0)) * red * (1.0 - raw);
  bc = mix(bc, vec3(0.64, 0.36, 0.22), blister * 0.65);
  bc = mix(bc, vec3(0.50, 0.28, 0.17), smoothstep(0.02, 0.06, front) * (1.0 - raw) * 0.8);   // skin peeling back
  bc = mix(bc, flesh, raw);
  bc = mix(bc, charred, black);
  burnH = 0.0011 * blister + mix(0.0009 * (1.0 - raw) + 0.0004 * fib * raw, bump, black);
  burnGlow = uGlow * 0.55 * crack * black * ember;
#else
  float brown = smoothstep(-0.30, 0.05, front), sootC = smoothstep(0.0, 0.18, front);
  float edge = front - 0.30 + 0.10 * (n3 - 0.5), hole = smoothstep(0.0, 0.012, edge);
  vec3 bc = diffuseColor.rgb * mix(vec3(1.0), vec3(0.34, 0.20, 0.11), brown);
  bc = mix(bc, vec3(0.010, 0.008, 0.007) + 0.03 * diffuseColor.rgb, sootC);
  bc = mix(bc, mix(flesh, charred, smoothstep(0.04, 0.22, edge)), hole);
  burnH = mix(0.0022, bump - 0.0008, hole);
  burnGlow = uGlow * (0.75 * exp(-abs(edge) * 130.0) * smoothstep(0.35, 0.7, n2) + 0.5 * hole * crack * ember * smoothstep(0.1, 0.25, edge));
#endif
  diffuseColor.rgb = bc;
}
#if BURN_KIND == 1
if (uBruised > 0.5) {
  // Blood under the skin. It comes up red, goes purple and near-black in the middle,
  // and a greenish edge creeps out round it.
  vec3 bq = vSoak + 50.0;
  float bn = 0.6 * sN(bq * 46.0) + 0.4 * sN(bq * 130.0);
  for (int i = 0; i < ${MARKS}; i++) {
    float r = uBruise[i].w;
    if (r > 0.0) {
      float bd = length(vSoak - uBruise[i].xyz) / r + (bn - 0.5) * 0.75, old = uBruiseAge[i];
      if (bd < 1.15) {
        vec3 tint = mix(vec3(0.95, 0.40, 0.38), mix(vec3(0.50, 0.28, 0.50), vec3(0.24, 0.11, 0.25), smoothstep(0.62, 0.12, bd + 0.25 * (sN(bq * 75.0) - 0.5))), old);
        float ring = smoothstep(0.62, 0.86, bd) * smoothstep(1.12, 0.92, bd) * smoothstep(0.5, 1.0, old);
        float k = smoothstep(1.0, 0.45, bd) * (0.45 + 0.45 * old) * (0.75 + 0.25 * sN(bq * 210.0));
        diffuseColor.rgb *= mix(vec3(1.0), tint, k);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.88, 0.50), ring * 0.45);
      }
    }
  }
}
#endif
if (uSoakOn > 0.5) {
  vec3 sp = vSoak + 50.0;
  float sn = 0.5 * sN(sp * 34.0) + 0.3 * sN(sp * 90.0) + 0.2 * sN(sp * 260.0), soak = 0.0, near = 0.0;
  for (int i = 0; i < ${SPOTS}; i++) {
    float r = uSpots[i].w;
    if (r > 0.0) {
      vec3 sv = vSoak - uSpots[i].xyz;
      if (sv.y * uSoakDown > 0.0) sv.y *= 0.6;   // it runs further down than up
      float sd = length(sv) / r;
      soak = max(soak, 1.0 - smoothstep(0.62, 0.95, sd + (sn - 0.5) * 0.95));
      near = max(near, 1.0 - smoothstep(0.7, 1.9, sd));
    }
  }
  float fleck = smoothstep(0.74, 0.80, sN(sp * 120.0)) * near;   // spatter thrown round the wound
  soak = max(soak, fleck);
#if BURN_KIND == 1
  // on bare skin it's thin and bright, patchy where it has smeared
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.15, 0.001, 0.003), vec3(0.34, 0.006, 0.008), sn), soak * (0.72 + 0.24 * smoothstep(0.35, 0.6, sN(sp * 150.0))));
#else
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.10, 0.001, 0.003), vec3(0.24, 0.004, 0.008), sn), soak * 0.93);
#endif
}
if (uPeeled > 0.5) {
  // the skin's been pulled off here: wet red muscle, with scraps of fat and white tissue left on it
  vec3 pq = vSoak + 50.0;
  float pn = 0.6 * sN(pq * 40.0) + 0.4 * sN(pq * 130.0), pd = 1.0;
  for (int i = 0; i < ${PEELS}; i++) {
    float w = uPeelA[i].w;
    if (w > 0.0) {
      vec3 e = uPeelB[i].xyz - uPeelA[i].xyz; float l = dot(e, e), k = l > 1e-7 ? dot(vSoak - uPeelA[i].xyz, e) / l : 0.0, ahead = (k - 1.0) * sqrt(l);
      if (uPeelB[i].w > 0.5) { float L = sqrt(l); pd = min(pd, max(-k * L - 0.03, (k - 1.0) * L)); }   // all the way round
      else { k = clamp(k, 0.0, 1.0); pd = min(pd, max(length(vSoak - uPeelA[i].xyz - e * k) - w * (0.5 + 0.5 * smoothstep(0.0, 0.28, k)), ahead)); }   // straight across where it's still attached
    }
  }
  pd += (pn - 0.5) * 0.013;
  if (pd < 0.014) {
    // bundles of fibres, and the fine strands in them, wandering a little as they go
    vec3 fq = pq + 0.010 * vec3(sN(pq * 21.0), 0.0, sN(pq * 21.0 + 5.0));
    float bun = sN(fq * vec3(150.0, 9.0, 150.0)), strand = sN(fq * vec3(760.0, 34.0, 760.0)), hair = sN(fq * vec3(1700.0, 70.0, 1700.0));
    float fib = 0.40 * bun + 0.38 * strand + 0.22 * hair, groove = smoothstep(0.30, 0.14, bun);
    vec3 pc = mix(vec3(0.115, 0.004, 0.007), vec3(0.46, 0.046, 0.040), smoothstep(0.25, 0.75, fib));
    pc *= 1.0 - 0.65 * groove;
    // the thin white sheet that covers it, in shreds
    float sheet = smoothstep(0.60, 0.72, sN(fq * vec3(70.0, 16.0, 70.0) + 4.0)) * (0.35 + 0.65 * strand);
    pc = mix(pc, vec3(0.62, 0.34, 0.31), sheet * 0.55);
    // beads of fat left behind, most of them along the edges
    float where = sN(pq * 62.0 + 9.0) + 0.24 * smoothstep(-0.012, 0.0, pd) + 0.14 * (sN(pq * 170.0) - 0.5);
    float scrap = smoothstep(0.74, 0.80, where);
    if (scrap > 0.01) { vec2 bead = sV(pq * 330.0); pc = mix(pc, mix(vec3(0.34, 0.10, 0.03), mix(vec3(0.62, 0.37, 0.10), vec3(0.78, 0.56, 0.22), bead.y), smoothstep(0.02, 0.28, bead.x)), scrap); }
    // and blood over all of it
    float wetB = 0.6 * sN(pq * 33.0) + 0.4 * sN(pq * 120.0);
    pc = mix(pc, vec3(0.12, 0.001, 0.003), smoothstep(0.50, 0.68, wetB) * 0.8);
    pc = mix(pc, vec3(0.52, 0.18, 0.15), smoothstep(-0.0018, 0.0, pd));
    peelM = smoothstep(0.0007, -0.0007, pd);
    diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(0.42, 0.06, 0.07), vec3(1.0), smoothstep(0.0, 0.013, pd)), pc, peelM);
    burnH = mix(burnH, 0.0009 * bun + 0.00035 * strand + 0.0009 * scrap - 0.0016, peelM);
    burnGlow *= 1.0 - peelM;
  }
}
#ifdef HOLES
{
  // torn right through: gone inside the hole, and raw, fatty and soaked round its edge
  vec3 hq = vSoak + 50.0;
  float hn = 0.5 * sN(hq * 30.0) + 0.3 * sN(hq * 85.0) + 0.2 * sN(hq * 230.0), hd = holeAt(vSoak, 1.0);
  hd += (hn - 0.5) * min(0.052, holeR * 1.15);
  if (hd < 0.0) discard;
  vec3 raw = mix(vec3(0.62, 0.36, 0.12), vec3(0.30, 0.012, 0.016), smoothstep(0.0, 0.0045, hd + 0.008 * (sN(hq * 60.0) - 0.55)));
  raw = mix(raw, vec3(0.13, 0.002, 0.004), smoothstep(0.004, 0.012, hd));
  diffuseColor.rgb = mix(raw, diffuseColor.rgb, smoothstep(0.010, 0.026, hd + 0.012 * hn));
}
#endif
#ifdef KERF
{
  // a saw cut: a slot right through the skin, ragged and bloody along its edges
  float kn = sN((vSoak + 50.0) * 170.0) - 0.5;   // (its edges only ever hang over the slot, never open it wider)
  float kd = max(abs(vSoak.y - uKerf.x) - uKerf.y + (kn + 0.5) * 0.0022, uKerf.z - dot(vSoak.xz, uKerfN));
  if (kd < 0.0) discard;
  diffuseColor.rgb = mix(vec3(0.22, 0.004, 0.008), diffuseColor.rgb, smoothstep(0.001, 0.010, kd + 0.004 * kn));
}
#endif`);
    };
    mat.defines = { BURN_KIND: kind, ...(this.cut ? { HOLES: 1 } : {}), ...(this.kerf ? { KERF: 1 } : {}) };
    const key = 'soak' + kind + (this.cut ? 'h' : '') + (this.kerf ? 'k' : '');
    mat.customProgramCacheKey = () => key;
    mat.needsUpdate = true;
  }
  // a wound at (x, y, z) in the part's own space, spreading to r metres
  add(x, y, z, r, time) {
    for (let i = 0; i < this.size.length; i++) {
      // a second wound in the same place makes that stain bigger
      if (tmpM.set(x, y, z).distanceTo(this.spots[i]) < Math.min(r, this.size[i]) * 0.5) { this.size[i] = Math.min(0.2, Math.max(r, this.size[i]) * 1.15); return; }
    }
    const i = this.next; this.next = (i + 1) % SPOTS;
    this.spots[i].set(x, y, z, r * 0.35); this.size[i] = r; this.born[i] = time; this.on.value = 1;
  }
  // a bruise at (x, y, z) in the part's own space, r metres across its middle
  bruise(x, y, z, r, time) {
    for (const h of this.hits) if (tmpM.set(x, y, z).distanceTo(this.marks[h.i]) < Math.min(r, h.r) * 0.6) { h.r = Math.min(0.11, Math.max(r, h.r) * 1.12); return; }   // hit again: it spreads
    const i = this.hits.length < MARKS ? this.hits.length : this.hits.reduce((a, b) => b.born < a.born ? b : a).i;
    this.hits[i] = { i, r, born: time };
    this.marks[i].set(x, y, z, r * 0.5); this.bruised.value = 1;
  }
  // room for one more? Returns which, or -1.
  peelSlot() { return this.peelN < PEELS ? this.peelN++ : -1; }
  // skin gone from a to b, w either side (or all the way round)
  peel(i, a, b, w, round) {
    if (i < 0) return;
    this.peelA[i].set(a.x, a.y, a.z, w); this.peelB[i].set(b.x, b.y, b.z, round ? 1 : 0); this.peeled.value = 1;
  }
  // the same bare patches on a piece whose middle has moved
  copyPeels(other, dx, dy) {
    for (let i = 0; i < this.peelN; i++) { other.peelA[i].copy(this.peelA[i]); other.peelB[i].copy(this.peelB[i]); for (const v of [other.peelA[i], other.peelB[i]]) { v.x += dx; v.y += dy; } }
    other.peelN = this.peelN; other.peeled.value = this.peeled.value;
  }
  // a limb has been broken in two: each half keeps the bruises near it
  splitBruises(other, dn, uq) {
    this.copyPeels(other, 0, -dn);
    for (let i = 0; i < this.peelN; i++) { this.peelA[i].y -= uq; this.peelB[i].y -= uq; }
    for (const h of this.hits) {
      const m = this.marks[h.i];
      other.marks[h.i].set(m.x, m.y - dn, m.z, m.w); other.hits[h.i] = { ...h }; other.bruised.value = 1;
      m.y -= uq;
    }
  }
  // one more drop on the player: stains grow little by little, and never vanish to make room for new ones
  wet(x, y, z, r, time, most) {
    let best = -1, bd = Infinity;
    for (let i = 0; i < this.size.length; i++) { const d = tmpM.set(x, y, z).distanceTo(this.spots[i]); if (d < bd) { bd = d; best = i; } }
    if (best >= 0 && (bd < this.size[best] * 0.7 || this.size.length >= SPOTS)) { this.size[best] = Math.min(most, this.size[best] + r * 0.12); return; }
    this.add(x, y, z, r, time);
  }
  // carry the stains over to a piece cut from this part, whose origin has moved
  copyTo(other, dx, dy, time) {
    for (let i = 0; i < this.size.length; i++) other.add(this.spots[i].x + dx, this.spots[i].y + dy, this.spots[i].z, this.size[i], time - 10);
  }
  update(time) {
    if (!this.on.value && this.burn.value <= 0 && !this.cut && !this.kerf && !this.bruised.value && !this.peeled.value) return;
    for (const h of this.hits) {
      const age = time - h.born;
      this.marks[h.i].w = h.r * (0.5 + 0.5 * Math.min(1, Math.max(0, age / 5))); this.ages[h.i] = Math.min(1, Math.max(0, age / 16));
    }
    for (let i = 0; i < this.size.length; i++) {
      const k = Math.min(1, Math.max(0, (time - this.born[i]) / 7));
      this.spots[i].w = this.size[i] * (0.35 + 0.65 * Math.sqrt(k));
    }
    this.mesh.updateWorldMatrix(true, false);
    this.inv.copy(this.mesh.matrixWorld).invert();
    // the player's arms and legs are stretched to length: measure in real metres
    if (this.metres) this.inv.premultiply(sclM.makeScale(tmpM.setFromMatrixScale(this.mesh.matrixWorld).x, tmpM.y, tmpM.z));
  }
  dispose() { for (const m of this.mats) m.dispose(); }
  clear() { this.peeled.value = 0; this.peelN = 0; for (const v of this.peelA) v.w = 0; this.bruised.value = 0; this.hits.length = 0; for (const m of this.marks) m.w = 0; this.on.value = 0; this.burn.value = this.glow.value = 0; this.size.length = 0; this.next = 0; for (const v of this.spots) v.w = 0; }
}

// ---------------------------------------------------------------- wounds that wrap
// Cuts the patch of a body part's own surface that a wound covers, and lays the
// wound's picture over it, so the wound lies exactly on the skin and bends with
// it. geo: the part's shape. pos/quat: where the wound is in the part's space
// (its +z faces out). w, h: size in metres. Points come out in the wound's own
// space. Returns null if that spot isn't on the surface.
const wP = new THREE.Vector3(), wQ = new THREE.Quaternion(), wM = new THREE.Matrix4();
let vx = new Float32Array(0), vn_ = new Float32Array(0), vu = new Float32Array(0);
export function wrapWound(geo, pos, quat, w, h) {
  const P = geo.attributes.position, N = geo.attributes.normal, I = geo.index, count = P.count;
  if (vx.length < count * 3) { vx = new Float32Array(count * 3); vn_ = new Float32Array(count * 3); vu = new Float32Array(count * 2); }
  wQ.copy(quat).invert();
  {
    // (this runs for every wound, so it's done on the plain numbers)
    const m = wM.makeRotationFromQuaternion(wQ).elements, p = P.array, n = N.array, px = pos.x, py = pos.y, pz = pos.z;
    for (let k = 0, e = count * 3; k < e; k += 3) {
      const x = p[k] - px, y = p[k + 1] - py, z = p[k + 2] - pz, a = n[k], b = n[k + 1], c = n[k + 2];
      vx[k] = m[0] * x + m[4] * y + m[8] * z; vx[k + 1] = m[1] * x + m[5] * y + m[9] * z; vx[k + 2] = m[2] * x + m[6] * y + m[10] * z;
      vn_[k] = m[0] * a + m[4] * b + m[8] * c; vn_[k + 1] = m[1] * a + m[5] * b + m[9] * c; vn_[k + 2] = m[2] * a + m[6] * b + m[10] * c;
    }
  }
  const tris = I ? I.count : count, ia = I?.array, at = I ? k => ia[k] : k => k;
  // where the surface really is, straight under the middle of the wound
  let z0 = null;
  for (let k = 0; k < tris; k += 3) {
    const a = at(k) * 3, b = at(k + 1) * 3, c = at(k + 2) * 3;
    const abx = vx[b] - vx[a], aby = vx[b + 1] - vx[a + 1], acx = vx[c] - vx[a], acy = vx[c + 1] - vx[a + 1], det = abx * acy - acx * aby;
    if (det < 1e-12) continue;   // facing away
    const u = (-vx[a] * acy + vx[a + 1] * acx) / det, v = (vx[a] * aby - vx[a + 1] * abx) / det;
    if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
    const z = vx[a + 2] + u * (vx[b + 2] - vx[a + 2]) + v * (vx[c + 2] - vx[a + 2]);
    if (Math.abs(z) < 0.06 && (z0 === null || z > z0)) z0 = z;
  }
  if (z0 === null) return null;
  // measure along the surface, not straight across, so the picture doesn't smear down the sides
  for (let i = 0; i < count; i++) {
    const x = vx[i * 3], y = vx[i * 3 + 1], z = vx[i * 3 + 2] - z0, l = Math.hypot(x, y), k = l > 1e-5 ? Math.hypot(l, z) / l : 1;
    vu[i * 2] = x * k / w; vu[i * 2 + 1] = y * k / h;
  }
  const depth = Math.max(w, h) * 0.75 + 0.004, pos2 = [], nor = [], uv = [];
  for (let k = 0; k < tris; k += 3) {
    const i0 = at(k), i1 = at(k + 1), i2 = at(k + 2);
    // most of them are nowhere near it
    if (vn_[i0 * 3 + 2] + vn_[i1 * 3 + 2] + vn_[i2 * 3 + 2] < 0.15) continue;
    const u0 = vu[i0 * 2], u1 = vu[i1 * 2], u2 = vu[i2 * 2], w0 = vu[i0 * 2 + 1], w1 = vu[i1 * 2 + 1], w2 = vu[i2 * 2 + 1];
    if ((u0 < -0.5 && u1 < -0.5 && u2 < -0.5) || (u0 > 0.5 && u1 > 0.5 && u2 > 0.5) || (w0 < -0.5 && w1 < -0.5 && w2 < -0.5) || (w0 > 0.5 && w1 > 0.5 && w2 > 0.5)) continue;
    const ids = [i0, i1, i2];
    let uLo = 9, uHi = -9, vLo = 9, vHi = -9, zHi = -9, nz = 0;
    for (const i of ids) {
      uLo = Math.min(uLo, vu[i * 2]); uHi = Math.max(uHi, vu[i * 2]); vLo = Math.min(vLo, vu[i * 2 + 1]); vHi = Math.max(vHi, vu[i * 2 + 1]);
      zHi = Math.max(zHi, vx[i * 3 + 2] - z0); nz += vn_[i * 3 + 2];
    }
    if (uHi < -0.5 || uLo > 0.5 || vHi < -0.5 || vLo > 0.5 || zHi < -depth || nz < 0.15) continue;
    // [u, v, x, y, z, nx, ny, nz] per corner, trimmed to the picture's four edges
    let poly = ids.map(i => [vu[i * 2], vu[i * 2 + 1], vx[i * 3], vx[i * 3 + 1], vx[i * 3 + 2], vn_[i * 3], vn_[i * 3 + 1], vn_[i * 3 + 2]]);
    for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const A0 = poly[i], B0 = poly[(i + 1) % poly.length], da = 0.5 - sg * A0[ax], db = 0.5 - sg * B0[ax];
        if (da >= 0) out.push(A0);
        if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push(A0.map((q, j) => q + (B0[j] - q) * t)); }
      }
      poly = out;
      if (!poly.length) break;
    }
    for (let i = 1; i + 1 < poly.length; i++) for (const c of [poly[0], poly[i], poly[i + 1]]) {
      uv.push(c[0] + 0.5, c[1] + 0.5);
      pos2.push(c[2] + c[5] * 0.0006, c[3] + c[6] * 0.0006, c[4] + c[7] * 0.0006);   // a hair's breadth off it, so the two don't flicker
      nor.push(c[5], c[6], c[7]);
    }
  }
  if (!pos2.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos2, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

// ---------------------------------------------------------------- a cut throat
// A neck with a real cut in the front of it, curving up towards the ears, plus
// the raw inside of the cut as a second shape made of the very same triangles,
// so it can't flicker. r, len: the capsule it replaces (its +z is the front).
const throats = {};
export function throatShapes(r, len) {
  return throats[r.toFixed(4) + '_' + len.toFixed(3)] ??= (() => {
    const k = r / 0.054, COLS = 36, A = Math.PI * 4 / 9, H = 0.0205 * k, DEEP = 0.019 * k, half = len / 2, upper = half + 0.03 * k;
    const bend = a => 0.018 * k + 0.009 * k * Math.min(1.4, (a / A) ** 2);
    const rows = [];   // [how far up from the cut's lower edge to its upper one, or a fixed height]
    for (let i = 0; i <= 4; i++) rows.push({ y: -half - r * Math.cos(i / 4 * Math.PI / 2) });
    const first = rows.length;
    for (let i = 0; i <= 10; i++) rows.push({ v: i / 10 });
    const last = rows.length - 1;
    rows.push({ y: upper });   // straight up into the head, so there's no gap when it tips back
    for (let i = 1; i <= 4; i++) rows.push({ y: upper + r * Math.sin(i / 4 * Math.PI / 2) });
    const W = COLS + 1, pos = [], idx = [];
    for (const row of rows) for (let c = 0; c <= COLS; c++) {
      const a = (c / COLS - 0.5) * Math.PI * 2, y = row.v === undefined ? row.y : bend(a) + (row.v * 2 - 1) * H;
      const past = y > 0 ? y - upper : -y - half;   // how far into the rounded end
      let rr = past <= 0 ? r : Math.sqrt(Math.max(1e-8, r * r - past * past));
      if (row.v !== undefined && Math.abs(a) < A) rr -= DEEP * Math.sqrt(1 - (a / A) ** 2) * (1 - (row.v * 2 - 1) ** 2);
      pos.push(Math.sin(a) * rr, y, Math.cos(a) * rr);
    }
    for (let j = 0; j + 1 < rows.length; j++) for (let c = 0; c < COLS; c++) { const i = j * W + c; idx.push(i, i + 1, i + W + 1, i, i + W + 1, i + W); }
    const neck = new THREE.BufferGeometry();
    neck.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); neck.setIndex(idx); neck.computeVertexNormals();
    const N = neck.attributes.normal;
    for (let j = 0; j < rows.length; j++) {   // no seam up the back
      const a = j * W, b = a + COLS; wP.fromBufferAttribute(N, a).add(vB.fromBufferAttribute(N, b)).normalize();
      N.setXYZ(a, wP.x, wP.y, wP.z); N.setXYZ(b, wP.x, wP.y, wP.z);
    }
    const c0 = COLS / 2 - 8, cut = { p: [], n: [], u: [], i: [] };
    for (let j = first; j <= last; j++) for (let c = c0; c <= c0 + 16; c++) {
      const i = j * W + c;
      for (const q of [0, 1, 2]) { cut.p.push(pos[i * 3 + q] + N.array[i * 3 + q] * 0.0005); cut.n.push(N.array[i * 3 + q]); }
      cut.u.push((c - c0) / 16, rows[j].v);
    }
    for (let j = 0; j < last - first; j++) for (let c = 0; c < 16; c++) { const i = j * 17 + c; cut.i.push(i, i + 1, i + 18, i, i + 18, i + 17); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(cut.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(cut.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(cut.u, 2)); g.setIndex(cut.i);
    return { neck, cut: g };
  })();
}
const vB = new THREE.Vector3();

// ---------------------------------------------------------------- blood on you
// Splashes wrapped onto the player's own body and hands. Each part that gets hit
// has one extra shape holding all its splashes, so a soaked arm is still one
// draw. Oldest splashes go first.
const PER_PART = 12, MAX_PARTS = 32, bM = new THREE.Matrix4(), bQ = new THREE.Quaternion(), bN = new THREE.Vector3(), bU = new THREE.Vector3(), bX = new THREE.Vector3(), bP = new THREE.Vector3();
export class BodyBlood {
  constructor() { this.parts = new Map(); this.real = new WeakMap(); }
  // point, normal and dir (the way the drop was going) are in world space; size in metres
  add(mesh, point, normal, dir, size) {
    let part = this.parts.get(mesh);
    if (!part && this.parts.size >= MAX_PARTS) return false;
    // Arms and legs are unit shapes stretched to length, so work at real size and shrink back after.
    mesh.updateWorldMatrix(true, false);
    const sc = mesh.getWorldScale(new THREE.Vector3());
    let geo = mesh.geometry;
    if (sc.distanceToSquared(bP.set(1, 1, 1)) > 1e-6) {
      const was = this.real.get(mesh);
      if (was && was.sc.distanceToSquared(sc) < 1e-5) geo = was.geo;
      else { was?.geo.dispose(); geo = mesh.geometry.clone().scale(sc.x, sc.y, sc.z); this.real.set(mesh, { geo, sc }); }
    }
    mesh.getWorldQuaternion(bQ).invert();
    const pos = bP.copy(point).applyMatrix4(bM.copy(mesh.matrixWorld).invert()).multiply(sc);
    const n = bN.copy(normal).applyQuaternion(bQ).normalize();
    // its tail points the way it was going
    const u = bU.copy(dir).applyQuaternion(bQ), into = Math.abs(u.dot(n)) / Math.max(1e-5, u.length());
    u.addScaledVector(n, -u.dot(n));
    if (u.lengthSq() < 1e-6) u.set(n.y, n.z, n.x).addScaledVector(n, -(n.x * n.y + n.y * n.z + n.z * n.x));
    u.normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(bM.makeBasis(bX.crossVectors(u, n), u, n));
    const cell = into < 0.6 ? 2 : Math.random() < 0.5 ? 0 : 1, long = cell === 2 ? 1.5 : 1;
    const g = wrapWound(geo, pos, q, size, size * long);
    if (!g) return false;
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, at = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      at.fromBufferAttribute(P, i).applyQuaternion(q).add(pos).divide(sc); P.setXYZ(i, at.x, at.y, at.z);
      at.fromBufferAttribute(N, i).applyQuaternion(q).multiply(sc).normalize(); N.setXYZ(i, at.x, at.y, at.z);
      U.setXY(i, U.getX(i) * 0.5 + (cell & 1) * 0.5, U.getY(i) * 0.5 + (cell >> 1) * 0.5);
    }
    if (!part) {
      part = { mesh: new THREE.Mesh(new THREE.BufferGeometry(), bodySpatMat), list: [] };
      part.mesh.userData.spat = true; part.mesh.raycast = () => {};
      mesh.add(part.mesh); this.parts.set(mesh, part);
    }
    part.list.push(g);
    if (part.list.length > PER_PART) part.list.shift().dispose();
    const all = new THREE.BufferGeometry();
    for (const [name, w] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      const out = new Float32Array(part.list.reduce((a, x) => a + x.attributes[name].array.length, 0));
      let o = 0; for (const x of part.list) { out.set(x.attributes[name].array, o); o += x.attributes[name].array.length; }
      all.setAttribute(name, new THREE.BufferAttribute(out, w));
    }
    part.mesh.geometry.dispose(); part.mesh.geometry = all;
    return true;
  }
  // wash it off: everything, or only the parts inside root
  clear(root = null) {
    for (const [mesh, part] of this.parts) {
      if (root) { let o = mesh; while (o && o !== root) o = o.parent; if (!o) continue; }
      part.mesh.removeFromParent(); part.mesh.geometry.dispose(); for (const g of part.list) g.dispose();
      this.real.get(mesh)?.geo.dispose(); this.real.delete(mesh); this.parts.delete(mesh);
    }
  }
}

// ---------------------------------------------------------------- what's really in there
// Where everything sits in the trunk, in the torso's own space (metres, at normal
// size; +x is the dummy's right hand side). r = half-sizes.
export const ANATOMY = {
  heart: { kind: 'heart', at: [-0.022, 0.10, 0.030], r: [0.040, 0.048, 0.038] },
  lungR: { kind: 'lung', at: [0.082, 0.125, -0.004], r: [0.050, 0.098, 0.062], turn: Math.PI },
  lungL: { kind: 'lung', at: [-0.092, 0.125, -0.010], r: [0.046, 0.096, 0.060], turn: 0 },
  liver: { kind: 'liver', at: [0.045, -0.010, 0.026], r: [0.088, 0.040, 0.056], turn: Math.PI },
  stomach: { kind: 'stomach', at: [-0.066, -0.022, 0.034], r: [0.056, 0.044, 0.038] },
  kidneyR: { kind: 'kidney', at: [0.060, -0.078, -0.048], r: [0.022, 0.038, 0.020] },
  kidneyL: { kind: 'kidney', at: [-0.060, -0.070, -0.048], r: [0.022, 0.038, 0.020], turn: Math.PI },
  guts: { kind: 'guts', at: [0, -0.165, 0.022], r: [0.125, 0.088, 0.062] },
};
// a belly full of intestine, packed back and forth in two layers
const coilGeo = (() => {
  const pts = [];
  for (let layer = 0; layer < 2; layer++) for (let row = 0; row < 5; row++) for (let k = 0; k < 6; k++) {
    const flip = (row + layer) % 2 ? -1 : 1, j = layer ? 4 - row : row, x = flip * (k / 5 - 0.5) * 2;
    pts.push(new THREE.Vector3(x * (0.108 - 0.012 * Math.abs(j - 2)), 0.066 - j * 0.033 + 0.012 * Math.sin(k * 2.3 + j), (layer ? -0.022 : 0.026) + 0.012 * Math.cos(k * 1.9 + j * 1.3) - 0.018 * x * x));
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), L = curve.getLength(), g = new THREE.TubeGeometry(curve, 260, 0.0175, 8), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i) * L);
  return g;
})();
const organReal = {};
export function organShape(name) {
  const o = ANATOMY[name];
  if (o.kind === 'guts') return coilGeo;
  return organReal[name] ??= organGeos[o.kind].clone().rotateY(o.turn ?? 0).scale(...o.r);
}
export const organMat = name => ANATOMY[name].kind === 'guts' ? gutMat : organMats[ANATOMY[name].kind];

// The layers behind the skin: a wall of muscle, the bones, and the lining of the
// far side. All are cut away by the same holes, the deeper ones a little less.
const LAYER = [
  /* muscle */ `
  float hd = holeAt(vSoak, 0.84) + (n - 0.5) * min(0.045, holeR * 1.0) + 0.016 * (sN(hq * vec3(30.0, 120.0, 30.0) + 7.0) - 0.45);
  if (hd < 0.0) discard;
  // torn along its strands, which run a little differently from place to place
  vec3 fq = hq + 0.05 * vec3(0.0, sN(hq * 12.0), 0.0);
  float fib = 0.6 * sN(fq * vec3(26.0, 420.0, 40.0)) + 0.4 * sN(fq * vec3(9.0, 130.0, 14.0));
  c = mix(vec3(0.085, 0.003, 0.005), vec3(0.50, 0.060, 0.048), smoothstep(0.22, 0.78, fib));
  c = mix(c, vec3(0.70, 0.40, 0.33), smoothstep(0.72, 0.8, sN(hq * vec3(9.0, 60.0, 12.0))) * 0.5);
  c = mix(vec3(0.60, 0.22, 0.17), c, smoothstep(0.0, 0.0025, hd));
  c = mix(c, vec3(0.13, 0.001, 0.003), smoothstep(0.45, 0.7, 0.7 * sN(hq * 26.0) + 0.3 * n) * 0.85);`,
  /* lining */ `
  if (holeAt(vSoak, 0.78) + (n - 0.5) * min(0.045, holeR * 1.0) < 0.0) discard;
  c = mix(vec3(0.045, 0.002, 0.003), vec3(0.17, 0.020, 0.020), sN(hq * 26.0));
  c = mix(c, vec3(0.22, 0.05, 0.045), smoothstep(0.35, 0.9, sin(vSoak.y * 155.0 + 9.0 * abs(vSoak.x))) * step(-0.08, vSoak.y) * 0.6);
  c = mix(c, vec3(0.30, 0.02, 0.03), smoothstep(0.04, 0.0, abs(sN(hq * 17.0) - 0.5)) * 0.6);`,
  /* bone */ `
  float hd = holeAt(vSoak, 0.68) + (n - 0.5) * min(0.03, holeR * 0.8);
  if (hd < 0.0) discard;
  c = mix(vec3(0.62, 0.50, 0.36), vec3(0.80, 0.72, 0.56), n);
  c = mix(vec3(0.34, 0.02, 0.02), c, smoothstep(0.001, 0.005, hd));   // marrow where it's snapped
  c = mix(c, vec3(0.30, 0.012, 0.016), smoothstep(0.24, 0.56, 0.7 * sN(hq * 34.0) + 0.3 * n) * 0.9);`,
];
function layerMat(k, soak) {
  const m = new THREE.MeshPhongMaterial({ specular: 0x5e5050, shininess: 55, side: [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide][k] });
  m.onBeforeCompile = sh => {
    sh.uniforms.uSoakInv = { value: soak.inv }; sh.uniforms.uHoleA = { value: soak.cut.a }; sh.uniforms.uHoleB = { value: soak.cut.b };
    sh.vertexShader = 'uniform mat4 uSoakInv;\nvarying vec3 vSoak;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvSoak = (uSoakInv * modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vSoak;\n' + NOISE_GLSL + HOLE_GLSL + '\n' + sh.fragmentShader.replace('#include <color_fragment>', `
vec3 hq = vSoak + 50.0, c; float n = 0.5 * sN(hq * 30.0) + 0.3 * sN(hq * 85.0) + 0.2 * sN(hq * 230.0);
${LAYER[k]}
diffuseColor.rgb = c;`);
  };
  m.customProgramCacheKey = () => 'layer' + k;
  return m;
}
const oA = new THREE.Vector3(), oB = new THREE.Vector3(), oC = new THREE.Vector3();
// The holes in one body, and everything you can see through them.
export class Opening {
  constructor(torso, soak, bones) {
    this.a = Array.from({ length: HOLES }, () => new THREE.Vector4(0, 0, 0, 0)); this.b = Array.from({ length: HOLES }, () => new THREE.Vector3());
    this.n = 0; this.max = [];
    soak.cut = this; soak.attach(torso.material, 0); soak.mats = [...new Set(soak.mats)];
    this.mats = [0, 1, 2].map(k => layerMat(k, soak));
    this.group = new THREE.Group(); torso.add(this.group);
    const wall = this.wall = new THREE.Mesh(torso.geometry, this.mats[0]), lining = this.lining = new THREE.Mesh(torso.geometry, this.mats[1]), cage = this.cage = new THREE.Mesh(bones, this.mats[2]);
    wall.scale.set(0.975, 0.99, 0.945); lining.scale.set(0.965, 0.985, 0.93); cage.scale.set(0.96, 0.95, 0.93);
    this.group.add(wall, lining, cage);
  }
  // a new hole, or one that's already there torn wider
  add(a, b, r, most = 0.085) {
    for (let i = 0; i < this.n; i++) {
      if (this.dist(i, a) < 0.35 * r && this.dist(i, b) < 0.35 * r) { this.a[i].w = Math.min(Math.max(this.max[i], most), Math.max(this.a[i].w, r) + 0.005); return i; }
    }
    // out of room: the closest one grows to take it in
    if (this.n === HOLES) {
      let best = 0; for (let i = 1; i < HOLES; i++) if (this.dist(i, a) < this.dist(best, a)) best = i;
      if (this.dist(best, a) < 0.06) this.a[best].w = Math.min(this.max[best], this.a[best].w + 0.006);
      return best;
    }
    const i = this.n++;
    this.a[i].set(a.x, a.y, a.z, r); this.b[i].copy(b); this.max[i] = most;
    return i;
  }
  // from p (in the torso's space) to the edge of hole i
  dist(i, p) {
    oA.set(this.a[i].x, this.a[i].y, this.a[i].z); oB.subVectors(this.b[i], oA); oC.subVectors(p, oA);
    const l = oB.lengthSq(), t = l > 1e-7 ? Math.max(0, Math.min(1, oC.dot(oB) / l)) : 0;
    return oC.addScaledVector(oB, -t).length() - this.a[i].w;
  }
  edge(p) { let d = 9; for (let i = 0; i < this.n; i++) d = Math.min(d, this.dist(i, p)); return d; }
  dispose() { this.group.removeFromParent(); for (const m of this.mats) m.dispose(); }
}

// ---------------------------------------------------------------- things being forced out of shape
const pD = new THREE.Vector3(), pK = new THREE.Vector3();
// Push a shape in at a point. at and inward (unit length) are in the shape's own
// space; if the shape is turned or moved, pass where it sits (pos, quat) and give
// at and inward in the space it sits in.
export function pressIn(geo, at, inward, depth, w, pos = null, quat = null) {
  const P = geo.attributes.position, inv = quat ? wQ.copy(quat).invert().clone() : null, raw = P.array, far = (2.6 * w) ** 2;
  let moved = false;
  for (let i = 0; i < P.count; i++) {
    if (!pos && (raw[i * 3] - at.x) ** 2 + (raw[i * 3 + 1] - at.y) ** 2 + (raw[i * 3 + 2] - at.z) ** 2 > far) continue;
    moved = true;
    pD.fromBufferAttribute(P, i);
    if (quat) pD.applyQuaternion(quat);
    if (pos) pD.add(pos);
    const d = pK.subVectors(pD, at).length() / w;
    if (d > 2.6) continue;
    // a bowl, with the edge of it pushed up a little
    const k = depth * (Math.exp(-d * d) - 0.16 * Math.exp(-(((d - 1.55) / 0.42) ** 2)));
    pD.addScaledVector(inward, k);
    if (pos) pD.sub(pos);
    if (inv) pD.applyQuaternion(inv);
    P.setXYZ(i, pD.x, pD.y, pD.z);
  }
  P.needsUpdate = true;
  return moved;
}
// smooth shading again after that, with no seam where a shape's edges meet
export function reshade(geo) {
  geo.computeVertexNormals();
  const P = geo.attributes.position.array, N = geo.attributes.normal.array, n = P.length / 3, first = new Map(), same = new Int32Array(n);
  // corners in the same place share one normal
  for (let i = 0, k = 0; i < n; i++, k += 3) {
    const id = (Math.round(P[k] * 1e4) + 8192) * 268435456 + (Math.round(P[k + 1] * 1e4) + 8192) * 16384 + Math.round(P[k + 2] * 1e4) + 8192, j = first.get(id);
    if (j === undefined) { first.set(id, i); same[i] = i; } else { same[i] = j; N[j * 3] += N[k]; N[j * 3 + 1] += N[k + 1]; N[j * 3 + 2] += N[k + 2]; }
  }
  for (let i = 0; i < n; i++) if (same[i] === i) { const k = i * 3, l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l; }
  for (let i = 0; i < n; i++) if (same[i] !== i) { const k = i * 3, j = same[i] * 3; N[k] = N[j]; N[k + 1] = N[j + 1]; N[k + 2] = N[j + 2]; }
  geo.attributes.normal.needsUpdate = true; geo.computeBoundingSphere();
}
// a snapped, splintered end of bone (points up +y, broken end at the top)
export const shardGeo = (() => {
  const g = new THREE.CylinderGeometry(0.0062, 0.0085, 0.062, 9, 6, true), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const y = P.getY(i), t = (y + 0.031) / 0.062, a = Math.atan2(P.getZ(i), P.getX(i));
    if (t > 0.8) P.setY(i, y + 0.013 * Math.sin(a * 2.0 + 0.7) + 0.007 * Math.sin(a * 5.0) - 0.004);
  }
  g.computeVertexNormals();
  return g;
})();

// ---------------------------------------------------------------- sawing through something
const stripMat = new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, specular: 0x6e6060, shininess: 60 });
const MEAT3 = [0.30, 0.020, 0.018], BONE3 = [0.66, 0.50, 0.36];
// The slot a saw leaves in a limb: cut faces either side, and at the bottom of it
// whatever there's still left to cut. n is the way the saw came from (x, z).
export class Kerf {
  constructor(mesh, soak, kind, y, nx, nz, r, bone, look) {
    this.mesh = mesh; this.soak = soak; this.kind = kind; this.r = r; this.bone = bone;
    this.k = new THREE.Vector4(y, 0.003, r, 0); this.n = new THREE.Vector2(nx, nz);
    soak.kerf = this; this._wire();
    const disc = new THREE.CircleGeometry(r * 0.978, 28);
    this.faces = [1, -1].map(s => { const m = new THREE.Mesh(disc, stumpMats[look]); m.rotation.x = s * Math.PI / 2; mesh.add(m); return m; });
    const g = this.strip = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(12 * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12 * 3), 3));
    g.setIndex([0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6, 8, 9, 10, 9, 11, 10]);
    this.floor = new THREE.Mesh(g, stripMat); this.floor.frustumCulled = false; mesh.add(this.floor);
    this.set(0);
  }
  _wire() { this.soak.attach(this.mesh.material, this.kind); this.soak.mats = [...new Set(this.soak.mats)]; }
  inBone(depth) { return Math.abs(1 - 2 * depth) < this.bone / this.r; }
  set(depth) {
    const r = this.r, off = r * (1 - 2 * depth), hw = 0.0034 + 0.0030 * depth, y = this.k.x, half = Math.sqrt(Math.max(0, r * r * 0.9 - off * off));
    this.k.y = hw; this.k.z = off;
    this.faces[0].position.y = y + hw; this.faces[1].position.y = y - hw;
    const b = Math.min(half, Math.abs(off) < this.bone ? Math.sqrt(this.bone ** 2 - off * off) : 0), xs = [-half, -b, -b, b, b, half];
    const P = this.strip.attributes.position, N = this.strip.attributes.normal, C = this.strip.attributes.color, n = this.n;
    for (let q = 0; q < 3; q++) for (let k = 0; k < 4; k++) {
      const i = q * 4 + k, x = xs[q * 2 + (k & 1)], c = q === 1 ? BONE3 : MEAT3;
      P.setXYZ(i, n.x * off - n.y * x, y + (k & 2 ? hw : -hw), n.y * off + n.x * x); N.setXYZ(i, n.x, 0, n.y); C.setXYZ(i, c[0], c[1], c[2]);
    }
    P.needsUpdate = N.needsUpdate = C.needsUpdate = true;
  }
  dispose() {
    for (const f of this.faces) f.removeFromParent();
    this.faces[0].geometry.dispose(); this.floor.removeFromParent(); this.strip.dispose();
    this.soak.kerf = null; this._wire();
  }
}
