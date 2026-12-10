/**
 * The fog that swallows the screen when a haunt is released.
 *
 * A companion to `HoldToRelease`: it gathers in the orb as the press begins,
 * floods outward as the hold goes on, and once released it stays — a full,
 * living cover the drop screen's confirmation is read against. Separate from
 * `HauntShader` because it is driven by a progress value rather than by time
 * alone: the flood has to arrive exactly when the interaction does.
 *
 * It covers its own box rather than the window, which on a phone is the same
 * thing and inside the desktop phone frame is not.
 */
import { useEffect, useRef } from 'react'

interface ShroudEngulfShaderProps {
  holding: boolean
  released: boolean
  duration?: number
  onComplete?: () => void
}

const VERTEX_SHADER = `
  attribute vec2 a_position;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`

const FRAGMENT_SHADER = `
  precision highp float;

  uniform vec2 u_resolution;
  uniform vec2 u_origin;
  uniform float u_time;
  uniform float u_progress;
  uniform float u_dpr;

  float hash(vec2 point) {
    point = fract(point * vec2(123.34, 456.21));
    point += dot(point, point + 45.32);
    return fract(point.x * point.y);
  }

  float noise(vec2 point) {
    vec2 cell = floor(point);
    vec2 local = fract(point);
    local = local * local * (3.0 - 2.0 * local);

    float a = hash(cell);
    float b = hash(cell + vec2(1.0, 0.0));
    float c = hash(cell + vec2(0.0, 1.0));
    float d = hash(cell + vec2(1.0, 1.0));
    return mix(mix(a, b, local.x), mix(c, d, local.x), local.y);
  }

  float fbm(vec2 point) {
    float value = 0.0;
    float amplitude = 0.5;
    mat2 turn = mat2(0.80, -0.60, 0.60, 0.80);
    for (int octave = 0; octave < 5; octave++) {
      value += amplitude * noise(point);
      point = turn * point * 2.03 + 13.7;
      amplitude *= 0.5;
    }
    return value;
  }

  void main() {
    vec2 coord = gl_FragCoord.xy;
    vec2 diff = coord - u_origin;
    float dist = length(diff);

    if (u_progress <= 0.001) {
      gl_FragColor = vec4(0.0);
      return;
    }

    // Broad, slowly drifting layers create a veil rather than a bright cloud.
    float time = u_time * 0.16;
    vec2 point = diff / (240.0 * u_dpr);
    vec2 drift = vec2(time * 0.20, -time * 0.12);
    float broad = fbm(point * 0.82 + drift);
    float detail = fbm(point * 1.65 + vec2(broad * 0.7, -time * 0.11));
    float mist = smoothstep(0.18, 0.72, broad * 0.7 + detail * 0.3);

    // The veil grows from the hold control, with a broad feathered edge.
    float spread = smoothstep(0.03, 0.95, u_progress);
    float radius = mix(24.0 * u_dpr, length(u_resolution) * 1.15, spread);
    float edge = (broad - 0.45) * 65.0 * u_dpr;
    float feather = 95.0 * u_dpr + radius * 0.20;
    float envelope = 1.0 - smoothstep(radius - feather, radius + feather, dist + edge);
    float alpha = envelope * smoothstep(0.02, 0.25, u_progress) * (0.18 + mist * 0.30);

    // Pale silver, with a narrow tonal range and no sharp grain.
    float luminance = 0.15 + mist * 0.12;
    vec3 finalColor = vec3(luminance * 0.96, luminance * 0.98, luminance);

    gl_FragColor = vec4(finalColor * alpha, alpha);
  }
`

