import { defineConfig } from 'vite';

export default defineConfig({
  // manifold-3d resolves its .wasm through import.meta.url, which pre-bundling breaks.
  optimizeDeps: { exclude: ['manifold-3d'] },
});
