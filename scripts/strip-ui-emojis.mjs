import fs from 'node:fs';
import path from 'node:path';

const DRY_RUN = process.argv.includes('--dry-run');
const ROOTS = [
  path.resolve(process.cwd(), 'neuro_ninja_web/neuro_ninja/app'),
  path.resolve(process.cwd(), 'neuro_ninja_web/neuro_ninja/components'),
];

// Never strip emojis from intentional emoji-picker / reaction / category selector data files
const SKIP_FILES = new Set([
  'MemberManagerModal.tsx',
  'CategoryManagerModal.tsx',
  'EmojiReactionBar.tsx',
]);

// Decorative emojis safe to strip from UI chrome strings/headings/buttons
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?/gu;

function shouldSkipLine(line) {
  return (
    /EMOJI|reaction|emoji:|icon:\s*['"]|label.*emoji|const\s+.*ICONS|const\s+.*EMOJIS/i.test(line) ||
    /^\s*['"][\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\s,]+['"],?\s*$/u.test(line)
  );
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'admin' || e.name === 'api') continue;
      walk(p, out);
    } else if (e.name.endsWith('.tsx') && !SKIP_FILES.has(e.name)) {
      out.push(p);
    }
  }
  return out;
}

const files = ROOTS.flatMap((r) => walk(r));
let changedFiles = 0;
let strippedCount = 0;

for (const file of files) {
  const original = fs.readFileSync(file, 'utf8');
  const lines = original.split(/\r?\n/);
  let fileStripped = 0;
  const eol = original.includes('\r\n') ? '\r\n' : '\n';

  const nextLines = lines.map((line) => {
    if (shouldSkipLine(line)) return line;
    const m = line.match(EMOJI_RE);
    if (!m) return line;
    // Only strip emojis inside JSX text / quoted UI labels that contain letters (avoid standalone data tokens)
    if (!/[A-Za-z]/.test(line.replace(EMOJI_RE, ''))) return line;
    fileStripped += m.length;
    return line
      .replace(/\s*[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?\s*/gu, (match, offset, str) => {
        const before = str[offset - 1];
        const after = str[offset + match.length];
        // Keep a single space if sandwiched between two word characters
        if (before && after && /[A-Za-z0-9]/.test(before) && /[A-Za-z0-9]/.test(after)) {
          return ' ';
        }
        return '';
      })
      .replace(/ {2,}/g, (sp, off) => (off === 0 ? sp : ' '));
  });

  if (fileStripped > 0) {
    changedFiles++;
    strippedCount += fileStripped;
    if (!DRY_RUN) {
      fs.writeFileSync(file, nextLines.join(eol), 'utf8');
    }
  }
}

console.log(
  `${DRY_RUN ? 'DRY RUN' : 'APPLIED'}: ${changedFiles}/${files.length} files cleaned, ${strippedCount} decorative emojis stripped.`
);
