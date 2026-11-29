// Run synchronously in the head so the first paint already matches the URL.
(() => {
    const sectionIds = ['publications', 'code', 'presentations'];

    function parseViewHash(hash) {
        let value = hash.replace(/^#/, '');
        try { value = decodeURIComponent(value); } catch { /* Ignore malformed escapes. */ }
        const parts = value.split('+').filter(Boolean).map(part =>
            part === 'talks' ? 'presentations' : part === '-talks' ? '-presentations' : part);
        const section = parts.map(part => part.replace(/^-/, ''))
            .find(part => sectionIds.includes(part));
        return {
            section: parts.includes('collapsed') ? null : section || 'publications',
            formalBio: parts.includes('formal') || parts.includes('bio'),
            anchor: parts.find(part => part !== 'formal' && part !== 'bio') || '',
        };
    }

    function getInitialView(hash, navigationType) {
        return parseViewHash(navigationType === 'reload' ? '' : hash);
    }

    function applyView(view) {
        document.documentElement.dataset.homeSection = view.section || 'collapsed';
        document.documentElement.dataset.homeFormal = String(view.formalBio);
    }

    const navigationType = typeof performance === 'undefined' ? undefined
        : performance.getEntriesByType('navigation')[0]?.type;
    const initialView = getInitialView(typeof location === 'undefined' ? '' : location.hash, navigationType);
    let revealTimeout;
    function revealInitialView() {
        clearTimeout(revealTimeout);
        delete document.documentElement.dataset.homePending;
    }
    globalThis.homeView = {sectionIds, parseViewHash, getInitialView, initialView, applyView, revealInitialView};
    if (typeof document !== 'undefined') {
        applyView(initialView);
        if (initialView.anchor && navigationType !== 'back_forward') {
            document.documentElement.dataset.homePending = '';
            // A failed script or stalled request must not leave the page hidden.
            revealTimeout = setTimeout(revealInitialView, 5000);
        }
    }
})();
