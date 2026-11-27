import './style.css'
import Chart from 'chart.js/auto';

// --- CONFIGURATION ---
const API_URL = 'http://localhost:3000/api/data'; // Connect to local proxy
const ENABLE_MOCK_DATA = false; // Try to fetch real data first

// --- STATE ---
let state = {
    students: [],
    filteredStudents: [],
    filters: {
        dept: 'All',
        year: 'All',
        search: '',
    },
    sortBy: 'totalSolved',
    charts: {}
};

document.addEventListener('DOMContentLoaded', async () => {
    // --- HERO & SCROLL ANIMATION ---
    initScrollAnimations();

    // --- DASHBOARD INITIALIZATION ---
    // Only fetch data and render dashboard if the leaderboard table (dashboard-specific element) exists
    if (document.getElementById('leaderboardTable')) {
        await fetchData();
        initFilters();
        initCharts();
        renderDashboard();
        initNavigation();
        initSync();
    }
});


// --- SCROLL ANIMATION LOGIC ---
function initScrollAnimations() {
    const bgLayer = document.getElementById('bgLayer');
    const dashboardLayer = document.getElementById('dashboardLayer');
    const particleLayer = document.getElementById('particleLayer');
    const heroContent = document.getElementById('heroContent');
    const scrollIndicator = document.querySelector('.scroll-indicator');

    // Initial Animation State (Fade in on load)
    setTimeout(() => {
        if (heroContent) heroContent.style.opacity = 1;
        if (dashboardLayer) {
            dashboardLayer.style.opacity = 1;
            dashboardLayer.style.transform = 'scale(1)';
        }
    }, 100);

    window.addEventListener('scroll', () => {
        const scrollY = window.scrollY;
        const windowHeight = window.innerHeight;

        // 0 to 1 as we scroll through the viewport
        const progress = Math.min(Math.max(scrollY / windowHeight, 0), 1);

        requestAnimationFrame(() => {
            // 1. Background Layers
            if (bgLayer) {
                const bgScale = 1 + (progress * 0.1);
                bgLayer.style.transform = `scale(${bgScale})`;
            }

            // Dashboard Hologram
            if (dashboardLayer) {
                dashboardLayer.style.opacity = Math.max(0, 1 - (progress * 1.5));
                const moveY = scrollY * -0.2;
                dashboardLayer.style.transform = `scale(1) translateY(${moveY}px)`;
            }

            // Particles
            if (particleLayer) {
                const particleMove = scrollY * -0.5;
                particleLayer.style.transform = `translateY(${particleMove}px)`;
            }

            // 4. Hero Content
            if (heroContent) {
                heroContent.style.opacity = Math.max(0, 1 - (progress * 2));
            }

            // Scroll Indicator
            if (scrollIndicator) {
                scrollIndicator.style.opacity = Math.max(0, 1 - (progress * 5));
            }
        });
    });
}

// --- DATA FETCHING ---
async function fetchData() {
    // Show spinner
    const spinner = document.getElementById('loadingSpinner');
    const table = document.getElementById('leaderboardTable');
    if (spinner) spinner.style.display = 'flex';
    if (table) table.style.display = 'none';

    try {
        console.log('Fetching from:', API_URL);
        const response = await fetch(API_URL);

        if (!response.ok) {
            const errText = await response.text();
            // Try parsing JSON error
            try {
                const errJson = JSON.parse(errText);
                throw new Error(errJson.error || `Server returned ${response.status}`);
            } catch (e) {
                throw new Error(errText || `Server returned ${response.status}`);
            }
        }

        const data = await response.json();

        if (data.error) {
            throw new Error(data.error);
        }

        if (Array.isArray(data)) {
            if (data.length === 0) {
                throw new Error("Connected to Sheet, but it is empty or has no data rows.");
            }
            state.students = data;
            // Hide spinner
            if (spinner) spinner.style.display = 'none';
            if (table) table.style.display = 'table';
        } else {
            throw new Error('Invalid data format received from server');
        }

    } catch (error) {
        console.error("Failed to fetch data:", error);
        if (spinner) spinner.style.display = 'none';

        // Show error message on UI
        const container = document.querySelector('.leaderboard-container');
        if (container) {
            container.innerHTML = `
                <div style="padding: 2rem; text-align: center; color: #ef4444; background: rgba(239, 68, 68, 0.1); border-radius: 12px; border: 1px solid #ef4444;">
                    <h3 style="margin-bottom: 0.5rem; font-size: 1.2rem;">Connection Error</h3>
                    <p style="margin-bottom: 1rem;">${error.message}</p>
                    <p style="font-size: 0.9rem; color: #cbd5e1;">1. Ensure the backend server is running (npm run server)<br>
                    2. Check if SPREADSHEET_ID is set in server.js<br>
                    3. Ensure the Service Account email has access to the sheet.</p>
                </div>
            `;
        }
    }

    // Sort initially if we have students
    if (state.students.length > 0) {
        sortData();
        state.filteredStudents = [...state.students];
    }
}

