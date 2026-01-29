import './style.css'
import './dashboard.css'

// --- CONFIGURATION ---
const API_URL = 'http://localhost:3000/api/data';

// --- STATE ---
let state = {
    students: [],
    filteredStudents: [],
    filters: {
        dept: 'All',
        year: 'All',
        search: '',
    },
    sortBy: 'dailyProgress'
};

document.addEventListener('DOMContentLoaded', async () => {
    await fetchData();
    initFilters();
    renderTracking();
});

// --- DATA FETCHING ---
async function fetchData() {
    const spinner = document.getElementById('trackingLoadingSpinner');
    const table = document.getElementById('trackingTable');
    if (spinner) spinner.style.display = 'flex';
    if (table) table.style.display = 'none';

    try {
        const response = await fetch(API_URL);
        if (!response.ok) {
            throw new Error(`Server returned ${response.status}`);
        }

        const data = await response.json();
        console.log('Raw data from sheet:', data); // Debug: see what we're getting
        if (Array.isArray(data) && data.length > 0) {
            console.log('First student data:', data[0]); // Debug: see structure
            console.log('First student dateHistory:', data[0].dateHistory); // Debug dates
            state.students = data;
            processHistoryData();
            if (spinner) spinner.style.display = 'none';
            if (table) table.style.display = 'table';
        } else {
            throw new Error("No data available");
        }
    } catch (error) {
        console.error("Failed to fetch data:", error);
        if (spinner) spinner.style.display = 'none';
        const container = document.querySelector('.leaderboard-container');
        if (container) {
            container.innerHTML = `
                <div style="padding: 2rem; text-align: center; color: #ef4444;">
                    <h3>Connection Error</h3>
                    <p>${error.message}</p>
                </div>
            `;
        }
    }

    sortData();
    state.filteredStudents = [...state.students];
}

// --- PROCESS HISTORY DATA ---
function processHistoryData() {
    // Filter out students with name 'Unknown' or empty names
    state.students = state.students.filter(student => 
        student.name && 
        student.name.trim() !== '' && 
        student.name.toLowerCase() !== 'unknown'
    );
    
    state.students.forEach(student => {
        // Calculate yesterday's total and daily progress from dateHistory
        if (student.dateHistory) {
            const dates = Object.keys(student.dateHistory).sort((a, b) => {
                const [dayA, monthA] = a.split('-');
                const [dayB, monthB] = b.split('-');
                const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                const monthDiff = months.indexOf(monthA) - months.indexOf(monthB);
                if (monthDiff !== 0) return monthDiff;
                return parseInt(dayA) - parseInt(dayB);
            });
            
            if (dates.length >= 1) {
                // Show the LAST column's value as "Yesterday"
                const lastDate = dates[dates.length - 1];
                student.yesterdayTotal = student.dateHistory[lastDate].total || 0;
                
                // Calculate daily progress from last two columns
                if (dates.length >= 2) {
                    const previousTotal = student.dateHistory[dates[dates.length - 2]].total || 0;
                    student.dailyProgress = Math.max(0, student.yesterdayTotal - previousTotal);
                } else {
                    student.dailyProgress = student.yesterdayTotal;
                }
            } else {
                student.yesterdayTotal = 0;
                student.dailyProgress = 0;
            }
            
            // Create history trace for modal
            student.historyTrace = {
                labels: dates,
                data: dates.map(date => student.dateHistory[date].total || 0),
                breakdown: dates.map(date => ({
                    date: date,
                    easy: student.dateHistory[date].easy || 0,
                    medium: student.dateHistory[date].medium || 0,
                    hard: student.dateHistory[date].hard || 0,
                    total: student.dateHistory[date].total || 0
                }))
            };
        } else {
            student.yesterday = 0;
            student.historyTrace = { labels: [], data: [], breakdown: [] };
        }
    });
}

// --- CORE LOGIC ---
function renderTracking() {
    renderSummaryCards();
    renderTrackingTable();
}

function renderSummaryCards() {
    const activeToday = state.students.filter(s => s.dailyProgress > 0).length;
    const totalProgress = state.students.reduce((sum, s) => sum + (s.dailyProgress || 0), 0);
    const avgGrowth = state.students.length > 0 ? (totalProgress / state.students.length).toFixed(1) : 0;
    const topPerformer = state.students.reduce((top, s) => s.dailyProgress > (top.dailyProgress || 0) ? s : top, {name: 'N/A'});

    document.getElementById('activeToday').textContent = activeToday;
    document.getElementById('totalProgress').textContent = `+${totalProgress}`;
    document.getElementById('avgGrowth').textContent = avgGrowth;
    document.getElementById('topPerformer').textContent = topPerformer.name;
}

