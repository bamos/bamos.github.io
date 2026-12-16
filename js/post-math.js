const post = document.querySelector('.blog-post');
if (post && window.katex && window.renderMathInElement) {
    // Chrome can leave text blank if a font first loads during print layout.
    Promise.allSettled([
        document.fonts.load('10pt KaTeX_Main'),
        document.fonts.load('bold 10pt KaTeX_Main'),
        document.fonts.load('italic 10pt KaTeX_Main'),
        document.fonts.load('9pt KaTeX_Typewriter')
    ]);

    // Label a display with {: #eq-name .equation } and link to it with [equation](#eq-name).
    const numbers = new Map();
    post.querySelectorAll('.equation[id]').forEach((equation, index) => {
        const number = index + 1;
        numbers.set(equation.id, number);
        const source = equation.querySelector('script[type^="math/tex"]') || equation;
        // Insert the tag before the closing display delimiter, if present.
        source.textContent = source.textContent.trim().replace(/(\\\]|\$\$)?$/, '\\tag{' + number + '}$1');
    });
    post.querySelectorAll('a[href^="#eq-"]').forEach(link => {
        const number = numbers.get(link.hash.slice(1));
        if (number && /^eq(?:uation)?$/i.test(link.textContent)) link.append(' (' + number + ')');
    });

    // Kramdown emits script elements for Markdown math; preserve existing posts.
    post.querySelectorAll('script[type^="math/tex"]').forEach(source => {
        const target = document.createElement('span');
        katex.render(source.textContent, target, {
            displayMode: source.type.includes('mode=display'),
            throwOnError: false
        });
        source.replaceWith(target);
    });
    renderMathInElement(post, {
        delimiters: [
            {left: '$$', right: '$$', display: true},
            {left: '\\[', right: '\\]', display: true},
            {left: '\\(', right: '\\)', display: false},
            {left: '$', right: '$', display: false}
        ],
        throwOnError: false
    });
}
