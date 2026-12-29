import { bake, N, rows, type Shape } from './flow.ts'
import { badge, columns, dust, ribbon } from './shaders.ts'

export type Settings = {
  glass: number
  amount: number
  speed: number
  size: number
  transparency: number
  shape: Shape
}

const stops = [
  [0x7be3ff, 0x5ad2f7, 0xf7bf0b, 0xffd60a, 0xfdc414],
  [0x3cb4ff, 0x229ef9, 0xf644ab, 0xff5a9e, 0xff7a8a],
  [0x5a6bff, 0x3872f9, 0xf83f2a, 0xff6a1f, 0xff8a1a],
].flatMap((row) => row.flatMap((hex) => [hex >> 16, (hex >> 8) & 255, hex & 255, 0]))

export function mount(gl: WebGL2RenderingContext, icon: HTMLImageElement, settings: Settings) {
  const build = (vertex: string, fragment: string) => {
    const program = gl.createProgram()
    const add = (kind: number, source: string) => {
      const shader = gl.createShader(kind)
      if (!shader) return
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    add(gl.VERTEX_SHADER, vertex)
    add(gl.FRAGMENT_SHADER, fragment)
    gl.linkProgram(program)
    return program
  }
  const ground = build(ribbon.vertex(6), ribbon.ground)
  const shadow = build(ribbon.vertex(60), ribbon.shadow)
  const glass = build(ribbon.vertex(2), ribbon.glass)
  const specks = build(dust.vertex, dust.fragment)
  const tile = build(badge.vertex, badge.fragment)

  const texture = (unit: number, min: number, mag: number) => {
    const made = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, made)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return made
  }
  texture(0, gl.NEAREST, gl.NEAREST)
  const inside = texture(1, gl.LINEAR, gl.LINEAR)
  texture(2, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR)
  const target = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, target)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, inside, 0)

  const values = new Float32Array(80)
  values.set(
    stops.map((part) => part / 255),
    4,
  )
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, gl.createBuffer())
  gl.bufferData(gl.UNIFORM_BUFFER, values.byteLength, gl.DYNAMIC_DRAW)
  gl.enable(gl.BLEND)
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  let count = 0
  let from = 0
  let to = 0
  const fit = () => {
    const ratio = Math.min(devicePixelRatio, 2)
    const box = icon.getBoundingClientRect()
    const flow = bake(innerWidth, innerHeight, box.width, settings.shape)
    const width = Math.floor(innerWidth * ratio)
    const height = Math.floor(innerHeight * ratio)
    gl.canvas.width = width
    gl.canvas.height = height
    gl.viewport(0, 0, width, height)
    gl.activeTexture(gl.TEXTURE1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.activeTexture(gl.TEXTURE0)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, rows, 0, gl.RGBA, gl.FLOAT, flow.data)
    values.set([innerWidth, innerHeight, box.x + box.width / 2, box.y + box.height / 2])
    values.set([...flow.areas, flow.reach, flow.scale, flow.thick, 1 / ratio], 64)
    count = Math.round(((flow.areas[0] ?? 0) / 28) * settings.amount) * 3
    from = flow.scale * 40
    to = innerWidth / 2 + flow.thick
  }

  let core: WebGLUniformLocation | null = null
  const load = () => {
    gl.activeTexture(gl.TEXTURE2)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, icon)
    gl.generateMipmap(gl.TEXTURE_2D)
    for (const program of [glass, specks, tile]) {
      gl.useProgram(program)
      gl.uniform1i(gl.getUniformLocation(program, 'uScene'), 1)
      gl.uniform1i(gl.getUniformLocation(program, 'uIcon'), 2)
    }
    core = gl.getUniformLocation(specks, 'uCore')
  }

  const paint = (program: WebGLProgram, vertices: number, copies: number) => {
    gl.useProgram(program)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, vertices, copies)
  }
  const bands = (program: WebGLProgram) => paint(program, columns * 2 + 2, 3)
  const speckle = (inIcon: number) => {
    gl.useProgram(specks)
    gl.uniform1f(core, inIcon)
    paint(specks, 4, count)
  }
  const draw = (time: number, drawn: number, dark: boolean) => {
    const { glass: strength, size, transparency, speed } = settings
    values.set(
      [
        from + (to - from) * drawn,
        time,
        dark ? 1 : 0,
        strength,
        size,
        1 - transparency,
        speed * 46,
      ],
      71,
    )
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, values)
    const back = (dark ? 0x1e : 0xf6) / 255
    gl.clearColor(back, back, back, 1)
    gl.bindFramebuffer(gl.FRAMEBUFFER, target)
    gl.clear(gl.COLOR_BUFFER_BIT)
    bands(ground)
    speckle(0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.clear(gl.COLOR_BUFFER_BIT)
    bands(shadow)
    bands(glass)
    paint(tile, 4, 1)
    speckle(1)
  }
  fit()
  return { fit, load, draw }
}