function renderTrackingTable() {
    const tbody = document.getElementById('trackingTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    state.filteredStudents.forEach((student, index) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>#${index + 1}</td>
            <td style="font-weight: 600; color: #fff;">${student.name}</td>
            <td><span class="badge" style="background: rgba(255,255,255,0.1); color: var(--text-secondary);">${student.dept}</span></td>
            <td>${student.year}</td>
            <td style="color: var(--color-accent); font-weight: bold;">
                ${student.yesterdayTotal > 0 ? `<span style="color: #22c55e; font-weight: 600;">${student.yesterdayTotal}</span>` : '<span style="color: #64748b;">0</span>'}
            </td>
            <td>
                <button class="action-btn view-history-btn" style="padding: 0.4rem 1rem; background: rgba(99, 102, 241, 0.2); border: 1px solid #6366f1; border-radius: 6px; color: #a5b4fc; cursor: pointer; font-size: 0.85rem;">View</button>
            </td>
        `;

        tr.querySelector('.view-history-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            openHistoryModal(student);
        });

        tbody.appendChild(tr);
    });
}

function processFilters() {
    let result = state.students;

    if (state.filters.dept !== 'All') {
        result = result.filter(s => s.dept === state.filters.dept);
    }

    if (state.filters.year !== 'All') {
        result = result.filter(s => s.year === state.filters.year);
    }

    if (state.filters.search) {
        const q = state.filters.search.toLowerCase();
        result = result.filter(s => s.name.toLowerCase().includes(q));
    }

    state.filteredStudents = result;
    sortData();
    renderTrackingTable();
}

function sortData() {
    if (!state.filteredStudents || state.filteredStudents.length === 0) return;
    const key = state.sortBy;
    state.filteredStudents.sort((a, b) => (b[key] || 0) - (a[key] || 0));
}

// --- FILTERS ---
function initFilters() {
    // Populate department filter
    const depts = [...new Set(state.students.map(s => s.dept))];
    const deptFilter = document.getElementById('trackingDeptFilter');
    depts.forEach(dept => {
        const opt = document.createElement('option');
        opt.value = dept;
        opt.textContent = dept;
        deptFilter.appendChild(opt);
    });

    // Populate year filter
    const years = [...new Set(state.students.map(s => s.year))];
    const yearFilter = document.getElementById('trackingYearFilter');
    years.forEach(year => {
        const opt = document.createElement('option');
        opt.value = year;
        opt.textContent = year;
        yearFilter.appendChild(opt);
    });

    // Event listeners
    deptFilter.addEventListener('change', (e) => {
        state.filters.dept = e.target.value;
        processFilters();
    });

    yearFilter.addEventListener('change', (e) => {
        state.filters.year = e.target.value;
        processFilters();
    });

    const searchInput = document.getElementById('trackingSearchInput');
    searchInput.addEventListener('input', (e) => {
        state.filters.search = e.target.value;
        processFilters();
    });

    // Sort buttons
    document.querySelectorAll('.sort-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.sort-btn').forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            state.sortBy = e.target.getAttribute('data-sort');
            sortData();
            renderTrackingTable();
        });
    });
}

// --- HISTORY MODAL ---
function openHistoryModal(student) {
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
                                    <th style="padding: 1rem; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.1);">Easy / Medium / Hard</th>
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
    
    document.getElementById('historyModalName').innerText = student.name;
    document.getElementById('historyModalDept').innerText = `${student.dept} - ${student.year}`;
    
    const tbody = document.getElementById('historyTableBody');
    tbody.innerHTML = '';
    
    if (student.historyTrace && student.historyTrace.breakdown && student.historyTrace.breakdown.length > 0) {
        // Show only last 30 days
        const last30Days = student.historyTrace.breakdown.slice(-30);
        
        last30Days.forEach((dayData, idx) => {
            const prevTotal = idx > 0 ? last30Days[idx - 1].total : 0;
            const dailyProgress = dayData.total - prevTotal;
            
            const row = document.createElement('tr');
            row.innerHTML = `
                <td style="padding: 0.75rem; border-bottom: 1px solid rgba(255,255,255,0.05);">${dayData.date}</td>
                <td style="padding: 0.75rem; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.05);">
                    <span style="color: #22c55e;">${dayData.easy}</span> / 
                    <span style="color: #f59e0b;">${dayData.medium}</span> / 
                    <span style="color: #ef4444;">${dayData.hard}</span>
                </td>
                <td style="padding: 0.75rem; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.05); font-weight: 600; color: var(--color-accent);">${dayData.total}</td>
                <td style="padding: 0.75rem; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.05);">
                    ${dailyProgress > 0 ? `<span style="color: #22c55e; font-weight: 600;">+${dailyProgress}</span>` : '<span style="color: #64748b;">0</span>'}
                </td>
            `;
            tbody.appendChild(row);
        });
    } else {
        tbody.innerHTML = '<tr><td colspan="4" style="padding: 2rem; text-align: center; color: var(--text-secondary);">No history data available yet</td></tr>';
    }
    
    historyModal.classList.add('active');
}

window.closeHistoryModal = function() {
    const modal = document.getElementById('historyModal');
    if (modal) modal.classList.remove('active');
}
