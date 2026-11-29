# Homepage navigation layout checks

Run `bundle exec jekyll build`, then `node tests/navigation/review.mjs`, and open
<http://127.0.0.1:4004/> in a browser. The checks use the built homepage with its
actual fonts, styles, content, and navigation code. No browser package is needed.

The default run checks all three sections at phone, tablet, and desktop widths,
including both sides of the container and navigation breakpoints, and resizing
back down to a phone. It checks that every tab stays visible and clickable,
the sidebar leaves room beside the content, and the page does not overflow.
It also checks that the h-index value and "highlighted" do not end up alone on a
line, that the notes use one line when space allows, and that focusing a section
does not draw a box around its content.

The checks also cover the shared Presentations content, its fallback link,
legacy incoming links, and tab, biography, and year interactions that leave the
URL unchanged. A reload must reset the section and biography to their defaults.
Incoming Presentations links also wait for the list and initial scroll before
showing the page, checked on phone and desktop widths with a delayed list response.
The review server supplies a presentation fixture so these checks do not need
the separate presentations repository or its deployed website.

Open <http://127.0.0.1:4004/?sweep=1> to check every whole-pixel width from 320 to
2560px in all three sections. Inspect the layout visually too; measurements
cannot judge line breaks or appearance.

The original sidebar clipping occurred at 1200–1224px, where Bootstrap switches
to its wider container and reduces the left margin. Keep these widths covered
when changing the container, sidebar, or responsive navigation.

The `Homepage layout` GitHub Actions workflow runs both checks on pushes and pull
requests. To run them headlessly locally after building the site:

```sh
cd tests/navigation
npm ci
npx playwright install chromium
npm test
npm test -- --sweep
```

Use `BROWSER_CHANNEL=chrome npm test` to use an installed Chrome instead of the
downloaded browser. Stop the manual review server before running the headless check.
