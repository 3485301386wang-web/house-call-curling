// House Call — make.fun "best curling game" entry hand-in program.
//
// Node 22, standard library only. Copies this repository's game/ and
// screenshots/ folders into the output directory and writes dossier.json
// there with the vendored make.fun library (vendor/makefun-game.ts, copied
// unchanged from the competition kit). The grader runs this twice in a
// sealed container and both runs must produce identical bytes, so this
// program reads nothing but the two folders beside it, embeds no
// timestamps or randomness, and copies files in a fixed order.
//
// Output directory: /output in the grader; outside it, the
// MAKEFUN_OUTPUT_DIR environment variable stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps from the competition gate: dossier text 160 KiB, at most 4
// screenshots of at most 256 KiB each, game/ at most 993 entries and
// 48 MiB total, no path under game/ longer than 1000 UTF-8 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyIntoOutput(folder: string): void {
  const from = join(repoDir, folder);
  const to = join(outputDir, folder);
  mkdirSync(to, { recursive: true });
  if (existsSync(from)) cpSync(from, to, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyIntoOutput('game');
copyIntoOutput('screenshots');

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
