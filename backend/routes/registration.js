
import { z } from 'zod';
import { db } from '../db.js';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';

export function registerPublicRegistrationRoutes(api, wrap) {

    api.post(
        '/invitations/accept',
        rateLimit({ windowMs: 60000, limit: 10 }),
        wrap(async (req, res) => {

            const data = z.object({
                token: z.string().regex(/^[a-f0-9]{64}$/),
                password: z.string().min(12).max(72)
                    .refine(p => Buffer.byteLength(p, 'utf8') <= 72)
            }).parse(req.body);

            const tokenHash = crypto
                .createHash('sha256')
                .update(data.token)
                .digest('hex');

            const passwordHash = await bcrypt.hash(
                data.password, 12
            );

            const c = await db.connect();

            try {
                await c.query('BEGIN');

                const { rows: [invitation] } = await c.query(
                    `SELECT * FROM invitations
                     WHERE token_hash=$1
                     AND status='PENDING'
                     AND expires_at>NOW()
                     FOR UPDATE`,
                    [tokenHash]
                );

                if (!invitation) {
                    await c.query('ROLLBACK');

                    return res.status(400).json({
                        error: 'Invalid, expired or used invitation'
                    });
                }

                const { rows: [user] } = await c.query(
                    `INSERT INTO users(email,password)
                     VALUES($1,$2)
                     ON CONFLICT(email) DO NOTHING
                     RETURNING id,email`,
                    [invitation.email, passwordHash]
                );

                if (!user) {
                    await c.query('ROLLBACK');

                    return res.status(409).json({
                        error: 'Account already exists'
                    });
                }

                await c.query(
                    `INSERT INTO memberships(org_id,id,role)
                     VALUES($1,$2,$3)`,
                    [
                        invitation.org_id,
                        user.id,
                        invitation.role
                    ]
                );

                await c.query(
                    `UPDATE invitations
                     SET status='ACCEPTED'
                     WHERE id=$1`,
                    [invitation.id]
                );

                await c.query('COMMIT');

                res.status(201).json({
                    message: 'Employee registration successful',
                    id: user.id,
                    email: user.email,
                    role: invitation.role,
                    org_id: invitation.org_id
                });

            } catch (error) {
                await c.query('ROLLBACK');
                throw error;
            } finally {
                c.release();
            }
        })
    );
}
