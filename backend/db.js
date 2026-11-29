import pg from 'pg';

export const db = new pg.Pool({
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000
});

db.on('error', (error) => {
    console.error('Database connection error:', error.message);
});