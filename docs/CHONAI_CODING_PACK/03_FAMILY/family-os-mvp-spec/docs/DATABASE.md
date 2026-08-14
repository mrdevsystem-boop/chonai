# FAMILY OS — DATABASE v1.0

## Tables
users, families, family_members, family_invitations,
calendar_events, event_members,
tasks, task_events,
checklists, checklist_items,
shopping_lists, shopping_items,
products, product_offers,
ai_conversations, ai_messages, ai_actions, ai_tool_calls,
notifications, notification_preferences, audit_logs.

## Common
UUID ids; UTC timestamps; use deleted_at only for appropriate soft deletes.

## Indexes
tasks(family_id,status), tasks(family_id,assignee_id), tasks(family_id,due_at),
calendar_events(family_id,start_at), checklist_items(checklist_id,position).

## Enums
Task: TODO, IN_PROGRESS, COMPLETED, CANCELLED.
Priority: LOW, NORMAL, HIGH, URGENT.
Shopping: NEEDED, IN_CART, PURCHASED, CANCELLED.
AI action: PROPOSED, CONFIRMED, EXECUTING, COMPLETED, FAILED, CANCELLED.
