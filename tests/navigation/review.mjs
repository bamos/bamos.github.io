// Build with `bundle exec jekyll build`, then run this server and open its URL.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const site = fileURLToPath(new URL('../../_site/', import.meta.url));
const types = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
    '.woff': 'font/woff', '.woff2': 'font/woff2'};

export const server = http.createServer(async (req, res) => {
    try {
        const url = new URL(req.url, 'http://localhost');
        let body, type;
        if (url.pathname === '/') {
            type = 'text/html';
            body = `<!doctype html><html lang="en"><meta charset="utf-8">
                <title>Homepage navigation checks</title>
                <style>body{font:16px system-ui;margin:24px}iframe{display:block;border:0;height:800px}pre{white-space:pre-wrap}</style>
                <h1>Homepage navigation checks</h1>
                <p id="result">Checking…</p><pre id="details"></pre>
                <iframe title="Homepage layout"></iframe>
                <script type="module" src="/validate.js"></script></html>`;
        } else if (url.pathname === '/validate.js') {
            type = 'text/javascript';
            body = await readFile(new URL('./validate.js', import.meta.url));
        } else {
            const target = path.resolve(site, '.' + decodeURIComponent(
                url.pathname === '/fixture' ? '/index.html' : url.pathname));
            if (!target.startsWith(site)) throw new Error('Not found');
            body = await readFile(target);
            type = types[path.extname(target)] || 'application/octet-stream';
        }
        res.writeHead(200, {'Content-Type': type, 'Cache-Control': 'no-store'});
        res.end(body);
    } catch (error) {
        res.writeHead(404);
        res.end(error.message);
    }
}).listen(4004, '127.0.0.1', () => {
    console.log('Navigation checks: http://127.0.0.1:4004/ (add ?sweep=1 for every width from 320 to 2560px)');
});