// --- CORE LOGIC ---
function renderDashboard() {
    renderSummaryCards();
    renderLeaderboard();
    updateCharts();
}

function processFilters() {
    let result = state.students;

    // Dept Filter
    if (state.filters.dept !== 'All') {
        result = result.filter(s => s.dept === state.filters.dept);
    }

    // Year Filter
    if (state.filters.year !== 'All') {
        result = result.filter(s => s.year === state.filters.year);
    }

    // Search
    if (state.filters.search) {
        const q = state.filters.search.toLowerCase();
        result = result.filter(s => s.name.toLowerCase().includes(q));
    }

    state.filteredStudents = result;
    // Re-sort because filtering shouldn't break sort
    sortData();
    renderLeaderboard();
}

function sortData() {
    if (!state.filteredStudents || state.filteredStudents.length === 0) return;
    const key = state.sortBy;
    state.filteredStudents.sort((a, b) => (b[key] || 0) - (a[key] || 0));
}

// --- DOM MANIPULATION ---
function renderSummaryCards() {
    const totalStudents = state.students.length;
    const totalSolved = state.students.reduce((acc, s) => acc + s.totalSolved, 0);
    const avgProblems = totalStudents ? Math.round(totalSolved / totalStudents) : 0;
    const avgRating = totalStudents ? Math.round(state.students.reduce((acc, s) => acc + s.rating, 0) / totalStudents) : 0;
    const totalContests = state.students.reduce((acc, s) => acc + s.contests, 0);

    animateValue('totalStudents', totalStudents);
    animateValue('totalProblems', avgProblems);
    animateValue('avgRating', avgRating);
    animateValue('totalContests', totalContests);
}

