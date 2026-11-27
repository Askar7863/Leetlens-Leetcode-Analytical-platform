import { api } from '../services/api.js';
import { COLORS, renderChart } from '../charts/chartFactory.js';

let selectedStudent = null;
let currentRecommendations = [];
let selectedIndices = new Set();

export function initStudentPage() {
    const searchInput = document.getElementById('studentSearchInput');
    const dropdown = document.getElementById('studentSearchDropdown');
    let searchTimer = null;

    if (searchInput && dropdown) {
        searchInput.addEventListener('input', () => {
            const q = searchInput.value.trim();
            clearTimeout(searchTimer);
            if (!q) {
                dropdown.classList.add('hidden');
                dropdown.innerHTML = '';
                return;
            }
            searchTimer = setTimeout(async () => {
                try {
                    const { results } = await api.searchStudents(q);
                    renderSearchDropdown(results, dropdown, searchInput);
                } catch {
                    dropdown.classList.add('hidden');
                }
            }, 180);
        });

        document.addEventListener('click', (e) => {
            if (!searchInput.contains(e.target) && !dropdown.contains(e.target)) {
                dropdown.classList.add('hidden');
            }
        });
    }

    const analyseBtn = document.getElementById('analyseAiBtn');
    if (analyseBtn) {
        analyseBtn.addEventListener('click', handleAnalyseWithAi);
    }

    const selectAllBtn = document.getElementById('selectAllBtn');
    const deselectAllBtn = document.getElementById('deselectAllBtn');
    const whatsappBtn = document.getElementById('suggestWhatsappBtn');

    if (selectAllBtn) {
        selectAllBtn.addEventListener('click', () => {
            selectedIndices = new Set(currentRecommendations.map((_, idx) => idx));
            renderRecommendations();
        });
    }
    if (deselectAllBtn) {
        deselectAllBtn.addEventListener('click', () => {
            selectedIndices.clear();
            renderRecommendations();
        });
    }
    if (whatsappBtn) {
        whatsappBtn.addEventListener('click', handleSuggestWhatsapp);
    }
}

function renderSearchDropdown(results, dropdown, searchInput) {
    if (!results || !results.length) {
        dropdown.innerHTML = '<div class="search-option"><div class="search-option-main"><span>No matching students found</span></div></div>';
        dropdown.classList.remove('hidden');
        return;
    }

    dropdown.innerHTML = results.map((s) => `
        <div class="search-option" data-student-id="${s.id}">
            <div class="search-option-main">
                <strong>${escapeHtml(s.name)}</strong>
                <span>@${escapeHtml(s.leetcodeId)} &bull; ${escapeHtml(s.classification)}</span>
            </div>
            <div class="search-option-meta">
                <div>Rating: <strong>${s.currentRating !== null ? s.currentRating.toFixed(1) : 'N/A'}</strong></div>
                <div>Solved: <strong>${s.totalSolved}</strong></div>
            </div>
        </div>
    `).join('');

    dropdown.classList.remove('hidden');

    dropdown.querySelectorAll('.search-option[data-student-id]').forEach((el) => {
        el.addEventListener('click', () => {
            const id = el.dataset.studentId;
            dropdown.classList.add('hidden');
            searchInput.value = '';
            loadStudentProfile(id);
        });
    });
}

export async function loadStudentProfile(studentId) {
    const emptyState = document.getElementById('studentEmptyState');
    const detailContainer = document.getElementById('studentDetailContainer');
    const aiSection = document.getElementById('aiSection');
    const aiResult = document.getElementById('aiResultContainer');
    const aiError = document.getElementById('aiErrorBox');

    if (emptyState) emptyState.textContent = 'Loading student analytics...';
    if (aiSection) aiSection.classList.add('hidden');
    if (aiResult) aiResult.classList.add('hidden');
    if (aiError) aiError.classList.add('hidden');
    currentRecommendations = [];
    selectedIndices.clear();

    const data = await api.getStudentAnalytics(studentId);
    selectedStudent = data.student;

    if (emptyState) emptyState.classList.add('hidden');
    if (detailContainer) detailContainer.classList.remove('hidden');

    renderProfileSummary(data.student);
    renderIndividualCharts(data.student, data.batchAverages);
}

