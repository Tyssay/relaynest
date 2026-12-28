import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';

await build({
  entryPoints: ['_worker.js'],
  outfile: 'dist/_worker.js',
  format: 'esm',
  platform: 'neutral',
  bundle: true,
  external: ['cloudflare:*'],
  charset: 'utf8',
  logLevel: 'info',
  plugins: [
    {
      name: 'console-assets',
      setup(worker) {
        worker.onLoad({ filter: /[\\/]web[\\/](app\.js|styles\.css)$/ }, async ({ path }) => {
          const contents = path.endsWith('.js')
            ? (
                await build({
                  entryPoints: [path],
                  bundle: true,
                  write: false,
                  platform: 'browser',
                  format: 'esm',
                  charset: 'utf8',
                  target: 'es2022',
                })
              ).outputFiles[0].text
            : await readFile(path, 'utf8');
          return { contents, loader: 'text' };
        });
      },
    },
  ],
});
