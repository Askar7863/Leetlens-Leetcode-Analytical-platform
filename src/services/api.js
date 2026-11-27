const rawApiBase =
    import.meta.env.VITE_API_URL ||
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'http://localhost:3000/api'
        : '/api');

const normalizedBase = rawApiBase.replace(/\/+$/, '');
const API_BASE = normalizedBase.endsWith('/api') ? normalizedBase : `${normalizedBase}/api`;
const TOKEN_KEY = 'codepulse_trainer_token';

export function getToken() {
    return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
    localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
    localStorage.removeItem(TOKEN_KEY);
}

let onUnauthorized = null;
export function setUnauthorizedHandler(fn) {
    onUnauthorized = fn;
}

async function request(path, options = {}) {
    const token = getToken();
    const headers = {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
    };
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers,
    });

    const text = await res.text();
    let data = {};
    try {
        data = text ? JSON.parse(text) : {};
    } catch {
        data = { error: text || `HTTP ${res.status}` };
    }

    if (res.status === 401) {
        clearToken();
        if (onUnauthorized && !path.startsWith('/auth/login')) {
            onUnauthorized();
        }
        throw new Error(data.error || 'Unauthorized');
    }

    if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
    }

    return data;
}

export const api = {
    login: (email, password) =>
        request('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
        }),
    me: () => request('/auth/me'),
    logout: () => request('/auth/logout', { method: 'POST' }),
    syncData: () => request('/data/sync', { method: 'POST' }),
    getOverview: (filters = {}) => {
        const params = new URLSearchParams();
        Object.entries(filters).forEach(([k, v]) => {
            if (v !== undefined && v !== null && String(v).trim() !== '') {
                params.set(k, String(v).trim());
            }
        });
        const qs = params.toString();
        return request(`/dashboard/overview${qs ? `?${qs}` : ''}`);
    },
    getContestAnalytics: (filters = {}) => {
        const params = new URLSearchParams();
        Object.entries(filters).forEach(([k, v]) => {
            if (v !== undefined && v !== null && String(v).trim() !== '') {
                params.set(k, String(v).trim());
            }
        });
        const qs = params.toString();
        return request(`/dashboard/contest-analytics${qs ? `?${qs}` : ''}`);
    },
    searchStudents: (query) => request(`/students/search?q=${encodeURIComponent(query)}`),
    getStudentAnalytics: (studentId) => request(`/students/${encodeURIComponent(studentId)}/analytics`),
    analyseStudent: (studentId) =>
        request(`/students/${encodeURIComponent(studentId)}/analyse`, { method: 'POST' }),
    buildWhatsappMessage: (studentId, problems) =>
        request(`/students/${encodeURIComponent(studentId)}/whatsapp-message`, {
            method: 'POST',
            body: JSON.stringify({ problems }),
        }),
};
