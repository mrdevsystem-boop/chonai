# FAMILY OS — AI SPEC v1.0

AI is an intelligent layer over domain services, not a database agent.

## Tools
calendar.search, calendar.create_event, calendar.update_event,
task.create, task.update, task.complete,
checklist.create, checklist.add_item,
shopping.create_item, shopping.search, shopping.compare.

Every tool declares input/output schema, permission, confirmation policy and idempotency.

Read actions may execute when permitted. Mutations require validation and appropriate confirmation. Delete, purchase and payment actions always require explicit confirmation.

Example:
“Nhắc Minh mua sữa ngày mai lúc 6 giờ.”
-> structured task.create proposal
-> user reviews/edits
-> confirm
-> permission -> idempotency -> TaskService -> notification -> audit.

Never send the whole database to the model. Treat external/user content as untrusted data.
