from datetime import datetime, date, timezone
from typing import Literal
from collections import Counter
import os, secrets
from fastapi import FastAPI, Header, HTTPException, Depends
from pydantic import BaseModel
app=FastAPI(title='WorkSphere Analytics')
class Task(BaseModel):
    status: Literal['TODO','IN_PROGRESS','DONE']
    created_at: datetime
    updated_at: datetime
    project_id: int | None = None
    assigned_to: int | None = None
    due_date: datetime | date | None = None
@app.get('/health')
def health(): return {'ok':True}
def authenticate(x_service_key: str = Header(default='')):
    expected=os.environ.get('ANALYTICS_KEY')
    if not expected or not secrets.compare_digest(x_service_key,expected):
        raise HTTPException(401,'Invalid service credentials')
@app.get('/ready')
def ready(): return {'ok':bool(os.environ.get('ANALYTICS_KEY'))}
@app.post('/metrics', dependencies=[Depends(authenticate)])
def metrics(tasks:list[Task]):
    done=[t for t in tasks if t.status=='DONE']
    today=datetime.now(timezone.utc).date()
    def overdue(t):
        d=t.due_date.date() if isinstance(t.due_date,datetime) else t.due_date
        return t.status!='DONE' and d is not None and d<today
    groups={}
    for t in tasks:
        if t.project_id is not None:
            g=groups.setdefault(t.project_id,{'total':0,'completed':0,'overdue':0})
            g['total']+=1;g['completed']+=int(t.status=='DONE');g['overdue']+=int(overdue(t))
    return {'total':len(tasks),'completed':len(done),'completion_percent':round(100*len(done)/len(tasks),2) if tasks else 0,'average_cycle_hours':round(sum((t.updated_at-t.created_at).total_seconds()/3600 for t in done)/len(done),2) if done else 0,'overdue':sum(map(overdue,tasks)),'status_counts':dict(Counter(t.status for t in tasks)),'workload':dict(Counter(str(t.assigned_to) for t in tasks if t.assigned_to is not None and t.status!='DONE')),'projects':groups}
