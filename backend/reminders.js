import {reminders} from './routes/automation.js';
export const remind=reminders;
export function startReminders(){async function tick(){try{await remind()}catch(e){console.error('Reminder scan failed',e.name)}finally{setTimeout(tick,60000)}}void tick()}
