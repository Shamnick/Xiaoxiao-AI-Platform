/** Fills the viewport with one oversized triangle, so no buffers are needed. */
export const AURORA_VERTEX_SHADER = `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`

/**
 * Night sky: two warped aurora curtains, twinkling stars and, with
 * `uFloor` at 1, a neon grid running towards the horizon.
 */
export const AURORA_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform vec2 uPointer;
uniform float uTime;
uniform float uFloor;
uniform float uFade;
out vec4 fragColor;

const vec3 CYAN = vec3(0.10, 0.86, 0.96);
const vec3 BLUE = vec3(0.07, 0.30, 1.00);
const vec3 VIOLET = vec3(0.49, 0.24, 0.98);
const vec3 MAGENTA = vec3(1.00, 0.26, 0.86);

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float sum = 0.0;
  float weight = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += weight * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    weight *= 0.5;
  }
  return sum;
}

// One round, softly twinkling star in some of the cells.
float stars(vec2 p) {
  vec2 cell = floor(p);
  float seed = hash(cell);
  if (seed < 0.72) return 0.0;
  vec2 centre = vec2(0.2) + 0.6 * vec2(hash(cell + 11.0), hash(cell + 29.0));
  float size = mix(0.018, 0.045, hash(cell + 47.0));
  float twinkle = 0.55 + 0.45 * sin(uTime * (0.5 + seed) + seed * 90.0);
  return exp(-pow(distance(fract(p), centre) / size, 2.0)) * twinkle;
}

// A sharp lower rim with light trailing upwards, streaked like a curtain.
float curtain(vec2 p, float height, float seed) {
  float drift = uTime * 0.045;
  float bend = fbm(vec2(p.x * 0.85 + drift + seed, seed * 3.1)) - 0.5;
  float ripple = noise(vec2(p.x * 3.4 - drift * 2.4, seed)) - 0.5;
  float rim = p.y - (height + bend * 0.95 + ripple * 0.07);
  float body = smoothstep(-0.05, 0.035, rim) * exp(-max(rim, 0.0) * 3.0);
  float ray = p.x * 13.0 + bend * 9.0 + drift * 3.0;
  float rays = 0.3 + 0.6 * noise(vec2(ray, seed)) + 0.4 * noise(vec2(ray * 3.7, seed + 5.0));
  return body * rays;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec2 p = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;
  p += uPointer * 0.03;

  vec3 color = mix(vec3(0.010, 0.016, 0.040), vec3(0.018, 0.030, 0.085), uv.y);

  float sweep = 0.5 + 0.5 * sin(p.x * 1.7 + uTime * 0.12);
  float back = curtain(p * 0.9 + vec2(3.0, 0.0), 0.02, 7.3);
  float front = curtain(p, -0.10, 1.7);
  color += back * mix(BLUE, VIOLET, sweep) * 0.62;
  color += front * mix(CYAN, BLUE, smoothstep(-0.9, 0.8, p.x + 0.35 * sin(uTime * 0.1))) * 0.62;
  color += front * front * MAGENTA * smoothstep(0.15, 0.95, sweep) * 0.35;

  color += stars(p * 26.0) * vec3(0.80, 0.92, 1.0);

  float horizon = -0.31;
  float depth = horizon - p.y;
  if (uFloor > 0.0 && depth > 0.0) {
    float z = 0.12 / max(depth, 0.0008);
    vec2 grid = vec2(p.x * z * 5.0, z * 2.2 + uTime * 0.35);
    vec2 width = fwidth(grid) * 1.25;
    vec2 edge = abs(fract(grid - 0.5) - 0.5);
    vec2 line = 1.0 - smoothstep(vec2(0.0), width, edge);
    vec2 halo = exp(-edge * 13.0);
    float far = smoothstep(0.004, 0.17, depth);
    vec3 neon = mix(CYAN, VIOLET, clamp(abs(p.x) * 1.15, 0.0, 1.0));
    color *= mix(1.0, 0.35, uFloor);
    color += uFloor * neon * far * (max(line.x, line.y) * 0.42 + max(halo.x, halo.y) * 0.13);
  }
  float glow = exp(-abs(p.y - horizon) * 46.0) + 0.28 * exp(-abs(p.y - horizon) * 9.0);
  color += uFloor * glow * mix(CYAN, MAGENTA, smoothstep(-0.6, 0.9, p.x)) * 0.55 * exp(-p.x * p.x * 1.1);

  color *= uFade;
  // Dither: without it the dark gradients show bands.
  color += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 160.0;
  fragColor = vec4(max(color, 0.0), 1.0);
}`
