import fs from 'node:fs';
import path from 'node:path';

const DRY_RUN = process.argv.includes('--dry-run');
const INCLUDE_COMPONENTS = process.argv.includes('--all') || process.argv.includes('--components');

const ROOTS = [path.resolve(process.cwd(), 'neuro_ninja_web/neuro_ninja/app')];
if (INCLUDE_COMPONENTS) {
  ROOTS.push(path.resolve(process.cwd(), 'neuro_ninja_web/neuro_ninja/components'));
}

const RULES = [
  // Full-page dark shells
  [/\bbg-slate-950\b/g, 'bg-background'],
  [/\bbg-neutral-950\b/g, 'bg-background'],
  [/\bbg-zinc-950\b/g, 'bg-background'],
  [/\bbg-gray-950\b/g, 'bg-background'],
  // Cards & panels
  [/\bbg-slate-900\/80\b/g, 'cozy-glass-card'],
  [/\bbg-slate-900\/90\b/g, 'cozy-glass-card'],
  [/\bbg-slate-900\b/g, 'bg-card/85 backdrop-blur-md'],
  [/\bbg-neutral-900\/80\b/g, 'cozy-glass-card'],
  [/\bbg-neutral-900\/90\b/g, 'cozy-glass-card'],
  [/\bbg-neutral-900\b/g, 'bg-card/85 backdrop-blur-md'],
  [/\bbg-zinc-900\b/g, 'bg-card/85 backdrop-blur-md'],
  [/\bbg-gray-900\b/g, 'bg-card/85 backdrop-blur-md'],
  // Secondary / chip surfaces
  [/\bbg-slate-800\b/g, 'bg-secondary'],
  [/\bbg-neutral-800\b/g, 'bg-secondary'],
  [/\bbg-gray-800\b/g, 'bg-secondary'],
  [/\bbg-gray-100\b/g, 'bg-secondary'],
  [/\bbg-slate-100\b/g, 'bg-secondary'],
  [/\bbg-gray-50\b/g, 'bg-secondary/60'],
  [/\bbg-slate-50\b/g, 'bg-secondary/60'],
  // Borders
  [/\bborder-slate-800\b/g, 'border-border'],
  [/\bborder-slate-700\b/g, 'border-border'],
  [/\bborder-neutral-800\b/g, 'border-border'],
  [/\bborder-neutral-700\b/g, 'border-border'],
  [/\bborder-gray-200\b/g, 'border-border'],
  [/\bborder-gray-300\b/g, 'border-border'],
  [/\bborder-gray-700\b/g, 'border-border'],
  // Text (preserve text-white on colored buttons/badges!)
  [/\btext-slate-100\b/g, 'text-foreground'],
  [/\btext-slate-200\b/g, 'text-foreground'],
  [/\btext-gray-900\b/g, 'text-foreground'],
  [/\btext-gray-800\b/g, 'text-foreground'],
  [/\btext-gray-700\b/g, 'text-foreground'],
  [/\btext-slate-900\b/g, 'text-foreground'],
  [/\btext-neutral-900\b/g, 'text-foreground'],
  [/\btext-slate-400\b/g, 'text-muted-foreground'],
  [/\btext-slate-500\b/g, 'text-muted-foreground'],
  [/\btext-neutral-400\b/g, 'text-muted-foreground'],
  [/\btext-gray-600\b/g, 'text-muted-foreground'],
  [/\btext-gray-500\b/g, 'text-muted-foreground'],
  [/\btext-gray-400\b/g, 'text-muted-foreground'],
  // Hover surfaces
  [/\bhover:bg-slate-800\b/g, 'hover:bg-accent'],
  [/\bhover:bg-slate-700\b/g, 'hover:bg-accent'],
  [/\bhover:bg-neutral-800\b/g, 'hover:bg-accent'],
  [/\bhover:bg-gray-100\b/g, 'hover:bg-accent'],
  [/\bhover:bg-gray-800\b/g, 'hover:bg-accent'],
  // Dark gradient backgrounds
  [/\bfrom-slate-950\b/g, 'from-background'],
  [/\bvia-slate-950\b/g, 'via-background'],
  [/\bto-slate-900\b/g, 'to-background'],
  [/\bfrom-neutral-950\b/g, 'from-background'],
  [/\bvia-neutral-950\b/g, 'via-background'],
  [/\bto-neutral-900\b/g, 'to-background'],
];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'admin' || entry.name === 'api' || entry.name === 'ui') continue;
      walk(full, out);
    } else if (entry.name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

const files = ROOTS.flatMap((r) => walk(r));
let changedFiles = 0;
let totalReplacements = 0;

for (const file of files) {
  const original = fs.readFileSync(file, 'utf8');
  let next = original;
  let fileReps = 0;
  for (const [re, rep] of RULES) {
    const matches = next.match(re);
    if (matches) {
      fileReps += matches.length;
      next = next.replace(re, rep);
    }
  }
  if (fileReps > 0) {
    changedFiles++;
    totalReplacements += fileReps;
    if (!DRY_RUN) fs.writeFileSync(file, next, 'utf8');
  }
}

console.log(
  `${DRY_RUN ? 'DRY RUN' : 'APPLIED'}: ${changedFiles}/${files.length} files updated, ${totalReplacements} class replacements.`
);
