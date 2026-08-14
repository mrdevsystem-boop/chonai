# FAMILY OS — UX SPEC v1.0

## Screens
Login/OTP; Home; Task List; Create Task; Task Detail; Calendar; Create Event; Checklist List; Checklist Detail; Shopping List; Add Shopping Item; AI Assistant; AI Action Confirmation; Notifications; Family Members; Invite Member; Settings; Profile.

## Global states
Loading, empty, success, error. Offline and permission-denied where relevant.

## Interaction
Task completion uses optimistic UI with rollback on failure. Forms preserve input on recoverable errors. Destructive actions require confirmation. AI mutations require explicit confirmation.
