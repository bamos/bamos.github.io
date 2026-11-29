// The presentations repository renders the content once, using the shared styles.
const container = document.getElementById('presentation-content');
if (container) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    container.setAttribute('aria-busy', 'true');
    try {
        const response = await fetch(container.dataset.source, {
            cache: 'no-cache', signal: controller.signal,
        });
        if (!response.ok) throw new Error('Presentation list unavailable');
        const page = new DOMParser().parseFromString(await response.text(), 'text/html');
        const content = page.querySelector('[data-presentation-content]');
        if (!content?.querySelector('[data-presentation-list] a[href]')) {
            throw new Error('Presentation list missing');
        }
        container.replaceChildren(document.importNode(content, true));
    } catch {
        // Keep the ordinary link to the standalone list if the request fails.
    } finally {
        clearTimeout(timeout);
        container.removeAttribute('aria-busy');
        container.dataset.ready = 'true';
        document.dispatchEvent(new Event('presentations:ready'));
    }
}
