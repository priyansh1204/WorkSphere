import {db} from './db.js';
import nodemailer from 'nodemailer';
import {createHmac} from 'node:crypto';
const mail=nodemailer.createTransport({host:process.env.SMTP_HOST||'mailpit',port:Number(process.env.SMTP_PORT||1025),secure:process.env.SMTP_SECURE==='true',...(process.env.SMTP_USER?{auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASSWORD}}:{}),connectionTimeout:5000,socketTimeout:5000});
export async function enqueueWebhook(c,eventId){if(process.env.WEBHOOK_URL)await c.query("INSERT INTO integration_outbox(kind,payload) VALUES('webhook',$1)",[JSON.stringify({event_id:eventId})]);}
export async function deliver(){
 const c=await db.connect();try{await c.query('BEGIN');const {rows:[job]}=await c.query('SELECT * FROM integration_outbox WHERE delivered_at IS NULL AND attempts<5 AND next_attempt<=now() ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED');if(job){try{
 if(job.kind==='invitation'){await mail.sendMail({from:process.env.SMTP_FROM||'WorkSphere <no-reply@example.test>',to:job.payload.email,subject:'WorkSphere invitation',text:'Open WorkSphere and select Register. Invitation token: '+job.payload.token,messageId:`<invite-${job.id}@worksphere.test>`});}
 else if(job.kind==='webhook'){const body=JSON.stringify(job.payload);const r=await fetch(process.env.WEBHOOK_URL,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','X-WorkSphere-Signature':createHmac('sha256',process.env.WEBHOOK_SECRET).update(body).digest('hex'),'Idempotency-Key':String(job.id)},body,signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error('Webhook HTTP '+r.status);}
 else throw Error('Unknown integration');
 await c.query("UPDATE integration_outbox SET delivered_at=now(),payload=payload-'token' WHERE id=$1",[job.id]);
 }catch(e){await c.query("UPDATE integration_outbox SET attempts=attempts+1,next_attempt=now()+interval '30 seconds' WHERE id=$1",[job.id]);console.error('Integration delivery failed',job.id,e.name);}}
 await c.query('COMMIT');}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}
export function startDelivery(){async function tick(){try{await deliver()}catch(e){console.error('Integration poll failed',e.name)}finally{setTimeout(tick,3000)}}tick()}
