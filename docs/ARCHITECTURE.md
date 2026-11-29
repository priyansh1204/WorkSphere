# Architecture

```mermaid
flowchart LR
 B[Browser] --> N[Next.js]
 N --> E[Express REST and SSE]
 E --> P[(PostgreSQL)]
 E --> A[FastAPI analytics]
 E --> S[(SeaweedFS S3)]
 P --> W[Worker]
 W <--> R[(Redis BullMQ)]
 W --> P
 W --> M[Mailpit SMTP]
 W --> H[Optional webhook receiver]
```

```mermaid
erDiagram
 ORGANIZATIONS ||--o{ MEMBERSHIPS : owns
 USERS ||--o{ MEMBERSHIPS : joins
 ORGANIZATIONS ||--o{ PROJECTS : owns
 ORGANIZATIONS ||--o{ TEAMS : owns
 ORGANIZATIONS ||--o{ INVITATIONS : issues
 TEAMS ||--o{ TEAM_MEMBERS : contains
 MEMBERSHIPS ||--o{ TEAM_MEMBERS : joins
 PROJECTS ||--o{ MILESTONES : contains
 PROJECTS ||--o{ TASKS : contains
 TASKS ||--o{ COMMENTS : contains
 TASKS ||--o{ ATTACHMENTS : contains
 USERS ||--o{ SESSIONS : authenticates
 SESSIONS ||--o{ REFRESH_TOKENS : rotates
 AUDIT ||--o| NOTIFICATIONS : generates
```

```mermaid
sequenceDiagram
 participant A as Owner
 participant B as Manager
 participant API as Express
 participant DB as PostgreSQL
 participant W as Worker
 A->>API: PATCH task version N
 B->>API: PATCH task version N
 API->>DB: Lock and compare version
 DB-->>API: Commit version N+1 and audit
 API-->>A: 200
 API->>DB: Lock and compare version
 DB-->>API: Version mismatch
 API-->>B: 409
 W->>DB: Insert notification keyed by audit ID
```

Either writer can win. Tenant ownership is enforced by scoped SQL and composite foreign keys; the database is not exposed on a host port. The worker polls audit and integration outbox records. Email and webhook delivery are at least once, not exactly once. The analytics service receives tenant-filtered task snapshots (maximum 10,000). SSE polls database fingerprints; it is not a Redis pub/sub implementation.
