# Family OS — Component Specification

Generated from component-data.js (single source of truth, shared with Component Library.dc.html).

| Component | Figma name | Flutter | Web | Admin |
|---|---|---|---|---|
| Button | Components/Button | Button | Button | Button |
| Input | Components/Input | AppTextField | TextInput | TextInput |
| SearchInput | Components/SearchInput | SearchField | SearchInput | SearchInput |
| IconButton | Components/IconButton | IconButton | IconButton | IconButton |
| Checkbox | Components/Checkbox | Checkbox | Checkbox | Checkbox |
| Radio | Components/Radio | RadioButton | Radio | Radio |
| Switch | Components/Switch | Switch | Switch | Switch |
| Avatar | Components/Avatar | Avatar | Avatar | Avatar |
| AvatarGroup | Components/AvatarGroup | AvatarGroup | AvatarGroup | AvatarGroup |
| Card | Components/Card | Card | Card | Card |
| TaskRow | Components/TaskRow | TaskRow | TaskRow | AdminTaskRow |
| EventRow | Components/EventRow | EventRow | EventRow | EventRow |
| ChecklistItem | Components/ChecklistItem | ChecklistItem | ChecklistItem | ChecklistItem |
| ShoppingItem | Components/ShoppingItem | ShoppingItem | ShoppingItem | ShoppingItem |
| MemberRow | Components/MemberRow | MemberRow | MemberRow | MemberRow |
| NotificationRow | Components/NotificationRow | NotificationRow | NotificationRow | NotificationRow |
| BottomSheet | Components/BottomSheet | BottomSheet | Sheet / Dialog | Drawer / Modal |
| Modal | Components/Modal | Dialog | Modal | Modal |
| DatePicker | Components/DatePicker | DatePicker | DatePicker | DatePicker |
| TimePicker | Components/TimePicker | TimePicker | TimePicker | TimePicker |
| MemberPicker | Components/MemberPicker | MemberPicker | MemberPicker | MemberPicker |
| PriorityPicker | Components/PriorityPicker | PriorityPicker | PriorityPicker | PriorityPicker |
| Toast | Components/Toast | Toast | Toast | Toast |
| Snackbar | Components/Snackbar | Snackbar | Snackbar | Snackbar |
| EmptyState | Components/EmptyState | EmptyState | EmptyState | EmptyState |
| ErrorState | Components/ErrorState | ErrorState | ErrorState | ErrorState |
| Skeleton | Components/Skeleton | Skeleton | Skeleton | Skeleton |
| AIMessage | Components/AIMessage | AIMessage | AIMessage | AIMessage |
| AISuggestion | Components/AISuggestion | AISuggestion | AISuggestion | AISuggestion |
| AIActionCard | Components/AIActionCard | AIActionCard | AIActionCard | AIActionCard |

---

## Inputs & Actions

### Button
- **Description (EN):** Primary interactive trigger. Touch target ≥44px on all platforms.
- **Description (VI):** Nút thao tác chính. Vùng chạm tối thiểu 44px trên mọi nền tảng.
- **Props:** variant, size, loading, disabled, icon, onPress
- **Variants:** primary, secondary, ghost, destructive
- **States:** default, pressed, disabled, loading
- **Accessibility:**
  - role=button, accessible name from label or aria-label
  - Focus-visible ring on web/admin keyboard nav
  - Disabled buttons excluded from tab order but announced via aria-disabled where inline
- **Dimensions:** Height 44px (sm 36px web-only, never below 44px on mobile). Horizontal padding 16px.
- **Design→Code:** Flutter `Button` · Web `Button` · Admin `Button`

### Input
- **Description (EN):** Single-line text field with label, helper and error text.
- **Description (VI):** Ô nhập một dòng có nhãn, gợi ý và thông báo lỗi.
- **Props:** label, value, placeholder, helperText, errorText, disabled, onChange
- **Variants:** default, multiline
- **States:** default, focused, filled, error, disabled
- **Accessibility:**
  - Label programmatically associated (for/id or aria-labelledby)
  - Error text linked via aria-describedby, announced on change
  - Recoverable errors preserve entered value
