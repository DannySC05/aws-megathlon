// Empaqueta cada Lambda en infraestructura/build/<nombre>/index.mjs (ESM, Node 22, AWS SDK v3 del runtime).
import { build } from 'esbuild';
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const salida = join(raiz, '..', 'infraestructura', 'build');
const funciones = ['operaciones', 'administracion', 'planes', 'verificacion', 'captura', 'recuperacion'];

rmSync(salida, { recursive: true, force: true });
for (const f of funciones) {
  await build({
    entryPoints: [join(raiz, 'src', 'handlers', `${f}.ts`)],
    outfile: join(salida, f, 'index.mjs'),
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'esm',
    minify: false,
    sourcemap: false,
    external: ['@aws-sdk/*'], // el runtime de Lambda ya incluye el SDK v3
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    logLevel: 'warning',
  });
  console.log(`✔ ${f}`);
}
