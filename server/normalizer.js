import { config } from './config.js';

export const DATA_DICTIONARY = [
    { sourceSheet: 'Contest-Tracker', originalColumn: 'Register Number', normalizedField: 'registerNumber', dataType: 'string | null', purpose: 'Institutional registration ID (empty in current sheet)', transformation: 'Trim whitespace; null if empty' },
    { sourceSheet: 'Contest-Tracker', originalColumn: 'Name', normalizedField: 'name', dataType: 'string', purpose: 'Student display name & fallback join key', transformation: 'Trim whitespace' },
    { sourceSheet: 'Contest-Tracker', originalColumn: 'Leetcode Id', normalizedField: 'leetcodeId', dataType: 'string', purpose: 'Primary unique student identifier across all 3 sheets', transformation: 'Trim; lowercase canonical key for joins' },
    { sourceSheet: 'Contest-Tracker', originalColumn: 'Problems Solved', normalizedField: 'totalSolved', dataType: 'number', purpose: 'Lifetime unique problems solved on LeetCode', transformation: 'Parse integer; default 0 if N/A' },
    { sourceSheet: 'Contest-Tracker', originalColumn: 'Contest Rating', normalizedField: 'trackerRating', dataType: 'number | null', purpose: 'Fallback contest rating when Contest-Rating lacks a value', transformation: 'Parse float; null if invalid' },
    { sourceSheet: 'Contest-Tracker', originalColumn: 'Weekly/Biweekly Contest *', normalizedField: 'contests[]', dataType: 'Array<{name, solved, attended}>', purpose: 'Per-contest participation and problems solved', transformation: 'N/A or empty => attended=false; numeric => attended=true' },
    { sourceSheet: 'Daily-Updation', originalColumn: '<DD-Mon> -> Easy/Medium/Hard/Total', normalizedField: 'dailyHistory[]', dataType: 'Array<{date, easy, medium, hard, total}>', purpose: 'Daily newly solved problems by difficulty (01-Jan to 28-Jan)', transformation: 'Sum daily increments across tracked dates; never inflate lifetime total' },
    { sourceSheet: 'Contest-Rating', originalColumn: 'WC-475 .. WC-486', normalizedField: 'ratingHistory[]', dataType: 'Array<{contest, rating}>', purpose: 'Chronological contest rating progression', transformation: 'Parse float in chronological order; latest valid value = currentRating' },
];

const cleanStr = (val) => (val === undefined || val === null ? '' : String(val).trim());
const normKey = (val) => cleanStr(val).toLowerCase();
const toNum = (val) => {
    if (val === undefined || val === null) return null;
    const s = String(val).trim();
    if (!s || s.toUpperCase() === 'N/A' || s === '-') return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
};

function parseContestTracker(rows) {
    if (rows.length < 2) return { records: [], contestColumns: [], warnings: ['Contest-Tracker sheet has no data rows.'] };
    const headers = rows[0].map(cleanStr);
    const warnings = [];

    const regIdx = headers.findIndex((h) => h.toLowerCase().includes('register'));
    const nameIdx = headers.findIndex((h) => h.toLowerCase() === 'name');
    const idIdx = headers.findIndex((h) => h.toLowerCase().includes('leetcode'));
    const solvedIdx = headers.findIndex((h) => h.toLowerCase().includes('problems') && h.toLowerCase().includes('solved'));
    const ratingIdx = headers.findIndex((h) => h.toLowerCase().includes('contest') && h.toLowerCase().includes('rating'));
    const phoneIdx = headers.findIndex((h) => h.toLowerCase().includes('phone') || h.toLowerCase().includes('whatsapp') || h.toLowerCase().includes('mobile'));

    const contestCols = [];
    headers.forEach((h, idx) => {
        if (/weekly\s+contest|biweekly\s+contest|wc-|bc-/i.test(h)) {
            contestCols.push({ index: idx, name: h });
        }
    });

    const seenIds = new Map();
    const records = [];

    for (let i = 1; i < rows.length; i++) {
        const row = rows[i] || [];
        const name = cleanStr(row[nameIdx]);
        const leetcodeId = cleanStr(row[idIdx]);
        const key = normKey(leetcodeId) || normKey(name);
        if (!key) continue;

        if (seenIds.has(key)) {
            warnings.push(`Duplicate LeetCode ID "${leetcodeId || name}" in Contest-Tracker (row ${i + 1}); keeping first record.`);
            continue;
        }
        seenIds.set(key, true);

        const contests = contestCols.map((c) => {
            const raw = cleanStr(row[c.index]);
            const solved = toNum(raw);
            return {
                name: c.name,
                attended: solved !== null,
                solved: solved ?? 0,
            };
        });

        records.push({
            key,
            nameKey: normKey(name),
            registerNumber: regIdx !== -1 ? cleanStr(row[regIdx]) || null : null,
            name: name || leetcodeId,
            leetcodeId,
            phone: phoneIdx !== -1 ? cleanStr(row[phoneIdx]) || null : null,
            totalSolved: solvedIdx !== -1 ? (toNum(row[solvedIdx]) ?? 0) : 0,
            trackerRating: ratingIdx !== -1 ? toNum(row[ratingIdx]) : null,
            contests,
        });
    }

    return {
        records,
        contestColumns: contestCols.map((c) => c.name),
        warnings,
    };
}

