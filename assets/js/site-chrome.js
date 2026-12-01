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

    const HEADER_HTML = "<!-- Fullscreen Premium Mobile Menu -->\n    <div id=\"mobile-fullscreen-menu\" class=\"fixed inset-0 z-[100] bg-[#0a0a0a]/95 backdrop-blur-3xl opacity-0 pointer-events-none transition-all duration-500 flex flex-col justify-center items-center\">\n        <div id=\"mobile-menu-content\" class=\"flex flex-col gap-10 text-center scale-90 translate-y-8 opacity-0 transition-all duration-500 delay-100 w-full px-6\">\n            <a href=\"/#expertise\" class=\"mobile-link text-5xl font-black text-gray-400 hover:text-white transition-colors flex items-center justify-center gap-4\">\n                <span class=\"text-4xl\">⚡️</span> <span data-i18n=\"nav.expertise\">Expertise</span>\n            </a>\n            <a href=\"/#brands\" class=\"mobile-link text-5xl font-black text-gray-400 hover:text-white transition-colors flex items-center justify-center gap-4\">\n                <span class=\"text-4xl\">🏆</span> <span data-i18n=\"nav.brands\">Brands</span>\n            </a>\n            <a href=\"/tools/\" class=\"mobile-link text-5xl font-black text-gray-400 hover:text-white transition-colors flex items-center justify-center gap-4\">\n                <span class=\"text-4xl\">🧰</span> <span data-i18n=\"nav.tools\">Tools</span>\n            </a>\n            <!-- <a href=\"#portfolio\" class=\"mobile-link text-5xl font-black text-gray-400 hover:text-white transition-colors flex items-center justify-center gap-4\"><span class=\"text-4xl\">💼</span> Work</a> -->\n            <!-- <a href=\"#insights\" class=\"mobile-link text-5xl font-black text-gray-400 hover:text-white transition-colors flex items-center justify-center gap-4\"><span class=\"text-4xl\">📝</span> Insights</a> -->\n            <a href=\"#contact\" class=\"mobile-link mt-8 py-5 w-full rounded-full bg-white text-black text-2xl font-bold hover:bg-gray-200 transition-colors flex items-center justify-center gap-3\">\n                <span class=\"text-3xl\">👋</span> <span data-i18n=\"nav.letsTalk\">Let's Talk</span>\n            </a>\n            <!-- Mobile Flag Row -->\n            <div data-lang-flags class=\"flex justify-center gap-2 mt-2\"></div>\n        </div>\n    </div>\n\n    <!-- Floating Glass Navbar -->\n    <nav id=\"main-nav\" class=\"fixed top-6 left-1/2 -translate-x-1/2 z-[110] w-[90%] max-w-4xl rounded-full bg-white/5 backdrop-blur-xl border border-white/10 px-6 py-4 flex justify-between items-center transition-all duration-300\">\n        <a href=\"/\" class=\"text-xl font-extrabold tracking-tighter cursor-pointer text-white relative z-20\">SD.</a>\n        \n        <!-- Desktop Menu -->\n        <div class=\"hidden md:flex items-center gap-8 text-sm font-medium text-gray-300\">\n            <a href=\"/#expertise\" class=\"hover:text-white transition-colors\" data-i18n=\"nav.expertise\">Expertise</a>\n            <a href=\"/#brands\" class=\"hover:text-white transition-colors\" data-i18n=\"nav.brands\">Brands</a>\n            <a href=\"/tools/\" class=\"hover:text-white transition-colors\" data-i18n=\"nav.tools\">Tools</a>\n            <!-- <a href=\"#portfolio\" class=\"hover:text-white transition-colors\">Work</a> -->\n            <!-- <a href=\"#insights\" class=\"hover:text-white transition-colors\">Insights</a> -->\n            <a href=\"#contact\" class=\"px-5 py-2 rounded-full bg-white text-black font-semibold hover:bg-gray-200 transition-colors\" data-i18n=\"nav.contact\">Contact</a>\n            <div data-lang-switcher></div>\n        </div>\n\n        <!-- Mobile Language Switcher + Menu Trigger -->\n        <div class=\"md:hidden flex items-center gap-3 relative z-[120]\">\n        <div data-lang-switcher></div>\n        <button id=\"mobile-menu-btn\" aria-label=\"Menu\" class=\"md:hidden text-white focus:outline-none relative w-8 h-8 z-[120] flex items-center justify-center bg-transparent\">\n            <!-- Hamburger Icon -->\n            <svg id=\"icon-menu\" class=\"w-6 h-6 absolute transition-all duration-300 transform rotate-0 opacity-100 pointer-events-none\" fill=\"none\" stroke=\"currentColor\" viewBox=\"0 0 24 24\"><path stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M4 6h16M4 12h16M4 18h16\"></path></svg>\n            <!-- Close Icon -->\n            <svg id=\"icon-close\" class=\"w-6 h-6 absolute transition-all duration-300 transform -rotate-90 opacity-0 scale-50 pointer-events-none\" fill=\"none\" stroke=\"currentColor\" viewBox=\"0 0 24 24\"><path stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M6 18L18 6M6 6l12 12\"></path></svg>\n        </button>\n        </div>\n    </nav>";
    const FOOTER_HTML = "<footer id=\"contact\" class=\"relative bg-[#020202] text-white pt-24 pb-8 overflow-hidden rounded-t-[3rem] md:rounded-t-[5rem] border-t border-white/10 z-20 shadow-[0_-20px_50px_rgba(0,0,0,0.5)] -mt-6\">\n        <!-- Devasa Footer Glow -->\n        <div class=\"absolute bottom-[-10%] md:bottom-[-30%] left-[50%] -translate-x-1/2 w-[500px] md:w-[80vw] h-[500px] md:h-[80vw] rounded-full bg-purple-600/15 md:bg-purple-900/10 blur-[100px] md:blur-[150px] pointer-events-none\"></div>\n\n        <div class=\"max-w-7xl mx-auto px-6 md:px-12 relative z-10 flex flex-col min-h-[60vh] justify-between\">\n            <div class=\"flex flex-col md:flex-row justify-between items-start gap-12\">\n                <div class=\"max-w-3xl\">\n                    <div class=\"flex items-center gap-3 mb-8\">\n                        <div class=\"relative flex h-3 w-3\">\n                          <span class=\"animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75\"></span>\n                          <span class=\"relative inline-flex rounded-full h-3 w-3 bg-emerald-500\"></span>\n                        </div>\n                        <span class=\"text-gray-400 text-xs md:text-sm font-semibold tracking-[0.2em] uppercase\" data-i18n=\"footer.status\">Status: Ready to Innovate</span>\n                    </div>\n                    <h2 class=\"text-5xl md:text-7xl lg:text-8xl font-black tracking-tighter leading-[0.95] mb-6\">\n                        <span data-i18n=\"footer.heading1\">Let's build</span><br>\n                        <span data-i18n=\"footer.heading2\" class=\"text-transparent bg-clip-text bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500\">the future.</span>\n                    </h2>\n                </div>\n                \n                <div class=\"flex flex-col items-start md:items-end gap-6 text-right w-full md:w-auto\">\n                    <div class=\"glass rounded-3xl p-6 w-full md:w-64 text-left md:text-right border-white/5\">\n                        <p class=\"text-gray-400 text-xs font-bold tracking-widest uppercase mb-2\" data-i18n=\"footer.localTime\">Local Time</p>\n                        <p id=\"footer-time\" class=\"text-3xl font-light tracking-tight text-white font-mono\">--:--:--</p>\n                        <p class=\"text-gray-400 text-sm mt-1\" data-i18n=\"footer.location\">Istanbul, TR</p>\n                    </div>\n                </div>\n            </div>\n\n            <!-- Interaktif İletişim Butonları -->\n            <div class=\"w-full mt-16 mb-20 flex flex-wrap gap-4\">\n                <button type=\"button\" onclick=\"openProjectModal()\" class=\"flex-1 min-w-[250px] group relative overflow-hidden rounded-full p-[1px]\">\n                    <span class=\"absolute inset-0 bg-gradient-to-r from-blue-500 to-purple-500 opacity-50 group-hover:opacity-100 transition-opacity duration-300\"></span>\n                    <div class=\"relative bg-[#050505] px-8 py-6 rounded-full flex items-center justify-between transition-transform duration-300 group-hover:scale-[0.99]\">\n                        <span class=\"text-xl font-bold\" data-i18n=\"cta.startProject\">Start a Project</span>\n                        <svg class=\"w-6 h-6 text-white group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform\" fill=\"none\" stroke=\"currentColor\" viewBox=\"0 0 24 24\"><path stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M14 5l7 7m0 0l-7 7m7-7H3\"></path></svg>\n                    </div>\n                </button>\n                <!-- Devasa WhatsApp Butonu -->\n                <a href=\"https://wa.me/905322702736?text=Hello%20Serhan,\" target=\"_blank\" data-i18n-wa=\"wa.text\" class=\"flex-1 min-w-[250px] group relative overflow-hidden rounded-full p-[1px]\">\n                    <span class=\"absolute inset-0 bg-gradient-to-r from-emerald-400 to-emerald-600 opacity-50 group-hover:opacity-100 transition-opacity duration-300\"></span>\n                    <div class=\"relative bg-[#050505] px-8 py-6 rounded-full flex items-center justify-between transition-transform duration-300 group-hover:scale-[0.99]\">\n                        <div class=\"flex items-center gap-3\">\n                            <svg class=\"w-6 h-6 text-emerald-400\" fill=\"currentColor\" viewBox=\"0 0 24 24\"><path d=\"M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z\"/></svg>\n                            <span class=\"text-xl font-bold\">WhatsApp</span>\n                        </div>\n                        <svg class=\"w-6 h-6 text-gray-400 group-hover:text-emerald-400 transition-colors\" fill=\"none\" stroke=\"currentColor\" viewBox=\"0 0 24 24\"><path stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M14 5l7 7m0 0l-7 7m7-7H3\"></path></svg>\n                    </div>\n                </a>\n\n                <a href=\"mailto:info@serhandemirel.com?subject=Consulting\" class=\"flex-1 min-w-[250px] glass px-8 py-6 rounded-full flex items-center justify-between hover:bg-white/10 transition-colors border-white/5\">\n                    <span class=\"text-xl font-bold\" data-i18n=\"cta.emailMe\">Email Me</span>\n                    <svg class=\"w-6 h-6 text-gray-400\" fill=\"none\" stroke=\"currentColor\" viewBox=\"0 0 24 24\"><path stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z\"></path></svg>\n                </a>\n            </div>\n\n            <div class=\"flex flex-col md:flex-row justify-between items-center gap-6 pt-8 border-t border-white/10 text-gray-400 text-sm font-medium\">\n                <p>© <span id=\"current-year\"></span> Serhan Demirel. <span data-i18n=\"footer.rights\">All rights reserved.</span></p>\n                <div class=\"flex gap-8\">\n                    <a href=\"https://linkedin.com/in/serhandemirel\" target=\"_blank\" class=\"hover:text-white transition-colors\">LinkedIn</a>\n                    <a href=\"https://github.com/serhanco\" target=\"_blank\" class=\"hover:text-white transition-colors\">GitHub</a>\n                    <a href=\"https://instagram.com/serhanco\" target=\"_blank\" class=\"hover:text-white transition-colors\">Instagram</a>\n                </div>\n                <button id=\"back-to-top\" class=\"hover:text-white transition-colors flex items-center gap-2 group cursor-pointer\">\n                    <span data-i18n=\"footer.backToTop\">Back to top</span>\n                    <svg class=\"w-4 h-4 group-hover:-translate-y-1 transition-transform\" fill=\"none\" stroke=\"currentColor\" viewBox=\"0 0 24 24\"><path stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M5 10l7-7m0 0l7 7m-7-7v18\"></path></svg>\n                </button>\n            </div>\n        </div>\n    </footer>";
    const MODAL_HTML = "<!-- Project Modal (Lightbox Style) -->\n    <div id=\"projectModal\" class=\"fixed inset-0 z-[999] hidden items-center justify-center\">\n        <!-- Backdrop -->\n        <div id=\"projectModalBackdrop\" class=\"absolute inset-0 bg-black/60 backdrop-blur-md opacity-0 transition-opacity duration-300 cursor-pointer\" onclick=\"closeProjectModal()\"></div>\n        \n        <!-- Modal Content -->\n        <div id=\"projectModalContent\" class=\"relative w-[90%] max-w-2xl max-h-[90vh] overflow-y-auto bg-[#0a0a0a] border border-white/10 rounded-3xl shadow-2xl scale-95 opacity-0 transition-all duration-300\">\n            <!-- Close button -->\n            <button type=\"button\" onclick=\"closeProjectModal()\" aria-label=\"Close\" class=\"absolute top-4 right-4 p-2 text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 rounded-full transition-colors z-10 cursor-pointer\">\n                <svg class=\"w-6 h-6\" fill=\"none\" stroke=\"currentColor\" viewBox=\"0 0 24 24\"><path stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M6 18L18 6M6 6l12 12\"></path></svg>\n            </button>\n            \n            <div class=\"p-8 md:p-12\">\n                <div id=\"formContainer\">\n                <div class=\"mb-8 text-center\">\n                    <h3 class=\"text-3xl md:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 mb-2\" data-i18n=\"modal.title\">Let's Create Something Great</h3>\n                    <p class=\"text-gray-400 text-lg\" data-i18n=\"modal.subtitle\">Tell me about your project and I'll get back to you shortly.</p>\n                </div>\n                \n                <form id=\"projectForm\" class=\"space-y-6\" autocomplete=\"off\">\n                    <div class=\"grid grid-cols-1 md:grid-cols-2 gap-6\">\n                        <div class=\"space-y-2 text-left\">\n                            <label for=\"name\" class=\"block text-sm font-medium text-gray-400 ml-1\" data-i18n=\"form.name\">Name</label>\n                            <input type=\"text\" id=\"name\" name=\"Name\" required class=\"w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-transparent transition-all\" placeholder=\"John Doe\" data-i18n-placeholder=\"form.namePh\" autocomplete=\"off\">\n                        </div>\n                        <div class=\"space-y-2 text-left\">\n                            <label for=\"email\" class=\"block text-sm font-medium text-gray-400 ml-1\" data-i18n=\"form.email\">Email</label>\n                            <input type=\"email\" id=\"email\" name=\"Email\" required class=\"w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-transparent transition-all\" placeholder=\"john@example.com\" data-i18n-placeholder=\"form.emailPh\" autocomplete=\"off\">\n                        </div>\n                    </div>\n                    \n                    <div class=\"space-y-2 text-left\">\n                        <label for=\"message\" class=\"block text-sm font-medium text-gray-400 ml-1\" data-i18n=\"form.details\">Project Details</label>\n                        <textarea id=\"message\" name=\"Message\" rows=\"4\" required class=\"w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-transparent transition-all resize-none\" placeholder=\"Describe your project, goals, and timeline...\" data-i18n-placeholder=\"form.detailsPh\" autocomplete=\"off\"></textarea>\n                    </div>\n                    \n                    \n                    <div id=\"formMessage\" class=\"hidden rounded-xl p-4 text-sm font-medium transition-all\"></div>\n                    \n                    <button type=\"submit\" id=\"submitBtn\" class=\"w-full group relative overflow-hidden rounded-xl p-[1px] mt-2\">\n                        <span class=\"absolute inset-0 bg-gradient-to-r from-blue-500 to-purple-500 opacity-80 group-hover:opacity-100 transition-opacity duration-300\"></span>\n                        <div class=\"relative bg-[#0a0a0a] px-8 py-4 rounded-xl flex items-center justify-center gap-2 transition-all duration-300 hover:bg-transparent\">\n                            <span class=\"text-lg font-bold text-white\" data-i18n=\"form.send\">Send Message</span>\n                            <svg class=\"w-5 h-5 text-white group-hover:translate-x-1 transition-transform\" fill=\"none\" stroke=\"currentColor\" viewBox=\"0 0 24 24\"><path stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M14 5l7 7m0 0l-7 7m7-7H3\"></path></svg>\n                        </div>\n                    </button>\n                </form>\n            </div>\n            \n            <div id=\"successContainer\" class=\"hidden text-center py-12\">\n                <div class=\"w-20 h-20 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-6\">\n                    <svg class=\"w-10 h-10 text-green-400\" fill=\"none\" stroke=\"currentColor\" viewBox=\"0 0 24 24\"><path stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M5 13l4 4L19 7\"></path></svg>\n                </div>\n                <h3 class=\"text-3xl md:text-4xl font-bold text-white mb-4\"><span data-i18n=\"success.greeting\">Awesome,</span> <span id=\"successName\" class=\"text-transparent bg-clip-text bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500\"></span>!</h3>\n                <p class=\"text-gray-400 text-lg mb-8\" data-i18n=\"success.text\">I have received your message and will get back to you shortly.</p>\n                <button type=\"button\" onclick=\"closeProjectModal()\" class=\"px-8 py-3 bg-white/10 hover:bg-white/20 border border-white/20 rounded-full text-white font-medium transition-colors\" data-i18n=\"success.close\">\n                    Close Window\n                </button>\n            </div>\n            </div>\n        </div>\n    </div>\n\n    ";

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
