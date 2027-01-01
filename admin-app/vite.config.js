import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // ../ui has no node_modules of its own: its imports come from this app's.
  resolve: { dedupe: ['react', 'react-dom', 'lucide-react'] },
  server: { port: 5174, strictPort: true, proxy: { '/api': 'http://localhost:4100' }, fs: { allow: ['..'] } },
  preview: { port: 5174 },
});
