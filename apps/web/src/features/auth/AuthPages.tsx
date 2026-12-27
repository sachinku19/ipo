import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROUTE_PATHS } from '@ipovista/config';
import { useAuth } from '../../app/providers/AuthProvider';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button, Card, Input } from '../../components/ui';

export function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email.trim(), password);
      navigate(ROUTE_PATHS.overview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ maxWidth: 420, margin: '3rem auto', padding: '0 1rem' }}>
      <SeoHead title="Sign In" description="Sign in to your IPOVISTA research account." canonicalPath="/login" noindex />
      <Card>
        <h1 style={{ fontSize: '1.35rem', margin: '0 0 0.35rem' }}>Sign in to IPOVISTA</h1>
        <p style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', margin: '0 0 1.25rem' }}>
          Access your watchlist, IPO application tracker, and preferences.
        </p>
        <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Input id="login-email" type="email" label="Email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          <Input id="login-password" type="password" label="Password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          {error && <div role="alert" style={{ color: 'var(--color-negative)', fontSize: 13 }}>{error}</div>}
          <Button type="submit" variant="primary" disabled={busy} style={{ width: '100%', marginTop: 4 }}>
            {busy ? 'Signing in...' : 'Sign In'}
          </Button>
        </form>
        <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', margin: '1rem 0 0', textAlign: 'center' }}>
          New to IPOVISTA? <Link to="/register" style={{ color: 'var(--color-accent)', fontWeight: 600 }}>Create account</Link>
        </p>
      </Card>
    </div>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      await register(name.trim(), email.trim(), password);
      navigate(ROUTE_PATHS.onboarding);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ maxWidth: 420, margin: '3rem auto', padding: '0 1rem' }}>
      <SeoHead title="Create Account" description="Create your free IPOVISTA research account." canonicalPath="/register" noindex />
      <Card>
        <h1 style={{ fontSize: '1.35rem', margin: '0 0 0.35rem' }}>Create your account</h1>
        <p style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', margin: '0 0 1.25rem' }}>
          No PAN, UPI PIN, or banking credentials are ever requested.
        </p>
        <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Input id="reg-name" type="text" label="Full name" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
          <Input id="reg-email" type="email" label="Email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          <Input id="reg-password" type="password" label="Password (min 8 characters)" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="new-password" />
          {error && <div role="alert" style={{ color: 'var(--color-negative)', fontSize: 13 }}>{error}</div>}
          <Button type="submit" variant="primary" disabled={busy} style={{ width: '100%', marginTop: 4 }}>
            {busy ? 'Creating account...' : 'Create Account'}
          </Button>
        </form>
        <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', margin: '1rem 0 0', textAlign: 'center' }}>
          Already have an account? <Link to="/login" style={{ color: 'var(--color-accent)', fontWeight: 600 }}>Sign in</Link>
        </p>
      </Card>
    </div>
  );
}
