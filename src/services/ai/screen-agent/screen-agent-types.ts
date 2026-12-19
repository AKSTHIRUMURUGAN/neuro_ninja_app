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
  | 'TYPE_TEXT'
  | 'TAP_XY'
  | 'SCROLL'
  | 'WAIT'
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
  x?: number;
  y?: number;
  direction?: 'up' | 'down';
  waitMs?: number;
  needsConfirm?: boolean;
  confirmLabel?: string;
}

export type ScreenAgentStatus =
  | 'idle'
  | 'running'
  | 'paused_confirm'
  | 'paused_captcha'
  | 'blocked_safety'
  | 'done'
  | 'aborted'
  | 'error';

export interface ScreenAgentState {
  status: ScreenAgentStatus;
  goal: string;
  step: number;
  maxSteps: number;
  currentThought: string;
  pendingAction?: ScreenAgentAction;
  errorMessage?: string;
}

export interface SafetyCheckResult {
  allowed: boolean;
  requiresUserConfirm: boolean;
  isCaptcha: boolean;
  reason?: string;
}
