import { useState } from 'react'
import { Segmented } from '../ui/segmented.tsx'
import { samples } from './-kit-home-data.ts'
import { crypto, home, Tiles, tilesOf } from './-tiles.tsx'

type Owner = keyof typeof samples

const owners: readonly { value: Owner; label: string }[] = [
  { value: 'full', label: 'Everything' },
  { value: 'wallets', label: 'Wallets only' },
  { value: 'banks', label: 'Banks only' },
  { value: 'stale', label: 'Old import' },
  { value: 'chain', label: 'Crypto page' },
  { value: 'unread', label: 'Crypto, not read' },
]

export function KitHome() {
  const [owner, setOwner] = useState<Owner>('full')
  const board = samples[owner]
  return (
    <>
      <div className="flex">
        <Segmented label="Owner" value={owner} options={owners} onChange={setOwner} />
      </div>
      <Tiles
        key={owner}
        layout={tilesOf(board, board.scope === 'crypto' ? crypto : home)}
        board={board}
      />
    </>
  )
}
