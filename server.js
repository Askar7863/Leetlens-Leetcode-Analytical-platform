import express from 'express';
import cors from 'cors';
import { config } from './server/config.js';
import { requireAuth, handleLogin, handleMe, handleLogout } from './server/auth.js';
import { fetchAndNormalizeSheets, getSyncStatus } from './server/sheets.js';
import { computeOverviewAnalytics, computeContestAnalytics, computeStudentAnalytics } from './server/analytics.js';
import { analyzeStudentWithGroq } from './server/ai.js';
import { buildWhatsAppPayload } from './server/whatsapp.js';

const app = express();

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (_req, res) => {
    res.json({
        status: 'ok',
        service: 'CodePulse API',
        groqConfigured: Boolean(config.groqApiKey),
        whatsappFallback: config.whatsappDefaultNumber,
        ...getSyncStatus(),
    });
});

// Authentication routes
app.post('/api/auth/login', handleLogin);
app.get('/api/auth/me', requireAuth, handleMe);
app.post('/api/auth/logout', requireAuth, handleLogout);

// Data sync & dictionary
app.post('/api/data/sync', requireAuth, async (_req, res) => {
    try {
        const dataset = await fetchAndNormalizeSheets(true);
        res.json({
            ok: true,
            syncedAt: dataset.syncedAt,
            syncDurationMs: dataset.syncDurationMs,
            totalStudents: dataset.students.length,
            dataQualityWarnings: dataset.meta.dataQualityWarnings,
        });
    } catch (error) {
        console.error('Sync failed:', error);
        res.status(500).json({ error: error.message || 'Failed to sync Google Sheets.' });
    }
});

app.get('/api/data/dictionary', requireAuth, async (_req, res) => {
    try {
        const dataset = await fetchAndNormalizeSheets(false);
        res.json({
            dictionary: dataset.dataDictionary,
            warnings: dataset.meta.dataQualityWarnings,
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Overall analytics dashboard
app.get('/api/dashboard/overview', requireAuth, async (req, res) => {
    try {
        const dataset = await fetchAndNormalizeSheets(false);
        const overview = computeOverviewAnalytics(dataset, req.query);
        res.json(overview);
    } catch (error) {
        console.error('Overview error:', error);
        res.status(500).json({ error: error.message || 'Failed to compute overview analytics.' });
    }
});

app.get('/api/dashboard/contest-analytics', requireAuth, async (req, res) => {
    try {
        const dataset = await fetchAndNormalizeSheets(false);
        const contests = computeContestAnalytics(dataset, req.query);
        res.json(contests);
    } catch (error) {
        console.error('Contest analytics error:', error);
        res.status(500).json({ error: error.message || 'Failed to compute contest analytics.' });
    }
});

// Students list & search
app.get('/api/students', requireAuth, async (req, res) => {
    try {
        const dataset = await fetchAndNormalizeSheets(false);
        const q = (req.query.q || '').trim().toLowerCase();
        const list = dataset.students
            .filter((s) => !q || s.name.toLowerCase().includes(q) || s.leetcodeId.toLowerCase().includes(q))
            .map((s) => ({
                id: s.id,
                name: s.name,
                leetcodeId: s.leetcodeId,
                totalSolved: s.totalSolved,
                dailyBreakdown: s.dailyBreakdown,
                currentRating: s.currentRating,
                ratingDelta: s.ratingDelta,
                contestsAttended: s.contestsAttended,
                isActive: s.isActive,
                lastActiveDate: s.lastActiveDate,
                classification: s.classification.label,
                classificationTone: s.classification.tone,
            }));
        res.json({ students: list, syncedAt: dataset.syncedAt });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/students/search', requireAuth, async (req, res) => {
    try {
        const dataset = await fetchAndNormalizeSheets(false);
        const q = (req.query.q || '').trim().toLowerCase();
        if (!q) return res.json({ results: [] });

        const results = dataset.students
            .filter((s) => s.name.toLowerCase().includes(q) || s.leetcodeId.toLowerCase().includes(q))
            .slice(0, 15)
            .map((s) => ({
                id: s.id,
                name: s.name,
                leetcodeId: s.leetcodeId,
                currentRating: s.currentRating,
                totalSolved: s.totalSolved,
                isActive: s.isActive,
                classification: s.classification.label,
            }));

        res.json({ results });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Individual student analytics
app.get('/api/students/:studentId/analytics', requireAuth, async (req, res) => {
    try {
        const dataset = await fetchAndNormalizeSheets(false);
        const result = computeStudentAnalytics(dataset, req.params.studentId);
        if (!result) {
            return res.status(404).json({ error: 'Student not found.' });
        }
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Explicit Groq AI analysis (only triggered by trainer clicking Analyse Student with AI)
app.post('/api/students/:studentId/analyse', requireAuth, async (req, res) => {
    try {
        const dataset = await fetchAndNormalizeSheets(false);
        const result = computeStudentAnalytics(dataset, req.params.studentId);
        if (!result) {
            return res.status(404).json({ error: 'Student not found.' });
        }

        const analysis = await analyzeStudentWithGroq(result.student, result.batchAverages);
        res.json({
            studentId: result.student.id,
            studentName: result.student.name,
            generatedAt: new Date().toISOString(),
            analysis,
        });
    } catch (error) {
        console.error('AI analysis error:', error);
        res.status(error.statusCode || 500).json({ error: error.message || 'AI analysis failed.' });
    }
});

// WhatsApp message builder
app.post('/api/students/:studentId/whatsapp-message', requireAuth, async (req, res) => {
    try {
        const dataset = await fetchAndNormalizeSheets(false);
        const student = dataset.students.find((s) => s.id === req.params.studentId);
        if (!student) {
            return res.status(404).json({ error: 'Student not found.' });
        }
        const payload = buildWhatsAppPayload(student, req.body?.problems);
        res.json(payload);
    } catch (error) {
        res.status(error.statusCode || 400).json({ error: error.message || 'Failed to generate WhatsApp message.' });
    }
});

app.listen(config.port, () => {
    console.log(`CodePulse API running on http://localhost:${config.port}`);
});
