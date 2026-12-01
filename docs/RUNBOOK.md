# FELIX Sepolia 运行手册（唯一入口）

## 0. 一句话
```bash
./dev start --network sepolia
```
这一条命令同时拉起「前端 + 结算后端 + 行情」，并**自动确保 4 个 bot 保证金充足**（可重复执行，已跑的服务会跳过）。

---

## 1. 看盘（需求1）
浏览器打开：**http://localhost:5174/**（注意用 `localhost`，不要用 `127.0.0.1`——vite 只绑 IPv6）
- `Markets`：行情/盘口/K线
- `Portfolio`：我的持仓/资金/盈亏
- `Bots` → 点某个 bot → `BotDetail`：该 bot 的下单记录 + 成交记录

---

## 2. 连钱包抢单（需求2）
- 浏览器装 MetaMask，切到 **Sepolia（Chain ID 11155111）**
- 页面点「连接钱包」授权；在 `Trade` 页可直接下单/撤单，和 bot 抢单
- 你自己的钱包若下单报 `insufficient margin`，见 §7 保证金说明

---

## 3. 给 4 个 Bot 设阈值（前端 · 人类单位）
打开 **http://localhost:5174/bots/account**（顶部导航「Bot 账户」）：
- 每个 Bot 卡片显示：钱包地址、总额 / 可用 / 已用保证金、持仓数与持仓盈亏（每 15 秒刷新）
- 点「编辑阈值」用**人类单位**填写并保存：
  - 价格区间：单位 **USDT**（如 `50000` ~ `70000`）
  - 数量区间：单位 **BTC**（如 `0.01` ~ `0.1`）
  - 买入/卖出触发：开关 + 触发价(USDT) + 方向 + 订单类型 + 限价(USDT) + 数量(BTC)
  - 顶部「启用 Bot」开关 = 是否允许该 Bot 下单
- **保存后前端会自动把人类数字换算成 1e18 整数**发给后端；后端代码无需改动
- **生效时机**：下一轮刷单（≤ interval 秒）自动读取并生效，无需重启栈、无需改脚本
- **安全**：只影响新单，已挂单/持仓不受影响；保存为全量合并，不会误清其他字段

> 说明：`enabled` 开关只控制「下一轮是否允许下单」，不是进程开关。进程启停仍由 `sepolia_loop.sh`（你手动 Ctrl+C）控制，详见 §8。

---

## 4. 刷单（需求3，不报错）
```bash
# 限时循环（Ctrl+C 可随时停；也可不带 --minutes 无限循环）
./scripts/sepolia_loop.sh --minutes 10 --interval 5
# 或只跑一次全量 e2e
./scripts/sepolia_fullchain_test.sh
```
两者都打 `:8081`，跑前会自动 `start_sepolia_stack.sh`（含保证金兜底）。loop 每轮都会重新启动 bot 并从后端拉取最新阈值 → **你在 §3 改的阈值下一轮即生效**。

---

## 5. 上 Sepolia 核对（需求4 · 批量结算）
成交会以**批量结算**方式上链：多笔成交可打包进同一条链上交易（1 个 `tx_hash` 对应多条 fill，省 gas）。
```bash
# 结算总览（confirmed / submitted / failed / total）
curl -s http://127.0.0.1:8081/api/relayer | jq '.stats'
# 最近结算列表（同一 tx_hash 对应多条 fill = 批量打包的证明）
curl -s "http://127.0.0.1:8081/api/settlements?limit=20" | jq
# 取单笔成交的结算 tx_hash
curl -s http://127.0.0.1:8081/api/fills/201/settlement | jq
```
把 `tx_hash` 粘到 **https://sepolia.etherscan.io/tx/<tx_hash>** 查看。前端 `BotDetail` / `/bots/account` 也都能看到每笔成交的结算哈希。

---

## 6. 组件 / 端口
| 端口 | 服务 | 说明 |
|---|---|---|
| 5174 | 前端 vite | 看盘/钱包/下单/Bot 账户驾驶舱（proxy→8081）|
| 8081 | API | 订单/成交/账户/价格；**带结算**（前端默认指向它）|
| 8090 | go-marketdata | K线/盘口（前端图表）|
| 8091 | python market | 实时价，**只采币安**（`MARKET_DATA_SOURCES=binance`）|
| — | price-service | 推 mark price → oracle |
| — | bridge / indexer | 成交上链批量结算 + 链上确认 |
> `:8082` 是旧的 `./dev start`（local 网络）API，**没有结算**，sepolia 不用它。

---

## 7. 保证金 / 常见问题
- bot 保证金下限由 `start_sepolia_stack.sh` 每次自动补到 ≥1,000,000 USDT（测试账本 `account_margin`）。你自己的钱包要下单：把余额调大即可：
  ```bash
  psql "postgres://postgres@localhost:5432/felix_perp_sepolia_test?sslmode=disable" \
    -c "UPDATE account_margin SET balance='1000000000000000000000000' WHERE user_addr='<你的地址小写>';"
  ```
- `localhost:5174` 打不开但 `127.0.0.1` 也不行 → 确认 vite 进程在跑（`lsof -i:5174`）。
- 价格 invalid → 多半是连不上币安，`export MARKET_DATA_SOURCES=okx` 换源后重启栈。

---

## 8. 停止（正确顺序！先停循环，再停后端栈）
```bash
# ① 在运行 sepolia_loop.sh 的终端按 Ctrl+C，结束刷单循环
# ② 再停后端服务（API/bridge/indexer/价格服务/前端）：
bash felix-perp-engine/ops/stop_sepolia_stack.sh
```
> 注意：`stop_sepolia_stack.sh` **不会**停 `sepolia_loop.sh`，所以必须**先手动 Ctrl+C 停 loop**，再跑 stop，否则 loop 会因连不上已停的 API 而报错（不会破坏数据）。
