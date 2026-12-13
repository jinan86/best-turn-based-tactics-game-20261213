// Emberward — build entry point.
//
// Running `node main.ts` packages this repository for the make.fun gate:
// it copies the static game and its screenshots into the output directory
// (MAKEFUN_OUTPUT_DIR, default /output) and writes a dossier.json next to
// them describing every source file and image. The heavy lifting of
// walking the tree and hashing files lives in ./vendor/makefun-game.ts;
// this file only validates the layout, performs the copy, and prints a
// deterministic summary so two runs can be compared byte for byte.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// Caps handed down by the competition gate. They are spelled out here in
// full so a reader can see exactly what the submission is held to without
// opening the vendor module.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
} as const;

// The repository root is wherever this file sits; the game and the
// screenshots always live beside it, never relative to the caller's cwd.
const root = dirname(fileURLToPath(import.meta.url));
const gameDir = join(root, 'game');
const shotsDir = join(root, 'screenshots');
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function fail(message: string): never {
  console.error(`emberward build: ${message}`);
  process.exit(1);
}

// Recursively list every file under a directory as sorted relative paths.
// Sorting by code unit (the default string sort) keeps the summary stable
// across machines and filesystems.
function listFiles(dir: string): string[] {
  const found: string[] = [];
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) found.push(relative(dir, full));
    }
  };
  walk(dir);
  return found.sort();
}

// ---- layout validation -------------------------------------------------
// Fail early with a plain message rather than letting the dossier builder
// discover a broken tree halfway through the copy.

if (!existsSync(join(gameDir, 'index.html'))) {
  fail('game/index.html is missing — the game must ship a static entry page');
}
if (!existsSync(shotsDir)) {
  fail('screenshots/ directory is missing');
}

const shotNames = readdirSync(shotsDir)
  .filter((name) => /\.(jpe?g|png)$/i.test(name))
  .sort();
if (shotNames.length < 3 || shotNames.length > CAPS.screenshots.max) {
  fail(`expected 3-${CAPS.screenshots.max} screenshots, found ${shotNames.length}`);
}
for (const name of shotNames) {
  const bytes = statSync(join(shotsDir, name)).size;
  if (bytes === 0) fail(`screenshot ${name} is empty`);
  if (bytes > CAPS.screenshots.max_bytes) {
    fail(`screenshot ${name} is ${bytes} bytes, over the ${CAPS.screenshots.max_bytes}-byte cap`);
  }
}

const gameFiles = listFiles(gameDir);
if (gameFiles.length === 0) fail('game/ is empty');
const gameBytes = gameFiles.reduce((sum, rel) => sum + statSync(join(gameDir, rel)).size, 0);
if (gameBytes > CAPS.game_max_bytes) {
  fail(`game/ totals ${gameBytes} bytes, over the ${CAPS.game_max_bytes}-byte cap`);
}
for (const rel of gameFiles) {
  if (Buffer.byteLength(rel, 'utf8') > CAPS.game_path_max_bytes) {
    fail(`game path ${rel} exceeds ${CAPS.game_path_max_bytes} bytes`);
  }
}

// ---- copy + dossier ----------------------------------------------------
// The output mirrors the repository layout: game/, screenshots/, and the
// generated dossier.json at the top level.

mkdirSync(outDir, { recursive: true });
cpSync(gameDir, join(outDir, 'game'), { recursive: true });
cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(root, CAPS);
writeFileSync(join(outDir, 'dossier.json'), dossier);

// ---- deterministic summary --------------------------------------------
// One line per shipped file, sorted, with exact byte counts. No timestamps
// and no absolute paths, so identical inputs print identical output.

console.log('emberward build summary');
for (const rel of gameFiles) {
  console.log(`  game/${rel} ${statSync(join(gameDir, rel)).size}`);
}
for (const name of shotNames) {
  console.log(`  screenshots/${name} ${statSync(join(shotsDir, name)).size}`);
}
console.log(`  dossier.json ${dossier.byteLength}`);
console.log(`  game files ${gameFiles.length}, game bytes ${gameBytes}, screenshots ${shotNames.length}`);
console.log(`  output ${outDir}`);
