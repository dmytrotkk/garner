import { useId } from 'react'
import type { Hue } from './hues.ts'

type Mark = { word: string; hue: Hue; seed: number }

export const marks = [
  { word: 'Paired', hue: 'purple', seed: 3 },
  { word: 'Imported', hue: 'blue', seed: 7 },
  { word: 'Proven', hue: 'red', seed: 11 },
  { word: 'Categorized', hue: 'green', seed: 19 },
] as const satisfies readonly Mark[]

const stamped = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

const rule = 'fill-none stroke-current'

function Ink({ id, seed }: { id: string; seed: number }) {
  return (
    <filter id={id} x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency={0.9} numOctaves={2} seed={seed} />
      <feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 4 -0.9" result="speck" />
      <feTurbulence type="fractalNoise" baseFrequency={0.02} seed={seed} />
      <feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.8 -0.15" result="press" />
      <feComposite in="SourceGraphic" in2="speck" operator="in" />
      <feComposite in2="press" operator="in" result="inked" />
      <feTurbulence type="fractalNoise" baseFrequency={0.06} numOctaves={2} seed={seed} />
      <feDisplacementMap in="inked" scale={1.6} xChannelSelector="R" yChannelSelector="G" />
    </filter>
  )
}

type Face = { word: string; date: string; width: number }

const pitch = 12.5

function Box({ word, date, width }: Face) {
  return (
    <>
      <rect
        x={1.5}
        y={1.5}
        width={width - 3}
        height={61}
        rx={3}
        strokeWidth={2.5}
        className={rule}
      />
      <rect x={6} y={6} width={width - 12} height={52} rx={1.5} strokeWidth={1} className={rule} />
      <text
        x={width / 2}
        y={31}
        fontSize={26}
        textAnchor="middle"
        textLength={word.length * pitch}
        lengthAdjust="spacing"
      >
        {word}
      </text>
      <line x1={14} x2={width - 14} y1={38.5} y2={38.5} strokeWidth={1} className={rule} />
      <text
        x={width / 2}
        y={51}
        fontSize={13}
        textAnchor="middle"
        textLength={62}
        lengthAdjust="spacing"
      >
        {date}
      </text>
    </>
  )
}

const chord = Math.sqrt(35 ** 2 - 10 ** 2)

function Ring({ word, date }: Face) {
  const id = useId()
  return (
    <>
      <path id={`${id}top`} d="M14.5 54A39.5 39.5 0 0 1 93.5 54" className="fill-none" />
      <path id={`${id}bottom`} d="M7 54A47 47 0 0 0 101 54" className="fill-none" />
      <circle cx={54} cy={54} r={52} strokeWidth={2.5} className={rule} />
      <circle cx={54} cy={54} r={35} strokeWidth={1} className={rule} />
      <text fontSize={12} letterSpacing={2}>
        <textPath href={`#${id}top`} startOffset="50%" textAnchor="middle">
          {word}
        </textPath>
      </text>
      <text fontSize={11} letterSpacing={2}>
        <textPath href={`#${id}bottom`} startOffset="50%" textAnchor="middle">
          GARNER
        </textPath>
      </text>
      <circle cx={10.5} cy={54} r={1.6} />
      <circle cx={97.5} cy={54} r={1.6} />
      <line x1={54 - chord} x2={54 + chord} y1={44} y2={44} strokeWidth={1} className={rule} />
      <line x1={54 - chord} x2={54 + chord} y1={64} y2={64} strokeWidth={1} className={rule} />
      <text
        x={54}
        y={58.5}
        fontSize={13}
        textAnchor="middle"
        textLength={58}
        lengthAdjust="spacing"
      >
        {date}
      </text>
    </>
  )
}

function Line({ word, date, width }: Face) {
  return (
    <text x={2} y={17} fontSize={17} textLength={width - 4} lengthAdjust="spacing">
      {word} {date}
    </text>
  )
}

const shapes = {
  box: {
    height: 64,
    width: (word: string) => Math.max(word.length * pitch, 62) + 36,
    Face: Box,
  },
  ring: { height: 108, width: () => 108, Face: Ring },
  line: {
    height: 22,
    width: (word: string, date: string) => `${word} ${date}`.length * 7.5 + 4,
    Face: Line,
  },
}

export type Shape = keyof typeof shapes

export function Stamp({ mark, time, shape }: { mark: Mark; time: number; shape: Shape }) {
  const ink = useId()
  const { height, Face, ...frame } = shapes[shape]
  const word = mark.word.toUpperCase()
  const date = stamped.format(time).toUpperCase()
  const width = frame.width(word, date)
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role="img"
      aria-label={`${mark.word} ${date}`}
      data-hue={mark.hue}
      className="stamp overflow-visible"
    >
      <Ink id={ink} seed={mark.seed} />
      <g filter={`url(#${ink})`} className="fill-current">
        <Face word={word} date={date} width={width} />
      </g>
    </svg>
  )
}

export const [paired, imported] = marks

export const settle = 600