function renderLeaderboard() {
    const tbody = document.getElementById('leaderboardBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    state.filteredStudents.forEach((student, index) => {
        // --- History / Timeline Logic ---
        // Detect date keys from 'raw' property that are NOT standard keys
        let historyData = {};
        if (student.raw) {
            const standardKeys = ['name', 'dept', 'year', 'total solved', 'rating', 'contests', 'easy', 'medium', 'hard', 'arrays', 'graphs', 'dp', 'strings', 'trees', 'id'];
            Object.keys(student.raw).forEach(key => {
                if (!standardKeys.includes(key.toLowerCase()) && !isNaN(student.raw[key])) {
                    // Assume it's a date/history point if it's not standard and is a number
                    // You might want to sort these keys by date if they are date strings
                    historyData[key] = Number(student.raw[key]);
                }
            });
        }

        // Convert to array and sort to find "Yesterday"
        // Heuristic: If keys are dates, sort by date. If simple numbers/indices, sort numerically.
        // For now, let's assume keys are sortable strings like "2023-10-27" or "Day 1"
        const sortedHistoryKeys = Object.keys(historyData).sort();
        let solvedYesterday = 0;
        let historyValues = [];

        if (sortedHistoryKeys.length >= 2) {
            const last = historyData[sortedHistoryKeys[sortedHistoryKeys.length - 1]];
            const prev = historyData[sortedHistoryKeys[sortedHistoryKeys.length - 2]];
            solvedYesterday = last - prev;

            // Guard against negative if it represents daily count instead of cumulative
            // If the sheet stores "Daily Solved" instead of "Cumulative", user intention differs.
            // Assuming Cumulative based on "Total Solved" context.
            if (solvedYesterday < 0) solvedYesterday = 0;
        } else if (sortedHistoryKeys.length === 1) {
            // Only one day of history?
            solvedYesterday = historyData[sortedHistoryKeys[0]];
        }

        // Store for Modal usage
        student.historyTrace = {
            labels: sortedHistoryKeys,
            data: sortedHistoryKeys.map(k => historyData[k])
        };

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>#${index + 1}</td>
            <td style="font-weight: 600; color: #fff;">${student.name}</td>
            <td><span class="badge" style="background: rgba(255,255,255,0.1); color: var(--text-secondary);">${student.dept}</span></td>
            <td>${student.year}</td>
            <td style="color: var(--color-accent); font-weight: bold;">${student.totalSolved}</td>
            <td>${student.rating}</td>
        `;

        // Add specific listener for the View button to prevent row click if needed, or just row click
        // Let's keep row click for profile, but maybe the button specifically opens history tab?
        // Simplicity: Clicking anywhere opens modal, logic in modal renders the chart.
        tr.addEventListener('click', () => openStudentModal(student));

        tbody.appendChild(tr);
    });
}

// --- CHARTS ---
function initCharts() {
    // 1. Coding Growth Line Chart (Problems + Rating over time)
    const growthCanvas = document.getElementById('growthLineChart');
    if (growthCanvas) {
        const growthCtx = growthCanvas.getContext('2d');
        state.charts.growth = new Chart(growthCtx, {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'Problems Solved',
                    data: [],
                    borderColor: '#3b82f6',
                    backgroundColor: 'rgba(59, 130, 246, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.4,
                    pointRadius: 5,
                    pointHoverRadius: 7,
                    pointBackgroundColor: '#3b82f6',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2,
                    yAxisID: 'y'
                }, {
                    label: 'Avg Rating',
                    data: [],
                    borderColor: '#8b5cf6',
                    backgroundColor: 'rgba(139, 92, 246, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.4,
                    pointRadius: 5,
                    pointHoverRadius: 7,
                    pointBackgroundColor: '#8b5cf6',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2,
                    yAxisID: 'y1'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: 'index',
                    intersect: false
                },
                plugins: {
                    legend: {
                        display: true,
                        labels: { color: '#94a3b8', font: { size: 12 }, padding: 15 }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.9)',
                        borderColor: '#3b82f6',
                        borderWidth: 1,
                        titleColor: '#fff',
                        bodyColor: '#94a3b8',
                        padding: 12,
                        displayColors: true
                    }
                },
                scales: {
                    y: {
                        type: 'linear',
                        position: 'left',
                        beginAtZero: true,
                        grid: { color: 'rgba(255,255,255,0.05)' },
                        ticks: { color: '#94a3b8' },
                        title: { display: true, text: 'Problems Solved', color: '#3b82f6' }
                    },
                    y1: {
                        type: 'linear',
                        position: 'right',
                        beginAtZero: true,
                        grid: { display: false },
                        ticks: { color: '#94a3b8' },
                        title: { display: true, text: 'Rating', color: '#8b5cf6' }
                    },
                    x: {
                        grid: { display: false },
                        ticks: { color: '#94a3b8' }
                    }
                },
                animation: {
                    duration: 2000,
                    easing: 'easeInOutQuart'
                }
            }
        });
    }

    // 2. Contest Performance Chart (Bar + Line)
    const contestCanvas = document.getElementById('contestChart');
    if (contestCanvas) {
        const contestCtx = contestCanvas.getContext('2d');
        state.charts.contest = new Chart(contestCtx, {
            type: 'bar',
            data: {
                labels: [],
                datasets: [{
                    label: 'Score',
                    data: [],
                    backgroundColor: 'rgba(139, 92, 246, 0.6)',
                    borderColor: '#8b5cf6',
                    borderWidth: 2,
                    borderRadius: 8,
                    yAxisID: 'y'
                }, {
                    label: 'Rating Change',
                    data: [],
                    type: 'line',
                    borderColor: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.1)',
                    borderWidth: 3,
                    tension: 0.4,
                    pointRadius: 5,
                    pointBackgroundColor: '#10b981',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2,
                    yAxisID: 'y1'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: 'index',
                    intersect: false
                },
                plugins: {
                    legend: {
                        display: true,
                        labels: { color: '#94a3b8', font: { size: 11 } }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.9)',
                        borderColor: '#8b5cf6',
                        borderWidth: 1
                    }
                },
                scales: {
                    y: {
                        type: 'linear',
                        position: 'left',
                        beginAtZero: true,
                        grid: { color: 'rgba(255,255,255,0.05)' },
                        ticks: { color: '#94a3b8' },
                        title: { display: true, text: 'Score', color: '#8b5cf6' }
                    },
                    y1: {
                        type: 'linear',
                        position: 'right',
                        grid: { display: false },
                        ticks: { color: '#94a3b8' },
                        title: { display: true, text: 'Rating Δ', color: '#10b981' }
                    },
                    x: {
                        grid: { display: false },
                        ticks: { color: '#94a3b8', maxRotation: 45, minRotation: 45 }
                    }
                },
                animation: {
                    duration: 1500,
                    easing: 'easeInOutQuart'
                }
            }
        });
    }

    // 3. Modal Charts (Initialize empty)
    const modalRadarCanvas = document.getElementById('modalRadarChart');
    if (modalRadarCanvas) {
        const modalRadarCtx = modalRadarCanvas.getContext('2d');
        state.charts.modalRadar = new Chart(modalRadarCtx, {
            type: 'radar',
            data: {
                labels: ['Arrays', 'Graphs', 'DP', 'Strings', 'Trees'],
                datasets: [{
                    label: 'Strength',
                    data: [0, 0, 0, 0, 0],
                    borderColor: '#3b82f6',
                    backgroundColor: 'rgba(59, 130, 246, 0.2)',
                    pointBackgroundColor: '#3b82f6'
                }]
            },
            options: {
                responsive: true,
                scales: {
                    r: {
                        angleLines: { color: 'rgba(255,255,255,0.1)' },
                        grid: { color: 'rgba(255,255,255,0.1)' },
                        pointLabels: { color: '#ddd' },
                        ticks: { display: false, backdropColor: 'transparent' }
                    }
                }
            }
        });
    }

    const modalBarCanvas = document.getElementById('modalBarChart');
    if (modalBarCanvas) {
        const modalBarCtx = modalBarCanvas.getContext('2d');
        state.charts.modalBar = new Chart(modalBarCtx, {
            type: 'bar',
            data: {
                labels: ['Easy', 'Medium', 'Hard'],
                datasets: [{
                    data: [0, 0, 0],
                    backgroundColor: ['#22c55e', '#eab308', '#ef4444'],
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true,
                plugins: { legend: { display: false } },
                scales: {
                    y: { grid: { display: false }, ticks: { display: false } }, // Minimal look
                    x: { grid: { display: false }, ticks: { color: '#aaa' } }
                }
            }
        });
    }

    const modalLineCanvas = document.getElementById('modalLineChart');
    if (modalLineCanvas) {
        const modalLineCtx = modalLineCanvas.getContext('2d');
        state.charts.modalLine = new Chart(modalLineCtx, {
            type: 'line',
            data: {
                labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
                datasets: [{
                    label: 'Rating',
                    data: [1500, 1550, 1600, 1580, 1620, 1650],
                    borderColor: '#8b5cf6',
                    tension: 0.4,
                    pointRadius: 4
                }]
            },
            options: {
                responsive: true,
                scales: {
                    y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#aaa' } },
                    x: { grid: { display: false }, ticks: { color: '#aaa' } }
                }
            }
        });
    }
}

function updateCharts() {
    const students = state.students;

    // 1. Update Coding Growth Line Chart
    if (state.charts.growth) {
        // Generate last 6 months data
        const months = ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan'];
        const monthlyProblems = months.map((_, idx) => {
            const factor = (idx + 1) / months.length;
            return Math.round(students.reduce((sum, s) => sum + s.totalSolved, 0) * factor / students.length);
        });
        const monthlyRating = months.map((_, idx) => {
            const avgRating = students.reduce((sum, s) => sum + (s.rating || 0), 0) / students.length;
            return Math.round(avgRating * (0.7 + (idx * 0.05)));
        });

        state.charts.growth.data.labels = months;
        state.charts.growth.data.datasets[0].data = monthlyProblems;
        state.charts.growth.data.datasets[1].data = monthlyRating;
        state.charts.growth.update();
    }

    // 2. Update Contest Performance Chart
    if (state.charts.contest) {
        // Simulate recent contests
        const contests = ['WC-480', 'WC-481', 'WC-482', 'WC-483', 'WC-484'];
        const scores = contests.map(() => Math.round(50 + Math.random() * 100));
        const ratingChanges = contests.map(() => Math.round(-20 + Math.random() * 50));

        state.charts.contest.data.labels = contests;
        state.charts.contest.data.datasets[0].data = scores;
        state.charts.contest.data.datasets[1].data = ratingChanges;
        state.charts.contest.update();
    }
}

// --- EVENTS ---
function initFilters() {
    // Populate Dropdowns unique values
    const depts = new Set(state.students.map(s => s.dept));
    const years = new Set(state.students.map(s => s.year));

    const deptSelect = document.getElementById('deptFilter');
    if (deptSelect) {
        depts.forEach(d => {
            const option = document.createElement('option');
            option.value = d;
            option.innerText = d;
            deptSelect.appendChild(option);
        });
        deptSelect.addEventListener('change', (e) => {
            state.filters.dept = e.target.value;
            processFilters();
        });
    }

    const yearSelect = document.getElementById('yearFilter');
    if (yearSelect) {
        years.forEach(y => {
            const option = document.createElement('option');
            option.value = y;
            option.innerText = `Year ${y}`;
            yearSelect.appendChild(option);
        });
        yearSelect.addEventListener('change', (e) => {
            state.filters.year = e.target.value;
            processFilters();
        });
    }

    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            state.filters.search = e.target.value;
            processFilters();
        });
    }

    // Sort Buttons
    document.querySelectorAll('.sort-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            // Remove active class from all
            document.querySelectorAll('.sort-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            state.sortBy = btn.getAttribute('data-sort');
            processFilters(); // Re-sort
        });
    });

    // Modal Close
    const closeBtn = document.getElementById('closeModal');
    if (closeBtn) closeBtn.addEventListener('click', closeStudentModal);

    const modalObj = document.getElementById('profileModal');
    if (modalObj) {
        modalObj.addEventListener('click', (e) => {
            if (e.target === modalObj) closeStudentModal();
        });
    }
}

// --- MODAL ---
function openStudentModal(student) {
    const modal = document.getElementById('profileModal');
    if (!modal) return;

    // Set Text
    document.getElementById('modalName').innerText = student.name;
    document.getElementById('modalDept').innerText = `${student.dept} - ${student.year}`;
    document.getElementById('modalSolved').innerText = student.totalSolved;
    document.getElementById('modalRating').innerText = student.rating;
    document.getElementById('modalContests').innerText = student.contests;

    // Update Radar
    if (state.charts.modalRadar) {
        state.charts.modalRadar.data.datasets[0].data = [
            student.topicStats.Arrays,
            student.topicStats.Graphs,
            student.topicStats.DP,
            student.topicStats.Strings,
            student.topicStats.Trees
        ];
        state.charts.modalRadar.update();
    }

    // Update Difficulty Bar
    if (state.charts.modalBar) {
        state.charts.modalBar.data.datasets[0].data = [
            student.breakdown.easy,
            student.breakdown.medium,
            student.breakdown.hard
        ];
        state.charts.modalBar.update();
    }

    // Update Line Chart (Soling History)
    if (state.charts.modalLine) {
        let labels = [];
        let dataPoints = [];

        if (student.historyTrace && student.historyTrace.labels.length > 0) {
            labels = student.historyTrace.labels;
            dataPoints = student.historyTrace.data;
        } else {
            // Fallback if no history exists yet
            labels = ['Start', 'Now'];
            dataPoints = [Math.max(0, student.totalSolved - 10), student.totalSolved];
        }

        state.charts.modalLine.data.labels = labels;
        state.charts.modalLine.data.datasets[0].label = 'Problems Solved';
        state.charts.modalLine.data.datasets[0].data = dataPoints;
        state.charts.modalLine.data.datasets[0].borderColor = '#22c55e'; // Green for specific progress
        state.charts.modalLine.update();
    }

    // Show
    modal.classList.add('active');
}

function closeStudentModal() {
    const modal = document.getElementById('profileModal');
    if (modal) modal.classList.remove('active');
}

// Function to open history modal with daily progress
window.openHistoryModal = function(studentName) {
    const student = state.students.find(s => s.name === studentName);
    if (!student) return;
    
    // Create history modal if it doesn't exist
    let historyModal = document.getElementById('historyModal');
    if (!historyModal) {
        historyModal = document.createElement('div');
        historyModal.id = 'historyModal';
        historyModal.className = 'modal-overlay';
        historyModal.innerHTML = `
            <div class="modal-content glass-card" style="max-width: 900px;">
                <button class="close-modal" onclick="closeHistoryModal()">&times;</button>
                <div class="modal-header">
                    <h2 id="historyModalName">Student Name</h2>
                    <span class="badge" id="historyModalDept">Dept</span>
                </div>
                <div style="margin-top: 2rem;">
                    <h3 style="margin-bottom: 1rem; color: var(--text-primary);">Daily Progress History</h3>
                    <div id="historyTableContainer" style="max-height: 400px; overflow-y: auto;">
                        <table style="width: 100%; border-collapse: collapse; color: var(--text-secondary);">
                            <thead style="position: sticky; top: 0; background: rgba(15, 23, 42, 0.95); z-index: 1;">
                                <tr>
                                    <th style="padding: 1rem; text-align: left; border-bottom: 1px solid rgba(255,255,255,0.1);">Date</th>
                                    <th style="padding: 1rem; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.1);">Total Solved</th>
                                    <th style="padding: 1rem; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.1);">Daily Progress</th>
                                </tr>
                            </thead>
                            <tbody id="historyTableBody">
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(historyModal);
    }
    
    // Populate modal
    document.getElementById('historyModalName').innerText = student.name;
    document.getElementById('historyModalDept').innerText = `${student.dept} - ${student.year}`;
    
    // Generate history table
    const tbody = document.getElementById('historyTableBody');
    tbody.innerHTML = '';
    
    if (student.historyTrace && student.historyTrace.labels.length > 0) {
        student.historyTrace.labels.forEach((date, idx) => {
            const solved = student.historyTrace.data[idx];
            const prevSolved = idx > 0 ? student.historyTrace.data[idx - 1] : 0;
            const dailyProgress = solved - prevSolved;
            
            const row = document.createElement('tr');
            row.innerHTML = `
                <td style="padding: 0.75rem; border-bottom: 1px solid rgba(255,255,255,0.05);">${date}</td>
                <td style="padding: 0.75rem; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.05); font-weight: 600; color: var(--color-accent);">${solved}</td>
                <td style="padding: 0.75rem; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.05);">
                    ${dailyProgress > 0 ? `<span style="color: #22c55e; font-weight: 600;">+${dailyProgress}</span>` : '<span style="color: #64748b;">0</span>'}
                </td>
            `;
            tbody.appendChild(row);
        });
    } else {
        tbody.innerHTML = '<tr><td colspan="3" style="padding: 2rem; text-align: center; color: var(--text-secondary);">No history data available yet</td></tr>';
    }
    
    historyModal.classList.add('active');
}

