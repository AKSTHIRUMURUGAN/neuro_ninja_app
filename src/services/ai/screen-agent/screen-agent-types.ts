export interface ScreenNode {
  id: number;
  pkg: string;
  className: string;
  text: string;
  desc: string;
  bounds: [number, number, number, number]; // [left, top, right, bottom]
  clickable: boolean;
  editable: boolean;
  isPassword: boolean;
}

export interface ScreenSnapshot {
  packageName: string;
  timestampMs: number;
  nodes: ScreenNode[];
}

export type ScreenAgentActionKind =
  | 'OPEN_APP'
  | 'CLICK_NODE'
  | 'CLICK_TEXT'
  | 'TYPE_TEXT'
  | 'TAP_XY'
  | 'LONG_PRESS_XY'
  | 'SCROLL'
  | 'WAIT'
  | 'WAIT_FOR'
  | 'BACK'
  | 'HOME'
  | 'DONE'
  | 'ASK_USER';

export interface ScreenAgentAction {
  thought: string;
  action: ScreenAgentActionKind;
  packageName?: string;
  nodeId?: number;
  text?: string;
  matchText?: string;
  matchPackage?: string;
  submit?: boolean;
  x?: number;
  y?: number;
  direction?: 'up' | 'down';
  waitMs?: number;
  timeoutMs?: number;
  durationMs?: number;
  needsConfirm?: boolean;
  confirmLabel?: string;
}

export type ScreenAgentStatus =
  | 'idle'
  | 'running'
  | 'asking_user'
  | 'paused_confirm'
  | 'paused_captcha'
  | 'blocked_safety'
  | 'needs_permission'
  | 'cannot_do'
  | 'done'
  | 'aborted'
  | 'error';

export interface ScreenAgentState {
  status: ScreenAgentStatus;
  goal: string;
  step: number;
  maxSteps: number;
  currentThought: string;
  question?: string;
  pendingAction?: ScreenAgentAction;
  errorMessage?: string;
}

export interface SafetyCheckResult {
  allowed: boolean;
  requiresUserConfirm: boolean;
  isCaptcha: boolean;
  reason?: string;
}
