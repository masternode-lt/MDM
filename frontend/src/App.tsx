import { Outlet } from 'react-router-dom';

// Root layout. Routing tree is defined in router.tsx; this component is a
// generic outlet container so callers that wrap App via legacy patterns still
// work. The real shell is in components/layout/AppShell.tsx.
export default function App() {
  return <Outlet />;
}