window.closeHistoryModal = function() {
    const modal = document.getElementById('historyModal');
    if (modal) modal.classList.remove('active');
}

// --- UTILS ---
function animateValue(id, end) {
    const obj = document.getElementById(id);
    if (!obj) return;
    const start = 0;
    const duration = 1000;
    let startTimestamp = null;
    const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);
        obj.innerHTML = Math.floor(progress * (end - start) + start);
        if (progress < 1) {
            window.requestAnimationFrame(step);
        }
    };
    window.requestAnimationFrame(step);
}

// --- NAVIGATION ---
function initNavigation() {
    const navItems = document.querySelectorAll('.nav-item[data-section]');
    const sections = {
        'overview': document.getElementById('overview-section'),
        'analytics': document.getElementById('analytics-section'),
        'sync': document.getElementById('sync-section'),
        'settings': document.getElementById('settings-section')
    };

    // Show overview by default
    if (sections.overview) {
        sections.overview.style.display = 'block';
    }

    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const sectionName = item.getAttribute('data-section');
            
            // Update active nav item
            navItems.forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');
            
            // Show selected section, hide others
            Object.keys(sections).forEach(key => {
                if (sections[key]) {
                    sections[key].style.display = key === sectionName ? 'block' : 'none';
                }
            });
            
            // Initialize section-specific content
            if (sectionName === 'analytics') {
                renderAnalytics();
            } else if (sectionName === 'sync') {
                updateSyncInfo();
            }
        });
    });
}

