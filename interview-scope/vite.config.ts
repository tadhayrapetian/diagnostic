import { defineConfig } from 'vite';
import { claudePlugin } from './server/claude-plugin.ts';

export default defineConfig({
  plugins: [claudePlugin()],
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@huggingface/transformers', '@mediapipe/tasks-vision'] },
  server: { port: 5173 },
  build: { target: 'es2022' },
});
