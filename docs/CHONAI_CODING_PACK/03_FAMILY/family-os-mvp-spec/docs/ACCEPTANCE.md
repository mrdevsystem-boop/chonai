# FAMILY OS — ACCEPTANCE CRITERIA v1.0

## Task creation
Given a user belongs to Family A, when they create a task, it belongs to Family A and any assignee belongs to Family A.

## Task completion
Given a TODO task, when the user taps complete, UI updates optimistically and backend records COMPLETED. If API fails, UI rolls back and shows retry.

## Authorization
A user without task.update permission receives FORBIDDEN and the task remains unchanged.

## AI task creation
AI proposes a structured action. No mutation occurs before confirmation. After confirmation, backend validates permission, creates idempotently, emits notification and records audit.