// --- ANALYTICS SECTION ---
const analyticsData = {
    performanceTrend: [],
    topicMastery: {},
    difficultyStats: {},
    contestPerformance: [],
    dailyActivity: []
};

function renderAnalytics() {
    if (!state.students.length) return;
    
    // Generate analytics data
    generateAnalyticsData();
    
    // Update stats cards
    updateAnalyticsStats();
    
    // Create all charts
    createPerformanceGrowthChart();
    createTopicMasteryChart();
    createDifficultyBreakdownChart();
    createContestPerformanceChart();
    createActivityHeatmapChart();
}

function generateAnalyticsData() {
    // 1. Performance Trend (simulate 6-month growth)
    const months = ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan'];
    analyticsData.performanceTrend = months.map((month, idx) => {
        const progress = idx / months.length;
        const avgSolved = Math.round(40 + (state.students.reduce((sum, s) => sum + s.totalSolved, 0) / state.students.length - 40) * progress);
        const avgRating = Math.round(950 + (state.students.reduce((sum, s) => sum + s.rating, 0) / state.students.length - 950) * progress);
        return { month, avgSolved, avgRating };
    });
    
    // 2. Topic Mastery (simulate topic strengths)
    analyticsData.topicMastery = {
        'Arrays': 75 + Math.random() * 15,
        'Strings': 70 + Math.random() * 15,
        'Trees': 65 + Math.random() * 15,
        'Graphs': 60 + Math.random() * 15,
        'DP': 55 + Math.random() * 15,
        'Greedy': 58 + Math.random() * 15,
        'Backtracking': 63 + Math.random() * 15
    };
    
    // 3. Difficulty Stats (aggregate from students)
    const totalEasy = state.students.reduce((sum, s) => sum + (s.breakdown?.easy || 0), 0);
    const totalMedium = state.students.reduce((sum, s) => sum + (s.breakdown?.medium || 0), 0);
    const totalHard = state.students.reduce((sum, s) => sum + (s.breakdown?.hard || 0), 0);
    
    analyticsData.difficultyStats = {
        easy: totalEasy,
        medium: totalMedium,
        hard: totalHard,
        acceptanceRate: 68 + Math.random() * 12
    };
    
    // 4. Contest Performance (last 6 contests)
    const contests = ['WC-480', 'BC-172', 'WC-481', 'WC-482', 'WC-484', 'WC-486'];
    analyticsData.contestPerformance = contests.map((contest, idx) => ({
        contest,
        score: 80 + Math.random() * 60,
        ratingChange: -15 + Math.random() * 40
    }));
    
    // 5. Daily Activity (last 30 days)
    analyticsData.dailyActivity = [];
    const today = new Date();
    for (let i = 29; i >= 0; i--) {
        const date = new Date(today);
        date.setDate(date.getDate() - i);
        analyticsData.dailyActivity.push({
            date: date.toISOString().split('T')[0],
            count: Math.floor(Math.random() * 8)
        });
    }
}

