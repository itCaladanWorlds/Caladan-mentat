import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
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
import { Placeholder } from './pages/Placeholder.tsx';
import { Today } from './pages/Today.tsx';
import { ItemDrawer } from './components/ItemDrawer.tsx';
import { Toasts } from './components/Toasts.tsx';

function Root() {
  const s = useSession();
  if (s.status === 'signed_out') return <SignIn />;
  if (s.status !== 'ready') return <SessionNotice state={s} />;
  return (
    <Shell>
      <Outlet />
      <ItemDrawer />
      <Toasts />
    </Shell>
  );
}

const root = createRootRoute({ component: Root });
const page = <P extends string>(path: P, component: () => React.ReactNode) =>
  createRoute({ getParentRoute: () => root, path, component });

const routeTree = root.addChildren([
  page('/', Today),
  page('/roadmap', () => (
    <Placeholder
      title="Roadmap"
      line="The timeline: drag a goal's date and see what moves before you let go. Built in brief 20."
    />
  )),
  page('/work', Work),
  page('/proposals', () => (
    <Placeholder
      title="Proposals"
      line="Changes suggested by agents and bots, waiting for a yes. Built in briefs 12 and 21."
    />
  )),
  page('/settings', () => (
    <Placeholder title="Settings" line="People, spaces, working days and autonomy. Built in brief 12." />
  )),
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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <RouterProvider router={router} />
      </SessionProvider>
    </QueryClientProvider>
  </StrictMode>,
);
