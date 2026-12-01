// Dependency-free bundler for the userscript build.
//
// Core and host modules are plain ES modules with named exports and relative
// imports only (no default exports, no re-exports, no dynamic imports). The
// bundler emits each module once, in dependency order, inside one IIFE, so the
// script manager gets a single self-contained .user.js file.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const entry = resolve(root, 'src/host/userscript.js');
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const version = String(pkg.version ?? '0.0.0');
const metadata = readFileSync(resolve(root, 'src/host/metadata.txt'), 'utf8')
  .replace(/^\/\/ @version\s+.*$/m, `// @version      ${version}`);

const sources = new Map();
const order = [];

function load(file) {
  if (sources.has(file)) return;
  const source = readFileSync(file, 'utf8');
  const dependencies = [];
  const stripped = source
    .replace(
      /^[ \t]*import\s*\{[^}]*\}\s*from\s*['"]([^'"]+)['"];?[ \t]*$/gm,
      (match, specifier) => {
        if (!specifier.startsWith('.')) {
          throw new Error(`Only relative imports are allowed: ${specifier} in ${file}`);
        }
        dependencies.push(resolve(dirname(file), specifier));
        return '';
      },
    )
    .replace(/^[ \t]*export\s*\{[^}]*\};?[ \t]*$/gm, '')
    .replace(/^([ \t]*)export\s+(?=(async\s+function|function|const|let|class)\s)/gm, '$1');
  sources.set(file, stripped);
  for (const dependency of dependencies) load(dependency);
  order.push(file);
}

load(entry);

const body = order
  .map((file) => `// --- ${relative(root, file)} ---\n${sources.get(file).trim()}\n`)
  .join('\n');

const output = `${metadata.trim()}\n\n(() => {\n'use strict';\n\n${body}\n})();\n`;
const destination = resolve(root, 'dist/shortshorts.user.js');
mkdirSync(dirname(destination), { recursive: true });
writeFileSync(destination, output);
console.log(`Built ${relative(root, destination)} from ${order.length} modules (${output.length} bytes)`);
