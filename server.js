
import express from 'express';
import cors from 'cors';
import { google } from 'googleapis';
import fs from 'fs';

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());

// --- CONFIGURATION ---
// IMPORTANT: Replace this with your Google Sheet ID (from the URL)
const SPREADSHEET_ID = '1WjgGoBLi5nmLsun-fEKKuI4lIoTMnTdCB_l6ilhIljg';
const RANGE = 'Contest-Tracker!A1:ZZ1000'; // Read from Contest-Tracker sheet

// Load Service Account Credentials
let auth;
try {
    const KEY_FILE_PATH = './service-account.json';
    const SCOPES = ['https://www.googleapis.com/auth/spreadsheets.readonly'];

    auth = new google.auth.GoogleAuth({
        keyFile: KEY_FILE_PATH,
        scopes: SCOPES,
    });
} catch (error) {
    console.error("Error loading credentials:", error);
}

// Route to get data
app.get('/api/data', async (req, res) => {
    try {
        if (!auth) {
            return res.status(500).json({ error: 'Authentication not initialized' });
        }
        if (SPREADSHEET_ID === 'REPLACE_WITH_YOUR_SPREADSHEET_ID') {
            return res.status(500).json({ error: 'Please set the SPREADSHEET_ID in server.js' });
        }

        const client = await auth.getClient();
        const sheets = google.sheets({ version: 'v4', auth: client });

        // Fetch data from Contest-Tracker sheet
        const response = await sheets.spreadsheets.values.get({
            spreadsheetId: SPREADSHEET_ID,
            range: RANGE,
        });

        // Fetch data from Contest-Rating sheet for ratings
        const ratingResponse = await sheets.spreadsheets.values.get({
            spreadsheetId: SPREADSHEET_ID,
            range: 'Contest-Rating!A1:Z1000',
        });

        const rows = response.data.values;
        if (!rows || rows.length === 0) {
            return res.json([]);
        }

        // Debug: Show first 10 raw rows
        console.log('\n=== RAW ROWS FROM SHEET ===');
        rows.slice(0, 10).forEach((row, idx) => {
            console.log(`Raw Row ${idx}:`, row.slice(0, 5)); // Show first 5 columns
        });
        console.log('===========================\n');
        
        // Contest-Tracker has single header row (not double like Daily-Updation)
        const headerRow1 = rows[0].map(h => (h || '').trim());
        
        // Build column mapping
        const columnMap = {
            dates: []
        };
        
        console.log('Header Row 1:', headerRow1); // Debug log
        
        // First pass: identify special columns and dates
        headerRow1.forEach((header, idx) => {
            const headerLower = header.toLowerCase().trim().replace(/\s+/g, ' ');
            if (headerLower === 'register-number' || headerLower === 'register number' || headerLower.includes('register')) {
                columnMap.registerNumber = idx;
            } else if (headerLower === 'name') {
                columnMap.name = idx;
            } else if (headerLower.includes('problems') && headerLower.includes('solved')) {
                columnMap.problemsSolved = idx;
                console.log('Found Problems Solved column at index:', idx, 'Header:', header); // Debug log
            } else if (headerLower.includes('contest') && headerLower.includes('rating')) {
                columnMap.contestRating = idx;
                console.log('Found Contest Rating column at index:', idx, 'Header:', header); // Debug log
            } else if (header.match(/^\d{1,2}-[A-Za-z]{3}$/)) {
                // This is a date column
                columnMap.dates.push({
                    date: header,
                    startIdx: idx,
                    easy: -1,
                    medium: -1,
                    hard: -1,
                    total: -1
                });
            }
        });
        
        console.log('Column Map:', columnMap); // Debug log
        
        console.log('First 5 data rows (after headers):');
        rows.slice(1, 6).forEach((row, idx) => {
            console.log(`Row ${idx}:`, row[columnMap.name], '|', row[columnMap.registerNumber]);
        });
        
        const data = rows.slice(1).map((row, index) => {
            // Basic fields
            const name = row[columnMap.name] || '';
            
            // Skip if name is empty or "Unknown"
            if (!name || name.trim() === '' || name.toLowerCase() === 'unknown') {
                console.log(`Skipping row ${index}: name="${name}"`);
                return null;
            }
            
            const obj = { id: index };
            obj.name = name;
            obj.registerNumber = row[columnMap.registerNumber] || '';
            obj.dept = 'General';
            obj.year = 'II';
            obj.rating = (columnMap.contestRating !== undefined && row[columnMap.contestRating]) 
                ? Number(row[columnMap.contestRating]) || 0 
                : 0;
            obj.contests = 0;

            // Contest-Tracker doesn't have date breakdowns, use Problems Solved directly
            obj.totalSolved = (columnMap.problemsSolved !== undefined && row[columnMap.problemsSolved]) 
                ? Number(row[columnMap.problemsSolved]) || 0 
                : 0;
            
            obj.breakdown = { easy: 0, medium: 0, hard: 0 };
            obj.dateHistory = {};
            obj.topicStats = { Arrays: 0, Graphs: 0, DP: 0, Strings: 0, Trees: 0 };
            obj.raw = {};
            
            return obj;
        }).filter(student => student !== null); // Remove null entries

        // Build rating map from Contest-Rating sheet (use last contest column)
        const ratingRows = ratingResponse.data.values;
        const ratingMap = {};
        if (ratingRows && ratingRows.length > 1) {
            const ratingHeaders = ratingRows[0];
            const nameIdx = ratingHeaders.findIndex(h => (h || '').toLowerCase().trim() === 'name');
            // Find the last column with 'wc' or 'bc' in it (latest contest with data)
            let lastContestIdx = -1;
            for (let i = ratingHeaders.length - 1; i >= 0; i--) {
                const header = (ratingHeaders[i] || '').toLowerCase();
                if (header.includes('wc-') || header.includes('bc-')) {
                    // Check if this column has any data
                    const hasData = ratingRows.slice(1).some(row => row[i] && row[i].trim() !== '');
                    if (hasData) {
                        lastContestIdx = i;
                        break;
                    }
                }
            }
            
            console.log('Contest-Rating headers:', ratingHeaders);
            console.log('Name index:', nameIdx, 'Last contest index:', lastContestIdx, 'Column:', ratingHeaders[lastContestIdx]);
            
            if (nameIdx !== -1 && lastContestIdx > nameIdx) {
                ratingRows.slice(1).forEach(row => {
                    const name = (row[nameIdx] || '').trim();
                    const rating = Number(row[lastContestIdx]) || 0;
                    if (name && name.toLowerCase() !== 'unknown') {
                        ratingMap[name.toLowerCase()] = rating;
                    }
                });
            }
        }
        
        // Merge rating data into main data
        data.forEach(student => {
            if (student && student.name) {
                const studentNameLower = student.name.toLowerCase();
                if (ratingMap[studentNameLower]) {
                    student.rating = ratingMap[studentNameLower];
                }
            }
        });

        res.json(data);

    } catch (error) {
        console.error('Error fetching data from Google Sheets:', error);
        res.status(500).json({ error: error.message });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Ensure you have shared your Google Sheet with: mega-leetcode-project@mega-project-leetcode.iam.gserviceaccount.com`);
});
