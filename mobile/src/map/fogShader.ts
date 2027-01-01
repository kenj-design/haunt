/**
 * The shroud's shader, in Skia's language.
 *
 * A straight port of `FRAGMENT_SHADER` in `../src/components/HauntShader.tsx`,
 * so a place fogs over the same way on both. Change them together. `u_clear` is
 * the phone's own: 0 is fog as usual, 1 is fog that has lifted.
 */
export const FOG_SKSL = `
uniform float2 u_resolution;
uniform float u_time;
uniform float u_seed;
uniform float u_temperament;
uniform float2 u_shape[8];
uniform float u_shape_count;
uniform float u_clear;

float hash(float2 point) {
  point = fract(point * float2(123.34, 456.21));
  point += dot(point, point + 45.32 + u_seed);
  return fract(point.x * point.y);
}

// Each point of the noise swells and thins at its own pace, so the fog changes
// where it stands instead of being carried across.
float churn(float2 cell, float time) {
  float value = hash(cell);
  return abs(fract(value + time * (0.6 + 0.8 * fract(value * 17.0))) * 2.0 - 1.0);
}

float noise(float2 point, float time) {
  float2 cell = floor(point);
  float2 local = fract(point);
  local = local * local * (3.0 - 2.0 * local);

  float a = churn(cell, time);
  float b = churn(cell + float2(1.0, 0.0), time);
  float c = churn(cell + float2(0.0, 1.0), time);
  float d = churn(cell + float2(1.0, 1.0), time);
  return mix(mix(a, b, local.x), mix(c, d, local.x), local.y);
}

float fbm(float2 point, float time) {
  float value = 0.0;
  float amplitude = 0.5;
  float2x2 turn = float2x2(0.80, -0.60, 0.60, 0.80);
  for (int octave = 0; octave < 5; octave++) {
    value += amplitude * noise(point, time);
    point = turn * point * 2.03 + 13.7;
    amplitude *= 0.5;
    time *= 1.3;
  }
  return value;
}

// An eddy: turns what is near its middle, and leaves the rest alone.
float2 eddy(float2 point, float2 middle, float angle) {
  float2 from = point - middle;
  angle *= exp(-dot(from, from) * 5.0);
  float s = sin(angle);
  float c = cos(angle);
  return middle + float2(from.x * c - from.y * s, from.x * s + from.y * c);
}

// A slow loop, so nothing ever travels one way for good.
float2 wander(float time, float start) {
  return float2(sin(time * 0.13 + start), cos(time * 0.097 + start * 1.7)) * 0.3;
}

float segmentDistance(float2 point, float2 start, float2 end) {
  float2 segment = end - start;
  float lengthSquared = max(dot(segment, segment), 0.0001);
  float along = clamp(dot(point - start, segment) / lengthSquared, 0.0, 1.0);
  return length(point - (start + segment * along));
}

float2 shroudPoint(float2 point) {
  return float2((point.x * 2.0 - 1.0) * 0.68, ((1.0 - point.y) * 2.0 - 1.0) * 0.68);
}

half4 main(float2 at) {
  // Skia counts down from the top; the web's shader counts up from the bottom.
  float2 frag = float2(at.x, u_resolution.y - at.y);
  float2 point = (2.0 * frag - u_resolution.xy) / min(u_resolution.x, u_resolution.y);
  point *= 0.68;
  float radius = length(point);
  float motionRate = 1.0;
  float lobeMotion = 1.0;
  float fieldScale = 1.0;
  if (u_temperament > 2.5) {
    motionRate = 0.18;
    lobeMotion = 0.25;
  } else if (u_temperament > 1.5) {
    motionRate = 1.65;
    lobeMotion = 1.35;
  } else if (u_temperament > 0.5) {
    motionRate = 0.52;
    lobeMotion = 0.56;
    fieldScale = 1.16;
  }
  float time = u_time * motionRate;
  float phase = u_seed * 1.73;
  float turnover = time * 0.03;
  // Two eddies turning against each other, each in its own time.
  float2 flow = eddy(point, float2(-0.24, 0.14), sin(time * 0.17 + phase) * 0.36);
  flow = eddy(flow, float2(0.25, -0.16), sin(time * 0.125 + phase * 1.6) * -0.42);

  float broad = fbm(flow * 2.05 + wander(time, phase) + float2(u_seed * 0.73, -u_seed * 0.41), turnover * 0.7);
  float2 warp = float2(
    fbm(flow * 2.8 + float2(broad * 1.5, 0.0) + wander(time, phase + 2.1) + u_seed, turnover),
    fbm(flow * 2.8 + float2(0.0, broad * 1.35) + wander(time, phase + 4.2) - u_seed, turnover)
  );
  warp = (warp - 0.5) * 2.0;

  float cloud = fbm(flow * 3.4 + warp * 1.35 + wander(time, phase + 1.0), turnover);
  float veil = fbm(flow * 6.2 - warp * 0.92 + wander(time, phase + 3.1) + float2(u_seed * 1.9), turnover * 1.2);
  float vapor = fbm(flow * 9.4 + warp * 0.52 + wander(time, phase + 5.2) - u_seed, turnover * 1.4);

  float2 fluidPoint = point * fieldScale + warp * 0.12;
  float2 lobeA = float2(-0.20, -0.13) + float2(
    sin(time * 0.31 + phase),
    cos(time * 0.23 + phase * 1.3)
  ) * 0.075 * lobeMotion;
  float2 lobeB = float2(0.19, -0.08) + float2(
    cos(time * 0.27 + phase * 0.7),
    sin(time * 0.19 + phase * 1.8)
  ) * 0.068 * lobeMotion;
  float2 lobeC = float2(-0.08, 0.20) + float2(
    sin(time * 0.21 + phase * 1.4),
    cos(time * 0.29 + phase * 0.6)
  ) * 0.082 * lobeMotion;
  float2 lobeD = float2(0.22, 0.19) + float2(
    cos(time * 0.17 + phase * 1.9),
    sin(time * 0.25 + phase)
  ) * 0.06 * lobeMotion;

  float radiusA = 0.30 + hash(float2(u_seed, 3.0)) * 0.10;
  float radiusB = 0.27 + hash(float2(u_seed, 4.0)) * 0.11;
  float radiusC = 0.29 + hash(float2(u_seed, 5.0)) * 0.10;
  float radiusD = 0.24 + hash(float2(u_seed, 6.0)) * 0.10;
  float organicMist = max(
    max(
      1.0 - smoothstep(radiusA - 0.10, radiusA + 0.13, length(fluidPoint - lobeA)),
      1.0 - smoothstep(radiusB - 0.10, radiusB + 0.13, length(fluidPoint - lobeB))
    ),
    max(
      1.0 - smoothstep(radiusC - 0.10, radiusC + 0.13, length(fluidPoint - lobeC)),
      1.0 - smoothstep(radiusD - 0.10, radiusD + 0.13, length(fluidPoint - lobeD))
    )
  );
  organicMist *= 0.68 + smoothstep(0.22, 0.72, broad * 0.62 + cloud * 0.42) * 0.32;

  float hasDrawnShape = step(1.5, u_shape_count);
  float pathDistance = 4.0;
  for (int index = 0; index < 7; index++) {
    if (float(index) < u_shape_count - 1.0) {
      pathDistance = min(
        pathDistance,
        segmentDistance(point, shroudPoint(u_shape[index]), shroudPoint(u_shape[index + 1]))
      );
    }
  }
  float drawnMist = 1.0 - smoothstep(
    0.018,
    0.29 + (broad - 0.5) * 0.17,
    pathDistance
  );
  float shapeMist = mix(organicMist, drawnMist, hasDrawnShape);

  float lowFog = smoothstep(0.24, 0.72, broad * 0.58 + cloud * 0.58);
  float middleFog = smoothstep(0.28, 0.75, cloud * 0.67 + veil * 0.43);
  float thinFog = smoothstep(0.34, 0.73, veil * 0.64 + vapor * 0.38);
  float temperamentDensity = u_temperament > 0.5 && u_temperament < 1.5 ? 0.08 : 0.0;
  float restlessPulse = u_temperament > 1.5 && u_temperament < 2.5
    ? sin(u_time * 1.7 + phase) * 0.08
    : 0.0;
  float density = clamp(
    0.10 + temperamentDensity + restlessPulse + lowFog * 0.48 + middleFog * 0.42 + thinFog * 0.24,
    0.0,
    1.0
  );

  float luminance = 0.035 + density * 0.52;
  luminance += vapor * middleFog * 0.07;
  luminance += (veil - 0.5) * lowFog * 0.10;

  float grain = hash(floor(frag * 2.0) + floor(u_time * 22.0) + u_seed * 91.0) - 0.5;
  luminance += grain * (0.035 + density * 0.025);

  float3 smokeTint = float3(0.68, 0.79, 0.92);
  float3 smoke = smokeTint * luminance;
  float pockets = smoothstep(0.18, 0.78, density + (veil - 0.5) * 0.36);
  float alpha = shapeMist * (0.12 + pockets * 0.82);
  alpha *= 0.82 + thinFog * 0.18;
  // Nothing may reach the edge of its box, or the fog ends in a straight line.
  float2 edge = abs(2.0 * at / u_resolution - 1.0);
  alpha *= 1.0 - smoothstep(0.72, 1.0, max(edge.x, edge.y));
  // Lifts thin places first, from the middle out.
  alpha *= smoothstep(0.0, 0.3, cloud + radius * 0.6 + 0.3 - u_clear * 1.95);
  return half4(half3(smoke * alpha), half(alpha));
}
`
