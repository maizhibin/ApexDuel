import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    // The renderer and course data are static imports. Let the browser fetch
    // them alongside the entry script on a cold visit.
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 650,
    target: 'es2022',
    rolldownOptions: {
      output: {
        // Keep the renderer cacheable when only game code changes.
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/ },
            { name: 'english', test: /[\\/]src[\\/]english\.ts$/ },
            // Stable, reproducible geographic data changes much less often than the game.
            { name: 'hangzhou', test: /[\\/]game[\\/](?:city|hangzhou)-data\.ts$/ },
            { name: 'grand-prix', test: /[\\/]game[\\/]grand-prix-data\.ts$/ },
            { name: 'nordschleife', test: /[\\/]game[\\/]nordschleife-data\.ts$/ },
            // Preload the procedural sound bank separately from the game UI.
            { name: 'audio', test: /[\\/]game[\\/]engine-samples\.ts$/ },
            // Venue-independent lighting can stay cached across game updates.
            { name: 'lighting', test: /[\\/]render[\\/](?:daylight|scenery-shadow|track-[a-z]+)\.ts$/ },
            // Cache the cockpit shells and steering separately from the live instruments.
            { name: 'cockpit', test: /[\\/]render[\\/](?:dashboard|formula-seat|steering)\.ts$/ },
            // Let the detailed lakeside meshes and lighting cache independently.
            { name: 'beishan', test: /[\\/]render[\\/]beishan(?:-[a-z]+)?\.ts$/ },
            // Cache the vehicle meshes and materials independently of the race UI.
            { name: 'cars', test: /[\\/]render[\\/]cars\.ts$/ },
          ],
        },
      },
    },
  },
})
