from datetime import datetime
from typing import Literal
from fastapi import FastAPI
from pydantic import BaseModel
app=FastAPI(title='WorkSphere Analytics')
class Task(BaseModel):
    status: Literal['TODO','IN_PROGRESS','DONE']
    created_at: datetime
    updated_at: datetime
@app.get('/health')
def health(): return {'ok':True}
@app.post('/metrics')
def metrics(tasks:list[Task]):
    done=[t for t in tasks if t.status=='DONE']
    return {'total':len(tasks),'completed':len(done),'completion_percent':round(100*len(done)/len(tasks),2) if tasks else 0,'average_cycle_hours':round(sum((t.updated_at-t.created_at).total_seconds()/3600 for t in done)/len(done),2) if done else 0}
