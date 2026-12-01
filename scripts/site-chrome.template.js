/*
 * Shared menu + footer + "Start a Project" modal for pages outside the home page (e.g. /tools/*).
 *
 * GENERATED FILE: do not edit assets/js/site-chrome.js by hand.
 * The markup below is copied from index.html by `npm run build:chrome`
 * (scripts/build-site-chrome.js), so the menu and footer stay identical to the home page.
 * Edit index.html or scripts/site-chrome.template.js, then re-run the build.
 *
 * Usage: include this script at the end of <body>, before assets/js/i18n.js.
 */
(function () {
    'use strict';

    const HEADER_HTML = /*HEADER*/;
    const FOOTER_HTML = /*FOOTER*/;
    const MODAL_HTML = /*MODAL*/;

    document.body.insertAdjacentHTML('afterbegin', HEADER_HTML);
    document.body.insertAdjacentHTML('beforeend', FOOTER_HTML + MODAL_HTML);

    // --- Fullscreen mobile menu ---
    const mobileBtn = document.getElementById('mobile-menu-btn');
    const iconMenu = document.getElementById('icon-menu');
    const iconClose = document.getElementById('icon-close');
    const fullscreenMenu = document.getElementById('mobile-fullscreen-menu');
    const menuContent = document.getElementById('mobile-menu-content');
    let isMobileMenuOpen = false;

    function toggleMobileMenu() {
        isMobileMenuOpen = !isMobileMenuOpen;
        const open = isMobileMenuOpen;
        fullscreenMenu.classList.toggle('opacity-0', !open);
        fullscreenMenu.classList.toggle('pointer-events-none', !open);
        fullscreenMenu.classList.toggle('opacity-100', open);
        fullscreenMenu.classList.toggle('pointer-events-auto', open);
        ['translate-y-8', 'opacity-0', 'scale-90'].forEach(c => menuContent.classList.toggle(c, !open));
        ['translate-y-0', 'opacity-100', 'scale-100'].forEach(c => menuContent.classList.toggle(c, open));
        ['opacity-0', 'rotate-90', 'scale-50'].forEach(c => iconMenu.classList.toggle(c, open));
        ['opacity-100', 'rotate-0'].forEach(c => iconMenu.classList.toggle(c, !open));
        ['opacity-0', '-rotate-90', 'scale-50'].forEach(c => iconClose.classList.toggle(c, !open));
        ['opacity-100', 'rotate-0', 'scale-100'].forEach(c => iconClose.classList.toggle(c, open));
        document.body.style.overflow = open ? 'hidden' : '';
    }
    if (mobileBtn && fullscreenMenu) {
        mobileBtn.addEventListener('click', toggleMobileMenu);
        document.querySelectorAll('.mobile-link').forEach(link => link.addEventListener('click', () => {
            if (isMobileMenuOpen) toggleMobileMenu();
        }));
    }

    // --- Hide the floating menu while scrolling down ---
    const nav = document.getElementById('main-nav');
    let lastScroll = 0;
    window.addEventListener('scroll', () => {
        const y = window.pageYOffset;
        if (nav) nav.style.transform = (y > 150 && y > lastScroll && !isMobileMenuOpen) ? 'translate(-50%, -150%)' : 'translate(-50%, 0)';
        lastScroll = y;
    }, { passive: true });

    // In-page links (#contact) scroll smoothly
    document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', (e) => {
        const target = document.querySelector(a.getAttribute('href'));
        if (!target) return;
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth' });
    }));

    // --- Footer utilities: year, Istanbul clock, back to top ---
    const yearEl = document.getElementById('current-year');
    if (yearEl) yearEl.textContent = new Date().getFullYear();
    const backToTop = document.getElementById('back-to-top');
    if (backToTop) backToTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    const timeEl = document.getElementById('footer-time');
    function updateTime() {
        if (!timeEl) return;
        timeEl.textContent = new Date().toLocaleTimeString('en-US', {
            timeZone: 'Europe/Istanbul', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit'
        }) + ' TRT';
    }
    updateTime();
    setInterval(updateTime, 1000);

    // --- "Start a Project" modal (same form and endpoint as the home page) ---
    const t = (key) => (window.SD_I18N ? window.SD_I18N.t(key) : key);
    const modal = document.getElementById('projectModal');
    const backdrop = document.getElementById('projectModalBackdrop');
    const content = document.getElementById('projectModalContent');

    window.openProjectModal = function () {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        document.body.style.overflow = 'hidden';
        setTimeout(() => {
            backdrop.classList.replace('opacity-0', 'opacity-100');
            content.classList.remove('scale-95', 'opacity-0');
            content.classList.add('scale-100', 'opacity-100');
        }, 10);
    };

    window.closeProjectModal = function () {
        setTimeout(() => {
            document.getElementById('formContainer').classList.remove('hidden');
            document.getElementById('successContainer').classList.add('hidden');
            document.getElementById('formMessage').classList.add('hidden');
        }, 300);
        backdrop.classList.replace('opacity-100', 'opacity-0');
        content.classList.remove('scale-100', 'opacity-100');
        content.classList.add('scale-95', 'opacity-0');
        setTimeout(() => {
            modal.classList.remove('flex');
            modal.classList.add('hidden');
            document.body.style.overflow = '';
        }, 300);
    };

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) window.closeProjectModal();
    });

    const form = document.getElementById('projectForm');
    form.addEventListener('submit', function (e) {
        e.preventDefault();
        const submitBtn = document.getElementById('submitBtn');
        const formMessage = document.getElementById('formMessage');
        const btnText = submitBtn.querySelector('span');
        btnText.innerText = t('form.sending');
        submitBtn.style.pointerEvents = 'none';
        submitBtn.style.opacity = '0.7';
        formMessage.className = 'hidden rounded-xl p-4 text-sm font-medium transition-all';
        const showError = (msg) => {
            formMessage.className = 'rounded-xl p-4 text-sm font-medium transition-all bg-red-500/10 text-red-400 border border-red-500/20';
            formMessage.innerText = msg;
        };
        const formData = new FormData(form);
        fetch('/process/contact.php', { method: 'POST', body: formData })
            .then(r => r.json().then(body => ({ status: r.status, body: body })))
            .then(res => {
                if (res.status === 200 && res.body.status === 'success') {
                    const firstName = String(formData.get('Name') || '').trim().split(' ')[0] || t('success.friend');
                    document.getElementById('successName').innerText = firstName;
                    document.getElementById('formContainer').classList.add('hidden');
                    document.getElementById('successContainer').classList.remove('hidden');
                    form.reset();
                } else {
                    showError(res.body.message || t('form.error'));
                }
            })
            .catch(() => showError(t('form.network')))
            .finally(() => {
                btnText.innerText = t('form.send');
                submitBtn.style.pointerEvents = 'auto';
                submitBtn.style.opacity = '1';
            });
    });
})();
