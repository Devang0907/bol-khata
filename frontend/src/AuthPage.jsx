import { useEffect, useState } from 'react';

export default function AuthPage({ mode }) {
  const isSignup = mode === 'signup';
  const [values, setValues] = useState({ name: '', shopName: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/auth/me').then(response => { if (response.ok) window.location.replace('/app'); }).catch(() => {});
  }, []);

  function change(event) { setValues(current => ({ ...current, [event.target.name]: event.target.value })); }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/auth/${isSignup ? 'signup' : 'login'}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'We could not complete that request. Try again.');
      window.location.assign('/app');
    } catch (requestError) { setError(requestError.message || 'Could not connect. Please try again.'); }
    finally { setBusy(false); }
  }

  return <main className="auth-screen">
    <section className="auth-aside"><a className="axora-logo auth-logo" href="/">bol<span>khata.</span></a><div className="auth-aside-copy"><span className="section-kicker">YOUR SHOP, IN YOUR WORDS</span><h1>Keep your hands<br />on the <span>day.</span></h1><p>Let your voice keep the khata clear, while you take care of the people at your counter.</p><div className="auth-quote"><span className="quote-wave">〰</span><div><strong>“120 Devang”</strong><small>One quick entry. Your books stay in order.</small></div><span className="quote-check">✓</span></div><div className="auth-aside-art"><div className="auth-art-card"><span>BOL KHATA · TODAY</span><strong>+ ₹120</strong><small>DEVANG · SAVED</small></div></div></div><div className="auth-aside-foot"><span>Hindi and English voice entries</span><span>Secure shop records</span></div></section>
    <section className="auth-panel"><div className="auth-panel-top"><span>{isSignup ? 'NEW HERE?' : 'WELCOME BACK'}</span><a href={isSignup ? '/login' : '/signup'}>{isSignup ? 'Already have an account? Log in' : 'New to Bol Khata? Sign up'}</a></div><div className="auth-form-wrap"><span className="form-kicker">{isSignup ? 'GET YOUR KHATA STARTED' : 'YOUR SHOP IS WAITING'}</span><h2>{isSignup ? 'Create your account' : 'Log in to your shop'}</h2><p>{isSignup ? 'A few details, then your khata is ready.' : 'Pick up right where you left off.'}</p>
      <form className="auth-form" onSubmit={submit}>
        {isSignup && <><label>Your name<input name="name" autoComplete="name" required minLength="2" maxLength="80" value={values.name} onChange={change} placeholder="e.g. Rakesh Kumar" /></label><label>Shop name<input name="shopName" autoComplete="organization" required minLength="2" maxLength="80" value={values.shopName} onChange={change} placeholder="e.g. Rakesh Kirana" /></label></>}
        <label>Email address<input name="email" type="email" autoComplete="email" required maxLength="254" value={values.email} onChange={change} placeholder="you@example.com" /></label>
        <label>Password<input name="password" type="password" autoComplete={isSignup ? 'new-password' : 'current-password'} required minLength={isSignup ? 8 : 1} maxLength="128" value={values.password} onChange={change} placeholder={isSignup ? 'At least 8 characters' : 'Your password'} /></label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="pill-button black-button auth-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : isSignup ? 'Create my khata' : 'Log in'} <span>↗</span></button>
      </form><p className="auth-legal">By continuing, you agree to use Bol Khata for your shop records. Your ledger stays private to your account.</p>
    </div><a className="auth-back" href="/">← Back to Bol Khata</a></section>
  </main>;
}
