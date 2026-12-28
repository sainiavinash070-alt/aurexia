import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/600-italic.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import './styles.css';
import Layout from './components/Layout';
import Home from './pages/Home';
import * as Info from './pages/Info';
import * as Legal from './pages/Legal';
import * as A from './pages/Auth';
import { AuthProvider } from './lib/auth';

const Dashboard = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })));
const AdminShell = lazy(() => import('./pages/AdminShell'));
// Keep in step with scripts/routes.mjs
const routes: [string, React.ComponentType][] = [
  ['about', Info.About], ['token', Info.Token], ['tokenization', Info.Tokenization], ['vault', Info.Vault], ['reserves', Info.Reserves], ['price', Info.Price],
  ['staking', Info.Staking], ['buy', Info.Buy], ['sell', Info.Sell], ['wallet', Info.Wallet], ['portfolio', Info.Portfolio], ['explorer', Info.Explorer],
  ['security', Info.Security], ['compliance', Info.Compliance], ['faq', Info.Faq], ['contact', A.Contact], ['login', A.Login], ['register', A.Register],
  ['forgot-password', A.Forgot], ['reset-password', A.Reset], ['privacy', Legal.Privacy], ['terms', Legal.Terms], ['risk', Legal.Risk],
  ['dashboard', Dashboard],
];

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <Suspense fallback={<p className="wrap body">Loading…</p>}>
            <Routes>
              <Route path="master-admin" element={<AdminShell />} />
              <Route path="admin" element={<Navigate to="/master-admin" replace />} />
              <Route element={<Layout />}>
                <Route index element={<Home />} />
                {routes.map(([path, C]) => <Route key={path} path={path} element={<C />} />)}
                <Route path="*" element={<Info.NotFound />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </MotionConfig>
  </StrictMode>,
);
