import {z} from 'zod';
export const taskUpdate=z.object({status:z.enum(['TODO','IN_PROGRESS','DONE']),version:z.number().int().positive()});
export const name=z.string().trim().min(1).max(200);
