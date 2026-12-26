import { useId } from 'react'
import filled from '../../brand/one-color/symmetric-filled.svg'
import flat from '../../brand/one-color/symmetric-flat.svg'
import outline from '../../brand/one-color/symmetric-outline.svg'
import small from '../../brand/one-color/symmetric-outline-small.svg'
import color from '../../brand/symmetric-color.svg'
import colorDark from '../../brand/symmetric-color-dark.svg'
import { Card } from '../ui/card.tsx'
import { SankeyChart } from '../ui/charts/sankey.tsx'
import { Copy } from '../ui/copy.tsx'
import { type Hue, color as vivid } from '../ui/hues.ts'
import { mark } from '../ui/logo.tsx'
import { Section } from '../ui/page.tsx'
import { Money } from './-money.tsx'

type Swatch = { name: string; fill: string; hex: string }

const hue = (name: Hue, hex: string): Swatch => ({ name, fill: vivid(name), hex })
const plain = (name: string, hex: string): Swatch => ({ name, fill: hex, hex })

const glow = '#e4fed7'

const colors: readonly { title: string; note: string; swatches: readonly Swatch[] }[] = [
  {
    title: 'Comes in',
    note: 'Sources, always cool and on the left',
    swatches: [hue('cyan', '#00bbde'), hue('blue', '#1e94ff'), hue('indigo', '#6368ff')],
  },
  {
    title: 'Goes out',
    note: 'Spending, always warm and on the right',
    swatches: [hue('yellow', '#eec800'), hue('pink', '#f74ebb'), hue('orange', '#fb7c00')],
  },
  {
    title: 'Holds it',
    note: 'The pill in ink, the glow where a stream turns inside it, and the ground',
    swatches: [plain('ink', '#141414'), plain('glow', glow), plain('canvas', '#f6f6f6')],
  },
]

const cyan = vivid('cyan')
const yellow = vivid('yellow')

const streams = [
  { name: 'Cyan to yellow', stops: [cyan, glow, yellow] },
  { name: 'Blue to pink', stops: [vivid('blue'), cyan, glow, yellow, vivid('pink')] },
  { name: 'Indigo to orange', stops: [vivid('indigo'), cyan, glow, yellow, vivid('orange')] },
]

const nodes = [
  { key: 'salary', label: 'Salary', hue: 'cyan' },
  { key: 'other', label: 'Other income', hue: 'blue' },
  { key: 'freelance', label: 'Freelance', hue: 'indigo' },
  { key: 'garner', label: 'Garner', hue: undefined },
  { key: 'groceries', label: 'Groceries', hue: 'yellow' },
  { key: 'housing', label: 'Housing', hue: 'pink' },
  { key: 'travel', label: 'Travel', hue: 'orange' },
] as const

const links = [
  { from: 'salary', to: 'garner', value: 1_500 },
  { from: 'other', to: 'garner', value: 900 },
  { from: 'freelance', to: 'garner', value: 1_200 },
  { from: 'garner', to: 'groceries', value: 1_100 },
  { from: 'garner', to: 'housing', value: 1_500 },
  { from: 'garner', to: 'travel', value: 1_000 },
]

const marks = [
  { name: 'Color', src: color, dark: colorDark, use: 'Website and social, from 24px' },
  { name: 'Filled', src: filled, use: 'The app, receipts, one ink, from 16px' },
  { name: 'Flat', src: flat, use: 'Large and alone, from 24px' },
  { name: 'Outline', src: outline, use: 'Large, 1.5 stroke, from 32px' },
  { name: 'Small outline', src: small, use: 'Beside other icons, 2 stroke, from 14px' },
]

const rules = [
  'Leave the width of the pill free on every side.',
  'Money in stays on the left and cool, money out stays on the right and warm.',
  'On a photo or a color, use the filled mark in one ink.',
  'Red is not a brand color: in the app it means a loss or a failure.',
]

function Wordmark() {
  return (
    <span className="flex items-center gap-2.5 font-medium text-ink text-title">
      <svg viewBox={mark.viewBox} aria-hidden="true" className="size-7 fill-current">
        <path d={mark.d} />
      </svg>
      Garner
    </span>
  )
}

function Ground({ dark }: { dark: boolean }) {
  return (
    <div
      className={`flex flex-col items-center gap-8 rounded-control bg-canvas px-5 py-8 ${dark ? 'scheme-dark' : 'scheme-light'}`}
    >
      {import.meta.env.DEV && <img src="/brand/icon.png" alt="App icon" className="size-32" />}
      <Wordmark />
      <div className="flex w-full justify-between">
        {marks.map(({ name, src, dark: own }) => (
          <div key={name} className="flex flex-col items-center gap-8">
            {['size-14', 'size-6'].map((size) => (
              <img
                key={size}
                src={dark ? (own ?? src) : src}
                alt={name}
                className={`${size} ${dark && !own ? 'invert' : ''}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function Color({ name, fill, hex }: Swatch) {
  return (
    <div className="flex flex-col gap-2">
      <svg className="h-20 w-full rounded-control border border-line" aria-hidden="true">
        <rect width="100%" height="100%" fill={fill} />
      </svg>
      <div className="flex items-center justify-between">
        <span className="flex flex-col">
          <span className="capitalize">{name}</span>
          <span className="text-caption text-dim">{hex}</span>
        </span>
        <Copy text={hex} label={`Copy ${name}`} />
      </div>
    </div>
  )
}

function Stream({ name, stops }: { name: string; stops: readonly string[] }) {
  const id = useId()
  return (
    <svg className="h-12 w-full rounded-control" role="img" aria-label={name}>
      <linearGradient id={id}>
        {stops.map((stop, index) => (
          <stop key={stop} offset={index / (stops.length - 1)} stopColor={stop} />
        ))}
      </linearGradient>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  )
}

export function KitBrand() {
  return (
    <>
      <Card
        title="The idea"
        description="Money comes in from color-coded sources, passes through Garner and goes out to what it is spent on. The logo is this chart."
      >
        <div className="h-64">
          <SankeyChart
            nodes={nodes}
            links={links}
            format={(value) => <Money value={value} />}
            compact={undefined}
          />
        </div>
      </Card>
      <Section title="Logo">
        <Card>
          <div className="grid grid-cols-2 gap-4">
            <Ground dark={false} />
            <Ground dark />
          </div>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-2">
            {marks.map(({ name, use }) => (
              <div key={name} className="flex justify-between gap-4">
                <dt>{name}</dt>
                <dd className="text-dim">{use}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </Section>
      <Section title="Colors">
        {colors.map(({ title, note, swatches }) => (
          <Card key={title} title={title} description={note}>
            <div className="grid grid-cols-3 gap-4">
              {swatches.map((swatch) => (
                <Color key={swatch.name} {...swatch} />
              ))}
            </div>
          </Card>
        ))}
      </Section>
      <Section title="Streams">
        <Card
          title="From a source to a category"
          description="Every stream turns in the light inside the pill. For the website and pictures, not for the app."
        >
          {streams.map((stream) => (
            <Stream key={stream.name} {...stream} />
          ))}
        </Card>
      </Section>
      <Section title="Rules">
        <Card>
          <ul className="flex flex-col gap-2">
            {rules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </Card>
      </Section>
    </>
  )
}
