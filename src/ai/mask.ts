import { sql } from 'kysely'
import type { Db } from '../data/db.ts'
import { q } from '../data/schema.ts'

const literal = /"(?:[^"\\]|\\.)*"/g
const hash = /0x[0-9a-f]{41,}/gi
const caseless =
  /0[xX][\dA-Fa-f]{40}|\b[a-z]+1[02-9ac-hj-np-z]{38,}\b|[^\s/:,;()"'“”‘’]+\.[eE][tT][hH](?![\p{L}\p{N}])/gu
const partial = /0x[0-9a-f]{4}…[0-9a-f]{4}/gi
const cased =
  /(?<![\w-])[EU]Q[\w-]{46}(?![\w-])|(?<![A-Za-z\d])(?:(?=[A-Z\d]*[a-z])(?=[a-z\d]*[A-Z])[1-9A-HJ-NP-Za-km-z]{25,}|[A-Za-z\d]{41,})(?![A-Za-z\d])/g
const placeholder = /addr_\d+/g
const next = sql<string>`'addr_' || ((select count(*) from alias) + 1)`

const aliases = (db: Db) => db.read(q.selectFrom('alias').selectAll().orderBy('createdAt'))

const rewrite = <T>(value: T, change: (text: string) => string): T =>
  JSON.parse(
    JSON.stringify(value).replace(literal, (text) => JSON.stringify(change(JSON.parse(text)))),
  )

export async function mask<T>(db: Db, value: T, now = Date.now()): Promise<T> {
  const found = new Set<string>()
  const marked = rewrite(value, (text) =>
    text.replace(hash, '0x…').replace(caseless, (match) => {
      found.add(match.toLowerCase())
      return match
    }),
  )
  if (found.size)
    await db.write(
      ...[...found].map((address) =>
        q
          .insertInto('alias')
          .values({ placeholder: next, address, createdAt: now })
          .onConflict((oc) => oc.column('address').doNothing()),
      ),
    )
  const known = new Map(
    (await aliases(db)).map(({ address, placeholder }) => [address, placeholder]),
  )
  const ofPartial = (match: string) => {
    const [head, tail] = [match.slice(0, 6).toLowerCase(), match.slice(-4).toLowerCase()]
    const [hit, ...rest] = [...known].filter(
      ([address]) => address.startsWith(head) && address.endsWith(tail),
    )
    return hit && !rest.length ? hit[1] : '0x…'
  }
  return rewrite(marked, (text) =>
    text
      .replace(caseless, (match) => known.get(match.toLowerCase()) ?? match)
      .replace(partial, ofPartial)
      .replace(cased, 'addr_0'),
  )
}

export async function unmask<T>(db: Db, value: T): Promise<T> {
  const known = new Map(
    (await aliases(db)).map(({ placeholder, address }) => [placeholder, address]),
  )
  return rewrite(value, (text) =>
    text.replace(placeholder, (match) => {
      const address = known.get(match)
      if (!address) throw new Error(`Unknown address placeholder ${match}.`)
      return address
    }),
  )
}
