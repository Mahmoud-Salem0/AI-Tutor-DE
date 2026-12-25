import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function stripModuleSyntax(code) {
  return code
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+(async\s+function|function|const|let|var|class)\s+/gm, '$1 ');
}

async function buildBundle() {
  const css = await fs.readFile(path.join(ROOT, 'public/css/styles.css'), 'utf8');
  const html = await fs.readFile(path.join(ROOT, 'public/index.html'), 'utf8');

  const jsFiles = [
    'public/js/data/vocab-and-dictionary.js',
    'public/js/data/scenarios-data.js',
    'public/js/data/assessment-data.js',
    'public/js/data/modules-data.js',
    'public/js/engine/state.js',
    'public/js/engine/speech.js',
    'public/js/engine/live-voice.js',
    'public/js/engine/linguistics.js',
    'public/js/engine/v2-client.js',
    'public/js/app.js'
  ];

  const jsParts = [];
  for (const rel of jsFiles) {
    const raw = await fs.readFile(path.join(ROOT, rel), 'utf8');
    jsParts.push(`/* === ${rel} === */\n${stripModuleSyntax(raw)}`);
  }

  const combinedJs = `(function() {\n"use strict";\n${jsParts.join('\n\n')}\n})();`;
  new vm.Script(combinedJs, { filename: 'google-sites-embed.js' });

  let bundledHtml = html
    .replace('<link rel="stylesheet" href="./css/styles.css" />', `<style>\n${css}\n</style>`)
    .replace('<script type="module" src="./js/app.js"></script>', `<script>\n${combinedJs}\n</script>`)
    .replace('<body>', '<body class="embed-mode">');

  const outPath = path.join(ROOT, 'google-sites-embed.html');
  await fs.writeFile(outPath, bundledHtml, 'utf8');
  const stats = await fs.stat(outPath);
  console.log(`Built ${outPath} (${(stats.size / 1024).toFixed(1)} KB) — JS syntax verified OK.`);
}

buildBundle().catch((err) => {
  console.error('Bundle failed:', err);
  process.exit(1);
});
