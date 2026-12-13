import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' so Electron can loadFile() the built index.html
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5173, strictPort: true },
});
