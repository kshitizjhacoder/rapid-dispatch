import { Suspense } from 'react';
import { Outlet } from 'react-router';
import { AppHeader } from '@/components/layout/AppHeader';
import { PageLoader } from '@/loaders/PageLoader';

/** Red header on top, page below. */
export function AppLayout() {
  return (
    <div className="flex min-h-full flex-col">
      <AppHeader />
      <main className="flex min-h-0 flex-1 flex-col">
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
