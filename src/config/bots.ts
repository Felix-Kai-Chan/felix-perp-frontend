/**
 * 四 Bot 管理：静态参考信息（来自 felix-perp-bots 源码）。
 *
 * 边界说明：
 *   - felix-perp-bots 的四个 Bot（W/X/Y/Z）是独立 CLI 进程，**不提供任何 HTTP 管理接口**。
 *   - 后端现有路由仅：/api/orders /api/fills /api/margin /api/price /api/depth，
 *     不存在查询/启停/修改 Bot 的接口。前端未编造任何 Bot 接口。
 *   - 该模块只承载从 Go 源码核对得到的静态事实：Bot 身份、策略角色（DefaultPlan）、
 *     触发配置默认值与枚举、运行模式、状态枚举、后端实际使用的 API 路由。
 *   - 运行时数据（钱包地址、运行状态、触发快照、订单反馈）不可由前端获取，页面中
 *     对应字段标注 BLOCKED，绝不使用 Mock。
 */

export const BOT_IDS = ['W', 'X', 'Y', 'Z'] as const;
export type BotId = (typeof BOT_IDS)[number];

export interface BotPlanStep {
  seq: number;
  bot: BotId;
  action: 'PLACE' | 'CANCEL' | 'CLOSE' | 'REPORT';
  side: string;
  tif: string;
  qty?: string;
  price?: string;
  commentZh: string;
  commentEn: string;
}

/** 与 felix-perp-bots/internal/strategy.DefaultPlan 逐条对齐的参考计划（步骤 1-11）。 */
export const BOT_PLAN_STEPS: BotPlanStep[] = [
  {
    seq: 1, bot: 'W', action: 'PLACE', side: 'SELL', tif: 'GTC', qty: 'Q', price: 'P',
    commentZh: 'W 挂卖单作为 resting maker',
    commentEn: 'W posts resting ask as maker',
  },
  {
    seq: 2, bot: 'X', action: 'PLACE', side: 'BUY', tif: 'GTC', qty: 'Q/2', price: 'P',
    commentZh: 'X 吃掉一半 -> W 部分成交',
    commentEn: 'X takes half -> W partially filled',
  },
  {
    seq: 3, bot: 'Y', action: 'PLACE', side: 'BUY', tif: 'GTC', qty: 'Q-Q/2', price: 'P',
    commentZh: 'Y 吃掉剩余 -> W 完全成交',
    commentEn: 'Y takes remainder -> W fully filled',
  },
  {
    seq: 4, bot: 'Z', action: 'PLACE', side: 'BUY', tif: 'IOC', qty: 'Q/2', price: 'P',
    commentZh: 'Z 的 IOC 无可撮合流动性 -> 立即撤销，验证 TIF',
    commentEn: "Z's IOC has no fillable liquidity -> immediately cancelled, verifies TIF",
  },
  {
    seq: 5, bot: 'W', action: 'CANCEL', side: '-', tif: 'GTC',
    commentZh: 'W 撤销任何剩余挂单（无剩余时应为无操作）',
    commentEn: 'W cancels any remaining orders (no-op if none remain)',
  },
  {
    seq: 6, bot: 'X', action: 'CLOSE', side: 'SELL', tif: 'GTC', qty: 'Q/2', price: 'P',
    commentZh: 'X 平掉多头',
    commentEn: 'X closes long',
  },
  {
    seq: 7, bot: 'Y', action: 'CLOSE', side: 'SELL', tif: 'GTC', qty: 'Q-Q/2', price: 'P',
    commentZh: 'Y 平掉多头',
    commentEn: 'Y closes long',
  },
  { seq: 8, bot: 'W', action: 'REPORT', side: '-', tif: '-', commentZh: '查询 W 余额 / 保证金 / 仓位 / PnL', commentEn: 'Report W balance / margin / position / PnL' },
  { seq: 9, bot: 'X', action: 'REPORT', side: '-', tif: '-', commentZh: '查询 X 余额 / 保证金 / 仓位 / PnL', commentEn: 'Report X balance / margin / position / PnL' },
  { seq: 10, bot: 'Y', action: 'REPORT', side: '-', tif: '-', commentZh: '查询 Y 余额 / 保证金 / 仓位 / PnL', commentEn: 'Report Y balance / margin / position / PnL' },
  { seq: 11, bot: 'Z', action: 'REPORT', side: '-', tif: '-', commentZh: '查询 Z 余额 / 保证金 / 仓位 / PnL', commentEn: 'Report Z balance / margin / position / PnL' },
];

