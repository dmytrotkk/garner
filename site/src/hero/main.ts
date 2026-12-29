import { mount } from './scene.ts'

const canvas = document.querySelector('canvas')
const icon = document.querySelector('img')
const gl = canvas?.getContext('webgl2', {
  antialias: false,
  depth: false,
  powerPreference: 'low-power',
})

if (canvas && icon && gl) {
  const dark = matchMedia('(prefers-color-scheme: dark)')
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const scene = mount(gl, icon, {
    glass: 1,
    amount: 3,
    speed: 1,
    size: 0.5,
    transparency: 0.45,
    shape: { spread: 0.31, thick: 0.13 },
  })
  const seconds = 0.8
  let clock = 40
  let since = 0
  let last = 0
  let on = false
  const paint = () => {
    const part = calm.matches ? 1 : Math.min(since / seconds, 1)
    scene.draw(clock, 1 - (1 - part ** 1.5) ** 3, dark.matches)
  }
  const frame = (now: number) => {
    if (!on) return
    if (!calm.matches) {
      const step = Math.min((now - last) / 1000, 0.05)
      clock += step
      since += step
      requestAnimationFrame(frame)
    }
    last = now
    paint()
  }
  const still = () => calm.matches && requestAnimationFrame(frame)
  const start = () => {
    on = true
    scene.load()
    paint()
    icon.style.visibility = 'hidden'
    requestAnimationFrame(frame)
  }
  dark.addEventListener('change', still)
  calm.addEventListener('change', () => requestAnimationFrame(frame))
  addEventListener('resize', () => {
    scene.fit()
    still()
  })
  canvas.addEventListener('webglcontextlost', () => {
    on = false
    canvas.hidden = true
    icon.style.visibility = ''
  })
  if (icon.complete && icon.naturalWidth) start()
  else icon.addEventListener('load', start, { once: true })
}
