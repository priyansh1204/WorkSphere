import {db} from '../db.js';
import {z} from 'zod';
import {Client} from 'minio';
import {randomUUID} from 'node:crypto';
const storage=new Client({endPoint:'minio',port:8333,useSSL:false,accessKey:process.env.MINIO_USER||'worksphere',secretKey:process.env.MINIO_PASSWORD||'local-storage-demo-only'});
const bucket='attachments';
const id=z.coerce.number().int().positive();
export function registerIntegrations(api,wrap,managers){
 api.get('/events',wrap(async(req,res)=>{
  res.set({'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'});res.flushHeaders();
  let closed=false;res.on('close',()=>{closed=true});
  const end=Date.now()+25000;let previous='';
  while(!closed&&Date.now()<end){
   const active=await db.query('SELECT 1 FROM sessions WHERE id=$1 AND expires>now()',[req.user.sid]);if(!active.rowCount)break;
   const {rows:[state]}=await db.query(`SELECT (SELECT md5(COALESCE(string_agg(row_to_json(t)::text,',' ORDER BY id),'')) FROM tasks t WHERE org_id=$1) AS tasks,(SELECT md5(COALESCE(string_agg(row_to_json(p)::text,',' ORDER BY id),'')) FROM projects p WHERE org_id=$1) AS projects,(SELECT max(event_id) FROM notifications WHERE org_id=$1) AS notifications`,[req.user.org]);
   const current=JSON.stringify(state);if(current!==previous&&!closed){res.write('data: '+current+'\n\n');previous=current;}else if(!closed)res.write(': heartbeat\n\n');
   await new Promise(r=>setTimeout(r,2000));
  }if(!closed)res.end();
 }));
 api.get('/tasks/:id/attachments',wrap(async(req,res)=>res.json((await db.query('SELECT id,file_name,created_at FROM attachments WHERE org_id=$1 AND task_id=$2 ORDER BY id',[req.user.org,id.parse(req.params.id)])).rows)));
 api.post('/tasks/:id/attachments',managers,wrap(async(req,res)=>{
  const task=id.parse(req.params.id);const x=z.object({file_name:z.string().min(1).max(150).regex(/^[a-zA-Z0-9_. -]+$/),data:z.string().min(1).max(60000).regex(/^[A-Za-z0-9+/]+={0,2}$/)}).parse(req.body);
  if(!(await db.query('SELECT 1 FROM tasks WHERE org_id=$1 AND id=$2',[req.user.org,task])).rowCount)return res.sendStatus(404);
  const bytes=Buffer.from(x.data,'base64');if(!bytes.length||bytes.length>45000)return res.sendStatus(400);
  if(!await storage.bucketExists(bucket)){try{await storage.makeBucket(bucket)}catch(e){if(!await storage.bucketExists(bucket))throw e}}
  const key=`${req.user.org}/${randomUUID()}`;await storage.putObject(bucket,key,bytes,bytes.length,{'Content-Type':'application/octet-stream'});
  try{const {rows:[row]}=await db.query('INSERT INTO attachments(org_id,task_id,uploaded_by,file_name,storage_key) VALUES($1,$2,$3,$4,$5) RETURNING id,file_name',[req.user.org,task,req.user.id,x.file_name,key]);res.status(201).json(row)}catch(e){await storage.removeObject(bucket,key);throw e}
 }));
 api.get('/attachments/:id',wrap(async(req,res)=>{const {rows:[row]}=await db.query('SELECT * FROM attachments WHERE org_id=$1 AND id=$2',[req.user.org,id.parse(req.params.id)]);if(!row)return res.sendStatus(404);const stream=await storage.getObject(bucket,row.storage_key);res.attachment(row.file_name);res.type('application/octet-stream');stream.on('error',()=>res.destroy());stream.pipe(res)}));
}
