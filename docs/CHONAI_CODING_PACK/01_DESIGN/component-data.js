// Shared component metadata for Component Library.dc.html and COMPONENT_SPEC.md generation.
// Single source of truth: props / variants / states / a11y / design-to-code mapping.
export const groups = [
  {
    id: "inputs-actions", label_en: "Inputs & Actions", label_vi: "Nhập liệu & Hành động",
    items: [
      {
        id: "button", name: "Button",
        desc_en: "Primary interactive trigger. Touch target ≥44px on all platforms.",
        desc_vi: "Nút thao tác chính. Vùng chạm tối thiểu 44px trên mọi nền tảng.",
        props: ["variant", "size", "loading", "disabled", "icon", "onPress"],
        variants: ["primary", "secondary", "ghost", "destructive"],
        states: ["default", "pressed", "disabled", "loading"],
        a11y: ["role=button, accessible name from label or aria-label", "Focus-visible ring on web/admin keyboard nav", "Disabled buttons excluded from tab order but announced via aria-disabled where inline"],
        dims: "Height 44px (sm 36px web-only, never below 44px on mobile). Horizontal padding 16px.",
        flutter: "Button", web: "Button", admin: "Button"
      },
      {
        id: "input", name: "Input",
        desc_en: "Single-line text field with label, helper and error text.",
        desc_vi: "Ô nhập một dòng có nhãn, gợi ý và thông báo lỗi.",
        props: ["label", "value", "placeholder", "helperText", "errorText", "disabled", "onChange"],
        variants: ["default", "multiline"],
        states: ["default", "focused", "filled", "error", "disabled"],
        a11y: ["Label programmatically associated (for/id or aria-labelledby)", "Error text linked via aria-describedby, announced on change", "Recoverable errors preserve entered value"],
        dims: "Height 48px, radius md (8px), border 1px.",
        flutter: "AppTextField", web: "TextInput", admin: "TextInput"
      },
      {
        id: "search-input", name: "SearchInput",
        desc_en: "Input variant with search icon and clear affordance.",
        desc_vi: "Biến thể ô nhập có icon tìm kiếm và nút xoá nhanh.",
        props: ["value", "placeholder", "onChange", "onClear", "loading"],
        variants: ["default", "compact"],
        states: ["default", "focused", "filled", "loading", "disabled"],
        a11y: ["role=searchbox", "Clear button labelled 'Clear search' / 'Xoá tìm kiếm'"],
        dims: "Height 44px, radius pill (24px).",
        flutter: "SearchField", web: "SearchInput", admin: "SearchInput"
      },
      {
        id: "icon-button", name: "IconButton",
        desc_en: "Icon-only tap target, always labelled for assistive tech.",
        desc_vi: "Nút chỉ chứa icon, luôn có nhãn cho công nghệ hỗ trợ.",
        props: ["icon", "label", "variant", "disabled", "onPress"],
        variants: ["default", "filled", "ghost"],
        states: ["default", "pressed", "disabled"],
        a11y: ["aria-label required — never icon-only with no accessible name", "Touch target 44×44px minimum even if icon is smaller"],
        dims: "44×44px hit area.",
        flutter: "IconButton", web: "IconButton", admin: "IconButton"
      },
      {
        id: "checkbox", name: "Checkbox",
        desc_en: "Binary selection control, used standalone and inside ChecklistItem.",
        desc_vi: "Điều khiển chọn nhị phân, dùng độc lập và trong ChecklistItem.",
        props: ["checked", "label", "disabled", "onChange"],
        variants: ["default"],
        states: ["unchecked", "checked", "disabled"],
        a11y: ["role=checkbox with aria-checked", "Label click toggles state"],
        dims: "24×24px control inside 44×44px hit area.",
        flutter: "Checkbox", web: "Checkbox", admin: "Checkbox"
      },
      {
        id: "radio", name: "Radio",
        desc_en: "Single choice from a set, used in PriorityPicker and forms.",
        desc_vi: "Chọn một trong nhiều lựa chọn, dùng trong PriorityPicker và biểu mẫu.",
        props: ["selected", "label", "disabled", "onChange"],
        variants: ["default"],
        states: ["unselected", "selected", "disabled"],
        a11y: ["role=radio in a radiogroup with arrow-key navigation on web"],
        dims: "24×24px control inside 44×44px hit area.",
        flutter: "RadioButton", web: "Radio", admin: "Radio"
      },
      {
        id: "switch", name: "Switch",
        desc_en: "On/off toggle for settings.",
        desc_vi: "Công tắc bật/tắt dùng trong Settings.",
        props: ["checked", "label", "disabled", "onChange"],
        variants: ["default"],
        states: ["off", "on", "disabled"],
        a11y: ["role=switch with aria-checked, not aria-pressed"],
        dims: "Track 44×24px, thumb 20px.",
        flutter: "Switch", web: "Switch", admin: "Switch"
      }
    ]
  },
  {
    id: "identity", label_en: "Identity", label_vi: "Định danh",
    items: [
      {
        id: "avatar", name: "Avatar",
        desc_en: "Member photo or initials, used across rows and pickers.",
        desc_vi: "Ảnh hoặc chữ cái viết tắt của thành viên, dùng trong rows và pickers.",
        props: ["src", "initials", "size", "presenceStatus"],
        variants: ["photo", "initials"],
        states: ["default", "loading", "fallback"],
        a11y: ["alt text = member name, decorative when redundant with adjacent text"],
        dims: "Sizes: 24 / 32 / 40 / 56px.",
        flutter: "Avatar", web: "Avatar", admin: "Avatar"
      },
      {
        id: "avatar-group", name: "AvatarGroup",
        desc_en: "Overlapping stack of avatars with a +N overflow indicator.",
        desc_vi: "Chồng các avatar, hiển thị +N khi vượt quá số lượng hiển thị.",
        props: ["members", "max", "size"],
        variants: ["default"],
        states: ["default", "overflow"],
        a11y: ["Group has aria-label listing names or count, e.g. '4 members'"],
        dims: "Overlap −8px, size inherits Avatar sizes.",
        flutter: "AvatarGroup", web: "AvatarGroup", admin: "AvatarGroup"
      }
    ]
  },
  {
    id: "rows-cards", label_en: "Rows & Cards", label_vi: "Hàng & Thẻ",
    items: [
      {
        id: "card", name: "Card",
        desc_en: "Generic surface container for grouped content.",
        desc_vi: "Khối chứa nội dung nhóm lại, dùng chung.",
        props: ["padding", "onPress"],
        variants: ["default", "interactive"],
        states: ["default", "pressed", "disabled"],
        a11y: ["role=button only when interactive and pressable"],
        dims: "Radius lg (12px), padding 16px.",
        flutter: "Card", web: "Card", admin: "Card"
      },
      {
        id: "task-row", name: "TaskRow",
        desc_en: "Task summary row: title, assignee, due date, priority, status.",
        desc_vi: "Hàng tóm tắt công việc: tiêu đề, người nhận, hạn, độ ưu tiên, trạng thái.",
        props: ["title", "assignee", "dueAt", "status", "priority", "onPress", "onToggle"],
        variants: ["default"],
        states: ["default", "pressed", "completed", "overdue", "loading", "disabled"],
        a11y: ["Checkbox toggle has its own 44px target separate from row press", "API calls stay outside the component (per handoff spec)"],
        dims: "Height 72px.",
        flutter: "TaskRow", web: "TaskRow", admin: "AdminTaskRow"
      },
      {
        id: "event-row", name: "EventRow",
        desc_en: "Calendar event summary row: time, title, attendees.",
        desc_vi: "Hàng tóm tắt sự kiện lịch: thời gian, tiêu đề, người tham gia.",
        props: ["title", "startAt", "endAt", "attendees", "onPress"],
        variants: ["timed", "all-day"],
        states: ["default", "pressed", "past", "disabled"],
        a11y: ["Time range read as a single accessible label, not two separate fragments"],
        dims: "Height 72px.",
        flutter: "EventRow", web: "EventRow", admin: "EventRow"
      },
      {
        id: "checklist-item", name: "ChecklistItem",
        desc_en: "Ordered checklist row with completion checkbox.",
        desc_vi: "Hàng mục checklist có thứ tự với checkbox hoàn thành.",
        props: ["label", "checked", "order", "onToggle"],
        variants: ["default"],
        states: ["default", "checked", "disabled"],
        a11y: ["Checked state announced via aria-checked, strikethrough is a visual reinforcement, not the only signal"],
        dims: "Height 56px.",
        flutter: "ChecklistItem", web: "ChecklistItem", admin: "ChecklistItem"
      },
      {
        id: "shopping-item", name: "ShoppingItem",
        desc_en: "Shopping list row: needed / in-cart / purchased.",
        desc_vi: "Hàng mục mua sắm: cần mua / trong giỏ / đã mua.",
        props: ["name", "quantity", "status", "onToggle"],
        variants: ["default"],
        states: ["needed", "in-cart", "purchased", "disabled"],
        a11y: ["Status conveyed by text label in addition to color/icon"],
        dims: "Height 56px.",
        flutter: "ShoppingItem", web: "ShoppingItem", admin: "ShoppingItem"
      },
      {
        id: "member-row", name: "MemberRow",
        desc_en: "Family member row with avatar, name, role.",
        desc_vi: "Hàng thành viên gia đình với avatar, tên, vai trò.",
        props: ["name", "role", "avatar", "onPress"],
        variants: ["default", "pending-invite"],
        states: ["default", "pressed", "pending", "disabled"],
        a11y: ["Role announced as part of the row's accessible name"],
        dims: "Height 64px.",
        flutter: "MemberRow", web: "MemberRow", admin: "MemberRow"
      },
      {
        id: "notification-row", name: "NotificationRow",
        desc_en: "Notification row with deep link to source content.",
        desc_vi: "Hàng thông báo có liên kết tới nội dung nguồn.",
        props: ["title", "body", "timestamp", "read", "onPress"],
        variants: ["default"],
        states: ["unread", "read", "pressed"],
        a11y: ["Unread state conveyed by text/badge, not color alone"],
        dims: "Min height 64px.",
        flutter: "NotificationRow", web: "NotificationRow", admin: "NotificationRow"
      }
    ]
  },
  {
    id: "overlays", label_en: "Overlays", label_vi: "Lớp phủ",
    items: [
      {
        id: "bottom-sheet", name: "BottomSheet",
        desc_en: "Mobile modal surface sliding from the bottom edge.",
        desc_vi: "Bề mặt modal trên di động, trượt lên từ cạnh dưới.",
        props: ["title", "onClose", "snapPoints"],
        variants: ["default", "scrollable"],
        states: ["opening", "open", "closing"],
        a11y: ["Focus trapped while open, Esc/back gesture closes, focus returns to trigger"],
        dims: "Handle 32×4px, radius xl top corners (16px).",
        flutter: "BottomSheet", web: "Sheet / Dialog", admin: "Drawer / Modal"
      },
      {
        id: "modal", name: "Modal",
        desc_en: "Centered dialog for confirmations and focused tasks on web/admin.",
        desc_vi: "Hộp thoại giữa màn hình cho xác nhận và tác vụ tập trung trên web/admin.",
        props: ["title", "onClose", "size"],
        variants: ["default", "confirmation"],
        states: ["opening", "open", "closing"],
        a11y: ["role=dialog, aria-modal=true, focus trapped, labelled by title"],
        dims: "Max width 480px (confirmation), 640px (default).",
        flutter: "Dialog", web: "Modal", admin: "Modal"
      },
      {
        id: "date-picker", name: "DatePicker",
        desc_en: "Calendar-based date selection for tasks and events.",
        desc_vi: "Chọn ngày dạng lịch cho công việc và sự kiện.",
        props: ["value", "minDate", "onChange"],
        variants: ["default"],
        states: ["default", "selected", "disabled-date"],
        a11y: ["Grid navigable by arrow keys on web, selected date announced"],
        dims: "Day cell 44×44px.",
        flutter: "DatePicker", web: "DatePicker", admin: "DatePicker"
      },
      {
        id: "time-picker", name: "TimePicker",
        desc_en: "Time selection for tasks and events.",
        desc_vi: "Chọn giờ cho công việc và sự kiện.",
        props: ["value", "onChange", "format"],
        variants: ["default"],
        states: ["default", "selected"],
        a11y: ["Value announced in full, e.g. '18:00' / '6:00 chiều'"],
        dims: "Wheel/segment row height 44px.",
        flutter: "TimePicker", web: "TimePicker", admin: "TimePicker"
      },
      {
        id: "member-picker", name: "MemberPicker",
        desc_en: "Select one or more family members as assignees.",
        desc_vi: "Chọn một hoặc nhiều thành viên gia đình làm người nhận.",
        props: ["members", "selected", "multiple", "onChange"],
        variants: ["single", "multiple"],
        states: ["default", "selected", "empty"],
        a11y: ["Selected members announced as a count and list"],
        dims: "Row height 56px.",
        flutter: "MemberPicker", web: "MemberPicker", admin: "MemberPicker"
      },
      {
        id: "priority-picker", name: "PriorityPicker",
        desc_en: "Select task priority: low, medium, high.",
        desc_vi: "Chọn độ ưu tiên công việc: thấp, trung bình, cao.",
        props: ["value", "onChange"],
        variants: ["segmented", "radio-list"],
        states: ["default", "selected"],
        a11y: ["Priority conveyed by label, not color alone"],
        dims: "Segment height 44px.",
        flutter: "PriorityPicker", web: "PriorityPicker", admin: "PriorityPicker"
      }
    ]
  },
  {
    id: "feedback", label_en: "Feedback", label_vi: "Phản hồi",
    items: [
      {
        id: "toast", name: "Toast",
        desc_en: "Brief confirmation after a completed action, auto-dismisses.",
        desc_vi: "Xác nhận ngắn sau một hành động, tự ẩn sau vài giây.",
        props: ["message", "variant", "duration"],
        variants: ["success", "error", "info"],
        states: ["entering", "visible", "exiting"],
        a11y: ["role=status / aria-live=polite, does not steal focus"],
        dims: "Height 48px, bottom offset 24px above nav.",
        flutter: "Toast", web: "Toast", admin: "Toast"
      },
      {
        id: "snackbar", name: "Snackbar",
        desc_en: "Toast variant with an inline action, e.g. Undo.",
        desc_vi: "Biến thể Toast có nút hành động đi kèm, ví dụ Hoàn tác.",
        props: ["message", "actionLabel", "onAction", "duration"],
        variants: ["default"],
        states: ["entering", "visible", "exiting"],
        a11y: ["role=status, action button reachable by keyboard before auto-dismiss"],
        dims: "Height 48px.",
        flutter: "Snackbar", web: "Snackbar", admin: "Snackbar"
      },
      {
        id: "empty-state", name: "EmptyState",
        desc_en: "Placeholder for lists/screens with no data yet.",
        desc_vi: "Trạng thái thay thế cho danh sách/màn hình chưa có dữ liệu.",
        props: ["title", "description", "actionLabel", "onAction"],
        variants: ["default"],
        states: ["default"],
        a11y: ["Heading level matches surrounding content hierarchy"],
        dims: "Centered, vertical padding 48px.",
        flutter: "EmptyState", web: "EmptyState", admin: "EmptyState"
      },
      {
        id: "error-state", name: "ErrorState",
        desc_en: "Full-section error with retry, used for failed loads.",
        desc_vi: "Lỗi toàn khối kèm nút thử lại, dùng khi tải dữ liệu thất bại.",
        props: ["title", "description", "onRetry"],
        variants: ["default", "offline"],
        states: ["default"],
        a11y: ["Error text is specific and actionable, not just 'Something went wrong'"],
        dims: "Centered, vertical padding 48px.",
        flutter: "ErrorState", web: "ErrorState", admin: "ErrorState"
      },
      {
        id: "skeleton", name: "Skeleton",
        desc_en: "Loading placeholder matching the shape of incoming content.",
        desc_vi: "Khối chờ tải có hình dạng giống nội dung sắp hiển thị.",
        props: ["shape", "width", "height"],
        variants: ["text", "row", "card", "avatar"],
        states: ["loading"],
        a11y: ["aria-hidden=true, container carries aria-busy=true while loading"],
        dims: "Matches target component dimensions.",
        flutter: "Skeleton", web: "Skeleton", admin: "Skeleton"
      }
    ]
  },
  {
    id: "ai", label_en: "AI", label_vi: "Trí tuệ nhân tạo",
    items: [
      {
        id: "ai-message", name: "AIMessage",
        desc_en: "Conversation bubble for user or assistant turns.",
        desc_vi: "Bong bóng hội thoại cho lượt của người dùng hoặc trợ lý.",
        props: ["role", "text", "timestamp"],
        variants: ["user", "assistant"],
        states: ["default"],
        a11y: ["Conversation is a log region (aria-live=polite) announcing new messages"],
        dims: "Max width 85% of conversation column.",
        flutter: "AIMessage", web: "AIMessage", admin: "AIMessage"
      },
      {
        id: "ai-suggestion", name: "AISuggestion",
        desc_en: "Lightweight proactive suggestion chip, tap opens AIActionCard.",
        desc_vi: "Gợi ý chủ động dạng chip nhẹ, chạm để mở AIActionCard.",
        props: ["text", "onPress"],
        variants: ["default"],
        states: ["default", "pressed"],
        a11y: ["role=button, accessible name is the full suggestion text"],
        dims: "Height 40px, radius pill.",
        flutter: "AISuggestion", web: "AISuggestion", admin: "AISuggestion"
      },
      {
        id: "ai-action-card", name: "AIActionCard",
        desc_en: "Proposed action from AI. Never mutates until the user confirms.",
        desc_vi: "Hành động do AI đề xuất. Không thực hiện thay đổi cho đến khi người dùng xác nhận.",
        props: ["title", "description", "actionType", "payloadSummary", "state", "onEdit", "onConfirm", "onCancel"],
        variants: ["default"],
        states: ["proposed", "confirmed", "executing", "completed", "failed", "cancelled"],
        a11y: ["State change announced via aria-live=polite", "Confirm is the only path to mutation — never automatic (per IMPLEMENTATION_RULES #10)"],
        dims: "Radius lg (12px), padding 16px.",
        flutter: "AIActionCard", web: "AIActionCard", admin: "AIActionCard"
      }
    ]
  }
];
