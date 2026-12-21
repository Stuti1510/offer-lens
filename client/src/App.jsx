import { useCallback, useEffect, useState } from 'react';
import { AddPosting } from './AddPosting.jsx';
import { api, whenSignedOut } from './api.js';
import { Board } from './Board.jsx';
import { Detail } from './Detail.jsx';
import { Landing } from './Landing.jsx';
import { Login } from './Login.jsx';

const go = (path) => { window.history.pushState(null, '', path); window.dispatchEvent(new PopStateEvent('popstate')); window.scrollTo(0, 0); };

export function Link({ to, ...props }) {
  return (
    <a href={to} draggable={false} {...props} onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      go(to);
    }} />
  );
}

export function App() {
  const [user, setUser] = useState(undefined);
  const [path, setPath] = useState(window.location.pathname);
  const [failure, setFailure] = useState('');

  const load = useCallback(() => {
    setFailure('');
    api('GET', '/auth/me').then(setUser, (err) => (err.status === 401 ? setUser(null) : setFailure(err.message)));
  }, []);

  useEffect(() => {
    whenSignedOut(() => setUser(null));
    const sync = () => setPath(window.location.pathname);
    window.addEventListener('popstate', sync);
    load();
    return () => window.removeEventListener('popstate', sync);
  }, [load]);

  if (failure) return <main className="page"><p className="error" role="alert">{failure}</p><button onClick={load}>Try again</button></main>;
  if (user === undefined) return null;
  if (!user) {
    const enter = (u) => { go('/'); setUser(u); };
    if (path === '/login' || path === '/signup') return <Login key={path} joining={path === '/signup'} onEnter={enter} />;
    return <Landing onEnter={enter} />;
  }

  const logOut = async () => {
    try { await api('POST', '/auth/logout'); setUser(null); go('/'); } catch (err) { setFailure(err.message); }
  };
  const id = path.match(/^\/application\/([\w-]+)$/)?.[1];

  return (
    <>
      <header className="bar">
        <Link to="/" className="brand">Offer Lens</Link>
        <span className="who">{user.isGuest ? 'Demo. Deleted after a day.' : user.email}</span>
        <button className="quiet" onClick={logOut}>{user.isGuest ? 'Leave demo' : 'Log out'}</button>
        <Link to="/add" className="button">Add posting</Link>
      </header>
      {path === '/add' ? <AddPosting onSaved={() => go('/')} />
        : id ? <Detail key={id} id={id} onDeleted={() => go('/')} />
        : <Board />}
    </>
  );
}
