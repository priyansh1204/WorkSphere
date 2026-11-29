# Local API
Base: http://localhost:4000/api/v1
POST /login {email,password}; returns access and refresh.
POST /refresh {refresh}; rotates tokens. POST /logout {refresh}.
Other endpoints require Authorization: Bearer ACCESS_TOKEN.
GET /me, /projects, /tasks, /audit, /notifications, /analytics.
POST /projects {name}; POST /tasks {project_id,title}.
PATCH /tasks/:id {status,version}; stale version returns 409.
GET /tasks/:id/comments; POST /tasks/:id/comments {body}.
List endpoints support offset (100 rows per page).