export function planStepsForBot(bot: BotId): BotPlanStep[] {
  return BOT_PLAN_STEPS.filter((s) => s.bot === bot);
}

/** 触发状态枚举（与 felix-perp-bots/internal/config 完全一致）。 */
export const TRIGGER_STATUSES = {
  IDLE: 'IDLE',
  TRIGGERED: 'TRIGGERED',
  SUBMITTED: 'SUBMITTED',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
} as const;

export type TriggerStatus = (typeof TRIGGER_STATUSES)[keyof typeof TRIGGER_STATUSES];

export const TRIGGER_DIRECTIONS = {
  BELOW_OR_EQUAL: 'BELOW_OR_EQUAL',
  ABOVE_OR_EQUAL: 'ABOVE_OR_EQUAL',
} as const;

export const TRIGGER_ORDER_TYPES = {
  MARKET: 'MARKET',
  LIMIT: 'LIMIT',
} as const;

/** 由后端 /api/bots 返回的 bot 可编辑运行配置（与 felix-perp-api/pkg/service.BotConfig 一致）。
 * 价格/数量为十进制整数字符串，1e18 口径。
 */
export interface BotConfig {
  bot_id: string
  enabled: boolean
  buy_trigger_enabled: boolean
  buy_trigger_price: string
  buy_trigger_direction: string
  buy_trigger_order_type: string
  buy_limit_price: string
  buy_order_qty: string
  sell_trigger_enabled: boolean
  sell_trigger_price: string
  sell_trigger_direction: string
  sell_trigger_order_type: string
  sell_limit_price: string
  sell_order_qty: string
  min_order_qty: string
  max_order_qty: string
  min_order_price: string
  max_order_price: string
  updated_at: string
}

export interface BotConfigPatch {
  enabled?: boolean
  buy_trigger_enabled?: boolean
  buy_trigger_price?: string
  buy_trigger_direction?: string
  buy_trigger_order_type?: string
  buy_limit_price?: string
  buy_order_qty?: string
  sell_trigger_enabled?: boolean
  sell_trigger_price?: string
  sell_trigger_direction?: string
  sell_trigger_order_type?: string
  sell_limit_price?: string
  sell_order_qty?: string
  min_order_qty?: string
  max_order_qty?: string
  min_order_price?: string
  max_order_price?: string
}


/** 触发配置默认值（来自 felix-perp-bots/config/.env.example 与 config 默认逻辑）。 */
export const TRIGGER_DEFAULTS = {
  enabled: false,
  direction: 'BELOW_OR_EQUAL',
  orderType: 'MARKET',
} as const;

/** Bot 运行模式（与 cmd/bot/main.go -mode 选项一致）。 */
export const RUN_MODES = {
  CHECK: 'check',
  SIGN: 'sign',
  PLAN: 'plan',
  RUN: 'run',
} as const;

export type RunMode = (typeof RUN_MODES)[keyof typeof RUN_MODES];

export interface BotIdentity {
  id: BotId;
  name: string;
  network: string;
  symbol: string;
  enabledDefault: boolean;
  chainId: number;
  // 该 Bot 独立 CLI 进程使用的钱包地址（公开链上地址，非私钥），用于前端查询该 Bot 的历史订单与成交。
  wallet: string;
}

