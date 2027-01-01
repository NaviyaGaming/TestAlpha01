import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // ../ui has no node_modules of its own: its imports come from this app's.
  resolve: { dedupe: ['react', 'react-dom', 'lucide-react'] },
  // allow '..': the components in ../ui, and the workshop rules and service catalogue in ../server.
  server: { port: 5175, strictPort: true, proxy: { '/api': 'http://localhost:4100' }, fs: { allow: ['..'] } },
  preview: { port: 5175 },
});
