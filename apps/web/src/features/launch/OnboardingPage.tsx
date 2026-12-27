import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROUTE_PATHS } from '@ipovista/config';
import { fetchOnboarding, updateOnboarding } from '../../services/growthService';
import { getAnalyticsConsent, setAnalyticsConsent, trackEvent } from '../../services/analyticsClient';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge, Button, Card, PageHeader } from '../../components/ui';
import styles from './LaunchPages.module.css';

const INTERESTS = [
  'Financial fundamentals',
  'Valuation & P/E context',
  'Subscription demand',
  'Risk disclosures',
  'Allotment tracking',
  'Beginner IPO guides',
];

export function OnboardingPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [interests, setInterests] = useState<string[]>([]);
  const [categories, setCategories] = useState<Array<'MAINBOARD' | 'SME'>>(['MAINBOARD']);
  const [notifPrefs, setNotifPrefs] = useState({
    ipoOpen: true,
    ipoClose: true,
    allotment: true,
    listing: true,
    researchReports: false,
  });
  const [analyticsConsent, setConsentState] = useState<'granted' | 'denied' | 'unset'>(() =>
    getAnalyticsConsent()
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void fetchOnboarding()
      .then((res) => {
        setInterests(res.data.researchInterests);
        setCategories(res.data.preferredCategories);
        setNotifPrefs(res.data.notificationPreferences);
        setStep(res.data.currentStep || 1);
      })
      .catch(() => {
        // Keep defaults if offline
      });
  }, []);

  const toggleInterest = (item: string) => {
    setInterests((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));
  };

  const toggleCategory = (cat: 'MAINBOARD' | 'SME') => {
    setCategories((prev) => {
      if (prev.includes(cat)) return prev.length > 1 ? prev.filter((x) => x !== cat) : prev;
      return [...prev, cat];
    });
  };

  const handleSkip = async () => {
    setSaving(true);
    try {
      await updateOnboarding({ skipped: true, currentStep: step });
      void trackEvent('onboarding_skipped');
    } finally {
      setSaving(false);
      navigate(ROUTE_PATHS.overview);
    }
  };

  const handleComplete = async () => {
    setSaving(true);
    try {
      if (analyticsConsent !== 'unset') setAnalyticsConsent(analyticsConsent);
      await updateOnboarding({
        completed: true,
        skipped: false,
        currentStep: 6,
        researchInterests: interests,
        preferredCategories: categories,
        notificationPreferences: notifPrefs,
      });
      void trackEvent('onboarding_completed', { metadata: { interestCount: interests.length } });
    } finally {
      setSaving(false);
      navigate(ROUTE_PATHS.overview);
    }
  };

  return (
    <div className={styles.page}>
      <SeoHead
        title="Personalize Your Workspace"
        description="Customize your IPOVISTA research interests, IPO categories, and alert preferences."
        canonicalPath="/onboarding"
        noindex
      />

      <PageHeader
        title="Welcome to IPOVISTA"
        description="Set up your research preferences in under a minute. Skip anytime—no banking or PAN details required."
        actions={<Badge tone="neutral">Step {step} of 6</Badge>}
      />

      <Card>
        {step === 1 && (
          <div className={styles.formStack}>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>See Beyond the IPO.</h2>
            <p className={styles.sectionSub}>
              Personalize which IPO categories and reminders matter most to you. You can update every
              preference later in Settings.
            </p>
          </div>
        )}

        {step === 2 && (
          <div className={styles.formStack}>
            <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Select research interests</h2>
            <div className={styles.pillRow}>
              {INTERESTS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`${styles.pill} ${interests.includes(item) ? styles.pillActive : ''}`}
                  onClick={() => toggleInterest(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className={styles.formStack}>
            <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Preferred IPO categories</h2>
            <div className={styles.pillRow}>
              {(['MAINBOARD', 'SME'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`${styles.pill} ${categories.includes(cat) ? styles.pillActive : ''}`}
                  onClick={() => toggleCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className={styles.formStack}>
            <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Notification &amp; privacy preferences</h2>
            {(
              [
                ['ipoOpen', 'IPO opening reminders'],
                ['ipoClose', 'IPO closing reminders'],
                ['allotment', 'Allotment date reminders'],
                ['listing', 'Listing day updates'],
                ['researchReports', 'AI research report completions'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: '0.9rem' }}>
                <input
                  type="checkbox"
                  checked={notifPrefs[key]}
                  onChange={(e) => setNotifPrefs((p) => ({ ...p, [key]: e.target.checked }))}
                />
                <span>{label}</span>
              </label>
            ))}
            <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '0.75rem', fontSize: '0.84rem' }}>
              <strong>First-party product analytics:</strong>{' '}
              <button
                type="button"
                className={`${styles.pill} ${analyticsConsent === 'granted' ? styles.pillActive : ''}`}
                onClick={() => {
                  setConsentState('granted');
                  setAnalyticsConsent('granted');
                }}
              >
                Allow minimal events
              </button>{' '}
              <button
                type="button"
                className={`${styles.pill} ${analyticsConsent === 'denied' ? styles.pillActive : ''}`}
                onClick={() => {
                  setConsentState('denied');
                  setAnalyticsConsent('denied');
                }}
              >
                Opt out
              </button>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className={styles.formStack}>
            <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Discover your IPO Dashboard</h2>
            <p className={styles.sectionSub}>
              Explore verified timelines, compare financial statements, and keep track of open and
              upcoming issues from one clean workspace.
            </p>
          </div>
        )}

        {step === 6 && (
          <div className={styles.formStack}>
            <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Ready to build your Watchlist</h2>
            <p className={styles.sectionSub}>
              Open any IPO research page and select Watchlist to keep key dates and disclosures
              organized.
            </p>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.5rem', flexWrap: 'wrap', gap: 10 }}>
          <Button variant="ghost" onClick={handleSkip} disabled={saving}>
            Skip setup
          </Button>
          <div style={{ display: 'flex', gap: 8 }}>
            {step > 1 && (
              <Button variant="secondary" onClick={() => setStep((s) => Math.max(1, s - 1))}>
                Back
              </Button>
            )}
            {step < 6 ? (
              <Button variant="primary" onClick={() => setStep((s) => Math.min(6, s + 1))}>
                Continue
              </Button>
            ) : (
              <Button variant="primary" onClick={handleComplete} disabled={saving}>
                {saving ? 'Saving...' : 'Finish & Open Dashboard'}
              </Button>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
