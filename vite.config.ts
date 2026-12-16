import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BRAND } from './src/brand';

const build = (() => {
  try { return execSync('git rev-parse --short HEAD').toString().trim(); } catch { return 'dev'; }
})();

// Content Security Policy as a meta tag (GitHub Pages cannot set headers). Scripts only from this site, connections only to the
// git hosts and the relay, so a script injected through repo data can neither load code nor send a token elsewhere.
const csp = (): Plugin => {
  const env = loadEnv('production', process.cwd(), 'VITE_');
  const relay = env.VITE_GH_RELAY || BRAND.auth.relay;
  // Other git servers people may connect with a token (a self-hosted Forgejo or Gitea): VITE_CSP_CONNECT="https://git.example.org https://other.example"
  const extra = (env.VITE_CSP_CONNECT || '').split(/\s+/).filter((h) => /^https:\/\/[\w.-]+(:\d+)?$/.test(h)).map((h) => ` ${h}`).join('');
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    `connect-src 'self' https://api.github.com https://gitlab.com https://codeberg.org ${new URL(relay).origin}${extra}${env.VITE_ALLOW_LOCAL_HOST === '1' ? ' http://localhost:3000 http://127.0.0.1:3000' : ''}`,
    "font-src 'self' data:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');
  return {
    name: 'csp',
    apply: 'build',
    transformIndexHtml: { order: 'post', handler: (html) => html.replace('</title>', `</title>\n<meta http-equiv="Content-Security-Policy" content="${policy}" />`) },
  };
};

export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(build), __VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) },
  plugins: [
    react(),
    csp(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'icon.svg'],
      manifest: {
        name: BRAND.name,
        short_name: BRAND.short,
        description: BRAND.tagline,
        theme_color: '#3f4f2f',
        background_color: '#fbfaf3',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png}'] },
    }),
  ],
});
