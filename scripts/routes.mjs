// GitHub Pages has no SPA rewrites: give every route its own index.html.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
const routes = 'about token tokenization vault reserves price staking buy sell wallet portfolio explorer security compliance faq contact login register forgot-password reset-password privacy terms risk dashboard master-admin admin'.split(' ');
for (const r of routes) { mkdirSync(`dist/${r}`, { recursive: true }); copyFileSync('dist/index.html', `dist/${r}/index.html`); }
copyFileSync('dist/index.html', 'dist/404.html');
writeFileSync('dist/.nojekyll', '');
