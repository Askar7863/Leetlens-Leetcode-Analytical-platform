import './style.css';

document.addEventListener('DOMContentLoaded', () => {
    const bgLayer = document.getElementById('bgLayer');
    const dashboardLayer = document.getElementById('dashboardLayer');
    const particleLayer = document.getElementById('particleLayer');
    const heroContent = document.getElementById('heroContent');
    const scrollIndicator = document.querySelector('.scroll-indicator');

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
        const progress = Math.min(Math.max(scrollY / windowHeight, 0), 1);

        requestAnimationFrame(() => {
            if (bgLayer) {
                const bgScale = 1 + (progress * 0.1);
                bgLayer.style.transform = `scale(${bgScale})`;
            }
            if (dashboardLayer) {
                dashboardLayer.style.opacity = Math.max(0, 1 - (progress * 1.5));
                dashboardLayer.style.transform = `scale(1) translateY(${scrollY * -0.2}px)`;
            }
            if (particleLayer) {
                particleLayer.style.transform = `translateY(${scrollY * -0.5}px)`;
            }
            if (heroContent) {
                heroContent.style.opacity = Math.max(0, 1 - (progress * 2));
            }
            if (scrollIndicator) {
                scrollIndicator.style.opacity = Math.max(0, 1 - (progress * 5));
            }
        });
    });
});
