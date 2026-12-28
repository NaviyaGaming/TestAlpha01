import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // allow '..': the workshop rules and service catalogue are shared with ../server.
  server: { port: 5175, strictPort: true, proxy: { '/api': 'http://localhost:4100' }, fs: { allow: ['..'] } },
  preview: { port: 5175 },
});
