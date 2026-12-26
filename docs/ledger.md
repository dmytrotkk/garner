# garner ledger

Imports of bank and exchange exports, transfers between own accounts, categories and budgets, transaction history and taxes. Brainstormed 2026-09-25, reworked 2026-09-30, extended to banks, partial files, categories and budgets and agreed 2026-10-04, categories reworked with the AI categorizer on 2026-10-05, built in steps 16 to 27 of `foundation.md`.

## Why

- Banks and exchanges hold money no address can show. Today they are covered by manual accounts with hand-entered holdings.
- Taxes need every movement of every asset: acquisitions, disposals, fees and transfers between own accounts, each with its fiat value at the time, and a holding period per lot. Rules differ per country, so they are a typed constant per jurisdiction, Portugal first.
- Transfers between own accounts are the edges of the accounts graph, and they carry lots from one account to the next. They also have to leave spending: money moved to a savings pocket is not spent.
- Spending per month, categories and budgets are the part of the graph that touches the outside, and they need every bank row with its words.
- A ledger also rebuilds real balance history back to each account's first fact, which backfills the net worth chart.

## Sources and options

| Option | Privacy | Effort | Automatic | History |
|---|---|---|---|---|
| Manual holdings (built) | nothing leaves the app | none per institution | no | only what is typed |
| Export file import | the file stays local | one parser per format, a `Mapping` constant for a table-shaped bank | no | every booked row: trades, deposits, withdrawals, payments |
| Read-only API key | only the exchange sees the call, and it already knows the balance | one signer per exchange (Coinbase JWT, Kraken HMAC), key in the host, later the Keychain | yes | yes |
| Aggregators (CCXT, CoinTracker) | CCXT is local but huge, hosted ones see everything | low | yes | yes |

Direction: export imports (this doc), banks before exchanges. Read-only API keys per exchange later as an `exchange` account kind with a view-only key and an IP allowlist. A bank API adapter, later, is a fetch plus a `Parser` over the response, each pull kept as an import.

The first five sources:

| Source | Parser | Label | Unit | Printed balance | Step |
|---|---|---|---|---|---|
| Revolut | code | Product | Currency | every completed row | 16 |
| ActivoBank | `Mapping` | account number from the title line | preamble currency (Moeda) | every row (Saldo) | 21 |
| Santander Portugal | `Mapping` | none, one account per export | the header, `Amount( EUR )` | every row | 21 |
| Kraken | code | none, the wallet is a part | printed asset | every row, per printed asset and wallet | 26 |
| Coinbase | code | none | Asset | none | 26 |

## Facts, user state and derived values

Three kinds of fact, for every account kind. Nothing derived is ever stored.

- A kept file, table `import`: the export as garner read it, plus how it was read (the ticker map and the label to account route, both frozen at apply). The source of every imported entry and every file observation.
- A movement, table `entry`: a signed change of one asset in one account at one time, grouped into events by `ref`. Written by imports, by hand (a recorded purchase), and later by the on-chain projection of the Discovery store. Imported entries are rebuilt from the kept files on every apply and remove.
- An observation, table `balance`: the absolute quantity of one asset in one account at one time. Written by sync for addresses, by a typed holding for manual accounts, and by apply from a printed balance cell. Never derived: a file observation exists only where one printed cell is the whole (account, asset) quantity.

User state on top, none of it derivable:

- A decision, table `decision` (migration 14): the answer for one transfer leg, `external` or `paired` with the other leg's key, one row per pair keyed by the sending leg. Keyed like the entry and without a foreign key to it, so a rebuild never loses it.
- A saved route, table `route` (migration 15, step 24): a sending and a receiving account, one row per direction, gone with either account. Exact counterparts between the two pair on their own.
- A category, table `category` (migration 10): a purpose, with a type (expense, income or transfer), an icon and a hint.
- A rule, table `rule` (migration 10): the category of every movement of one party, the user's or the AI's. It does not depend on leg keys, so it survives anything a re-export does.
- A choice, table `choice` (migration 10): the user's category for one movement, keyed (accountId, ref) without a foreign key to the entry.
- A note, table `note` (migration 10): the user's words on one movement, keyed like a choice.
- A billing word, table `billing` (migration 18, rebuilt by 19): how one charge is billed and the day it was cancelled, the user's or the AI's, keyed like a choice.
- A label, table `label` (migration 20): the name the user gave a subscription or a bill and the side they moved it to, keyed like a choice and kept on every charge of the plan.
- A budget, table `budget` (migration 21): a target per category from a month on.

Decisions, routes, rules, choices, notes, billing words, labels, identities and budgets are replaced whole by their key and carry no `updatedAt`. A `holding` kind, `derive`, an `expect` guard, an override table and a link table stay out of stored state.

