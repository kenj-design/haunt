/**
 * The fog that takes the screen as a haunt is left, in Skia's language.
 *
 * A straight port of `../src/components/ShroudEngulfShader.tsx`. Change them
 * together. Sizes are in points, so there is no pixel ratio to pass in.
 */
export const ENGULF_SKSL = `
uniform float2 u_resolution;
uniform float2 u_origin;
uniform float u_time;
uniform float u_progress;
/** Points of screen to each point drawn: it is drawn small, then stretched. */
uniform float u_shrink;

float hash(float2 point) {
  point = fract(point * float2(123.34, 456.21));
  point += dot(point, point + 45.32);
  return fract(point.x * point.y);
}

float noise(float2 point) {
  float2 cell = floor(point);
  float2 local = fract(point);
  local = local * local * (3.0 - 2.0 * local);
  float a = hash(cell);
  float b = hash(cell + float2(1.0, 0.0));
  float c = hash(cell + float2(0.0, 1.0));
  float d = hash(cell + float2(1.0, 1.0));
  return mix(mix(a, b, local.x), mix(c, d, local.x), local.y);
}

float fbm(float2 point) {
  float value = 0.0;
  float amplitude = 0.5;
  float2x2 turn = float2x2(0.80, -0.60, 0.60, 0.80);
  for (int octave = 0; octave < 5; octave++) {
    value += amplitude * noise(point);
    point = turn * point * 2.03 + 13.7;
    amplitude *= 0.5;
  }
  return value;
}

half4 main(float2 at) {
  if (u_progress <= 0.001) return half4(0.0);
  float2 diff = at * u_shrink - u_origin;
  // Skia counts down from the top; the web's shader counts up from the bottom.
  diff.y = -diff.y;
  float dist = length(diff);

  // Broad, slowly drifting layers create a veil rather than a bright cloud.
  float time = u_time * 0.16;
  float2 point = diff / 240.0;
  float2 drift = float2(time * 0.20, -time * 0.12);
  float broad = fbm(point * 0.82 + drift);
  float detail = fbm(point * 1.65 + float2(broad * 0.7, -time * 0.11));
  float mist = smoothstep(0.18, 0.72, broad * 0.7 + detail * 0.3);

  // The veil grows from the hold control, with a broad feathered edge.
  float spread = smoothstep(0.03, 0.95, u_progress);
  float radius = mix(24.0, length(u_resolution) * 1.15, spread);
  float edge = (broad - 0.45) * 65.0;
  float feather = 95.0 + radius * 0.20;
  float envelope = 1.0 - smoothstep(radius - feather, radius + feather, dist + edge);
  float alpha = envelope * smoothstep(0.02, 0.25, u_progress) * (0.18 + mist * 0.30);

  // Pale silver, with a narrow tonal range and no sharp grain.
  float luminance = 0.15 + mist * 0.12;
  float3 tint = float3(luminance * 0.96, luminance * 0.98, luminance);
  return half4(half3(tint * alpha), half(alpha));
}
`
