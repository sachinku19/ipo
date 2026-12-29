import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { unlockGmpAccess } from '../../services/stage4Service';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button, Card } from '../../components/ui';

export function GmpLockGate({ onUnlocked }: { onUnlocked: () => void }) {
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);

  const unlockMutation = useMutation({
    mutationFn: (value: string) => unlockGmpAccess(value),
    onSuccess: () => {
      setCode('');
      onUnlocked();
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    unlockMutation.mutate(code);
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '58vh',
        padding: '16px 8px',
      }}
    >
      <SeoHead title="Protected Access" description="Protected section." canonicalPath="/gmp" noindex />
      <Card className="" compact>
        <form
          onSubmit={handleSubmit}
          style={{
            width: 'min(100vw - 40px, 380px)',
            padding: '16px 10px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
          autoComplete="off"
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 10 }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 'var(--radius-full)',
                background: 'var(--color-accent-light)',
                border: '1px solid var(--color-accent-border)',
                color: 'var(--color-accent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Lock size={20} strokeWidth={2} />
            </div>
            <h1 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: 'var(--color-text)' }}>
              Protected GMP Access
            </h1>
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
              Enter your access code to unlock this section.
            </p>
          </div>

          <div style={{ position: 'relative' }}>
            <input
              type={showCode ? 'text' : 'password'}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Access code"
              autoComplete="off"
              spellCheck={false}
              aria-label="GMP access code"
              autoFocus
              style={{
                width: '100%',
                minHeight: 44,
                padding: '10px 42px 10px 14px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--color-border-strong)',
                background: 'var(--color-input-bg)',
                color: 'var(--color-text)',
                fontSize: 15,
                letterSpacing: showCode ? '0.02em' : '0.14em',
              }}
            />
            <button
              type="button"
              onClick={() => setShowCode((v) => !v)}
              aria-label={showCode ? 'Hide code' : 'Show code'}
              style={{
                position: 'absolute',
                right: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                border: 'none',
                background: 'transparent',
                color: 'var(--color-text-muted)',
                cursor: 'pointer',
                display: 'flex',
                padding: 4,
              }}
            >
              {showCode ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          {unlockMutation.error && (
            <div
              role="alert"
              style={{
                padding: '9px 12px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--color-negative-border)',
                background: 'var(--color-negative-soft)',
                color: 'var(--color-negative)',
                fontSize: 12.5,
                lineHeight: 1.4,
              }}
            >
              {(unlockMutation.error as Error).message}
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={unlockMutation.isPending}
            disabled={!code.trim()}
          >
            {unlockMutation.isPending ? 'Verifying…' : 'Unlock'}
          </Button>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              fontSize: 11,
              color: 'var(--color-text-muted)',
            }}
          >
            <ShieldCheck size={12} />
            <span>Auto-locks when you close this tab</span>
          </div>
        </form>
      </Card>
    </div>
  );
}
