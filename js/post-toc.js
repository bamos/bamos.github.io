(() => {
    const headings = [...document.querySelectorAll('.blog-post :is(h2, h3)[id]')];
    if (!headings.length) return;

    const nav = document.querySelector('.post-toc');
    const toggle = nav.querySelector('button');
    const list = nav.querySelector('#post-sections');
    let group;
    const links = headings.map(heading => {
        const subsection = heading.matches('h3');
        if (!subsection || !group) {
            group = document.createElement('div');
            list.append(group);
        }
        const link = document.createElement('a');
        link.href = '#' + heading.id;
        const label = document.createElement('span');
        label.textContent = heading.textContent;
        link.append(label);
        link.classList.toggle('subsection', subsection);
        link.classList.toggle('unnumbered', heading.classList.contains('unnumbered'));
        group.append(link);
        return link;
    });
    nav.hidden = false;

    toggle.addEventListener('click', () => {
        toggle.setAttribute('aria-expanded', toggle.getAttribute('aria-expanded') !== 'true');
    });
    list.addEventListener('click', event => {
        if (event.target.closest('a')) toggle.setAttribute('aria-expanded', 'false');
    });

    // Keep native fragment navigation, including Back/Forward and copied links.
    let current;
    function updateSection() {
        const top = parseFloat(getComputedStyle(headings[0]).scrollMarginTop) + 1;
        const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
        const index = atEnd ? headings.length - 1 :
            headings.findLastIndex(heading => heading.getBoundingClientRect().top <= top);
        if (current === links[index]) return;
        current?.removeAttribute('aria-current');
        current = links[index];
        current?.setAttribute('aria-current', 'location');
        if (!current) {
            nav.scrollTop = 0;
        } else if (nav.scrollHeight > nav.clientHeight) {
            current.scrollIntoView({block: 'nearest'});
        }
    }
    window.addEventListener('scroll', updateSection, {passive: true});
    new ResizeObserver(updateSection).observe(document.querySelector('.blog-post'));
    updateSection();
})();
