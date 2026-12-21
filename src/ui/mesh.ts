import { getShaderColorFromString, meshGradientFragmentShader } from '@paper-design/shaders'
import { useEffect, useRef } from 'react'

type Mesh = { colors: readonly string[]; frame: number; rotation: number; speed: number }

type View = {
  mesh: Mesh
  output: CanvasRenderingContext2D
  width: number
  height: number
  time: number
  shown: boolean
}

const vertex = `#version 300 es
precision mediump float;
uniform vec2 u_resolution;
uniform float u_rotation;
out vec2 v_objectUV;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.;
  gl_Position = vec4(corner, 0., 1.);
  float turn = radians(u_rotation);
  mat2 rotate = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  v_objectUV = rotate * (corner * .5 * u_resolution / min(u_resolution.x, u_resolution.y));
}`

const views = new Map<Element, View>()

function program(gl: WebGL2RenderingContext) {
  const linked = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, meshGradientFragmentShader],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) continue
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(linked, shader)
  }
  gl.linkProgram(linked)
  gl.useProgram(linked)
  const at = (name: string) => gl.getUniformLocation(linked, name)
  gl.uniform1f(at('u_distortion'), 0.8)
  gl.uniform1f(at('u_swirl'), 0.1)
  return {
    colors: at('u_colors'),
    count: at('u_colorsCount'),
    rotation: at('u_rotation'),
    resolution: at('u_resolution'),
    time: at('u_time'),
  }
}

function renderer() {
  const surface = document.createElement('canvas')
  const gl = surface.getContext('webgl2', { antialias: false, depth: false, stencil: false })
  if (!gl) return null
  let uniforms = program(gl)
  let last = 0
  let frame = 0

  const draw = ({ mesh, output, width, height, time }: View) => {
    if (!width || !height || gl.isContextLost()) return
    if (surface.width < width) surface.width = width
    if (surface.height < height) surface.height = height
    gl.viewport(0, 0, width, height)
    gl.uniform2f(uniforms.resolution, width, height)
    gl.uniform1f(uniforms.rotation, mesh.rotation)
    gl.uniform4fv(uniforms.colors, mesh.colors.flatMap(getShaderColorFromString))
    gl.uniform1f(uniforms.count, mesh.colors.length)
    gl.uniform1f(uniforms.time, time / 1000)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (output.canvas.width !== width) output.canvas.width = width
    if (output.canvas.height !== height) output.canvas.height = height
    output.drawImage(surface, 0, surface.height - height, width, height, 0, 0, width, height)
  }

  const fit = () => {
    const all = [...views.values()]
    const width = Math.max(1, ...all.map((view) => view.width))
    const height = Math.max(1, ...all.map((view) => view.height))
    if (surface.width !== width) surface.width = width
    if (surface.height !== height) surface.height = height
  }

  surface.addEventListener('webglcontextlost', (event) => event.preventDefault())
  surface.addEventListener('webglcontextrestored', () => {
    uniforms = program(gl)
    for (const view of views.values()) draw(view)
  })

  const moving = () => [...views.values()].filter((view) => view.mesh.speed && view.shown)

  const tick = (now: number) => {
    const moved = moving()
    for (const view of moved) {
      view.time += (last && now - last) * view.mesh.speed
      draw(view)
    }
    last = now
    frame = moved.length ? requestAnimationFrame(tick) : 0
  }

  const wake = () => {
    if (frame || document.hidden || !moving().length) return
    last = 0
    frame = requestAnimationFrame(tick)
  }

  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(frame)
    frame = 0
    wake()
  })

  const sizes = new ResizeObserver((entries) => {
    const scale = Math.max(1, 2 / devicePixelRatio)
    for (const { target, contentRect, devicePixelContentBoxSize } of entries) {
      const view = views.get(target)
      if (!view) continue
      const [device] = devicePixelContentBoxSize ?? []
      view.width = Math.round((device?.inlineSize ?? contentRect.width * devicePixelRatio) * scale)
      view.height = Math.round((device?.blockSize ?? contentRect.height * devicePixelRatio) * scale)
      draw(view)
    }
  })

  const sights = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const view = views.get(target)
      if (view) view.shown = isIntersecting
    }
    wake()
  })

  return { draw, wake, fit, sizes, sights }
}

let shared: ReturnType<typeof renderer> | undefined

const same = (a: Mesh, b: Mesh) =>
  a.frame === b.frame &&
  a.rotation === b.rotation &&
  a.speed === b.speed &&
  a.colors.length === b.colors.length &&
  a.colors.every((color, index) => color === b.colors[index])

function paint(element: HTMLCanvasElement, mesh: Mesh) {
  if (shared === undefined) shared = renderer()
  if (!shared) return
  const view = views.get(element)
  if (!view) {
    const output = element.getContext('2d')
    if (!output) return
    views.set(element, { mesh, output, width: 0, height: 0, time: mesh.frame, shown: false })
    shared.sizes.observe(element)
    shared.sights.observe(element)
    return
  }
  if (same(view.mesh, mesh)) return
  if (view.mesh.frame !== mesh.frame) view.time = mesh.frame
  view.mesh = mesh
  shared.draw(view)
  shared.wake()
}

function forget(element: HTMLCanvasElement) {
  shared?.sizes.unobserve(element)
  shared?.sights.unobserve(element)
  views.delete(element)
  shared?.fit()
}

export function useMesh(mesh: Mesh) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const element = canvas.current
    return () => {
      if (element) forget(element)
    }
  }, [])

  useEffect(() => {
    if (canvas.current) paint(canvas.current, mesh)
  })

  return canvas
}