export function ShroudEngulfShader({
  holding,
  released,
  duration = 2200,
  onComplete,
}: ShroudEngulfShaderProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const animFrameRef = useRef<number | null>(null)
  const progressRef = useRef(0)
  const holdStartRef = useRef<number | null>(null)
  const completedRef = useRef(false)

  useEffect(() => {
    if (holding) {
      if (!holdStartRef.current) {
        holdStartRef.current = performance.now()
        completedRef.current = false
      }
    } else {
      holdStartRef.current = null
    }
  }, [holding])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const gl = canvas.getContext('webgl', { alpha: true, antialias: true })
    if (!gl) return

    const vertShader = gl.createShader(gl.VERTEX_SHADER)!
    gl.shaderSource(vertShader, VERTEX_SHADER)
    gl.compileShader(vertShader)

    const fragShader = gl.createShader(gl.FRAGMENT_SHADER)!
    gl.shaderSource(fragShader, FRAGMENT_SHADER)
    gl.compileShader(fragShader)

    const program = gl.createProgram()!
    gl.attachShader(program, vertShader)
    gl.attachShader(program, fragShader)
    gl.linkProgram(program)
    gl.useProgram(program)

    const positionBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    )

    const positionLocation = gl.getAttribLocation(program, 'a_position')
    gl.enableVertexAttribArray(positionLocation)
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0)

    const resolutionLocation = gl.getUniformLocation(program, 'u_resolution')
    const originLocation = gl.getUniformLocation(program, 'u_origin')
    const timeLocation = gl.getUniformLocation(program, 'u_time')
    const progressLocation = gl.getUniformLocation(program, 'u_progress')
    const dprLocation = gl.getUniformLocation(program, 'u_dpr')

    let lastTime = performance.now()
    const startTime = performance.now()

    const render = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1)
      lastTime = now

      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      // Measured every frame from the canvas itself: a window-sized buffer would
      // stretch the fog across a narrower frame and put its origin somewhere the
      // orb isn't. Re-measuring also means a resize needs no listener.
      const box = canvas.getBoundingClientRect()
      const renderWidth = Math.round(box.width * dpr)
      const renderHeight = Math.round(box.height * dpr)
      if (renderWidth === 0 || renderHeight === 0) {
        animFrameRef.current = requestAnimationFrame(render)
        return
      }

      if (canvas.width !== renderWidth || canvas.height !== renderHeight) {
        canvas.width = renderWidth
        canvas.height = renderHeight
        gl.viewport(0, 0, renderWidth, renderHeight)
      }

      // Calculate hold progress
      if (holding && holdStartRef.current) {
        const elapsed = now - holdStartRef.current
        const rawP = Math.min(elapsed / duration, 1.0)
        progressRef.current = Math.min(1.0, progressRef.current + (rawP - progressRef.current) * 0.28)
        if (rawP >= 1.0 && !completedRef.current) {
          completedRef.current = true
          if (onComplete) onComplete()
        }
      } else if (released) {
        progressRef.current = 1.0
      } else {
        progressRef.current = Math.max(0, progressRef.current - dt * 3.4)
      }

      const p = progressRef.current

      // The fog comes out of the orb, so the origin is the orb's centre in this
      // canvas's own coordinates — and GL counts y upward from the bottom.
      let originX = renderWidth / 2
      let originY = renderHeight * 0.22
      const orb = canvas.closest('.mystic-ritual-talisman')
      if (orb) {
        const rect = orb.getBoundingClientRect()
        originX = (rect.left + rect.width / 2 - box.left) * dpr
        originY = (box.bottom - (rect.top + rect.height / 2)) * dpr
      }

      gl.useProgram(program)
      gl.uniform2f(resolutionLocation, renderWidth, renderHeight)
      gl.uniform2f(originLocation, originX, originY)
      gl.uniform1f(timeLocation, (now - startTime) * 0.001)
      gl.uniform1f(progressLocation, p)
      gl.uniform1f(dprLocation, dpr)

      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, 6)

      animFrameRef.current = requestAnimationFrame(render)
    }

    animFrameRef.current = requestAnimationFrame(render)

    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current)
      }
      gl.deleteProgram(program)
      gl.deleteShader(vertShader)
      gl.deleteShader(fragShader)
      gl.deleteBuffer(positionBuffer)
    }
  }, [holding, released, duration, onComplete])

  return (
    <canvas
      ref={canvasRef}
      className="shroud-engulf pointer-events-none fixed inset-0 z-50 h-full w-full"
      aria-hidden="true"
    />
  )
}
