import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(() => {
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [react()],
      build: {
        sourcemap: false,
        copyPublicDir: false,
        rollupOptions: {
          external: [
            'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js',
            'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js',
            'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js',
          ],
          output: {
            manualChunks: {
              'react-vendor': ['react', 'react-dom'],
              'icons-vendor': ['lucide-react'],
            },
          },
        },
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
