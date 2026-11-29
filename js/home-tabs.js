const {sectionIds, parseViewHash, initialView, applyView, revealInitialView} = globalThis.homeView;

// Ordinary section links remain usable without the interactive tab controls.
function initHomeTabs() {
    const tablist = document.querySelector('.home-tabs');
    if (!tablist) return;
    const tabs = [...tablist.querySelectorAll('a')];
    const panels = sectionIds.map(id => document.getElementById(id));
    const sections = tablist.closest('.home-sections');
    const slot = tablist.closest('.home-tabs-slot');
    const navbar = document.querySelector('.navbar');
    const intro = document.getElementById('about-intro');
    const formalBio = document.getElementById('bio');
    const bioToggle = document.getElementById('bio-toggle');
    const lastUpdated = document.getElementById('last-updated');
    const desktop = matchMedia('(min-width: 1280px)');
    let view = {section: 'publications', formalBio: false};
    let sidebarFrame = 0;
    let userInteracted = false;

    tabs.forEach((tab, index) => {
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-controls', sectionIds[index]);
        panels[index].setAttribute('role', 'tabpanel');
        panels[index].setAttribute('aria-labelledby', tab.id);
        panels[index].tabIndex = 0;
    });
    sections.classList.add('has-home-tabs');
    document.body.classList.add('has-home-tabs');
    tablist.setAttribute('role', 'tablist');

    const years = [...panels[0].querySelectorAll(':scope > h2')]
        .filter(heading => /^\d{4}/.test(heading.textContent));
    const yearNav = document.createElement('nav');
    yearNav.className = 'home-publication-years';
    yearNav.setAttribute('aria-label', 'Publication years');
    const yearLinks = years.map(heading => {
        if (!heading.id) heading.id = 'publications-' + heading.textContent.slice(0, 4);
        const link = document.createElement('a');
        link.textContent = heading.textContent;
        link.setAttribute('aria-label', heading.textContent);
        link.addEventListener('click', event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            userInteracted = true;
            scrollToTarget(heading);
        });
        yearNav.append(link);
        return link;
    });
    tablist.after(yearNav);

    function contentTop() {
        return (navbar?.offsetHeight || 0) + (desktop.matches ? 0 : slot.offsetHeight) + 24;
    }

    function clearLinkHash() {
        if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    }

    function render(next) {
        view = {section: next.section, formalBio: next.formalBio};
        applyView(view);
        const index = sectionIds.indexOf(view.section);
        tabs.forEach((tab, i) => {
            tab.setAttribute('aria-selected', String(i === index));
            tab.tabIndex = i === Math.max(0, index) ? 0 : -1;
            panels[i].hidden = i !== index;
        });
        sections.dataset.section = view.section || 'collapsed';
        intro.hidden = view.formalBio;
        formalBio.hidden = !view.formalBio;
        bioToggle.setAttribute('aria-checked', String(view.formalBio));
        lastUpdated.hidden = view.section === null;
        yearLinks.forEach((link, i) => {
            link.href = '#' + years[i].id;
        });
        scheduleSidebar();
    }

    function activateSection(index) {
        userInteracted = true;
        const section = sectionIds[index];
        if (view.section === section) return;
        render({section, formalBio: view.formalBio});
        if (panels[index].getBoundingClientRect().top < contentTop()) {
            panels[index].scrollIntoView({block: 'start'});
        }
    }

    function restoreView(next, scrollToAnchor) {
        const target = next.anchor ? document.getElementById(next.anchor) : null;
        const panel = target?.closest('.home-section');
        if (panel) next.section = panel.id;
        render(next);
        const abstract = target?.closest('.abstract-box');
        if (abstract) {
            abstract.style.display = 'block';
            [...panel.querySelectorAll('button[aria-controls]')]
                .find(button => button.getAttribute('aria-controls') === abstract.id)
                ?.setAttribute('aria-expanded', 'true');
        }
        if (!scrollToAnchor || !panel) return;
        return scrollToTarget(target === panel.firstElementChild ? panel : target);
    }

    function scrollToTarget(scrollTarget) {
        return new Promise(resolve => requestAnimationFrame(() => {
            if (years.includes(scrollTarget)) {
                const top = scrollTarget.getBoundingClientRect().top + window.scrollY;
                const padding = parseFloat(getComputedStyle(scrollTarget).paddingTop);
                window.scrollTo({top: top + padding - contentTop()});
            } else {
                scrollTarget.scrollIntoView({block: 'start'});
            }
            scheduleSidebar();
            resolve();
        }));
    }

    tabs.forEach((tab, index) => {
        tab.addEventListener('click', event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            activateSection(index);
        });
        tab.addEventListener('keydown', event => {
            let next;
            const vertical = tablist.getAttribute('aria-orientation') === 'vertical';
            if (event.key === (vertical ? 'ArrowDown' : 'ArrowRight')) next = (index + 1) % tabs.length;
            else if (event.key === (vertical ? 'ArrowUp' : 'ArrowLeft')) next = (index + tabs.length - 1) % tabs.length;
            else if (event.key === 'Home') next = 0;
            else if (event.key === 'End') next = tabs.length - 1;
            else if (event.key === ' ') next = index;
            else return;
            event.preventDefault();
            activateSection(next);
            tabs[next].focus({preventScroll: true});
        });
    });
    bioToggle.addEventListener('click', () => {
        userInteracted = true;
        render({section: view.section, formalBio: !view.formalBio});
    });

    function scheduleSidebar() {
        if (sidebarFrame) return;
        sidebarFrame = requestAnimationFrame(() => {
            sidebarFrame = 0;
            const position = slot.getBoundingClientRect();
            const sidebar = desktop.matches && position.bottom <= contentTop();
            sections.classList.toggle('is-sidebar', sidebar);
            tablist.setAttribute('aria-orientation', sidebar ? 'vertical' : 'horizontal');
            sections.style.setProperty('--home-sidebar-left', (position.left - 140) + 'px');
            tabs[0].style.marginBottom = sidebar && view.section === 'publications'
                ? (yearNav.offsetHeight + 8) + 'px' : '';
            if (sidebar && view.section === 'publications') {
                let currentYear = years[0];
                for (const heading of years) {
                    const textTop = heading.getBoundingClientRect().bottom - parseFloat(getComputedStyle(heading).lineHeight);
                    if (textTop <= contentTop() + 1) currentYear = heading;
                }
                const currentLink = yearLinks[years.indexOf(currentYear)];
                if (currentLink && !currentLink.hasAttribute('aria-current')) {
                    yearNav.querySelector('[aria-current]')?.removeAttribute('aria-current');
                    currentLink.setAttribute('aria-current', 'location');
                }
            }
        });
    }

    function updateNavbarHeight() {
        document.documentElement.style.setProperty('--home-navbar-height', (navbar?.offsetHeight || 0) + 'px');
        document.documentElement.style.setProperty('--home-tabs-height', slot.offsetHeight + 'px');
        scheduleSidebar();
    }
    if (navbar) new ResizeObserver(updateNavbarHeight).observe(navbar);
    new ResizeObserver(updateNavbarHeight).observe(slot);
    window.addEventListener('scroll', scheduleSidebar, {passive: true});
    window.addEventListener('resize', scheduleSidebar);
    window.addEventListener('hashchange', () => {
        if (!location.hash) return;
        userInteracted = true;
        const linkedView = parseViewHash(location.hash);
        clearLinkHash();
        restoreView(linkedView, true);
    });
    updateNavbarHeight();

    // Incoming links select a view once. Subsequent choices live only in memory.
    clearLinkHash();
    const navigationType = performance.getEntriesByType('navigation')[0]?.type;
    const scrollOnLoad = navigationType !== 'reload' && navigationType !== 'back_forward';
    restoreView(initialView, false);
    if (initialView.anchor && scrollOnLoad) {
        const presentationContent = document.getElementById('presentation-content');
        const presentationsReady = initialView.section === 'presentations' &&
            presentationContent && !presentationContent.dataset.ready
            ? new Promise(resolve => document.addEventListener('presentations:ready', resolve, {once: true}))
            : Promise.resolve();
        // Publication images can change the positions of year and paper anchors.
        const panelImages = document.getElementById(initialView.section)?.querySelectorAll('img') || [];
        const imagesReady = Promise.all([...panelImages].map(image => image.decode().catch(() => {})));
        // Wait for layout-affecting content, not unrelated images or analytics.
        Promise.all([document.fonts.ready, presentationsReady, imagesReady]).then(async () => {
            if (!userInteracted && document.documentElement.hasAttribute('data-home-pending')) {
                await restoreView(initialView, true);
                // Let the sticky tabs/sidebar settle before the first visible frame.
                await new Promise(requestAnimationFrame);
            }
            revealInitialView();
        });
    } else {
        revealInitialView();
    }
}

if (typeof document !== 'undefined') initHomeTabs();

