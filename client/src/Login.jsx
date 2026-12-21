import { useState } from 'react';
import { api } from './api.js';
import { Link } from './App.jsx';

export function Login({ joining, onEnter }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError('');
    try { onEnter(await api('POST', joining ? '/auth/register' : '/auth/login', body)); } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <main className="login">
      <Link to="/" className="brand">Offer Lens</Link>
      <form onSubmit={submit}>
        <h1>{joining ? 'Create an account' : 'Log in'}</h1>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password
          <input name="password" type="password" required minLength={joining ? 10 : undefined}
            autoComplete={joining ? 'new-password' : 'current-password'} aria-describedby={joining ? 'rule' : undefined} />
        </label>
        {joining && <p className="hint" id="rule">At least 10 characters.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={busy}>{joining ? 'Create account' : 'Log in'}</button>
      </form>
      <p>{joining ? 'Already have an account?' : 'New here?'} <Link to={joining ? '/login' : '/signup'}>{joining ? 'Log in' : 'Create an account'}</Link></p>
    </main>
  );
}