- **Dimensions:** Height 48px, radius md (8px), border 1px.
- **Design→Code:** Flutter `AppTextField` · Web `TextInput` · Admin `TextInput`

### SearchInput
- **Description (EN):** Input variant with search icon and clear affordance.
- **Description (VI):** Biến thể ô nhập có icon tìm kiếm và nút xoá nhanh.
- **Props:** value, placeholder, onChange, onClear, loading
- **Variants:** default, compact
- **States:** default, focused, filled, loading, disabled
- **Accessibility:**
  - role=searchbox
  - Clear button labelled 'Clear search' / 'Xoá tìm kiếm'
- **Dimensions:** Height 44px, radius pill (24px).
- **Design→Code:** Flutter `SearchField` · Web `SearchInput` · Admin `SearchInput`

### IconButton
- **Description (EN):** Icon-only tap target, always labelled for assistive tech.
- **Description (VI):** Nút chỉ chứa icon, luôn có nhãn cho công nghệ hỗ trợ.
- **Props:** icon, label, variant, disabled, onPress
- **Variants:** default, filled, ghost
- **States:** default, pressed, disabled
- **Accessibility:**
  - aria-label required — never icon-only with no accessible name
  - Touch target 44×44px minimum even if icon is smaller
- **Dimensions:** 44×44px hit area.
- **Design→Code:** Flutter `IconButton` · Web `IconButton` · Admin `IconButton`

### Checkbox
- **Description (EN):** Binary selection control, used standalone and inside ChecklistItem.
- **Description (VI):** Điều khiển chọn nhị phân, dùng độc lập và trong ChecklistItem.
- **Props:** checked, label, disabled, onChange
- **Variants:** default
- **States:** unchecked, checked, disabled
- **Accessibility:**
  - role=checkbox with aria-checked
  - Label click toggles state
- **Dimensions:** 24×24px control inside 44×44px hit area.
- **Design→Code:** Flutter `Checkbox` · Web `Checkbox` · Admin `Checkbox`

### Radio
- **Description (EN):** Single choice from a set, used in PriorityPicker and forms.
- **Description (VI):** Chọn một trong nhiều lựa chọn, dùng trong PriorityPicker và biểu mẫu.
- **Props:** selected, label, disabled, onChange
- **Variants:** default
- **States:** unselected, selected, disabled
- **Accessibility:**
  - role=radio in a radiogroup with arrow-key navigation on web
- **Dimensions:** 24×24px control inside 44×44px hit area.
- **Design→Code:** Flutter `RadioButton` · Web `Radio` · Admin `Radio`

### Switch
- **Description (EN):** On/off toggle for settings.
- **Description (VI):** Công tắc bật/tắt dùng trong Settings.
- **Props:** checked, label, disabled, onChange
- **Variants:** default
- **States:** off, on, disabled
- **Accessibility:**
  - role=switch with aria-checked, not aria-pressed
- **Dimensions:** Track 44×24px, thumb 20px.
- **Design→Code:** Flutter `Switch` · Web `Switch` · Admin `Switch`

## Identity

### Avatar
- **Description (EN):** Member photo or initials, used across rows and pickers.
- **Description (VI):** Ảnh hoặc chữ cái viết tắt của thành viên, dùng trong rows và pickers.
- **Props:** src, initials, size, presenceStatus
- **Variants:** photo, initials
- **States:** default, loading, fallback
- **Accessibility:**
  - alt text = member name, decorative when redundant with adjacent text
- **Dimensions:** Sizes: 24 / 32 / 40 / 56px.
- **Design→Code:** Flutter `Avatar` · Web `Avatar` · Admin `Avatar`

### AvatarGroup
- **Description (EN):** Overlapping stack of avatars with a +N overflow indicator.
- **Description (VI):** Chồng các avatar, hiển thị +N khi vượt quá số lượng hiển thị.
- **Props:** members, max, size
- **Variants:** default
- **States:** default, overflow
- **Accessibility:**
  - Group has aria-label listing names or count, e.g. '4 members'
- **Dimensions:** Overlap −8px, size inherits Avatar sizes.
- **Design→Code:** Flutter `AvatarGroup` · Web `AvatarGroup` · Admin `AvatarGroup`

