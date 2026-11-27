import fs from 'fs';
import { google } from 'googleapis';
import { config } from './config.js';
import { normalizeSpreadsheetData } from './normalizer.js';

let cachedDataset = null;
let lastFetchedAt = 0;

async function getSheetsClient() {
    let auth;
    if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
        const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
        auth = new google.auth.GoogleAuth({
            credentials,
            scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
        });
    } else {
        if (!fs.existsSync(config.serviceAccountPath)) {
            throw new Error(`Service account key file not found at ${config.serviceAccountPath}`);
        }
        auth = new google.auth.GoogleAuth({
            keyFile: config.serviceAccountPath,
            scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
        });
    }
    const client = await auth.getClient();
    return google.sheets({ version: 'v4', auth: client });
}

export async function fetchAndNormalizeSheets(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && cachedDataset && now - lastFetchedAt < config.cacheTtlMs) {
        return {
            ...cachedDataset,
            cacheHit: true,
        };
    }

    const start = Date.now();
    const sheets = await getSheetsClient();

    const [contestTrackerRes, dailyUpdationRes, contestRatingRes] = await Promise.all([
        sheets.spreadsheets.values.get({
            spreadsheetId: config.spreadsheetId,
            range: 'Contest-Tracker!A1:ZZ1000',
        }),
        sheets.spreadsheets.values.get({
            spreadsheetId: config.spreadsheetId,
            range: 'Daily-Updation!A1:ZZ1000',
        }),
        sheets.spreadsheets.values.get({
            spreadsheetId: config.spreadsheetId,
            range: 'Contest-Rating!A1:ZZ1000',
        }),
    ]);

    const normalized = normalizeSpreadsheetData({
        contestTrackerRows: contestTrackerRes.data.values || [],
        dailyUpdationRows: dailyUpdationRes.data.values || [],
        contestRatingRows: contestRatingRes.data.values || [],
    });

    const syncedAt = new Date().toISOString();
    cachedDataset = {
        ...normalized,
        syncedAt,
        syncDurationMs: Date.now() - start,
    };
    lastFetchedAt = now;

    return {
        ...cachedDataset,
        cacheHit: false,
    };
}

export function getSyncStatus() {
    return {
        hasCachedData: Boolean(cachedDataset),
        syncedAt: cachedDataset ? cachedDataset.syncedAt : null,
        studentCount: cachedDataset ? cachedDataset.students.length : 0,
    };
}
