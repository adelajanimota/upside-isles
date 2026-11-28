// Upfall Isle's entry program (Node 22, standard library only). The game itself is the plain static
// site in game/: game/index.html and its ES modules, with no bundler, no library and no network
// request. This program copies game/ and screenshots/ to /output and writes /output/dossier.json
// with the vendored make.fun library, which is the summary the judge reads.
//
// Play it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR names the output folder instead of /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));
const outputRoot = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (reference/gate.json). Only text_max_bytes shapes the dossier's bytes; the
// rest are here so the program refuses what the scorer would refuse: more than four screenshots or
// one over 256 KiB, more than 993 files in game/ or 48 MiB of game files, and any path under game/
// over 1,000 bytes. game/ shares /output's 1,000-entry cap with screenshots/ and dossier.json.
const LIMITS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyDir(from: string, to: string) {
  cpSync(from, to, { recursive: true });
}

mkdirSync(outputRoot, { recursive: true });
copyDir(join(projectRoot, 'game'), join(outputRoot, 'game'));

const shotsDir = join(outputRoot, 'screenshots');
mkdirSync(shotsDir, { recursive: true });
if (existsSync(join(projectRoot, 'screenshots'))) copyDir(join(projectRoot, 'screenshots'), shotsDir);

writeFileSync(join(outputRoot, 'dossier.json'), buildDossier(outputRoot, LIMITS));
