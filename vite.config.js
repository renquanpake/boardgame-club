/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: {
            '@': resolve(__dirname, 'src'),
        },
    },
    build: {
        target: 'es2020',
        // Split stable vendor libraries into their own long-cacheable chunk so
        // app-code updates don't force users to re-download React/Router/Zustand.
        rollupOptions: {
            output: {
                manualChunks: function (id) {
                    // Group all third-party code into a single long-cacheable vendor
                    // chunk. A single vendor chunk avoids Rollup circular-chunk cycles
                    // that multi-chunk vendor splits can introduce.
                    if (id.includes('node_modules'))
                        return 'vendor';
                    return undefined;
                },
            },
        },
    },
    test: {
        globals: true,
        environment: 'jsdom',
        setupFiles: 'src/test-setup.ts',
        css: true,
        exclude: ['node_modules', 'tests/e2e/**', 'server/**', 'tests/server/**', 'tests/integration/**'],
        // Force Mock adapter in unit tests — prevents .env VITE_USE_HTTP=true
        // from leaking into the test environment and causing network-delay failures.
        env: {
            VITE_USE_HTTP: 'false',
            VITE_API_URL: '',
            VITE_WS_URL: '',
        },
    },
    server: {
        port: 5174,
        host: true,
        proxy: {
            '/api': 'http://localhost:3001',
            '/ws': {
                target: 'ws://localhost:3001',
                ws: true,
            },
        },
    },
    preview: {
        port: 4174,
        host: true,
    },
});