## Rows & Cards

### Card
- **Description (EN):** Generic surface container for grouped content.
- **Description (VI):** Khối chứa nội dung nhóm lại, dùng chung.
- **Props:** padding, onPress
- **Variants:** default, interactive
- **States:** default, pressed, disabled
- **Accessibility:**
  - role=button only when interactive and pressable
- **Dimensions:** Radius lg (12px), padding 16px.
- **Design→Code:** Flutter `Card` · Web `Card` · Admin `Card`

### TaskRow
- **Description (EN):** Task summary row: title, assignee, due date, priority, status.
- **Description (VI):** Hàng tóm tắt công việc: tiêu đề, người nhận, hạn, độ ưu tiên, trạng thái.
- **Props:** title, assignee, dueAt, status, priority, onPress, onToggle
- **Variants:** default
- **States:** default, pressed, completed, overdue, loading, disabled
- **Accessibility:**
  - Checkbox toggle has its own 44px target separate from row press
  - API calls stay outside the component (per handoff spec)
- **Dimensions:** Height 72px.
- **Design→Code:** Flutter `TaskRow` · Web `TaskRow` · Admin `AdminTaskRow`

### EventRow
- **Description (EN):** Calendar event summary row: time, title, attendees.
- **Description (VI):** Hàng tóm tắt sự kiện lịch: thời gian, tiêu đề, người tham gia.
- **Props:** title, startAt, endAt, attendees, onPress
- **Variants:** timed, all-day
- **States:** default, pressed, past, disabled
- **Accessibility:**
  - Time range read as a single accessible label, not two separate fragments
- **Dimensions:** Height 72px.
- **Design→Code:** Flutter `EventRow` · Web `EventRow` · Admin `EventRow`

### ChecklistItem
- **Description (EN):** Ordered checklist row with completion checkbox.
- **Description (VI):** Hàng mục checklist có thứ tự với checkbox hoàn thành.
- **Props:** label, checked, order, onToggle
- **Variants:** default
- **States:** default, checked, disabled
- **Accessibility:**
  - Checked state announced via aria-checked, strikethrough is a visual reinforcement, not the only signal
- **Dimensions:** Height 56px.
- **Design→Code:** Flutter `ChecklistItem` · Web `ChecklistItem` · Admin `ChecklistItem`

### ShoppingItem
- **Description (EN):** Shopping list row: needed / in-cart / purchased.
- **Description (VI):** Hàng mục mua sắm: cần mua / trong giỏ / đã mua.
- **Props:** name, quantity, status, onToggle
- **Variants:** default
- **States:** needed, in-cart, purchased, disabled
- **Accessibility:**
  - Status conveyed by text label in addition to color/icon
- **Dimensions:** Height 56px.
- **Design→Code:** Flutter `ShoppingItem` · Web `ShoppingItem` · Admin `ShoppingItem`

### MemberRow
- **Description (EN):** Family member row with avatar, name, role.
- **Description (VI):** Hàng thành viên gia đình với avatar, tên, vai trò.
- **Props:** name, role, avatar, onPress
- **Variants:** default, pending-invite
- **States:** default, pressed, pending, disabled
- **Accessibility:**
  - Role announced as part of the row's accessible name
- **Dimensions:** Height 64px.
- **Design→Code:** Flutter `MemberRow` · Web `MemberRow` · Admin `MemberRow`

### NotificationRow
- **Description (EN):** Notification row with deep link to source content.
- **Description (VI):** Hàng thông báo có liên kết tới nội dung nguồn.
- **Props:** title, body, timestamp, read, onPress
- **Variants:** default
- **States:** unread, read, pressed
- **Accessibility:**
  - Unread state conveyed by text/badge, not color alone
- **Dimensions:** Min height 64px.
- **Design→Code:** Flutter `NotificationRow` · Web `NotificationRow` · Admin `NotificationRow`

## Overlays

### BottomSheet
- **Description (EN):** Mobile modal surface sliding from the bottom edge.
- **Description (VI):** Bề mặt modal trên di động, trượt lên từ cạnh dưới.
- **Props:** title, onClose, snapPoints
- **Variants:** default, scrollable
- **States:** opening, open, closing
- **Accessibility:**
  - Focus trapped while open, Esc/back gesture closes, focus returns to trigger
