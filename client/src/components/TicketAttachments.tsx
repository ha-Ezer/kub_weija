import { useState } from 'react';
import { ExternalLink, FileText } from 'lucide-react';

const IMAGE_PATH = /\.(jpe?g|png|gif|webp|svg|avif|bmp)(?:\?|#|$)/i;

export function isImageAttachmentUrl(url: string): boolean {
  try {
    return IMAGE_PATH.test(new URL(url).pathname);
  } catch {
    return IMAGE_PATH.test(url);
  }
}

export function attachmentFileLabel(url: string): string {
  try {
    const last = new URL(url).pathname.split('/').filter(Boolean).pop();
    return last ? decodeURIComponent(last) : 'Attachment';
  } catch {
    return 'Attachment';
  }
}

function AttachmentImage({ url, compact }: { url: string; compact?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (broken) {
    return <FileLink url={url} compact={compact} />;
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={`block overflow-hidden rounded-lg border border-slate-700/80 bg-slate-950 ring-cyan-500/0 transition hover:ring-2 hover:ring-cyan-500/30 ${
        compact ? 'max-w-[200px]' : 'max-w-[min(100%,320px)]'
      }`}
      title="Open full size"
    >
      <img
        src={url}
        alt=""
        loading="lazy"
        className={`block w-full object-contain ${compact ? 'max-h-28' : 'max-h-52'}`}
        onError={() => setBroken(true)}
      />
      <span className="sr-only">Open image</span>
    </a>
  );
}

function FileLink({ url, compact }: { url: string; compact?: boolean }) {
  const label = attachmentFileLabel(url);
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex max-w-full items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2 text-sm text-cyan-400 transition hover:border-slate-600 hover:bg-slate-800/60 hover:text-cyan-300 ${
        compact ? 'py-1.5 text-xs' : ''
      }`}
    >
      <FileText className="h-4 w-4 shrink-0 text-slate-400" />
      <span className={`min-w-0 truncate ${compact ? 'max-w-[140px]' : 'max-w-[220px]'}`}>{label}</span>
      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden />
    </a>
  );
}

type Props = {
  urls: string[];
  /** Smaller previews for comment thread */
  compact?: boolean;
  className?: string;
};

/** Renders image thumbnails and file links for ticket or comment attachment URLs. */
export function TicketAttachmentsList({ urls, compact, className }: Props) {
  const list = (urls ?? []).filter(Boolean);
  if (!list.length) return null;

  return (
    <ul className={`flex flex-wrap gap-3 ${className ?? ''}`}>
      {list.map((url) => (
        <li key={url} className="min-w-0">
          {isImageAttachmentUrl(url) ? <AttachmentImage url={url} compact={compact} /> : <FileLink url={url} compact={compact} />}
        </li>
      ))}
    </ul>
  );
}
