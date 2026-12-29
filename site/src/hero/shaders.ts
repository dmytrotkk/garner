import { N } from './flow.ts'

export const columns = 400

const head = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`

const path = /* glsl */ `${head}
uniform sampler2D uPath;
layout(std140) uniform Frame {
  vec4 uView;
  vec3 uStops[15];
  vec3 uArea;
  float uReach, uScale, uThick, uPx, uFront, uTime, uDark, uGlass, uSize, uFade, uSpeed;
};

vec4 row(int r, float f) {
  float p = clamp(f, 0., 1.) * ${N - 1}.;
  int i = min(int(p), ${N - 2});
  return mix(texelFetch(uPath, ivec2(i, r), 0), texelFetch(uPath, ivec2(i + 1, r), 0), p - float(i));
}
vec4 at(int b, float x) { return row(b * 2, x / uReach * .5 + .5); }
float byArea(int b, float q) { return row(b * 2 + 1, q).x; }
vec4 clip(vec2 p) { return vec4((p.x + uView.z) / uView.x * 2. - 1., 1. - (p.y + uView.w) / uView.y * 2., 0., 1.); }

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

vec3 hue(int b, float x) {
  float tile = 51. * uScale;
  float far = uView.x * .5;
  int k = b * 5;
  float t = clamp((abs(x) - tile) / (far - tile), 0., 1.);
  vec3 cool = mix(uStops[k + 1], uStops[k], t);
  vec3 warm = t < .45 ? mix(uStops[k + 2], uStops[k + 3], t / .45) : mix(uStops[k + 3], uStops[k + 4], (t - .45) / .55);
  float c = x / tile;
  if (c < -1.) return cool;
  if (c > 1.) return warm;
  vec3 glow = vec3(.894, .996, .843);
  float g = c * 2.6;
  return g < 0. ? mix(glow, cool, smoothstep(0., 1., -g)) : mix(glow, warm, smoothstep(0., 1., g));
}
vec3 pale(vec3 c, float k) { return mix(c, vec3(1), k); }
vec3 deep(vec3 c, float k) { float m = max(c.r, max(c.g, c.b)); return mix(c, c * pow(c / m, vec3(1.3)) * .97, k); }

float lightness(vec3 c) {
  c = pow(c, vec3(2.2));
  vec3 l = pow(vec3(dot(c, vec3(.4122, .5363, .0514)), dot(c, vec3(.2119, .6807, .1074)), dot(c, vec3(.0883, .2817, .63))), vec3(1. / 3.));
  return dot(l, vec3(.2105, .7936, -.0041));
}
vec3 lighter(vec3 c, float k) { return pale(c, .36 * k); }
vec3 speck(vec3 c, float pick, float k) { return pick < mix(.12, .4, smoothstep(.68, .88, lightness(c))) ? deep(c, mix(.25, .65, k)) : lighter(c, mix(.55, 1., k)); }

vec3 ground(int b, float x, float v) {
  vec4 p = at(b, x);
  vec3 base = hue(b, x);
  float along = p.z * uArea[b] / (uThick * uThick) - uTime * .05;
  float n = noise(vec2(along * .55, v * 1.5 + float(b) * 7.)) * .6 + noise(vec2(along * 1.1, v * 4.5 + float(b) * 3.)) * .4;
  vec3 c = mix(deep(base, .34), pale(base, .24), smoothstep(.15, .85, n));
  return mix(base, c, .75 * uGlass * mix(.3, 1., smoothstep(24. * uScale, 24. * uScale + uThick * .5, p.y - p.x)));
}
`

const edge = /* glsl */ `
struct Edge { float d, w, across; vec2 n; };
Edge measure(int b, vec2 p) {
  vec4 c = at(b, p.x), l = at(b, p.x - 2.), r = at(b, p.x + 2.);
  float st = (r.x - l.x) / 4., sb = (r.y - l.y) / 4.;
  float kt = sqrt(1. + st * st), kb = sqrt(1. + sb * sb);
  float t = (p.y - c.x) / kt, u = (c.y - p.y) / kb;
  Edge e;
  e.w = (c.y - c.x) / (.5 * (kt + kb));
  e.across = clamp(t / e.w, 0., 1.);
  e.d = min(t, u);
  e.n = t < u ? vec2(st, -1.) / kt : vec2(-sb, 1.) / kb;

  float s = (st + sb) * .5, k = sqrt(1. + s * s), way = p.x < 0. ? -1. : 1.;
  float off = (p.y - (c.x + c.y) * .5) / k;
  float past = e.w * .5 - (uFront - way * p.x) * k + way * s * off;
  if (past > 0.) {
    float far = length(vec2(off, past));
    e.d = e.w * .5 - far;
    e.n = (off * vec2(-s, 1.) + past * way * vec2(1., s)) / (k * far);
  }
  return e;
}`

export const ribbon = {
  vertex: (margin: number) => /* glsl */ `${path}
