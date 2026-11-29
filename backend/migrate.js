import {db} from './db.js';
import {readdir,readFile} from 'node:fs/promises';
export async function migrate(){
 const c=await db.connect();
 try{
 await c.query('SELECT pg_advisory_lock(8172026)');
 await c.query('CREATE TABLE IF NOT EXISTS schema_migrations(version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT NOW())');
 const dir=new URL('./migrations/',import.meta.url);
 for(const file of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort()){
 const version=file.slice(0,-4);
 if((await c.query('SELECT 1 FROM schema_migrations WHERE version=$1',[version])).rowCount)continue;
 try{await c.query(await readFile(new URL(file,dir),'utf8'));console.log('Applied migration',version)}catch(e){await c.query('ROLLBACK');throw e}
 }
 }finally{await c.query('SELECT pg_advisory_unlock(8172026)');c.release()}
}
