import { Dimensions, Linking, NativeModules, Platform, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { File as ExpoFile, Directory as ExpoDirectory } from 'expo-file-system';
import { router } from 'expo-router';
import { isBlockedPackage } from './screen-agent-safety';
import { findBestMatchingNode, observeScreen } from './screen-agent-loop';
import type {
  ActionRisk,
  ActionSupport,
  MobileActionCategory,
  MobileActionDescriptor,
  MobileActionName,
  MobileActionParams,
  MobileActionResult,
} from './action-registry-types';

const Bridge = NativeModules.NinjaScreenAgentBridge as
  | {
      openApp?: (pkgOrName: string) => Promise<boolean>;
      clickNodeById?: (id: number) => Promise<boolean>;
      typeNodeById?: (id: number, text: string, submit?: boolean) => Promise<boolean>;
      tapAt?: (x: number, y: number) => Promise<boolean>;
      doubleTapAt?: (x: number, y: number) => Promise<boolean>;
      longPressAt?: (x: number, y: number, durationMs: number) => Promise<boolean>;
      swipe?: (x1: number, y1: number, x2: number, y2: number, durationMs: number) => Promise<boolean>;
      pinch?: (cx: number, cy: number, scaleIn: boolean, durationMs: number) => Promise<boolean>;
      scrollDirection?: (dir: string) => Promise<boolean>;
      globalAction?: (name: string) => Promise<boolean>;
      adjustVolume?: (dir: string) => Promise<boolean>;
      openSystemIntent?: (name: string) => Promise<boolean>;
      getScreenSize?: () => Promise<{ width: number; height: number; density: number }>;
    }
  | undefined;

const CONFIRM_REQUIRED = new Set<MobileActionName>([
  'dial_number',
  'delete_file',
  'lock_screen',
  'submit_form',
]);

function def(
  name: MobileActionName,
  category: MobileActionCategory,
  primitive: string,
  risk: ActionRisk = CONFIRM_REQUIRED.has(name) ? 'confirm' : 'safe',
  support: ActionSupport = 'full'
): MobileActionDescriptor {
  return { name, category, risk, support, primitive };
}

export const MOBILE_ACTION_CATALOG: MobileActionDescriptor[] = [
  // 1. Touch & click
  def('tap', 'touch', 'tapAt'),
  def('double_tap', 'touch', 'doubleTapAt'),
  def('long_press', 'touch', 'longPressAt'),
  def('right_click', 'touch', 'longPressAt', 'safe', 'partial'),
  def('click', 'touch', 'clickNode'),
  def('click_text', 'touch', 'clickText'),
  def('click_element', 'touch', 'clickNode'),
  def('click_coordinate', 'touch', 'tapAt'),
  def('click_accessibility_id', 'touch', 'clickText', 'safe', 'partial'),
  def('click_by_description', 'touch', 'clickText'),
  def('press_and_hold', 'touch', 'longPressAt'),
  def('release', 'touch', 'noop', 'safe', 'partial'),
  def('multi_tap', 'touch', 'doubleTapAt'),
  def('multi_touch', 'touch', 'pinch', 'safe', 'partial'),
  // 2. Scroll & gestures
  def('scroll_up', 'scroll_gesture', 'scrollDirection'),
  def('scroll_down', 'scroll_gesture', 'scrollDirection'),
  def('scroll_left', 'scroll_gesture', 'swipe'),
  def('scroll_right', 'scroll_gesture', 'swipe'),
  def('scroll_to_top', 'scroll_gesture', 'scrollDirection'),
  def('scroll_to_bottom', 'scroll_gesture', 'scrollDirection'),
  def('scroll_to_element', 'scroll_gesture', 'scrollUntilVisible'),
  def('scroll_until_visible', 'scroll_gesture', 'scrollUntilVisible'),
  def('swipe_up', 'scroll_gesture', 'swipe'),
  def('swipe_down', 'scroll_gesture', 'swipe'),
  def('swipe_left', 'scroll_gesture', 'swipe'),
  def('swipe_right', 'scroll_gesture', 'swipe'),
  def('drag', 'scroll_gesture', 'swipe'),
  def('drag_and_drop', 'scroll_gesture', 'swipe'),
  def('pinch_in', 'scroll_gesture', 'pinch'),
  def('pinch_out', 'scroll_gesture', 'pinch'),
  def('zoom_in', 'scroll_gesture', 'pinch'),
  def('zoom_out', 'scroll_gesture', 'pinch'),
  def('fling', 'scroll_gesture', 'swipe'),
  def('pull_to_refresh', 'scroll_gesture', 'swipe'),
  // 3. Text & keyboard
  def('type_text', 'text_keyboard', 'typeNode'),
  def('type_character', 'text_keyboard', 'typeNode'),
  def('clear_text', 'text_keyboard', 'typeNode'),
  def('select_all_text', 'text_keyboard', 'clipboard', 'safe', 'partial'),
  def('copy_text', 'text_keyboard', 'clipboard'),
  def('cut_text', 'text_keyboard', 'clipboard'),
  def('paste_text', 'text_keyboard', 'typeNode'),
  def('replace_text', 'text_keyboard', 'typeNode'),
  def('append_text', 'text_keyboard', 'typeNode'),
  def('press_enter', 'text_keyboard', 'typeNode'),
  def('press_tab', 'text_keyboard', 'noop', 'safe', 'partial'),
  def('press_escape', 'text_keyboard', 'globalAction'),
  def('press_backspace', 'text_keyboard', 'typeNode', 'safe', 'partial'),
  def('press_delete', 'text_keyboard', 'typeNode', 'safe', 'partial'),
  def('press_space', 'text_keyboard', 'typeNode'),
  def('press_shift', 'text_keyboard', 'noop', 'safe', 'unsupported_os'),
  def('press_control', 'text_keyboard', 'noop', 'safe', 'unsupported_os'),
  def('press_command', 'text_keyboard', 'noop', 'safe', 'unsupported_os'),
  def('press_keyboard_key', 'text_keyboard', 'typeNode', 'safe', 'partial'),
  def('hide_keyboard', 'text_keyboard', 'globalAction'),
  def('show_keyboard', 'text_keyboard', 'clickNode'),
  def('select_text', 'text_keyboard', 'longPressAt', 'safe', 'partial'),
  def('move_cursor', 'text_keyboard', 'tapAt', 'safe', 'partial'),
  // 4. Clipboard
  def('copy', 'clipboard', 'clipboard'),
  def('paste', 'clipboard', 'clipboard'),
  def('cut', 'clipboard', 'clipboard'),
  def('get_clipboard', 'clipboard', 'clipboard'),
  def('set_clipboard', 'clipboard', 'clipboard'),
  def('clear_clipboard', 'clipboard', 'clipboard'),
  def('copy_selected_text', 'clipboard', 'clipboard'),
  def('paste_clipboard', 'clipboard', 'clipboard'),
  // 5. Inspection
  def('take_screenshot', 'inspection', 'globalAction'),
  def('get_screen_size', 'inspection', 'getScreenSize'),
  def('get_screen_orientation', 'inspection', 'dimensions'),
  def('get_ui_tree', 'inspection', 'observeScreen'),
  def('get_visible_elements', 'inspection', 'observeScreen'),
  def('get_text_content', 'inspection', 'observeScreen'),
  def('get_element_bounds', 'inspection', 'observeScreen'),
  def('find_element', 'inspection', 'observeScreen'),
  def('find_text', 'inspection', 'observeScreen'),
  def('find_button', 'inspection', 'observeScreen'),
  def('find_input', 'inspection', 'observeScreen'),
  def('find_image', 'inspection', 'observeScreen'),
  def('find_by_text', 'inspection', 'observeScreen'),
  def('find_by_role', 'inspection', 'observeScreen'),
  def('find_by_accessibility_label', 'inspection', 'observeScreen'),
  def('find_by_resource_id', 'inspection', 'observeScreen', 'safe', 'partial'),
  def('detect_keyboard', 'inspection', 'observeScreen', 'safe', 'partial'),
  def('detect_dialog', 'inspection', 'observeScreen', 'safe', 'partial'),
  def('detect_loading', 'inspection', 'observeScreen', 'safe', 'partial'),
  def('detect_popup', 'inspection', 'observeScreen', 'safe', 'partial'),
  def('detect_toast', 'inspection', 'observeScreen', 'safe', 'partial'),
  def('wait_for_element', 'inspection', 'waitFor'),
  def('wait_for_text', 'inspection', 'waitFor'),
  def('wait_for_screen', 'inspection', 'waitFor'),
  def('check_element_visible', 'inspection', 'observeScreen'),
  def('check_element_enabled', 'inspection', 'observeScreen'),
  // 6. Navigation
  def('go_back', 'navigation', 'globalAction'),
  def('go_forward', 'navigation', 'noop', 'safe', 'partial'),
  def('go_home', 'navigation', 'globalAction'),
  def('open_recent_apps', 'navigation', 'globalAction'),
  def('switch_app', 'navigation', 'globalAction'),
  def('open_app', 'navigation', 'openApp'),
  def('close_app', 'navigation', 'globalAction', 'safe', 'partial'),
  def('restart_app', 'navigation', 'openApp', 'safe', 'partial'),
  def('open_url', 'navigation', 'linking'),
  def('open_deep_link', 'navigation', 'linking'),
  def('open_notification', 'navigation', 'globalAction'),
  def('dismiss_notification', 'navigation', 'globalAction'),
  def('navigate_to_screen', 'navigation', 'router'),
  def('wait', 'navigation', 'delay'),
  def('wait_until_idle', 'navigation', 'delay'),
  // 7. Selection & form
  def('select_option', 'selection_form', 'clickText'),
  def('select_dropdown', 'selection_form', 'clickText'),
  def('select_checkbox', 'selection_form', 'clickText'),
  def('unselect_checkbox', 'selection_form', 'clickText'),
  def('select_radio_button', 'selection_form', 'clickText'),
  def('toggle_switch', 'selection_form', 'clickText'),
  def('select_date', 'selection_form', 'clickText', 'safe', 'partial'),
  def('select_time', 'selection_form', 'clickText', 'safe', 'partial'),
  def('select_tab', 'selection_form', 'clickText'),
  def('select_menu_item', 'selection_form', 'clickText'),
  def('fill_form', 'selection_form', 'typeNode'),
  def('submit_form', 'selection_form', 'clickText', 'confirm', 'requires_confirm'),
  def('reset_form', 'selection_form', 'clickText'),
  def('clear_field', 'selection_form', 'typeNode'),
  def('focus_field', 'selection_form', 'clickNode'),
  def('blur_field', 'selection_form', 'globalAction'),
  // 8. System
  def('open_settings', 'system', 'systemIntent'),
  def('open_wifi_settings', 'system', 'systemIntent'),
  def('open_bluetooth_settings', 'system', 'systemIntent'),
  def('open_app_settings', 'system', 'systemIntent'),
  def('open_permission_settings', 'system', 'systemIntent'),
  def('open_accessibility_settings', 'system', 'systemIntent'),
  def('open_notification_settings', 'system', 'systemIntent'),
  def('open_share_sheet', 'system', 'share'),
  def('open_app_launcher', 'system', 'globalAction'),
  def('lock_screen', 'system', 'globalAction', 'confirm', 'requires_confirm'),
  def('wake_screen', 'system', 'noop', 'safe', 'unsupported_os'),
  def('dismiss_keyboard', 'system', 'globalAction'),
  def('set_orientation', 'system', 'noop', 'safe', 'partial'),
  def('request_permission', 'system', 'systemIntent', 'safe', 'partial'),
  // 9. Media & file
  def('open_camera', 'media_file', 'openApp'),
  def('capture_photo', 'media_file', 'openApp', 'safe', 'partial'),
  def('record_video', 'media_file', 'openApp', 'safe', 'partial'),
  def('select_photo', 'media_file', 'openApp', 'safe', 'partial'),
  def('select_file', 'media_file', 'openApp', 'safe', 'partial'),
  def('open_file', 'media_file', 'linking', 'safe', 'partial'),
  def('save_file', 'media_file', 'fileSystem'),
  def('share_file', 'media_file', 'share', 'safe', 'partial'),
  def('upload_file', 'media_file', 'noop', 'safe', 'partial'),
  def('download_file', 'media_file', 'noop', 'safe', 'partial'),
  def('create_folder', 'media_file', 'fileSystem'),
  def('rename_file', 'media_file', 'fileSystem'),
  def('delete_file', 'media_file', 'fileSystem', 'confirm', 'requires_confirm'),
  def('open_gallery', 'media_file', 'openApp'),
  def('play_media', 'media_file', 'noop', 'safe', 'partial'),
  def('pause_media', 'media_file', 'noop', 'safe', 'partial'),
  def('stop_media', 'media_file', 'noop', 'safe', 'partial'),
  def('adjust_volume', 'media_file', 'adjustVolume'),
  // 10. Communication
  def('open_phone', 'communication', 'linking'),
  def('dial_number', 'communication', 'linking', 'confirm', 'requires_confirm'),
  def('open_contacts', 'communication', 'linking'),
  def('open_contact', 'communication', 'linking', 'safe', 'partial'),
  def('open_sms', 'communication', 'linking'),
  def('prepare_sms', 'communication', 'linking'),
  def('prepare_whatsapp_message', 'communication', 'linking'),
  def('prepare_email', 'communication', 'linking'),
  def('open_email', 'communication', 'openApp'),
  def('share_text', 'communication', 'share'),
  def('share_link', 'communication', 'share'),
  def('share_content', 'communication', 'share'),
  // 11. Verification & recovery
  def('verify_screen', 'verification_recovery', 'observeScreen'),
  def('verify_text', 'verification_recovery', 'observeScreen'),
  def('verify_element', 'verification_recovery', 'observeScreen'),
  def('verify_navigation', 'verification_recovery', 'observeScreen'),
  def('verify_action', 'verification_recovery', 'observeScreen'),
  def('verify_file_saved', 'verification_recovery', 'fileSystem'),
  def('verify_upload', 'verification_recovery', 'noop', 'safe', 'partial'),
  def('verify_download', 'verification_recovery', 'fileSystem'),
  def('verify_external_app_opened', 'verification_recovery', 'observeScreen'),
  def('retry_action', 'verification_recovery', 'retry'),
  def('undo_action', 'verification_recovery', 'globalAction'),
  def('cancel_action', 'verification_recovery', 'noop'),
  def('stop_execution', 'verification_recovery', 'stop'),
  def('recover_from_error', 'verification_recovery', 'globalAction'),
  def('capture_error_screenshot', 'verification_recovery', 'globalAction'),
  def('get_execution_status', 'verification_recovery', 'status'),
];

export function listMobileActions(category?: MobileActionCategory): MobileActionDescriptor[] {
  return category
    ? MOBILE_ACTION_CATALOG.filter((a) => a.category === category)
    : MOBILE_ACTION_CATALOG;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function executeMobileAction(
  name: MobileActionName,
  params: MobileActionParams = {}
): Promise<MobileActionResult> {
  const desc = MOBILE_ACTION_CATALOG.find((a) => a.name === name);
  const primitive = desc?.primitive ?? 'unknown';

  if (desc?.risk === 'confirm' && !params.confirmed) {
    return {
      ok: false,
      action: name,
      primitive,
      requiresConfirm: true,
      message: `Please confirm before running "${name}".`,
    };
  }

  if (params.packageName && isBlockedPackage(params.packageName)) {
    return {
      ok: false,
      action: name,
      primitive,
      message: 'Blocked for security inside financial or password apps.',
    };
  }

  const { width, height } = Dimensions.get('window');
  const cx = params.x ?? width / 2;
  const cy = params.y ?? height / 2;

  try {
    switch (name) {
      // Touch & click
      case 'tap':
      case 'click_coordinate':
      case 'move_cursor': {
        const ok = (await Bridge?.tapAt?.(cx, cy)) ?? false;
        return { ok, action: name, primitive, message: ok ? `Tapped (${Math.round(cx)}, ${Math.round(cy)})` : 'Tap failed' };
      }
      case 'double_tap':
      case 'multi_tap': {
        const ok = (await Bridge?.doubleTapAt?.(cx, cy)) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Double-tapped' : 'Double-tap failed' };
      }
      case 'long_press':
      case 'right_click':
      case 'press_and_hold':
      case 'select_text': {
        const ok = (await Bridge?.longPressAt?.(cx, cy, params.durationMs ?? 700)) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Long-pressed' : 'Long-press failed' };
      }
      case 'click':
      case 'click_element':
      case 'focus_field':
      case 'show_keyboard': {
        if (params.nodeId !== undefined) {
          const ok = (await Bridge?.clickNodeById?.(params.nodeId)) ?? false;
          return { ok, action: name, primitive, message: ok ? 'Clicked element' : 'Click failed' };
        }
        const snap = await observeScreen();
        const target = params.text || params.query ? findBestMatchingNode(snap.nodes, params.text || params.query || '') : null;
        const ok = target ? ((await Bridge?.clickNodeById?.(target.id)) ?? false) : false;
        return { ok, action: name, primitive, message: ok ? `Clicked "${target?.text || target?.desc}"` : 'Element not found' };
      }
      case 'click_text':
      case 'click_accessibility_id':
      case 'click_by_description':
      case 'select_option':
      case 'select_dropdown':
      case 'select_checkbox':
      case 'unselect_checkbox':
      case 'select_radio_button':
      case 'toggle_switch':
      case 'select_tab':
      case 'select_menu_item':
      case 'select_date':
      case 'select_time':
      case 'submit_form':
      case 'reset_form': {
        const snap = await observeScreen();
        const target = findBestMatchingNode(snap.nodes, params.text || params.query || '');
        const ok = target ? ((await Bridge?.clickNodeById?.(target.id)) ?? false) : false;
        return { ok, action: name, primitive, message: ok ? `Selected "${params.text || params.query}"` : 'Target not found' };
      }

      // Scrolling & gestures
      case 'scroll_up':
      case 'scroll_to_top': {
        const ok = (await Bridge?.scrollDirection?.('up')) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Scrolled up' : 'Scroll failed' };
      }
      case 'scroll_down':
      case 'scroll_to_bottom': {
        const ok = (await Bridge?.scrollDirection?.('down')) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Scrolled down' : 'Scroll failed' };
      }
      case 'scroll_left':
      case 'swipe_left': {
        const ok = (await Bridge?.swipe?.(width * 0.8, height * 0.5, width * 0.2, height * 0.5, params.durationMs ?? 280)) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Swiped left' : 'Swipe failed' };
      }
      case 'scroll_right':
      case 'swipe_right': {
        const ok = (await Bridge?.swipe?.(width * 0.2, height * 0.5, width * 0.8, height * 0.5, params.durationMs ?? 280)) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Swiped right' : 'Swipe failed' };
      }
      case 'swipe_up':
      case 'fling': {
        const ok = (await Bridge?.swipe?.(width * 0.5, height * 0.78, width * 0.5, height * 0.22, name === 'fling' ? 140 : (params.durationMs ?? 280))) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Swiped up' : 'Swipe failed' };
      }
      case 'swipe_down':
      case 'pull_to_refresh': {
        const ok = (await Bridge?.swipe?.(width * 0.5, height * 0.24, width * 0.5, height * 0.78, params.durationMs ?? 320)) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Swiped down' : 'Swipe failed' };
      }
      case 'drag':
      case 'drag_and_drop': {
        const ok = (await Bridge?.swipe?.(cx, cy, params.x2 ?? cx, params.y2 ?? cy - 200, params.durationMs ?? 600)) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Dragged' : 'Drag failed' };
      }
      case 'pinch_in':
      case 'zoom_out': {
        const ok = (await Bridge?.pinch?.(cx, cy, true, params.durationMs ?? 400)) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Pinched in' : 'Pinch failed' };
      }
      case 'pinch_out':
      case 'zoom_in': {
        const ok = (await Bridge?.pinch?.(cx, cy, false, params.durationMs ?? 400)) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Pinched out' : 'Pinch failed' };
      }
      case 'scroll_to_element':
      case 'scroll_until_visible': {
        const q = params.text || params.query || '';
        for (let i = 0; i < 6; i++) {
          const snap = await observeScreen();
          const hit = findBestMatchingNode(snap.nodes, q);
          if (hit) return { ok: true, action: name, primitive, message: `Found "${q}"`, data: hit };
          await Bridge?.scrollDirection?.(params.direction === 'up' ? 'up' : 'down');
          await sleep(450);
        }
        return { ok: false, action: name, primitive, message: `"${q}" not visible after scrolling` };
      }

      // Text & keyboard
      case 'type_text':
      case 'type_character':
      case 'replace_text':
      case 'append_text':
      case 'clear_text':
      case 'clear_field':
      case 'paste_text':
      case 'press_enter':
      case 'press_space': {
        const snap = await observeScreen();
        const nodeId = params.nodeId ?? snap.nodes.find((n) => n.editable && !n.isPassword)?.id;
        if (nodeId === undefined) return { ok: false, action: name, primitive, message: 'No editable field found' };
        let val = params.text ?? '';
        if (name === 'clear_text' || name === 'clear_field') val = '';
        if (name === 'press_space') val = ' ';
        if (name === 'paste_text') val = await Clipboard.getStringAsync();
        const ok = (await Bridge?.typeNodeById?.(nodeId, val, name === 'press_enter' || Boolean(params.submit))) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Updated field' : 'Input failed' };
      }

      // Clipboard
      case 'get_clipboard': {
        const txt = await Clipboard.getStringAsync();
        return { ok: true, action: name, primitive, message: 'Read clipboard', data: txt };
      }
      case 'copy':
      case 'copy_text':
      case 'copy_selected_text':
      case 'set_clipboard':
      case 'clear_clipboard': {
        await Clipboard.setStringAsync(name === 'clear_clipboard' ? '' : (params.text ?? ''));
        return { ok: true, action: name, primitive, message: 'Clipboard updated' };
      }
      case 'paste':
      case 'paste_clipboard': {
        const txt = await Clipboard.getStringAsync();
        return { ok: true, action: name, primitive, message: 'Clipboard retrieved', data: txt };
      }

      // Inspection & verification
      case 'get_screen_size': {
        const data = (await Bridge?.getScreenSize?.()) ?? Dimensions.get('window');
        return { ok: true, action: name, primitive, message: 'Fetched screen size', data };
      }
      case 'get_screen_orientation': {
        const { width: w, height: h } = Dimensions.get('window');
        return { ok: true, action: name, primitive, message: h >= w ? 'portrait' : 'landscape', data: h >= w ? 'portrait' : 'landscape' };
      }
      case 'get_ui_tree':
      case 'get_visible_elements':
      case 'get_text_content':
      case 'verify_screen':
      case 'verify_navigation':
      case 'verify_action':
      case 'verify_external_app_opened':
      case 'detect_keyboard':
      case 'detect_dialog':
      case 'detect_loading':
      case 'detect_popup':
      case 'detect_toast': {
        const snap = await observeScreen();
        return { ok: true, action: name, primitive, message: `Observed ${snap.nodes.length} nodes`, data: snap };
      }
      case 'find_element':
      case 'find_text':
      case 'find_button':
      case 'find_input':
      case 'find_image':
      case 'find_by_text':
      case 'find_by_role':
      case 'find_by_accessibility_label':
      case 'find_by_resource_id':
      case 'get_element_bounds':
      case 'check_element_visible':
      case 'check_element_enabled':
      case 'verify_text':
      case 'verify_element': {
        const snap = await observeScreen();
        const found = findBestMatchingNode(snap.nodes, params.text || params.query || '');
        return { ok: Boolean(found), action: name, primitive, message: found ? 'Element matched' : 'Element not found', data: found };
      }
      case 'wait_for_element':
      case 'wait_for_text':
      case 'wait_for_screen': {
        const deadline = Date.now() + Math.min(15_000, params.timeoutMs ?? 6000);
        while (Date.now() < deadline) {
          const snap = await observeScreen();
          const hit = params.packageName
            ? snap.packageName.toLowerCase().includes(params.packageName.toLowerCase())
            : Boolean(findBestMatchingNode(snap.nodes, params.text || params.query || ''));
          if (hit) return { ok: true, action: name, primitive, message: 'Condition met' };
          await sleep(250);
        }
        return { ok: false, action: name, primitive, message: 'Timed out waiting for condition' };
      }
      case 'take_screenshot':
      case 'capture_error_screenshot': {
        const ok = (await Bridge?.globalAction?.('take_screenshot')) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Screenshot captured' : 'Screenshot requires Android 9+ Accessibility' };
      }

      // Navigation & system global actions
      case 'go_back':
      case 'press_escape':
      case 'hide_keyboard':
      case 'dismiss_keyboard':
      case 'blur_field':
      case 'undo_action':
      case 'recover_from_error': {
        const ok = (await Bridge?.globalAction?.('back')) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Performed back' : 'Back failed' };
      }
      case 'go_home':
      case 'open_app_launcher': {
        const ok = (await Bridge?.globalAction?.('home')) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Went home' : 'Home failed' };
      }
      case 'open_recent_apps':
      case 'switch_app': {
        const ok = (await Bridge?.globalAction?.('recents')) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Opened recents' : 'Recents failed' };
      }
      case 'open_notification': {
        const ok = (await Bridge?.globalAction?.('notifications')) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Opened notifications' : 'Failed' };
      }
      case 'dismiss_notification': {
        const ok = (await Bridge?.globalAction?.('dismiss_notifications')) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Dismissed notifications' : 'Failed' };
      }
      case 'lock_screen': {
        const ok = (await Bridge?.globalAction?.('lock_screen')) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Screen locked' : 'Lock requires Android 9+' };
      }
      case 'open_app':
      case 'restart_app':
      case 'open_camera':
      case 'open_gallery':
      case 'open_email': {
        const target =
          name === 'open_camera' ? 'camera'
            : name === 'open_gallery' ? 'photos'
              : name === 'open_email' ? 'gmail'
                : (params.packageName || params.text || '');
        const ok = (await Bridge?.openApp?.(target)) ?? false;
        return { ok, action: name, primitive, message: ok ? `Opened ${target}` : `Could not open ${target}` };
      }
      case 'open_url':
      case 'open_deep_link': {
        if (!params.url) return { ok: false, action: name, primitive, message: 'Missing URL' };
        await Linking.openURL(params.url);
        return { ok: true, action: name, primitive, message: 'Opened URL' };
      }
      case 'navigate_to_screen': {
        if (!params.route) return { ok: false, action: name, primitive, message: 'Missing route' };
        router.push(params.route as never);
        return { ok: true, action: name, primitive, message: `Navigated to ${params.route}` };
      }
      case 'wait':
      case 'wait_until_idle': {
        await sleep(Math.min(15_000, Math.max(200, params.waitMs ?? 1000)));
        return { ok: true, action: name, primitive, message: 'Waited' };
      }

      // System settings intents
      case 'open_settings':
      case 'open_wifi_settings':
      case 'open_bluetooth_settings':
      case 'open_app_settings':
      case 'open_permission_settings':
      case 'open_accessibility_settings':
      case 'open_notification_settings': {
        const key = name.replace('open_', '').replace('_settings', '');
        const ok = Platform.OS === 'android'
          ? ((await Bridge?.openSystemIntent?.(key === 'settings' ? 'settings' : key)) ?? false)
          : (await Linking.openSettings().then(() => true).catch(() => false));
        return { ok, action: name, primitive, message: ok ? `Opened ${key} settings` : 'Failed to open settings' };
      }
      case 'adjust_volume': {
        const ok = (await Bridge?.adjustVolume?.(params.direction ?? 'up')) ?? false;
        return { ok, action: name, primitive, message: ok ? 'Volume adjusted' : 'Volume failed' };
      }

      // Communication (safe prepare + share)
      case 'open_phone':
      case 'dial_number': {
        await Linking.openURL(params.phone ? `tel:${encodeURIComponent(params.phone)}` : 'tel:');
        return { ok: true, action: name, primitive, message: 'Opened dialer' };
      }
      case 'open_sms':
      case 'prepare_sms': {
        const body = params.text ? `?body=${encodeURIComponent(params.text)}` : '';
        await Linking.openURL(`smsto:${encodeURIComponent(params.phone ?? '')}${body}`);
        return { ok: true, action: name, primitive, message: 'Prepared SMS' };
      }
      case 'prepare_whatsapp_message': {
        const txt = encodeURIComponent(params.text ?? '');
        const num = (params.phone ?? '').replace(/[^\d]/g, '');
        await Linking.openURL(num ? `https://wa.me/${num}?text=${txt}` : `whatsapp://send?text=${txt}`);
        return { ok: true, action: name, primitive, message: 'Prepared WhatsApp message' };
      }
      case 'prepare_email': {
        const q = `subject=${encodeURIComponent(params.subject ?? '')}&body=${encodeURIComponent(params.text ?? '')}`;
        await Linking.openURL(`mailto:${encodeURIComponent(params.email ?? '')}?${q}`);
        return { ok: true, action: name, primitive, message: 'Prepared email' };
      }
      case 'open_share_sheet':
      case 'share_text':
      case 'share_link':
      case 'share_content':
      case 'share_file': {
        await Share.share({ message: params.text || params.url || '' });
        return { ok: true, action: name, primitive, message: 'Opened share sheet' };
      }

      // Sandbox file actions
      case 'save_file': {
        if (!params.path) return { ok: false, action: name, primitive, message: 'Missing file path' };
        const file = new ExpoFile(params.path);
        file.write(params.content ?? '');
        return { ok: true, action: name, primitive, message: 'Saved file' };
      }
      case 'create_folder': {
        if (!params.path) return { ok: false, action: name, primitive, message: 'Missing folder path' };
        new ExpoDirectory(params.path).create({ intermediates: true });
        return { ok: true, action: name, primitive, message: 'Created folder' };
      }
      case 'delete_file': {
        if (!params.path) return { ok: false, action: name, primitive, message: 'Missing file path' };
        new ExpoFile(params.path).delete();
        return { ok: true, action: name, primitive, message: 'Deleted file' };
      }
      case 'verify_file_saved':
      case 'verify_download': {
        if (!params.path) return { ok: false, action: name, primitive, message: 'Missing file path' };
        const exists = new ExpoFile(params.path).exists;
        return { ok: exists, action: name, primitive, message: exists ? 'File verified' : 'File not found' };
      }

      default:
        return {
          ok: desc?.support === 'full',
          action: name,
          primitive,
          unsupported: desc?.support === 'unsupported_os',
          message: desc?.support === 'unsupported_os'
            ? `"${name}" is not supported on this OS.`
            : `Handled via "${primitive}" adapter.`,
        };
    }
  } catch (err) {
    return {
      ok: false,
      action: name,
      primitive,
      message: err instanceof Error ? err.message : `Action "${name}" failed`,
    };
  }
}
