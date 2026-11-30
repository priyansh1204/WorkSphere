import { z } from 'zod';
import { db } from '../db.js';

export function registerTaskRoutes(api, wrap, managers, writers) {

    const idSchema = z.coerce.number().int().positive();

    const statusSchema = z.enum([
        'TODO', 'IN_PROGRESS', 'DONE'
    ]);

    const prioritySchema = z.enum([
        'LOW', 'MEDIUM', 'HIGH', 'URGENT'
    ]);

    const taskSchema = z.object({
        title: z.string().trim().min(1).max(200),
        description: z.string().max(5000).nullable().optional(),
        status: statusSchema,
        priority: prioritySchema,
        assigned_to: z.number().int().positive().nullable().optional(),
        milestone_id: z.number().int().positive().nullable().optional(),
        parent_task_id: z.number().int().positive().nullable().optional(),
        start_date: z.string().date().nullable().optional(),
        due_date: z.string().date().nullable().optional()
    });

    // List and filter organization tasks
    api.get('/tasks', wrap(async (req, res) => {

        const filters = z.object({
            project_id: idSchema.optional(),
            assigned_to: idSchema.optional(),
            status: statusSchema.optional(),
            priority: prioritySchema.optional(),
            search: z.string().max(200).optional(),
            limit: z.coerce.number().int().min(1).max(100).default(100),
            offset: z.coerce.number().int().min(0).max(100000).default(0)
        }).parse(req.query);

        const values = [req.user.org];
        const conditions = ['t.org_id = $1'];
        if (req.query.include_archived !== 'true') conditions.push("p.status <> 'ARCHIVED'");

        for (const field of [
            'project_id', 'assigned_to', 'status', 'priority'
        ]) {
            if (filters[field] !== undefined) {
                values.push(filters[field]);
                conditions.push(`t.${field} = $${values.length}`);
            }
        }

        if (filters.search) {
            values.push(`%${filters.search}%`);
            conditions.push(
                `(t.title ILIKE $${values.length}
                OR t.description ILIKE $${values.length})`
            );
        }

        values.push(filters.limit, filters.offset);

        const { rows } = await db.query(
            `SELECT t.*, u.email AS assignee_email,
                    p.name AS project_name
             FROM tasks t
             JOIN projects p
               ON p.id=t.project_id AND p.org_id=t.org_id
             LEFT JOIN users u ON u.id=t.assigned_to
             WHERE ${conditions.join(' AND ')}
             ORDER BY t.id DESC
             LIMIT $${values.length - 1}
             OFFSET $${values.length}`,
            values
        );

        res.json(rows);
    }));

    // Retrieve an individual task
    api.get('/tasks/:id', wrap(async (req, res) => {

        const id = idSchema.parse(req.params.id);

        const { rows } = await db.query(
            `SELECT * FROM tasks
             WHERE org_id=$1 AND id=$2`,
            [req.user.org, id]
        );

        if (!rows.length) return res.sendStatus(404);

        res.json(rows[0]);
    }));

    // Create an advanced task
    api.post('/tasks', managers, wrap(async (req, res) => {

        const data = taskSchema.extend({status: statusSchema.default('TODO'), priority: prioritySchema.default('MEDIUM'),
            project_id: z.number().int().positive()
        }).parse(req.body);

        if (data.start_date && data.due_date &&
            data.due_date < data.start_date) {
            return res.status(400).json({
                error: 'Due date cannot precede start date'
            });
        }

        const c = await db.connect();

        try {
            await c.query('BEGIN');
            await c.query('SELECT id FROM organizations WHERE id=$1 FOR UPDATE',[req.user.org]);
            const project=await c.query('SELECT status FROM projects WHERE org_id=$1 AND id=$2 FOR UPDATE',[req.user.org,data.project_id]);
            if (!project.rowCount || project.rows[0].status==='ARCHIVED') {
                await c.query('ROLLBACK');
                return res.status(project.rowCount?409:404).json({error:'Project unavailable'});
            }

            const { rows: [task] } = await c.query(
                `INSERT INTO tasks
                 (org_id, project_id, title, description,
                  status, priority, assigned_to, milestone_id,
                  parent_task_id, start_date, due_date)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
                 RETURNING *`,
                [
                    req.user.org,
                    data.project_id,
                    data.title,
                    data.description ?? null,
                    data.status,
                    data.priority,
                    data.assigned_to ?? null,
                    data.milestone_id ?? null,
                    data.parent_task_id ?? null,
                    data.start_date ?? null,
                    data.due_date ?? null
                ]
            );

            await c.query(
                `INSERT INTO audit
                 (org_id,actor,task_id,action,details)
                 VALUES($1,$2,$3,$4,$5)`,
                [
                    req.user.org,
                    req.user.id,
                    task.id,
                    'task.created',
                    JSON.stringify({ after: task })
                ]
            );

            await c.query('COMMIT');

            res.status(201).json(task);

        } catch (error) {
            await c.query('ROLLBACK');
            throw error;
        } finally {
            c.release();
        }
    }));
    
    // Advanced task editing
    api.patch('/tasks/:id', writers, wrap(async (req, res) => {

        const id = idSchema.parse(req.params.id);

        const data = taskSchema.partial().extend({
            version: z.number().int().positive()
        }).strict().parse(req.body);

        const { version, ...changes } = data;

        if (!Object.keys(changes).length) {
            return res.status(400).json({
                error: 'No changes provided'
            });
        }

        const c = await db.connect();

        try {
            await c.query('BEGIN');

            await c.query(
                'SELECT id FROM organizations WHERE id=$1 FOR UPDATE',
                [req.user.org]
            );

            const { rows: [old] } = await c.query(
                `SELECT * FROM tasks
                 WHERE org_id=$1 AND id=$2 FOR UPDATE`,
                [req.user.org, id]
            );

            if (!old) {
                await c.query('ROLLBACK');
                return res.sendStatus(404);
            }

            // Employee permission check
            if (req.user.role === 'member' &&
                (old.assigned_to !== req.user.id ||
                 Object.keys(changes).some(k => k !== 'status'))) {

                await c.query('ROLLBACK');
                return res.sendStatus(403);
            }

            // Prevent outdated updates
            if (old.version !== version) {
                await c.query('ROLLBACK');
                return res.status(409).json({
                    error: 'Task was modified. Refresh and retry.',
                    current_version: old.version
                });
            }

            const updated = { ...old, ...changes };

            const dateOnly = value =>
                value ? new Date(value).toISOString().slice(0, 10) : null;

            updated.start_date = dateOnly(updated.start_date);
            updated.due_date = dateOnly(updated.due_date);

            // Validate dates
            if (updated.start_date && updated.due_date &&
                updated.due_date < updated.start_date) {

                await c.query('ROLLBACK');
                return res.status(400).json({
                    error: 'Invalid task dates'
                });
            }

            // Prevent circular task relationships
            if (updated.parent_task_id !== null) {

                const { rows } = await c.query(
                    `WITH RECURSIVE ancestors AS (
                        SELECT id, parent_task_id
                        FROM tasks
                        WHERE org_id=$1 AND id=$2

                        UNION

                        SELECT t.id, t.parent_task_id
                        FROM tasks t
                        JOIN ancestors a ON t.id=a.parent_task_id
                        WHERE t.org_id=$1
                    )
                    SELECT id FROM ancestors WHERE id=$3`,
                    [req.user.org, updated.parent_task_id, id]
                );

                if (rows.length) {
                    await c.query('ROLLBACK');
                    return res.status(400).json({
                        error: 'Circular task dependency is not allowed'
                    });
                }
            }

            const { rows: [task] } = await c.query(
                `UPDATE tasks SET
                    title=$1,
                    description=$2,
                    status=$3,
                    priority=$4,
                    assigned_to=$5,
                    milestone_id=$6,
                    parent_task_id=$7,
                    start_date=$8,
                    due_date=$9,
                    version=version+1,
                    updated_at=NOW()
                 WHERE org_id=$10 AND id=$11
                 RETURNING *`,
                [
                    updated.title,
                    updated.description,
                    updated.status,
                    updated.priority,
                    updated.assigned_to,
                    updated.milestone_id,
                    updated.parent_task_id,
                    updated.start_date,
                    updated.due_date,
                    req.user.org,
                    id
                ]
            );

            // Save activity history
            await c.query(
                `INSERT INTO audit
                 (org_id,actor,task_id,action,details)
                 VALUES($1,$2,$3,$4,$5)`,
                [
                    req.user.org,
                    req.user.id,
                    id,
                    'task.updated',
                    JSON.stringify({
                        before: old,
                        after: task
                    })
                ]
            );

            await c.query('COMMIT');
            res.json(task);

        } catch (error) {
            await c.query('ROLLBACK');
            throw error;
        } finally {
            c.release();
        }
    }));


    // Delete a task
    api.delete('/tasks/:id', managers, wrap(async (req, res) => {

        const id = idSchema.parse(req.params.id);
        const version = idSchema.parse(req.query.version);
        const c = await db.connect();

        try {
            await c.query('BEGIN');

            await c.query(
                'SELECT id FROM organizations WHERE id=$1 FOR UPDATE',
                [req.user.org]
            );

            const { rows: [task] } = await c.query(
                `SELECT * FROM tasks
                 WHERE org_id=$1 AND id=$2 FOR UPDATE`,
                [req.user.org, id]
            );

            if (!task) {
                await c.query('ROLLBACK');
                return res.sendStatus(404);
            }

            if (task.version !== version) {
                await c.query('ROLLBACK');
                return res.status(409).json({
                    error: 'Task was modified. Refresh and retry.'
                });
            }

            await c.query(
                'DELETE FROM tasks WHERE org_id=$1 AND id=$2',
                [req.user.org, id]
            );

            await c.query(
                `INSERT INTO audit
                 (org_id,actor,task_id,action,details)
                 VALUES($1,$2,$3,$4,$5)`,
                [
                    req.user.org,
                    req.user.id,
                    id,
                    'task.deleted',
                    JSON.stringify({ before: task })
                ]
            );

            await c.query('COMMIT');

            res.json({
                message: 'Task deleted successfully',
                id
            });

        } catch (error) {
            await c.query('ROLLBACK');

            if (error.code === '23503') {
                return res.status(409).json({
                    error: 'Task has dependent records and cannot be deleted'
                });
            }

            throw error;

        } finally {
            c.release();
        }
    }));



    
}

