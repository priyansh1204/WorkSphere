from fastapi.testclient import TestClient
from main import app
client=TestClient(app)
def test_empty(): assert client.post('/metrics',json=[]).json()['total']==0
def test_invalid(): assert client.post('/metrics',json=[{'status':'bad'}]).status_code==422
