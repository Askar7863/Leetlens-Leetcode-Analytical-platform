import { api } from '../services/api.js';
import { COLORS, renderChart } from '../charts/chartFactory.js';

let currentFilters = {
    search: '',
    dateStart: '',
    dateEnd: '',
    activity: 'all',
    performance: 'all',
    contestParticipation: 'all',
    ratingMin: '',
    ratingMax: '',
};

let onSelectStudentCallback = null;
let dateOptionsInitialized = false;

export function initOverviewPage({ onSelectStudent, onSyncTimestamp }) {
    onSelectStudentCallback = onSelectStudent;

    const filterIds = [
        ['filterSearch', 'search'],
        ['filterDateStart', 'dateStart'],
        ['filterDateEnd', 'dateEnd'],
        ['filterActivity', 'activity'],
        ['filterPerformance', 'performance'],
        ['filterContests', 'contestParticipation'],
        ['filterRatingMin', 'ratingMin'],
        ['filterRatingMax', 'ratingMax'],
    ];

    let debounceTimer = null;
    for (const [elId, key] of filterIds) {
        const el = document.getElementById(elId);
        if (!el) continue;
        const eventName = el.tagName === 'SELECT' ? 'change' : 'input';
        el.addEventListener(eventName, () => {
            currentFilters[key] = el.value;
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => loadOverviewData(onSyncTimestamp), 220);
        });
    }

    const resetBtn = document.getElementById('resetFiltersBtn');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            currentFilters = {
                search: '',
                dateStart: '',
                dateEnd: '',
                activity: 'all',
                performance: 'all',
                contestParticipation: 'all',
                ratingMin: '',
                ratingMax: '',
            };
            document.getElementById('filterSearch').value = '';
            document.getElementById('filterActivity').value = 'all';
            document.getElementById('filterPerformance').value = 'all';
            document.getElementById('filterContests').value = 'all';
            document.getElementById('filterRatingMin').value = '';
            document.getElementById('filterRatingMax').value = '';
            const startSel = document.getElementById('filterDateStart');
            const endSel = document.getElementById('filterDateEnd');
            if (startSel.options.length) startSel.selectedIndex = 0;
            if (endSel.options.length) endSel.selectedIndex = endSel.options.length - 1;
            loadOverviewData(onSyncTimestamp);
        });
    }
}

function populateDateDropdowns(dates) {
    if (dateOptionsInitialized || !dates || !dates.length) return;
    const startSel = document.getElementById('filterDateStart');
    const endSel = document.getElementById('filterDateEnd');
    if (!startSel || !endSel) return;

    startSel.innerHTML = dates.map((d) => `<option value="${d}">${d}</option>`).join('');
    endSel.innerHTML = dates.map((d) => `<option value="${d}">${d}</option>`).join('');
    startSel.selectedIndex = 0;
    endSel.selectedIndex = dates.length - 1;
    dateOptionsInitialized = true;
}

export async function loadOverviewData(onSyncTimestamp) {
    const [overview, contests] = await Promise.all([
        api.getOverview(currentFilters),
        api.getContestAnalytics(currentFilters),
    ]);

    if (onSyncTimestamp && overview.syncedAt) {
        onSyncTimestamp(overview.syncedAt);
    }

    populateDateDropdowns(overview.meta?.trackedDates || []);
    renderWarnings(overview.meta?.dataQualityWarnings || []);
    renderKpis(overview.kpis);
    renderProblemCharts(overview.charts);
    renderContestCharts(contests);
    renderInsights(overview.insights);
}

function renderWarnings(warnings) {
    const banner = document.getElementById('dataQualityBanner');
    if (!banner) return;
    if (!warnings.length) {
        banner.classList.add('hidden');
        return;
    }
    banner.classList.remove('hidden');
    banner.innerHTML = `<strong>Data Quality Notice (${warnings.length}):</strong> ${warnings.slice(0, 3).join(' | ')}`;
}

function renderKpis(kpis) {
    const set = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = typeof val === 'number' ? val.toLocaleString() : val;
    };
    set('kpiTotalStudents', kpis.totalRegisteredStudents);
    set('kpiActiveStudents', kpis.activeStudents);
    set('kpiInactiveStudents', kpis.inactiveStudents);
    set('kpiTotalSolved', kpis.totalProblemsSolved);
    set('kpiEasySolved', kpis.totalEasySolved);
    set('kpiMediumSolved', kpis.totalMediumSolved);
    set('kpiHardSolved', kpis.totalHardSolved);
    set('kpiAvgRating', kpis.averageRating);
    set('kpiContestParticipations', kpis.totalContestParticipations);
    set('kpiImprovingStudents', kpis.studentsImprovingRating);

    const inactiveSub = document.getElementById('kpiInactiveSub');
    if (inactiveSub) {
        inactiveSub.textContent = kpis.missingDailyStudents > 0
            ? `${kpis.missingDailyStudents} missing daily records`
            : '0 solves in last 7 tracked days';
    }
}

