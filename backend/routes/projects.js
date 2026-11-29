
import { z } from 'zod';
import { db } from '../db.js';

export function registerProjectRoutes(api, wrap, managers) {

    const idSchema = z.coerce.number().int().positive();

    const projectSchema = z.object({
        name: z.string().trim().min(1).max(150),
        description: z.string().max(2000).nullable().optional(),
        start_date: z.string().date().nullable().optional(),
        due_date: z.string().date().nullable().optional(),
        status: z.enum([
            'ACTIVE',
            'COMPLETED',
            'ARCHIVED'
        ])
    });

    // Get individual project
    api.get('/projects/:id', wrap(async (req, res) => {

        const id = idSchema.parse(req.params.id);

        const { rows } = await db.query(
            'SELECT * FROM projects WHERE org_id=$1 AND id=$2',
            [req.user.org, id]
        );

        if (!rows.length) return res.sendStatus(404);

        res.json(rows[0]);
    }));

    // Create project
    api.post('/projects', managers, wrap(async (req, res) => {

        const data = projectSchema.extend({status: projectSchema.shape.status.default('ACTIVE')}).parse(req.body);

        if (data.start_date && data.due_date &&
            data.due_date < data.start_date) {
            return res.status(400).json({
                error: 'Due date cannot precede start date'
            });
        }

        const c = await db.connect();

        try {
            await c.query('BEGIN');

            await c.query(
                'SELECT id FROM organizations WHERE id=$1 FOR UPDATE',
                [req.user.org]
            );

            const existing = await c.query(
                `SELECT id FROM projects
                 WHERE org_id=$1 AND LOWER(name)=LOWER($2)`,
                [req.user.org, data.name]
            );

            if (existing.rowCount) {
                await c.query('ROLLBACK');
                return res.status(409).json({
                    error: 'Project already exists'
                });
            }

            const { rows } = await c.query(
                `INSERT INTO projects
                 (org_id, name, description, start_date, due_date, status)
                 VALUES ($1,$2,$3,$4,$5,$6)
                 RETURNING *`,
                [
                    req.user.org,
                    data.name,
                    data.description ?? null,
                    data.start_date ?? null,
                    data.due_date ?? null,
                    data.status
                ]
            );

            await c.query('COMMIT');
            res.status(201).json(rows[0]);

        } catch (error) {
            await c.query('ROLLBACK');
            throw error;
        } finally {
            c.release();
        }
    }));

    // Update project
    api.patch('/projects/:id', managers, wrap(async (req, res) => {

        const id = idSchema.parse(req.params.id);
        const data = projectSchema.partial().parse(req.body);
        const c = await db.connect();

        try {
            await c.query('BEGIN');

            await c.query(
                'SELECT id FROM organizations WHERE id=$1 FOR UPDATE',
                [req.user.org]
            );

            const { rows: [old] } = await c.query(
                `SELECT * FROM projects
                 WHERE org_id=$1 AND id=$2 FOR UPDATE`,
                [req.user.org, id]
            );

            if (!old) {
                await c.query('ROLLBACK');
                return res.sendStatus(404);
            }

            const dateValue = value =>
                value instanceof Date
                    ? value.toISOString().slice(0, 10)
                    : value;

            const updated = {
                name: old.name,
                description: old.description,
                start_date: dateValue(old.start_date),
                due_date: dateValue(old.due_date),
                status: old.status,
                ...data
            };

            if (updated.start_date && updated.due_date &&
                updated.due_date < updated.start_date) {
                await c.query('ROLLBACK');
                return res.status(400).json({
                    error: 'Invalid project dates'
                });
            }

            if (updated.name !== old.name) {
                const duplicate = await c.query(
                    `SELECT id FROM projects
                     WHERE org_id=$1 AND LOWER(name)=LOWER($2)
                     AND id<>$3`,
                    [req.user.org, updated.name, id]
                );

                if (duplicate.rowCount) {
                    await c.query('ROLLBACK');
                    return res.status(409).json({
                        error: 'Project already exists'
                    });
                }
            }

            const { rows } = await c.query(
                `UPDATE projects SET
                 name=$1, description=$2, start_date=$3,
                 due_date=$4, status=$5
                 WHERE org_id=$6 AND id=$7
                 RETURNING *`,
                [
                    updated.name,
                    updated.description,
                    updated.start_date,
                    updated.due_date,
                    updated.status,
                    req.user.org,
                    id
                ]
            );

            await c.query('COMMIT');
            res.json(rows[0]);

        } catch (error) {
            await c.query('ROLLBACK');
            throw error;
        } finally {
            c.release();
        }
    }));

    // Delete empty project safely
    api.delete('/projects/:id', managers, wrap(async (req, res) => {

        const id = idSchema.parse(req.params.id);

        try {
            const result = await db.query(
                `DELETE FROM projects
                 WHERE org_id=$1 AND id=$2
                 RETURNING id`,
                [req.user.org, id]
            );

            if (!result.rowCount) return res.sendStatus(404);

            res.json({
                message: 'Project deleted successfully'
            });

        } catch (error) {

            if (error.code === '23503') {
                return res.status(409).json({
                    error: 'Project contains related records. Archive it instead.'
                });
            }

            throw error;
        }
    }));
}

