import { registerCoreRoutes } from './routes/core.js';
import { registerProjectRoutes } from './routes/projects.js';
import { registerEmployeeRoutes } from './routes/employees.js';
import { registerPublicRegistrationRoutes } from './routes/registration.js';
import express from 'express'; import cors from 'cors'; import helmet from 'helmet'; import rateLimit from 'express-rate-limit'; import jwt from 'jsonwebtoken'; import bcrypt from 'bcryptjs'; import crypto from 'node:crypto'; import {z} from 'zod'; import {db} from './db.js'; import {taskUpdate,name} from './validation.js';
const app=express(); const secret=process.env.JWT_SECRET; if(!secret||secret.length<32) throw Error('JWT_SECRET too short');
app.use(helmet(),cors({origin:'http://localhost:3000'}),express.json({limit:'64kb'}));
app.use((req,res,next)=>{res.set('X-Request-ID',crypto.randomUUID());next()});
const wrap = f => (req, res, next) =>
  Promise.resolve()
    .then(() => f(req, res, next))
    .catch(next);
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
async function tokens(c,u,o){const refresh=crypto.randomBytes(32).toString('hex');await c.query("INSERT INTO refresh_tokens VALUES($1,$2,$3,now()+interval '7 days')",[hash(refresh),u,o]);return {access:jwt.sign({sub:u,org:o},secret,{expiresIn:'15m'}),refresh};}
app.get('/health',wrap(async(req,res)=>{await db.query('SELECT 1');res.json({ok:true})}));
const api=express.Router();app.use('/api/v1',api);
registerPublicRegistrationRoutes(api, wrap);
api.post('/login',rateLimit({windowMs:60000,limit:20}),wrap(async(req,res)=>{const x=z.object({email:z.string().email(),password:z.string().max(200)}).parse(req.body);const {rows:[u]}=await db.query('SELECT u.*,m.org_id FROM users u JOIN memberships m ON m.id=u.id WHERE email=$1 ORDER BY org_id LIMIT 1',[x.email]);if(!u||!await bcrypt.compare(x.password,u.password))return res.status(401).json({error:'Invalid credentials'});res.json(await tokens(db,u.id,u.org_id));}));
api.post('/refresh',wrap(async(req,res)=>{const r=z.string().length(64).parse(req.body.refresh);const c=await db.connect();try{await c.query('BEGIN');const {rows:[t]}=await c.query('DELETE FROM refresh_tokens WHERE hash=$1 AND expires>now() RETURNING *',[hash(r)]);if(!t){await c.query('ROLLBACK');return res.sendStatus(401)}const out=await tokens(c,t.user_id,t.org_id);await c.query('COMMIT');res.json(out)}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}));
api.post('/logout',wrap(async(req,res)=>{await db.query('DELETE FROM refresh_tokens WHERE hash=$1',[hash(z.string().length(64).parse(req.body.refresh))]);res.sendStatus(204)}));
api.use(wrap(async(req,res,next)=>{let t;try{t=jwt.verify(req.headers.authorization?.split(' ')[1]||'',secret)}catch{return res.sendStatus(401)}const {rows:[m]}=await db.query('SELECT role FROM memberships WHERE org_id=$1 AND id=$2',[t.org,t.sub]);if(!m)return res.sendStatus(403);req.user={id:t.sub,org:t.org,role:m.role};next()}));
const managers=(req,res,next)=>['owner','manager'].includes(req.user.role)?next():res.sendStatus(403);
const writers=(req,res,next)=>req.user.role!=='auditor'?next():res.sendStatus(403);
registerCoreRoutes(api, wrap, managers);
registerProjectRoutes(api, wrap, managers);
registerEmployeeRoutes(api, wrap, managers);
for(const table of ['projects','tasks','audit','notifications'])api.get('/'+table,wrap(async(req,res)=>{const offset=z.coerce.number().int().min(0).max(100000).default(0).parse(req.query.offset);res.json((await db.query(`SELECT * FROM ${table} WHERE org_id=$1 ORDER BY ${table==='notifications'?'event_id':'id'} DESC LIMIT 100 OFFSET $2`,[req.user.org,offset])).rows)}));
api.get('/me', (req,res)=>res.json(req.user));
api.post('/tasks',managers,wrap(async(req,res)=>{const x=z.object({project_id:z.number().int().positive(),title:name}).parse(req.body);res.status(201).json((await db.query('INSERT INTO tasks(org_id,project_id,title) VALUES($1,$2,$3) RETURNING *',[req.user.org,x.project_id,x.title])).rows[0])}));
api.patch('/tasks/:id',writers,wrap(async(req,res)=>{const x=taskUpdate.parse(req.body),id=z.coerce.number().int().positive().parse(req.params.id),c=await db.connect();try{await c.query('BEGIN');const {rows:[old]}=await c.query('SELECT * FROM tasks WHERE org_id=$1 AND id=$2 FOR UPDATE',[req.user.org,id]);if(!old||old.version!==x.version){await c.query('ROLLBACK');return res.status(old?409:404).json({error:old?'Refresh task and retry':'Not found'})}const {rows:[t]}=await c.query('UPDATE tasks SET status=$1,version=version+1,updated_at=now() WHERE org_id=$2 AND id=$3 RETURNING *',[x.status,req.user.org,id]);await c.query('INSERT INTO audit(org_id,actor,task_id,action,details) VALUES($1,$2,$3,$4,$5)',[req.user.org,req.user.id,id,'task.updated',JSON.stringify({before:old,after:t})]);await c.query('COMMIT');res.json(t)}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}));
api.post('/tasks/:id/comments',writers,wrap(async(req,res)=>{const id=z.coerce.number().int().positive().parse(req.params.id);res.status(201).json((await db.query('INSERT INTO comments(org_id,task_id,author,body) VALUES($1,$2,$3,$4) RETURNING *',[req.user.org,id,req.user.id,name.parse(req.body.body)])).rows[0])}));
api.get('/tasks/:id/comments',wrap(async(req,res)=>res.json((await db.query('SELECT * FROM comments WHERE org_id=$1 AND task_id=$2 ORDER BY id LIMIT 100',[req.user.org,z.coerce.number().int().positive().parse(req.params.id)])).rows)));
api.get('/analytics',wrap(async(req,res)=>{const {rows}=await db.query('SELECT status,created_at,updated_at FROM tasks WHERE org_id=$1 LIMIT 10000',[req.user.org]);const r=await fetch(process.env.ANALYTICS_URL+'/metrics',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(rows),signal:AbortSignal.timeout(5000)});if(!r.ok)return res.sendStatus(502);res.json(await r.json())}));
app.use((err,req,res,next)=>{console.error(JSON.stringify({requestId:res.get('X-Request-ID'),code:err.code||err.name}));res.status(err instanceof z.ZodError||err.code==='23503'?400:500).json({error:err instanceof z.ZodError||err.code==='23503'?'Invalid input':'Request failed'})});
async function seed(){for(const [email,org] of [['owner@example.test',1],['other@example.test',2]]){const p=await bcrypt.hash(process.env.DEMO_PASSWORD,10);await db.query('INSERT INTO users(email,password) VALUES($1,$2) ON CONFLICT(email) DO NOTHING',[email,p]);await db.query("INSERT INTO memberships SELECT $1,id,'owner' FROM users WHERE email=$2 ON CONFLICT DO NOTHING",[org,email])}}await seed();app.listen(4000);
