# Discovery

The on-chain history of the EVM accounts the user includes: read as whole transactions from one explorer, decoded into sends, later read from the user's side, drawn as a flow and exported. Step 29 in `foundation.md`. Approved by Dmytro on 2026-12-01 with the picks recorded here. Built so far: 29a (the page on Kit), 29b (the store, the explorer, the job) and 29c (reading it: roles, effects, values, the balance check, the flow).

## What it is, and is not

Discover reads everything the included accounts did on chain, as whole transactions and not only the legs that touch them: native value, internal calls, ERC-20 logs and gas. A whole transaction is what lets a claim signed by one address and paid to another be read as one event that links both.

- Not the ledger. It writes no `entry` and feeds no net worth, spending or search. The on-chain step `ledger.md` plans becomes a projection of this store, with the leg names it already fixed.
- Not automatic ownership. An address is the user's only when it is an account. Discovery proposes, as `pair` does.
- Not started from MCP. No tool starts a read, includes an account or answers a candidate. Step 29e adds one read tool over the anonymized export and nothing else.
- Not anonymous against someone who reads the chain: an export with exact amounts and dates can be matched to public transactions, which is why the export has precision options.

Ethereum mainnet first. Tables and types carry the chain id and an explorer declares the chains it serves, so another EVM chain is a constant.

## Decisions

