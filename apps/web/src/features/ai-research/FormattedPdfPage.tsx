import type { ReactNode } from 'react';
import styles from './FormattedPdfPage.module.css';

const KNOWN_KV_LABELS = [
  'Price band',
  'Lot size / Min. invest',
  'Lot size / Min invest',
  'Lot size',
  'Issue size',
  'Fresh issue',
  'Offer for sale',
  'Reservation',
  'Promoters',
  'Promoter holding',
  'Lead Managers',
  'Book-running lead managers',
  'Objects of Issue',
  'Objects of the Issue',
  'Allotment date',
  'Allotment',
  'Demat credit / refund',
  'Refund date',
  'Listing date',
  'Open date',
  'Close date',
  'Face value',
  'Registrar',
  'Subscription',
  'Grey Market Premium',
  'GMP',
  'Revenue',
  'EBITDA',
  'PAT',
  'EPS',
  'P/E',
  'Valuation',
  'Exchange',
  'Industry',
  'Sector',
];

const TABLE_HEADER_RE = /^(Item\s+Detail|Metric\s+Value|Particulars\s+Details?|Parameter\s+Value|Category\s+Subscription)$/i;
const CALLOUT_START_RE = /^(Executive Summary|Key Takeaways|Risk Summary|Valuation Summary|Conclusion|Disclaimer|Summary):\s*(.*)$/i;
const BULLET_RE = /^(?:•|-|\*)\s+/;

type PdfBlock =
  | { kind: 'title'; text: string }
  | { kind: 'callout'; label: string; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'table'; headers: [string, string]; rows: Array<[string, string]> };

