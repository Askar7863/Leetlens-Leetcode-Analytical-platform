import './styles/app.css';
import { api, getToken, setToken, clearToken, setUnauthorizedHandler } from './services/api.js';
import { initOverviewPage, loadOverviewData } from './pages/overviewPage.js';
import { initStudentPage, loadStudentProfile } from './pages/studentPage.js';
import { destroyAllCharts } from './charts/chartFactory.js';

let currentPage = 'overview';

document.addEventListener('DOMContentLoaded', async () => {
    wireAuthEvents();
    wireShellEvents();
    initOverviewPage({
        onSelectStudent: async (studentId) => {
            switchPage('student');
            await loadStudentProfile(studentId);
        },
        onSyncTimestamp: updateSyncTimestamp,
    });
    initStudentPage();

    setUnauthorizedHandler(() => {
        showLoginView();
    });

    if (getToken()) {
        try {
            const { user } = await api.me();
            await enterApp(user);
            return;
        } catch {
            clearToken();
        }
    }
    showLoginView();
});

function wireAuthEvents() {
    const loginForm = document.getElementById('loginForm');
    const toggleBtn = document.getElementById('togglePasswordBtn');
    const passwordInput = document.getElementById('loginPassword');
    const emailInput = document.getElementById('loginEmail');
    const loginError = document.getElementById('loginError');
    const submitBtn = document.getElementById('loginSubmitBtn');

    if (toggleBtn && passwordInput) {
        toggleBtn.addEventListener('click', () => {
            const isHidden = passwordInput.type === 'password';
            passwordInput.type = isHidden ? 'text' : 'password';
            toggleBtn.textContent = isHidden ? 'Hide' : 'Show';
        });
    }

    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            loginError.classList.add('hidden');

            const email = emailInput.value.trim();
            const password = passwordInput.value;
            if (!email || !password) {
                loginError.textContent = 'Please enter both email and password.';
                loginError.classList.remove('hidden');
                return;
            }

            submitBtn.disabled = true;
            submitBtn.textContent = 'Authenticating...';

            try {
                const res = await api.login(email, password);
                setToken(res.token);
                await enterApp(res.user);
            } catch (err) {
                loginError.textContent = err.message || 'Invalid credentials.';
                loginError.classList.remove('hidden');
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Sign In to Dashboard';
            }
        });
    }
}

function wireShellEvents() {
    document.querySelectorAll('.nav-link[data-page]').forEach((btn) => {
        btn.addEventListener('click', () => {
            switchPage(btn.dataset.page);
            document.getElementById('sidebar')?.classList.remove('open');
        });
    });

    const mobileBtn = document.getElementById('mobileMenuBtn');
    const sidebar = document.getElementById('sidebar');
    if (mobileBtn && sidebar) {
        mobileBtn.addEventListener('click', () => sidebar.classList.toggle('open'));
    }

    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            try {
                await api.logout();
            } catch {
                // Ignore logout network error
            }
            clearToken();
            destroyAllCharts();
            showLoginView();
        });
    }

    const refreshBtn = document.getElementById('refreshDataBtn');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', async () => {
            refreshBtn.disabled = true;
            refreshBtn.textContent = 'Syncing...';
            clearGlobalAlert();
            try {
                const syncRes = await api.syncData();
                updateSyncTimestamp(syncRes.syncedAt);
                if (currentPage === 'overview') {
                    await loadOverviewData(updateSyncTimestamp);
                }
            } catch (err) {
                showGlobalAlert(err.message || 'Failed to sync spreadsheet data.');
            } finally {
                refreshBtn.disabled = false;
                refreshBtn.textContent = 'Refresh Data';
            }
        });
    }
}

async function enterApp(user) {
    document.getElementById('loginView')?.classList.add('hidden');
    document.getElementById('appShell')?.classList.remove('hidden');
    document.getElementById('trainerProfileLabel').textContent = `${user.name} (${user.email})`;

    const initialHash = window.location.hash === '#student' || window.location.hash === '#activity' ? 'student' : 'overview';
    switchPage(initialHash);

    clearGlobalAlert();
    try {
        await loadOverviewData(updateSyncTimestamp);
    } catch (err) {
        showGlobalAlert(err.message || 'Failed to load dashboard data.');
    }
}

function showLoginView() {
    document.getElementById('appShell')?.classList.add('hidden');
    document.getElementById('loginView')?.classList.remove('hidden');
}

function switchPage(page) {
    currentPage = page;
    const overviewEl = document.getElementById('overviewPage');
    const studentEl = document.getElementById('studentPage');
    const breadcrumbs = document.getElementById('breadcrumbs');
    const title = document.getElementById('topPageTitle');

    document.querySelectorAll('.nav-link[data-page]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.page === page);
    });

    if (page === 'student') {
        overviewEl?.classList.add('hidden');
        studentEl?.classList.remove('hidden');
        if (breadcrumbs) breadcrumbs.textContent = 'Leetlens / Student Analytics';
        if (title) title.textContent = 'Individual Student Analytics & AI Analysis';
    } else {
        studentEl?.classList.add('hidden');
        overviewEl?.classList.remove('hidden');
        if (breadcrumbs) breadcrumbs.textContent = 'Leetlens / Overview';
        if (title) title.textContent = 'Overall Analytics Dashboard';
    }
}

function updateSyncTimestamp(iso) {
    const el = document.getElementById('lastSyncedLabel');
    if (el && iso) {
        el.textContent = `Last synced: ${new Date(iso).toLocaleTimeString()}`;
    }
}

function showGlobalAlert(msg) {
    const el = document.getElementById('globalAlert');
    if (el) {
        el.textContent = msg;
        el.classList.remove('hidden');
    }
}

function clearGlobalAlert() {
    const el = document.getElementById('globalAlert');
    if (el) {
        el.classList.add('hidden');
        el.textContent = '';
    }
}
