import { Link, type LinkProps } from '@tanstack/react-router'
import { useId } from 'react'
import type { Hue } from '../hues.ts'
import { sumOf, tone } from './layer.ts'
import { Plot } from './plot.tsx'

export type Station = { key: string; label: string; hue: Hue; link: LinkProps; quiet?: boolean }

export type Stream = { from: string; to: string; value: number }

export type Graph = {
  columns: readonly (readonly Station[])[]
  streams: readonly Stream[]
  ground?: Station | undefined
}

export type Aim = { key: string; label: string; value: number }

export type Room = { width: number; rows: number; entries: number }

type Spot = {
  x: number
  y: number
  size: number
  top: number
  slot: number
  flat: number
  place: Place
}

type Place = 'edge' | 'beside' | 'inside' | 'above'

type Props = {
  label: string
  graph: (room: Room) => Graph
  clear: { start: number; end: number; across: number }
  dense?: boolean
  format: (value: number, short: boolean) => string
  at: Aim | null
  onAt: (at: Aim | null) => void
}

const thin = 6
const beside = 8
const pad = 16
const letter = 6.2
const line = 16
const legible = 13
const reach = 5
const turn = 64
const share = 0.4
const roomy = 260
const bare = 240
const tries = 400
const shrink = 0.99

const keyOf = ({ from, to }: Stream) => `${from} ${to}`

const cut = (name: string, room: number) =>
  name.length > room ? `${name.slice(0, Math.max(1, room - 1))}…` : name

function snapped(from: number, size: number) {
  const top = Math.round(from)
  return { from: top, to: Math.max(Math.round(from + size), top + 1) }
}

function largest(most: number, fits: (scale: number) => boolean) {
  let scale = most
  for (let count = 0; count < tries && !fits(scale); count++) scale *= shrink
  return scale
}

