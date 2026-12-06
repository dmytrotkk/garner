import { TextMorph } from 'torph/react'

export function Morph({ text }: { text: string }) {
  return <TextMorph locale="en-US">{text}</TextMorph>
}