function updateAnalyticsStats() {
    // Top Performer
    const topStudent = [...state.students].sort((a, b) => b.totalSolved - a.totalSolved)[0];
    document.getElementById('topPerformer').textContent = topStudent.name.split(' ')[0];
    document.getElementById('topPerformerScore').textContent = `${topStudent.totalSolved} problems`;
    
    // Avg Solved Per Student
    const avgSolved = Math.round(state.students.reduce((sum, s) => sum + s.totalSolved, 0) / state.students.length);
    document.getElementById('avgSolvedPerStudent').textContent = avgSolved;
    
    // Completion Rate
    const completionRate = Math.round(analyticsData.difficultyStats.acceptanceRate);
    document.getElementById('completionRate').textContent = `${completionRate}%`;
    
    // Active Today (simulate)
    const activeToday = Math.floor(state.students.length * (0.3 + Math.random() * 0.2));
    document.getElementById('activeToday').textContent = activeToday;
}

function createPerformanceGrowthChart() {
    const canvas = document.getElementById('performanceGrowthChart');
    if (!canvas || state.charts.performanceGrowth) return;
    
    const ctx = canvas.getContext('2d');
    state.charts.performanceGrowth = new Chart(ctx, {
        type: 'line',
        data: {
            labels: analyticsData.performanceTrend.map(d => d.month),
            datasets: [
                {
                    label: 'Avg Problems Solved',
                    data: analyticsData.performanceTrend.map(d => d.avgSolved),
                    borderColor: '#3b82f6',
                    backgroundColor: 'rgba(59, 130, 246, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.4,
                    pointRadius: 5,
                    pointBackgroundColor: '#3b82f6',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2,
                    yAxisID: 'y'
                },
                {
                    label: 'Avg Rating',
                    data: analyticsData.performanceTrend.map(d => d.avgRating),
                    borderColor: '#8b5cf6',
                    backgroundColor: 'rgba(139, 92, 246, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.4,
                    pointRadius: 5,
                    pointBackgroundColor: '#8b5cf6',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2,
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { 
                    display: true, 
                    position: 'top',
                    labels: { color: '#94a3b8', padding: 20, font: { size: 12 } }
                },
                tooltip: {
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    borderColor: '#3b82f6',
                    borderWidth: 1,
                    titleColor: '#fff',
                    bodyColor: '#94a3b8',
                    padding: 12
                }
            },
            scales: {
                y: {
                    type: 'linear',
                    position: 'left',
                    grid: { color: 'rgba(59, 130, 246, 0.1)' },
                    ticks: { color: '#3b82f6' },
                    title: { display: true, text: 'Problems Solved', color: '#3b82f6' }
                },
                y1: {
                    type: 'linear',
                    position: 'right',
                    grid: { display: false },
                    ticks: { color: '#8b5cf6' },
                    title: { display: true, text: 'Rating', color: '#8b5cf6' }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#94a3b8' }
                }
            },
            animation: { duration: 1500, easing: 'easeInOutQuart' }
        }
    });
}

function createTopicMasteryChart() {
    const canvas = document.getElementById('topicMasteryChart');
    if (!canvas || state.charts.topicMastery) return;
    
    const ctx = canvas.getContext('2d');
    const topics = Object.keys(analyticsData.topicMastery);
    const scores = Object.values(analyticsData.topicMastery);
    
    state.charts.topicMastery = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: topics,
            datasets: [{
                label: 'Mastery Level',
                data: scores,
                backgroundColor: 'rgba(139, 92, 246, 0.2)',
                borderColor: '#8b5cf6',
                borderWidth: 3,
                pointBackgroundColor: '#8b5cf6',
                pointBorderColor: '#fff',
                pointBorderWidth: 2,
                pointRadius: 5,
                pointHoverRadius: 7
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    borderColor: '#8b5cf6',
                    borderWidth: 1,
                    callbacks: {
                        label: (context) => `${context.label}: ${Math.round(context.parsed.r)}%`
                    }
                }
            },
            scales: {
                r: {
                    min: 0,
                    max: 100,
                    ticks: { 
                        stepSize: 20,
                        color: '#64748b',
                        backdropColor: 'transparent'
                    },
                    grid: { color: 'rgba(139, 92, 246, 0.2)' },
                    pointLabels: { color: '#94a3b8', font: { size: 11 } }
                }
            },
            animation: { duration: 1500, easing: 'easeInOutQuart' }
        }
    });
}

