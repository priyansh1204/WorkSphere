from fastapi.testclient import TestClient
import os
from main import app
os.environ.setdefault("ANALYTICS_KEY","test-only-key")
client=TestClient(app,headers={"X-Service-Key":os.environ["ANALYTICS_KEY"]})
def test_empty(): assert client.post('/metrics',json=[]).json()['total']==0
def test_invalid(): assert client.post('/metrics',json=[{'status':'bad'}]).status_code==422

def test_workload():
    task={'status':'TODO','created_at':'2026-01-01T00:00:00Z','updated_at':'2026-01-01T00:00:00Z','assigned_to':7,'project_id':2,'due_date':'2000-01-01'}
    r=client.post('/metrics',json=[task]).json()
    assert r['overdue']==1 and r['workload']=={'7':1} and r['projects']['2']['total']==1

def test_auth(): assert TestClient(app).post("/metrics",json=[]).status_code==401