1. Own addresses are the EVM accounts. There is no paste box and no third home for an address. An account takes part only once the user includes it: a `crawl` row is that yes, and only `adopt` writes one, from its Included switch (on `/discovery` or the account's page) or Include in a transaction row's menu, so an account an AI app made through `add_account` is never read or exported as the user's without it. It is a switch per account (Dmytro, 2026-12-02), where the plan had Discover ask once: a no then needs no storage.
2. One explorer, Routescan, keyless, behind an Etherscan-shaped adapter, off until the user switches it on in the page. Every keyless option tells someone the address set with the IP; this one needs no account. Blockscout needs a key since 2026-07-01.
3. No reading of addresses that are not the user's. Discovery reads the included accounts, shows who they dealt with and grows when the user says Mine. A bounded look at the addresses the user sent to is a later step with its own yes.
4. A store of its own now, `entry` later. Canonical rows keyed by chain facts are kept, not provider responses, so another source never asks for the same transactions again.
5. The registry of known contracts (29c) holds public infrastructure only, hand-written from each project's own deployment page.
6. Pseudonyms in the anonymized export are a keyed HMAC, `a_` or `t_` plus 12 hex, beside the MCP mask, which stays as it is.
7. Export precision is the user's: exact amounts and dates, amounts rounded (whole numbers up to ten thousands) or in bands, dates rounded to the day, week, month or quarter, with a recommended default. Whether AI apps may read the export is a separate switch in Settings, off until set.
8. Host changes: the provider member in both hosts, a `save` method for export files (29d), and `GARNER_DB` for the dev host's database path.
9. A page at `/discovery`, opened from the palette, its page in Settings and an EVM account's page, in development builds only until its redesign is finished and Routescan's terms are settled (Dmytro, 2026-12-26; `foundation.md`, step 53). The flow is `SankeyChart` over a pure reduction, hued by party (`design.md`).
10. No confidence field: each reading has one basis and names it. A refused request stops the job and Discover resumes it, with no timer and no change to the gate's policy.

## The source

`Explorer` in `src/data/explorer.ts` is the port: `list` (the transactions that touch an address from a block on, as `Touch` rows with the `Hit`s on the address's side), `load` (one whole `Tx`: envelope, receipt with logs, value-moving internal calls) and `held` (balances at a block, for the balance check of 29c). `pace` is the gap between requests and `chains` the chain ids it serves.

`src/data/explorers/routescan.ts` is the one adapter. Provider path `/1?<query>`, checked in both hosts against a fixed chain id and a query of word characters, `=` and `&`.

- `list` asks for the block of 768 seconds ago (`getblocknobytime`, about 64 blocks under the head), stops there, and reads `txlist`, `txlistinternal` and `tokentx` for the address, ascending, 1000 rows a request. A full page is cut before its last block so every list stops at the same block, and a block bigger than a page is read to its end. Failed rows and zero or self transfers leave no hit; a creation's peer is the contract it created, and the zero address is nobody. A `Batch` also carries that settled block as `head`, so the job can tell how far a listing has come.
- `load` is three requests: `eth_getTransactionByHash`, `eth_getTransactionReceipt` and `txlistinternal` by hash. An answer that cannot be read gives null, which the job counts and passes over.
- `held` uses `balancehistory` and `tokenbalancehistory` at a block.
- A body that says no (`status` 0 with a text result, or a JSON-RPC error) is thrown as "Routescan refused the request.", anything unreadable as "Routescan answered in a form Garner cannot read.".

Read live on 2026-12-01: history reaches back to 2015; the empty list is `status` 0 with an empty array, by address and by hash; the proxy answers an unknown hash with a null result; a receipt from before Byzantium carries a `status` as later ones do, `0x0` for a failed transaction; no rate limit is published, and the adapter spaces requests 600 ms apart. The proxy's `eth_blockNumber` stood still for hours while the lists and `getblocknobytime` were current, which is why the settled block comes from the latter; it refuses a time in the future, so a clock running ahead fails the run with the refusal. A request can hang; both hosts give up after 30 s and the job fails with that sentence.

Terms, for Dmytro: the API terms allow a personal local copy and say nothing on AI. One clause speaks of "internal business purposes" and another of "personal use", and the privacy text gives two retention periods for IP logs (5 days and 24 months). "Powered by Routescan.io APIs" stands in the credits. Whether the conflict matters for a distributed app is his call before a release carries this.

## The store

Migration 16, four tables. Amounts are digit strings in the token's smallest unit, addresses and hashes lowercase.

- `tx (chain, hash)`: block, position, time, sender, target or created, value, input, status (`success`, `reverted`), fee, `logs` and `calls` as JSON arrays. A transaction is kept once, however many accounts it touches.
- `touch (chain, hash, accountId)`: the block, the time, whether the account signed, and its hits. It is the explorer's list as it was read, kept apart from `tx` so a decoded transaction can be checked against it.
- `crawl (accountId, chain)`: `listing` from a block, or `listed` through a block with the balances held there. The row is the user's yes for that account.
- `tag (chain, address)`: the user's answer for an address that is no account, `external` or `exchange` with a name from a closed list. Written from 29c.

`touch` and `crawl` cascade from `account`; `orphans` in `crawl.ts` deletes every `tx` no touch names, and runs with account removal (`prune`) and with `exclude`.

## Decoding

`decode(tx, wrapped)` in `src/data/decode.ts`, pure and total: it runs on chain-authored bytes and never throws.

- `native`: the transaction's own value, when it succeeded, to its target or to the contract it created.
- `internal:<index>`: each call that moved value and did not fail, numbered as the explorer listed them.
- `log:<index>`: each ERC-20 `Transfer` with exactly three topics and 32 bytes of data. Four topics is an NFT and is left out. For the wrapped native token, `Deposit` and `Withdrawal` are a mint and a burn.
- `gas`: the fee, from the signer to nobody. A reverted transaction is its gas alone.
- The zero address is nobody on either side, a quantity is above zero, and a send to oneself is no send.

These are the ledger's leg names, so `eip155:<chainId>:<hash>` plus the leg is the key the later `entry` projection needs.

## The job

Two machines, each a union with a pure `next`, ignored events returning the same reference.

`Crawl` (`src/data/crawl.ts`), stored, one per account and chain:

| From | Event | To |
|---|---|---|
| `listing` | `batch` | `listing` from the block after `through` |
| `listing` | `settle`, the last batch with the balances read after it | `listed` at `through` |
| `listed` | `again` | `listing` from the block after `through` |

`land` writes a batch's touches and the crawl's new state in one write, both guarded by the block the batch was asked from: a repeated or stale batch writes nothing, and a batch for an account removed meanwhile inserts nothing. `include`, written only through `adopt`, and `exclude` are the two writes of an Included switch; `exclude` forgets what was read for the account.

`Job` (`src/data/discovery.ts`), held in the tab on a module store:

| From | Event | To |
|---|---|---|
| `idle`, `stopped`, `failed` | `start` | `running` with a fresh `Run` |
| `running` | `list`, `find`, `load`, `loaded`, `skip`, `price` | `running` with the `Run` advanced |
| `running` | `cancel` | `stopping`: the transaction in flight finishes and is kept |
| `stopping` | `find`, `loaded`, `skip` | `stopping` with the `Run` advanced |
| `stopping` | `finish`, `fail` | `stopped` with the last `Run` |
| `running` | `finish` | `idle` with the last `Run`, or `failed` with the count when anything was skipped |
| `running` | `fail` | `failed` with the sentence and the last `Run` |

A `Run` is what the page draws (2026-12-07): its `phase` (listing, loading or pricing), the account being listed, the List share, the transactions found, done and to do, the price steps done and to do, the last six rows (`feed`), the transactions loaded in it (`loaded`, by chain and hash) and the hashes skipped. Every rest state keeps the last `Run`, and `stopped` is its own state so the page can say where a stopped run stood.

- `list` carries the account and the List share: within a crawl the blocks covered since the run started on it over those up to `head`, across crawls the finished ones plus that part over the finished plus the ones left. It never moves back, so a Resume that lists again keeps the bar where it was.
- A run that fails, by a refusal or by a transaction it could not read, fills its prices without `price` events, so it rests in the phase where it broke.
- `find` carries how many sought transactions a batch named, its last six as rows, and which of those are already in `tx` (another account's, or an earlier run's).
- `load` carries the row of the transaction about to load and the run's total, the loads done plus the transactions left in the chain's piece; `loaded` and `skip` count it.
- `price` carries the steps of `fill` (Values).

- An included account whose address the registry knows is left out of the plan, and the chain's native coin counts as listed whatever the coin list holds.
- The job holds no work list. `upcoming(view, skipped)` picks the next piece from what the database says is unfinished: a listing crawl first, then the touches with no `tx`. So Discover and Resume are one action and a restart loses nothing.
- A transaction is loaded when the account signed it or one of its hits is in a coin the `token` table lists. Unsought tokens are listed and never loaded.
- Before each load the runner checks that a touch still names the transaction, so an account switched off or removed mid-run is asked for nothing more.
- Anything thrown fails the run where it stands, with everything kept. A load that resolves to null is skipped, the run ends `failed` with the count, and the next start tries it again.
- A run that is out of work sends `again`, once, to every crawl it has not listed. So Resume loads first, every Discover ends caught up, an account listed for the first time does not leave the others behind (2026-12-07), and a transaction that never reads does not stand before newer blocks.
- `discover(db, fetch, explorer, settle)` starts only from a rest state, awaits `settle` (the page reloads its data there) before the run rests, so the card never shows a rest line over stale counts, and spaces requests by the explorer's `pace` through one wrapper around the gated `Fetch`.

## What is known

`src/data/known.ts`, typed constants, no fetch. `Known` is a chain, an address, a name and a kind: `dex`, `vesting`, `wrapped`, `staking` with its `Claim`s, or `token` with the coin it is. `registry(entries)` gives `at(chain, address)`, `wrapped(chain)`, `wraps` and `tokens`. Every entry is public infrastructure, written by hand from the project's own deployment files.

- A `Claim` is a claim event of a staking contract: its name, its topic, how many words of data it carries and which words are the holder, the destination and the amount. Nothing in it is indexed. Both claims were checked against the contract's own logs: one topic, the words in place, and a token `Transfer` from the contract to the destination for the same amount in the same transaction.
- A `token` entry lets a coin be loaded, read as sought and priced without the weekly coin list, which holds only the top 1000 and can drop a coin.
- `pools` maps a swap event's topic to a kind of pool (`v2`, `v3`, `curve`). It names a kind, never a brand: forks share the topics. A venue with one fixed address (a router, a settlement, a vault, a pool manager) is a `dex` entry instead, matched by address.
- No exchange wallets: no exchange the user names publishes its own, and no label list can be vendored. An exit is the user's answer.

## Roles and answers

`src/data/roles.ts`. `read(tx, registry)` decodes a transaction once into its sends and its claims. A claim counts only when the registered contract's event is matched by a send from that contract to the destination for the same amount.

`evidence(reads, own, sought)` reads sends and signers, never effects, so roles do not depend on classification:

- `paid`: an own account sent it value in a transaction it signed, as a plain transfer: native with no calldata, or a `transfer` call on the token that names it. One per paying account, with the count.
- `returned`: it was paid that way and later paid an own account, in the native coin or a sought token.
- `claimed`: an own claim paid it.
- `claimant`: it is the holder a claim names, or signed one, and the claim paid an own account.

An address that only sent to the user, a pool or router reached inside a call, a pulled token, a transfer a token logs beside the one that was called, and a forged event give nothing: anyone can write those into a history.

`roles(accounts, tags, registry, evidence)` gives `role(chain, address)`: the account, then the user's tag, then the registry, then the evidence (`candidate`), else `unknown`. Only an included account is own: one added elsewhere, by hand or by an AI app, is a stranger here until its switch is on, and an included account whose address the registry knows is passed over. Answers are `tag` rows, `external` or `exchange` with one of four names, replaced whole by `tag` and removed by `untag`.

## Effects

`classify(read, view)` in `src/data/classify.ts`, pure and recomputed on read, so an answer changes it without a fetch. One `Event` per transaction, one or more `Effect<Id, A>`:

0. Gas is set aside as the `fee` of the signer, and each send a claim accounts for as a `reward`. The rest never nets against them.
1. A `reward` belongs to the claimant: the holder the event names when it is an account, else the own signer. Paid elsewhere, a second effect says where: a `move`, a `deposit` or a `sent`. A registered contract paying without its claim event is `received`.
2. A send between own accounts is a `move`.
3. The rest is summed per wallet and asset. Assets out and other assets in are one `swap`, the net outs sold and the net ins bought, each with its wallet, so a refund, a route through pools and a payout to a second wallet collapse. The venue is the wrapped token when the two sides are the native coin and it, else a `dex` the transaction called, else a `dex` that logged, else the kind of pool whose event is there, else nothing.
4. Otherwise every send is its own effect: `deposit` and `withdrawal` at a tagged exchange, else `sent` and `received`, to or from nobody when burned or minted.
5. `unsought`: none of the user's accounts signed, and the token is in neither the coin list nor the registry and no own account ever moved it in a transaction it signed.
6. A transaction that was listed and not loaded reads from its hits (`listed`): never unsought when an own account signed it, and a hit between own accounts once, as a `move` also when only the receiving side was listed.

`Held` is a wallet, an asset and a quantity. `Id` and `A` are parameters so the same union serves the page (`Valued`) and the exports of 29d.

## Values

`src/data/values.ts`. A `Valued` amount carries the number, the symbol and its value in the display currency, or null for each that is not known.

- The price is the coin's stored quote for the event's own UTC day or nothing, divided by the display currency's rate of that day or the last published one up to five days before. Nothing is carried forward further.
- `fill(db, fetch, needs, currency)` runs at the end of every run, a failed one too, and swallows its own errors. It asks Frankfurter once for the years the rates lack, then DefiLlama for a coin and a whole calendar year a request, and writes the coin's `asset` row with the days that had no price: a stored day is never rewritten. A day asked and not answered is remembered for the session. A chart that fails ends the charts of that run, and Stop refuses every request after it. No address goes to either provider. It reports its steps, the rates as one and each chart as one, to a callback the job turns into Pricing, except after a failed run.
- Unpriced, and shown as `-`: a coin on a day the chart has none for, today unless a sync stored its price, a token outside the coin list and the registry.
- `prune` keeps the prices and the coin rows of coins a remaining touch names, of the wrapped token of a chain a touch remains on, and of registry tokens.

## The balance check

`src/data/check.ts`.

- `holes`: for an account whose listing reached the settled block and whose transactions are all loaded, the signed sum of its sends up to that block against the balance read there, for the native coin and every listed coin it moved. A difference is a hole, shown in `negative` under the transactions. It is what names a rebasing token, a missing internal call, a validator withdrawal or an indexer behind its own head.
- `mismatched`: a loaded transaction whose native, internal and transfer legs for the account differ from what the explorer's lists said, as a multiset of peer, asset and quantity. Counted, shown as one `dim` line.

## The flow

`graph(events, range)` in `src/data/graph.ts` reduces effects the way `cashflow.ts` reduces movements, with several wallets inside: one unit (the display currency at the event's day), one link per ordered pair, opposite moves netted, the smallest move that lies on a loop rerouted to two leaves, each wallet closed with Held before or Still held, and past ten named leaves a side the rest folded into Other. Left is where value came from, the wallets stand in the middle, right is where it went. A wrap draws nothing, unsought amounts are left out and unpriced ones are counted in a caption. Netting and the loop cut live only here since the money flow of all accounts went (2026-12-15); closing and folding exist in both.

## The page

`src/routes/discovery.tsx` with its sections in `-discovery.tsx`, reading `overview` (`discovery.ts`) and `reading` (`reading.ts`), which builds everything above from the rows in one pass:

- One `RunCard` (`-run.tsx`, 2026-12-07, prototyped on Kit's Run page, which drives the same card from a simulation): `Months` in the phase's hue, a line over a `dim` note, both morphing as they change, and one button. Off: the sentence naming Routescan, the privacy notice under it (Dmytro, 2026-12-03), and Switch on, which writes the `explorer` setting. On: Listing the account with how many were found, Loading n of m with the time left at three requests a transaction, Pricing, Stopping; at rest how a stopped run stood, the failure in `negative`, or the counts with Up to date when nothing is left to do, Resume goes on from there, or what Discover does. A failure counts what loaded without the transactions it skipped. Discover, Resume when work is left, Stop while running. What was read stays on the page while the source is off.
- Under the header a bar of three segments, List one sixth, Load four and Price one, each in its phase's hue: the ones before the phase full, the others at their own progress, all green when a run ends and the one where it broke red. Under it a feed of five rows: a new row rolls in at the top every 400ms and the bottom one fades out, with grey placeholder rows before the first, and a new run fades the last one's rows out first. At rest only the header shows; the bar and the feed fold open when Discover or Resume is pressed and stay after the run ends until the page is left (Dmytro, 2026-12-07), and a run that ends with no rows folds its feed away.
- A feed row is one transaction of one account, named by its moves (Dmytro, 2026-12-07): Received or Sent with the amounts, Swapped with what left for what came in, Signed with no amount when no listed coin moved. Its tile is the kind's, its badge the coin that came in, else the one that left; then the wallet and the day. A row not yet loaded is dim and grey and brightens in place when it loads. Listing feeds the newest sought transactions of each batch, loading each transaction as it starts, and an unsought one never shows.
- An EVM account's page has a Discovery section (Dmytro, 2026-12-04): how many of its transactions were read (`standing` in `crawl.ts`), its Included switch (`Included`, the one the Accounts table uses) and Open Discovery.
- Settings has a Discovery page (Dmytro, 2026-12-03): On-chain history, the same switch, on and off, where off also stops a run; a row that opens the page; and the privacy notice as the group's note.
- Accounts: every EVM account the registry does not know, with an Included switch. Only it and Include write a `crawl` row (`adopt`, which also clears an earlier answer about the address), and switching it off forgets what was read for the account, with no confirmation.
- To confirm: each candidate with its address in full, `Copy`, and its evidence as sentences. The row menu answers: Mine… (Add account with the address filled in, in the institution of the account the evidence names; saving it clears an earlier answer and adds the account switched off, Dmytro's pick on 2026-12-03, so nothing more is sent until its switch is on), Not mine, and At Coinbase, At Kraken, At Binance, At another exchange. An address that is an account is nothing to confirm; in a transaction row its menu starts with Include, which switches it on.
- Flow: `SankeyChart` in a `Card` with money flow's period control (`Period`, split out of `Cashflow` in `-cashflow.tsx`), starting on the year of the latest event.
- Transactions: one row per effect, a tile for its kind, what moved through `Amount`, what it was as a `dim` note, the wallet, the day and the value through `Money`. Fees and unsought tokens fold. A row with an address that can be answered carries the same menu, with Forget answer where there is one.
- Under the table, each hole and the count of mismatches.
- The job never invalidates the router per step; the page reloads when a run ends, before the job rests.
- Crypto and Blocks show what was read as tiles (step 37 in `foundation.md`, Crypto is tiles in `design.md`): Addresses to confirm, Latest on chain, On-chain activity, and while nothing is read On-chain history, which opens this page. They read the store and never start a run. The helpers the page and the tiles share (`marks`, `sum`, `sums`, `said`, `faint`, `readable` and the rest) live in `-onchain.tsx`.

## Later steps, designed

- 29d, exports. `Full` from the page only, `Anonymized` from the page and for 29e, with the precision options, holes and mismatches named in the file, and a schema checked as a grammar, not a blacklist.
- 29e, MCP. The sharing switch in Settings, one paged read tool over the anonymized export, and the boundary tests: no address, no transaction hash and no full export can leave through a tool.

## Open

- Built where the plan said otherwise, each waiting on Dmytro:
  - `deposit` and `withdrawal` carry the address (`at`), so the page can answer it and the full export can name it; it reaches the anonymized export of 29d as a pseudonym unless he says no.
  - `paid` evidence names the paying account (`by`), and a known venue its role (`dex` or `wrapped`).
  - `Pool` is three kinds, not six, and `Known` has no `exchange` kind.
  - Four menu items in place of an Exchange dialog.
  - The period control was split out of `Cashflow` as `Period` to be shared.
  - The value in the rule currency (EUR) for the exports waits for 29d, which has to ask its rates too.
  - Two older router deployments, found only on branches of the project's repository, are left out of the registry.
  - The To confirm layout (the full address) and the tile hue of each kind were built on the recommended picks.
- Where the plan is silent, the code follows its letter, and each is his to settle:
  - A token outside the coin list, logged by anyone in a transaction no own account signed, still takes part in a `swap`, a `move` or a deposit, since `unsought` exists only on `received` and `sent`. With dust of a listed coin beside it, it reads as a swap and reaches the flow. Recommended: such a send never nets, moves or counts as custody, and a token an own account approved counts as sought, so a sale a solver settled stays a swap.
  - A claim made by a contract inside a transaction an own account signed reads as that account's reward, paid on to wherever the contract sent it. Recommended: the signer is the claimant only when the claim pays an own account or its calldata names the destination.
  - A refund paid to another own wallet than the one that paid does not collapse into the swap: sums are per wallet and asset. Recommended: net an asset across own wallets first and read the crossing part as a `move`.
  - The current year's price request leaves only when a new day lacks a price, so its timing shows the provider when a coin was last active.
- An indexer further behind than the margin would leave a hole the listing cannot see; the balance check names it.
- A send whose token the explorer's lists did not carry has no decimals: it shows as an unlisted token without a number and counts as a mismatch.
- Still waiting on Dmytro from earlier steps: whether switching an account off may forget what was read without a confirmation (29b); Routescan's terms before a release.
