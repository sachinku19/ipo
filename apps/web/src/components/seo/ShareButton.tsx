import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { Button } from '../ui';

interface ShareButtonProps {
  title: string;
  text?: string;
  path?: string;
  label?: string;
}

export function ShareButton({ title, text, path, label = 'Share' }: ShareButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const url = path
      ? `${window.location.origin}${path.startsWith('/') ? path : `/${path}`}`
      : `${window.location.origin}${window.location.pathname}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text: text ?? title, url });
        return;
      } catch {
        // User cancelled or share unsupported for target — fall back to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Button variant="secondary" size="sm" onClick={handleShare}>
      {copied ? <Check size={14} /> : <Share2 size={14} />}
      <span>{copied ? 'Link copied' : label}</span>
    </Button>
  );
}
