# Session security upgrade
Migration 003 invalidates old refresh tokens; all users must sign in again. No project/task records are deleted. Sessions expire seven days after login; refresh rotates the token without extending that deadline. Logout deletes the session and cascades to its refresh token. Audit access is restricted to owner, manager and auditor. New notification messages include task titles. Expired invitations are displayed as EXPIRED without changing stored status. Existing notifications remain unchanged.

Validation: JavaScript syntax checks only; run integration tests against the local Docker deployment. Email, object storage, webhooks, SSE, full role tests and production deployment are not included in this patch.