function parseDailyUpdation(rows) {
    if (rows.length < 3) return { byKey: new Map(), byName: new Map(), dates: [], warnings: ['Daily-Updation sheet has insufficient rows.'] };
    const dateRow = rows[0].map(cleanStr);
    const subRow = rows[1].map(cleanStr);
    const warnings = [];

    const idIdx = dateRow.findIndex((h) => h.toLowerCase().includes('leetcode'));
    const nameIdx = dateRow.findIndex((h) => h.toLowerCase() === 'name');

    // Discover date blocks dynamically: each date header spans Easy, Medium, Hard, Total
    const dateBlocks = [];
    for (let c = 3; c < Math.max(dateRow.length, subRow.length); c++) {
        const dateLabel = dateRow[c];
        if (dateLabel) {
            const block = { date: dateLabel, easyIdx: -1, mediumIdx: -1, hardIdx: -1, totalIdx: -1 };
            for (let offset = 0; offset < 4 && c + offset < subRow.length; offset++) {
                const sub = subRow[c + offset].toLowerCase();
                if (sub === 'easy') block.easyIdx = c + offset;
                else if (sub === 'medium') block.mediumIdx = c + offset;
                else if (sub === 'hard') block.hardIdx = c + offset;
                else if (sub === 'total') block.totalIdx = c + offset;
            }
            dateBlocks.push(block);
        }
    }

    const byKey = new Map();
    const byName = new Map();

    for (let r = 2; r < rows.length; r++) {
        const row = rows[r] || [];
        const leetcodeId = cleanStr(row[idIdx !== -1 ? idIdx : 2]);
        const name = cleanStr(row[nameIdx !== -1 ? nameIdx : 1]);
        const key = normKey(leetcodeId);
        const nameKey = normKey(name);
        if (!key && !nameKey) continue;

        const dailyHistory = dateBlocks.map((b) => {
            const easy = b.easyIdx !== -1 ? (toNum(row[b.easyIdx]) ?? 0) : 0;
            const medium = b.mediumIdx !== -1 ? (toNum(row[b.mediumIdx]) ?? 0) : 0;
            const hard = b.hardIdx !== -1 ? (toNum(row[b.hardIdx]) ?? 0) : 0;
            const totalRaw = b.totalIdx !== -1 ? toNum(row[b.totalIdx]) : null;
            const total = totalRaw !== null ? totalRaw : easy + medium + hard;
            return { date: b.date, easy, medium, hard, total };
        });

        const entry = { leetcodeId, name, dailyHistory };
        if (key && !byKey.has(key)) byKey.set(key, entry);
        if (nameKey && !byName.has(nameKey)) byName.set(nameKey, entry);
    }

    return {
        byKey,
        byName,
        dates: dateBlocks.map((b) => b.date),
        warnings,
    };
}