- **Dimensions:** Handle 32×4px, radius xl top corners (16px).
- **Design→Code:** Flutter `BottomSheet` · Web `Sheet / Dialog` · Admin `Drawer / Modal`

### Modal
- **Description (EN):** Centered dialog for confirmations and focused tasks on web/admin.
- **Description (VI):** Hộp thoại giữa màn hình cho xác nhận và tác vụ tập trung trên web/admin.
- **Props:** title, onClose, size
- **Variants:** default, confirmation
- **States:** opening, open, closing
- **Accessibility:**
  - role=dialog, aria-modal=true, focus trapped, labelled by title
- **Dimensions:** Max width 480px (confirmation), 640px (default).
- **Design→Code:** Flutter `Dialog` · Web `Modal` · Admin `Modal`

### DatePicker
- **Description (EN):** Calendar-based date selection for tasks and events.
- **Description (VI):** Chọn ngày dạng lịch cho công việc và sự kiện.
- **Props:** value, minDate, onChange
- **Variants:** default
- **States:** default, selected, disabled-date
- **Accessibility:**
  - Grid navigable by arrow keys on web, selected date announced
- **Dimensions:** Day cell 44×44px.
- **Design→Code:** Flutter `DatePicker` · Web `DatePicker` · Admin `DatePicker`

### TimePicker
- **Description (EN):** Time selection for tasks and events.
- **Description (VI):** Chọn giờ cho công việc và sự kiện.
- **Props:** value, onChange, format
- **Variants:** default
- **States:** default, selected
- **Accessibility:**
  - Value announced in full, e.g. '18:00' / '6:00 chiều'
- **Dimensions:** Wheel/segment row height 44px.
- **Design→Code:** Flutter `TimePicker` · Web `TimePicker` · Admin `TimePicker`

### MemberPicker
- **Description (EN):** Select one or more family members as assignees.
- **Description (VI):** Chọn một hoặc nhiều thành viên gia đình làm người nhận.
- **Props:** members, selected, multiple, onChange
- **Variants:** single, multiple
- **States:** default, selected, empty
- **Accessibility:**
  - Selected members announced as a count and list
- **Dimensions:** Row height 56px.
- **Design→Code:** Flutter `MemberPicker` · Web `MemberPicker` · Admin `MemberPicker`

### PriorityPicker
- **Description (EN):** Select task priority: low, medium, high.
- **Description (VI):** Chọn độ ưu tiên công việc: thấp, trung bình, cao.
- **Props:** value, onChange
- **Variants:** segmented, radio-list
- **States:** default, selected
- **Accessibility:**
  - Priority conveyed by label, not color alone
- **Dimensions:** Segment height 44px.
- **Design→Code:** Flutter `PriorityPicker` · Web `PriorityPicker` · Admin `PriorityPicker`

## Feedback

### Toast
- **Description (EN):** Brief confirmation after a completed action, auto-dismisses.
- **Description (VI):** Xác nhận ngắn sau một hành động, tự ẩn sau vài giây.
- **Props:** message, variant, duration
- **Variants:** success, error, info
- **States:** entering, visible, exiting
- **Accessibility:**
  - role=status / aria-live=polite, does not steal focus
- **Dimensions:** Height 48px, bottom offset 24px above nav.
- **Design→Code:** Flutter `Toast` · Web `Toast` · Admin `Toast`

### Snackbar
- **Description (EN):** Toast variant with an inline action, e.g. Undo.
- **Description (VI):** Biến thể Toast có nút hành động đi kèm, ví dụ Hoàn tác.
- **Props:** message, actionLabel, onAction, duration
- **Variants:** default
- **States:** entering, visible, exiting
- **Accessibility:**
  - role=status, action button reachable by keyboard before auto-dismiss
- **Dimensions:** Height 48px.
- **Design→Code:** Flutter `Snackbar` · Web `Snackbar` · Admin `Snackbar`

