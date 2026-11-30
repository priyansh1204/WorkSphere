import {db} from './db.js';
export async function remind(){await db.query(`INSERT INTO task_reminders(org_id,task_id,due_date,message) SELECT org_id,id,due_date,'Overdue: '||title FROM tasks WHERE status<>'DONE' AND due_date<CURRENT_DATE ON CONFLICT DO NOTHING`)}
export function startReminders(){async function tick(){try{await remind()}catch(e){console.error('Reminder scan failed',e.name)}finally{setTimeout(tick,60000)}}void tick()}