function createDifficultyBreakdownChart() {
    const canvas = document.getElementById('difficultyBreakdownChart');
    if (!canvas || state.charts.difficultyBreakdown) return;
    
    const ctx = canvas.getContext('2d');
    const { easy, medium, hard } = analyticsData.difficultyStats;
    
    state.charts.difficultyBreakdown = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Difficulty Distribution'],
            datasets: [
                {
                    label: 'Easy',
                    data: [easy],
                    backgroundColor: 'rgba(34, 197, 94, 0.8)',
                    borderColor: '#22c55e',
                    borderWidth: 2
                },
                {
                    label: 'Medium',
                    data: [medium],
                    backgroundColor: 'rgba(251, 146, 60, 0.8)',
                    borderColor: '#fb923c',
                    borderWidth: 2
                },
                {
                    label: 'Hard',
                    data: [hard],
                    backgroundColor: 'rgba(239, 68, 68, 0.8)',
                    borderColor: '#ef4444',
                    borderWidth: 2
                }
            ]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { 
                    position: 'top',
                    labels: { color: '#94a3b8', padding: 15 }
                },
                tooltip: {
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    borderColor: '#3b82f6',
                    borderWidth: 1
                }
            },
            scales: {
                x: {
                    stacked: true,
                    grid: { color: 'rgba(255,255,255,0.05)' },
                    ticks: { color: '#94a3b8' }
                },
                y: {
                    stacked: true,
                    grid: { display: false },
                    ticks: { color: '#94a3b8' }
                }
            },
            animation: { duration: 1500, easing: 'easeInOutQuart' }
        }
    });
}

