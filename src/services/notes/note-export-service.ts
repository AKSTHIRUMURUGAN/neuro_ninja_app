import { Directory, File, Paths } from 'expo-file-system';
import * as Clipboard from 'expo-clipboard';
import { requireOptionalNativeModule } from 'expo-modules-core';
import type { RefObject } from 'react';
import type { NoteItem } from './notes-service';

export type NoteExportFormat = 'pdf' | 'png' | 'jpg' | 'md' | 'txt';
export type NoteExportTheme = 'light' | 'dark';

const EXPORT_DIR_NAME = 'note_exports';

function ensureExportDir(): Directory {
  const dir = new Directory(Paths.cache, EXPORT_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export function buildExportFilename(title: string | undefined, ext: NoteExportFormat): string {
  const base = (title || 'neuroninja-note')
    .trim()
    .toLowerCase()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  const safeBase = base || 'neuroninja-note';
  return `${safeBase}.${ext}`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineMarkdown(escapedLine: string): string {
  return escapedLine
    .replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

function markdownToSafeHtmlBody(markdown: string): string {
  const lines = (markdown || '').replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inCodeBlock = false;
  let codeLines: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };

  for (const rawLine of lines) {
    if (rawLine.trim().startsWith('```')) {
      closeList();
      if (inCodeBlock) {
        out.push(`<pre class="code-block"><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        codeLines = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(rawLine);
      continue;
    }

    const trimmed = rawLine.trim();
    if (!trimmed) {
      closeList();
      out.push('<div class="spacer"></div>');
      continue;
    }

    if (trimmed.startsWith('### ')) {
      closeList();
      out.push(`<h3>${formatInlineMarkdown(escapeHtml(trimmed.slice(4)))}</h3>`);
    } else if (trimmed.startsWith('## ')) {
      closeList();
      out.push(`<h2>${formatInlineMarkdown(escapeHtml(trimmed.slice(3)))}</h2>`);
    } else if (trimmed.startsWith('# ')) {
      closeList();
      out.push(`<h1>${formatInlineMarkdown(escapeHtml(trimmed.slice(2)))}</h1>`);
    } else if (/^-\s+\[[ xX]\]\s+/.test(trimmed)) {
      if (!inList) {
        out.push('<ul class="checklist">');
        inList = true;
      }
      const checked = /^-\s+\[[xX]\]/.test(trimmed);
      const text = trimmed.replace(/^-\s+\[[ xX]\]\s+/, '');
      out.push(
        `<li class="check-item">${checked ? '☑' : '☐'} ${formatInlineMarkdown(escapeHtml(text))}</li>`
      );
    } else if (/^[-*]\s+/.test(trimmed)) {
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${formatInlineMarkdown(escapeHtml(trimmed.slice(2)))}</li>`);
    } else {
      closeList();
      out.push(`<p>${formatInlineMarkdown(escapeHtml(rawLine))}</p>`);
    }
  }

  closeList();
  if (inCodeBlock && codeLines.length > 0) {
    out.push(`<pre class="code-block"><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }
  return out.join('\n');
}

export function noteToStyledHtml(
  note: Partial<NoteItem>,
  tags: string[],
  theme: NoteExportTheme
): string {
  const isDark = theme === 'dark';
  const bg = isDark ? '#0F172A' : '#FFFBF6';
  const cardBg = isDark ? '#1E293B' : '#FFFFFF';
  const text = isDark ? '#F1F5F9' : '#1E293B';
  const muted = isDark ? '#94A3B8' : '#64748B';
  const border = isDark ? '#334155' : '#E7E0D6';
  const accent = isDark ? '#34D399' : '#0D9488';
  const codeBg = isDark ? '#0B1120' : '#F3EFE9';

  const title = escapeHtml(note.title?.trim() || 'Untitled Note');
  const category = escapeHtml(note.category || 'General');
  const dateLabel = new Date(note.updatedAt || Date.now()).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const tagsHtml = tags
    .map((t) => `<span class="tag">#${escapeHtml(t)}</span>`)
    .join('');
  const bodyHtml = markdownToSafeHtmlBody(note.content || '');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    @page { margin: 28px; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      background: ${bg};
      color: ${text};
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      line-height: 1.6;
    }
    .sheet {
      background: ${cardBg};
      border: 1px solid ${border};
      border-radius: 16px;
      padding: 32px;
    }
    .meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 14px;
      font-size: 12px;
      color: ${muted};
    }
    .badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 999px;
      background: ${isDark ? 'rgba(52,211,153,0.16)' : 'rgba(13,148,136,0.12)'};
      color: ${accent};
      font-weight: 700;
      letter-spacing: 0.3px;
    }
    h1.note-title {
      margin: 0 0 10px 0;
      font-size: 28px;
      line-height: 1.25;
      color: ${text};
    }
    .tags {
      margin-bottom: 18px;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .tag {
      font-size: 11px;
      padding: 3px 8px;
      border-radius: 8px;
      background: ${codeBg};
      color: ${muted};
      font-weight: 600;
    }
    .divider {
      border: 0;
      border-top: 1px solid ${border};
      margin: 16px 0 20px 0;
    }
    .content h1 { font-size: 22px; margin: 16px 0 8px; }
    .content h2 { font-size: 18px; margin: 14px 0 6px; }
    .content h3 { font-size: 15px; margin: 12px 0 4px; }
    .content p { margin: 0 0 8px; font-size: 14px; white-space: pre-wrap; }
    .content ul { margin: 4px 0 10px 20px; padding: 0; }
    .content ul.checklist { list-style: none; margin-left: 4px; }
    .content li { margin-bottom: 4px; font-size: 14px; }
    .spacer { height: 8px; }
    .inline-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      background: ${codeBg};
      padding: 1px 5px;
      border-radius: 4px;
      font-size: 12.5px;
    }
    .code-block {
      background: ${codeBg};
      border: 1px solid ${border};
      border-radius: 10px;
      padding: 12px;
      overflow-x: auto;
      font-size: 12px;
    }
    .footer {
      margin-top: 28px;
      padding-top: 12px;
      border-top: 1px solid ${border};
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: ${muted};
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="meta">
      <span class="badge">${category}</span>
      <span>Updated ${escapeHtml(dateLabel)}</span>
    </div>
    <h1 class="note-title">${title}</h1>
    ${tags.length > 0 ? `<div class="tags">${tagsHtml}</div>` : ''}
    <hr class="divider" />
    <div class="content">${bodyHtml || `<p style="color:${muted};">Empty note</p>`}</div>
    <div class="footer">
      <span>NeuroNinja Notes</span>
      <span>${escapeHtml(dateLabel)}</span>
    </div>
  </div>
</body>
</html>`;
}

export function noteToMarkdown(note: Partial<NoteItem>, tags: string[]): string {
  const title = note.title?.trim() || 'Untitled Note';
  const category = note.category || 'General';
  const lines = [`# ${title}`, ''];
  const metaParts = [`Category: ${category}`];
  if (tags.length > 0) metaParts.push(`Tags: ${tags.map((t) => `#${t}`).join(' ')}`);
  lines.push(`> ${metaParts.join(' · ')}`, '');
  if (note.content?.trim()) lines.push(note.content.trim(), '');
  return lines.join('\n');
}

export function noteToPlainText(note: Partial<NoteItem>, tags: string[]): string {
  const title = note.title?.trim() || 'Untitled Note';
  const stripped = (note.content || '')
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```/g, '').trim())
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1');
  const lines = [title, '='.repeat(Math.min(40, Math.max(8, title.length)))];
  if (tags.length > 0) lines.push(`Tags: ${tags.join(', ')}`);
  lines.push('', stripped.trim());
  return lines.join('\n').trim() + '\n';
}

async function shareExportedFile(uri: string, mimeType: string, dialogTitle: string): Promise<void> {
  if (!requireOptionalNativeModule('ExpoSharing')) {
    throw new Error(
      'Sharing module is not included in this build yet. Rebuild & push the app to enable file export.'
    );
  }
  const Sharing = await import('expo-sharing');
  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error('File sharing is not available on this device.');
  }
  await Sharing.shareAsync(uri, { mimeType, dialogTitle });
}

function copyTmpToNamedExport(tmpUri: string, filename: string): string {
  const dir = ensureExportDir();
  const dest = new File(dir, filename);
  if (dest.exists) dest.delete();
  const src = new File(tmpUri);
  src.copy(dest);
  return dest.uri;
}

export async function exportNoteAsPdf(
  note: Partial<NoteItem>,
  tags: string[],
  theme: NoteExportTheme
): Promise<string> {
  if (!requireOptionalNativeModule('ExpoPrint')) {
    throw new Error(
      'PDF export module is not included in this build yet. Rebuild & push the app to enable PDF export.'
    );
  }
  const Print = await import('expo-print');
  const html = noteToStyledHtml(note, tags, theme);
  const { uri } = await Print.printToFileAsync({ html, base64: false });
  const finalUri = copyTmpToNamedExport(uri, buildExportFilename(note.title, 'pdf'));
  await shareExportedFile(finalUri, 'application/pdf', `Export ${note.title || 'Note'} (PDF)`);
  return finalUri;
}

export async function exportNoteAsImage(
  viewRef: RefObject<any>,
  note: Partial<NoteItem>,
  format: 'png' | 'jpg'
): Promise<string> {
  if (!viewRef.current) {
    throw new Error('Export preview card is not ready yet. Please try again.');
  }
  const ViewShot = await import('react-native-view-shot');
  if (typeof ViewShot.captureRef !== 'function') {
    throw new Error(
      'Image export module is not included in this build yet. Rebuild & push the app to enable PNG/JPG export.'
    );
  }
  const tmpUri = await ViewShot.captureRef(viewRef, {
    format,
    quality: format === 'jpg' ? 0.92 : 1,
    result: 'tmpfile',
  });
  const finalUri = copyTmpToNamedExport(tmpUri, buildExportFilename(note.title, format));
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  await shareExportedFile(finalUri, mime, `Export ${note.title || 'Note'} (${format.toUpperCase()})`);
  return finalUri;
}

export async function exportNoteAsTextFile(
  note: Partial<NoteItem>,
  tags: string[],
  format: 'md' | 'txt'
): Promise<string> {
  const dir = ensureExportDir();
  const filename = buildExportFilename(note.title, format);
  const dest = new File(dir, filename);
  if (dest.exists) dest.delete();
  const payload = format === 'md' ? noteToMarkdown(note, tags) : noteToPlainText(note, tags);
  dest.create({ overwrite: true });
  dest.write(payload);
  const mime = format === 'md' ? 'text/markdown' : 'text/plain';
  await shareExportedFile(dest.uri, mime, `Export ${note.title || 'Note'} (${format.toUpperCase()})`);
  return dest.uri;
}

export async function copyNoteToClipboard(
  note: Partial<NoteItem>,
  tags: string[],
  format: 'md' | 'txt'
): Promise<void> {
  const payload = format === 'md' ? noteToMarkdown(note, tags) : noteToPlainText(note, tags);
  await Clipboard.setStringAsync(payload);
}
