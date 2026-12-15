<div align="center">

# ⚡ FELIX PerpDEX

**Off-chain matching · on-chain settlement — a perpetuals exchange (BTC-PERP)**

[![Backend](https://img.shields.io/badge/Backend-Go-00ADD8?logo=go&logoColor=white)](#)
[![Frontend](https://img.shields.io/badge/Frontend-React%2BTS-3178C6?logo=typescript&logoColor=white)](#)
[![Contracts](https://img.shields.io/badge/Contracts-Solidity-363636?logo=solidity&logoColor=white)](#)
[![DB](https://img.shields.io/badge/DB-PostgreSQL%20%2B%20Redis%20%2B%20Kafka-4169E1?logo=postgresql&logoColor=white)](#)
[![Network](https://img.shields.io/badge/Networks-Anvil%20%7C%20Sepolia-orange)](#)
[![License](https://img.shields.io/badge/License-MIT-green)](#)

[中文版 Chinese →](./README.md)

</div>

> **About · FELIX PerpDEX**
>
> This project is a perpetuals trading system independently designed and developed by a single author, using a hybrid "CEX-style off-chaay protection and HMAC authentication to on-chain event Indexer feedback, the entire loop was implemented independently by the author.
> **Disclaimer**: This is a personal full-stack engineering practice project, currently running on testnet, and has not undergone third-party security audit — do not use it with real funds. All descriptions reflect the current actual implementation.

---

## 📑 Table of Contents

- [Overview](#-overview)
- [Architecture](#-architecture)
- [Feature implementation](#-feature-implementation)
- [Repository layout](#-repository-layout)
- [Tech stack](#-tech-stack)
- [Quickstart](#-quickstart)
- [Environment variables](#-environment-variables)
- [API reference](#-api-reference)
- [Margin & settlement model](#-margin--settlement-model)
- [Smart contracts](#-smart-contracts)
- [Trading data flow](#-trading-data-flow)
- [Bots](#-bots)
- [Frontend](#-frontend)
- [AI Trading Assistant](#-ai-trading-assistantfelix-perp-ai)
- [Testing](#-testing)
- [Security & known notes](#-security--known-notes)

---

## 🎯 Overview

**FELIX PerpDEX** is a perpetuals protocol with **CEX-style off-chain order-book matching + on-chain settlement**:

- Users connect a wallet (**MetaMask**) in the frontend and sign orders with **EIP-712**;
- The backend performs **off-chain matching, the margin ledger, and matching-state persistence**;
- Fills are batched by the **Settler** and submitted on-chain to the contracts (`FelixDealer` / `DexEngine`) for signature verification, position updates, realized PnL, funding and liquidation/settlement;
- On-chain events are then fed back into off-chain state by the **Indexer**, keeping the two sides consistent.

> The **only live tradable market is `BTC-PERP`**; all other symbols are read-only ("coming soon").

---

## 🏗️ Architecture

```mermaid
flowchart LR
    FE["🖥️ Frontend<br/>React + Vite · :5174"]
    API["⚙️ Go API<br/>net/http · :8082"]
    OB["📒 Orderbook<br/>matching + PG store"]
    MD["📈 Marketdata<br/>Go · :8090"]
    PY["🐍 Python Feed<br/>:8091"]
    SET["📦 Settler<br/>batch settle"]
    ENG["🧠 Engine<br/>indexer/liquidator/funding/price"]
    CH[("⛓️ Contracts<br/>FelixDealer · DexEngine")]
    PG[("🐘 PostgreSQL<br/>:5432")]
    RD[("🧊 Redis<br/>order-book snapshot")]
    KF[("📨 Kafka<br/>outbox")]
    BOT["🤖 Bots W/X/Y/Z"]

    BOT --> API
    FE -->|"/api/* same-origin"| API
    API --> OB
    API --> MD
    MD --> PY
    API -->|"fills"| SET
    SET -->|"settle(txs)"| CH
    CH -->|"events"| ENG
    ENG --> OB
    API --- PG
    OB --- PG
    OB --- RD
    API --- KF
    CH -.->|"mark price"| API
```

### Component responsibilities

| Component | Lang | Port | Responsibility |
| :--- | :--- | :---: | :--- |
| 🖥️ `felix-perp-frontend` | React/TS/Vite | 5174 | Markets, trade terminal, portfolio, insights, bots, download |
| ⚙️ `felix-perp-api` | Go `net/http` | 8082 | Place/cancel orders, margin/account/ledger/deposits, market-data proxy, bot config |
| 📒 `felix-perp-orderbook` | Go | — | Order-book matching + PG store (positions/fills/margin ledger/idempotency) |
| 📈 `felix-perp-marketdata` | Go | 8090 | Aggregation: crypto (Python) + stocks (Alpaca); ticker/candles/status |
| 🧠 `felix-perp-engine` | Go (+Python) | 8091(Py) | indexer, liquidator, funding_updater, price_service, relayer/bridge, contract bindings, signing, wallet |
| 📦 `felix-perp-settler` | Go | — | Batches fills and `settle`s on-chain |
| 💲 `felix-perp-price-service` | Go | — | Mark-price service |
| ⛓️ `felix-perp-contracts` | Solidity | — | `FelixDealer`/`DexEngine`/`PerpetualVault`/`MarkPriceOracle` |
| 🤖 `felix-perp-bots` | Go | — | Four wallet bots (W/X/Y/Z) with EIP-712 signing |

**Infrastructure**: PostgreSQL `:5432` (state & ledger) · Redis `:6379` (order-book snapshot `felix:ob:snapshot`) · Kafka (Outbox, topic `felix.perp.outbox`) · Anvil `:8545` (local chain 31337).

---

## 🧩 Feature implementation

### ⚙️ Trading & orders (felix-perp-api + orderbook)

- **Signed orders**: `POST /api/orders` takes EIP-712 signed orders; the backend verifies signatures first (`auth.Verifier`, domain = DEX address + chainId).
- **Replay protection**: signatures persist to `order_signatures` with a **unique index on `(maker, nonce)`**; an order carries `nonce`, `expiry`, `tif`.
- **Margin reservation**: on order, `Available → OrderReserved` (`margin_reservations` per order) and a `margin_ledger` row (kind=`RESERVE`).
- **Matching**: `felix-perp-orderbook` produces fills; in a **single PG transaction** it writes `fills`, applies positions (`positions`), moves `OrderReserved → PositionReserved` proportionally (kind=`FILL_TO_POSITION`), accumulates `realized_pnl`, and writes the Outbox.
- **Fill idempotency**: `position_fill_applied` marks whether each fill is applied, preventing double accounting.
- **Cancel**: `DELETE /api/orders` (signature-verified) → `OrderReserved → Available` (kind=`RELEASE_CANCEL`).
- **Startup recovery / reconcile**: `RecoveryCoordinator` restores state before trading is accepted, reporting `claimed / finalized / rolled_back / uncertain / fill_recovered / cancel_release_pending / cancel_release_done`; `ReconcileFillPosition` scans unapplied fills (auto-skips legacy rows missing maker/taker).
- **Outbox → Kafka**: `outbox_events` written in-transaction; an optional single-instance publisher delivers to Kafka (`felix.perp.outbox`).
- **Snapshot recovery**: order-book state rebuilt from Redis snapshot `felix:ob:snapshot` + PG positions.

### 💰 Margin & ledger (felix-perp-api/margin)

- Three buckets `Balance / OrderReserved / PositionReserved`, deriving `Available`.
- Every transition writes `margin_ledger` (with an **idempotency key**); kinds: `RESERVE`, `FILL_TO_POSITION`, `RELEASE_CANCEL`, `RELEASE_POSITION`, `DEPOSIT`.
- `realized_pnl` (average-cost, gross) is accumulated by `CreditRealizedPnlTx` on the fill path; idempotency via `position_fill_applied`.

### 🔐 Read-API authentication

- **Wallet sign-in (SIWE-style)**: after the wallet connects, if the backend requires auth the frontend does `GET /api/auth/status` → `POST /api/auth/nonce` (one-time nonce) → `personal_sign` a fixed message → `POST /api/auth/login` to obtain a **short-lived HMAC token**.
- **Token check**: protected read endpoints (`/api/account`, `/api/ledger`, `/api/deposits`, `GET /api/orders`, `GET /api/orders/{id}`, `GET /api/fills`) verify the token and enforce `user == signed-in address`; the frontend auto-attaches `Authorization: Bearer <token>` in `fetchJson`.
- **Toggle**: enforced when `READ_AUTH_REQUIRED=true` (or `APP_ENV=production`); off by default (no signature prompt in dev/demo). Write endpoints (place/cancel) are already authenticated via EIP-712 and are unaffected.
- See `/api/auth/*` in the API reference and `AUTH_TOKEN_SECRET` / `AUTH_TOKEN_TTL_SECONDS` under environment variables.

### 📈 Market data (felix-perp-marketdata + python feed)

- Crypto from the Python service (`:8091`), stocks from Alpaca (`iex` free / `sip` paid).
- Exposed: `/api/markets`, `/api/markets/status`, `/api/markets/{symbol}/ticker`, `/api/markets/{symbol}/candles`.
- Read-only isolation: the market path **never** touches MarkPriceOracle and does not affect margin/liquidation/funding.

### 📜 On-chain settlement (settler + contracts + engine)

- The Settler batches fills and `settle`s on-chain: verify → update position → average-cost PnL → charge fees → funding → margin/liquidation checks → emit events.
- The Engine `indexer` listens to `Deposit`/`Liquidated`/`PositionUpdated`/`FeeCharged`/`FundingSettled` and feeds state back.

### 🤖 Bots (felix-perp-bots)

- W/X/Y/Z wallets connect to the same API; read-only `check` / real `run` (requires `BOT_ENABLED=true` + `-yes`).
- **Remote bot config**: fetch via `GET /api/bots` and apply at runtime (`applyRemoteConfig`).
- **Frontend Bot Account Cockpit** (new `/bots/account`): aggregates W/X/Y/Z bot wallets, balance/available/reserved margin, realized PnL and position PnL; set price range, qty range and buy/sell trigger thresholds in **human units** (USDT / BTC); frontend converts to 1e18 before sending to backend, effective next round; no script change, no stack restart; existing orders/positions unaffected.  

- Shared `WalletProvider` (nav and pages in sync); EIP-712 place/cancel.
- Portfolio shows: balance/available/reserved, unrealized PnL, **realized PnL (gross)**, positions, open orders, order history, fills, deposits, ledger.
- Bilingual (zh/en), dark-theme trade terminal.
- **On-chain batch settlement**: multiple fills packed into a single `settle` tx (contracts natively support arrays); frontend `/api/settlements` shows one `tx_hash` covering multiple fills; Relayer single-instance nonce serialization, broadcast failure marks RETRY and ends the cycle; contract `fillUsed` + indexer reconciliation guarantee idempotency, no double-settle, no lost fills.  

#### 💹 On-chain Keeper Bots (3 new) & profit visualization

This change adds **3 on-chain maintenance bots** (distinct from the W/X/Y/Z order-flow bots; these call liquidation/settlement on-chain):

| Bot | Wallet | Script | Mode | Role |
| :--- | :--- | :--- | :--- | :--- |
| **Keeper-Bot-1** | `0xe6Cd137EE3590cEA218Ff950b6521436da9a58a4` | `scripts/run-keeper-1.sh` | liquidate + settleFunding | Primary liquidator; this address is the authorized on-chain `escapeKeeper` |
| **Keeper-Bot-2** | `0x7255883c2e88A8bfed8161426335C510bb93A951` | `scripts/run-keeper-2.sh` | liquidate + settleFunding | Backup liquidator; shares the escapeKeeper signer |
| **SettleFunding-Bot** | `0x6eB2Facd4B15d8a7eb1CB99B71556E06bBe041A3` | `scripts/run-settlefunding.sh` | settleFunding | Periodically settles funding for position holders |

- **Shared nonce lock**: all three keepers share one `escapeKeeper` key; `_keeper_lock.sh` serializes them with an atomic `mkdir` lock. A second keeper **queues** (does not crash); stale locks are auto-cleaned when the holder exits; per-round on-chain failures use `|| true` so the loop keeps running.
- **Run**: `ONCE=1 ./scripts/run-keeper-1.sh` for one round; drop `ONCE=1` to loop (default 15s); tune `INTERVAL` and `MODE=liquidate|settlefunding|both`; requires `PRICE_SIGNER_PRIVATE_KEY`.
- **Frontend page** `/keepers` (nav "On-chain Keepers"): three bot cards (sized to match the W/X/Y/Z `/bots` grid) + a "Profit" row + a recent liquidation feed.
- **Attribution**: counts only `keeperReward` from the contract `Liquidated` event, aggregated by tx sender (`tx.from`, the escapeKeeper address); `FundingSettled.payment` is user-to-user funding transfer and is **excluded**.
- **Limitation**: all three keepers share one escapeKeeper key, so on-chain data can only be aggregated per address, not per bot.
- **Backend**: `GET /api/keepers/summary` and `GET /api/keepers/liquidated`, read-only and opt-in (`KEEPER_PROFIT_ENABLE=1`).
- **Stability upgrade**: a background job scans every 30s and writes to a **Redis** cache (5-min TTL); API requests read the cache and never hit the RPC node; chunked concurrent scanning with 429 retry; the frontend shows "Node busy, retrying…" for transient errors (429/503/timeout) and only shows a red error for real config issues.
- **Env vars**: `KEEPER_PROFIT_ENABLE`, `KEEPER_START_BLOCK`, `KEEPER_MAX_BLOCKS`, `KEEPER_LOG_CHUNK`, `KEEPER_RPC_URL`; wired into `ops/start_sepolia_stack.sh` and `scripts/felix_fix_api.sh`, so `./dev start --network sepolia` enables it automatically.

> **What's new (TL;DR)**
> 1. 3 new on-chain Keeper Bots (2 liquidators + 1 funding settler) with launch/lock scripts.
> 2. New `/keepers` page + nav item showing per-keeper cumulative reward and liquidation feed.
> 3. New backend `/api/keepers/summary` and `/api/keepers/liquidated` (read-only, opt-in).
> 4. **Redis cache + 30s background refresh**: request path never hits RPC, effectively eliminating RPC-throttling 503s.
> 5. Chain scanning now uses **chunked concurrency + 429 retry**; frontend degrades gracefully on transient errors.

---

## 🗂️ Repository layout

> This workspace is a **monorepo by convention**, but **each sub-directory is its own independent git repository** (own remote); the root itself is not a git repo.

```text
felix-perp-core/
├── dev                       # dual-network dev launcher (start/stop/restart/status/logs/doctor/anvil)
├── README.md                 # Chinese guide
├── README.en.md              # English guide (this file)
├── felix-perp-contracts/     # Solidity protocol + Foundry tests
├── felix-perp-orderbook/     # Go matching + persistence
├── felix-perp-api/           # Go HTTP API
├── felix-perp-engine/        # Go on-chain core + Python market data
├── felix-perp-marketdata/    # Go market-data aggregator (:8090)
├── felix-perp-settler/       # Go on-chain settlement submitter
├── felix-perp-price-service/ # Go price service
├── felix-perp-bots/          # Go bots: order-flow W/X/Y/Z + on-chain Keeper×3
└── felix-perp-frontend/      # React/Vite frontend
```

---

## 🛠️ Tech stack

| Layer | Tech |
| :--- | :--- |
| Contracts | Solidity · Foundry (forge/anvil/cast) · EIP-712 · ERC20 · CREATE2 salted deployment |
| Backend | Go `net/http` · PostgreSQL (pgx) · Redis · Kafka (Outbox) · EIP-712 verify · event indexing |
| Frontend | React · TypeScript · Vite · React Router · EIP-1193 (MetaMask) · `eth_signTypedData_v4` |
| Tooling | `./dev` launcher (no Docker, no process-manager framework) |

---

## 🚀 Quickstart

**Prerequisites**: Go, Node.js + npm, Foundry, PostgreSQL, Redis (Kafka optional).

```bash
# One-shot dev
./dev start                     # local mode: Anvil 31337 + all services
./dev start --network sepolia   # Sepolia mode (11155111, no Anvil)
./dev status                    # per-service ports / health
./dev logs go-api               # logs (all|python|go-api|vite|anvil|deploy)
./dev doctor                    # environment self-check
./dev stop | restart
./dev anvil start|status|stop
```

> Bots are **not started by default**; they never auto-sign/auto-trade. Sepolia deploy requires explicit `FELIX_CONFIRM_DEPLOY=yes`.

### Ports

| Port | Service |
| :---: | :--- |
| `8082` | Go API (felix-perp-api) |
| `8090` | Market data (Go) |
| `8091` | Python market data |
| `5174` | Vite dev server (frontend) |
| `8545` | Anvil (local chain 31337) |
| `5432` | PostgreSQL |
| `6379` | Redis |

### Run per module

```bash
# Contracts
cd felix-perp-contracts && forge install && forge build && forge test

# Go services (per directory)
cd felix-perp-api        && go run ./cmd/api -config <orderbook config yaml>
cd felix-perp-marketdata && go run ./cmd/...
cd felix-perp-bots       && go run ./cmd/bot -config config/.env.bot-w -mode check -probe-rpc -probe-api

# Frontend
cd felix-perp-frontend && npm install && npm run dev    # dev
cd felix-perp-frontend && npm run build                # tsc + vite build
```

---

## ⚙️ Environment variables

> All values are **templates/placeholders**. Copy the relevant `.env.example` and fill real values. **Never commit real secrets.**

<details>
<summary><b>felix-perp-api</b></summary>

| Var | Description |
| :--- | :--- |
| `LISTEN_ADDR` | listen address, default `:8082` |
| `DATABASE_URL` | PostgreSQL DSN (tests: `FELIX_TEST_DSN`) |
| `MARKET_DATA_BASE_URL` | Python market-data URL, default `http://127.0.0.1:8091` |
| `MARKET_DATA_TIMEOUT_SECONDS` | market-data timeout (s), default 5 |
| `CORS_ALLOWED_ORIGINS` | CORS for `/api/markets*` (only if needed; no wildcard) |
| `STOCK_DATA_PROVIDER`/`ALPACA_KEY_ID`/`ALPACA_SECRET`/`ALPACA_FEED` | Stocks via Alpaca; blank = unconfigured |
| `MARK_ORACLE_ADDR` | on-chain Mark Price Oracle (unset → `/api/margin`, `/api/price` return 503) |

</details>

<details>
<summary><b>felix-perp-contracts</b></summary>

| Var | Description |
| :--- | :--- |
| `PRIVATE_KEY` | deployer key (anvil default #0 locally) |
| `RELAYER` / `KEEPER` | relayer / keeper permission addresses |
| `IS_LOCAL` | local(true) / testnet-mainnet(false) |
| `ORACLE_SIGNER` / `MAX_PRICE_AGE` | local oracle signer, max price age |
| `QUOTE_TOKEN` / `ORACLE` | required real addresses when not local |

</details>

<details>
<summary><b>felix-perp-frontend</b></summary>

| Var | Description |
| :--- | :--- |
| `VITE_FELIX_API_BASE` | blank = same-origin (recommended); set absolute only across hosts |
| `VITE_PROXY_TARGET` | dev `/api` proxy target, default `http://127.0.0.1:8082` |
| `VITE_FELIX_DEX_ADDR`/`VITE_FELIX_BASE_TOKEN_ADDR`/`VITE_FELIX_QUOTE_TOKEN_ADDR` | contract addresses for EIP-712 orders; **leave empty to auto-load from `GET /api/trade/config`**, set only to override |
| `VITE_FELIX_TAKER_ADDR`/`VITE_FELIX_FEE_RATE` | optional: resting taker address, fee rate (1e18 decimal string, default 0) |

</details>

<details>
<summary><b>Ops / deploy</b></summary>

| Var | Description |
| :--- | :--- |
| `FELIX_CONFIRM_DEPLOY=yes` | explicit confirmation for Sepolia deploy |
| `PRICE_SERVICE_PK` | private key to start the Price Service (unset → service skipped; optional) |

</details>

<details>
<summary><b>Authentication / Auth</b></summary>

| Var | Description |
| :--- | :--- |
| `READ_AUTH_REQUIRED` | force read-API auth when truthy (`1/true/yes/on`); off by default |
| `APP_ENV` | `production` implies `READ_AUTH_REQUIRED` |
| `AUTH_TOKEN_SECRET` | HMAC signing secret for tokens (unset → ephemeral per-process secret; tokens invalid after restart) |
| `AUTH_TOKEN_TTL_SECONDS` | token TTL in seconds, default 3600 |

</details>

---

## 🔌 API reference

Base: same-origin `/api` (proxied to `:8082` by Vite in dev). USDT amounts are **1e18 integers**; prices/qtys are **1e8 integers or 1e8 floats** (per endpoint).

| Method | Path | Description |
| :---: | :--- | :--- |
| `GET` | `/api/price` | trusted Mark Price (on-chain Oracle only; 503 if unset/stale) |
| `GET` | `/api/margin` | mark price; per-position margin / unrealized PnL / liq price |
| `GET` | `/api/depth` | BTC-PERP order-book depth |
| `GET` | `/api/account?user=0x…` | buckets `balance/available/order_reserved/position_reserved/reserved/realized_pnl` |
| `GET` | `/api/ledger?user=0x…&limit=` | funds ledger (with `created_at`) |
| `GET` | `/api/deposits?user=0x…&limit=` | on-chain deposit events (tx_hash/block/amount/time) |
| `GET` | `/api/orders?user=0x…` | user orders (`status`/`cursor`/`limit` filtering & paging) |
| `POST` | `/api/orders` | place order (EIP-712 signed) |
| `GET` | `/api/orders/{id}?user=` | single order |
| `DELETE` | `/api/orders?id=&maker=&sig=&nonce=&expiry=` | cancel (signature-verified) |
| `GET` | `/api/fills?user=0x…` | fills |
| `GET` | `/api/fills/{id}/settlement` | on-chain settlement status of a fill |
| `GET` | `/api/markets` · `/api/markets/status` | market list / data-source status |
| `GET` | `/api/markets/{symbol}/ticker` · `/candles` | per-symbol ticker / candles |
| `GET` | `/api/bots` · `/api/bots/{id}` · `PUT /api/bots/{id}` | bot config read/update |
| `GET` | `/api/keepers/summary` · `/api/keepers/liquidated` | Keeper on-chain reward summary / liquidation feed (read-only; needs `KEEPER_PROFIT_ENABLE=1`, else 503) |
| `GET` | `/api/auth/status` | whether read auth is required (`{required}`) |
| `POST` | `/api/auth/nonce` | fetch a one-time nonce (with `issued_at`, `chain_id`) |
| `POST` | `/api/auth/login` | exchange a wallet signature for a short-lived token (`{token,address,expires_at}`) |

<details>
<summary><b>Example: place order <code>POST /api/orders</code></b></summary>

```jsonc
// request (EIP-712 signed order)
{
  "client_order_id": "c-1729…",
  "symbol": "BTC-PERP",
  "maker": "0x…",
  "taker": "0x…",
  "base_token": "0x…",
  "quote_token": "0x…",
  "is_long": true,
  "price": "5000000000000",   // 1e8
  "qty": "10",                // 1e8
  "nonce": "1729380000",
  "expiry": "1729470000",
  "fee_rate": "0",
  "tif": "GTC",
  "signature": "0x…"
}
// response
{ "order_id": "y-…", "status": "OPEN" }
```

</details>

<details>
<summary><b>Example: account <code>GET /api/account</code></b></summary>

```jsonc
{
  "user": "0x06118bC34fb684F855e206A84d76F26B9d507118",
  "unit": "USDT_1e18",
  "balance": "1000000000000000000000",
  "available": "…",
  "order_reserved": "…",
  "position_reserved": "…",
  "reserved": "…",
  "realized_pnl": "0"
}
```

</details>

> Account/ledger/deposit endpoints are address-scoped; currently **no hard auth** (testnet stage; add auth before mainnet).

---

## 💰 Margin & settlement model

```mermaid
stateDiagram-v2
    [*] --> Available: Deposit DEPOSIT
    Available --> OrderReserved: Place RESERVE
    OrderReserved --> Available: Cancel RELEASE_CANCEL
    OrderReserved --> PositionReserved: Fill FILL_TO_POSITION
    PositionReserved --> Available: Close RELEASE_POSITION
```

- `Balance` — account equity (deposits/withdrawals; unchanged by fills)
- `OrderReserved` — frozen for resting orders
- `PositionReserved` — reserved by open positions
- `Available = Balance − OrderReserved − PositionReserved`
- `realized_pnl` — **average-cost gross** `(fill price − avg entry) × closed qty × direction` (excludes fees/funding; on-chain settlement is net-of-fee)

**Ledger transitions (`margin_ledger` kind)**: `RESERVE` · `FILL_TO_POSITION` · `RELEASE_CANCEL` · `RELEASE_POSITION` · `DEPOSIT`.

**Tables (PostgreSQL)**

| Table | Purpose |
| :--- | :--- |
| `orders` | order state machine (OPEN/PARTIAL/FILLED/CANCELLED/CLAIMED) |
| `fills` | fill records |
| `positions` | user positions (side/qty/avg_price) |
| `account_margin` | buckets + `realized_pnl` |
| `margin_reservations` / `position_margin` | order reservation / position reservation |
| `margin_ledger` | funds ledger (idempotency key) |
| `position_fill_applied` | fill idempotency marker |
| `order_signatures` | order signatures + `uniq(maker,nonce)` replay protection |
| `outbox_events` | Outbox (→ Kafka) |
| `deposit_progress` / `deposit_events` | deposit scan progress / on-chain deposit audit |

---

## 📜 Smart contracts (`felix-perp-contracts`)

| Contract | Role |
| :--- | :--- |
| `FelixDealer.sol` | core: positions / liquidation / funding / settlement (heavy logic delegated to `DexEngine`) |
| `DexEngine.sol` | external logic library: `settle` / `escapeLiquidate` / `settleFunding`; average-cost PnL, fees, funding |
| `PerpetualVault.sol` | vault |
| `MarkPriceOracle.sol` | trusted Mark Price (signed) |
| `Types.sol` / `MockERC20.sol` / `MockOracle.sol` | data types / test doubles |

**Key params**: `MAINTENANCE_MARGIN 5%` · `TARGET_MARGIN 10%` · `LIQUIDATION_FEE 1%` · `KEEPER_SHARE 0.5%` · `FUNDING_PRECISION 1e18`

- 19 tests (16 targeted + 2 invariant + 1 reentrancy) all pass; 12,800 random calls, 0 revert; see `docs/SECURITY_REVIEW.md`.
- `forge build` / `forge test` / `forge test --profile ci` / `forge test --gas-report`

---

## 🔄 Trading data flow

```mermaid
sequenceDiagram
    autonumber
    participant U as 👤 User(Wallet)
    participant FE as 🖥️ Frontend
    participant API as ⚙️ Go API
    participant OB as 📒 Orderbook
    participant PG as 🐘 PostgreSQL
    participant ST as 📦 Settler
    participant CH as ⛓️ Contracts

    U->>FE: connect + build order
    U->>FE: eth_signTypedData_v4
    FE->>API: POST /api/orders (signed)
    API->>API: verify sig + reserve margin
    API->>OB: match
    OB->>PG: write fills + margin_ledger (tx · idempotent)
    ST->>CH: settle(fills)
    CH-->>ST: events(PositionUpdated/FeeCharged/FundingSettled)
    CH-->>API: indexer feeds back state
    FE->>API: GET /api/account · /api/margin
    API-->>FE: balances / positions / PnL
```

---

## 🤖 Bots (`felix-perp-bots`)

Four independent wallet accounts **W / X / Y / Z** connecting to the **same** Go API, on Sepolia (BTC-PERP).

- Signing reuses `felix-perp-engine/pkg/signing`; DTOs/routes align with `felix-perp-api`.
- Default read-only `-mode check`; real trading requires `BOT_ENABLED=true` and explicit `-yes`.
- **Remote bot config** (`GET /api/bots`, applied at runtime).
- Private keys live only in local `.env.bot-*` (gitignored), never committed.

```bash
go run ./cmd/bot -config config/.env.bot-w -mode check -probe-rpc -probe-api
MODE=run ./scripts/run-all.sh -yes      # real run (requires confirmation)
```

### ⛓️ On-chain Keeper Bots (3 new)

Besides the W/X/Y/Z order-flow bots, there are now 3 **on-chain maintenance bots** for liquidation and funding settlement (see the "💹 On-chain Keeper Bots" table above):

```bash
# single round (recommended first smoke test)
ONCE=1 PRICE_SIGNER_PRIVATE_KEY=0x... ./scripts/run-keeper-1.sh
# continuous loop (default 15s; drop ONCE=1)
PRICE_SIGNER_PRIVATE_KEY=0x... ./scripts/run-keeper-1.sh
# funding settlement only
./scripts/run-settlefunding.sh
```

- All three share the `escapeKeeper` key and are serialized by `_keeper_lock.sh`; running them in parallel **does not crash** (later ones queue, then take over when the holder exits).
- Missing `PRICE_SIGNER_PRIVATE_KEY` makes the script `exit 2`; a failed on-chain call in a round does not stop the loop.

---

## 🖥️ Frontend (`felix-perp-frontend`)

| Route | Page |
| :--- | :--- |
| `/` | Home |
| `/markets` · `/stocks` | Markets (crypto / stocks, read-only) |
| `/trade` | BTC-PERP trade terminal (dark theme) |
| `/portfolio` | Account assets (balance/margin/PnL/positions/orders/history/fills/deposits/ledger) |
| `/bots` · `/bots/account` | Bots / Bot account cockpit (W/X/Y/Z) |
| `/keepers` | On-chain Keeper profit board (liquidation/funding, new) |
| `/insights` · `/download` · `/register` | AI insights / download / register |

- Wallet: EIP-1193 (MetaMask) + one shared `WalletProvider` app-wide.
  - **Logout / switch account**: switching opens the MetaMask account picker via `wallet_requestPermissions`; logout disconnects and clears the local session. The auth token is bound to the signing wallet address and `apiClient` only sends a token matching the current wallet, so switching accounts never reuses a stale session.
- Trading: EIP-712 place/cancel; the DEX / base / quote addresses and chainId needed for signing are **auto-loaded from the backend `GET /api/trade/config`** (matches the verifier; override with `VITE_FELIX_*`); bilingual (zh/en).
- **Multi-endpoint API failover**: configure `VITE_FELIX_API_BASE` / `_2` / `_3` for primary/fallback backends. HTTP requests automatically fail over to the next healthy endpoint on network error, timeout, or 5xx, and stay on the one that works; WS market data reconnects to the same active endpoint.
- `npm run dev` / `npm run build` (`tsc --noEmit && vite build`).

## 🤖 AI Trading Assistant (`felix-perp-ai`)

Pure standard-library Python (zero third-party runtime dependencies). A sidecar consumer that does not intrude into matching / settlement / contract core; reads only via existing Go API.

**Capabilities (conversational):**
- Query: BTC mark price, my balance, positions, liquidation price, funding rate
- **Account health check**: `体检一下` / "health check" / "my positions PnL and liquidation distance" — summarizes balance, available, total floating PnL, and per-position entry price / liquidation price / distance-to-liquidation percentage in one shot
- Write operations (all produce a draft first; execute only after you confirm): place order / cancel order / Bot config (toggle, buy/sell trigger price, threshold bands, order type, limit price, qty)
- **Multi-turn memory**: `buy half again` / `do it again` reuses the last intent
- **Pre-trade check**: draft card carries notional value, estimated margin (10×), post-order merged average price and liquidation price, matching the engine `margin.LiquidationPrice` formula; warns and blocks when margin is insufficient
- **Execution receipt card**: after confirm, structured card showing order id, client order id, status, mode (simulated / live on-chain), signature fields, failure reason
- **Security**: AI holds no private key; `AI_WRITE_MODE=dry_run` (default, drafts only) / `live` (POST `/api/orders` only after frontend wallet EIP-712 signature); draft ownership check, idempotency key, audit log; digit whitelist narration — say less rather than wrong

User guide: `docs/AI_ASSISTANT_GUIDE.md`

---

## 🧪 Testing

```bash
cd felix-perp-contracts && forge test          # Solidity
cd felix-perp-api       && go test ./...        # Go API (some cases need PG; see FELIX_TEST_DSN)
cd felix-perp-orderbook && go test ./...
cd felix-perp-bots      && go test ./...
cd felix-perp-frontend  && npm run build        # type-check + build
```

---

## 🔐 Security & known notes

- **Never commit real secrets** (private keys / API keys / `.env*`); only commit `.env.example` (placeholders). **Rotate immediately if leaked.**
- Read-API auth is built in (wallet sign-in + short-lived token; see "Read-API authentication"); it is **off by default** — enable `READ_AUTH_REQUIRED` before mainnet. Not yet covered: `PUT /api/bots/{id}` (write, unauthenticated) and `GET /api/margin` (returns all positions; privacy).
- Balance correctness depends on the deposit syncer (`deposit_sync`) being online; unrealized PnL depends on the on-chain Oracle (503 if offline).
- Off-chain `realized_pnl` is **gross**; on-chain settlement is **net-of-fee**.

---

<div align="center">

**MIT License** · each sub-repo follows its own LICENSE (contracts directory is MIT)

</div>