function createContestPerformanceChart() {
    const canvas = document.getElementById('contestPerformanceChart');
    if (!canvas || state.charts.contestPerf) return;
    
    const ctx = canvas.getContext('2d');
    
    state.charts.contestPerf = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: analyticsData.contestPerformance.map(c => c.contest),
            datasets: [
                {
                    type: 'bar',
                    label: 'Score',
                    data: analyticsData.contestPerformance.map(c => c.score),
                    backgroundColor: 'rgba(139, 92, 246, 0.7)',
                    borderColor: '#8b5cf6',
                    borderWidth: 2,
                    borderRadius: 6,
                    yAxisID: 'y'
                },
                {
                    type: 'line',
                    label: 'Rating Change',
                    data: analyticsData.contestPerformance.map(c => c.ratingChange),
                    borderColor: '#22c55e',
                    backgroundColor: 'transparent',
                    borderWidth: 3,
                    tension: 0.3,
                    pointRadius: 5,
                    pointBackgroundColor: '#22c55e',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2,
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: {
                    position: 'top',
                    labels: { color: '#94a3b8', padding: 15 }
                },
                tooltip: {
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    borderColor: '#8b5cf6',
                    borderWidth: 1
                }
            },
            scales: {
                y: {
                    type: 'linear',
                    position: 'left',
                    grid: { color: 'rgba(139, 92, 246, 0.1)' },
                    ticks: { color: '#8b5cf6' },
                    title: { display: true, text: 'Score', color: '#8b5cf6' }
                },
                y1: {
                    type: 'linear',
                    position: 'right',
                    grid: { display: false },
                    ticks: { color: '#22c55e' },
                    title: { display: true, text: 'Rating Δ', color: '#22c55e' }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#94a3b8', font: { size: 10 } }
                }
            },
            animation: { duration: 1500, easing: 'easeInOutQuart' }
        }
    });
}

function createActivityHeatmapChart() {
    const canvas = document.getElementById('activityHeatmapChart');
    if (!canvas || state.charts.activityHeatmap) return;
    
    const ctx = canvas.getContext('2d');
    
    // Group by week
    const weeks = [];
    for (let i = 0; i < analyticsData.dailyActivity.length; i += 7) {
        weeks.push(analyticsData.dailyActivity.slice(i, i + 7));
    }
    
    const labels = weeks[0]?.map((_, idx) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][idx]) || [];
    const datasets = weeks.map((week, weekIdx) => ({
        label: `Week ${weekIdx + 1}`,
        data: week.map(day => day.count),
        backgroundColor: week.map(day => {
            const intensity = day.count / 8;
            return `rgba(59, 130, 246, ${0.2 + intensity * 0.8})`;
        }),
        borderColor: '#3b82f6',
        borderWidth: 1
    }));
    
    state.charts.activityHeatmap = new Chart(ctx, {
        type: 'bar',
        data: { labels, datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    borderColor: '#3b82f6',
                    borderWidth: 1,
                    callbacks: {
                        title: (items) => items[0].label,
                        label: (context) => `${context.raw} problems solved`
                    }
                }
            },
            scales: {
                x: {
                    stacked: false,
                    grid: { display: false },
                    ticks: { color: '#94a3b8' }
                },
                y: {
                    beginAtZero: true,
                    max: 10,
                    grid: { color: 'rgba(59, 130, 246, 0.1)' },
                    ticks: { color: '#94a3b8', stepSize: 2 }
                }
            },
            animation: { duration: 1500, easing: 'easeInOutQuart' }
        }
    });
}

// --- SYNC SECTION ---
function initSync() {
    const syncButton = document.getElementById('syncButton');
    if (syncButton) {
        syncButton.addEventListener('click', handleSync);
    }
    updateSyncInfo();
}

async function handleSync() {
    const syncButton = document.getElementById('syncButton');
    const syncStatus = document.getElementById('syncStatus');
    
    syncButton.disabled = true;
    syncButton.textContent = 'Syncing...';
    syncStatus.innerHTML = '<span style="color: var(--color-accent);">⏳ Fetching data from Google Sheets...</span>';
    
    try {
        await fetchData();
        renderDashboard();
        updateCharts(state.students);
        
        const now = new Date().toLocaleString();
        localStorage.setItem('lastSyncTime', now);
        
        syncStatus.innerHTML = '<span style="color: #22c55e;">✅ Sync successful!</span>';
        updateSyncInfo();
        
        setTimeout(() => {
            syncStatus.innerHTML = '';
        }, 3000);
    } catch (error) {
        syncStatus.innerHTML = '<span style="color: #ef4444;">❌ Sync failed. Please check your connection.</span>';
    } finally {
        syncButton.disabled = false;
        syncButton.textContent = 'Sync Now';
    }
}

function updateSyncInfo() {
    const lastSync = localStorage.getItem('lastSyncTime') || 'Never';
    const lastSyncEl = document.getElementById('lastSyncTime');
    if (lastSyncEl) lastSyncEl.textContent = lastSync;
    
    const recordsCount = document.getElementById('recordsCount');
    if (recordsCount) recordsCount.textContent = state.students.length;
    
    const lastUpdate = document.getElementById('lastUpdate');
    if (lastUpdate) lastUpdate.textContent = new Date().toLocaleTimeString();
}

