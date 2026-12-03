import { Navigate, Route, Routes } from 'react-router-dom';

import { AppLayout } from './components/layout/AppLayout';
import { WalletProvider } from './hooks/walletContext';
import { useAuthSession } from './hooks/useAuthSession';
import DownloadPage from './pages/Download';
import BotsPage from './pages/Bots';
import BotDetailPage from './pages/Bots/BotDetail';
import KeepersPage from './pages/Keepers';
import HomePage from './pages/Home';
import InsightsPage from './pages/Insights';
import MarketsPage from './pages/Markets';
import NotFoundPage from './pages/NotFound';
import PortfolioPage from './pages/Portfolio';
import RegisterPage from './pages/Register';
import StocksPage from './pages/Stocks';
import TradePage from './pages/Trade';
import RelayerPage from './pages/Relayer';
import OrdersPage from './pages/Orders';
import OrderDetailPage from './pages/Orders/Detail';
import BotAccountPage from './pages/BotAccount';

function AuthGate() {
  useAuthSession();
  return null;
}

export default function App() {
  return (
    <WalletProvider>
      <AuthGate />
      <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="markets" element={<MarketsPage />} />
        <Route path="stocks" element={<StocksPage />} />
        <Route path="trade" element={<TradePage />} />
        <Route path="bots" element={<BotsPage />} />
        <Route path="bots/:botId" element={<BotDetailPage />} />
        <Route path="keepers" element={<KeepersPage />} />
        <Route path="relayer" element={<RelayerPage />} />
        <Route path="orders" element={<OrdersPage />} />
        <Route path="orders/:id" element={<OrderDetailPage />} />
        <Route path="bots/account" element={<BotAccountPage />} />
        <Route path="insights" element={<InsightsPage />} />
        <Route path="portfolio" element={<PortfolioPage />} />
        <Route path="download" element={<DownloadPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="crypto" element={<Navigate to="/markets" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      </Routes>
    </WalletProvider>
  );
}