/** Renders inline 【76†L80-L88】 source tags as subtle citation chips */
function renderWithCitations(text: string): ReactNode[] {
  const parts = text.split(/(【[^】]+】)/g);
  return parts.map((part, idx) => {
    if (/^【[^】]+】$/.test(part)) {
      const inner = part.slice(1, -1).replace('†', ' · ');
      return (
        <span key={idx} className={styles.refChip} title={`Source reference ${inner}`}>
          {inner}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function matchKnownKv(line: string, allowColonFallback = true): [string, string] | null {
  for (const label of KNOWN_KV_LABELS) {
    if (line.toLowerCase().startsWith(label.toLowerCase() + ' ')) {
      return [label, line.slice(label.length).trim()];
    }
    if (line.toLowerCase().startsWith(label.toLowerCase() + ':')) {
      return [label, line.slice(label.length + 1).trim()];
    }
  }
  if (!allowColonFallback) return null;
  if (CALLOUT_START_RE.test(line) || /^(Note|Source|Warning|Tip|Important):\s+/i.test(line)) {
    return null;
  }
  const colonIdx = line.indexOf(': ');
  if (colonIdx > 1 && colonIdx <= 28 && !/[.?!;]/.test(line.slice(0, colonIdx))) {
    return [line.slice(0, colonIdx).trim(), line.slice(colonIdx + 2).trim()];
  }
  return null;
}

function isStandaloneHeading(line: string): boolean {
  return (
    line.length <= 58 &&
    !/[.?!;]$/.test(line) &&
    !CALLOUT_START_RE.test(line) &&
    !TABLE_HEADER_RE.test(line) &&
    !BULLET_RE.test(line) &&
    !matchKnownKv(line, false) &&
    !/【[^】]+】/.test(line) &&
    /^[A-Z0-9][A-Za-z0-9\s&/():–—-]+$/.test(line) &&
    line.split(' ').length <= 8
  );
}

function joinWrappedLines(rawLines: string[]): string[] {
  const merged: string[] = [];
  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i].trim();
    if (!line) {
      merged.push('');
      continue;
    }
    // Fix PDF line breaks right after "/" or "Min." or "and" inside table labels
    const prev = merged[merged.length - 1];
    if (prev && (/\/\s*$/.test(prev) || /Min\.\s*$/.test(prev))) {
      merged[merged.length - 1] = `${prev} ${line}`;
      continue;
    }
    merged.push(line);
  }
  return merged;
}

function parsePdfPage(rawText: string): PdfBlock[] {
  const cleaned = rawText.replace(/\r\n/g, '\n').replace(/\u00a0/g, ' ');
  const lines = joinWrappedLines(cleaned.split('\n'));
  const blocks: PdfBlock[] = [];

  let i = 0;
  // First non-empty short line becomes the document title
  while (i < lines.length && !lines[i]) i += 1;
  if (i < lines.length && lines[i].length <= 95 && !/^Executive Summary:/i.test(lines[i])) {
    blocks.push({ kind: 'title', text: lines[i] });
    i += 1;
  }

  let paraBuf: string[] = [];
  let bulletBuf: string[] = [];

  const flushPara = () => {
    if (paraBuf.length === 0) return;
    const text = paraBuf.join(' ').replace(/\s+/g, ' ').trim();
    paraBuf = [];
    if (!text) return;
    const summaryMatch = text.match(/^(Executive Summary|Summary|Key Takeaways|Risk Summary|Valuation Summary):\s*(.+)$/i);
    if (summaryMatch) {
      blocks.push({ kind: 'callout', label: summaryMatch[1], text: summaryMatch[2] });
    } else {
      blocks.push({ kind: 'paragraph', text });
    }
  };

  const flushBullets = () => {
    if (bulletBuf.length === 0) return;
    blocks.push({ kind: 'bullets', items: bulletBuf });
    bulletBuf = [];
  };

  while (i < lines.length) {
    const line = lines[i];
    if (!line) {
      flushPara();
      flushBullets();
      i += 1;
      continue;
    }

    // Table header detection (e.g. "Item Detail")
    if (TABLE_HEADER_RE.test(line)) {
      flushPara();
      flushBullets();
      const parts = line.split(/\s+/);
      const headers: [string, string] = [parts[0] ?? 'Item', parts.slice(1).join(' ') || 'Detail'];
      const rows: Array<[string, string]> = [];
      i += 1;
      while (i < lines.length && lines[i]) {
        const current = lines[i];
        if (TABLE_HEADER_RE.test(current) || CALLOUT_START_RE.test(current) || BULLET_RE.test(current) || isStandaloneHeading(current)) {
          break;
        }
        const kv = matchKnownKv(current);
        if (kv) {
          rows.push(kv);
        } else if (rows.length > 0 && current.length <= 120) {
          // Stop appending if the previous row already looks complete and this line starts a new sentence block
          const prevVal = rows[rows.length - 1][1];
          const prevLooksComplete = /】\s*$/.test(prevVal) || /\.\s*$/.test(prevVal);
          if (prevLooksComplete && /^[A-Z]/.test(current) && !current.startsWith('Gen.')) {
            break;
          }
          rows[rows.length - 1] = [rows[rows.length - 1][0], `${prevVal} ${current}`.trim()];
        } else {
          break;
        }
        i += 1;
      }
      if (rows.length > 0) {
        blocks.push({ kind: 'table', headers, rows });
        continue;
      }
    }

    // Start of a labeled callout (e.g. "Executive Summary: ...")
    const calloutStart = line.match(CALLOUT_START_RE);
    if (calloutStart) {
      flushPara();
      flushBullets();
      const collected = calloutStart[2] ? [calloutStart[2]] : [];
      i += 1;
      while (
        i < lines.length &&
        lines[i] &&
        !TABLE_HEADER_RE.test(lines[i]) &&
        !BULLET_RE.test(lines[i]) &&
        !CALLOUT_START_RE.test(lines[i]) &&
        !isStandaloneHeading(lines[i])
      ) {
        collected.push(lines[i]);
        i += 1;
      }
      blocks.push({ kind: 'callout', label: calloutStart[1], text: collected.join(' ').replace(/\s+/g, ' ').trim() });
      continue;
    }

    // Bullet item
    if (BULLET_RE.test(line)) {
      flushPara();
      bulletBuf.push(line.replace(BULLET_RE, '').trim());
      i += 1;
      continue;
    }

    // Short standalone heading
    if (isStandaloneHeading(line)) {
      flushPara();
      flushBullets();
      blocks.push({ kind: 'heading', text: line });
      i += 1;
      continue;
    }

    // Plain narrative line — join into readable paragraph
    flushBullets();
    paraBuf.push(line);
    i += 1;
  }

  flushPara();
  flushBullets();
  return blocks;
}

export function FormattedPdfPage({
  text,
  filename,
  pageNumber,
  totalPages,
  section,
  rawMode,
}: {
  text: string;
  filename?: string;
  pageNumber: number;
  totalPages: number;
  section: string;
  rawMode: boolean;
}) {
  if (!text) {
    return <div className={styles.rawPre}>(No selectable text on this page.)</div>;
  }
  if (rawMode) {
    return <pre className={styles.rawPre}>{text}</pre>;
  }

  const blocks = parsePdfPage(text);

  return (
    <article className={styles.sheet} aria-label={`Formatted PDF page ${pageNumber}`}>
      {blocks.map((block, idx) => {
        if (block.kind === 'title') {
          return (
            <header key={idx} className={styles.docTitleBlock}>
              <span className={styles.docEyebrow}>{section || 'Extracted Document'}</span>
              <h2 className={styles.docTitle}>{block.text}</h2>
            </header>
          );
        }
        if (block.kind === 'callout') {
          return (
            <section key={idx} className={styles.callout}>
              <strong style={{ color: 'var(--color-accent)', marginRight: 6 }}>{block.label}:</strong>
              {renderWithCitations(block.text)}
            </section>
          );
        }
        if (block.kind === 'heading') {
          return (
            <h3 key={idx} className={styles.sectionHeading}>
              {block.text}
            </h3>
          );
        }
        if (block.kind === 'table') {
          return (
            <div key={idx} className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>{block.headers[0]}</th>
                    <th>{block.headers[1]}</th>
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map(([k, v], rIdx) => (
                    <tr key={rIdx}>
                      <td className={styles.kvKey}>{k}</td>
                      <td className={styles.kvVal}>{renderWithCitations(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (block.kind === 'bullets') {
          return (
            <ul key={idx} className={styles.bulletList}>
              {block.items.map((item, bIdx) => (
                <li key={bIdx}>{renderWithCitations(item)}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={idx} className={styles.paragraph}>
            {renderWithCitations(block.text)}
          </p>
        );
      })}

      <footer className={styles.footer}>
        <span>{filename ?? 'Uploaded IPO Document'}</span>
        <span>
          Page {pageNumber} of {totalPages}
        </span>
      </footer>
    </article>
  );
}