export function Flow({ label, graph, clear, dense, format, at, onAt }: Props) {
  const id = useId()
  const on = (aim: Aim) => ({
    onPointerEnter: () => onAt(aim),
    onPointerLeave: () => onAt(null),
    onFocus: () => onAt(aim),
    onBlur: () => onAt(null),
  })
  return (
    <Plot<Aim> label={label} onAt={onAt}>
      {({ width, height }) => {
        const tall = !dense && height >= roomy
        const least = tall ? 30 : line
        const gap = tall ? 6 : 3
        const rows = Math.floor((height - clear.end - least) / (least + gap))
        const entries = Math.floor((height - clear.start + gap) / (legible + line / 2 + gap))
        const { columns, streams, ground } = graph({ width, rows, entries })
        const leaving = (key: string) => streams.filter(({ from }) => from === key)
        const arriving = (key: string) => streams.filter(({ to }) => to === key)
        const worth = (key: string) => Math.max(...[leaving(key), arriving(key)].map(sumOf))
        const told = (key: string) => (width < bare ? '' : format(worth(key), !tall))
        const placeOf = (key: string, level: number, size: number, scale: number): Place => {
          const [first, ...others] = leaving(key)
          if (key === ground?.key || level === 0) return size < legible ? 'above' : 'edge'
          if (!first) return 'beside'
          return others.length || first.value * scale < line ? 'above' : 'inside'
        }
        const slotted = ({ key, quiet }: Station, level: number, scale: number) => {
          const size = Math.max(worth(key) * scale, 2)
          const place = placeOf(key, level, size, scale)
          const slot = quiet
            ? size
            : place === 'above'
              ? size + line
              : Math.max(size, place === 'beside' ? least : line)
          return { size, place, slot, lead: place === 'above' ? slot - size : (slot - size) / 2 }
        }
        const starts = columns.findIndex((column) => column.some(({ quiet }) => quiet)) + 1 || 1
        const base = (scale: number) => (ground ? slotted(ground, starts, scale).slot + gap : pad)
        const total = (level: number, scale: number) => {
          const column = columns[level] ?? []
          return (
            column.reduce((sum, station) => sum + slotted(station, level, scale).slot, 0) +
            gap * (column.length - 1)
          )
        }
        const most = Math.max(...columns.flat().map(({ key }) => worth(key)))
        const scale = largest(height / most, (scale) =>
          columns.every((_, level) =>
            level < starts
              ? total(level, scale) <= height - clear.start
              : total(level, scale) <= height - clear.end - base(scale),
          ),
        )
        const single = ({ key, label }: Station) =>
          label.length + (told(key) ? told(key).length + 1 : 0)
        const long = (station: Station) =>
          tall ? Math.max(station.label.length, told(station.key).length * 1.2) : single(station)
        const named = (level: number) =>
          Math.max(...(columns[level] ?? []).map(single)) * letter + beside
        const lead = columns[0]?.some(({ quiet }) => quiet) ? clear.across : pad + named(0)
        const reserve = Math.min(
          Math.max(0, ...(columns.at(-1) ?? []).map(long)) * letter + beside + pad,
          Math.max(width - thin - turn - lead, width * share),
        )
        const last = width - reserve - thin
        const hub = starts > 1 ? Math.max(last / (columns.length - 1), pad + named(0) + turn) : 0
        const step = (last - hub) / (columns.length - starts)
        const xOf = (level: number) => (level < starts - 1 ? 0 : hub + (level - starts + 1) * step)
        const flatOf = ({ quiet }: Station, level: number) => {
          const x = xOf(level)
          if (quiet) return x ? x + thin : clear.across
          return x ? x + thin + beside + named(level) : Math.min(lead, xOf(1) - turn)
        }
        const placed = new Map<string, Spot>()
        for (const [level, column] of columns.entries()) {
          const floor = level < starts ? height : height - base(scale)
          let top =
            level > starts
              ? clear.end
              : Math.max(floor - total(level, scale), level < starts ? 0 : clear.end)
          for (const station of column) {
            const { size, slot, lead, place } = slotted(station, level, scale)
            placed.set(station.key, {
              place,
              x: xOf(level),
              y: top + lead,
              size,
              slot,
              top,
              flat: flatOf(station, level),
            })
            top += slot + gap
          }
        }
        if (ground) {
          const { size, slot, place } = slotted(ground, starts, scale)
          placed.set(ground.key, {
            place,
            x: xOf(starts),
            flat: width,
            y: height - size,
            size,
            slot,
            top: height - slot,
          })
        }
        const all = [...columns.flat(), ...(ground ? [ground] : [])]
        const stations = new Map(all.map((station) => [station.key, station]))
        const offset = { sent: new Map<string, number>(), got: new Map<string, number>() }
        const take = (side: 'sent' | 'got', key: string, size: number) => {
          const from = (placed.get(key)?.y ?? 0) + (offset[side].get(key) ?? 0)
          offset[side].set(key, (offset[side].get(key) ?? 0) + size)
          return snapped(from, size)
        }
        const middle = (key: string) => {
          const { y, size } = placed.get(key) ?? { y: 0, size: 0 }
          return y + size / 2
        }
        const sent = new Map(
          streams
            .toSorted((a, b) => middle(a.to) - middle(b.to))
            .map((stream) => [keyOf(stream), take('sent', stream.from, stream.value * scale)]),
        )
        const ribbons = streams
          .toSorted((a, b) => middle(a.from) - middle(b.from))
          .flatMap((stream) => {
            const [a, b] = [stations.get(stream.from), stations.get(stream.to)]
            const [from, to] = [placed.get(stream.from), placed.get(stream.to)]
            const size = stream.value * scale
            const start = sent.get(keyOf(stream))
            const end = take('got', stream.to, size)
            if (!a || !b || !from || !to || !start) return []
            const sx = from.x ? from.x + thin : 0
            const tx = to.x
            const flat = Math.min(from.flat, tx)
            const bend = (flat + tx) / 2
            const rest = b === ground ? `H${width}V${end.to}H${tx}` : `V${end.to}`
            return [
              {
                stream,
                a,
                b,
                flat,
                tx,
                deep: start.to - start.from,
                d: `M${sx},${start.from}H${flat}C${bend},${start.from} ${bend},${end.from} ${tx},${end.from}${rest}C${bend},${end.to} ${bend},${start.to} ${flat},${start.to}H${sx}Z`,
              },
            ]
          })
          .sort((a, b) => a.deep - b.deep)
        const lit = (stream: Stream) =>
          at === null || [stream.from, stream.to, keyOf(stream)].includes(at.key)
        const near = (key: string) =>
          at === null ||
          at.key === key ||
          streams.some((each) => lit(each) && (each.from === key || each.to === key))
        return (
          <>
            {ribbons.map(({ stream, a, b, flat, tx, deep, d }, index) => (
              <Link
                key={keyOf(stream)}
                {...(b.quiet ? a : b).link}
                tabIndex={-1}
                className={`pointer-events-auto transition ${lit(stream) ? (at ? 'opacity-80' : 'opacity-50') : 'opacity-10'}`}
                {...on({
                  key: keyOf(stream),
                  label: a.quiet ? b.label : b.quiet ? a.label : `${a.label} to ${b.label}`,
                  value: stream.value,
                })}
              >
                <linearGradient
                  id={`${id}${index}`}
                  gradientUnits="userSpaceOnUse"
                  x1={flat}
                  x2={tx}
                  y1={0}
                  y2={0}
                >
                  <stop offset={0} stopColor={tone(a.hue)} />
                  <stop offset={1} stopColor={tone(a.hue)} stopOpacity={0} />
                </linearGradient>
                <path
                  d={d}
                  fill={tone(b.hue)}
                  stroke="transparent"
                  strokeWidth={Math.max(0, reach - deep)}
                />
                <path d={d} fill={`url(#${id}${index})`} className="pointer-events-none" />
              </Link>
            ))}
            {all.map((station) => {
              const { key, label, hue, link, quiet } = station
              const { x, y, size, slot, top, flat, place } = placed.get(key) ?? {
                x: 0,
                y: 0,
                size: 0,
                slot: 0,
                top: 0,
                flat: 0,
                place: 'edge',
              }
              const barred = x > 0 && station !== ground
              const amount = told(key)
              const bar = snapped(y, size)
              const held = place === 'inside' ? sumOf(leaving(key)) * scale : slot
              const double = tall && place !== 'above' && held >= least
              const left = !x ? pad : place === 'above' && barred ? x : x + thin + beside
              const mid =
                place === 'above' ? y - line / 2 : (place === 'inside' ? y : top) + held / 2
              const room = Math.floor(
                ((x ? (x + step > width ? reserve : step) : flat) - pad) / letter,
              )
              return (
                <Link
                  key={key}
                  {...link}
                  className={`pointer-events-auto transition ${near(key) ? '' : 'opacity-30'}`}
                  {...on({ key, label, value: worth(key) })}
                >
                  <rect
                    x={x}
                    y={top}
                    width={
                      quiet
                        ? thin * 2
                        : left - x + Math.min(room, label.length + amount.length) * letter
                    }
                    height={slot}
                    fill="transparent"
                  />
                  {barred && (
                    <rect
                      x={x}
                      y={bar.from}
                      width={thin}
                      height={bar.to - bar.from}
                      fill={tone(hue)}
                    />
                  )}
                  {!quiet &&
                    (double ? (
                      <text className="text-caption">
                        <tspan
                          x={left}
                          y={amount ? mid - 4 : mid + 4}
                          className={amount ? 'fill-dim' : 'fill-ink'}
                        >
                          {cut(label, room)}
                        </tspan>
                        <tspan x={left} y={mid + 11} className="fill-ink text-body">
                          {amount}
                        </tspan>
                      </text>
                    ) : (
                      <text
                        x={left}
                        y={mid + 4}
                        paintOrder="stroke"
                        strokeWidth={place === 'above' ? 3 : 0}
                        className="stroke-surface text-caption"
                      >
                        <tspan className={amount ? 'fill-dim' : 'fill-ink'}>
                          {cut(label, room - amount.length)}
                        </tspan>
                        <tspan dx={6} className="fill-ink">
                          {amount}
                        </tspan>
                      </text>
                    ))}
                </Link>
              )
            })}
          </>
        )
      }}
    </Plot>
  )
}