function parseContestRating(rows) {
    if (rows.length < 2) return { byKey: new Map(), byName: new Map(), contestColumns: [], warnings: ['Contest-Rating sheet has no data rows.'] };
    const headers = rows[0].map(cleanStr);
    const warnings = [];

    const idIdx = headers.findIndex((h) => h.toLowerCase().includes('leetcode'));
    const nameIdx = headers.findIndex((h) => h.toLowerCase() === 'name');

    const contestCols = [];
    headers.forEach((h, idx) => {
        if (/^(wc|bc)-\d+/i.test(h)) {
            contestCols.push({ index: idx, contest: h });
        }
    });

    const byKey = new Map();
    const byName = new Map();

    for (let r = 1; r < rows.length; r++) {
        const row = rows[r] || [];
        const leetcodeId = cleanStr(row[idIdx !== -1 ? idIdx : 2]);
        const name = cleanStr(row[nameIdx !== -1 ? nameIdx : 1]);
        const key = normKey(leetcodeId);
        const nameKey = normKey(name);
        if (!key && !nameKey) continue;

        const ratingHistory = contestCols
            .map((c) => ({
                contest: c.contest,
                rating: toNum(row[c.index]),
            }))
            .filter((item) => item.rating !== null);

        const entry = { leetcodeId, name, ratingHistory };
        if (key && !byKey.has(key)) byKey.set(key, entry);
        if (nameKey && !byName.has(nameKey)) byName.set(nameKey, entry);
    }

    return {
        byKey,
        byName,
        contestColumns: contestCols.map((c) => c.contest),
        warnings,
    };
}

function classifyStudent(student) {
    const observedFacts = [];
    const inferredReasons = [];

    const { totalSolved, dailyBreakdown, activeDays, recent7dSolved, currentRating, ratingDelta, contestsAttended, hasDailyData } = student;

    if (hasDailyData) {
        observedFacts.push(`Solved ${recent7dSolved} problem(s) in the last ${config.activityWindowDays} tracked days (${activeDays} active days total).`);
        observedFacts.push(`Tracked-period difficulty split: ${dailyBreakdown.easy} Easy, ${dailyBreakdown.medium} Medium, ${dailyBreakdown.hard} Hard.`);
    } else {
        observedFacts.push('No Daily-Updation activity records found for this student.');
    }

    if (currentRating !== null) {
        observedFacts.push(`Latest rating: ${currentRating.toFixed(1)} (${ratingDelta >= 0 ? '+' : ''}${ratingDelta.toFixed(1)} across tracked contests); ${contestsAttended} recent contest(s) attended.`);
    } else {
        observedFacts.push('No contest rating record available.');
    }

    const medHardRatio = dailyBreakdown.total > 0 ? (dailyBreakdown.medium + dailyBreakdown.hard) / dailyBreakdown.total : 0;

    let label = 'Consistent Learner';
    let tone = 'info';

    if (!hasDailyData || (recent7dSolved === 0 && activeDays <= 1)) {
        label = 'Inactive';
        tone = 'critical';
        inferredReasons.push('Zero recorded solves in the last 7 tracked days and minimal overall tracked activity.');
    } else if ((currentRating ?? 0) >= 1500 && totalSolved >= 200 && recent7dSolved >= 3 && contestsAttended >= 2) {
        label = 'Strong Performer';
        tone = 'success';
        inferredReasons.push('High lifetime volume, competitive rating (>=1500), recent activity, and active contest participation.');
    } else if (ratingDelta > 15 || (recent7dSolved >= 5 && medHardRatio >= 0.4)) {
        label = 'Improving';
        tone = 'success';
        inferredReasons.push('Positive rating trajectory or strong recent Medium/Hard problem-solving momentum.');
    } else if (recent7dSolved === 0 || (contestsAttended === 0 && (currentRating ?? 0) < 1400)) {
        label = 'Needs Attention';
        tone = 'warning';
        inferredReasons.push('Recent drop in daily activity or lack of contest participation.');
    } else {
        label = 'Consistent Learner';
        tone = 'info';
        inferredReasons.push('Steady problem-solving activity across tracked days.');
    }

    return {
        label,
        tone,
        observedFacts,
        inferredReasons,
    };
}

