export type MobileActionCategory =
  | 'touch'
  | 'scroll_gesture'
  | 'text_keyboard'
  | 'clipboard'
  | 'inspection'
  | 'navigation'
  | 'selection_form'
  | 'system'
  | 'media_file'
  | 'communication'
  | 'verification_recovery';

export type ActionRisk = 'safe' | 'confirm' | 'blocked';
export type ActionSupport = 'full' | 'partial' | 'requires_confirm' | 'unsupported_os';

export type MobileActionName =
  // 1. Touch & click
  | 'tap' | 'double_tap' | 'long_press' | 'right_click' | 'click' | 'click_text'
  | 'click_element' | 'click_coordinate' | 'click_accessibility_id' | 'click_by_description'
  | 'press_and_hold' | 'release' | 'multi_tap' | 'multi_touch'
  // 2. Scrolling & gestures
  | 'scroll_up' | 'scroll_down' | 'scroll_left' | 'scroll_right'
  | 'scroll_to_top' | 'scroll_to_bottom' | 'scroll_to_element' | 'scroll_until_visible'
  | 'swipe_up' | 'swipe_down' | 'swipe_left' | 'swipe_right'
  | 'drag' | 'drag_and_drop' | 'pinch_in' | 'pinch_out' | 'zoom_in' | 'zoom_out'
  | 'fling' | 'pull_to_refresh'
  // 3. Text & keyboard
  | 'type_text' | 'type_character' | 'clear_text' | 'select_all_text'
  | 'copy_text' | 'cut_text' | 'paste_text' | 'replace_text' | 'append_text'
  | 'press_enter' | 'press_tab' | 'press_escape' | 'press_backspace' | 'press_delete'
  | 'press_space' | 'press_shift' | 'press_control' | 'press_command'
  | 'press_keyboard_key' | 'hide_keyboard' | 'show_keyboard' | 'select_text' | 'move_cursor'
  // 4. Clipboard
  | 'copy' | 'paste' | 'cut' | 'get_clipboard' | 'set_clipboard' | 'clear_clipboard'
  | 'copy_selected_text' | 'paste_clipboard'
  // 5. Screen & UI inspection
  | 'take_screenshot' | 'get_screen_size' | 'get_screen_orientation' | 'get_ui_tree'
  | 'get_visible_elements' | 'get_text_content' | 'get_element_bounds' | 'find_element'
  | 'find_text' | 'find_button' | 'find_input' | 'find_image' | 'find_by_text'
  | 'find_by_role' | 'find_by_accessibility_label' | 'find_by_resource_id'
  | 'detect_keyboard' | 'detect_dialog' | 'detect_loading' | 'detect_popup' | 'detect_toast'
  | 'wait_for_element' | 'wait_for_text' | 'wait_for_screen'
  | 'check_element_visible' | 'check_element_enabled'
  // 6. Navigation
  | 'go_back' | 'go_forward' | 'go_home' | 'open_recent_apps' | 'switch_app'
  | 'open_app' | 'close_app' | 'restart_app' | 'open_url' | 'open_deep_link'
  | 'open_notification' | 'dismiss_notification' | 'navigate_to_screen' | 'wait' | 'wait_until_idle'
  // 7. Selection & form
  | 'select_option' | 'select_dropdown' | 'select_checkbox' | 'unselect_checkbox'
  | 'select_radio_button' | 'toggle_switch' | 'select_date' | 'select_time'
  | 'select_tab' | 'select_menu_item' | 'fill_form' | 'submit_form' | 'reset_form'
  | 'clear_field' | 'focus_field' | 'blur_field'
  // 8. System interaction
  | 'open_settings' | 'open_wifi_settings' | 'open_bluetooth_settings' | 'open_app_settings'
  | 'open_permission_settings' | 'open_accessibility_settings' | 'open_notification_settings'
  | 'open_share_sheet' | 'open_app_launcher' | 'lock_screen' | 'wake_screen'
  | 'dismiss_keyboard' | 'set_orientation' | 'request_permission'
  // 9. Media & file
  | 'open_camera' | 'capture_photo' | 'record_video' | 'select_photo' | 'select_file'
  | 'open_file' | 'save_file' | 'share_file' | 'upload_file' | 'download_file'
  | 'create_folder' | 'rename_file' | 'delete_file' | 'open_gallery'
  | 'play_media' | 'pause_media' | 'stop_media' | 'adjust_volume'
  // 10. Communication
  | 'open_phone' | 'dial_number' | 'open_contacts' | 'open_contact' | 'open_sms'
  | 'prepare_sms' | 'prepare_whatsapp_message' | 'prepare_email' | 'open_email'
  | 'share_text' | 'share_link' | 'share_content'
  // 11. Verification & recovery
  | 'verify_screen' | 'verify_text' | 'verify_element' | 'verify_navigation'
  | 'verify_action' | 'verify_file_saved' | 'verify_upload' | 'verify_download'
  | 'verify_external_app_opened' | 'retry_action' | 'undo_action' | 'cancel_action'
  | 'stop_execution' | 'recover_from_error' | 'capture_error_screenshot' | 'get_execution_status';

export interface MobileActionDescriptor {
  name: MobileActionName;
  category: MobileActionCategory;
  risk: ActionRisk;
  support: ActionSupport;
  primitive: string;
}

export interface MobileActionParams {
  x?: number;
  y?: number;
  x2?: number;
  y2?: number;
  text?: string;
  query?: string;
  nodeId?: number;
  packageName?: string;
  url?: string;
  route?: string;
  phone?: string;
  email?: string;
  subject?: string;
  direction?: 'up' | 'down' | 'left' | 'right' | 'mute';
  durationMs?: number;
  timeoutMs?: number;
  waitMs?: number;
  submit?: boolean;
  path?: string;
  content?: string;
  fields?: Record<string, string>;
  confirmed?: boolean;
}

export interface MobileActionResult {
  ok: boolean;
  action: MobileActionName;
  primitive: string;
  message: string;
  requiresConfirm?: boolean;
  unsupported?: boolean;
  data?: unknown;
}