function renderProblemCharts(charts) {
    const diff = charts.difficultyDistribution;
    const totalDiff = diff.easy + diff.medium + diff.hard;
    const pct = (n) => (totalDiff > 0 ? ((n / totalDiff) * 100).toFixed(1) : '0.0');

    // 1. Difficulty Distribution Donut
    renderChart('chartDifficultyDonut', {
        type: 'doughnut',
        data: {
            labels: [
                `Easy (${diff.easy} · ${pct(diff.easy)}%)`,
                `Medium (${diff.medium} · ${pct(diff.medium)}%)`,
                `Hard (${diff.hard} · ${pct(diff.hard)}%)`,
            ],
            datasets: [{
                data: [diff.easy, diff.medium, diff.hard],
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

    // 2. Daily Problem-Solving Trend Line
    renderChart('chartDailyTrend', {
        type: 'line',
        data: {
            labels: charts.dailyTrend.map((d) => d.date),
            datasets: [{
                label: 'Problems Solved',
                data: charts.dailyTrend.map((d) => d.total),
                borderColor: COLORS.primary,
                backgroundColor: 'rgba(37, 99, 235, 0.1)',
                fill: true,
                tension: 0.25,
                pointRadius: 3,
            }],
        },
        options: {
            scales: {
                x: { grid: { display: false }, title: { display: true, text: 'Date' } },
                y: { beginAtZero: true, grid: { color: COLORS.grid }, title: { display: true, text: 'Problems Solved' } },
            },
        },
    });

    // 3. Student Performance Distribution Histogram
    renderChart('chartSolvedHistogram', {
        type: 'bar',
        data: {
            labels: charts.performanceDistribution.map((b) => b.label),
            datasets: [{
                label: 'Students',
                data: charts.performanceDistribution.map((b) => b.count),
                backgroundColor: COLORS.navy,
                borderRadius: 4,
            }],
        },
        options: {
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false }, title: { display: true, text: 'Lifetime Problems Solved' } },
                y: { beginAtZero: true, grid: { color: COLORS.grid }, title: { display: true, text: 'Student Count' } },
            },
        },
    });

    // 4. Top 10 Performing Students Horizontal Bar
    renderChart('chartTop10Solved', {
        type: 'bar',
        data: {
            labels: charts.topPerformingStudents.map((s) => s.name),
            datasets: [{
                label: 'Lifetime Problems Solved',
                data: charts.topPerformingStudents.map((s) => s.totalSolved),
                backgroundColor: COLORS.primary,
                borderRadius: 4,
            }],
        },
        options: {
            indexAxis: 'y',
            plugins: { legend: { display: false } },
            scales: {
                x: { beginAtZero: true, grid: { color: COLORS.grid }, title: { display: true, text: 'Problems Solved' } },
                y: { grid: { display: false } },
            },
        },
    });

    // 5. Student Activity Distribution
    const act = charts.activityDistribution;
    renderChart('chartActivityDist', {
        type: 'bar',
        data: {
            labels: ['Active (7d)', 'Inactive (7d)', 'Missing Daily Records'],
            datasets: [{
                label: 'Students',
                data: [act.active, act.inactive, act.missing],
                backgroundColor: [COLORS.easy, COLORS.medium, COLORS.muted],
                borderRadius: 4,
            }],
        },
        options: {
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false } },
                y: { beginAtZero: true, grid: { color: COLORS.grid }, title: { display: true, text: 'Students' } },
            },
        },
    });

    // 6. Performance by Difficulty across tiers
    const tiers = charts.performanceByDifficulty;
    renderChart('chartPerfByDifficulty', {
        type: 'bar',
        data: {
            labels: tiers.map((t) => `${t.group} (${t.studentCount})`),
            datasets: [
                { label: 'Avg Easy', data: tiers.map((t) => t.avgEasy), backgroundColor: COLORS.easy, borderRadius: 3 },
                { label: 'Avg Medium', data: tiers.map((t) => t.avgMedium), backgroundColor: COLORS.medium, borderRadius: 3 },
                { label: 'Avg Hard', data: tiers.map((t) => t.avgHard), backgroundColor: COLORS.hard, borderRadius: 3 },
            ],
        },
        options: {
            scales: {
                x: { grid: { display: false } },
                y: { beginAtZero: true, grid: { color: COLORS.grid }, title: { display: true, text: 'Avg Tracked Solves' } },
            },
        },
    });
}