export function normalizeSpreadsheetData({ contestTrackerRows, dailyUpdationRows, contestRatingRows }) {
    const ct = parseContestTracker(contestTrackerRows);
    const du = parseDailyUpdation(dailyUpdationRows);
    const cr = parseContestRating(contestRatingRows);

    const warnings = [...ct.warnings, ...du.warnings, ...cr.warnings];
    const students = [];

    for (const base of ct.records) {
        let duEntry = du.byKey.get(base.key);
        if (!duEntry && base.nameKey) {
            duEntry = du.byName.get(base.nameKey);
            if (duEntry) {
                warnings.push(`Matched "${base.name}" in Daily-Updation by name (LeetCode ID mismatch: "${base.leetcodeId}" vs "${duEntry.leetcodeId}").`);
            }
        }

        let crEntry = cr.byKey.get(base.key);
        if (!crEntry && base.nameKey) {
            crEntry = cr.byName.get(base.nameKey);
            if (crEntry) {
                warnings.push(`Matched "${base.name}" in Contest-Rating by name (LeetCode ID mismatch: "${base.leetcodeId}" vs "${crEntry.leetcodeId}").`);
            }
        }

        const dailyHistory = duEntry ? duEntry.dailyHistory : [];
        const hasDailyData = dailyHistory.length > 0;

        let easy = 0;
        let medium = 0;
        let hard = 0;
        let trackedTotal = 0;
        let activeDays = 0;
        let lastActiveDate = null;
        let currentStreak = 0;
        let longestStreak = 0;
        let runningStreak = 0;

        for (const day of dailyHistory) {
            easy += day.easy;
            medium += day.medium;
            hard += day.hard;
            trackedTotal += day.total;
            if (day.total > 0) {
                activeDays += 1;
                lastActiveDate = day.date;
                runningStreak += 1;
                if (runningStreak > longestStreak) longestStreak = runningStreak;
            } else {
                runningStreak = 0;
            }
        }
        currentStreak = runningStreak;

        const windowSize = config.activityWindowDays;
        const recentSlice = dailyHistory.slice(-windowSize);
        const prevSlice = dailyHistory.slice(-(windowSize * 2), -windowSize);
        const recent7dSolved = recentSlice.reduce((sum, d) => sum + d.total, 0);
        const previous7dSolved = prevSlice.reduce((sum, d) => sum + d.total, 0);

        // Weekly buckets (7 days each)
        const weeklyTrend = [];
        for (let i = 0; i < dailyHistory.length; i += 7) {
            const slice = dailyHistory.slice(i, i + 7);
            weeklyTrend.push({
                label: `Week ${Math.floor(i / 7) + 1}`,
                range: `${slice[0].date} - ${slice[slice.length - 1].date}`,
                easy: slice.reduce((s, d) => s + d.easy, 0),
                medium: slice.reduce((s, d) => s + d.medium, 0),
                hard: slice.reduce((s, d) => s + d.hard, 0),
                total: slice.reduce((s, d) => s + d.total, 0),
            });
        }

        const ratingHistory = crEntry ? crEntry.ratingHistory : [];
        const firstRating = ratingHistory.length > 0 ? ratingHistory[0].rating : base.trackerRating;
        const currentRating = ratingHistory.length > 0 ? ratingHistory[ratingHistory.length - 1].rating : base.trackerRating;
        const previousRating = ratingHistory.length > 1 ? ratingHistory[ratingHistory.length - 2].rating : firstRating;
        const peakRating = ratingHistory.length > 0 ? Math.max(...ratingHistory.map((r) => r.rating)) : currentRating;
        const ratingDelta = currentRating !== null && firstRating !== null ? Number((currentRating - firstRating).toFixed(2)) : 0;
        const lastContestDelta = currentRating !== null && previousRating !== null ? Number((currentRating - previousRating).toFixed(2)) : 0;

        const contestsAttended = base.contests.filter((c) => c.attended).length;
        const totalContestSolved = base.contests.reduce((s, c) => s + (c.attended ? c.solved : 0), 0);

        const student = {
            id: base.key,
            name: base.name,
            leetcodeId: base.leetcodeId,
            registerNumber: base.registerNumber,
            phone: base.phone,
            totalSolved: base.totalSolved,
            dailyBreakdown: { easy, medium, hard, total: trackedTotal },
            dailyHistory,
            weeklyTrend,
            hasDailyData,
            activeDays,
            currentStreak,
            longestStreak,
            lastActiveDate,
            recent7dSolved,
            previous7dSolved,
            isActive: hasDailyData && recent7dSolved > 0,
            currentRating,
            previousRating,
            firstRating,
            peakRating,
            ratingDelta,
            lastContestDelta,
            ratingHistory,
            contests: base.contests,
            contestsAttended,
            totalContestSolved,
        };

        student.classification = classifyStudent(student);
        students.push(student);
    }

    return {
        students,
        meta: {
            trackedDates: du.dates,
            contestTrackerContests: ct.contestColumns,
            contestRatingContests: cr.contestColumns,
            activityWindowDays: config.activityWindowDays,
            totalStudents: students.length,
            dataQualityWarnings: warnings,
        },
        dataDictionary: DATA_DICTIONARY,
    };
}
