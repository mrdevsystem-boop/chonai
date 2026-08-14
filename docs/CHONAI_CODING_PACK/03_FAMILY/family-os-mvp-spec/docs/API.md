# FAMILY OS — API CONTRACT v1.0

Base: `/api/v1`

## Auth
POST /auth/request-otp
POST /auth/verify-otp
POST /auth/refresh
POST /auth/logout
GET /auth/me

## Family
GET/POST /families
GET/PATCH /families/:familyId
GET /families/:familyId/members
POST /families/:familyId/invitations
PATCH/DELETE /families/:familyId/members/:memberId

## Tasks
GET/POST /tasks
GET/PATCH/DELETE /tasks/:id
POST /tasks/:id/complete
POST /tasks/:id/reopen

## Calendar
GET/POST /calendar/events
GET/PATCH/DELETE /calendar/events/:id

## Checklists
GET/POST /checklists
GET/PATCH/DELETE /checklists/:id
POST /checklists/:id/items
PATCH/DELETE /checklists/:id/items/:itemId
POST /checklists/:id/items/:itemId/complete

## Shopping
GET/POST /shopping/lists
GET /shopping/lists/:id
POST /shopping/lists/:id/items
PATCH/DELETE /shopping/items/:itemId
POST /shopping/items/:itemId/complete

## AI
POST /ai/conversations
GET /ai/conversations
GET /ai/conversations/:id
POST /ai/conversations/:id/messages
GET /ai/actions/:id
POST /ai/actions/:id/confirm
POST /ai/actions/:id/cancel

## Response
Success: `{ "data": {}, "meta": { "requestId": "..." } }`
Error: `{ "error": { "code": "TASK_NOT_FOUND", "message": "Task not found", "requestId": "..." } }`
