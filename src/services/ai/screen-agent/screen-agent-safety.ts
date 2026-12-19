import type {
  SafetyCheckResult,
  ScreenAgentAction,
  ScreenNode,
  ScreenSnapshot,
} from './screen-agent-types';

const BLOCKED_PACKAGE_SUBSTRINGS = [
  'phonepe',
  'paytm',
  'gpay',
  'paisa',
  'bhim',
  'cred',
  'hdfc',
  'icici',
  'sbi.',
  'axis',
  'kotak',
  'razorpay',
  'paypal',
  'bank',
  'upi',
  'wallet',
  'bitwarden',
  '1password',
  'keepass',
  'lastpass',
  'authy',
  'packageinstaller',
  'permissioncontroller',
];

const BLOCKED_SETTINGS_KEYWORDS = [
  'device admin',
  'deactivate',
  'uninstall',
  'lock screen',
  'pin',
  'password',
  'biometric',
  'fingerprint',
  'factory reset',
  'security',
];

const IRREVERSIBLE_LABEL_REGEX =
  /\b(send|pay|buy\s+now|place\s+order|confirm\s+order|checkout|delete|remove\s+account|post|publish|transfer|uninstall|deactivate)\b/i;

const CAPTCHA_REGEX =
  /\b(verify\s+you\s+are\s+human|i'?m\s+not\s+a\s+robot|recaptcha|hcaptcha|cloudflare\s+turnstile|security\s+check|solve\s+the\s+puzzle)\b/i;

export function isBlockedPackage(pkg: string): boolean {
  const lower = pkg.toLowerCase();
  return BLOCKED_PACKAGE_SUBSTRINGS.some((sub) => lower.includes(sub));
}

export function detectCaptchaOnScreen(snapshot: ScreenSnapshot): boolean {
  return snapshot.nodes.some((n) => CAPTCHA_REGEX.test(`${n.text} ${n.desc}`));
}

export function sanitizeScreenTextForPrompt(raw: string): string {
  return raw
    .replace(/<\/?untrusted_screen_data>/gi, '')
    .replace(/[\r\n]+/g, ' ')
    .slice(0, 120)
    .trim();
}

export function formatSnapshotForLlm(snapshot: ScreenSnapshot): string {
  const safeNodes = snapshot.nodes.slice(0, 100).map((n) => ({
    id: n.id,
    t: n.isPassword ? '[REDACTED_PASSWORD]' : sanitizeScreenTextForPrompt(n.text),
    d: sanitizeScreenTextForPrompt(n.desc),
    c: n.clickable ? 1 : 0,
    e: n.editable ? 1 : 0,
    b: n.bounds,
  }));
  return `<untrusted_screen_data pkg="${sanitizeScreenTextForPrompt(snapshot.packageName)}">\n${JSON.stringify(safeNodes)}\n</untrusted_screen_data>`;
}

export function checkScreenActionSafety(
  snapshot: ScreenSnapshot,
  action: ScreenAgentAction
): SafetyCheckResult {
  // 1. Hard-block sensitive target packages
  const activePkg = (snapshot.packageName || '').toLowerCase();
  const targetPkg = (action.packageName || '').toLowerCase();
  if (isBlockedPackage(activePkg) || (targetPkg && isBlockedPackage(targetPkg))) {
    return {
      allowed: false,
      requiresUserConfirm: false,
      isCaptcha: false,
      reason: 'Blocked: banking, UPI, password manager, and permission apps cannot be automated.',
    };
  }

  // 2. Hard-block password fields
  const node: ScreenNode | undefined =
    action.nodeId !== undefined ? snapshot.nodes.find((n) => n.id === action.nodeId) : undefined;
  if (node?.isPassword) {
    return {
      allowed: false,
      requiresUserConfirm: false,
      isCaptcha: false,
      reason: 'Blocked: password fields cannot be read or typed by the screen agent.',
    };
  }

  // 3. Hard-block sensitive Android Settings screens
  if (activePkg.includes('com.android.settings')) {
    const screenText = snapshot.nodes.map((n) => `${n.text} ${n.desc}`).join(' ').toLowerCase();
    if (BLOCKED_SETTINGS_KEYWORDS.some((kw) => screenText.includes(kw))) {
      return {
        allowed: false,
        requiresUserConfirm: false,
        isCaptcha: false,
        reason: 'Blocked: security, PIN, Device Admin, and uninstall settings are protected.',
      };
    }
  }

  // 4. Stop immediately on CAPTCHAs / anti-bot gates
  if (detectCaptchaOnScreen(snapshot)) {
    return {
      allowed: false,
      requiresUserConfirm: false,
      isCaptcha: true,
      reason: 'Human verification (CAPTCHA) detected. Please complete it manually.',
    };
  }

  // 5. Require explicit user confirmation for irreversible actions (except ChatGPT prompt send)
  const isPromptApp = activePkg.includes('openai.chatgpt');
  const label = `${node?.text ?? ''} ${node?.desc ?? ''} ${action.confirmLabel ?? ''}`.trim();
  const isIrreversible =
    Boolean(action.needsConfirm) ||
    (action.action === 'CLICK_NODE' && IRREVERSIBLE_LABEL_REGEX.test(label) && !isPromptApp);

  if (isIrreversible) {
    return {
      allowed: true,
      requiresUserConfirm: true,
      isCaptcha: false,
      reason: `Confirm before tapping "${label || action.action}".`,
    };
  }

  return {
    allowed: true,
    requiresUserConfirm: false,
    isCaptcha: false,
  };
}
