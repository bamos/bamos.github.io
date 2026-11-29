import {once} from 'node:events';
import {chromium} from 'playwright';
import {server} from './review.mjs';

if (!server.listening) await once(server, 'listening');
let browser;
try {
    browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || undefined});
    const sweep = process.argv.includes('--sweep');
    const variants = sweep ? ['publications', 'code', 'presentations'] : [''];
    await Promise.all(variants.map(async section => {
        const page = await browser.newPage({viewport: {width: 2800, height: 1100}});
        // Analytics is irrelevant to layout and should not record test visits.
        await page.route('https://www.google-analytics.com/**', route => route.abort());
        await page.goto('http://127.0.0.1:4004/' + (sweep ? `?sweep=1&section=${section}` : ''));
        await page.waitForFunction(() => document.body.dataset.complete === 'true', {}, {timeout: 600000});
        console.log(`${section || 'All sections'}: ${await page.locator('#result').textContent()}`);
        if (Number(await page.locator('body').getAttribute('data-failures'))) {
            throw new Error(await page.locator('#details').textContent());
        }
        await page.close();
    }));
} finally {
    await browser?.close();
    server.close();
}