out vec2 vP;
flat out int vB;
void main() {
  int b = gl_InstanceID;
  float x = mix(300. - uReach, uReach - 300., float(gl_VertexID >> 1) / ${columns}.);
  vec4 p = at(b, x);
  vP = vec2(x, mix(p.x - ${margin}., p.y + ${margin}., float(gl_VertexID & 1)));
  vB = b;
  gl_Position = clip(vP);
}`,
  ground: /* glsl */ `${path}
in vec2 vP;
flat in int vB;
out vec4 color;
void main() {
  vec4 p = at(vB, vP.x);
  color = vec4(ground(vB, vP.x, (vP.y - p.x) / (p.y - p.x)), 1.);
}`,
  shadow: /* glsl */ `${path}
${edge}
in vec2 vP;
flat in int vB;
out vec4 color;
void main() {
  Edge e = measure(vB, vP - vec2(0., uThick * .07));
  float soft = clamp(e.w * .3, 7., 34.);
  float a = smoothstep(-soft, soft * .6, e.d);
  vec3 c = deep(hue(vB, vP.x), 1.) * mix(.72, .25, uDark);
  color = vec4(c, a * a * mix(.3, .5, uDark) * uGlass);
}`,
  glass: /* glsl */ `${path}
${edge}
uniform sampler2D uScene;
in vec2 vP;
flat in int vB;
out vec4 color;
const vec2 light = vec2(-.42289, -.90618);
vec3 scene(vec2 p) { return texture(uScene, vec2((p.x + uView.z) / uView.x, 1. - (p.y + uView.w) / uView.y)).rgb; }
void main() {
  Edge e = measure(vB, vP);
  float alpha = smoothstep(-.6 * uPx, .6 * uPx, e.d);
  if (alpha <= 0.) discard;
  float bevel = clamp(e.w * .3, 5., 34.), h = 1. - clamp(e.d / bevel, 0., 1.);
  vec2 bend = -e.n * (1. - sqrt(max(1. - h * h, 0.))) * bevel * .26 * uGlass;
  vec3 c = vec3(scene(vP + bend * .9).r, scene(vP + bend).g, scene(vP + bend * 1.1).b);
  vec3 base = hue(vB, vP.x);
  float body = uGlass * mix(.35, 1., smoothstep(24. * uScale, 24. * uScale + uThick * .5, e.w));

  float facing = dot(e.n, light);
  float lit = max(facing, 0.) * h * h, shy = max(-facing, 0.) * h * h;
  c = mix(c, deep(base, 1.), shy * .42 * body);
  c = mix(c, pale(base, .75), lit * .46 * body);

  float p = at(vB, vP.x).z * uArea[vB] / (uThick * uThick);
  float wave = noise(vec2(p * .9 - uTime * .09, float(vB) * 11.));
  float sheen = exp(-pow((e.across - .24 - .07 * wave) / .085, 2.)) * smoothstep(.25, .85, wave);
  c = mix(c, vec3(1), sheen * .24 * body);
  float pool = exp(-pow((e.across - .83) / .09, 2.));
  c = mix(c, pale(base, .5), pool * .16 * body);

  float hair = max(1.1, e.w * .012);
  float glint = pow(abs(facing), 1.5);
  float shine = smoothstep(hair, hair * .25, abs(e.d - hair * .8)) * mix(.3 + .7 * glint, .16 + .5 * glint, smoothstep(-.3, .3, e.n.y));
  c = mix(c, pale(base, mix(.95, .8, uDark)), clamp(shine, 0., 1.) * mix(.85, .7, uDark) * uGlass);
  color = vec4(c, alpha);
}`,
}

const moving = /* glsl */ `${path}
struct Spot { vec2 p, t; float w; };
Spot spot(int b, float x, float lane) {
  vec4 c = at(b, x), l = at(b, x - 3.), r = at(b, x + 3.);
  float s = (mix(r.x, r.y, lane) - mix(l.x, l.y, lane)) / 6.;
  Spot o;
  o.p = vec2(x, mix(c.x, c.y, lane));
  o.t = normalize(vec2(1., s));
  o.w = (c.y - c.x) / sqrt(1. + s * s);
  return o;
}
uniform float uCore;
uniform sampler2D uIcon;
vec3 under(int b, vec2 p, float lane) {
  vec3 c = ground(b, p.x, lane);
  if (uCore < .5) return c;
  vec2 o = p / uScale;
  vec4 art = textureLod(uIcon, vec2(sign(o.x) * max(abs(o.x), 14.), o.y) / 128. + .5, 3.);
  return mix(c, art.rgb, art.a * smoothstep(51., 46., abs(o.x)));
}
vec4 random(uint k) {
  uvec4 v = uvec4(gl_InstanceID, k, 0, 0) * 1664525u + 1013904223u;
  for (int i = 0; i < 2; i++) {
    v.x += v.y * v.w;
    v.y += v.z * v.x;
    v.z += v.x * v.y;
    v.w += v.y * v.z;
    v ^= v >> 16u;
  }
  return vec4(v >> 8u) / 16777216.;
}
out vec2 vL;
out vec3 vS;
out vec3 vC;
`

const passed = /* glsl */ `${path}
uniform float uCore;
uniform sampler2D uIcon;
in vec2 vL;
in vec3 vS;
in vec3 vC;
out vec4 color;
float core() {
  if (uCore < .5) return uFade;
  vec2 p = vec2(gl_FragCoord.x * uPx - uView.z, uView.y - gl_FragCoord.y * uPx - uView.w) / uScale;
  float pill = length(vec2(p.x, max(abs(p.y) - 18., 0.))) - 11.;
  return smoothstep(.5, 1., texture(uIcon, p / 128. + .5).a) * smoothstep(0., 3., pill) * .85 * uFade;
}
`

export const dust = {
  vertex: /* glsl */ `${moving}
