import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const THEME_TS = path.join(ROOT, 'src/constants/theme.ts');
const OUT_CSS = path.join(ROOT, 'neuro_ninja_web/neuro_ninja/app/cozy-themes.css');
const OUT_TS = path.join(ROOT, 'neuro_ninja_web/neuro_ninja/lib/cozy-theme-presets.ts');

const src = fs.readFileSync(THEME_TS, 'utf8');
const startIdx = src.indexOf('export const THEME_PRESETS');
if (startIdx === -1) throw new Error('THEME_PRESETS not found');

const body = src.slice(startIdx);
const presets = [];

// Match each top-level preset block (2-space indented id: { ... },)
const re = /\n  ([a-z0-9_]+): \{\n([\s\S]*?)\n  \},/g;
let m;
while ((m = re.exec(body)) !== null) {
  const id = m[1];
  const block = m[2];
  const pick = (key) => {
    const km = block.match(new RegExp(`\\b${key}:\\s*'([^']+)'`));
    return km ? km[1] : null;
  };
  const name = pick('name');
  const bg = pick('bg');
  const primary = pick('primary');
  if (!name || !bg || !primary) continue;

  const isDark = pick('statusBarStyle') === 'light' || block.includes('isDark: true');
  const bgAlt = pick('bgAlt') ?? bg;
  const surface = pick('surface') ?? bgAlt;
  const card = pick('card') ?? surface;
  const cardBorder = pick('cardBorder') ?? (isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)');
  const primaryText = pick('primaryText') ?? (isDark ? '#070A11' : '#FFFFFF');
  const primarySoft = pick('primarySoft') ?? (isDark ? 'rgba(52,211,153,0.16)' : 'rgba(46,125,91,0.12)');
  const primaryGlow = pick('primaryGlow') ?? primarySoft;
  const accent = pick('accent') ?? primary;
  const textPrimary = pick('textPrimary') ?? (isDark ? '#F8FAFC' : '#0F172A');
  const textSecondary = pick('textSecondary') ?? (isDark ? '#94A3B8' : '#475569');
  const danger = pick('danger') ?? '#EF4444';
  const warning = pick('warning') ?? '#F59E0B';
  const info = pick('info') ?? '#38BDF8';
  const tagline = pick('tagline') ?? '';

  presets.push({
    id,
    name,
    tagline,
    isDark,
    bg,
    bgAlt,
    surface,
    card,
    cardBorder,
    primary,
    primaryText,
    primarySoft,
    primaryGlow,
    accent,
    textPrimary,
    textSecondary,
    danger,
    warning,
    info,
  });
}

if (presets.length === 0) throw new Error('No presets parsed!');

const cssLines = [
  '/* AUTO-GENERATED from mobile src/constants/theme.ts via scripts/sync-themes-to-web.mjs */',
  '/* Do not edit manually — re-run `node scripts/sync-themes-to-web.mjs` after changing mobile themes. */',
  '',
];

for (const p of presets) {
  const glassBg = p.isDark
    ? `color-mix(in srgb, ${p.card} 78%, transparent)`
    : `color-mix(in srgb, ${p.card} 82%, transparent)`;
  const glassBorder = p.isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.85)';

  cssLines.push(`html[data-cozy-theme="${p.id}"],`);
  cssLines.push(`html.dark[data-cozy-theme="${p.id}"],`);
  cssLines.push(`:root[data-cozy-theme="${p.id}"] {`);
  cssLines.push(`  --background: ${p.bg};`);
  cssLines.push(`  --foreground: ${p.textPrimary};`);
  cssLines.push(`  --card: ${p.card};`);
  cssLines.push(`  --card-foreground: ${p.textPrimary};`);
  cssLines.push(`  --popover: ${p.surface};`);
  cssLines.push(`  --popover-foreground: ${p.textPrimary};`);
  cssLines.push(`  --primary: ${p.primary};`);
  cssLines.push(`  --primary-foreground: ${p.primaryText};`);
  cssLines.push(`  --secondary: ${p.bgAlt};`);
  cssLines.push(`  --secondary-foreground: ${p.textPrimary};`);
  cssLines.push(`  --muted: ${p.bgAlt};`);
  cssLines.push(`  --muted-foreground: ${p.textSecondary};`);
  cssLines.push(`  --accent: ${p.primarySoft};`);
  cssLines.push(`  --accent-foreground: ${p.textPrimary};`);
  cssLines.push(`  --destructive: ${p.danger};`);
  cssLines.push(`  --border: ${p.cardBorder};`);
  cssLines.push(`  --input: ${p.cardBorder};`);
  cssLines.push(`  --ring: ${p.primary};`);
  cssLines.push(`  --cozy-glass: ${glassBg};`);
  cssLines.push(`  --cozy-glass-border: ${glassBorder};`);
  cssLines.push(`  --cozy-glow: ${p.primaryGlow};`);
  cssLines.push(`  --chart-1: ${p.primary};`);
  cssLines.push(`  --chart-2: ${p.info};`);
  cssLines.push(`  --chart-3: ${p.warning};`);
  cssLines.push(`  --chart-4: ${p.accent};`);
  cssLines.push(`  --chart-5: ${p.danger};`);
  cssLines.push(`  --sidebar: ${p.bgAlt};`);
  cssLines.push(`  --sidebar-foreground: ${p.textPrimary};`);
  cssLines.push(`  --sidebar-primary: ${p.primary};`);
  cssLines.push(`  --sidebar-primary-foreground: ${p.primaryText};`);
  cssLines.push(`  --sidebar-accent: ${p.primarySoft};`);
  cssLines.push(`  --sidebar-accent-foreground: ${p.textPrimary};`);
  cssLines.push(`  --sidebar-border: ${p.cardBorder};`);
  cssLines.push(`  --sidebar-ring: ${p.primary};`);
  cssLines.push('}');
  cssLines.push('');
}

fs.writeFileSync(OUT_CSS, cssLines.join('\n'), 'utf8');

const tsLines = [
  '/* AUTO-GENERATED from mobile src/constants/theme.ts via scripts/sync-themes-to-web.mjs */',
  '',
  'export interface CozyWebThemePreset {',
  '  id: string;',
  '  name: string;',
  '  tagline: string;',
  '  isDark: boolean;',
  '  bg: string;',
  '  primary: string;',
  '  accent: string;',
  '}',
  '',
  'export const COZY_WEB_THEME_PRESETS: CozyWebThemePreset[] = [',
];

for (const p of presets) {
  tsLines.push(
    `  { id: ${JSON.stringify(p.id)}, name: ${JSON.stringify(p.name)}, tagline: ${JSON.stringify(p.tagline)}, isDark: ${p.isDark}, bg: ${JSON.stringify(p.bg)}, primary: ${JSON.stringify(p.primary)}, accent: ${JSON.stringify(p.accent)} },`
  );
}
tsLines.push('];');
tsLines.push('');
tsLines.push('export const DARK_THEME_IDS = new Set<string>(');
tsLines.push(
  `  COZY_WEB_THEME_PRESETS.filter((p) => p.isDark).map((p) => p.id)`
);
tsLines.push(');');
tsLines.push('');
tsLines.push(`export const DEFAULT_COZY_THEME_ID = 'cozy_clay_ninja';`);
tsLines.push('');

fs.writeFileSync(OUT_TS, tsLines.join('\n'), 'utf8');
console.log(`SYNCED ${presets.length} exact mobile themes -> app/cozy-themes.css & lib/cozy-theme-presets.ts`);
console.log(presets.map((p) => `  - ${p.id} (${p.name}, ${p.isDark ? 'dark' : 'light'})`).join('\n'));
