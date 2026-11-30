import { registerAutomation } from './routes/automation.js';
import { registerIntegrations } from './routes/integrations.js';
import { migrate } from './migrate.js';
import { registerCoreRoutes } from './routes/core.js';
import { registerProjectRoutes } from './routes/projects.js';
import { registerEmployeeRoutes } from './routes/employees.js';
import { registerTaskRoutes } from './routes/tasks.js';
import { registerPublicRegistrationRoutes } from './routes/registration.js';
import express from 'express'; import cors from 'cors'; import helmet from 'helmet'; import rateLimit from 'express-rate-limit'; import jwt from 'jsonwebtoken'; import bcrypt from 'bcryptjs'; import crypto from 'node:crypto'; import {z} from 'zod'; import {db} from './db.js'; import {taskUpdate,name} from './validation.js';
const app=express(); const secret=process.env.JWT_SECRET; if(!secret||secret.length<32) throw Error('JWT_SECRET too short');
app.use(helmet(),cors({origin:process.env.FRONTEND_ORIGIN || 'http://localhost:3000'}),express.json({limit:'64kb'}));
app.use((req,res,next)=>{res.set('X-Request-ID',crypto.randomUUID());next()});
const wrap = f => (req, res, next) =>
  Promise.resolve()
    .then(() => f(req, res, next))
    .catch(next);
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
async function tokens(c,u,o,sid=crypto.randomUUID(),create=true){
 if(create) await c.query("INSERT INTO sessions VALUES($1,$2,$3,now()+interval '7 days')",[sid,u,o]);
 const refresh=crypto.randomBytes(32).toString('hex');
 await c.query("INSERT INTO refresh_tokens(hash,user_id,org_id,expires,session_id) SELECT $1,$2,$3,expires,id FROM sessions WHERE id=$4",[hash(refresh),u,o,sid]);
 return {access:jwt.sign({sub:u,org:o,sid},secret,{expiresIn:'15m',algorithm:'HS256'}),refresh};
}
app.get('/openapi.json',(req,res)=>res.sendFile('openapi.json',{root:process.cwd()}));
app.get('/health',wrap(async(req,res)=>{await db.query('SELECT 1');res.json({ok:true})}));
const api=express.Router();app.use('/api/v1',api);
registerPublicRegistrationRoutes(api, wrap);
api.post('/login',rateLimit({windowMs:60000,limit:20}),wrap(async(req,res)=>{const x=z.object({email:z.string().email(),password:z.string().max(200)}).parse(req.body);const {rows:[u]}=await db.query('SELECT u.*,m.org_id FROM users u JOIN memberships m ON m.id=u.id WHERE email=$1 ORDER BY org_id LIMIT 1',[x.email]);if(!u||!await bcrypt.compare(x.password,u.password))return res.status(401).json({error:'Invalid credentials'});res.json(await tokens(db,u.id,u.org_id));}));
api.post('/refresh',wrap(async(req,res)=>{const r=z.string().length(64).parse(req.body.refresh);const c=await db.connect();try{await c.query('BEGIN');const {rows:[t]}=await c.query('DELETE FROM refresh_tokens WHERE hash=$1 AND expires>now() RETURNING *',[hash(r)]);if(!t){await c.query('ROLLBACK');return res.sendStatus(401)}const out=await tokens(c,t.user_id,t.org_id,t.session_id,false);await c.query('COMMIT');res.json(out)}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}));
api.post('/logout',wrap(async(req,res)=>{await db.query('DELETE FROM sessions WHERE id IN (SELECT session_id FROM refresh_tokens WHERE hash=$1)',[hash(z.string().length(64).parse(req.body.refresh))]);res.sendStatus(204)}));
api.use(wrap(async(req,res,next)=>{let t;try{t=jwt.verify(req.headers.authorization?.split(' ')[1]||'',secret,{algorithms:['HS256']});if(!t.sid)return res.sendStatus(401)}catch{return res.sendStatus(401)}const {rows:[m]}=await db.query('SELECT m.role,u.platform_admin FROM memberships m JOIN users u ON u.id=m.id JOIN sessions s ON s.org_id=m.org_id AND s.user_id=m.id WHERE m.org_id=$1 AND m.id=$2 AND s.id=$3 AND s.expires>now()',[t.org,t.sub,t.sid]);if(!m)return res.sendStatus(401);req.user={id:t.sub,org:t.org,role:m.role,platform_admin:m.platform_admin,sid:t.sid};next()}));
const managers=(req,res,next)=>['owner','manager'].includes(req.user.role)?next():res.sendStatus(403);
const writers=(req,res,next)=>req.user.role!=='auditor'?next():res.sendStatus(403);
registerIntegrations(api, wrap, managers);
registerAutomation(api,wrap,managers);
api.get('/platform/organizations',wrap(async(req,res)=>{if(!req.user.platform_admin)return res.sendStatus(403);res.json((await db.query('SELECT o.id,o.name,(SELECT count(*) FROM memberships m WHERE m.org_id=o.id)::int AS members,(SELECT count(*) FROM projects p WHERE p.org_id=o.id)::int AS projects FROM organizations o ORDER BY o.id LIMIT 100')).rows)}));
registerCoreRoutes(api, wrap, managers);
registerProjectRoutes(api, wrap, managers);
registerEmployeeRoutes(api, wrap, managers);
registerTaskRoutes(api, wrap, managers, writers);
for(const table of ['projects','audit','notifications'])api.get('/'+table,(req,res,next)=>table==='audit'&&req.user.role==='member'?res.sendStatus(403):next(),wrap(async(req,res)=>{const offset=z.coerce.number().int().min(0).max(100000).default(0).parse(req.query.offset);res.json((await db.query(`SELECT * FROM ${table} WHERE org_id=$1 ${table==='projects'&&req.query.include_archived!=='true'?"AND status<>'ARCHIVED'":''} ORDER BY ${table==='notifications'?'event_id':'id'} DESC LIMIT 100 OFFSET $2`,[req.user.org,offset])).rows)}));
api.get('/me', (req,res)=>res.json({id:req.user.id,org:req.user.org,role:req.user.role,platform_admin:req.user.platform_admin}));
api.post('/tasks/:id/comments',writers,wrap(async(req,res)=>{const id=z.coerce.number().int().positive().parse(req.params.id);res.status(201).json((await db.query('INSERT INTO comments(org_id,task_id,author,body) VALUES($1,$2,$3,$4) RETURNING *',[req.user.org,id,req.user.id,name.parse(req.body.body)])).rows[0])}));
api.get('/tasks/:id/comments',wrap(async(req,res)=>res.json((await db.query('SELECT * FROM comments WHERE org_id=$1 AND task_id=$2 ORDER BY id LIMIT 100',[req.user.org,z.coerce.number().int().positive().parse(req.params.id)])).rows)));
api.get('/analytics',wrap(async(req,res)=>{const {rows}=await db.query('SELECT status,created_at,updated_at,project_id,assigned_to,due_date FROM tasks t WHERE org_id=$1 AND EXISTS (SELECT 1 FROM projects p WHERE p.org_id=t.org_id AND p.id=t.project_id AND p.status<>\'ARCHIVED\') LIMIT 10000',[req.user.org]);const r=await fetch(process.env.ANALYTICS_URL+'/metrics',{method:'POST',headers:{'Content-Type':'application/json','X-Service-Key':process.env.ANALYTICS_KEY||secret},body:JSON.stringify(rows),signal:AbortSignal.timeout(5000)});if(!r.ok)return res.sendStatus(502);res.json(await r.json())}));
app.use((err,req,res,next)=>{if(res.headersSent){res.end();return;}console.error(JSON.stringify({requestId:res.get('X-Request-ID'),code:err.code||err.name}));res.status(err instanceof z.ZodError||err.code==='23503'?400:500).json({error:err instanceof z.ZodError||err.code==='23503'?'Invalid input':'Request failed'})});
async function seed(){for(const [email,org] of [['owner@example.test',1],['other@example.test',2]]){const p=await bcrypt.hash(process.env.DEMO_PASSWORD,10);await db.query('INSERT INTO users(email,password) VALUES($1,$2) ON CONFLICT(email) DO NOTHING',[email,p]);await db.query("INSERT INTO memberships SELECT $1,id,'owner' FROM users WHERE email=$2 ON CONFLICT DO NOTHING",[org,email])}}await migrate();if(process.env.SEED_DEMO!=='false')await seed();app.listen(4000);
