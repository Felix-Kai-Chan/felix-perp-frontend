/**
 * Home "featured markets" rail.
 *
 * BTC-PERP is the only live market: it links to /trade. Everything else is
 * display-only and links to the read-only market page for its asset class.
 * ETH-PERP / SOL-PERP naming is display-only here — no such backend market
 * exists, and the UI never offers an order entry for them.
 */
export interface FeaturedMarket {
  id: string;
  symbol: string;
  name: string;
  category: 'perp' | 'stock';
  tradable: boolean;
  to: string;
}

export const FEATURED_MARKETS: FeaturedMarket[] = [
  { id: 'btc-perp', symbol: 'BTC-PERP', name: 'Bitcoin', category: 'perp', tradable: true, to: '/trade' },
  { id: 'eth-perp', symbol: 'ETH-PERP', name: 'Ethereum', category: 'perp', tradable: false, to: '/markets' },
  { id: 'sol-perp', symbol: 'SOL-PERP', name: 'Solana', category: 'perp', tradable: false, to: '/markets' },
  { id: 'nvda', symbol: 'NVDA', name: 'NVIDIA', category: 'stock', tradable: false, to: '/stocks' },
  { id: 'tsla', symbol: 'TSLA', name: 'Tesla', category: 'stock', tradable: false, to: '/stocks' },
];
