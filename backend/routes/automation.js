import {db} from '../db.js';
import {z} from 'zod';
export function registerAutomation(api,wrap,managers){
 api.get('/workflow',managers,wrap(async(req,res)=>{const {rows:[r]}=await db.query('SELECT overdue_reminders FROM workflow_rules WHERE org_id=$1',[req.user.org]);res.json(r||{overdue_reminders:false})}));
 api.put('/workflow',managers,wrap(async(req,res)=>{const x=z.object({overdue_reminders:z.boolean()}).strict().parse(req.body);await db.query('INSERT INTO workflow_rules VALUES($1,$2) ON CONFLICT(org_id) DO UPDATE SET overdue_reminders=excluded.overdue_reminders',[req.user.org,x.overdue_reminders]);res.json(x)}));
}
export async function reminders(){await db.query(`WITH claimed AS (INSERT INTO task_reminders(org_id,task_id,reminder_date) SELECT t.org_id,t.id,current_date FROM tasks t JOIN workflow_rules w ON w.org_id=t.org_id JOIN projects p ON p.org_id=t.org_id AND p.id=t.project_id WHERE p.status<>'ARCHIVED' AND w.overdue_reminders AND t.status<>'DONE' AND t.due_date<current_date ON CONFLICT DO NOTHING RETURNING org_id,task_id) INSERT INTO audit(org_id,task_id,action,details) SELECT c.org_id,c.task_id,'task.overdue',jsonb_build_object('after',jsonb_build_object('title',t.title)) FROM claimed c JOIN tasks t ON t.org_id=c.org_id AND t.id=c.task_id`)}
