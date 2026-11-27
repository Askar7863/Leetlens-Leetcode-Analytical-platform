import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

function loadEnvFile() {
    const envPath = path.resolve(process.cwd(), '.env');
    if (!fs.existsSync(envPath)) return;
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx === -1) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
        }
        if (process.env[key] === undefined || process.env[key] === '') {
            process.env[key] = val;
        }
    }
}

loadEnvFile();

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
}

const rawInitialPassword = process.env.TRAINER_PASSWORD || 'trainer123';
const trainerPasswordHash = process.env.TRAINER_PASSWORD_HASH || hashPassword(rawInitialPassword);

export const config = {
    port: Number(process.env.PORT) || 3000,
    spreadsheetId: process.env.SPREADSHEET_ID || '1WjgGoBLi5nmLsun-fEKKuI4lIoTMnTdCB_l6ilhIljg',
    serviceAccountPath: path.resolve(process.cwd(), 'service-account.json'),
    groqApiKey: process.env.GROQ_API_KEY || '',
    groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
    whatsappDefaultNumber: (process.env.WHATSAPP_DEFAULT_NUMBER || '917373362186').replace(/\D/g, ''),
    trainerEmail: (process.env.TRAINER_EMAIL || 'trainer@cit.net').trim().toLowerCase(),
    trainerName: process.env.TRAINER_NAME || 'Lead Trainer',
    trainerPasswordHash,
    authSecret: process.env.AUTH_SECRET || crypto.randomBytes(32).toString('hex'),
    tokenTtlMs: 12 * 60 * 60 * 1000,
    activityWindowDays: 7,
    cacheTtlMs: 5 * 60 * 1000,
};
