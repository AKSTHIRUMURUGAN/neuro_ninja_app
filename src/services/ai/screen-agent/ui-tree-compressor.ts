import type { ScreenNode, ScreenSnapshot } from './screen-agent-types';

export interface CompressedUiResult {
  packageName: string;
  screenSignature: string;
  digest: string;
  keptNodes: ScreenNode[];
  estimatedTokens: number;
}

function nodePriority(n: ScreenNode): number {
  let score = 0;
  if (n.editable) score += 100;
  if (n.clickable) score += 60;
  if (n.text.trim()) score += 30;
  if (n.desc.trim()) score += 25;
  return score;
}

function nodeRoleTag(n: ScreenNode): string {
  if (n.editable) return 'input';
  const cls = n.className.toLowerCase();
  if (cls.includes('button') || cls.includes('imagebutton')) return 'btn';
  if (cls.includes('switch') || cls.includes('checkbox')) return 'toggle';
  if (n.clickable) return 'row';
  return 'txt';
}

function simpleHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/**
 * Compresses a raw Android Accessibility snapshot into a compact text digest
 * (typically 150-450 tokens vs 1500-4000 raw JSON or screenshots).
 */
export function compressUiTree(snapshot: ScreenSnapshot, maxNodes = 45): CompressedUiResult {
  const filtered = snapshot.nodes
    .filter((n) => {
      const [l, t, r, b] = n.bounds;
      if (r <= l || b <= t) return false; // zero-area / off-screen
      if (t < 48 && b < 90 && !n.clickable && !n.editable) return false; // status bar clutter
      return n.editable || n.clickable || n.text.trim().length > 0 || n.desc.trim().length > 0;
    })
    .sort((a, b) => nodePriority(b) - nodePriority(a))
    .slice(0, maxNodes);

  const lines: string[] = [`PKG: ${snapshot.packageName || 'unknown'}`];
  const sigParts: string[] = [snapshot.packageName || 'unknown'];

  for (const n of filtered) {
    const [l, t, r, b] = n.bounds;
    const cx = Math.round((l + r) / 2);
    const cy = Math.round((t + b) / 2);
    const label = n.isPassword
      ? '[REDACTED]'
      : (n.text.trim() || n.desc.trim()).replace(/\s+/g, ' ').slice(0, 48);
    const role = nodeRoleTag(n);
    lines.push(`#${n.id} [${role}] "${label}" @(${cx},${cy})`);
    if (sigParts.length < 9 && label && label !== '[REDACTED]') {
      sigParts.push(label.slice(0, 18).toLowerCase());
    }
  }

  const digest = lines.join('\n');
  return {
    packageName: snapshot.packageName,
    screenSignature: simpleHash(sigParts.join('|')),
    digest,
    keptNodes: filtered,
    estimatedTokens: Math.ceil(digest.length / 4),
  };
}
