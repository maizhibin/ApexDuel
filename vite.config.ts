import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    modulePreload: false,
    chunkSizeWarningLimit: 650,
    target: 'es2022',
    rolldownOptions: {
      output: {
        // Keep the renderer cacheable when only game code changes.
        codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] },
      },
    },
  },
})
