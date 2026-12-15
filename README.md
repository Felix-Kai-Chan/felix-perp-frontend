> **快速开始**：本地/Sepolia 全链路运行请先看 [docs/RUNBOOK.md](docs/RUNBOOK.md)。一条命令起全套：`./dev start --network sepolia`

<div align="center">

# ⚡ FELIX PerpDEX

**链下撮合 · 链上结算 —— 永续合约交易所（BTC-PERP）**

[![Backend](https://img.shields.io/badge/Backend-Go-00ADD8?logo=go&logoColor=white)](#)
[![Frontend](https://img.shields.io/badge/Frontend-React%2BTS-3178C6?logo=typescript&logoColor=white)](#)
[![Contracts](https://img.shields.io/badge/Contracts-Solidity-363636?logo=solidity&logoColor=white)](#)
[![DB](https://img.shields.io/badge/DB-PostgreSQL%20%2B%20Redis%20%2B%20Kafka-4169E1?logo=postgresql&logoColor=white)](#)
[![Network](https://img.shields.io/badge/Networks-Anvil%20%7C%20Sepolia-orange)](#)
[![License](https://img.shields.io/badge/License-MIT-green)](#)

[英文版 English →](./README.en.md)

</div>

> **项目自述 · FELIX PerpDEX**
>
> 本项目是由个人独立设计并开发的永续合约（Perpetuals）交易系统，采用「链下 CEX 风格订单簿撮合 + 链上结算」的混合架构。
> 核心覆盖了微服务撮合引擎、保证金三段桶账本（防资损）、EIP-712 签名、链上批量结算与清算。系统由独立 Go 微服务集群、Solidity 智能合约（Foundry 测试全绿）、Python 多源行情与 React 前端构成。从底层防重放、HMAC 鉴权，到链上事件 Indexer 回灌，均由本人独立完成闭环。
> **声明**：本项目为个人全栈工程实践，目前运行于测试网，未经过第三方安全审计，请勿用于真实资金。文档描述均以当前实际代码为准。

---

## 📑 目录

- [概述](#-概述)
- [架构](#-架构)
- [功能实现细节](#-功能实现细节)
- [仓库结构](#-仓库结构)
- [技术栈](#-技术栈)
- [快速开始](#-快速开始)
- [环境变量](#-环境变量)
- [API 参考](#-api-参考)
- [保证金与结算模型](#-保证金与结算模型)
- [智能合约](#-智能合约)
- [交易数据流](#-交易数据流)
- [Bot](#-bot)
- [前端](#-前端)
- [AI 交易助理](#-ai-交易助理felix-perp-ai)
- [测试](#-测试)
- [安全与已知事项](#-安全与已知事项)

---

## 🎯 概述

**FELIX PerpDEX** 是一套「**CEX 风格订单簿撮合 + 链上结算**」的永续合约协议：

- 用户用钱包（MetaMask）连接前端，用 **EIP-712** 对订单签名；
- 后端完成**链下撮合、保证金账本、撮合状态持久化**；
- 撮合产生的成交由 **Settler** 批量提交到链上合约（`FelixDealer` / `DexEngine`），完成验签、仓位更新、已实现盈亏、资金费率与清算结算；
- 链上事件再由 **Indexer** 回灌链下状态，保证链上链下一致。

> 当前**唯一真实可交易的标的是 `BTC-PERP`**，其余行情为只读（标注"敬请期待"）。

---

## 🏗️ 架构

```mermaid
flowchart LR
    FE["🖥️ Frontend<br/>React + Vite · :5174"]
    API["⚙️ Go API<br/>net/http · :8082"]
    OB["📒 Orderbook<br/>撮合 + PG 存储"]
    MD["📈 Marketdata<br/>Go · :8090"]
    PY["🐍 Python Feed<br/>:8091"]
    SET["📦 Settler<br/>批量 settle"]
    ENG["🧠 Engine<br/>indexer/liquidator/funding/price"]
    CH[("⛓️ Contracts<br/>FelixDealer · DexEngine")]
    PG[("🐘 PostgreSQL<br/>:5432")]
    RD[("🧊 Redis<br/>订单簿快照")]
    KF[("📨 Kafka<br/>outbox")]
    BOT["🤖 Bots W/X/Y/Z"]

    BOT --> API
    FE -->|"/api/* 同源"| API
    API --> OB
    API --> MD
    MD --> PY
    API -->|"成交 fills"| SET
    SET -->|"settle(txs)"| CH
    CH -->|"events"| ENG
    ENG --> OB
    API --- PG
    OB --- PG
    OB --- RD
    API --- KF
    CH -.->|"mark price"| API
```

### 组件职责

| 组件 | 语言 | 端口 | 职责 |
| :--- | :--- | :---: | :--- |
| 🖥️ `felix-perp-frontend` | React/TS/Vite | 5174 | 行情、交易终端、资产账户、AI 洞察、Bot、下载 |
| ⚙️ `felix-perp-api` | Go `net/http` | 8082 | 下单/撤单、保证金/账户/流水/充值、行情代理、Bot 配置 |
| 📒 `felix-perp-orderbook` | Go | — | 订单簿撮合 + PG 存储（仓位/成交/保证金账本/幂等） |
| 📈 `felix-perp-marketdata` | Go | 8090 | 行情聚合：加密（Python）+ 美股（Alpaca），ticker/candles/status |
| 🧠 `felix-perp-engine` | Go (+Python) | 8091(Py) | indexer、liquidator、funding_updater、price_service、relayer/bridge、合约绑定、签名、钱包 |
| 📦 `felix-perp-settler` | Go | — | 链下成交批量 `settle` 上链 |
| 💲 `felix-perp-price-service` | Go | — | Mark Price 价格服务 |
| ⛓️ `felix-perp-contracts` | Solidity | — | `FelixDealer`/`DexEngine`/`PerpetualVault`/`MarkPriceOracle` |
| 🤖 `felix-perp-bots` | Go | — | 4 个独立钱包 Bot（W/X/Y/Z），EIP-712 签名 |

**基础设施**：PostgreSQL `:5432`（状态与账本）· Redis `:6379`（订单簿快照 `felix:ob:snapshot`）· Kafka（Outbox，topic `felix.perp.outbox`）· Anvil `:8545`（本地链 31337）。

---

## 🧩 功能实现细节

### ⚙️ 交易与下单（felix-perp-api + orderbook）

- **签名下单**：`POST /api/orders` 接收 EIP-712 签名订单，后端先验签（`auth.Verifier`，domain = DEX 合约地址 + chainId）。
- **防重放**：订单签名落库 `order_signatures`，并对 `(maker, nonce)` 建**唯一索引**；同一签名不可重复使用。订单含 `nonce`、`expiry`、`tif`。
- **保证金预占**：下单时把 `Available → OrderReserved`（`margin_reservations` 记录每单占用），写入 `margin_ledger`（kind=`RESERVE`）。
- **撮合**：`felix-perp-orderbook` 撮合引擎生成成交，**同一 PG 事务内**完成：写 `fills`、应用仓位（`positions`）、按比例把 `OrderReserved → PositionReserved`（kind=`FILL_TO_POSITION`）、累计 `realized_pnl`、写 Outbox。
- **成交幂等**：`position_fill_applied` 标记每笔成交是否已应用到仓位，杜绝重复入账。
- **撤单**：`DELETE /api/orders`（带签名校验）→ `OrderReserved → Available`（kind=`RELEASE_CANCEL`）。
- **启动恢复/对账**：`RecoveryCoordinator` 在接收交易前恢复状态，输出 `claimed / finalized / rolled_back / uncertain / fill_recovered / cancel_release_pending / cancel_release_done`；`ReconcileFillPosition` 扫描未应用成交（自动跳过历史缺失 maker/taker 的脏行）。
- **Outbox → Kafka**：`outbox_events` 单事务写入，可选单实例 publisher 投递到 Kafka（`felix.perp.outbox`）。
- **快照恢复**：订单簿状态以 Redis 快照 `felix:ob:snapshot` + PG 持仓重建。

### 💰 保证金与账本（felix-perp-api/margin）

- 三段桶 `Balance / OrderReserved / PositionReserved`，派生 `Available`。
- 每笔资金迁移写 `margin_ledger`（带**幂等键**）；kind：`RESERVE`、`FILL_TO_POSITION`、`RELEASE_CANCEL`、`RELEASE_POSITION`、`DEPOSIT`。
- `realized_pnl`（均价法毛额）由成交落库路径 `CreditRealizedPnlTx` 累计，幂等由 `position_fill_applied` 保证。

### 🔐 接口鉴权（读接口）

- **钱包签名登录（SIWE 式）**：钱包连接后，若后端要求鉴权，前端依次 `GET /api/auth/status` → `POST /api/auth/nonce`（一次性 nonce）→ 用 `personal_sign` 对固定消息签名 → `POST /api/auth/login` 换取**短期 HMAC token**。
- **token 校验**：受保护读接口（`/api/account`、`/api/ledger`、`/api/deposits`、`GET /api/orders`、`GET /api/orders/{id}`、`GET /api/fills`）校验 token 并强制 `user == 登录地址`；前端在 `fetchJson` 自动附带 `Authorization: Bearer <token>`。
- **开关**：`READ_AUTH_REQUIRED=true`（或 `APP_ENV=production`）时强制；默认关闭（开发/演示不弹签名）。写接口（下单/撤单）本就以 EIP-712 签名鉴权，不受影响。
- 详见 API 参考的 `/api/auth/*` 与环境变量中的 `AUTH_TOKEN_SECRET` / `AUTH_TOKEN_TTL_SECONDS`。

### 📈 行情（felix-perp-marketdata + python feed）

- 加密行情来自 Python 服务（`:8091`），美股来自 Alpaca（`iex` 免费档 / `sip` 付费）。
- 对外：`/api/markets`、`/api/markets/status`、`/api/markets/{symbol}/ticker`、`/api/markets/{symbol}/candles`。
- 只读隔离：行情链路**不读写** MarkPriceOracle、不参与保证金/强平/资金费。

### 📜 链上结算（settler + contracts + engine）

- Settler 将成交批量 `settle` 到链上；合约验签 → 更新仓位 → 均价法 PnL → 扣手续费 → 资金费 → 保证金/清算检查 → 发事件。
- Engine 的 `indexer` 监听 `Deposit`/`Liquidated`/`PositionUpdated`/`FeeCharged`/`FundingSettled` 等事件回灌链下。

### 🤖 Bot（felix-perp-bots）

- W/X/Y/Z 四钱包，连同一 API；只读 `check` / 真实 `run`（需 `BOT_ENABLED=true` + `-yes`）。
- 支持**远程 Bot 配置**：`GET /api/bots` → 运行期应用（`applyRemoteConfig`）。
- **前端 Bot 账户驾驶舱**（新增 `/bots/account`）：聚合 W/X/Y/Z 四个 Bot 的钱包、balance/available/reserved/已实现盈亏、持仓盈亏；支持以**人类单位**（USDT / BTC）设置价格区间、数量区间、买卖触发阈值，保存时前端自动换算成 1e18 下发到后端，下一轮刷单生效；不改脚本、不重启栈；已挂单/持仓不受影响。

- 共享 `WalletProvider`（导航与页面状态一致）；EIP-712 下单/撤单。
- 资产页展示：余额/可用/占用、未实现盈亏、**已实现盈亏(毛额)**、持仓、当前委托、历史订单、成交、充值记录、资金流水。
- 中英双语（`i18n`），交易终端深色主题。
- **链上批量结算**：多笔成交打包进同一条链上 `settle` tx（合约原生支持数组）；前端 `/api/settlements` 可见同一 `tx_hash` 对应多条 fill；Relayer 单实例 nonce 串行，广播阶段失败置 RETRY 并结束本轮；合约 `fillUsed` + indexer 对账保证幂等、不重复结算、不丢失。

#### 💹 链上 Keeper Bot（新增 3 个）与盈利可视化

本次新增 **3 个链上维护 Bot**（与刷单用的 W/X/Y/Z 不同，它们直接读写链上清算/结算）：

| Bot | 钱包地址 | 启动脚本 | 模式 | 职责 |
| :--- | :--- | :--- | :--- | :--- |
| **Keeper-Bot-1** | `0xe6Cd137EE3590cEA218Ff950b6521436da9a58a4` | `scripts/run-keeper-1.sh` | liquidate + settleFunding | 主清算实例；该地址即链上已授权的 `escapeKeeper` |
| **Keeper-Bot-2** | `0x7255883c2e88A8bfed8161426335C510bb93A951` | `scripts/run-keeper-2.sh` | liquidate + settleFunding | 备用清算实例；共用 escapeKeeper 签名 |
| **SettleFunding-Bot** | `0x6eB2Facd4B15d8a7eb1CB99B71556E06bBe041A3` | `scripts/run-settlefunding.sh` | settleFunding | 定时为持仓用户结算资金费率 |

- **共享 nonce 锁**：三个 keeper 共用同一 `escapeKeeper` 私钥，`_keeper_lock.sh` 用原子 `mkdir` 锁串行化；抢不到锁会**排队等待**（不崩溃），持有者退出后自动清理陈旧锁接手；单轮内链上调用失败用 `|| true` 兜底，不会中断循环。
- **运行方式**：`ONCE=1 ./scripts/run-keeper-1.sh` 跑一轮；去掉 `ONCE=1` 常驻循环（默认 15s）；`INTERVAL`、`MODE=liquidate|settlefunding|both` 可调；需 `PRICE_SIGNER_PRIVATE_KEY`。
- **前端页面** `/keepers`（导航「链上清算 Bot」）：三个 bot 并排卡片（比例对齐 `/bots` 的 W/X/Y/Z）＋「盈利」行 ＋ 最近清算流水表。
- **收益口径**：仅统计合约 `Liquidated` 事件的 `keeperReward`，按交易发送者（`tx.from`，即 escapeKeeper 地址）聚合；`FundingSettled.payment` 是用户间资金费转账，**不计入**。
- **归属限制**：三个 keeper 共用同一 escapeKeeper 私钥，链上只能按该地址整体统计，无法拆分到单个 bot。
- **后端接口**：`GET /api/keepers/summary`（汇总）与 `GET /api/keepers/liquidated`（流水），只读、opt-in（`KEEPER_PROFIT_ENABLE=1`）。
- **稳定性升级**：后台每 30s 扫链写入 **Redis** 缓存（TTL 5 分钟），API 请求只读缓存、不碰 RPC；分块并发扫描 + 429 重试；前端对暂时性错误（429/503/超时）显示“链上节点繁忙，自动重试中…”，仅真正配置错误才报红条。
- **环境变量**：`KEEPER_PROFIT_ENABLE`、`KEEPER_START_BLOCK`、`KEEPER_MAX_BLOCKS`、`KEEPER_LOG_CHUNK`、`KEEPER_RPC_URL`；已写入 `ops/start_sepolia_stack.sh` 与 `scripts/felix_fix_api.sh`，`./dev start --network sepolia` 自动启用。

> **本次升级要点（TL;DR）**
> 1. 新增 3 个链上 Keeper Bot（清算×2 + 资金费结算×1）及对应启动/锁脚本。
> 2. 新增 `/keepers` 页面与导航项，展示各 keeper 累计收益与清算流水。
> 3. 新增后端 `/api/keepers/summary`、`/api/keepers/liquidated`（只读、opt-in）。
> 4. 新增 **Redis 缓存 + 30s 后台刷新**，请求路径不再碰 RPC，基本消除 RPC 限流导致的 503。
> 5. 链上扫描改为**分块并发 + 429 重试**；前端对临时错误优雅降级。

---

## 🗂️ 仓库结构

> 本工作区是 **monorepo（按约定）**，但**每个子目录是各自独立的 git 仓库**（各带 remote），根目录本身不是 git 仓库。

```text
felix-perp-core/
├── dev                       # 双网络开发启动器（start/stop/restart/status/logs/doctor/anvil）
├── README.md                 # 中文说明（本文件）
├── README.en.md              # 英文说明
├── felix-perp-contracts/     # Solidity 协议 + Foundry 测试
├── felix-perp-orderbook/     # Go 撮合 + 持久化
├── felix-perp-api/           # Go HTTP API
├── felix-perp-engine/        # Go 链上内核 + Python 行情
├── felix-perp-marketdata/    # Go 行情聚合（:8090）
├── felix-perp-settler/       # Go 链上结算提交器
├── felix-perp-price-service/ # Go 价格服务
├── felix-perp-bots/          # Go Bot：刷单 W/X/Y/Z + 链上 Keeper×3
└── felix-perp-frontend/      # React/Vite 前端
```

---

## 🛠️ 技术栈

| 层 | 技术 |
| :--- | :--- |
| 合约 | Solidity · Foundry（forge/anvil/cast）· EIP-712 · ERC20 · CREATE2 盐部署 |
| 后端 | Go `net/http` · PostgreSQL（pgx）· Redis · Kafka（Outbox）· EIP-712 验签 · 链上事件索引 |
| 前端 | React · TypeScript · Vite · React Router · EIP-1193（MetaMask）· `eth_signTypedData_v4` |
| 工具 | `./dev` 启动器（无 Docker、无进程管理框架） |

---

## 🚀 快速开始

**前置**：Go、Node.js + npm、Foundry、PostgreSQL、Redis（可选 Kafka）。

```bash
# 一键开发
./dev start                     # 本地模式：Anvil 31337 + 全部服务
./dev start --network sepolia   # Sepolia 模式（11155111，不启动 Anvil）
./dev status                    # 各服务端口/健康
./dev logs go-api               # 日志（all|python|go-api|vite|anvil|deploy）
./dev doctor                    # 环境自检
./dev stop | restart
./dev anvil start|status|stop
```

> Bot 默认**不启动**；不会自动签名/下单。Sepolia 部署需显式 `FELIX_CONFIRM_DEPLOY=yes`。

### 端口一览

| 端口 | 服务 |
| :---: | :--- |
| `8082` | Go API（felix-perp-api） |
| `8090` | Market data（Go） |
| `8091` | Python market data |
| `5174` | Vite dev server（前端） |
| `8545` | Anvil（本地链 31337） |
| `5432` | PostgreSQL |
| `6379` | Redis |

### 分模块运行

```bash
# 合约
cd felix-perp-contracts && forge install && forge build && forge test

# Go 服务（各自目录）
cd felix-perp-api        && go run ./cmd/api -config <orderbook config yaml>
cd felix-perp-marketdata && go run ./cmd/...
cd felix-perp-bots       && go run ./cmd/bot -config config/.env.bot-w -mode check -probe-rpc -probe-api

# 前端
cd felix-perp-frontend && npm install && npm run dev    # 开发
cd felix-perp-frontend && npm run build                # tsc + vite build
```

---

## ⚙️ 环境变量

> 均为**模板/占位**，复制对应 `.env.example` 后填真实值；**切勿提交真实密钥**。

<details>
<summary><b>felix-perp-api</b></summary>

| 变量 | 说明 |
| :--- | :--- |
| `LISTEN_ADDR` | 监听地址，默认 `:8082` |
| `DATABASE_URL` | PostgreSQL DSN（测试用 `FELIX_TEST_DSN`） |
| `MARKET_DATA_BASE_URL` | Python 行情地址，默认 `http://127.0.0.1:8091` |
| `MARKET_DATA_TIMEOUT_SECONDS` | 行情超时秒，默认 5 |
| `CORS_ALLOWED_ORIGINS` | `/api/markets*` 跨域来源（仅确需跨域；禁通配符） |
| `STOCK_DATA_PROVIDER`/`ALPACA_KEY_ID`/`ALPACA_SECRET`/`ALPACA_FEED` | 美股行情（Alpaca），留空=未配置 |
| `MARK_ORACLE_ADDR` | 链上 Mark Price Oracle（未配置则 `/api/margin`、`/api/price` 返回 503） |

</details>

<details>
<summary><b>felix-perp-contracts</b></summary>

| 变量 | 说明 |
| :--- | :--- |
| `PRIVATE_KEY` | 部署者私钥（本地 anvil 默认 #0） |
| `RELAYER` / `KEEPER` | 中继/清算权限地址 |
| `IS_LOCAL` | 本地(true) / 测试网主网(false) |
| `ORACLE_SIGNER` / `MAX_PRICE_AGE` | 本地 oracle 签名者、价格最大有效期 |
| `QUOTE_TOKEN` / `ORACLE` | 非本地时必填真实地址 |

</details>

<details>
<summary><b>felix-perp-frontend</b></summary>

| 变量 | 说明 |
| :--- | :--- |
| `VITE_FELIX_API_BASE` | 留空=同源（推荐）；仅跨主机时设绝对地址 |
| `VITE_PROXY_TARGET` | 开发 `/api` 代理目标，默认 `http://127.0.0.1:8082` |
| `VITE_FELIX_DEX_ADDR`/`VITE_FELIX_BASE_TOKEN_ADDR`/`VITE_FELIX_QUOTE_TOKEN_ADDR` | EIP-712 下单所需合约地址；**默认留空即自动从 `GET /api/trade/config` 读取**，仅在需要覆盖时才设置 |
| `VITE_FELIX_TAKER_ADDR`/`VITE_FELIX_FEE_RATE` | 可选：resting taker 地址、费率（1e18 十进制串，默认 0） |

</details>

<details>
<summary><b>运营 / 部署</b></summary>

| 变量 | 说明 |
| :--- | :--- |
| `FELIX_CONFIRM_DEPLOY=yes` | Sepolia 部署显式确认 |
| `PRICE_SERVICE_PK` | Price Service 启动私钥（未导出则该服务不启动，可忽略） |

</details>

<details>
<summary><b>鉴权 / Auth</b></summary>

| 变量 | 说明 |
| :--- | :--- |
| `READ_AUTH_REQUIRED` | 真值（`1/true/yes/on`）时强制只读接口鉴权；默认关闭 |
| `APP_ENV` | 设为 `production` 等同开启 `READ_AUTH_REQUIRED` |
| `AUTH_TOKEN_SECRET` | token 的 HMAC 签名密钥（未设则用进程随机密钥，重启后旧 token 失效） |
| `AUTH_TOKEN_TTL_SECONDS` | token 有效期（秒），默认 3600 |

</details>

---

## 🔌 API 参考

Base：同源 `/api`（开发经 Vite 代理到 `:8082`）。USDT 金额为 **1e18 整数**；价格/数量为 **1e8 整数或 1e8 浮点**（视接口）。

| 方法 | 路径 | 说明 |
| :---: | :--- | :--- |
| `GET` | `/api/price` | 可信 Mark Price（仅链上 Oracle；未配置/过期 503） |
| `GET` | `/api/margin` | Mark 价、各仓位保证金/未实现盈亏/强平价 |
| `GET` | `/api/depth` | BTC-PERP 订单簿深度 |
| `GET` | `/api/account?user=0x…` | 账户资金桶 `balance/available/order_reserved/position_reserved/reserved/realized_pnl` |
| `GET` | `/api/ledger?user=0x…&limit=` | 资金流水（含 `created_at`） |
| `GET` | `/api/deposits?user=0x…&limit=` | 链上充值事件（tx_hash/区块/金额/时间） |
| `GET` | `/api/orders?user=0x…` | 用户订单（`status`/`cursor`/`limit` 过滤翻页） |
| `POST` | `/api/orders` | 下单（EIP-712 签名订单） |
| `GET` | `/api/orders/{id}?user=` | 单笔订单 |
| `DELETE` | `/api/orders?id=&maker=&sig=&nonce=&expiry=` | 撤单（签名校验） |
| `GET` | `/api/fills?user=0x…` | 成交记录 |
| `GET` | `/api/fills/{id}/settlement` | 某成交的链上结算状态 |
| `GET` | `/api/markets` · `/api/markets/status` | 行情列表 / 数据源状态 |
| `GET` | `/api/markets/{symbol}/ticker` · `/candles` | 单标的 ticker / K 线 |
| `GET` | `/api/bots` · `/api/bots/{id}` · `PUT /api/bots/{id}` | Bot 配置读取/更新 |
| `GET` | `/api/keepers/summary` · `/api/keepers/liquidated` | Keeper 链上收益聚合 / 清算流水（只读；需 `KEEPER_PROFIT_ENABLE=1`，否则 503） |
| `GET` | `/api/auth/status` | 读接口是否需要鉴权（`{required}`） |
| `POST` | `/api/auth/nonce` | 获取一次性 nonce（含 `issued_at`、`chain_id`） |
| `POST` | `/api/auth/login` | 钱包签名换短期 token（`{token,address,expires_at}`） |

<details>
<summary><b>示例：下单 <code>POST /api/orders</code></b></summary>

```jsonc
// 请求（EIP-712 签名订单）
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
// 响应
{ "order_id": "y-…", "status": "OPEN" }
```

</details>

<details>
<summary><b>示例：账户 <code>GET /api/account</code></b></summary>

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

> 账户/账本/充值接口按钱包地址读取；当前**无强制鉴权**（测试网阶段设计，上主网前需加鉴权）。

---

## 💰 保证金与结算模型

```mermaid
stateDiagram-v2
    [*] --> Available: 充值 DEPOSIT
    Available --> OrderReserved: 下单 RESERVE
    OrderReserved --> Available: 撤单 RELEASE_CANCEL
    OrderReserved --> PositionReserved: 成交 FILL_TO_POSITION
    PositionReserved --> Available: 平仓 RELEASE_POSITION
```

- `Balance` 账户权益（充值/提现总额，成交不改变）
- `OrderReserved` 未成交订单冻结
- `PositionReserved` 未平仓仓位占用
- `Available = Balance − OrderReserved − PositionReserved`
- `realized_pnl`：**均价法毛额** `(成交价 − 持仓均价) × 平仓量 × 方向`（未扣手续费/资金费；链上合约结算为净值）

**账本迁移（`margin_ledger` kind）**：`RESERVE` · `FILL_TO_POSITION` · `RELEASE_CANCEL` · `RELEASE_POSITION` · `DEPOSIT`。

**数据表（PostgreSQL）**

| 表 | 用途 |
| :--- | :--- |
| `orders` | 订单状态机（OPEN/PARTIAL/FILLED/CANCELLED/CLAIMED） |
| `fills` | 成交记录 |
| `positions` | 用户仓位（side/qty/avg_price） |
| `account_margin` | 资金桶 + `realized_pnl` |
| `margin_reservations` / `position_margin` | 挂单占用 / 仓位占用 |
| `margin_ledger` | 资金流水（幂等键） |
| `position_fill_applied` | 成交幂等标记 |
| `order_signatures` | 订单签名 + `uniq(maker,nonce)` 防重放 |
| `outbox_events` | Outbox（→ Kafka） |
| `deposit_progress` / `deposit_events` | 充值扫描进度 / 链上充值事件审计 |

---

## 📜 智能合约（`felix-perp-contracts`）

| 合约 | 作用 |
| :--- | :--- |
| `FelixDealer.sol` | 核心：仓位 / 清算 / 资金费率 / 结算（重逻辑下沉 `DexEngine`） |
| `DexEngine.sol` | 外部逻辑库：`settle` / `escapeLiquidate` / `settleFunding`；均价法 PnL、手续费、资金费 |
| `PerpetualVault.sol` | 资金金库 |
| `MarkPriceOracle.sol` | 可信 Mark Price（签名） |
| `Types.sol` / `MockERC20.sol` / `MockOracle.sol` | 数据结构 / 测试替身 |

**关键参数**：`MAINTENANCE_MARGIN 5%` · `TARGET_MARGIN 10%` · `LIQUIDATION_FEE 1%` · `KEEPER_SHARE 0.5%` · `FUNDING_PRECISION 1e18`

- 19 个测试（16 定向 + 2 invariant + 1 重入）全过；12800 次随机调用 0 revert；详见 `docs/SECURITY_REVIEW.md`。
- `forge build` / `forge test` / `forge test --profile ci` / `forge test --gas-report`

---

## 🔄 交易数据流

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

    U->>FE: 连接钱包 + 构造订单
    U->>FE: eth_signTypedData_v4 签名
    FE->>API: POST /api/orders (signed)
    API->>API: 验签 + 预占保证金
    API->>OB: 撮合
    OB->>PG: 写 fills + margin_ledger（事务 · 幂等）
    ST->>CH: settle(fills)
    CH-->>ST: events(PositionUpdated/FeeCharged/FundingSettled)
    CH-->>API: indexer 回灌状态
    FE->>API: GET /api/account · /api/margin
    API-->>FE: 余额 / 持仓 / 盈亏
```

---

## 🤖 Bot（`felix-perp-bots`）

四个独立钱包账户 **W / X / Y / Z**，连接**同一** Go API，运行于 Sepolia（BTC-PERP）。

- 签名复用 `felix-perp-engine/pkg/signing`，DTO/路由对齐 `felix-perp-api`。
- 默认只读 `-mode check`；真实下单需 `BOT_ENABLED=true` 且 `-yes` 显式授权。
- 支持**远程 Bot 配置**（`GET /api/bots` 拉取并运行期应用）。
- 私钥仅存本地 `.env.bot-*`（已 gitignore），永不提交。

```bash
go run ./cmd/bot -config config/.env.bot-w -mode check -probe-rpc -probe-api
MODE=run ./scripts/run-all.sh -yes      # 真实运行（需确认）
```

### ⛓️ 链上 Keeper Bot（新增 3 个）

除 W/X/Y/Z 刷单 Bot 外，新增 3 个**链上维护 Bot**，用于清算与资金费率结算（详见上文「💹 链上 Keeper Bot」表格）：

```bash
# 单轮试运行（推荐先这样验证）
ONCE=1 PRICE_SIGNER_PRIVATE_KEY=0x... ./scripts/run-keeper-1.sh
# 常驻循环（默认 15s；去掉 ONCE=1）
PRICE_SIGNER_PRIVATE_KEY=0x... ./scripts/run-keeper-1.sh
# 只做资金费结算
./scripts/run-settlefunding.sh
```

- 三者共用 `escapeKeeper` 私钥，由 `_keeper_lock.sh` 串行化，**并行启动不会崩**（后来者排队，前一个退出后自动接手）。
- 若未设置 `PRICE_SIGNER_PRIVATE_KEY` 会主动 `exit 2`；单轮链上失败不影响循环继续。

---

## 🖥️ 前端（`felix-perp-frontend`）

| 路由 | 页面 |
| :--- | :--- |
| `/` | 首页 |
| `/markets` · `/stocks` | 行情（加密 / 美股，只读） |
| `/trade` | BTC-PERP 交易终端（深色主题） |
| `/portfolio` | 账户资产（余额/保证金/盈亏/持仓/委托/历史订单/成交/充值/流水） |
| `/bots` · `/bots/account` | Bot 管理 / Bot 账户驾驶舱（W/X/Y/Z） |
| `/keepers` | 链上 Keeper Bot 盈利看板（清算/资金费，新增） |
| `/insights` · `/download` · `/register` | AI 洞察 / 下载 / 注册 |
| `/` 全局右下角（浮层） | AI 交易助理（对话、下单/撤单草稿、Bot 配置、账户体检；模式由 `AI_WRITE_MODE` 控制，使用手册 `docs/AI_ASSISTANT_GUIDE.md`） |

- 钱包：EIP-1193（MetaMask）+ 全应用共享 `WalletProvider`。
  - **登出 / 切换账户**：切换账户通过 `wallet_requestPermissions` 强制唤起 MetaMask 选号；登出即断开并清空本地会话。登录 token 与签发钱包地址绑定，`apiClient` 只发送与当前钱包一致的 token，切换账户不会串号。
- 交易：EIP-712 下单/撤单；**签名所需的 DEX / Base / Quote / chainId 自动从后端 `GET /api/trade/config` 读取**（与验签器一致，可用 `VITE_FELIX_*` 覆盖）；中英双语。
- **多 API 端点自动切换**：通过 `VITE_FELIX_API_BASE` / `_2` / `_3` 配置主从后端。HTTP 请求遇到网络错误、超时或 5xx 时自动跳到下一个可用端点，成功后粘性沿用；WS 行情也会跟随当前活跃端点重连。
- `npm run dev` / `npm run build`（`tsc --noEmit && vite build`）。

## 🤖 AI 交易助理（`felix-perp-ai`）

纯标准库 Python（零第三方运行时依赖），旁路消费者，不侵入撮合 / 结算 / 合约核心，只读调用现有 Go API。

**能力（对话式）：**
- 查询：BTC 实时价格、我的余额、持仓、强平价、资金费率
- **账户体检**：`体检一下` / `账户总览` / `查一下我所有仓位的盈亏和强平距离`，一次汇总余额、可用、总浮盈、每仓均价 / 强平价 / 距强平百分比
- 写操作（均先出草稿，点确认才执行）：下单 / 撤单 / Bot 配置（开关、买卖触发价、阈值区间、订单类型、限价、数量）
- **多轮记忆**：`再买一半` / `再来一次` 会复用上一轮意图
- **下单前预检**：草稿卡片附带名义价值、预估保证金（10×）、下单后合并均价与强平价，与引擎 `margin.LiquidationPrice` 口径一致；保证金不足时提示并拒绝下单
- **执行回执卡片**：confirm 后结构化展示订单号、客户端单号、状态、模式（模拟 / 链上实发）、签名字段、失败原因
- **安全**：AI 永不持私钥；`AI_WRITE_MODE=dry_run`（默认，只出草稿）/ `live`（需前端钱包 EIP-712 签名后 POST `/api/orders`）；草稿归属校验、幂等键、审计日志；数字白名单校验，宁可少说不可说错

使用手册：`docs/AI_ASSISTANT_GUIDE.md`

---

## 🧪 测试

```bash
cd felix-perp-contracts && forge test          # Solidity
cd felix-perp-api       && go test ./...        # Go API（部分用例需 PG，见 FELIX_TEST_DSN）
cd felix-perp-orderbook && go test ./...
cd felix-perp-bots      && go test ./...
cd felix-perp-frontend  && npm run build        # 类型检查 + 构建
```

---

## 🔐 安全与已知事项

- **切勿提交真实密钥**（私钥 / API key / `.env*`）；仅提交 `.env.example`（占位）。**若泄露请立即轮换。**
- 只读接口鉴权已内置（钱包签名登录 + 短期 token，见「接口鉴权」）；**默认关闭**，主网前应开启 `READ_AUTH_REQUIRED`。仍未覆盖的同类项：`PUT /api/bots/{id}`（写、未鉴权）、`GET /api/margin`（返回全量持仓，属隐私）。
- 余额正确性依赖充值同步（`deposit_sync`）在线；未实现盈亏依赖链上 Oracle（离线则 503）。
- 链下 `realized_pnl` 为**毛额**；链上合约结算为**净值**。

---

<div align="center">

**MIT License** · 各子仓库沿用各自 LICENSE（合约目录为 MIT）

</div>
