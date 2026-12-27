import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { FeedbackCategory } from '@ipovista/shared-types';
import { submitFeedback } from '../../services/growthService';
import { trackEvent } from '../../services/analyticsClient';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge, Button, Card, PageHeader } from '../../components/ui';
import styles from './LaunchPages.module.css';

const CATEGORIES: Array<{ value: FeedbackCategory; label: string }> = [
  { value: 'INCORRECT_IPO_DATA', label: 'Incorrect IPO data report' },
  { value: 'INCORRECT_GMP_DATA', label: 'Incorrect GMP report' },
  { value: 'AI_RESEARCH_FEEDBACK', label: 'AI research feedback' },
  { value: 'BUG_REPORT', label: 'Bug report' },
  { value: 'FEATURE_REQUEST', label: 'Feature request' },
  { value: 'ACCOUNT_SUPPORT', label: 'Account support' },
  { value: 'GENERAL', label: 'General feedback' },
];

export function FeedbackPage() {
  const [params] = useSearchParams();
  const initialCat = (params.get('category') as FeedbackCategory) || 'GENERAL';
  const [category, setCategory] = useState<FeedbackCategory>(
    CATEGORIES.some((c) => c.value === initialCat) ? initialCat : 'GENERAL'
  );
  const [description, setDescription] = useState('');
  const [relatedIpoSlug, setRelatedIpoSlug] = useState(params.get('ipo') ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (description.trim().length < 10) {
      setError('Please include at least 10 characters describing your feedback or data issue.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await submitFeedback({
        category,
        description: description.trim(),
        relatedPath: window.location.pathname,
        relatedIpoSlug: relatedIpoSlug.trim() || null,
      });
      setSubmittedId(res.data.id);
      setDescription('');
      void trackEvent('feedback_submitted', { metadata: { category } });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit feedback right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.page}>
      <SeoHead
        title="Feedback & Data Corrections"
        description="Report incorrect IPO data, GMP issues, bugs, AI research quality feedback, or feature requests to the IPOVISTA team."
        canonicalPath="/feedback"
      />

      <PageHeader
        title="Feedback & Data Corrections"
        description="Help keep IPOVISTA accurate and reliable. Never include PAN, OTP, UPI PIN, or passwords."
      />

      <Card>
        {submittedId ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <Badge tone="positive">Submitted</Badge>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Thank you — your report has been logged.</h2>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>
              Reference ID: <code>{submittedId}</code>. Status: <strong>OPEN</strong>.
            </p>
            <div>
              <Button variant="secondary" onClick={() => setSubmittedId(null)}>Submit another report</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className={styles.formStack}>
            <label className={styles.fieldLabel}>
              Category
              <select
                className={styles.select}
                value={category}
                onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </label>

            <label className={styles.fieldLabel}>
              Related IPO slug (optional)
              <input
                className={styles.input}
                value={relatedIpoSlug}
                onChange={(e) => setRelatedIpoSlug(e.target.value)}
                placeholder="e.g. anjali-labtech-ipo"
              />
            </label>

            <label className={styles.fieldLabel}>
              Description
              <textarea
                className={styles.textarea}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what you observed, including source links or reporting period if reporting a data issue."
                required
              />
            </label>

            {error && <div style={{ color: 'var(--color-negative)', fontSize: '0.86rem' }}>{error}</div>}

            <div>
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit Feedback'}
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