function renderProfileSummary(s) {
    document.getElementById('stuName').textContent = s.name;
    document.getElementById('stuHandle').textContent = s.leetcodeId;
    document.getElementById('stuLastActive').textContent = s.lastActiveDate || 'No activity in tracked window';

    const actBadge = document.getElementById('stuActivityBadge');
    actBadge.textContent = s.isActive ? 'Active (Last 7d)' : s.hasDailyData ? 'Inactive (Last 7d)' : 'Missing Daily Data';
    actBadge.className = `badge ${s.isActive ? 'badge-success' : s.hasDailyData ? 'badge-warning' : 'badge-neutral'}`;

    const classBadge = document.getElementById('stuClassBadge');
    classBadge.textContent = s.classification.label;
    classBadge.className = `badge badge-${s.classification.tone}`;

    document.getElementById('stuRating').textContent = s.currentRating !== null ? s.currentRating.toFixed(1) : 'N/A';
    const deltaSign = s.ratingDelta >= 0 ? '+' : '';
    document.getElementById('stuRatingDelta').textContent = `Contest delta: ${deltaSign}${s.ratingDelta.toFixed(1)}`;
    document.getElementById('stuTotalSolved').textContent = s.totalSolved.toLocaleString();
    document.getElementById('stuEasy').textContent = s.dailyBreakdown.easy;
    document.getElementById('stuMedium').textContent = s.dailyBreakdown.medium;
    document.getElementById('stuHard').textContent = s.dailyBreakdown.hard;
    document.getElementById('stuContests').textContent = `${s.contestsAttended} / ${s.contests.length}`;
    document.getElementById('stuPeakRating').textContent = `Peak: ${s.peakRating !== null ? s.peakRating.toFixed(1) : 'N/A'}`;
    document.getElementById('stuRecent7d').textContent = s.recent7dSolved;
    document.getElementById('stuStreak').textContent = `Streak: ${s.currentStreak}d (Max ${s.longestStreak}d)`;

    document.getElementById('stuObservedFacts').innerHTML = s.classification.observedFacts
        .map((f) => `<li>${escapeHtml(f)}</li>`)
        .join('');
    document.getElementById('stuInferredReasons').innerHTML = s.classification.inferredReasons
        .map((r) => `<li>${escapeHtml(r)}</li>`)
        .join('');
}