### EmptyState
- **Description (EN):** Placeholder for lists/screens with no data yet.
- **Description (VI):** Trạng thái thay thế cho danh sách/màn hình chưa có dữ liệu.
- **Props:** title, description, actionLabel, onAction
- **Variants:** default
- **States:** default
- **Accessibility:**
  - Heading level matches surrounding content hierarchy
- **Dimensions:** Centered, vertical padding 48px.
- **Design→Code:** Flutter `EmptyState` · Web `EmptyState` · Admin `EmptyState`

### ErrorState
- **Description (EN):** Full-section error with retry, used for failed loads.
- **Description (VI):** Lỗi toàn khối kèm nút thử lại, dùng khi tải dữ liệu thất bại.
- **Props:** title, description, onRetry
- **Variants:** default, offline
- **States:** default
- **Accessibility:**
  - Error text is specific and actionable, not just 'Something went wrong'
- **Dimensions:** Centered, vertical padding 48px.
- **Design→Code:** Flutter `ErrorState` · Web `ErrorState` · Admin `ErrorState`

### Skeleton
- **Description (EN):** Loading placeholder matching the shape of incoming content.
- **Description (VI):** Khối chờ tải có hình dạng giống nội dung sắp hiển thị.
- **Props:** shape, width, height
- **Variants:** text, row, card, avatar
- **States:** loading
- **Accessibility:**
  - aria-hidden=true, container carries aria-busy=true while loading
- **Dimensions:** Matches target component dimensions.
- **Design→Code:** Flutter `Skeleton` · Web `Skeleton` · Admin `Skeleton`

## AI

### AIMessage
- **Description (EN):** Conversation bubble for user or assistant turns.
- **Description (VI):** Bong bóng hội thoại cho lượt của người dùng hoặc trợ lý.
- **Props:** role, text, timestamp
- **Variants:** user, assistant
- **States:** default
- **Accessibility:**
  - Conversation is a log region (aria-live=polite) announcing new messages
- **Dimensions:** Max width 85% of conversation column.
- **Design→Code:** Flutter `AIMessage` · Web `AIMessage` · Admin `AIMessage`

### AISuggestion
- **Description (EN):** Lightweight proactive suggestion chip, tap opens AIActionCard.
- **Description (VI):** Gợi ý chủ động dạng chip nhẹ, chạm để mở AIActionCard.
- **Props:** text, onPress
- **Variants:** default
- **States:** default, pressed
- **Accessibility:**
  - role=button, accessible name is the full suggestion text
- **Dimensions:** Height 40px, radius pill.
- **Design→Code:** Flutter `AISuggestion` · Web `AISuggestion` · Admin `AISuggestion`

### AIActionCard
- **Description (EN):** Proposed action from AI. Never mutates until the user confirms.
- **Description (VI):** Hành động do AI đề xuất. Không thực hiện thay đổi cho đến khi người dùng xác nhận.
- **Props:** title, description, actionType, payloadSummary, state, onEdit, onConfirm, onCancel
- **Variants:** default
- **States:** proposed, confirmed, executing, completed, failed, cancelled
- **Accessibility:**
  - State change announced via aria-live=polite
  - Confirm is the only path to mutation — never automatic (per IMPLEMENTATION_RULES #10)
- **Dimensions:** Radius lg (12px), padding 16px.
- **Design→Code:** Flutter `AIActionCard` · Web `AIActionCard` · Admin `AIActionCard`

---

## Foundations reference
See /tokens/*.json (colors, typography, spacing, radius, dimensions — from handoff; elevation, motion — proposed, flagged for sign-off).

## Notes / open items
- `elevation` and `motion` tokens were requested in the original brief but absent from the handoff tokens/ folder. Reasonable values are proposed in tokens/elevation.json and tokens/motion.json and marked `_note` — needs design sign-off, not treated as final.
- Several component and screen briefs in the handoff (bottom-sheet.md, checklist-item.md, toast.md, input.md, event-row.md, shopping-item.md, screens/*.md) were stub headers with no detail. Props/variants/states/a11y for those were authored here following the patterns of the fully-specified components (Button, TaskRow, AIActionCard) and IMPLEMENTATION_RULES.md — flagged here for product review rather than silently treated as pre-approved spec.
