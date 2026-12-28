import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// BASE_PATH is "/<repo-name>/" on GitHub Pages, "/" on a custom domain.
export default defineConfig({ base: process.env.BASE_PATH || '/aurexia/', plugins: [react()], build: { chunkSizeWarningLimit: 1200 } });
