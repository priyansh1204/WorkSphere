# Completion checkpoint

Run the capstone script from the host with Node 22 or copy it into the API container. It creates a new fictional project and task, leaves them for evidence, and uses two distinct users in the same organization plus a second tenant. It checks one notification appears, not actual duplicate-job replay. Run only on the local demo database.

OpenAPI route inventory: http://localhost:4000/openapi.json. Import backend/openapi.json into Swagger Editor for interactive documentation; FastAPI has /docs internally. Import docs/WorkSphere.postman_collection.json into Postman; set local variables and run requests individually. Do not export live tokens. The spec is an initial inventory, not exhaustive response/request schemas.

Advanced CSV processor: python productivity.py events.csv (actor,action,created_at). Explicit task.completed events are counted; current raw audit exports require transformation of before/after status into completion events. Counts are activity indicators, not employee performance ratings.

Remaining: actual capstone run, duplicate replay, webhook test, full role and UI tests, complete API schemas, advanced analytics, production HTTPS and monitoring, backup/restore drill, GitHub PR/branch protection and CI evidence, final demo. No production deployment is claimed.
