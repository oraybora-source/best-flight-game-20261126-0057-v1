// main.ts — EMBER ISLES AIR MAIL (Node 22, standard library only).
// The entrypoint hands the game in: it copies this repository's game/ and
// screenshots/ to /output and writes /output/dossier.json with buildDossier
// from the kit's vendored library. It does nothing else: no network, no
// randomness, no clock reads, so two runs write identical bytes.
//
// Run it outside the grader with MAKEFUN_OUTPUT_DIR standing in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The output must be readable by every user (files 0644, folders 0755)
// whatever umask the run inherits, so set the modes explicitly.
// NOTE: never chmod the output directory itself — in the grader it is
// writable but owned by another uid, so chmod on it fails with EPERM and
// kills the run (run_completes, 27 Nov 2026). Only its contents, which
// this run creates and owns, get their modes set.
function fixModes(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      chmodSync(p, 0o755);
      fixModes(p);
    } else chmodSync(p, 0o644);
  }
}
fixModes(out);

// The scorer's own caps (RULES.txt, "The gate"): only text_max_bytes shapes
// the bytes; the others refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of
// game files, in all, or a path under game/ over 1000 bytes: game/ counts
// beside /output's own 1000-entry cap, its screenshots/ and dossier.json).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
chmodSync(join(out, 'dossier.json'), 0o644);
