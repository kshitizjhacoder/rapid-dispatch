import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import 'leaflet/dist/leaflet.css';
import './index.css';
import { queryClient } from '@/api/queryClient';
import { AppRoutes } from '@/routes/Routes';
import { applyTheme, useUiStore } from '@/stores/ui.store';

applyTheme(useUiStore.getState().theme);
useUiStore.subscribe((state) => applyTheme(state.theme));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
