import { useNavigate } from '@tanstack/react-router'
import { day, plural } from '../core/format.ts'
import type { Proposal } from '../data/flows.ts'
import { legKey } from '../data/transfers.ts'
import { Button } from '../ui/button.tsx'
import { type Column, DataTable } from '../ui/data-table.tsx'
import { Match } from '../ui/match.tsx'
import { Notice } from '../ui/notice.tsx'
import { root } from './-data.ts'
import { ask } from './-layer.ts'
import { sum } from './-money.tsx'
import { dismiss, useDismissal } from './-notice.ts'
import { Account, Arrow } from './-pair.tsx'

export function Proposals({ proposals }: { proposals: readonly Proposal[] }) {
  const columns: readonly Column<Proposal>[] = [
    {
      id: 'transfer',
      header: 'Transfer',
      cell: ({ from, to }) => (
        <span className="flex items-center gap-2.5">
          <Account id={from} />
          <Arrow />
          <Account id={to} />
        </span>
      ),
      width: 'fill',
    },
    { id: 'date', header: 'Date', cell: ({ time }) => day(time), sort: ({ time }) => time },
    { id: 'amount', header: 'Amount', cell: ({ assetId, sent }) => sum(assetId, sent), end: true },
  ]
  return (
    <DataTable
      columns={columns}
      rows={proposals}
      rowKey={({ key }) => legKey(key)}
      onOpen={(proposal) => ask({ kind: 'pair', proposal })}
    />
  )
}

export function useTransfersNotice() {
  const { proposed } = root.useLoaderData()
  const dismissal = useDismissal('transfers')
  const navigate = useNavigate()
  if (!proposed.length || dismissal.state === 'closed') return undefined
  return (
    <Notice
      lead={<Match />}
      title={`${plural(proposed.length, 'transfer')} between your accounts to confirm`}
      text="They count as spending until confirmed."
      action={
        <Button
          size="sm"
          variant="secondary"
          onClick={() => navigate({ to: '/', hash: 'confirm' })}
        >
          Review
        </Button>
      }
      onClose={() => dismiss('transfers', proposed.length)}
    />
  )
}
