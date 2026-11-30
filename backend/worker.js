import {reminders} from './routes/automation.js';
import { Queue, Worker } from 'bullmq';
import { db } from './db.js';
import {startDelivery,enqueueWebhook} from './integration-worker.js';

const connection = {
    host: process.env.REDIS_HOST || 'redis',
    port: 6379
};

const queue = new Queue('notifications', {
    connection
});

const worker = new Worker(
    'notifications',
    async job => {
        const c=await db.connect();try{await c.query('BEGIN');const result=await c.query(
            `INSERT INTO notifications(event_id, org_id, message)
             SELECT id, org_id, CASE action WHEN 'task.created' THEN 'Task created' WHEN 'task.deleted' THEN 'Task deleted' WHEN 'task.overdue' THEN 'Overdue reminder' ELSE 'Task updated' END || ': ' || COALESCE(details->'after'->>'title',details->'before'->>'title','Task #' || task_id::text,'Activity')
             FROM audit
             WHERE id = $1
             ON CONFLICT DO NOTHING`,
            [job.data.id]
        );
        if(result.rowCount)await enqueueWebhook(c,job.data.id);await c.query('COMMIT');}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
    },
    { connection }
);

worker.on('completed', job => {
    console.log(`Job ${job.id} completed successfully`);
});

worker.on('failed', (job, error) => {
    console.error('Job failed:', job?.id, error.message);
});

worker.on('error', error => {
    console.error('Worker error:', error.message);
});

queue.on('error', error => {
    console.error('Queue error:', error.message);
});

async function poll() {
    try {
        const { rows } = await db.query(`
            SELECT a.id
            FROM audit a
            LEFT JOIN notifications n
                ON n.event_id = a.id
            WHERE n.event_id IS NULL
            ORDER BY a.id
            LIMIT 100
        `);

        for (const row of rows) {
            await queue.add(
                'notify',
                { id: row.id },
                {
                    jobId: `event-${row.id}`,
                    attempts: 5,
                    removeOnComplete: true,
                    backoff: {
                        type: 'exponential',
                        delay: 1000
                    }
                }
            );
        }
    } catch (error) {
        console.error('Queue poll failed:', error.message);
    } finally {
        setTimeout(poll, 3000);
    }
}

console.log('WorkSphere notification worker started');

poll();
startDelivery();
async function reminderLoop(){try{await reminders()}catch(e){console.error("Reminder scan failed",e.code||e.name)}finally{setTimeout(reminderLoop,60000)}}
reminderLoop();
