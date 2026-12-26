<p align="center"><img src="brand/icon-shadow.png" width="144" alt="garner icon"></p>

<h1 align="center">garner</h1>

<p align="center">private, local-first finance for macOS</p>

garner keeps your crypto, bank accounts and spending in one SQLite file on your mac - no account, no cloud, no telemetry.

still in development, no download yet. for now you can [build it from source](#build).

## what it does

- watch-only wallets on ethereum, base, arbitrum, optimism, polygon, bnb chain and avalanche, plus holdings you type in
- statement imports from revolut (english), santander portugal and activobank - drop the file anywhere in the window
- categories, merchants, subscriptions and bills
- transfers between your own accounts are matched, so they don't count as spending
- net worth and money flow over time, in USD or EUR
- one search for accounts, merchants and movements
- privacy mode that blurs every balance

## your AI app

there's no AI inside. garner runs a local MCP server, so claude, chatgpt or codex can read your portfolio, sort bank movements into categories and check your subscriptions. connect them in settings and keep garner running.

the model sees names and amounts. wallet addresses are masked, and bank descriptions are shared only when you ask it to categorize or check subscriptions.

## what leaves your mac

no API keys, no sign-ups. garner calls these to value what you hold:

| service | gets | for |
| --- | --- | --- |
| publicnode | wallet addresses | balances |
| defillama | coins you hold | prices and logos |
| frankfurter | currencies | exchange rates |
| coingecko | nothing of yours | list of coins |
| routescan | addresses you include | on-chain history, off until you turn it on |

like any site, they also see your IP. the only other thing that reads your data is the AI app, if you connect one.

## build

needs macOS 27 on apple silicon, xcode, [bun](https://bun.sh) and [rustup](https://rustup.rs).

```sh
bun install
cargo install tauri-cli --version 2.12.4 --locked
cargo install cargo-about --version 0.9.3 --features cli --locked
bun run desktop:build
```

the app lands in `src-tauri/target/release/bundle/macos/Garner.app`.

for development, `bun run desktop` runs the desktop app with its own database and `bun dev` the browser build on `localhost:5173`. `bun check` and `bun test` before a commit.

## the stack

tauri, react and SQLite. all the logic is typescript, rust is a thin shell around it. decisions and design live in [docs](docs), start with [foundation.md](docs/foundation.md).

## license

[MIT](LICENSE). vendored code and icons keep their own licenses in `LICENSE-*`. bank and exchange logos belong to their owners, and the garner name and logo aren't covered by MIT.
