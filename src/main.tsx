import React from 'react';
import ReactDOM from 'react-dom/client';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import App from './App';
import StorageRecovery from './components/shared/StorageRecovery';
import { useStorageRecovery } from './store/usePokemonStore';
import ErrorBoundary from './components/shared/ErrorBoundary';
import { PokemonProvider } from './context/PokemonContext';
import { ToastProvider } from './context/ToastContext';
import { AchievementProvider } from './context/AchievementContext';
import { WalkthroughProvider } from './context/WalkthroughContext';
import ToastContainer from './components/shared/ToastContainer';
import { registerServiceWorker } from './utils/registerSW';
import { normalizePokemonPathInLocation } from './utils/pokemonPath';
import { applyUrlFilters } from './app/urlState';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { queryClient } from './config/queryClient';
import { env } from './config/env';
import { ALL_TOURS } from './data/tours';
import './index.css';
import './styles/global.css';
import './styles/guide.css';

// Support `/pokemon/:id` entry links and filter state before the app reads the URL.
normalizePokemonPathInLocation();
const recovery = useStorageRecovery.getState();
if (!recovery) applyUrlFilters(window.location.search);

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Could not find root element to mount to');
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      {recovery ? (
        <StorageRecovery recovery={recovery} />
      ) : (
        <QueryClientProvider client={queryClient}>
          <PokemonProvider>
            <ToastProvider>
              <AchievementProvider>
                <WalkthroughProvider tours={ALL_TOURS}>
                  <App />
                  <ToastContainer />
                </WalkthroughProvider>
              </AchievementProvider>
            </ToastProvider>
          </PokemonProvider>
          {import.meta.env.DEV && <ReactQueryDevtools initialIsOpen={false} />}
        </QueryClientProvider>
      )}
    </ErrorBoundary>
    {env.enableAnalytics && (
      <>
        <Analytics />
        <SpeedInsights />
      </>
    )}
  </React.StrictMode>
);

// PWA: register service worker in production builds
registerServiceWorker();
