
import { z } from 'zod';
import { db } from '../db.js';
import crypto from 'node:crypto';

export function registerEmployeeRoutes(api, wrap, managers) {

    const idSchema = z.coerce.number().int().positive();

    const ownerOnly = (req, res, next) =>
        req.user.role === 'owner'
            ? next()
            : res.sendStatus(403);

    // Create employee invitation
    api.post('/invitations', ownerOnly, wrap(async (req, res) => {

        const data = z.object({
            email: z.string().trim().email(),
            role: z.enum(['manager', 'member', 'auditor'])
        }).parse(req.body);

        const email = data.email.toLowerCase();
        const token = crypto.randomBytes(32).toString('hex');

        const tokenHash = crypto
            .createHash('sha256')
            .update(token)
            .digest('hex');

        const c = await db.connect();

        try {
            await c.query('BEGIN');

            await c.query(
                'SELECT id FROM organizations WHERE id=$1 FOR UPDATE',
                [req.user.org]
            );

            const existing = await c.query(
                `SELECT u.id FROM users u
                 JOIN memberships m ON m.id=u.id
                 WHERE LOWER(u.email)=$1 AND m.org_id=$2`,
                [email, req.user.org]
            );

            if (existing.rowCount) {
                await c.query('ROLLBACK');
                return res.status(409).json({
                    error: 'Employee already exists'
                });
            }

            const pending = await c.query(
                `SELECT id FROM invitations
                 WHERE org_id=$1 AND email=$2
                 AND status='PENDING' AND expires_at>NOW()`,
                [req.user.org, email]
            );

            if (pending.rowCount) {
                await c.query('ROLLBACK');
                return res.status(409).json({
                    error: 'Pending invitation already exists'
                });
            }

            const { rows } = await c.query(
                `INSERT INTO invitations
                 (org_id,email,role,token_hash,expires_at)
                 VALUES($1,$2,$3,$4,NOW()+INTERVAL '7 days')
                 RETURNING id,email,role,status,expires_at`,
                [req.user.org, email, data.role, tokenHash]
            );

            await c.query("INSERT INTO integration_outbox(kind,payload) VALUES('invitation',$1)",[JSON.stringify({email,token})]);
            await c.query('COMMIT');

            res.status(201).json({
                ...rows[0],
                invitation_token: token
            });

        } catch (error) {
            await c.query('ROLLBACK');
            throw error;
        } finally {
            c.release();
        }
    }));

    // View organization invitations
    api.get('/invitations', ownerOnly, wrap(async (req, res) => {

        const { rows } = await db.query(
            `SELECT id,email,role,CASE WHEN status='PENDING' AND expires_at<=NOW() THEN 'EXPIRED' ELSE status END AS status,expires_at,created_at
             FROM invitations
             WHERE org_id=$1 ORDER BY id DESC`,
            [req.user.org]
        );

        res.json(rows);
    }));

    // Revoke invitation
    api.patch('/invitations/:id/revoke', ownerOnly,
        wrap(async (req, res) => {

            const id = idSchema.parse(req.params.id);

            const { rows } = await db.query(
                `UPDATE invitations SET status='REVOKED'
                 WHERE id=$1 AND org_id=$2
                 AND status='PENDING'
                 RETURNING id,email,status`,
                [id, req.user.org]
            );

            if (!rows.length) return res.sendStatus(404);

            res.json(rows[0]);
        })
    );

    // View team members
    api.get('/teams/:id/members', wrap(async (req, res) => {

        const id = idSchema.parse(req.params.id);

        const team = await db.query(
            'SELECT id FROM teams WHERE id=$1 AND org_id=$2',
            [id, req.user.org]
        );

        if (!team.rowCount) return res.sendStatus(404);

        const { rows } = await db.query(
            `SELECT u.id,u.email,m.role
             FROM team_members tm
             JOIN users u ON u.id=tm.user_id
             JOIN memberships m
             ON m.id=u.id AND m.org_id=tm.org_id
             WHERE tm.team_id=$1 AND tm.org_id=$2
             ORDER BY u.id`,
            [id, req.user.org]
        );

        res.json(rows);
    }));

    // Add employee to team
    api.post('/teams/:id/members', managers,
        wrap(async (req, res) => {

            const teamId = idSchema.parse(req.params.id);
            const userId = idSchema.parse(req.body.user_id);

            const { rows } = await db.query(
                `INSERT INTO team_members
                 (org_id,team_id,user_id)
                 SELECT t.org_id,t.id,m.id
                 FROM teams t
                 JOIN memberships m ON m.org_id=t.org_id
                 WHERE t.org_id=$1 AND t.id=$2 AND m.id=$3
                 ON CONFLICT DO NOTHING
                 RETURNING *`,
                [req.user.org, teamId, userId]
            );

            if (!rows.length) {
                return res.status(409).json({
                    error: 'Invalid team, employee or duplicate membership'
                });
            }

            res.status(201).json(rows[0]);
        })
    );

    // Remove employee from team
    api.delete('/teams/:id/members/:userId', managers,
        wrap(async (req, res) => {

            const teamId = idSchema.parse(req.params.id);
            const userId = idSchema.parse(req.params.userId);

            const result = await db.query(
                `DELETE FROM team_members
                 WHERE org_id=$1 AND team_id=$2 AND user_id=$3`,
                [req.user.org, teamId, userId]
            );

            if (!result.rowCount) return res.sendStatus(404);

            res.json({
                message: 'Employee removed from team'
            });
        })
    );
}