function renderIndividualCharts(s, batch) {
    // 1. Difficulty Donut
    const d = s.dailyBreakdown;
    renderChart('stuDifficultyDonut', {
        type: 'doughnut',
        data: {
            labels: [`Easy (${d.easy})`, `Medium (${d.medium})`, `Hard (${d.hard})`],
            datasets: [{
                data: [d.easy, d.medium, d.hard],
                backgroundColor: [COLORS.easy, COLORS.medium, COLORS.hard],
                borderWidth: 2,
                borderColor: '#ffffff',
            }],
        },
        options: {
            cutout: '64%',
            plugins: { legend: { position: 'bottom' } },
        },
    });

    // 2. Daily Problem-Solving Activity Line
    renderChart('stuDailyLine', {
        type: 'line',
        data: {
            labels: s.dailyHistory.map((item) => item.date),
            datasets: [{
                label: 'Total Solved',
                data: s.dailyHistory.map((item) => item.total),
                borderColor: COLORS.primary,
                backgroundColor: 'rgba(37, 99, 235, 0.1)',
                fill: true,
                tension: 0.2,
                pointRadius: 3,
            }],
        },
        options: {
            scales: {
                x: { grid: { display: false } },
                y: { beginAtZero: true, grid: { color: COLORS.grid }, title: { display: true, text: 'Problems' } },
            },
        },
    });

    // 3. Contest Rating Progression Line
    renderChart('stuRatingLine', {
        type: 'line',
        data: {
            labels: s.ratingHistory.map((r) => r.contest),
            datasets: [{
                label: 'Rating',
                data: s.ratingHistory.map((r) => r.rating),
                borderColor: COLORS.navy,
                backgroundColor: 'rgba(30, 41, 59, 0.08)',
                fill: true,
                tension: 0.2,
                pointRadius: 3,
            }],
        },
        options: {
            scales: {
                x: { grid: { display: false } },
                y: { grid: { color: COLORS.grid }, title: { display: true, text: 'Contest Rating' } },
            },
        },
    });

    // 4. Weekly Problem-Solving Trend Bar
    renderChart('stuWeeklyBar', {
        type: 'bar',
        data: {
            labels: s.weeklyTrend.map((w) => `${w.label} (${w.range})`),
            datasets: [
                { label: 'Easy', data: s.weeklyTrend.map((w) => w.easy), backgroundColor: COLORS.easy },
                { label: 'Medium', data: s.weeklyTrend.map((w) => w.medium), backgroundColor: COLORS.medium },
                { label: 'Hard', data: s.weeklyTrend.map((w) => w.hard), backgroundColor: COLORS.hard },
            ],
        },
        options: {
            scales: {
                x: { stacked: true, grid: { display: false } },
                y: { stacked: true, beginAtZero: true, grid: { color: COLORS.grid }, title: { display: true, text: 'Problems' } },
            },
        },
    });

    // 5. Student vs Batch Average Comparison
    renderChart('stuBatchCompareBar', {
        type: 'bar',
        data: {
            labels: ['Tracked Total', 'Easy', 'Medium', 'Hard', 'Contests Attended'],
            datasets: [
                {
                    label: s.name,
                    data: [d.total, d.easy, d.medium, d.hard, s.contestsAttended],
                    backgroundColor: COLORS.primary,
                    borderRadius: 4,
                },
                {
                    label: 'Batch Average',
                    data: [batch.avgTrackedTotal, batch.avgEasy, batch.avgMedium, batch.avgHard, batch.avgContests],
                    backgroundColor: COLORS.muted,
                    borderRadius: 4,
                },
            ],
        },
        options: {
            scales: {
                x: { grid: { display: false } },
                y: { beginAtZero: true, grid: { color: COLORS.grid } },
            },
        },
    });

    // 6. Contest Participation History Table
    const tbody = document.getElementById('stuContestTableBody');
    if (tbody) {
        tbody.innerHTML = s.contests.map((c) => `
            <tr>
                <td>${escapeHtml(c.name)}</td>
                <td><span class="badge ${c.attended ? 'badge-success' : 'badge-neutral'}">${c.attended ? 'Attended' : 'Not Attended'}</span></td>
                <td><strong>${c.attended ? c.solved : '—'}</strong></td>
            </tr>
        `).join('');
    }
}

async function handleAnalyseWithAi() {
    if (!selectedStudent) return;

    const btn = document.getElementById('analyseAiBtn');
    const aiSection = document.getElementById('aiSection');
    const loadingBox = document.getElementById('aiLoadingBox');
    const errorBox = document.getElementById('aiErrorBox');
    const resultContainer = document.getElementById('aiResultContainer');

    aiSection.classList.remove('hidden');
    loadingBox.classList.remove('hidden');
    errorBox.classList.add('hidden');
    resultContainer.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Analysing with Groq AI...';

    try {
        const res = await api.analyseStudent(selectedStudent.id);
        const a = res.analysis;

        document.getElementById('aiGeneratedAt').textContent = `Generated: ${new Date(res.generatedAt).toLocaleString()}`;
        document.getElementById('aiSummary').textContent = a.student_summary;
        document.getElementById('aiSolvedNote').textContent = a.solved_history_note || '';
        document.getElementById('aiStrengths').innerHTML = a.strengths.map((x) => `<li>${escapeHtml(x)}</li>`).join('');
        document.getElementById('aiWeaknesses').innerHTML = a.weaknesses.map((x) => `<li>${escapeHtml(x)}</li>`).join('');
        document.getElementById('aiActivity').textContent = a.activity_assessment;
        document.getElementById('aiRating').textContent = a.rating_assessment;
        document.getElementById('aiStrategy').textContent = `Strategy: ${a.improvement_strategy}`;

        currentRecommendations = a.recommendations || [];
        selectedIndices.clear();
        renderRecommendations();

        resultContainer.classList.remove('hidden');
    } catch (err) {
        errorBox.textContent = err.message || 'Failed to generate AI analysis.';
        errorBox.classList.remove('hidden');
    } finally {
        loadingBox.classList.add('hidden');
        btn.disabled = false;
        btn.textContent = 'Analyse Student with AI';
    }
}

