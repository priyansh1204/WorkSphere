
import { z } from 'zod';
import { db } from '../db.js';

export function registerCoreRoutes(api, wrap, managers) {

    const idSchema = z.coerce.number().int().positive();

    const teamSchema = z.object({
        name: z.string().trim().min(1).max(150),
        description: z.string().max(2000).optional()
    });

    // Get current organization
    api.get('/organization', wrap(async (req, res) => {
        const { rows } = await db.query(
            'SELECT * FROM organizations WHERE id = $1',
            [req.user.org]
        );
        res.json(rows[0]);
    }));

    // Get organization members
    api.get('/members', wrap(async (req, res) => {
        const { rows } = await db.query(
            `SELECT u.id, u.email, m.role
             FROM users u
             JOIN memberships m ON m.id = u.id
             WHERE m.org_id = $1
             ORDER BY u.id`,
            [req.user.org]
        );
        res.json(rows);
    }));

    // Get teams
    api.get('/teams', wrap(async (req, res) => {
        const { rows } = await db.query(
            'SELECT * FROM teams WHERE org_id = $1 ORDER BY id',
            [req.user.org]
        );
        res.json(rows);
    }));

    // Create team
    api.post('/teams', managers, wrap(async (req, res) => {
        const data = teamSchema.parse(req.body);

        const { rows } = await db.query(
            `INSERT INTO teams(org_id, name, description)
             VALUES($1, $2, $3)
             ON CONFLICT(org_id, name) DO NOTHING
             RETURNING *`,
            [req.user.org, data.name, data.description ?? null]
        );

        if (!rows.length) {
            return res.status(409).json({
                error: 'Team already exists'
            });
        }

        res.status(201).json(rows[0]);
    }));

    // Update team
    api.patch('/teams/:id', managers, wrap(async (req, res) => {
        const id = idSchema.parse(req.params.id);
        const data = teamSchema.parse(req.body);

        const { rows } = await db.query(
            `UPDATE teams SET name = $1, description = $2
             WHERE org_id = $3 AND id = $4
             RETURNING *`,
            [data.name, data.description ?? null, req.user.org, id]
        );

        if (!rows.length) return res.sendStatus(404);

        res.json(rows[0]);
    }));

    // Get project milestones
    api.get('/projects/:id/milestones', wrap(async (req, res) => {
        const id = idSchema.parse(req.params.id);

        const { rows } = await db.query(
            `SELECT * FROM milestones
             WHERE org_id = $1 AND project_id = $2
             ORDER BY id`,
            [req.user.org, id]
        );

        res.json(rows);
    }));

    // Create project milestone
    api.post('/projects/:id/milestones', managers,
        wrap(async (req, res) => {
            const id = idSchema.parse(req.params.id);

            const data = z.object({
                name: z.string().trim().min(1).max(150),
                due_date: z.string().date().optional()
            }).parse(req.body);

            const { rows } = await db.query(
                `INSERT INTO milestones
                 (org_id, project_id, name, due_date)
                 VALUES($1, $2, $3, $4)
                 RETURNING *`,
                [req.user.org, id, data.name, data.due_date ?? null]
            );

            res.status(201).json(rows[0]);
        })
    );
}