void main() {
  int b = gl_InstanceID % 3;
  vec2 corner = vec2(gl_VertexID >> 1, gl_VertexID & 1) * 2. - 1.;
  vec4 seed = random(0u), more = random(1u);
  float lane = .5 + (seed.y - .5) * .86;
  float slow = 1. - .55 * pow(abs(seed.y * 2. - 1.), 2.);
  float far = step(.982, seed.z);
  float q = fract(seed.x + uTime * uSpeed * uThick / uArea[b] * mix(slow, slow * .6, far));
  lane += (noise(vec2(q * 90., seed.w * 240.)) - .5) * .07;
  float x = byArea(b, q), wide = max(spot(b, x, .5).w, 1.);
  float grain = mix(.55, 1.5, pow(more.x, 3.)) + step(.93, more.x) * 1.1;
  float size = mix(grain, mix(3., 9., more.x) * sqrt(wide / uThick), far) * uSize;
  float edge = (size + 1.5) / wide;
  lane = clamp(lane, edge, 1. - edge);
  Spot s = spot(b, x, lane);
  float blink = .55 + .45 * sin(uTime * (1. + more.y * 2.5) + more.z * 6.283);
  vL = corner * (1. + uPx / size);
  vS = vec3(far, mix(blink, .2, far), size);
  if (uCore > .5) vS.y *= smoothstep(0., uThick, uFront - abs(x) - 40. * uScale);
  vC = speck(under(b, s.p, lane), more.w, more.y);
  gl_Position = clip(s.p + corner * (size + uPx));
}`,
  fragment: /* glsl */ `${passed}
void main() {
  float r = length(vL), e = uPx / vS.z;
  float a = smoothstep(1. + e, 1. - e, r) * mix(1., .55 + .45 * smoothstep(.55, 1., r), vS.x);
  color = vec4(vC, a * vS.y * core());
}`,
}

export const badge = {
  vertex: /* glsl */ `${path}
out vec2 vU;
void main() {
  vU = vec2(gl_VertexID >> 1, gl_VertexID & 1);
  gl_Position = clip((vU - .5) * 128. * uScale);
}`,
  fragment: /* glsl */ `${head}
uniform sampler2D uIcon;
in vec2 vU;
out vec4 color;
void main() { color = texture(uIcon, vU); }`,
}
