import Chart from 'chart.js/auto';

export const COLORS = {
    primary: '#2563eb',
    navy: '#1e293b',
    easy: '#16a34a',
    medium: '#d97706',
    hard: '#dc2626',
    muted: '#94a3b8',
    grid: '#e2e8f0',
    text: '#475569',
};

const chartInstances = new Map();

export function renderChart(canvasId, config) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;

    if (chartInstances.has(canvasId)) {
        chartInstances.get(canvasId).destroy();
    }

    const baseOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                labels: {
                    color: COLORS.text,
                    font: { family: 'Inter, sans-serif', size: 12 },
                    boxWidth: 12,
                },
            },
            tooltip: {
                backgroundColor: '#0f172a',
                titleColor: '#ffffff',
                bodyColor: '#e2e8f0',
                padding: 10,
                cornerRadius: 6,
            },
        },
    };

    const mergedConfig = {
        ...config,
        options: {
            ...baseOptions,
            ...(config.options || {}),
            plugins: {
                ...baseOptions.plugins,
                ...(config.options?.plugins || {}),
            },
        },
    };

    const instance = new Chart(canvas, mergedConfig);
    chartInstances.set(canvasId, instance);
    return instance;
}

export function destroyAllCharts() {
    for (const instance of chartInstances.values()) {
        instance.destroy();
    }
    chartInstances.clear();
}