Everything else is a pure function over facts and user state, computed on read: `plan` (what an import would write), `fold` (closings, history, coverage), `pair` (transfers; `mirrors`, their virtual legs, with the first rowless own account), `flows` (the graph), `assign` and `queue` (categories and the AI's work), `spending`, `streams` (subscriptions), and `lots` (lots and tax rows). `Coverage`, `Transfer`, `Assignment` and `Flow` exist only as their results.

## Statements and parsers

A parser is code and is never stored: `detect` plus `parse`, text in, `Statement` out. Its output is never stored either, so its shape grows with the sources: `Row` has no `part` and `Leg` no `internal` kind until Kraken, and `Skip` is `pending` and `reverted` until a source needs more.

The types (`Doc`, `Leg`, `Row`, `Skip`, `Statement`, `Parser`) live in `src/data/statement.ts`, and `Kind` (`entry.kind`) with the row types in `schema.ts`. `detect` and `parse` take the text `view` renders.

- `Doc` is one file as text. `open` and `view` are the only places that know containers: `open` decodes text as UTF-8, else Windows-1252, and keeps it verbatim, preamble included, and keeps a compound file (the OLE2 magic) as its bytes in base64 text; `view` renders such a file to a tab separated table through `xls.ts` on every read, before detection and parsing (see `import.raw`).
- `label`: the account as the file names it (Revolut Product, a Portuguese account number from the preamble), `''` when the file is one unnamed account. A label routes to an account.
- `unit`: a currency code or a printed ticker. A fiat unit is never looked up in the coin list: GEL, SOS and TOP are both currencies and tokens.
- A series is the subject of one running balance as the file defines it: (label, unit). Kraken adds a part, its wallet, which never routes to an account.
- `amount` and `balance` are exact integers at 18 decimals, the scale of every canonical asset after migration 7. No float.
- `legs` together move the printed balance: `balance = previous + sum(legs)`. `balance` is null where the source prints none.
- `paidAt`: when the money was spent, where the file prints that moment beside the booking, else null. `time` is the booking.
- `peer`: the other side's account identifier, when the file prints one as such. `memo`: the row's words.
- `skipped` counts the rows left out, by reason. `unknown` counts the rows of a type the parser does not know, by printed name.

Code: `src/data/statement.ts` (the types, `open`, `view`, `cells`, `heading`, `reader`, `chain`, `instant`, `keyed`), `src/data/xls.ts`, `src/data/xlsx.ts`, `src/data/parsers/`, `src/data/imports.ts` (`read`, `plan`, `applyImport`, `removeImport`), `src/data/ledger.ts` (`fold`), `src/routes/-import.ts` (`ImportFlow`), `src/routes/-import-dialog.tsx` (`Import`, `ImportSheet`), `src/routes/-statement.tsx` (`Statement`), `src/data/categories.ts` (step 23), `src/data/spending.ts` (`months`), `src/data/transfers.ts` (`pair`, `decide`, `undecide`, `saveRoute`, `forgetRoute`, `savedRoutes`), `src/data/flows.ts` (`flows`), `src/data/merchants.ts`. A `Parser` also carries the `name` its bank is called by, which names new institutions and accounts.

### Detection

An exact header match per known generation, cells trimmed and compared without case; no match is refused with the file's first line shown. Revolut exports follow the app language (header, Type, Product and State are translated). Only the English export is read (step 16), by position: another language adds its header, its product names mapped to the English labels, its types and its states, on a real file.

### The rules every parser follows

1. Settled rows only, and the state column decides where the file has one: a pending or reverted row is counted in `skipped` and is never a row, and a state the parser does not know is refused. A booked row that moves nothing is a row without legs.
2. Every row is keyed from itself. A move one file prints twice (a Revolut pocket move) is two rows with two refs.
3. The legs of a row add up to its balance change. A fee column is a `fee` leg of the same row, and the transfer leg is what crossed, net on a withdrawal and gross on a deposit the institution credited net, so a fee-netted transfer still pairs as exact. An amount withheld on income is a `fee` leg under the income's ref, never netted, so interest and dividends keep gross and tax.
4. The sign decides before the type. A positive fee or a negative income becomes a `transfer` leg. The leg builder never throws on sign. A zero leg is dropped and the row's other legs stay, so a row with amount 0 and a fee keeps its fee leg. Nothing the CHECKs reject is built.
5. An unknown type is a `transfer` leg, counted by its printed name and named in the preview. The amount is known, so the balance holds; the meaning is not, so the leg stays unmatched.
6. `chain` only orients a series: file order or its reverse, whichever explains more transitions of the balance column. It throws only when neither direction explains most of them, and on a tie it keeps the order it is given, so `table` hands it rows oldest first, since table banks print newest first. A break inside a file is left to the daily observations and shows as a hole. Rows stay oldest first per series in the file's own ledger order, never sorted by time.
7. An unreadable cell throws with its row number and the name of its column, never with the cell: a wrong date order is worse than a refusal, and a shifted row must not put a description into an error.
8. The balance column is the check and never part of a key.

### Mapping constants for table banks

Code where a source needs logic, a `Mapping` constant compiled by `table(mapping)` (`src/data/parsers/table.ts`) into the same `Parser` where the bank is a table. Santander and ActivoBank differ only in data.

`Mapping` holds the id, the bank's name, the header, the date, memo, amount and balance column positions and the fixed unit, frozen on Santander's real file (2026-10-05) with only what that file needed. The table is the rendered sheet, tab separated; the header row is found anywhere below the preamble, cells trimmed and compared without case; columns are read by position; the date is `dd-mm-yyyy`; amounts are read as printed; every row is a `transfer`, `label` is `''` and `unit` is fixed, since the header names the currency. ActivoBank's export (2026-10-12) forced `unit` and `label` read from the preamble: each is a `RegExp` tried on every line above the header, cells joined by tabs, the first capture winning, else `The currency is not in the file.` or `The account number is not in the file.`; `unit` stays a string where the header names it. It grows one variant at a time, each forced by a real file: a debit and credit pair (CGD), a currency column, an id column, a peer column, a kind rule. A table statement has no type column, so until a kind rule exists every row of a table bank is a `transfer`.

### Keys

`ref` groups the legs of one event, `leg` names one movement in it. A key is (accountId, ref, leg).

| Family | `ref` | `leg` |
|---|---|---|
| Event id and row id: Kraken | `kraken:<refid>` | `<txid>`, `<txid>:fee` |
| Row id: Coinbase | `coinbase:<ID>` | `amount`, `quote`, `fee`, `funding` |
| No id: Revolut, Santander, ActivoBank, any `Mapping` | `row:<stamp>:<unit>:<amount>:<n>` | `amount`, `fee` |
| Recorded by hand | `user:<uuidv7>` | `asset`, `quote`, `fee` |
| On-chain, later | `eip155:<chainId>:<txhash>` | `log:<index>`, `native`, `internal:<index>`, `gas` |

The row key holds only what the row says: no source name, no description, no balance. A reworded text, a restated balance, a new format generation or a second file type of the same account cannot re-key it, and the balance stays an independent check, so a key failure is a visible hole and never a silent duplicate.

- `stamp`: the parsed civil date and time of the booking cell, zero padded as `YYYYMMDD` or `YYYYMMDDHHMMSS`. Never passed through a time zone and never the printed digits: `2021-09-06 6:11:59` and `2021-09-06 06:11:59` both give `20210906061159`, and `30-03-2026` gives `20260330`.
- `unit`: the currency code or the printed ticker.
- `amount`: the canonical signed decimal, trailing zeros trimmed, fee excluded: `-2.65`, `300`, and `0` for a row that only carries a fee.
- `n`: the occurrence, from 0, among the file's rows with the same label, stamp, unit and amount, in chain order.

Honest limits:

- Twins (same label, stamp, unit and amount) are told apart by order only, so their memo and a decision, a choice or a note on one of them can swap if the bank reorders them. Money is unaffected.
- A file that holds a later twin of one instant without the earlier one miscounts `n`. Whole-day windows cannot do this.
- A bank that changes the date or the amount of a booked row makes a new row beside the old one. This case and the previous one show as a hole at the next observation.
- A source without a balance column has no check.
- Two accounts of one source whose files do not name them (label `''`: two Kraken or Coinbase logins) cannot share an institution, since the second file is routed to the first account. A second login goes into an institution of its own.
- The label is not in the key, the account is. So two labels of one bank in an institution may not share a target, and `plan` rejects, with the row, two rows of one file that produce the same (account, ref, leg).
- The two halves of an exchange never share a ref: each is a `trade` leg under its own row key, since the other half sits in the other currency's file. No decision hangs on a trade leg, so this can change by rebuild. An exchange whose other currency is not imported leaves its account and appears in no flow.
- A decision whose key no longer exists (twins reordered, a restated row, a removed import, a parser fix) is counted in the preview and listed on the account page with one action to drop it. Nothing reattaches it.

Keys freeze per parser only after a golden key test, an unpadded hour and a day-first date included, and two overlapping real exports that join with zero duplicates and zero holes.

### Time

`time` is the booking time, the one the balance follows: Revolut Completed Date, the Portuguese movement date. Milliseconds.

- A source that prints UTC (Kraken, Coinbase) is stored as printed.
- Wall-clock text is stored as printed too, its fields read as if they were UTC: statement time. No zone column on `import`, no clock field on `Parser`, no zone argument. The stored day is the printed day, and the instant can be off from true UTC by the bank clock's offset. If true instants are ever needed, a nullable `import.zone` and a rebuild add them, keys untouched.
- A date-only row sits at 12:00 UTC of its printed date plus its position in the day in milliseconds, so the stored day is the printed day and the bank's order survives.
- A row stamped ahead of the clock (a bank east of UTC, imported within its offset of the booking) counts in the totals at once and in history from its own day, so the two can differ until that day begins in UTC.

## Imports

```
open         bytes to Doc
view         kept text to rendered text
detect       text to Parser
parse        text to Statement
plan         kept files of the institution, added files and Route to Plan
applyImport  Plan to one write
fold         entry, balance and mirrors to closings and Coverage
```

The user exports a file from the bank or the exchange and drops it on an institution, one file or several. Nothing is written before a preview is confirmed. Several files are a batch: each file gets its own preview, in order, titled with its place (Import 2 of 3), a later file reads the earlier ones as kept, an unknown file fails only its own step, and Cancel or Esc skips to the next file. Entry points: Import file in the palette, in the actions of an institution and of a manual account, and on the Fiat page, a drop of files anywhere on the window (on the page of a manual account it starts from that account), and an Imports section on the institution page. An import started from an account lands back on it when it goes to that account's institution, any other on the institution page.

### Route

An import feeds accounts through a route frozen on its row: `import.accounts` maps each label of the file to one manual account, fixed at apply like `tickers`, so a rebuild never depends on today's account list or on the app language of a later export. The import has no institution column: its institution is the institution of its targets, and all targets of one import lie in one institution.

Bank products are accounts: Revolut Current and Savings are two manual accounts in one institution. Every printed bank balance then observes exactly one (account, asset), an opening is never mistaken for missing rows, and Savings is a node of the graph. Exchange sub-wallets (Kraken spot and earn) are parts of one account, so an exchange stays one pool.

```ts
type Target =
  | { state: 'account'; accountId: string }
  | { state: 'new'; accountId: string; name: string }
export type Route = Readonly<Record<string, Target>>
```

`Route` holds one target per (parser, label) that no kept import routes yet, so two banks' unnamed accounts dropped together stay apart. The rules:

1. A (parser, label) that a kept import of the institution already routes keeps its target and is not a control in the preview. A free control there would split one product over two accounts and count the overlap twice with no hole.
2. A label new to the institution is a control with a default: the manual account the import was started from, when the added files bring a single new label and no kept file feeds that account, else the manual account of the institution already named like the account it would create (so a file removed and imported again finds its accounts), else a new account.
3. A new account is named after the bank and the product (`Revolut Savings`, `Santander`); a label that is an account number shows only its last four digits (`ActivoBank ••8901`, Dmytro 2026-10-18), since account names are tool output and a re-import finds an account by its name. The full number stays in `import.accounts`.
4. Two labels of one bank in an institution may not share a target, in one file or across files. The label that held the account first keeps it, kept files before added ones. Each control carries the manual accounts it may take (`accounts` on the draft's controls): the institution's, less those another label of the same parser already feeds, and the preview also leaves out an account another control is routed to.
5. A route to a removed account counts as unrouted and is asked again, and the answer replaces the dead target in `accounts` of every kept import that names the label.
6. A second Revolut language maps its product names to the English labels, so a language change between two exports does not split a product.
7. A file dropped outside an institution defaults to the institution that already holds imports of its parser, else to the institution named like the bank, else to a new institution with that name. Changing the institution is a new pick. A second login of one bank goes into an institution made first and imported from its page. A file that would make a new institution is offered the institutions it could belong to instead (`homes` on the draft, by name): those no import feeds and no wallet sits in, such as one made by hand for a bank whose export garner did not read yet. One fed by imports is left out, since its own file already names its bank.

### Plan

One pure `plan(draft, route)` sits behind preview, apply and remove, for one institution. It takes statements, never parses and never throws.

- `Draft` is what `read` produced: the institution (existing, or new with its id and name), every kept import and every added file with its parsed `Statement`, the import being removed if any, the institution's manual accounts, the balances stored for them, and one control per label that no kept file routes, with the id and name of the account it would create. `read` mints the ids of new imports, accounts and institutions, so the plan's entries are final. Not in it yet: ticker maps (a file with a unit that is not a currency is refused until step 26), `user:` entries (none are written before step 27) and decision keys (step 22).
- Rows are routed (kept files by their frozen `accounts`, added files by the route) and joined by (account, ref, leg). Among overlapping files the newest wins a shared row: the one whose last row is later, not the one applied last, and on equal last rows the one with the greater id. Its memo, time and ticker map are the ones stored.
- Entries are built with each file's own ticker map, so the result never depends on today's coin list.
- File observations are built, and the result is folded with the institution's `user:` entries and the typed balances outside the windows, so the preview shows each line's `Coverage` before anything is written. It folds without the virtual legs of paired transfers, since pairing needs every account, so a line can differ from the account page where a transfer waits for its other side.
- `Plan` carries the route, the import rows, the entries and observations to insert, the delete scope, one line per (account, asset) with new and known rows, closing and coverage, the skipped and unknown counts, how many typed holdings the files replace, later how many decisions lose their row, the import ids it was computed from, and `blocked`.
- `blocked` is null or the one reason Import is disabled: nothing new (no entry or observation would be added or changed), a label without a target, two labels of one bank sharing a target, or two rows of one file producing the same (account, ref, leg), named with the row.

### Apply and remove

`applyImport(db, plan)` is one write:

1. It refuses when the institution's imports changed since the read, compared by import ids (a second tab, an MCP tool).
2. New institution, accounts and assets, then the import rows.
3. Delete, over the institution's files as they were before the change (kept plus removed plus added): the entries of every account those files feed whose ref is not `user:` or `eip155:`, and the observations inside their windows.
4. Insert, only from the files that remain: the plan's entries and observations.

`removeImport(db, id)` is the same write with the import among the removed, so its entries and its observations go with it, also when it was the only file feeding an account. Removing an account also deletes the imports that feed no account any more. It routes nothing: a label whose account was removed stays without a target, drops out of the kept file's `accounts`, and is asked for by the next import, so a removal never creates an account. A file that routes no label (no booked row) is not stored, and neither is a file whose text is already kept.

- The entry write is a plain insert, never insert or ignore. After the delete a conflict can only be two different rows under one key, and OR IGNORE would also swallow a CHECK or NOT NULL failure. Either aborts the write and shows as `failed`.
- The observation write replaces a same-day row only when its time is later.
- `user:` and `eip155:` entries are never touched.

### Partial windows

Any window is accepted. How a partial Kraken window reads is decided on a real partial export (File observations). A real export usually opens with a non-zero balance, so a partial window is the normal case.

- A window is the span from the first to the last row of one (account, asset) in one file.
- Files join by key: re-importing a file or importing overlapping exports changes nothing.
- The first observation gives the opening, a later observation that differs from the running sum is a hole. Nothing refuses a running sum below zero.
- A product or part that appears in no kept file is invisible. A file's rows do not state its window, so after the last row "no activity" and "not exported" look the same, and a typed balance is the check.

### File observations

One per (account, asset) and day with rows: the printed balance after the day's last row in ledger order, stamped with the latest time among the day's rows, so it sorts after all of them in the fold. Stored in `balance`.

- They exist only where one printed cell is the whole (account, asset) quantity, which is every bank.
- A source with parts (Kraken) writes none: a sum over parts is computed, not printed. Its series chains are checked inside `plan`, and partial Kraken windows are decided on a real partial export. A source without a balance column (Coinbase) has none.
- Files own observations only inside their own windows. Across files the later time wins its day, and on a tie the newest file.

### Coverage

```ts
type Hole = { from: number; to: number; quantity: bigint }
type Coverage =
  | { state: 'outside' }
  | { state: 'ledger'; from: number; to: number; opening: bigint; holes: readonly Hole[] }
```

- Coverage belongs to a line, one (account, asset). `outside`: a line with observations alone. It has no entries, so the ledger says nothing about it, and one account can have a line in the ledger and another outside it.
- `from` and `to`: the times of the line's first and last fact.
- `opening`: the first observation minus the movements at or before it, the quantity the line holds at `from` before anything moves. Zero for a line that starts from nothing or has no observation. It needs no time of its own, since that is always `from`.
- A hole: a later observation that differs from the running sum, between the previous observation and that one, with the difference as its quantity. With daily file observations a hole is located to its day, and it closes when the file that covers it arrives.
- Coverage is computed the same way for every asset. Whether an opening or a hole is a tax issue is decided in `lots`.
- Shown on the account page under its movements: per line in the ledger its currency, the range from its first to its last fact and a non-zero opening, then each hole.
- Drawn on the balance lines (2026-12-15, Dmytro's ask, `design.md`, Line cards): `unknownOf(lines, today)` gives each account in the ledger the stretches of days whose balance no file shows, as `Span`s (`{ from, to }`, the line between those two days): each hole, and the tail from the last fact of its lines that still hold something to today, so a currency the account emptied does not end it early. `worths` returns them beside the points, and `Purse.unknown` carries them to the cards. A line outside the ledger has none, so a wallet's line is never dotted. Before the first fact is not unknown: the account had not started. A quiet stretch between two files that agree reads as known, since no activity and no file look the same (Imports, above).

### Typed balances inside windows

Typed holdings stay observations. Apply deletes the ones inside the files' windows, where the file states the balance: the preview says how many (every stored balance the write removes that is not a kept file's own observation, a same-day balance typed before the file's last row of that day included), and removing the import does not bring them back. A balance typed outside every window stays as a free check and shows as a hole where it disagrees with the running sum.

### The preview and `ImportFlow`

The preview is the plan on screen, printed as a statement of accounts (`Statement` in `-statement.tsx`, `design.md`): one line per account and asset over its whole history at the institution after the import, with its opening (the coverage's balance before its first fact), money in and money out (`paidIn` and `paidOut`, summed from its entries), closing, its new rows against the rows garner already holds, a mark on a closing the bank's own balance contradicts, then numbered notes for holes, skipped rows, unknown types by name, the typed holdings the files replace and what blocks the import. The controls are radio lists under the paper, which follows them; unresolved tickers join in step 26 and the decisions that lose their row later.

```ts
type Shown = { draft: Draft; plan: Plan }
export type ImportFlow =
  | { state: 'reading'; pick: number; shown: Shown | null }
  | { state: 'invalid'; error: string }
  | ({ state: 'preview' } & Shown)
  | ({ state: 'applying' } & Shown)
  | ({ state: 'failed'; error: string } & Shown)
  | ({ state: 'done'; at: number } & Shown)
type ImportEvent =
  | { type: 'pick'; pick: number }
  | { type: 'read'; pick: number; draft: Draft; route: Route }
  | { type: 'reject'; pick: number; error: string }
  | { type: 'route'; route: Route }
  | { type: 'apply' }
  | { type: 'fail'; error: string }
  | { type: 'done'; at: number }
```

- `next` in `src/routes/-import.ts`. `pick` starts a new read from any state but `applying` and `done`.
- `reading` carries the pick number, so a read that answers an older pick is ignored, and the plan on screen (`shown`, `shownBy`), so an institution change keeps the paper up, its choices read-only, until the new read lands; after `invalid` there is none.
- Reading opens, detects and parses every kept and added file into the draft and resolves the tickers of the added ones. Everything that can fail fails here, as `reject` naming the file: an unknown header, an unreadable cell, a balance column that follows its rows in neither direction, a kept import the current parsers no longer read. `plan` only sees statements, so `next` is total.
- `route` changes targets only. An institution change is a new `pick` with the same files.
- `apply` is accepted from `preview` when nothing blocks, and from `failed` as a retry. A refusal because the institution's imports changed shows as `failed` and says to start again: a retry of the same plan is refused again, a new pick (the institution menu, or a new import) reads afresh.
- `done` carries the time the apply landed, for the Imported stamp, and nothing moves it. The dialog waits `settle` (600ms) for the strike, refreshes and closes through `Layer`, which opens the next file of a batch. The machine lives per dialog mount. `mapping { doc, error }` joins between `reading` and `preview` with the step for unknown files.

## Data model

Migration 7, applied in step 17 after a backup of both databases, its SQL in `src/data/schema.ts`: `asset` and `balance` are rebuilt with the migration 2 pattern (create, copy, drop, rename), since a CHECK cannot be altered and a NOT NULL `time` with a computed value cannot be added in place; `account.syncedAt` and the `mcpToken` row go; `import`, `entry` and `decision` arrive.

| Table | Column | Note |
|---|---|---|
| `asset` | `canonical` | Replaces `parent`: a canonical row points at itself and a deployment at a canonical row, never at itself or at another deployment, so the column is a canonical id by construction and the coalesces and casts go. The rebuilt table names `asset` in its own reference from the start. Apple's SQLite runs with `legacy_alter_table` on, and there a rename with foreign keys off leaves a reference to the old name; upstream rewrites it. Naming `asset` is right on both. |
| `asset` | `decimals` | Fiat rows move from 2 to 18, since Kraken EUR amounts carry 4. |
| `balance` | `time` | When the quantity was observed. Orders facts in the fold and lets a newer observation win its day: sync and file observations replace a same-day row only when their own time is later, and sync compares what it read with the latest observation before its own time, so a run that read the chain earlier still records its day. A typed holding always replaces its day. The CHECK ties `day` to `time`. Migrated rows sit at the last millisecond of their day, and today's row at the migration time, so a sync later that day still wins. |
| `balance` | `quantity` | Signed for `fiat:*` only: an overdrawn statement prints a negative balance. Copied as it is, with no scaling branch: sync writes chain assets only and `setHolding` writes 18 decimals whatever `asset.decimals` says. A `fiat:*` row in the old table fails the migration to be looked at: the copy selects null for it and the NOT NULL rejects it. |
| `account` | `syncedAt` | Dropped, unread since step 12. |
| `setting` | `mcpToken` | The row step D2 left behind goes. |
| `import` | `id` | UUIDv7, minted at reading. Not an order: the newest file is the one whose last row is later. |
| `import` | `name` | The file name, shown under Imports. |
| `import` | `raw` | The file as read. Text is kept verbatim, preamble included, since a rebuild re-detects and re-parses from it. A binary container (a spreadsheet) is kept as its bytes in base64, since both hosts refuse blobs, and `view` renders it on every read, so a reader fix reaches old imports by rebuild. |
| `import` | `tickers` | Printed ticker to asset id, frozen at apply. `{}` for bank files. |
| `import` | `accounts` | Label to account id, frozen at apply. The only link from an import to its institution. |
| `entry` | `accountId`, `ref`, `leg` | The key. Deduplication is the primary key and nothing else. |
| `entry` | `time` | The booking time in milliseconds: UTC where the source prints UTC, statement time otherwise. |
| `entry` | `kind` | Four values, frozen here. |
| `entry` | `assetId`, `quantity` | A canonical signed integer in base units: no leading zeros, no `-0`, never zero. `fee` is below zero, `income` above, `trade` and `transfer` either. |
| `entry` | `peer` | The other side's account identifier when the file prints one as such: an address, an IBAN, an account number. Null for the first three banks and for Kraken. Aliased like an address before any AI output. |
| `entry` | `memo` | The row's words, verbatim after trim, cells joined with one space. Normalized only on read. Never tool output. |
| `route` | `fromId`, `toId` | A saved route between two own accounts, one direction, no self route. |
| `decision` | `kind`, `peerAccountId`, `peerRef`, `peerLeg` | `external`: nothing of mine on the other side. `paired`: the receiving leg's key, the row keyed by the sending leg, unique on both keys. A leg cannot be a transfer to its own account. |

- An `import` row exists only once applied. Its format is detected, never stored.
- Kinds:
  - `trade`: one leg of a swap or an exchange. A trade against fiat has a `fiat:*` quote leg, which is where the cost lives.
  - `fee`: in any asset, sharing `ref` with what it paid for. Also an amount withheld on income.
  - `income`: staking, earn rewards, interest, airdrops.
  - `transfer`: in or out of the account, the sign gives the direction. Deposits, withdrawals, payments, exchange adjustments, Coinbase funding, and every row of a type the parser does not know.
  - Kraken's moves inside one account (earn allocations, spot to staking) make no entry: they are dropped by a (type, subtype) table after the raw chain check, not netted inside a ref, since its legacy staking legs share no refid.
- `decision` is replaced whole by either key it names: `decide` deletes every row keyed by or naming either leg before it inserts. Pairs a tier finds are not stored.
- Typed holdings stay observations: `setHolding` upserts the day's `balance` row with the current time, removing one writes 0. Add holding takes an optional day it was held since: the amount is written on that day at 12:00 UTC (never later than now) and again now, so history counts it from that day and the current amount holds even after an earlier removal of the coin; a day after today is refused. They carry no cost, so they never make a lot, and they stay unsigned, so a negative balance only comes from a file.
- A negative balance subtracts from net worth and shows no share; that look and fiat split from crypto in the totals shipped in step 19.
- Recorded purchases are `trade` entries written by hand: an asset leg and a fiat quote leg at a chosen time, in the account where the coins were bought (a manual account for a closed exchange or a P2P seller), and the deposit that brought them here is paired to that account by decision, so the quantity is never counted twice. They are the only hand-written entries.
- Tickers resolve through the Kraken override map (`XXBT` is bitcoin, a staking or earn suffix is the base coin), then held assets by symbol, then the coin list by best rank. A ticker that resolves to nothing becomes the unpriced canonical asset `ticker:<SYM>` (`CanonicalId` grows a third form), never skipped: a skipped row is a disposal the tax report never sees. It is hidden as dust like any unpriced position.
- Prices (step 18). A gap is an (asset, day) before today without a stored price, on which the asset was held or which belongs to a rated currency: the display currency and `Rule.currency`, rated for every day of the history range. A held day is one with a closing that is not zero, so an overdrawn day counts, and a currency is also priced on every day it moves (changed and spent within one day), and gaps start at the asset's first held day, so imported years are valued at their own prices. A coin held now is also priced for the 365 days before today, held or not, and the rated currencies with it, so its price card has a year from the first sync after it was added (Dmytro, 2026-12-13); a sold coin and a currency only for the days they were held. That is one request per coin, the same one that fills its missed days. A coin younger than a year has days nobody can fill, which costs one request per app start. Sources by asset class: `coingecko:` from DefiLlama, per asset in windows of 500 days counted back from now (its chart refuses more than 500 points); `fiat:USD` is 1, stored like any price and never requested; any other `fiat:` from Frankfurter in one request per currency, a closed day taking the last business day; anything else (`ticker:`) is never asked. Five requests run at once and a lane ends at its first failure. A day asked for and not answered is not asked again until the app restarts; a failed request or a failed write is forgotten and retried by the next sync.
- A rate is a fact of the day the ECB published it. Frankfurter's latest rate is the last published business day's and carries that date, so sync and `setCurrency` store it under that day and never under today: asked before the afternoon publication it is the previous business day's, and as today's row it would stay for good. Closed days get their rows from the range, for days before today. A coin has a spot price for today on every sync, a held currency its latest published rate, and a held dollar its 1.
- Limits of the price sources. DefiLlama's daily chart reaches back to mid-2018, so earlier days of a coin stay unpriced and count 0 in history. Frankfurter v1 lists 30 currencies, the ECB's set, enough for now (answered 2026-10-04), so the provider path stays on v1; a currency it does not list stays unpriced and costs two failed requests and one of the five lanes per sync, so five such currencies would stop the past days of every asset. The carry over closed days has no limit, so a currency the ECB stops publishing would keep its last rate.
- Prune counts entries as holders, so a coin held only through another account's entries keeps its prices.
- Left out until needed: a provenance column on `balance`, an account kind for banks, an institution on the account (the tax forms need the platform's entity and country), a value date, the original amount of a card payment, the source's type, a tx hash, a zone, a fee column (fees are legs), a fiat value column (the quote leg carries the cost). The kept file has them, so each is one migration and a rebuild, never a re-export.

Migration 8, in step 18, changes no schema. Builds before that step stored the latest rate under the day of the sync, so a weekday row can hold the previous business day's rate. It deletes those rows, except each currency's newest, which `display` needs until the next sync refills the rest from the range.

Migration 10, with categories in step 23 (reworked 2026-10-05, replacing the planned `decision.categoryId` and pattern `party`):

```sql
create table category (
  id text primary key,
  name text not null unique collate nocase check (name <> '' and name = trim(name)),
  icon text not null check (icon <> ''),
  type text not null check (type in ('expense', 'income', 'transfer')),
  hint text not null check (hint = trim(hint)),
  updatedAt integer not null
) strict

create table rule (
  party text primary key check (party <> '' and party = lower(trim(party)) and party not glob '*  *'),
  categoryId text references category (id) on delete cascade,
  source text not null check (source in ('user', 'ai')),
  check (categoryId is not null or source = 'ai')
) strict, without rowid

create table choice (
  accountId text not null references account (id) on delete cascade,
  ref text not null check (ref <> ''),
  categoryId text not null references category (id) on delete cascade,
  primary key (accountId, ref)
) strict, without rowid

create table note (
  accountId text not null references account (id) on delete cascade,
  ref text not null check (ref <> ''),
  body text not null check (body <> '' and body = trim(body)),
  primary key (accountId, ref)
) strict, without rowid
```

Plus one insert of the seeded categories, their ids literal UUIDv7 strings.

- `category.type`: user intent, not derivable. Without it a month that holds only a refund flips Groceries to the income side, and a pocket move would read as spent.
- `category.hint`: one line on what goes in, read by the model. Names alone are ambiguous (where does a gym go?).
- `rule.party`: `partyOf` output, matched by equality. `categoryId` null is the AI's unsure, never a user rule.
- `choice` and `note` key a movement, not a leg: a fee follows its purchase.
- Removing a category cascades its choices and rules: a movement chosen for it falls back to the rule of its party, if one is left, and any other is open again.

Migration 11 seeds the four categories of step 23e with `on conflict do nothing`, so a category the user already named that way stays theirs, and rewrites three seeded hints only where they still hold the seeded text. Migration 12 seeds Car the same way and trims fuel, parking and tolls out of the Transport hint where it is unedited. Migration 13 adds `merchant` and `identity` (step 23h), migration 14 rebuilds `decision` as the external or paired union (step 22a) and migration 15 adds `route` (step 24).
Migration 18 adds the words on subscriptions and the purchase time (step 31b):

```sql
create table billing (
  accountId text not null references account (id) on delete cascade,
  ref text not null check (ref <> ''),
  billed text check (billed <> ''),
  cancelledOn text check (cancelledOn is date(cancelledOn)),
  source text not null check (source in ('user', 'ai')),
  primary key (accountId, ref),
  check (billed is not null or source = 'ai'),
  check (cancelledOn is null or (source = 'user' and billed is not null and billed <> 'once'))
) strict, without rowid

alter table entry add column paidAt integer check (paidAt > 0)
```

`billed` is a period, `once`, or here null, the AI's "cannot tell" of the queue the AI check replaced (step 31d), which migration 19 drops. `paidAt` is the moment a card was used, where the file prints it (Revolut's Started Date; the table banks print none); `time` stays the booking date, which balances follow. An import rebuilds its entries, so a bank imported before the migration gets it with its next file that brings a new row.

Migration 19 (step 31d) rebuilds `billing` by a new table renamed into its place, every column and key kept, so the AI's word may carry a cancel day too and every word names a period or `once`. It copies every row with a period and drops the AI's null ones, since nothing writes them since the AI check (Dmytro, 2026-12-16):

```sql
billed text not null check (billed <> ''),
check (cancelledOn is null or billed <> 'once')
```

Migration 20 (step 51) adds the user's names and sides for subscriptions and bills:

```sql
create table label (
  accountId text not null references account (id) on delete cascade,
  ref text not null check (ref <> ''),
  name text check (name <> '' and name = trim(name)),
  type text check (type in ('subscription', 'bill')),
  primary key (accountId, ref),
  check (name is not null or type is not null)
) strict, without rowid
```

Migration 21, with budgets in step 25:

```sql
create table budget (
  categoryId text not null references category (id) on delete cascade,
  month text not null check (
    month glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]' and month || '-01' is date(month || '-01')
  ),
  assetId text not null references asset (id) check (assetId glob 'fiat:*'),
  quantity text not null check (quantity = '0' or (quantity glob '[1-9]*' and quantity not glob '*[^0-9]*')),
  primary key (categoryId, month)
) strict, without rowid
```

A row is a target valid from its month until the next row. A `0` row ends it. The glob keeps a signed year out, since months compare as text.

Later, each in place and with its own step:

```sql
create table identifier (
  value text primary key check (length(value) >= 8 and value = lower(value) and value not glob '*[^0-9a-z]*'),
  accountId text not null references account (id) on delete cascade
) strict, without rowid

alter table import add column mapping text check (mapping is null or json_valid(mapping))

alter table import add column zone text check (zone is null or zone <> '')
```

- `identifier`: with the first source that prints a counterparty bank account (an IBAN or an account number). Account numbers found in preambles are already route labels and seed the table then.
- `import.mapping`: with the mapping step for unknown files.
- `import.zone`: only if true instants are ever needed.

The planned SQL was checked in memory on upstream 3.53.4 and Apple's 3.54.0 on 2026-10-04; each migration runs on both builds again before it ships (`foundation.md`, Architecture).

## Fold

`fold(moves, observations)` in `src/data/ledger.ts` gives the closings and the `Coverage` of every (account, asset), as one `Line` each. `moves` are the entries and, later, the virtual legs of paired transfers (`mirrors`), which the caller appends. `ledger(db, institutionId?)` reads both tables and folds them; `portfolio`, `history` and `backfill` read closings through it, the account page its `Coverage`, and nothing writes them. `movements(db)` is the one reader of grouped rows beside it, and `scoped(rows, scope)` filters them to one account, a set of accounts, every fiat line, one merchant or one category. A ref whose legs differ in time or asset, or whose first leg is a fee, does not occur in bank files and is settled with the first exchange parser (step 26).

- Per account and asset: facts plus, later, the virtual legs of paired transfers (`mirrors`), ordered by time, movements before observations on ties. An observation sets the running quantity, a movement adds.
- One closing per line and day that has a fact. Closings start at the first fact, from the opening.
- A line with observations alone is `outside` the ledger and its closings are its observations.
- Sync prices what manual accounts hold from the same lines, so a coin held only through entries is priced like a typed one.
- Display folds per deployment. Holes, pairing and lots fold per canonical asset, so a bridge inside one address nets to zero.
- A running sum below zero is a closing like any other: an overdraft, or a window that starts after the money arrived.
- A virtual leg in a statement-backed account that the statement does not confirm shows as a hole on its day.

## Transfers and the graph

Step 22a (2026-10-07) pairs legs, step 22b (2026-10-07) derives the flows.

`pair(legs, decisions, routes)` in `src/data/transfers.ts` gives every transfer leg one state, over every account at once. A leg is a `transfer` entry with its canonical asset, its exact quantity and its party.

```ts
export type LegKey = { accountId: string; ref: string; leg: string }
type Verdict = { state: 'external' } | { state: 'paired'; with: LegKey }
type Decision = { key: LegKey } & Verdict
type Fit = 'exact' | 'short'
export type Candidate = { with: LegKey; fit: Fit }
export type Via = 'user' | 'twin' | 'route'
export type Transfer =
  | { state: 'unmatched' }
  | { state: 'proposed'; with: readonly Candidate[] }
  | {
      state: 'paired'
      via: Via
      with: LegKey
      sent: bigint
      received: bigint
      saved: boolean
    }
  | { state: 'external' }
```

`with` is the other leg. `saved` says whether the pair's route, from the sender to the receiver, is a saved one, whatever tier paired it. `sent` and `received` are the two quantities as printed, so a shortfall is visible where it is shown.

Fit, between an outgoing and an incoming leg in two own accounts with the same canonical asset:

- `exact`: received equals sent.
- `short`: received below sent by at most the larger of 1.5% and a floor, 1 unit of a currency but never more than a twentieth of the amount, or a tenth of a coin amount (tightened 2026-10-12 from 1% and 10 units: on real data the 10 unit floor matched small purchases against unrelated rows in other accounts; 1.5% keeps a 200 to 197 exchange withdrawal). A fixed bank or exchange fee is a large share of a small transfer, so the bound only decides whether a chip appears unprompted; the by-hand dialog lists every free opposite movement within 30 days, and `decide` takes any shortfall and refuses a gain.
- `converted`, both fiat in different currencies, waits for one real cross-currency pair between own accounts. Crypto never converts: that is a trade.

The tiers, each a pass over every leg still free before the next, so the order of legs never decides:

1. `user`, from `decision`: a `paired` row pairs its two legs, an `external` row takes its leg out. No window, no fit, no search: the row names both legs.
2. `twin`: two free legs in two own accounts at the same instant with the same party and exact opposite amounts pair on their own. The bank printed the same reference on both rows, which is identity, not an amount coincidence: Revolut pocket moves. A leg without words never twins.
3. `route`, from `route` (step 24): a free outgoing leg in an account with a saved route pairs with the nearest free exact counterpart in the route's receiving account within the 4-day window of the next tier, nearest in time, then by key. One direction: a route from A to B pairs nothing sent from B. A short counterpart is left to the next tier.
4. Candidates: every free leg lists the free opposite legs in other own accounts within 4 calendar days (UTC day numbers) that fit, exact before short, then nearest in time, then by key. Both legs are `proposed` and nothing is consumed: a proposal is a chip, never a total.
5. `unmatched`.

Later tiers, with the sources that produce them: `ref` (the same ref in two own accounts, an on-chain send between own addresses) and `peer` (an own address or IBAN printed as the other side), both before `twin`.

Decisions:

- A pair is one row keyed by the sending leg and naming the receiving leg, unique on both keys, with no foreign key to `entry`: it survives a rebuild and dangles harmlessly until its rows return. `decide(key, verdict)` reads both legs (`Unknown movement.`), refuses the same account, a different asset, two legs of one direction or a receiving leg above the sending one, deletes every row keyed by or naming either leg and inserts one, so a verdict replaces whatever it contradicts, from either side. `undecide(key)` deletes the same rows (`Unknown decision.`). Not a transfer writes an `external` row on the acted leg; the other leg of a pair is free again.
- An automatic pair writes nothing; Not a transfer on either leg undoes it.
- A saved route is two account ids, keyed by accounts rather than by the row's words (decided 2026-10-07 over the party-keyed rule first planned): memos vary between months, and two own accounts with exact opposite amounts inside four days is already the strongest signal. `saveRoute(from, to)` refuses one account (`Choose another account.`) and ignores a repeat, `forgetRoute(from, to)` deletes it, `savedRoutes` lists them. Saved from the Transfer to dialog (Always between these accounts, with the pair), from the pair sheet or from the menu of a transfer paired by hand, forgotten from the menu of any paired transfer between the two (2026-12-14).
- Not expressible, on purpose: one leg against several, and a transfer to an own account that has no row yet. The virtual leg (`mirrors` in the fold) and the `account` kind of a decision arrive with the first source that produces a rowless own account, exchange exports (26) or a recorded purchase (27). Until then a leg whose other side is not in garner stays `unmatched`, under a transfer category when the user or the AI filed it so.

Fees:

- A printed fee is a `fee` leg under the row's ref. The transfer leg is what crossed, net on a withdrawal and gross on a deposit the institution credited net, and the fee leg what the institution kept, so the legs add up to the balance change and the transfer leg pairs exact.
- A hidden fee is `sent - received` of a short pair: nothing is stored, the sender's side shows and counts it.
- Spending counts a pair only by its fees (Categories, spending).

Cross currency: a conversion a file shows is a `trade` in that account, so both transfer legs are in one currency. One no file shows is the pair itself: nothing is synthesized, the `internal` flow carries `sent` and `received` as they are, the implied rate is received over sent, and the loss against the reference rate is computed in the view.

```ts
type Amount = { assetId: AssetId; quantity: bigint }
type Flow = { key: MovementKey; time: number } & (
  | { state: 'internal'; from: string; to: string; via: Via; sent: Amount; received: Amount }
  | { state: 'outside'; accountId: string; kind: 'transfer' | 'fee' | 'income'; amount: Amount; assignment: Assignment }
  | { state: 'undecided'; accountId: string; amount: Amount; with: readonly Candidate[] }
)
```

- `flows(movements)` in `src/data/flows.ts`, over the `Movement` rows of any scope: a `trade` leg emits nothing. A paired transfer emits one `internal` flow, from the outgoing leg. A `proposed` leg is `undecided`: no internal edge in the graph, while spending keeps counting the leg until a decision. Everything else is `outside`: external and unmatched transfers, fees, income.
- `proposals(movements)` lists every proposed outgoing leg with its first candidate as a `Proposal` (both keys, accounts, time, sent and received, the fit, both memos, and `mutual`, whether the candidate's own first choice is this leg), mutual ones first, then latest. Home shows them as Transfers to confirm (22c): one row per proposal, from and to with their institution glyphs, the day and the amount sent, and a click opens the pair sheet (`-pair.tsx`, 2026-10-12), which pairs the two legs with `decide` and, when its switch is on, saves the route; `arrived` carries the receiving leg's time for the sheet's date line. Not a transfer stays on the account page's row menu.
- Graph v1 is the Between accounts card on Home (2026-12-14, `design.md`): the `internal` flows of the last 12 months, `hops` on the `Board`, valued at what was sent. It replaced a table of routes by sender, receiver and asset (22b). The outside node is not listed, Spending shows it by category, and proposals stay on the account pages where they are decided. A conversion inside an account is not an edge, and an account with observations alone has no flows. A canvas view of accounts, institutions and transfers comes after it; the library is researched then (`foundation.md`, Later).
- Home's tiles (2026-12-13) read the same values as `totalsOf`: `deeds(movements, context)` in `src/data/spending.ts` lists every movement that counts, oldest first, with its value in the display currency on its own day, its category and its kind: `spent` (`spends` decides), `received`, or `fee`, the hidden fee of a move between own accounts. `totalsOf` sums the same list, so a tile and the Categories page cannot disagree. `worth` in `history.ts` is the net worth walk split into crypto and cash, and `history` its sum; `worths` gives it for all accounts together and for each one, from one pass over the balances; `closes` the daily prices of some coins in the display currency, carried over gaps of up to a week and starting after the last longer one; `importedAt` in `imports.ts` the last import of each institution, read from the time inside its id. `valuer` carries prices forward only, so whoever calls it goes through movements oldest first; a search page's total did not until 2026-12-13 and valued everything at the latest rate.
- Fees on Home (2026-12-14) come from `fees(movements, context)` in `spending.ts`, which goes through movements oldest first, like `deeds`, and counts one once, by the first rule that fits: an exchange its fee legs (`fee` on a trade movement), a move between own accounts its hidden and printed fee, a row of kind `fee` or one filed under the Fees category its whole amount, refunds below zero, a payment its fee legs. A fee leg on income is withheld tax and never counts. The category is known by its seeded id (`feesId` in `categories.ts`), so a renamed one still counts and another with the same icon does not. An exchange fee is in this list and not in `totalsOf`, where trades count nothing, so the share of spending adds it to both sides. `feeOf(row, type)` decides the kind and the quantity for one movement; search's fee words, the Fee column and `monthlyFees` use it too, so the card and the search count a movement alike.
- Money flow (22d, 2026-10-13) is the Sankey of one period's flows: `cashflow(rows, range, scope, owners, context)` in `src/data/cashflow.ts`, pure over the `Movement` rows a page already holds, valued like `totalsOf` through `valuation(db, rows)` and `valuer` in `spending.ts` (each leg at its own UTC day; a row without a rate is left out and counted as `unpriced`). A `Range` is whole months, `from` to `to`, stepped by its own length; `period(grain, at)` is the calendar month, quarter or year holding a month, `grainOf` names a range or nothing. A `Scope` is one institution (its accounts one node) or one account; the scope of all accounts, Home's until its tiles on 2026-12-13, was deleted on Dmytro's word (2026-12-15), and with it the netting of two-way transfers and the loop cut that only it reached. Nodes carry a typed `Ref`: category, merchant (a counterparty under a transfer-type category, by its identity), account or institution (the scope's own node, or `in:` and `out:` leaves for the others), none, other (with what it folded), kept, balance. Rules, mirroring `totalsOf`: a trade nothing; a paired sending leg draws the node to the peer's leaf at `received` and the shortfall plus printed fee to No category; a paired receiving leg only its fee, or, with the peer outside, the peer's leaf into its node; a move inside the scope nothing; an unpaired row under a transfer-type category a merchant or category leaf on the side of its amount legs; expense and income categories net per category, the sign choosing the side; open and unsure rows No category, unnetted. Then the node closes with Kept or From balance, categories and merchants beyond ten per side fold into Other, sub-cent edges drop. The node comes first, then categories, then merchants and accounts, by value, then No category, Other and the leftover.

## Categories, merchants, rules, notes, spending and budgets

Keywords by icon (`src/data/keywords.ts`, 2026-10-12) give the by-hand picker its suggestions: a category is suggested when a word of its icon's list appears in the row's party, the longest word winning. Reworked 2026-10-05 with the AI categorizer (`ai.md`, Categorize), ahead of transfers: categories are their own user state, never a field of `decision`. Merchants joined on 2026-10-06 (step 23h): the party says who, the category what for, the merchant what business it is.

```ts
export type CategoryType = 'expense' | 'income' | 'transfer'
export type Source = 'user' | 'ai'
export type Category = {
  id: string
  name: string
  icon: CategoryIcon
  type: CategoryType
  hint: string
  updatedAt: number
}
type Rule = { party: string; categoryId: string | null; source: Source }
export type Choice = { accountId: string; ref: string; categoryId: string }
type Note = { accountId: string; ref: string; body: string }
export type Assignment =
  | { state: 'open'; party: string }
  | { state: 'unsure'; party: string }
  | { state: 'ruled'; party: string; categoryId: string; source: Source }
  | { state: 'chosen'; categoryId: string }
type Merchant = { id: string; name: string; kind: MerchantKind; updatedAt: number }
export type Identity =
  | { state: 'open' }
  | { state: 'none'; source: Source }
  | { state: 'linked'; merchantId: string; source: Source }
export type Month = `${number}-${number}`
export type Budget = { categoryId: string; month: Month; assetId: `fiat:${string}`; quantity: string }
```

- A movement is one row of `movements`: the legs of one ref in one account, summed per asset. It is categorized as a whole, so a fee follows its purchase. A movement with a `trade` leg is a swap, not a purpose: it has no assignment, no Category cell and never reaches the queue.
- A party is `partyOf(memo)`: `plain(memo)` with every character that is not a letter or a digit turned into a space, every word holding two or more digits dropped (references, phone numbers, IBANs, dates), single spaces. `o2` and `1password` stay, `mb way 912345678` becomes `mb way`. `''` is no party: only a choice categorizes such a movement. `plain` (`core/search.ts`, shared with search): NFKD, marks stripped, lower case.
- `assign(party, choice, rules)`, first match wins: the movement's choice (`chosen`), else the rule of its party (`ruled` with its source, or `unsure` for an AI rule without a category), else `open`. Evaluated on read: no apply-to-past, no order column, no locks.
- A rule matches its party by equality, never by containment: one lookup per movement, no overlap order, and an answer for `bolt` never captures `bolt food`. The model does the generalizing across spellings, once per party. Since `rule.party` and `identity.party` are `partyOf` output stored as keys, a change to `partyOf` rekeys both tables in the same change, a user row winning a collision; its tests pin its output on fixed synthetic memos.
- A merchant (table `merchant`, migration 13) is the organisation behind parties: a name unique folded like `partyOf` (case, accents, punctuation and spacing; the table's nocase index is the floor), a `kind` from the append-only list in `src/data/merchants.ts` (38 organisation kinds, supermarket to government; no person, no website, no parent), edited and removed like a category. The link is `identity` (party, nullable merchantId, source), one row per party like `rule`: `linked` names the merchant, `none` says the party is a person, an own account or unknown, `open` is no row. The AI's row is inserted where none exists, the user's replaces it (`identify(party, merchantId | null)`), removing a merchant cascades and reopens its parties, and Remove AI answers drops the AI's rows and the merchants only they used. A merchant is not a location: a chain is many parties behind one merchant, and one company with two businesses (Uber, Uber Eats) is two merchants. Names from the AI are matched folded like `partyOf` before a row is made. Parties and By follow the identity rows, like Remove AI answers; Movements the ledger.
- A user rule replaces any rule of its party. An AI rule is inserted only where the party has none (`on conflict (party) do nothing`, never OR IGNORE, which would swallow a CHECK failure), so the first answer wins and a user rule is never touched. Unsure is an AI rule without a category: not asked again until it is removed.
- Types: `expense` is spent and `income` earned; `transfer` is neither (since step 23e): money between own accounts (pockets, top-ups, card repayments) and Loans (money lent or borrowed, and its repayment). Refunds, and a person paying back their share, take the category of what was paid. A pocket move takes Transfers by rule, which is what lets categories ship before pairing. Pairing stays separate (Transfers and the graph): a decision says which own account a leg went to, a category what it was for.
- One dialog, two scopes: this movement (a choice) or all like this (a user rule for its party, named in the dialog with the number of movements that will follow it, from the root loader's `pending.alike`: those without a choice of their own, plus this one). All like this is the default wherever the movement has a party. Saving all like this also clears this movement's choice, in the same write.
- Seeded by migrations 10 to 12, editable and removable, no groups:

| Name | Type | Icon | Hint |
|---|---|---|---|
| Groceries | expense | ShoppingBasket01 | Supermarkets, bakeries, butchers, markets |
| Eating out | expense | Restaurant01 | Restaurants, cafes, bars, food delivery |
| Housing | expense | Home01 | Rent, mortgage, condo fees, repairs, furniture |
| Utilities | expense | PlugSocket | Electricity, water, gas, internet, phone |
| Transport | expense | Bus01 | Public transport, taxis, ride hailing |
| Car | expense | Car01 | Fuel, charging, parking, tolls, maintenance, repairs, inspection, car tax |
| Travel | expense | AirplaneTakeOff01 | Flights, hotels, stays, car rental abroad |
| Shopping | expense | ShoppingBag01 | Clothes, electronics, home goods, online stores |
| Health | expense | Medicine01 | Pharmacy, doctors, dentist, hospital |
| Personal care | expense | Scissor | Hair, beauty, gym, laundry |
| Entertainment | expense | Ticket01 | Streaming, games, cinema, concerts, events |
| Software | expense | Cloud | Apps, cloud storage, software, AI tools |
| Education | expense | Mortarboard | Courses, books, schools |
| Insurance | expense | Shield01 | Health, home, car, life insurance |
| Taxes | expense | Taxes | Income tax, stamp duty, government fees, and their refunds |
| Fees | expense | Invoice01 | Bank fees, card fees, interest paid |
| Gifts | expense | Gift | Presents and donations |
| Cash | expense | Atm01 | Cash withdrawals |
| Salary | income | Briefcase01 | Pay from an employer: salary, bonuses, holiday and Christmas subsidies, meal allowance |
| Freelance | income | Laptop | Payments from clients for my own work: invoices, recibos verdes, gig platforms |
| Interest | income | PercentCircle | Interest, dividends, staking, earn and crypto rewards |
| Rental income | income | Key01 | Rent received from tenants for property I own or sublet |
| Other income | income | MoneyReceive01 | Gifts, cashback, prizes, sales of my own things, anything else received |
| Transfers | transfer | ArrowDataTransferHorizontal | Moves between my own accounts: savings pockets, top-ups, card repayments |
| Loans | transfer | Agreement01 | Money lent to or borrowed from people, and the repayments |

- Icons are `CategoryIcon` keys, an append-only list in `src/data/categories.ts` mapped to icons by the `icons` `Record` in `src/routes/-categories.tsx`, so a missing icon fails `tsc` and a new icon needs no migration. It holds 34 icons: those of the 25 seeds (Car uses the car), and spares for the user's own categories: coffee, fuel, phone, pet, baby, people, bank, repeat, tag.
- Notes are the user's words on one movement, shown beside its memo after its kind. They never feed a rule and are never sent to a model.
- `overview` assigns the root loader's movements once and counts the movements of each category and each rule, for the Categories page.
- `queue(all, names, categories, merchants)` and `accept(wanted, known, categories, existing, answers)` are the AI's side, pure, specified with the tool in `ai.md` (Categorize).
- Spending is the part of the graph that touches the outside node. `totalsOf(movements, context)` gives each month of the movements of a scope Spent (money out under expense categories or none, net of refunds under expense categories), In and Out, in the display currency. A paired movement is internal and counts nothing but its fees: its fee legs and, on the sending side, the shortfall of a short pair, as spent under no category; an unpaired movement under a `transfer` category counts its fee legs the same way and nothing else. Trade movements never count. A proposed leg counts like an open one until a decision, since a proposal is a chip, never a total; the month header counts the proposals. Two predicates in `spending.ts` carry these rules: `internal` (a paired movement, or one under a `transfer` category) and `spends` (not a trade, not internal, an expense category in either sign or no category with money out); `totalsOf`, the Movements table's fold and search's spent and received share them, so search counts as the month headers do (`search.md`).
- Refunds net: a category's amount is the signed sum of its movements. Expense categories and open outgoing movements add to spent, income categories and open incoming movements to earned.
- Each leg is valued at its own day's rate. A day without a rate is counted as unpriced and left out, never valued at 1. Months are UTC, like `dayOf`, which for a bank row is the printed month.
- Budgets: `target(budgets, categoryId, month)` takes the row with the greatest month not after it. No envelope, no rollover column. A budget line is valued in its budget's asset: legs in that asset sum exactly, others convert at their own day's rate. The display currency applies only at render.
- Left out: groups, tags, splits, containment patterns, confidence scores, a rules engine with conditions. Fiat assets only at first, one filter at the call site.
- Writes, one domain function each, shared by dialogs and the MCP tool: `createCategory`, `editCategory`, `removeCategory`, `choose(movement, categoryId)`, `setRule(party, categoryId, from?)` (a user rule; `from` is the movement it was made from), `forget(party)` (removes a rule of either source, so the party is asked again), `clearAi()` (AI rules, the merchants only the AI linked, AI identities, AI billing words), `categorize(answers)` (AI rules, new merchants and AI identities in one write), `createMerchant`, `editMerchant`, `removeMerchant` (its identities cascade), `identify(party, merchantId | null)` (a user identity), `setNote(movement, body)` (empty removes), `say(movement, word | null)` (a user's billing word, see Subscriptions), `suggest(answers)` (the AI's billing words, see Subscriptions), a movement being a `MovementKey` (accountId, ref), and with later steps `decide`, `undecide`, `setBudget`.

## Subscriptions

Agreed with Dmytro on 2026-12-13. Steps 31a and 31b built the detector, the words and the reads, step 31c the page, step 31d the AI check (`ai.md`, Subscriptions check). Two tiers: the dates of a payee's charges prove a subscription on their own, and the user's AI app is asked about what dates cannot settle, mostly yearly charges seen once, with the user's mail where it can read it. What the AI says applies at once and reads as the AI's, and the user's word replaces it.

A subscription is a stream: charges of one payee, in one currency, on one calendar schedule. A payee can hold several. Streams are computed on read and never stored.

### The detector

`streams(charges, words)` in `src/data/streams.ts`, pure, over the outgoing charges of one payee in one currency; `dues(stream, from)` yields the days of its next ones without an end, the first from a given day on, and `due` is the first of them.

```ts
export type Period = 'week' | 'two weeks' | 'four weeks' | 'month' | 'two months' | 'quarter' | 'half year' | 'year'
export type Charge = MovementKey & { day: number; amount: bigint }
type Plan = { period: Period; phase: number; day: number }
type Hit = { charge: Charge; slot: number; off: number }
export type Segment = { plan: Plan; hits: [Hit, ...Hit[]] }
export type Stream = {
  proof: UserWord | { source: 'dates' | 'ai' }
  segments: [Segment, ...Segment[]]
}
```

- `periods` gives each period its unit, a week or a month, and how many of them it spans. `day` of a charge counts days since 1970. A plan's `phase` is the unit its cycle starts in, its `day` the day inside that unit, `slot` the number of the cycle, `off` how many days the charge fell from its slot.
- A slot is a calendar date, never a gap in days: a plan on the 31st falls on 30 April and 28 February. A charge belongs to the slot at most 3 days away, 2 for two weeks, 1 for a week.
- Plans tried from dates: every period of months on every date a charge fell. From each charge the run goes both ways and takes one charge per slot, the nearest price within 8% of the one before. The whole payee is tried first with any price, which finds a metered bill that is alone at its payee. Last, on what is left, a run may step its price up to 3 times the one before when every charge has a neighbour in the run within 8% of its own price (`steps` on the search), so two charges at each price: a new price soon after a new billing day makes no three at one price, while a metered bill among other purchases still needs a word. A run is cut where more slots are empty than filled.
- A run counts when chance would produce it at most once in 300 tries, for `h` charges, `x` other charges at the same price, dates spread over `w` days and a period of `N` days: `C(h + x, h) * (w^h - (w - 1)^h) / N^(h - 1)`. The least likely run is taken first, on a tie the one closest to its dates, its charges leave, and the search repeats until nothing passes. There is no minimum count and no confidence score: the limit alone decides.
- Segments of one period become one stream when the later starts after the earlier ends, lives past the date the earlier one was due next, and either its price is near or its first charge keeps the old schedule on a later slot: a new price, a pause, a new billing day. The middle condition keeps apart two plans the user marked one by one. When several streams fit, the one with a near price gets the segment, else the one charged last. A leftover charge joins the end of a stream when it falls on the next slot, inside the stream's own spread plus a day, at 0.9 to 1.5 times the last price, so a price rise joins at its first charge.

What the limit asks for:

| Charges arrive | Needed |
|---|---|
| Monthly or longer, on one date, nothing else there at that price | 3 |
| Monthly, moved by a weekend or up to 2 days late | 4 |
| Monthly, always on a Monday | 6 |
| Yearly, on one date, nothing else there at that price | 2 |

Decisions: 1 in 300 over 1 in 150, which found the same streams and more by chance; weeks never come from dates, since people visit a place on the same weekday and most such habits would read as a plan; a date no charge fell on is never tried, not even the 31st after a charge on the last day of a shorter month, which keeps the due day on a date really seen and costs little: charges that keep arriving late from a date near the month's end can need one more, or lose one.

Limits: two yearly charges a day apart are not proof. Three charges stop being one when a fourth at the same price falls elsewhere, until more follow. A metered bill among other purchases of its payee needs a word. Another purchase can stand in for the real charge on one slot: one within 8% of the price and 3 days of the date where the price has just risen, or one on the exact date where the real charge came a day late. One service paid in two currencies is two streams.

### Words

The only thing stored that decides a stream is a word on one charge, table `billing` (Data model): how it is billed, and the day the user cancelled it. It hangs on a charge since every other key breaks: one payee holds two streams, a price changes, a stream's own id would grow with the history. The stream that holds the charge inherits the word.

```ts
export type Billing = { billed: Period; cancelledOn: Day | null } | { billed: 'once' }
type Told<Source> = Billing & { source: Source }
export type UserWord = Told<'user'>
export type Word = UserWord | Told<'ai'>
```

The AI's word has the user's shape, a cancel day included (migration 19), and counts like it wherever the user said nothing (Dmytro, 2026-12-17).

How words and dates combine, in this order:

1. The user's periods, newest charge first. The charge takes one charge per slot around it with no chance limit. Where the payee's charges are together one run the limit accepts, it takes them all, so a word on a proven stream changes none of its charges. Else it takes prices within 8%, or, when no other charge has exactly its price and the wider run holds at least half of the payee's charges, up to 3 times the one before: a metered bill marked once keeps its past and next ones.
2. The dates, on what is left, and the joining of all segments so far.
3. The AI's periods, on what is still left, always within 8%. A guess keeps `proof` `ai` however its charges fall, so the page can say the AI found it: the promotion of a guess to `dates` by two charges on neighbouring slots stays gone (2026-12-15).
4. The user's word on the newest charge of a stream that has one decides its `proof`. `once` hides the stream, unless it sits on the stream's first charge, where the later charges disproved it.
5. On a stream with no user word, the newest AI word, read the same way (`wordBy` in `streams.ts`), decides its cancel day and whether it recurs: its `once` keeps the plan, as not recurring, where the user's hides it. Its period counts only on a guess, the one stream that grows from it.

So the user beats the dates and the AI, and the dates beat the AI's period.

`say(movement, word | null)` in `src/data/subscriptions.ts` writes the user's answer on the newest charge of the stream that holds the movement, hidden or not, and on the movement itself when none does. It reads only the movement's payee. It removes every AI word of that stream, and of the stream the answer makes, since the user's answer replaces them, and the user's words there that say otherwise; the user's words that agree stay, so a bill held by an older word does not lose it. Null takes the user's words of the stream back and leaves the AI's. It returns `written` and `replaced`, and `undo` puts the words back from them. A movement that is incoming, a swap, a paired transfer or without a party is refused.

### Labels

A label is what the user calls a plan and the side they put it on, table `label` (Data model, step 51). It changes no stream and no word, only how `plans` names the plan and which list, and so which sums, it counts in.

- It sits on every charge the plan has when it is written, since a stream has no id of its own and a word's single charge can leave: an import with the real May charge takes the place of one the dates had taken for it, and another period leaves charges out. A plan takes the name of its newest charge that carries one, and the side the same way, so new charges need no write.
- `say` and `suggest` write the plan's label again on all its charges in the same write as the word, so an answer that keeps only the newest charge keeps the name too. The AI's answer carries a label and never changes one.
- `guess` is the side the payee gives (The page), `type` the user's side where there is one, else the guess.
- `renamePlan(plan, name)` and `movePlan(plan)` are one write: every charge of the plan gets one and the same label, so two plans that became one leave no second name behind. An empty name is none, moving to the side of the guess stores no side, and a label that says neither is no row.
- `labels(db)` is one more read of the root loader. `subscriptions` never sees it, so `kept` needs no label in its key.

Limits: where a plan splits in two, both parts keep the name until one is renamed. A charge that left a plan keeps its copy, so a name cleared while it was out comes back if a period change brings it in again. Two plans of one payee at the same price and nearly the same day can trade charges, and the name goes with the newest named one.

### Reading them

`subscriptions(rows, words, context, now)` is pure over the rows the root loader holds, like `flows` and `deeds`; `words(db)` is the one extra read. A payee's streams depend only on its charges, which of them are spending and the words on them, so those three make a key. A caller that reads again and again passes `kept`, a `Kept` map each reading takes from and refills: a change reads again only the payees it touches, and what a reading did not use leaves the map. The page holds one beside its groupings in `-subscriptions.ts`. The AI tools pass none: a call reads every payee once or twice, and a reading of one payee would empty the page's map.

```ts
export type Subscription = {
  payee: { merchantId: string } | { party: string }
  assetId: AssetId
  period: Period
  proof: 'user' | 'dates' | 'ai'
  dated: boolean
  by: 'user' | 'ai' | null
  life:
    | { state: 'running'; next: Day }
    | { state: 'late'; due: Day }
    | { state: 'ended' }
    | { state: 'cancelled'; lapsed: boolean }
    | { state: 'once' }
  cancelledOn: Day | null
  price:
    | { state: 'fixed'; amount: bigint }
    | { state: 'stepped'; steps: readonly [Step, ...Step[]] }
    | { state: 'varies'; typical: bigint; low: bigint; high: bigint }
  charges: readonly [Charge, ...Charge[]]
  missed: readonly Day[]
  coming: readonly Day[]
  value: number | undefined
  yearly: number | undefined
}
```

- `proof` and `life` are two questions, never one status: who says so, and whether it still runs. The newest charge is the last of `charges`, and what an answer is written on.
- What goes in: outgoing movements `spends` accepts, no swaps and no transfers, confirmed or proposed, grouped by merchant, else party, and currency, across accounts. A charge counts on `paidAt`, else on `time`, at its amount without the bank's fee. A charge the user spoke about stays in whatever its category, and a period word brings the payee's other charges along, so a mortgage filed as a transfer can be marked; a stream of filed transfers the user did not name is left out.
- Life is read against the statements, never today, or every stream would end between two imports. Running until the next charge is due inside its account's statement plus the days of reach, late for 30 days, then ended; also ended when due over 90 days before the newest day of any statement, for a closed account. Cancelled while no charge came more than 3 days after the day the user set; after one it has its normal state again and keeps `cancelledOn`, which is how the page can say it was charged after that day. Only `next`, the day a running one shows, looks at today: it is the first date of the plan after the last charge that is not over yet, the days of reach included, so an old statement never shows a date gone by.
- `dated` is whether the dates give this period without any answer. `proof` cannot say it: a cancelled plan is the user's, though its dates still prove it.
- A price is fixed, stepped when every price between the first and the last held for two charges, else it varies, with its median as the typical one. `value` is today's or the typical price in the display currency and `yearly` that over a year, 52 weeks or 12 months, both undefined without a rate.
- `missed` lists the empty slots inside a segment. The gap between two segments is a pause and not listed.
- `coming` lists the days a running one is charged on within the next year, 366 days so that a yearly one is always in it. Home cuts it twice: to 30 days (`soon`) for Coming up, and, for what is paid every quarter or less often, to twelve whole months for Yearly renewals. A day gone by, within its reach, is listed only while the statement of its account reaches it and shows no charge; with an older statement it was most likely paid. A late one lists none.
- Home reads the two counted lists of `grouped` as `plans` on its `Board`, once per change of the data: Coming up, Yearly renewals, Subscriptions, What you pay for and Price changes draw from them, and `fixed` in each month is what their charges and those of ended ones came to. `checks` are the ones to look at: charged more than `reach` days after the day they were cancelled, with the sum since, or late. The Subscriptions page reads the plans, the checks and the estimate through `recurringBoardOf`. `change` holds the price before the first change of the last 365 days, only for a stepped price.
- `by` is who answered the plan: the user where a user word decides it, else the AI where an AI word sits on it, else null. The AI's word applies at once (Dmytro, 2026-12-17, over suggestions that waited for a confirm: each run left a round of clicks): its cancel day reaches `life` like the user's, its `once` makes `life` `once`, and its guess counts in the totals. Any user word on the plan wins, and `say` removes the AI's words of the stream.
- An AI guess is returned whatever its life, ended included, so every period `suggest` saved reaches the page and keeps its id for a later answer.

Limits: the first charge of a second plan, marked at a payee with other purchases, can take a wrong neighbour until its next one comes. A repriced or metered plan beside other purchases can leave older charges outside after a word when its new price repeats, and those can form a second row that counts too. A word on a wrong neighbour of a proven plan builds the stream around that neighbour: dismissing it can bring the plan itself back, for one more answer. Two plans of one price marked apart become one when the earlier is never charged again. Two equal charges of one day swap their words when a later file prints them in the other order, as with choices and notes. Another period said on a plan its dates prove takes its newest charge out and leaves the rest as a second row, so the page offers Change period only where `dated` is false (Dmytro, 2026-12-14). A period the dates got wrong takes two answers: Mark as recurring on the newest payment with the right one, then Not recurring on the row that is left.

### The AI check

Step 31d (Dmytro, 2026-12-15, in place of the planned `find_subscriptions` queue and its eval): the user's AI app reads the plans and the unsettled charges and answers with typed words only, which apply at once and read as the AI's on the page. The tools are in `ai.md` (Subscriptions check); the data side is in `src/data/subscriptions.ts`.

- `plans(rows, words, labels, context, merchants, now, kept)` is `subscriptions` joined to the movement of each newest charge, newest movement first, each with its `name`, `guess` and `type` (Labels) and its `group`: `subscription`, `bill`, `ended` or `once` (The page). The page and the tool share it; the page names the parties on top.
- `unsettled(rows, words, context, merchants, find)`, pure: the charges the detector would take (`payable`, `spends`, not a proposed transfer) that no detected stream holds, hidden ones included, so a plan the user called not recurring does not come back charge by charge, and with no word of either source. Without `find` only those that can renew: a merchant of kind gym, streaming, games, media, software, telecom, utility, insurer, bank, lender, school, charity, services, marketplace, delivery, transit or parking, or a party holding a whole word of the `repeat` keywords or anual, annual, anuidade, renovacao, renewal, prime, quota, or one with an s after it (whole words, so Primark is not Prime while quotas and mensalidades count; the extra words stay out of `keywords.ts`, which suggests categories), or a party billed by an app store, apple com bill, itunes or google play as whole words, whatever the merchant's kind (`stores`, 2026-12-17, since the merchant of an app store can be a shop and its bank text has no renewal word), and only while its account's statements end less than 366 days plus the reach after it. With `find`, folded like `partyOf`, a charge matches when any word of it starts a word of the merchant's name or the party, a word under 3 letters only as a whole word, so BT and O2 find their charges while one letter cannot list every payee; whatever the kind and age, a charge the AI answered before included, so it can revisit its own answer; the charges that match more of its words first. Any word, not every word: a name from a receipt carries a tier or a domain the bank text lacks (Spotify Premium, spotify.com), and every word required would find nothing and send a held charge to the user as a plan seen only in mail. A `find` that folds to nothing reads as none. Newest first, 60, and `left`.
- Ids: `idOf(key)` is 12 hex characters of SHA-256 over `keyOf` (`hash` in `src/core/id.ts`, shared with the card URI): a plan's of its newest charge, a charge's of its own. No ref, day or chain hash leaves as an id.
- `suggest(db, answers, now)` is one write like `categorize`: `{ id, billed?, cancelledOn? }`, at most 200 by the tool's schema. An id is looked up among every returned plan and every charge `unsettled` could list with any `find`, an AI word on it allowed, so a repeated answer updates its own word; any other is skipped as `unknown`. On a plan, a field left out keeps the plan's, so an answer of one field never drops the other; `once` carries no cancel day; another period on a plan the dates found is skipped as `period`, since only a guess grows from an AI period; its own period and a cancel day pass. On a charge, a period makes a guess from it and `once` closes it; no period is skipped as `period`. The word goes on the plan's newest charge or on the charge, as `ai`; a user word on any charge of the plan, or on the charge, is skipped as `answered`, a second answer for an id already saved in the call as `repeated` (one after a skipped answer is judged on its own, so a cancel day after a refused period still counts), and the insert does nothing on a user row. Each answer, in order, reads its payee's plans again with the words saved so far and its own: one whose period no plan then holds, or that would hide one saved before it, since the plan it makes takes in a newer charge the user called not recurring, is skipped as `answered` too, so nothing is saved that the page would hide. A `once` on an unsettled charge takes it off the default list and shows on no page, since the charge was on none. Every other AI word of the plan goes in the same write, so a plan holds one AI word: a guess that grew from an older charge would else seed a second plan beside the new period. It returns `saved` and `skipped` (`unknown`, `repeated`, `answered`, `period`). `clearAi` deletes the AI's words with the rest of its answers, and Remove AI answers on Categories shows while any AI word is stored, since it is their one bulk undo.

### The page

`/subscriptions` (`subscriptions.tsx`) draws `grouped(data, now)` from `-subscriptions.ts`, which names the party of each of `plans`, by the user's name where there is one with the payee's own kept as `paidTo`, and splits them by `group` into four lists:

- `ended`: ended or cancelled, whoever is paid.
- `once`: a plan the AI called not recurring, drawn under Ended and left out of every total and of Home, so a wrong call shows and takes one click to undo.
- `bills`: paid to a person, which is a party the user or the AI gave no merchant, or to a merchant whose kind is telecom, utility, insurer, bank, lender, government or school.
- `subscriptions`: every other one. A payee nobody named yet is here, where the plan had it among the bills: until merchants are named the page would be all bills.

The last two are the guess: the side the user moved a plan to wins (Labels).

Totals count `subscriptions` and `bills`, running and late, what the AI found included. One without a rate shows a dash and is left out of them. Opening a row shows the payee's movements. Its menu holds Rename, Move to bills or Move to subscriptions on a plan that counts, Change period unless the plan is `dated`, Cancelled with its day, Not cancelled, Not recurring, and Recurring on a plan the AI called not recurring, which writes its period as the user's word. Rename and Move write a label, each other one goes through `say`, which takes the stream's AI words away; Not recurring offers Undo. What the AI decided reads under the name (`byAi` in `-subscriptions.ts`): Cancelled by AI on Dec 10, Not recurring by AI, or Found by AI on a guess; an AI word that changes nothing reads nothing. A movement's menu has Mark as recurring, for what the dates missed or the user dismissed. Not recurring instead of the plan's Not a subscription: rent is none either, and the user would take a right bill off the page.

At the top, Subscriptions by month (2026-12-15) draws `estimated`: what the subscriptions cost each month, through the current month, and next month as a projection. Bills are left out, what the AI found counts, ended and cancelled plans stay, so the line can fall; each plan carries its `type` for that, since `ended` holds both kinds. Each charge pays for the days until the next one, at most a period, twice its reach and two days later, so charges a few days early or late meet while a missed charge or a pause leaves a gap; the last charge of a running or late plan runs on and of an ended one for one period. Nothing of a cancelled plan counts past the day the user set, and when the statements of its own account already show the next charge missing (`lapsed` on the cancelled `Life`) its last charge runs one period at most, since a cancel can be told long after the plan stopped and statements can lag behind the day it is told; other accounts running ahead do not end it, as the user's day says more than their silence. A charge counts at the plan's `yearly` over twelve, times its own amount against the current price, so a yearly plan is a twelfth, a price change a step and a varying price moves with its charges. A month counts each charge by the share of its days it covers, so a cancel shows in this month by its days and in next month in full (Dmytro, 2026-12-15, over whole months). Next month counts what still runs. This month can differ from the monthly sum beside the Bills title: that counts bills, a metered one at its typical price, and every plan for the whole month. Dmytro kept the two apart (2026-12-15): the sum is what the plans cost, the chart what they cost in the days they ran; so they read apart, the sum says `with subscriptions` when there are any, and the chart names its months, `in December, $120.55 in January`. `estimateOf` takes the spans alone, so Kit draws the same card from its invented plans. A plan counts from its first charge in the statements, so the first year of history climbs as yearly plans show up.

## Lots and taxes

`lots(entries, transfers, rates, rule)` is pure and runs at read time. Step 27.

- A lot is one acquisition: the acquiring leg's key, account, canonical asset, acquisition time, quantity, cost and expenses. It opens from a trade's asset leg (cost from the quote leg, fees of that `ref` as expenses), from `income` (cost per rule), from a paired transfer in (the lot moves with its time and cost intact) or from a swap (per rule).
- A disposal consumes lots in the rule's order within the rule's pool. Two readings of ours, since the law orders disposals only and says nothing on fees in kind: a transfer out takes the oldest lots first, and a `fee` paid in crypto consumes lots too. A fee's value counts as an expense only on a trade's `ref`.
- An `external` transfer out closes its lots as a disposal at the day's market value. An `external` transfer in with no recorded purchase behind it is an `Issue` of its own, `unsourced`, never a silent zero-cost lot. Both are readings to confirm. For an asset that forms lots a leg becomes `external` only by a decision on that leg, never by a rule.
- Cash: one `Rule` field says whether cash in another currency forms lots. While it says no, an all-fiat trade forms no lot, and a non-zero opening, a hole and an unmatched leg are issues only for an asset that forms lots.
- A fee that shares a ref with income: the default for a Kraken reward commission is the printed gross income plus the printed fee leg, with `lots` netting the fee. Open until the real export.
- Values are in the rule's currency: a fiat leg in that currency as-is, another fiat at the ECB reference rate of the local day (our stand-in for the statutory buy and sell rates, previous business day when there is none), crypto at the DefiLlama price of that day only where the rule needs a market value, rounded once per form row.
- Output: `Slice`, one form row per lot and disposal (acquired, realized, quantity, cost, proceeds, expenses, excluded or taxable), the open lots, and `Issue = opening | hole | unmatched | unsourced | unpriced | oversold`, each with the leg or the day it points at. Nothing refuses a running sum below zero any more, so a missing early window shows as `opening` where a balance was printed and as `oversold` where none was. A year with issues is shown as incomplete, never as a number. Accounts outside the ledger are listed as not covered.
- Tax days are calendar days in the rule's zone for entries stored in UTC (exchanges and chains). A bank entry is in statement time, so its tax day is its printed day; how `lots` tells the two apart is settled in step 27.
- `Rule` is one typed record: currency, zone, pool (`account`), order (`fifo`), exclusion after N days, the swap reading, income timing, whether excluded losses count, whether cash forms lots. Portugal is its only value and there is no Settings row until a second rule lands; residence periods and moving between countries come later.
- Record purchase on an account resolves an `unsourced` issue.

## Portugal

Read on the AT portal on 2026-09-28 and re-checked 2026-09-30 (CIRS as amended by Lei 24-D/2022 in force since 2023-01-01, renumbered by Lei 31/2024 and DL 97/2026, DAC8 reporting by Lei 26/2026; the AT leaflet "Criptoativos" of December 2025; PIV 28969 of 2025-10-31). Article numbers moved in 2024 and 2026, so cite the rule, not the number. Confirm with an accountant before filing.

- Category G: gains from the onerous disposal of crypto that is not a security. Taxed at 28% on the year's net balance, or aggregated by option, which also aggregates every other category G income under the same option; losses carry forward five years only under aggregation, and a loss against a counterparty in a listed favourable regime never counts (deferred with the institution column).
- Exclusion: lots held 365 days or more. Gains and losses are both excluded, so a long-held loss never offsets a gain. Excluded disposals are still declared (Anexo G1). The exclusion, the swap deferral and the staking deferral all fail when the counterparty is not resident in the EU, the EEA or a state with a tax treaty or exchange of information; v1 assumes every counterparty qualifies, and the non-qualifying path (Anexo G 18B, income taxed at receipt) arrives with the institution column.
- Crypto for crypto: no taxable event when the exclusion does not apply, and the coins received take the acquisition value of the coins given. The statute carries the value, not the date. PIV 28969 carried the date for one narrow case, an immediate technical hop into a stablecoin before a sale in EUR. `Rule.swap` is `resetExcluded`: date and value carry for lots under 365 days (a reading), and a lot held 365 days or more is an excluded disposal whose received coins start at market value on the swap date (the literal statute). Another reading (`carry` on every swap, or `reset` on every swap) is added as a value only when an accountant asks for it.
- FIFO: the coins sold are the ones acquired first, applied per entity. One exchange login is one garner account with its sub-wallets as parts, and one address is one account, so the pool is the account. Bank products are separate accounts of one entity: that matters only if cash forms lots, and then the pool for cash is the institution.
- Cash: whether foreign currency cash forms lots, so that holding USD or GBP makes FX gains, is a question for an accountant. Until answered `Rule` says no.
- Values: the consideration actually paid or received. Fees necessary and effectively borne for the acquisition and the disposal are deductible. Market value only for income in kind, exchanges for goods, and swaps whose date resets.
- Staking, earn and interest paid in crypto by a qualifying payer are taxed as a gain when the coins received are sold, at zero cost as our reading (the statute taxes the whole later gain, no ruling found); a non-qualifying payer taxes them at receipt at market value, which then becomes the lot's cost. Running a validator or mining is category B, not modelled.
- Forms: Anexo G (taxable disposals), G1 (excluded), J (foreign platforms). Every row is one acquisition date and value against one realization date and value, expenses in their own column, plus the platform's entity and the counterparty's country. v1 exports the slices as CSV; entity and country arrive with the institution column.
- Losing tax residence counts as a disposal at market value. From 2026 platforms report per user totals under DAC8, first report due 2027-05-31. Both are later.

## Export formats

Exchanges researched 2026-09-26, banks for the plan of 2026-10-04. Revolut is settled on two real exports (2026-10-04). The rest is to confirm on real files, two overlapping exports per source.

Revolut, step 16:

- File name `account-statement_<from>_<to>_<language>_<hash>.csv`, language `en-us`. Header `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance`. No BOM, LF line ends, a description with a comma is quoted. Amounts carry 2 decimals.
- A file is laid out in Product sections (Current and Savings). The section order can differ between files, and inside a section rows are in Completed Date order, never decreasing, not in Started Date order. `chain` orients each series, so the layout is not relied on.
- Started Date is the moment of purchase and becomes `paidAt`. Card rows book up to 7 days after it, every other type on the same day. A cell that is unreadable, not after 1970 or later than the completion gives null, never a refusal.
- The export range filters on Completed Date, the same cell the stamp and the balance follow, so a ranged file has no break inside.
- PENDING and REVERTED rows have no Completed Date and no Balance: they are void and counted.
- `previous Balance + Amount - Fee = Balance` on every transition, zero breaks.
- A file may open with a non-zero balance in any product.
- A fee is printed as a row of Type Charge with Amount 0.00 and the value in Fee: one `fee` leg under a key whose amount is `0`. No other row has a fee.
- Every Savings row has a mirror row in Current at the same completion second with the opposite amount: exact twins for `pair`.
- In the range both files cover, every row has an identical key in each, none only in one file. The row key joins overlapping exports with zero duplicates.
- Identical rows in the same second occur, so `n` is needed.
- Types the parser knows: Card Payment, Transfer, Card Refund, Charge, Deposit, Rev Payment, Exchange. Any other type is a `transfer` counted in `unknown`.
- From public files: the export follows the app language (fr, es and pt headers were seen, with translated Type, Product and State values), a 2021 generation prints the hour unpadded, and a Portuguese fixture shows an interest row whose Fee is tax withheld.
- Still open: whether the clock is UTC or local wall time (stored as printed either way), the other half of an Exchange (a second currency file), an interest row, whether two pockets under one Product print one running balance or one each, and whether a closed pocket keeps its section in later exports.

Santander Portugal, step 21, settled on two real exports (2026-10-05):

- A true BIFF8 `.xls` (a compound file, not an HTML table), one sheet. Five preamble rows (an export date, titles, no account number), then the header `Operation date, Effective date, Description, Amount( EUR ), Account balance( EUR )` in the English online banking. Dates are `dd-mm-yyyy` text cells, amounts and balances number cells with at most two decimals, every row prints its balance, newest first.
- The operation date is the booking date; the effective (value) date is left out. A second export of an overlapping range joins clean in either order: the shorter one after the longer is nothing new, the longer after the shorter adds only its older rows, no hole.
- Descriptions hold names and references. No pattern masks them; they reach a model only through `categorize`, and their folded words through `subscriptions` where no merchant names the payee (`ai.md`, Bank text).

ActivoBank, step 21, settled on two real exports (2026-10-12): an `.xlsx` from the site's Movimentos export (the app exports PDF only), a title line with the account number, then Moeda, Tipo, Data de and Data até lines, then the table Data Lanc., Data Valor, Descrição, Valor and Saldo, oldest first, every row with its balance, dates as serials formatted `dd/MM/yyyy`, amounts as numbers; `view` renders it like a BIFF file, dates as `dd-mm-yyyy`. The rows that are taxes or interest (stamp duty, withholding) stay transfers until a kind rule is forced.

Kraken ledgers, step 26:

- `txid,refid,time,type,subtype,aclass,subclass,asset,wallet,amount,fee,balance`. Seven header generations exist: older files lack `subclass` or `wallet`, some carry an `amountusd` column. `txid` is one row, `refid` the event, so both sides of a trade share it. UTC.
- The running balance is per printed asset and wallet, not per asset: `balance = previous + amount - fee`, the fee in the row's asset. On six public files, 27 series keyed that way hold on every transition; keyed by asset alone they break. Wallets seen: `spot / main`, `earn / flexible`, `earn / liquid`.
- Legacy codes XXBT, XETH, ZEUR, ZUSD. Staking and earn suffixes (`.S .M .F .B .P` and more, the list is taken from the real export) are the base coin. Subtype `tradespot` exists.
- Legacy staking legs (`spottostaking`, `stakingfromspot`) share no refid: each is a single-row group. Earn deallocation and migration rows do share one. So internal moves are dropped by a (type, subtype) table, never by netting inside a ref.
- An internal row can be one-sided: `spotfromfutures` has no counter-row, since Kraken Futures keeps its own ledger. Dropped, it leaves entries off the printed balance, and Kraken writes no file observation to show it. What `plan` checks at the end of a series, and what such a row becomes, is settled on the real export.
- Fees paid in fee credits show as `KFEE` and are skipped, rows with a blank `txid` failed and are skipped. Withdrawals carry no destination address, so a Kraken withdrawal to an own wallet is a twin or a decision until on-chain movements exist.
- To confirm: XXBT or BTC in current files, the `wallet` strings, fractional seconds, printed decimals, the reward commission, and how a partial window should read.

Coinbase transaction history, step 26:

- A preamble with the user's name, then `ID,Timestamp,Transaction Type,Asset,Quantity Transacted,Price Currency,Price at Transaction,Subtotal,Total (inclusive of fees and/or spread),Fees and/or Spread,Notes`. Five header generations are known and a 13-column form with sender and recipient address columns is reported, seen only in fixtures. Fiat columns carry currency symbols. UTC.
- A Convert is one row with its destination only in Notes, and an Advanced Trade keeps its quote side there too. Send rows carry the destination address in Notes, which becomes `peer`. Card buys have no fiat deposit row, so the funding rule comes from a real export. The cost is Subtotal plus the fee, or Total, never both.
- Coinbase prints a deposit net of its fee: 2990 credited of 3000 sent. The parser emits the gross transfer plus a `fee` leg wherever the file gives both, so the bank's 3000 pairs as exact; a withdrawal is the net transfer plus the fee leg, so the receiving bank's amount pairs as exact.
- No balance column: no file observation and no check. A missing early window shows only as a sum below zero, a missing middle window not at all, and a typed balance is the check.
- The preamble is kept: `raw` is the whole file, since a rebuild re-detects from it, and no tool returns it.
- To confirm: the header generation of a current export, whether one event can span two ids, and whether ids stay stable across exports and generations. That needs one old and one new export of the same account.

## On-chain movements, later

After imports, transfers and lots work on exchange data. The fetching half exists since step 29b: Discovery (`discovery.md`) keeps whole transactions in a store of its own (`tx` and `touch`, with a `crawl` row per account and chain as the block cursor, migration 16) through the `Explorer` port, keyless through Routescan, and `decode` names their sends by the ledger's leg names (Keys). So the on-chain step is a projection of that store into `entry`, with no second fetcher, and chain entries become rebuildable like imports.

- Plain RPC cannot list an address's transactions, and PublicNode refuses archive ranges, so keyless `eth_getLogs` history does not exist. Etherscan's free tier dropped Base, OP, BNB and Avalanche in 2025.
- EVM entries pair by `ref`: the same transaction in two own addresses.
- Once an address has entries, sync stores an observation whenever the chain balance differs from the fold's closing, not from the last observation, so a balance that disagrees with the ledger shows as a hole.
- Tokens outside the top 1000 that moved through an address get an unpriced asset row, hidden as dust. Rebasing tokens change balance without a movement, which the fold reports as a hole.
- The `identifier` table arrives with the first source that prints a counterparty bank account (an IBAN or an account number). The mask extension (bech32 and base58 forms) arrives before the first tool that returns a `peer`, with this step at the latest.

## AI path, later

What a tool may return and how a model categorizes parties are designed in `ai.md` (Bank text, Categorize). On the ledger side:

- `peer` leaves the app only as an alias. Bech32 and base58 forms join the mask before the first tool that returns a `peer`; base58 is case-sensitive, so the `lower()` CHECK on `alias.address` goes in that migration.
- Unknown files: a mapping step for a file no parser detects, a `Mapping` inferred by the model or filled by hand, stored in `import.mapping`, with the `mapping` state of `ImportFlow`. Then a file parked in garner and the tools `park_import`, `list_imports` (parsed fields only: parser, range, counts), `preview_import` and `apply_import`. A raw CSV dropped straight into a chat app goes to that provider whole, withdrawal addresses and descriptions included; only the parked path keeps the guarantee, and the UI says so.

True from migration 7 on, so none of this needs a re-export:

1. Raw files are kept whole and entries rebuild from them, so any column a classifier later needs is a migration and a rebuild.
2. `memo` is stored verbatim and normalized on read.
3. A category lives on user state (`choice`, `rule`), never on `entry`.
4. A rule does not depend on leg keys.
5. Withheld amounts are legs of their own.
