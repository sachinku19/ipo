import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConnectionStatusBanner } from '../../components/feedback/ConnectionStatusBanner';
import { GlobalActivityBar } from '../../components/feedback/GlobalActivityBar';
import { ApiClientError } from '../../lib/apiClient';
import { ThemeProvider } from './ThemeProvider';
import { AuthProvider } from './AuthProvider';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        // Never retry client/auth/not-found errors or offline failures
        if (error instanceof ApiClientError) {
          if (error.status >= 400 && error.status < 500) return false;
          if (error.code === 'OFFLINE' || error.code === 'TIMEOUT') return false;
        }
        return failureCount < 1;
      },
      retryDelay: (attempt) => Math.min(800 * 2 ** attempt, 2500),
    },
  },
});

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <AuthProvider>
        <QueryClientProvider client={queryClient}>
          <GlobalActivityBar />
          <ConnectionStatusBanner />
          {children}
        </QueryClientProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
