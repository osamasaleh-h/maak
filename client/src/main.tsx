import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { ToastProvider } from './components/common/Toast.tsx';
import './styles/index.css';
import { I18nProvider } from './translations/i18n.tsx';

const queryClient = new QueryClient({
  defaultOptions: {
    // "always": the hospital network works without internet, which browsers report as offline.
    // No retries: the next refresh is seconds away, and failures should show immediately.
    queries: { networkMode: 'always', retry: false },
    mutations: { networkMode: 'always' },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </I18nProvider>
    </QueryClientProvider>
  </StrictMode>,
);
