const frame = document.querySelector('iframe');
const result = document.getElementById('result');
const details = document.getElementById('details');
const options = new URLSearchParams(location.search);
const widths = options.has('sweep')
    ? Array.from({length: 2241}, (_, i) => i + 320)
    : [320, 390, 402, 430, 767, 768, 991, 992, 1024, 1099, 1100, 1199, 1200, 1224, 1225,
        1279, 1280, 1440, 1920, 2560, 1279, 1200, 390];
const sections = ['publications', 'code', 'presentations'].filter(section =>
    !options.has('section') || options.get('section') === section);
const failures = [];
let cases = 0;

function settle() {
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

function check(condition, name) {
    if (!condition) failures.push(name);
}

async function openFixture(hash, query = '') {
    await new Promise(resolve => {
        frame.onload = resolve;
        frame.src = '/fixture' + query + hash;
    });
    const win = frame.contentWindow;
    const doc = frame.contentDocument;
    await doc.fonts.ready;
    const deadline = Date.now() + 15000;
    while ((doc.querySelector('#presentation-content[aria-busy]') ||
        doc.documentElement.hasAttribute('data-home-pending')) && Date.now() < deadline) await settle();
    await settle();
    return {win, doc};
}

async function checkMemoryState() {
    let {win, doc} = await openFixture('#publications');
    const url = win.location.href;
    const historyLength = win.history.length;
    doc.getElementById('tab-code').click();
    doc.getElementById('bio-toggle').click();
    check(doc.documentElement.dataset.homeSection === 'code', 'state: Code did not open');
    check(doc.documentElement.dataset.homeFormal === 'true', 'state: formal biography did not open');
    doc.getElementById('tab-presentations').click();
    check(doc.documentElement.dataset.homeSection === 'presentations', 'state: Presentations did not open');
    doc.getElementById('tab-publications').click();
    doc.querySelector('.home-publication-years a').click();
    check(win.location.href === url && win.history.length === historyLength,
        'state: tab, biography, or year interaction changed the URL or history');
    doc.getElementById('tab-code').click();
    await new Promise(resolve => { frame.onload = resolve; win.location.reload(); });
    win = frame.contentWindow;
    doc = frame.contentDocument;
    check(doc.documentElement.dataset.homeSection === 'publications' &&
        doc.documentElement.dataset.homeFormal === 'false', 'state: refresh did not reset the view');
    check(win.location.hash === '', 'state: a fragment remained after refresh');

    ({win, doc} = await openFixture('#talks+formal', '?legacy=1'));
    check(doc.documentElement.dataset.homeSection === 'presentations' &&
        doc.documentElement.dataset.homeFormal === 'true' && win.location.hash === '',
        'state: legacy incoming link did not open once and clear its hash');

    ({win, doc} = await openFixture('#presentations', '?missingPresentations=1'));
    const fallback = doc.querySelector('#presentation-content > p > a');
    check(fallback?.getAttribute('href') === '/presentations/list.html' &&
        !doc.querySelector('#presentation-content[aria-busy]'),
        'presentations: failed load has no usable standalone-list link');
}

async function checkPresentations(win, doc) {
    const response = await fetch('/presentations/list.html');
    const source = new DOMParser().parseFromString(await response.text(), 'text/html');
    const imported = doc.querySelector('#presentation-content [data-presentation-content]');
    check(imported?.isEqualNode(source.querySelector('[data-presentation-content]')),
        'presentations: shared content changed during import');
    check(!doc.querySelector('.talks-view-toggle') && !doc.querySelector('#talk-venues'),
        'presentations: old toggle or venue list remains');
    const list = imported.querySelector('ol[data-presentation-list]');
    const codeList = doc.querySelector('#code ol');
    check(list && codeList && !doc.querySelector('#code table'),
        'presentations: ordered-list format differs from Code');
    const presentationStyle = win.getComputedStyle(list);
    const codeStyle = win.getComputedStyle(codeList);
    check(presentationStyle.padding === codeStyle.padding &&
        presentationStyle.listStyleType === codeStyle.listStyleType &&
        win.getComputedStyle(list.querySelector('li')).paddingTop === '0px',
        'presentations: numbering spacing or alignment differs from Code');
    check(win.getComputedStyle(imported.querySelector('.cvdate')).float === 'right',
        'presentations: years are not right-aligned');
}

function words(element) {
    const doc = element.ownerDocument;
    const walker = doc.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const positions = [];
    while (walker.nextNode()) {
        for (const match of walker.currentNode.textContent.matchAll(/\S+/g)) {
            if (!/[\p{L}\p{N}]/u.test(match[0])) continue;
            const range = doc.createRange();
            range.setStart(walker.currentNode, match.index);
            range.setEnd(walker.currentNode, match.index + match[0].length);
            positions.push({text: match[0], top: range.getBoundingClientRect().top});
        }
    }
    return positions;
}

try {
    for (const width of [390, 1440]) {
        frame.style.width = width + 'px';
        const {win, doc} = await openFixture('#presentations', '?initialPaint=' + width);
        check(Math.abs(Number(doc.documentElement.dataset.firstVisibleOffset)) <= 1,
            `initial paint at ${width}px: homepage appeared before scrolling to Presentations`);
        check(doc.documentElement.dataset.firstVisibleLoaded === 'true',
            `initial paint at ${width}px: Presentations appeared before its list loaded`);
        check(win.location.hash === '', `initial paint at ${width}px: URL fragment remained`);
    }
    await checkMemoryState();
    for (const section of sections) {
        const {win, doc} = await openFixture('#' + section, '?section=' + section);
        const panel = doc.getElementById(section);
        if (section === 'presentations') await checkPresentations(win, doc);
        panel.focus({preventScroll: true});
        check(win.getComputedStyle(panel).outlineStyle === 'none', `${section}: section focus draws a box around the content`);
        const anchor = panel.querySelectorAll(section === 'publications' ? 'tr' : 'ol li')[20];
        for (const width of widths) {
            frame.style.width = width + 'px';
            await settle();
            anchor.scrollIntoView({block: 'center'});
            await settle();
            const name = `${section} at ${width}px`;
            const navbar = doc.querySelector('.navbar').getBoundingClientRect();
            const nav = doc.querySelector('.home-navigation').getBoundingClientRect();
            const bounds = panel.getBoundingClientRect();
            check(nav.left >= 0 && nav.right <= win.innerWidth + 1, `${name}: navigation clipped horizontally`);
            check(nav.top >= navbar.bottom - 1 && nav.bottom <= win.innerHeight + 1,
                `${name}: navigation clipped vertically or covered by the header`);
            check(doc.documentElement.scrollWidth <= win.innerWidth + 1, `${name}: horizontal page overflow`);
            check(doc.querySelector('.home-tabs [aria-selected="true"]').id === 'tab-' + section,
                `${name}: wrong tab selected`);
            if (doc.querySelector('.home-sections').classList.contains('is-sidebar')) {
                check(nav.right <= bounds.left - 16, `${name}: sidebar overlaps the content gutter`);
            }
            for (const tab of doc.querySelectorAll('.home-tabs a')) {
                const box = tab.getBoundingClientRect();
                check(box.left >= 0 && box.right <= win.innerWidth + 1, `${name}: ${tab.textContent} tab clipped`);
                const hit = doc.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
                check(tab.contains(hit), `${name}: ${tab.textContent} tab obscured`);
            }
            if (section === 'publications') {
                const metrics = words(doc.querySelector('.publication-metrics'));
                check(Math.abs(metrics.at(-2).top - metrics.at(-1).top) < 1,
                    `${name}: h-index value orphaned on its own line`);
                const note = words(doc.querySelector('.publication-selection-note'));
                check(note.filter(word => Math.abs(word.top - note.at(-1).top) < 1).length > 1,
                    `${name}: highlighted orphaned on its own line`);
                if (width >= 1280) {
                    check(Math.abs(metrics[0].top - note.at(-1).top) < 1,
                        `${name}: publication notes have an unnecessary line break`);
                }
            }
            cases++;
            result.textContent = `${cases}/${widths.length * sections.length} cases checked — ${failures.length} failures`;
        }
    }
} catch (error) {
    failures.push(error.stack || String(error));
}
details.textContent = failures.join('\n') || 'Navigation stays visible, clickable, and clear of the content.';
document.body.dataset.failures = String(failures.length);
document.body.dataset.complete = 'true';