function renderContestCharts(contests) {
    // 1. Contest Participation Trend
    renderChart('chartContestParticipation', {
        type: 'bar',
        data: {
            labels: contests.contestParticipationTrend.map((c) => c.contest.replace('Weekly Contest ', 'WC ').replace('Biweekly Contest ', 'BC ')),
            datasets: [{
                label: 'Participants',
                data: contests.contestParticipationTrend.map((c) => c.participants),
                backgroundColor: COLORS.primary,
                borderRadius: 4,
            }],
        },
        options: {
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false } },
                y: { beginAtZero: true, grid: { color: COLORS.grid }, title: { display: true, text: 'Attending Students' } },
            },
        },
    });

    // 2. Batch Rating Progression
    renderChart('chartBatchRatingTrend', {
        type: 'line',
        data: {
            labels: contests.ratingProgression.map((r) => r.contest),
            datasets: [{
                label: 'Batch Avg Rating',
                data: contests.ratingProgression.map((r) => r.averageRating),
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
                y: { grid: { color: COLORS.grid }, title: { display: true, text: 'Rating' } },
            },
        },
    });

    // 3. Rating Distribution Histogram
    renderChart('chartRatingHistogram', {
        type: 'bar',
        data: {
            labels: contests.ratingDistribution.map((b) => b.label),
            datasets: [{
                label: 'Students',
                data: contests.ratingDistribution.map((b) => b.count),
                backgroundColor: COLORS.navy,
                borderRadius: 4,
            }],
        },
        options: {
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false }, title: { display: true, text: 'Rating Bracket' } },
                y: { beginAtZero: true, grid: { color: COLORS.grid }, title: { display: true, text: 'Students' } },
            },
        },
    });

    // 4. Contest Participation Consistency
    const comp = contests.participationComparison;
    renderChart('chartContestConsistency', {
        type: 'doughnut',
        data: {
            labels: [
                `Consistent (4+): ${comp.consistent}`,
                `Occasional (1-3): ${comp.occasional}`,
                `None (0): ${comp.nonParticipant}`,
            ],
            datasets: [{
                data: [comp.consistent, comp.occasional, comp.nonParticipant],
                backgroundColor: [COLORS.easy, COLORS.medium, COLORS.muted],
                borderWidth: 2,
                borderColor: '#ffffff',
            }],
        },
        options: {
            cutout: '62%',
            plugins: { legend: { position: 'bottom' } },
        },
    });

    // 5. Top Contest Performers Leaderboard
    const tbody = document.getElementById('topContestTableBody');
    if (tbody) {
        if (!contests.topContestPerformers.length) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#64748b;">No matching contest performers found.</td></tr>';
            return;
        }
        tbody.innerHTML = contests.topContestPerformers.map((s) => {
            const deltaStr = `${s.ratingDelta >= 0 ? '+' : ''}${s.ratingDelta.toFixed(1)}`;
            const deltaClass = s.ratingDelta > 0 ? 'badge-success' : s.ratingDelta < 0 ? 'badge-critical' : 'badge-neutral';
            return `
                <tr class="clickable-row" data-student-id="${s.id}">
                    <td><strong>#${s.rank}</strong></td>
                    <td><strong>${escapeHtml(s.name)}</strong></td>
                    <td>${escapeHtml(s.leetcodeId)}</td>
                    <td><strong>${s.currentRating.toFixed(1)}</strong></td>
                    <td><span class="badge ${deltaClass}">${deltaStr}</span></td>
                    <td>${s.contestsAttended}</td>
                    <td>${s.totalSolved}</td>
                </tr>
            `;
        }).join('');

        tbody.querySelectorAll('tr[data-student-id]').forEach((row) => {
            row.addEventListener('click', () => {
                if (onSelectStudentCallback) {
                    onSelectStudentCallback(row.dataset.studentId);
                }
            });
        });
    }
}

function renderInsights(insights) {
    const grid = document.getElementById('insightsGrid');
    if (!grid) return;
    if (!insights || !insights.length) {
        grid.innerHTML = '<div class="card">No insights available for the current filter selection.</div>';
        return;
    }
    grid.innerHTML = insights.map((item) => `
        <div class="insight-card ${item.type}">
            <h4>${escapeHtml(item.title)}</h4>
            <p>${escapeHtml(item.detail)}</p>
        </div>
    `).join('');
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
