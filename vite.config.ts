import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';

/** Writes dist/sw.js with the list of built files, so the whole game is stored for offline play. */
function offline(): Plugin {
  return {
    name: 'offline', apply: 'build',
    closeBundle() {
      const files = (readdirSync('dist', { recursive: true, withFileTypes: true }))
        .filter(f => f.isFile() && f.name !== 'sw.js').map(f => join(f.parentPath, f.name).slice(5)).sort();
      const h = createHash('sha256'), sw = readFileSync('src/sw.js', 'utf8'); h.update(sw);
      for (const f of files) h.update(f).update(readFileSync(join('dist', f)));
      writeFileSync('dist/sw.js', sw.replace('__VERSION__', h.digest('hex').slice(0, 10)).replace('[/*FILES*/]', JSON.stringify(['./', ...files.filter(f => f !== 'index.html')])));
    },
  };
}
export default defineConfig({ base: './', plugins: [offline()], test: { testTimeout: 60000 }, build: { chunkSizeWarningLimit: 900 } });
