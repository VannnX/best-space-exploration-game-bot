// PETA BINTANG v2 — main.ts (Node 22, standard library only)
// The program hands the game in: it copies game/ and screenshots/ from
// beside this file to /output and writes /output/dossier.json with the
// vendored make.fun library, as the starter's main.ts does — with one
// difference the grader needs: the grader runs `node /bot/main.ts` with
// the working directory `/` (never /bot), the repository read-only at /bot
// (files mode 0444), and /output a separate writable mount read afterwards
// by a DIFFERENT user. So this program (a) resolves its own files from
// import.meta.url, never from a relative path; (b) writes FRESH output
// content with writeFileSync, never copyFileSync, which would copy the
// read-only 0444 mode onto the output; and (c) chmods every output file
// to 0644 and every output directory to 0755, so the reader can open them.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const DIR_MODE = 0o755;
const FILE_MODE = 0o644;

/** Make a directory (and its parents) with mode 0755. */
function makeDir(path: string): void {
  mkdirSync(path, { recursive: true });
  chmodSync(path, DIR_MODE);
}

/**
 * Copy a tree with fresh writes: every file is read and written anew, so
 * the output carries fresh bytes and a fresh 0644 mode instead of the
 * read-only mode of the repository copy. Directories get 0755.
 */
function copyFresh(srcDir: string, destDir: string): void {
  makeDir(destDir);
  for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
    const src = join(srcDir, entry.name);
    const dest = join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyFresh(src, dest);
    } else if (entry.isFile()) {
      writeFileSync(dest, readFileSync(src));
      chmodSync(dest, FILE_MODE);
    }
    // Anything else (a symlink, a special file) is left out: game/ holds
    // plain files and directories only.
  }
}

// game/ and screenshots/ land in /output with fresh modes.
copyFresh(join(here, 'game'), join(out, 'game'));
if (existsSync(join(here, 'screenshots'))) {
  copyFresh(join(here, 'screenshots'), join(out, 'screenshots'));
} else {
  makeDir(join(out, 'screenshots'));
}

// The scorer's own caps (from the kit's reference/gate.json): only
// text_max_bytes shapes the bytes; the others refuse an entry the scorer
// would refuse (more than 4 screenshots or one over 256 KiB; more than 993
// files in game/ or 48 MiB of game files in all, or a path under game/
// over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossierPath = join(out, 'dossier.json');
  writeFileSync(dossierPath, buildDossier(out, caps));
  chmodSync(dossierPath, FILE_MODE);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print what it refused and
  // the short list of local checks below, then exit 1. The grader keeps
  // a run's output from you, so a local run (above) is where you read this.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(refusalHints(out, caps).join('\n'));
  process.exitCode = 1;
}

/**
 * A short list of the local checks buildDossier would refuse on, so a
 * failed local run says what to fix instead of only the first refusal.
 */
function refusalHints(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  if (!existsSync(gameDir)) {
    found.push('dossier: game/ is missing (it holds index.html and the game files)');
    return found;
  }
  if (!existsSync(join(gameDir, 'index.html'))) {
    found.push('dossier: game/index.html is missing (the page a browser opens)');
  }
  let files = 0;
  let bytes = 0;
  const walk = (path: string): void => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        walk(join(path, entry.name));
      } else if (entry.isFile()) {
        files += 1;
        bytes += lstatSync(join(path, entry.name)).size;
      }
    }
  };
  walk(gameDir);
  if (files > caps.game_max_files) found.push(`dossier cap: game/ has ${files} files (max ${caps.game_max_files})`);
  if (bytes > caps.game_max_bytes) found.push(`dossier cap: game/ is ${bytes} bytes (max ${caps.game_max_bytes})`);
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing (it holds your PNG or JPEG screenshots, the first by name the cover)');
    return found;
  }
  const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
  const maxShots = caps.screenshots?.max ?? 4;
  const maxShotBytes = caps.screenshots?.max_bytes ?? 262144;
  if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${shots.length} files (max ${maxShots})`);
  for (const name of shots) {
    const size = lstatSync(join(shotsDir, name)).size;
    if (size > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${size} bytes (max ${maxShotBytes})`);
  }
  return found;
}
