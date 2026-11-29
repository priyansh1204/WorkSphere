import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const base=process.env.API_BASE || 'http://localhost:4000/api/v1';
const password=process.env.DEMO_PASSWORD;
assert(password,'Set DEMO_PASSWORD in environment');
async function request(path,method='GET',body,token){
 const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const text=await r.text();let data;try{data=JSON.parse(text)}catch{data=text}return {status:r.status,data};
}
async function login(email,pw=password){const r=await request('/login','POST',{email,password:pw});assert.equal(r.status,200);return r.data;}
const a=await login('owner@example.test'), b=await login('other@example.test');
const manager=await login(process.env.MANAGER_EMAIL || 'ananya.verma@example.test',process.env.MANAGER_PASSWORD);
assert.notEqual((await request('/me','GET',undefined,a.access)).data.id,(await request('/me','GET',undefined,manager.access)).data.id);
assert.equal((await request('/projects')).status,401);
const p=await request('/projects','POST',{name:'Capstone '+randomUUID()},a.access);assert.equal(p.status,201);
const t=await request('/tasks','POST',{project_id:p.data.id,title:'Concurrent update test'},a.access);assert.equal(t.status,201);
const path='/tasks/'+t.data.id;
assert.equal((await request(path,'GET',undefined,b.access)).status,404);
assert.equal((await request(path,'PATCH',{status:'DONE',version:t.data.version},b.access)).status,404);
assert.equal((await request(path,'PATCH',{status:'INVALID',version:t.data.version},a.access)).status,400);
const results=await Promise.all([request(path,'PATCH',{status:'DONE',version:t.data.version},a.access),request(path,'PATCH',{status:'IN_PROGRESS',version:t.data.version},manager.access)]);
assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
const final=await request(path,'GET',undefined,a.access);assert.equal(final.data.version,t.data.version+1);assert.equal(final.data.status,results.find(r=>r.status===200).data.status);
const audit=await request('/audit','GET',undefined,a.access);assert.equal(audit.status,200);
const events=audit.data.filter(e=>Number(e.task_id)===t.data.id);assert.equal(events.filter(e=>e.action==='task.updated').length,1);assert.equal(events.filter(e=>e.action==='task.created').length,1);
const event=events.find(e=>e.action==='task.updated');assert.equal(event.details.before.version,t.data.version);assert.equal(event.details.after.version,final.data.version);
let notifications=[];for(let i=0;i<20;i++){const n=await request('/notifications','GET',undefined,a.access);assert.equal(n.status,200);notifications=n.data.filter(n=>String(n.event_id)===String(event.id));if(notifications.length)break;await new Promise(r=>setTimeout(r,1000));}
assert.equal(notifications.length,1);
console.log(JSON.stringify({project:p.data.id,task:t.data.id,concurrent_statuses:results.map(r=>r.status),final_version:final.data.version,audit_events:events.length,notification_count:notifications.length,tenant_isolation:'PASS',invalid_input:'PASS',missing_auth:'PASS'},null,2));
for(const session of [a,b,manager])await request('/logout','POST',{refresh:session.refresh});
