// Keep the illustration in place while the abstract's outline follows the float.
// Text clearance is set independently in bamos.css, including below the image.
export function abstractOutline(width, height, notchX = width, notchY = 0) {
    // A short abstract may end above the image: no artificial lower shelf.
    if (notchY > 0 && notchY >= height - 12) return abstractOutline(Math.min(width, notchX), height);
    const w = Math.max(1, width - 1), h = Math.max(1, height - 1);
    const radius = Math.min(12, w / 4, h / 4);
    const x = Math.max(radius * 2, Math.min(w, notchX));
    const y = notchY > 0 ? Math.max(.5, Math.min(h - radius * 2, notchY)) : 0;
    // The two notch curves must fit between the top border and the image bottom.
    const notchRadius = Math.min(radius, Math.max(0, (y - .5) / 2));
    let path = `M${radius},.5H${y ? x - notchRadius : w - radius}`;
    if (y) {
        path += `Q${x},.5 ${x},${.5 + notchRadius}V${y - notchRadius}`;
        path += `Q${x},${y} ${x + notchRadius},${y}H${w - radius}Q${w},${y} ${w},${y + radius}`;
    } else {
        path += `Q${w},.5 ${w},${radius}`;
    }
    return path + `V${h - radius}Q${w},${h} ${w - radius},${h}H${radius}Q.5,${h} .5,${h - radius}V${radius}Q.5,.5 ${radius},.5Z`;
}

// Move one stable slot so image links and any interactive wrappers stay intact.
// Keep the generated publication markup unchanged and restore its desktop order.
function initPublicationImages(root) {
    const slots = [];
    root.querySelectorAll('.abstract-box').forEach(box => {
        const cell = box.closest('td'), image = cell?.querySelector('.publicationImg');
        if (!image || image.closest('.publication-image-slot')) return;
        let illustration = image;
        while (illustration.parentElement !== cell) illustration = illustration.parentElement;
        const marker = document.createComment('Publication image desktop position');
        const slot = document.createElement('span');
        slot.className = 'publication-image-slot';
        illustration.before(marker, slot);
        slot.append(illustration);
        slots.push({box, marker, slot});
    });
    if (!slots.length) return;
    const mobile = matchMedia('(max-width: 767px)');
    const positionImages = () => slots.forEach(({box, marker, slot}) => {
        if (mobile.matches) box.before(slot);
        else marker.after(slot);
    });
    positionImages();
    mobile.addEventListener('change', positionImages);
}

export function initAbstracts(root = document) {
    initPublicationImages(root);
    root.querySelectorAll('.abstract-box').forEach(box => {
        const cell = box.closest('td'), image = cell?.querySelector('.publicationImg');
        if (!image || box.querySelector('.abstract-outline')) return;
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
        svg.classList.add('abstract-outline');
        svg.setAttribute('aria-hidden', 'true');
        svg.append(path);
        box.prepend(svg);
        box.classList.add('shaped-abstract');
        let pending = 0;
        function update() {
            pending = 0;
            // Measure the natural position again so resizing can restore wrapping.
            box.classList.remove('clear-publication-image');
            let b = box.getBoundingClientRect();
            const picture = image.getBoundingClientRect();
            if (!b.width || !b.height) return;
            const pictureStyle = getComputedStyle(image);
            const floatBottom = picture.bottom + parseFloat(pictureStyle.marginBottom);
            const lineHeight = parseFloat(getComputedStyle(box).lineHeight);
            // An almost-finished float leaves a tiny notch and one cramped line.
            // Clear it, including its existing bottom margin, without moving it.
            if (pictureStyle.cssFloat === 'right' && picture.left > b.left &&
                floatBottom > b.top && picture.bottom - b.top <= lineHeight) {
                box.classList.add('clear-publication-image');
                b = box.getBoundingClientRect();
            }
            const overlaps = picture.bottom > b.top && picture.top < b.bottom && picture.left > b.left && picture.left < b.right;
            const sideGap = 10, bottomGap = 6;
            let notchY = overlaps ? picture.bottom - b.top + bottomGap : 0;
            if (overlaps) {
                const lines = [];
                const range = document.createRange();
                box.querySelectorAll('p').forEach(paragraph => {
                    range.selectNodeContents(paragraph);
                    lines.push(...range.getClientRects());
                });
                const below = lines.find(line => line.top >= picture.bottom && line.right > picture.left);
                if (below && lines.length) {
                    // Whole lines wrap around the float, so the first line below
                    // it can sit well past the image's bottom. Match the top
                    // padding of the box instead of leaving an empty shelf.
                    const textInset = lines[0].top - b.top - 0.5;
                    notchY = Math.max(notchY, below.top - b.top - textInset);
                }
            }
            svg.setAttribute('viewBox', `0 0 ${b.width} ${b.height}`);
            path.setAttribute('d', abstractOutline(b.width, b.height,
                overlaps ? picture.left - b.left - sideGap : b.width,
                notchY));
        }
        const schedule = () => { if (!pending) pending = requestAnimationFrame(update); };
        const resize = new ResizeObserver(schedule);
        resize.observe(box);
        resize.observe(image);
        // Includes image movement, without coupling publication layout to a feature.
        new MutationObserver(schedule).observe(cell, {subtree: true, childList: true, attributes: true, attributeFilter: ['style']});
        schedule();
    });
}

if (typeof document !== 'undefined') {
    document.addEventListener('click', event => {
        const button = event.target.closest('button.pub-pill[aria-controls]');
        if (!button) return;
        const box = document.getElementById(button.getAttribute('aria-controls'));
        if (!box) return;
        const expanded = button.getAttribute('aria-expanded') !== 'true';
        box.style.display = expanded ? 'block' : 'none';
        button.setAttribute('aria-expanded', String(expanded));
    });
    initAbstracts();
}
