// main.ts — delivery program for THE GREAT GOBBLE ESCAPE.
//
// Copies the playable game (game/) and the screenshots (screenshots/) from
// beside this file into the output directory the grader names, then writes
// dossier.json there with make.fun's own buildDossier, so the dossier the
// scorer recomputes from /output matches byte for byte. Node stdlib only.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

/** The gate's caps for this bounty, passed whole so this program refuses exactly where the scorer would. */
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Removes every entry inside `dir` (never `dir` itself: the grader mounts it and owns it). */
function clearContents(dir: string): void {
  for (const name of readdirSync(dir)) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

/** Copies `name` from beside this file into the output, replacing whatever an earlier run left there. */
function copyTree(name: string): void {
  const src = join(HERE, name);
  const dest = join(OUT, name);
  mkdirSync(dest, { recursive: true });
  clearContents(dest);
  if (existsSync(src)) cpSync(src, dest, { recursive: true });
}

/**
 * Our own sweep of the output against the caps, used when buildDossier refuses:
 * every violation it can find, one line each, naming the path and the cap it breaks.
 */
function scanRefusals(dir: string): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  let entries = 0;
  let bytes = 0;
  const walk = (rel: string): void => {
    for (const name of readdirSync(join(gameDir, rel))) {
      const path = rel === '' ? name : `${rel}/${name}`;
      entries++;
      if (entries > (CAPS.game_max_files ?? Infinity)) {
        problems.push(`game/${path}: entry count passes game_max_files (${CAPS.game_max_files})`);
      }
      if (Buffer.byteLength(path, 'utf8') > (CAPS.game_path_max_bytes ?? Infinity)) {
        problems.push(`game/${path}: path passes game_path_max_bytes (${CAPS.game_path_max_bytes})`);
      }
      const st = statSync(join(gameDir, path));
      if (st.isDirectory()) walk(path);
      else {
        bytes += st.size;
        if (bytes > (CAPS.game_max_bytes ?? Infinity)) {
          problems.push(`game/${path}: byte total passes game_max_bytes (${CAPS.game_max_bytes})`);
        }
      }
    }
  };
  if (existsSync(gameDir)) walk('');
  else problems.push('game/: missing directory (game_max_files)');
  if (!existsSync(join(gameDir, 'index.html'))) problems.push('game/index.html: missing (the game needs its page)');

  const shotsDir = join(dir, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((n) => /\.(png|jpe?g)$/i.test(n) && !n.startsWith('.'))
    : [];
  if (shots.length === 0) problems.push('screenshots/: holds no PNG or JPEG image (screenshots.max)');
  if (shots.length > (CAPS.screenshots?.max ?? Infinity)) {
    problems.push(`screenshots/: ${shots.length} images pass screenshots.max (${CAPS.screenshots?.max})`);
  }
  for (const name of shots) {
    const size = statSync(join(shotsDir, name)).size;
    if (size > (CAPS.screenshots?.max_bytes ?? Infinity)) {
      problems.push(`screenshots/${name}: ${size} bytes pass screenshots.max_bytes (${CAPS.screenshots?.max_bytes})`);
    }
  }
  return problems;
}

function main(): void {
  mkdirSync(OUT, { recursive: true });
  copyTree('game');
  copyTree('screenshots');
  try {
    const dossier = buildDossier(OUT, CAPS);
    writeFileSync(join(OUT, 'dossier.json'), dossier);
    console.log(`main.ts: game/ and screenshots/ copied to ${OUT}; dossier.json written (${dossier.length} bytes)`);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: buildDossier refused: ${err.message}`);
      const problems = scanRefusals(OUT);
      if (problems.length === 0) console.error('main.ts: our own scan found no cap violation; the refusal stands as printed above.');
      for (const p of problems) console.error(`main.ts: refusal: ${p}`);
    } else {
      console.error(`main.ts: failed: ${(err as Error).message}`);
    }
    process.exit(1);
  }
}

main();