/** 四 Bot 身份参考（每个 Bot 的 .env.bot-* 独立定义 BOT_NAME/钱包；此处仅展示标识与固定常量）。 */
export const BOT_IDENTITIES: Record<BotId, BotIdentity> = {
  W: { id: 'W', name: 'Bot W', network: 'Sepolia', symbol: 'BTC-PERP', enabledDefault: false, chainId: 11155111, wallet: '0x1b26fc1247397d0Eed5ED68dD5F3D6f51c79B320' },
  X: { id: 'X', name: 'Bot X', network: 'Sepolia', symbol: 'BTC-PERP', enabledDefault: false, chainId: 11155111, wallet: '0x2Ca430Cc042b257aD0D6198C73f3A9851E522755' },
  Y: { id: 'Y', name: 'Bot Y', network: 'Sepolia', symbol: 'BTC-PERP', enabledDefault: false, chainId: 11155111, wallet: '0x06118bC34fb684F855e206A84d76F26B9d507118' },
  Z: { id: 'Z', name: 'Bot Z', network: 'Sepolia', symbol: 'BTC-PERP', enabledDefault: false, chainId: 11155111, wallet: '0x7a08375Ed8A42EfF22fe8698a85bB018B49a56DD' },
};

/** 该 Bot 在四 Bot 参考计划中的角色摘要（静态，不可在前端修改）。 */
export const BOT_ROLES: Record<BotId, { zh: string; en: string }> = {
  W: {
    zh: '① 挂卖单（GTC resting maker）；⑤ 撤销剩余挂单；⑧ 报告余额/保证金/仓位/PnL',
    en: '① Posts resting sell order (GTC); ⑤ cancels remaining orders; ⑧ reports balance/margin/position/PnL',
  },
  X: {
    zh: '② 吃掉一半（W 部分成交）；⑥ 平掉多头；⑨ 报告余额/保证金/仓位/PnL',
    en: '② Takes half (W partially filled); ⑥ closes long; ⑨ reports balance/margin/position/PnL',
  },
  Y: {
    zh: '③ 吃掉剩余（W 完全成交）；⑦ 平掉多头；⑩ 报告余额/保证金/仓位/PnL',
    en: '③ Takes remainder (W fully filled); ⑦ closes long; ⑩ reports balance/margin/position/PnL',
  },
  Z: {
    zh: '④ 发送 IOC（无流动性时自动撤销，验证 TIF）；⑪ 报告余额/保证金/仓位/PnL',
    en: '④ Sends IOC (auto-cancelled when unfillable, verifies TIF); ⑪ reports balance/margin/position/PnL',
  },
};

/** Bot 实际调用的 FELIX Go API 路由（与 felix-perp-bots/internal/client 严格一致）。 */
export const BOT_API_ROUTES = {
  placeOrder: 'POST /api/orders',
  cancelOrder: 'DELETE /api/orders',
  listOrders: 'GET /api/orders?user&status&cursor&limit',
  getOrder: 'GET /api/orders/{id}?user',
  listFills: 'GET /api/fills?user&order_id&cursor&limit',
  fillSettlement: 'GET /api/fills/{id}/settlement',
  depth: 'GET /api/depth',
  margin: 'GET /api/margin',
  price: 'GET /api/price',
} as const;

/** Bot 管理接口是否存在。现有 Go 后端不提供任何 /api/bots 管理路由。 */
export const HAS_BOT_MANAGEMENT_API = true;

export const BOT_MANAGEMENT_API_ABSENCE_REASON_Zh =
  '现有 Go 后端未提供 /api/bots 等管理路由；Bot 状态写入本地日志与 trigger-state-*.json，前端无法读取。';
export const BOT_MANAGEMENT_API_ABSENCE_REASON_En =
  "The Go backend exposes no /api/bots management routes; bot state is written to local logs and trigger-state-*.json files, which the frontend cannot read.";

/** 本地触发配置草稿（只保存在浏览器，不下发到 Bot 进程）。 */
export interface TriggerDraft {
  side: 'BUY' | 'SELL';
  enabled: boolean; // 前端固定 false，供人工确认
  triggerPrice: string; // 1e8 整数字符串
  direction: 'BELOW_OR_EQUAL' | 'ABOVE_OR_EQUAL';
  orderType: 'MARKET' | 'LIMIT';
  limitPrice: string; // 1e8 整数字符串，MARKET 作为 IOC 价格上限
  orderQty: string; // 原始合约单位
}

export function emptyTriggerDraft(side: 'BUY' | 'SELL'): TriggerDraft {
  return {
    side,
    enabled: false,
    triggerPrice: '',
    direction: side === 'BUY' ? 'BELOW_OR_EQUAL' : 'ABOVE_OR_EQUAL',
    orderType: 'MARKET',
    limitPrice: '',
    orderQty: '',
  };
}

