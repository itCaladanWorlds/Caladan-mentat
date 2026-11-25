import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import './styles/app.css';
import { SessionProvider, useSession } from './lib/session.tsx';
import { SessionNotice, SignIn } from './components/SignIn.tsx';
import { Shell } from './components/Shell.tsx';
import { Work } from './pages/Work.tsx';
import { Roadmap } from './pages/Roadmap.tsx';
import { Proposals } from './pages/Proposals.tsx';
import { Settings } from './pages/Settings.tsx';
import { Today } from './pages/Today.tsx';
import { ItemDrawer } from './components/ItemDrawer.tsx';
import { Toasts } from './components/Toasts.tsx';
import { AskMentat, useAskShortcut } from './components/AskMentat.tsx';
import { DEMO } from './lib/supabase.ts';
import { initDemo } from './lib/store.ts';

function Root() {
  const s = useSession();
  useAskShortcut();
  if (s.status === 'signed_out') return <SignIn />;
  if (s.status !== 'ready') return <SessionNotice state={s} />;
  return (
    <Shell>
      <Outlet />
      <ItemDrawer />
      <AskMentat />
      <Toasts />
    </Shell>
  );
}

const root = createRootRoute({ component: Root });
const page = <P extends string>(path: P, component: () => React.ReactNode) =>
  createRoute({ getParentRoute: () => root, path, component });

const routeTree = root.addChildren([
  page('/', Today),
  page('/roadmap', Roadmap),
  page('/work', Work),
  page('/proposals', Proposals),
  page('/settings', Settings),
]);

// Hash routing: works on any static host with no server-side fallback (docs/ARCHITECTURE.md).
const router = createRouter({ routeTree, history: createHashHistory() });
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } },
});

// Demo mode first loads its data (the brain snapshot from the dev server, or the invented seed).
if (DEMO) await initDemo();

// Reuse the root across hot reloads in development, so React is never mounted twice on one element.
const reactRoot: Root =
  (import.meta.hot?.data.root as Root | undefined) ?? createRoot(document.getElementById('root')!);
if (import.meta.hot) import.meta.hot.data.root = reactRoot;
reactRoot.render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <RouterProvider router={router} />
      </SessionProvider>
    </QueryClientProvider>
  </StrictMode>,
);
