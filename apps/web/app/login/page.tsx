'use client';

import { useFormState } from 'react-dom';
import { loginAction, type LoginState } from './actions';

const initial: LoginState = { error: null };

export default function LoginPage() {
  const [state, action] = useFormState(loginAction, initial);

  return (
    <main style={{ maxWidth: 360, margin: '120px auto', padding: 24 }}>
      <h1 style={{ fontSize: 24, marginBottom: 4 }}>Sign in</h1>
      <p style={{ color: 'var(--muted)', marginTop: 0, fontSize: 14 }}>B2B Itinerary Builder</p>

      <form action={action} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 24 }}>
        <input name="email" type="email" placeholder="Email" autoComplete="username" required style={input} />
        <input name="password" type="password" placeholder="Password" autoComplete="current-password" required style={input} />
        {state.error && <div style={{ color: '#ff8aa0', fontSize: 13 }}>{state.error}</div>}
        <button type="submit" style={{ background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 14px', fontWeight: 700, cursor: 'pointer' }}>
          Sign in
        </button>
      </form>
    </main>
  );
}

const input: React.CSSProperties = {
  background: '#0e1426',
  border: '1px solid var(--line)',
  borderRadius: 8,
  color: 'var(--text)',
  padding: '10px 12px',
  fontSize: 14,
};
