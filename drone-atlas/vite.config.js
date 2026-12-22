import { defineConfig } from 'vite';
// base './' keeps the build relocatable (any static host or sub-folder); top-level await needs an esnext target.
export default defineConfig({ base: './', build: { target: 'esnext', chunkSizeWarningLimit: 1200 } });
