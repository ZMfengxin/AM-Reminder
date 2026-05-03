import { defineConfig } from 'vite';
import fs from 'fs';
import path from 'path';

const jsDir = path.resolve(__dirname, 'src/js');
const jsFiles = [
  'logger.js', 'utils.js', 'platform.js', 'storage.js', 'theme.js', 'quotes.js',
  'sound-manager.js', 'notifications.js', 'timer-engine.js',
  'timer-ui.js', 'statistics.js', 'statistics-ui.js',
  'settings.js', 'settings-ui.js', 'app.js',
];

function concatAll() {
  let code = '';
  for (const f of jsFiles) {
    code += fs.readFileSync(path.join(jsDir, f), 'utf-8') + '\n\n';
  }
  return code;
}

export default defineConfig({
  root: 'src',
  base: './',
  build: {
    outDir: '../www',
    emptyOutDir: true,
  },
  plugins: [
    {
      name: 'serve-concat',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url === '/assets/app.js') {
            res.setHeader('Content-Type', 'application/javascript');
            res.end(concatAll());
            return;
          }
          next();
        });
      },
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          // Remove individual script tags, add single bundle
          return html
            .replace(/<script src="js\/[^"]+"><\/script>\s*/g, '')
            .replace('</body>', '  <script src="./assets/app.js"></script>\n  </body>');
        },
      },
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'assets/app.js',
          source: concatAll(),
        });
      },
    },
  ],
});