export const EMPTY_DRAFTS: Record<'BUY' | 'SELL', TriggerDraft> = {
  BUY: emptyTriggerDraft('BUY'),
  SELL: emptyTriggerDraft('SELL'),
};


/* ---------------------------------------------------------------- *
 * 链上维护 Bot（Keeper / SettleFunding）——独立于 W/X/Y/Z 交易 Bot。
 *
 * 边界说明：
 *   - 这 3 个 Bot 不是交易 Bot，没有触发器/阈值配置，因此不进入后端
 *     /api/bots（该接口只管理 W/X/Y/Z）。前端以静态卡片展示其身份与
 *     链上角色，运行状态以本地脚本日志为准，前端不做伪造。
 *   - 钱包地址为公开链上地址；私钥仅存在于本地 config/.env.bot-*。
 * ---------------------------------------------------------------- */

export const KEEPER_BOT_IDS = ['liquidation-1', 'liquidation-2', 'settlefunding'] as const;
export type KeeperBotId = (typeof KEEPER_BOT_IDS)[number];

export interface KeeperBotIdentity {
  id: KeeperBotId;
  name: string;
  network: string;
  symbol: string;
  wallet: string;
  /** 该 Bot 的职责（中/英）。 */
  roleZh: string;
  roleEn: string;
  /** 链上调用清算/结算所用的权限角色。 */
  onchainRoleZh: string;
  onchainRoleEn: string;
  /** 本地启动脚本（相对 felix-perp-bots）。 */
  script: string;
  /** 该 Bot 会发送的链上合约方法。 */
  contractCalls: string[];
}

export const KEEPER_BOT_IDENTITIES: Record<KeeperBotId, KeeperBotIdentity> = {
  'liquidation-1': {
    id: 'liquidation-1',
    name: 'Keeper-Bot-1',
    network: 'Sepolia',
    symbol: 'BTC-PERP',
    wallet: '0xe6Cd137EE3590cEA218Ff950b6521436da9a58a4',
    roleZh: '扫描可清算仓位并调用 escapeLiquidate；可结算资金费率',
    roleEn: 'Scans liquidatable positions and calls escapeLiquidate; settles funding',
    onchainRoleZh: 'escapeKeeper（合约已授权）',
    onchainRoleEn: 'escapeKeeper (authorized on-chain)',
    script: 'scripts/run-keeper-1.sh',
    contractCalls: ['escapeLiquidate(user, base, priceData)', 'settleFunding(user, base)'],
  },
  'liquidation-2': {
    id: 'liquidation-2',
    name: 'Keeper-Bot-2',
    network: 'Sepolia',
    symbol: 'BTC-PERP',
    wallet: '0x7255883c2e88A8bfed8161426335C510bb93A951',
    roleZh: '清算 Keeper 备用实例；与 Bot-1 共用 escapeKeeper 签名，靠共享 nonce 锁串行',
    roleEn: 'Backup liquidation keeper; shares escapeKeeper signer with Bot-1, serialized by shared nonce lock',
    onchainRoleZh: '借用 escapeKeeper（0xe6Cd…）签名',
    onchainRoleEn: 'Signs via escapeKeeper (0xe6Cd…)',
    script: 'scripts/run-keeper-2.sh',
    contractCalls: ['escapeLiquidate(user, base, priceData)', 'settleFunding(user, base)'],
  },
  settlefunding: {
    id: 'settlefunding',
    name: 'SettleFunding-Bot',
    network: 'Sepolia',
    symbol: 'BTC-PERP',
    wallet: '0x6eB2Facd4B15d8a7eb1CB99B71556E06bBe041A3',
    roleZh: '定时调用 settleFunding 为持仓用户结算资金费率',
    roleEn: 'Periodically calls settleFunding to settle funding for position holders',
    onchainRoleZh: '借用 escapeKeeper（0xe6Cd…）签名',
    onchainRoleEn: 'Signs via escapeKeeper (0xe6Cd…)',
    script: 'scripts/run-settlefunding.sh',
    contractCalls: ['settleFunding(user, base)'],
  },
};

export function keeperCallsLabel(b: KeeperBotIdentity): string {
  return b.contractCalls.join('  ·  ');
}
