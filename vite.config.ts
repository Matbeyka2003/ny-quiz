import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// base './' + маршруты через #/ — чтобы GitHub Pages работал в подпапке репозитория без 404
export default defineConfig({ base: './', plugins: [preact()] });