function renderRecommendations() {
    const list = document.getElementById('recommendationsList');
    const counter = document.getElementById('selectionCounter');
    const whatsappStatus = document.getElementById('whatsappStatus');
    if (whatsappStatus) whatsappStatus.classList.add('hidden');

    if (counter) {
        counter.textContent = `Selected: ${selectedIndices.size} / ${currentRecommendations.length} Problems`;
    }

    if (!list) return;
    list.innerHTML = currentRecommendations.map((rec, idx) => {
        const isChecked = selectedIndices.has(idx);
        const diffBadge = rec.difficulty === 'Easy' ? 'badge-success' : rec.difficulty === 'Medium' ? 'badge-warning' : 'badge-critical';
        const prioBadge = rec.priority === 'High' ? 'badge-critical' : rec.priority === 'Medium' ? 'badge-warning' : 'badge-neutral';
        return `
            <div class="rec-card ${isChecked ? 'selected' : ''}" data-rec-idx="${idx}">
                <input type="checkbox" class="rec-checkbox" data-check-idx="${idx}" ${isChecked ? 'checked' : ''} />
                <div class="rec-body">
                    <div class="rec-top">
                        <span class="rec-title">${idx + 1}. ${escapeHtml(rec.title)}</span>
                        <span class="badge ${diffBadge}">${escapeHtml(rec.difficulty)}</span>
                    </div>
                    <div class="rec-tags">
                        <span class="badge badge-info">${escapeHtml(rec.topic)}</span>
                        <span class="badge ${prioBadge}">Priority: ${escapeHtml(rec.priority)}</span>
                    </div>
                    <p class="rec-reason">${escapeHtml(rec.reason)}</p>
                    <a href="${escapeHtml(rec.url)}" target="_blank" rel="noopener noreferrer" class="rec-link">Open on LeetCode &rarr;</a>
                </div>
            </div>
        `;
    }).join('');

    list.querySelectorAll('.rec-checkbox').forEach((cb) => {
        cb.addEventListener('change', (e) => {
            const idx = Number(e.target.dataset.checkIdx);
            if (e.target.checked) selectedIndices.add(idx);
            else selectedIndices.delete(idx);
            renderRecommendations();
        });
    });
}

async function handleSuggestWhatsapp() {
    if (!selectedStudent) return;
    const statusEl = document.getElementById('whatsappStatus');
    const selectedProblems = [...selectedIndices]
        .sort((a, b) => a - b)
        .map((idx) => currentRecommendations[idx]);

    if (!selectedProblems.length) {
        statusEl.className = 'alert alert-warning';
        statusEl.textContent = 'Please select at least 1 problem before sending via WhatsApp.';
        statusEl.classList.remove('hidden');
        return;
    }

    try {
        const payload = await api.buildWhatsappMessage(selectedStudent.id, selectedProblems);
        statusEl.className = 'alert alert-success';
        statusEl.textContent = `Opened WhatsApp for ${selectedStudent.name} (${payload.phone}) with ${payload.selectedCount} selected problem(s). Review and send in WhatsApp.`;
        statusEl.classList.remove('hidden');
        window.open(payload.whatsappUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
        statusEl.className = 'alert alert-error';
        statusEl.textContent = err.message || 'Failed to prepare WhatsApp message.';
        statusEl.classList.remove('hidden');
    }
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
