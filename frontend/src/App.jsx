import { lazy, Suspense, useEffect, useState } from 'react';
import LandingPage from './LandingPage.jsx';
import AuthPage from './AuthPage.jsx';
import './site.css';

const LedgerApp = lazy(() => import('./LedgerApp.jsx'));

export default function App() {
  const [path, setPath] = useState(window.location.pathname.replace(/\/$/u, '') || '/');
  const [user, setUser] = useState(null);
  const [authState, setAuthState] = useState('checking');

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname.replace(/\/$/u, '') || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (path !== '/app') return;
    let alive = true;
    fetch('/api/auth/me').then(async response => {
      if (!response.ok) throw new Error('Sign in required');
      return response.json();
    }).then(data => { if (alive) { setUser(data.user); setAuthState('ready'); } })
      .catch(() => { if (alive) { window.location.replace('/login'); } });
    return () => { alive = false; };
  }, [path]);

  if (path === '/login' || path === '/signup') return <AuthPage mode={path.slice(1)} />;
  if (path === '/app') return authState === 'ready' && user ? <Suspense fallback={<div className="page-loading">Opening your khata…</div>}><LedgerApp user={user} /></Suspense> : <div className="page-loading">Checking your account…</div>;
  return <LandingPage />;
}
