// main.ts — Ember Hollow entrypoint (Node 22, standard library only).
// Hands the game in: copies game/ and screenshots/ from beside this file into
// /output (or $MAKEFUN_OUTPUT_DIR outside the grader) and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts.
// Run locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Empty /output's contents (never the directory itself), so a re-run writes
// exactly the same bytes as a fresh run — the grader runs this program twice.
mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots or
// one over 256 KiB; game/ over 993 files or 48 MiB, or a path over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`main.ts: wrote ${out}/dossier.json (+ game/, screenshots/)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one found, then exit 1.
  console.error(`main.ts: no dossier.json written: ${refusalReport(out, caps, err)}`);
  process.exitCode = 1;
}

// ---- refusal report: every cap or rule buildDossier would refuse, one line each ----

function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');

  const walk = (root: string): { path: string; bytes: number; dir: boolean }[] => {
    const items: { path: string; bytes: number; dir: boolean }[] = [];
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      let entries;
      try {
        entries = readdirSync(rel === '' ? root : join(root, rel), { withFileTypes: true });
      } catch {
        found.push(`dossier: ${rel === '' ? root : join(root, rel)} cannot be read`);
        continue;
      }
      for (const e of entries) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        const st = lstatSync(join(root, path));
        if (st.isDirectory()) { items.push({ path, bytes: 0, dir: true }); stack.push(path); }
        else if (st.isFile()) items.push({ path, bytes: st.size, dir: false });
        else found.push(`dossier: game/${path} is a symbolic link or special file`);
        if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? 1000)) {
          found.push(`dossier cap: game/${path} is a path of ${n(Buffer.byteLength(path))} bytes (max ${n(caps.game_path_max_bytes ?? 1000)})`);
        }
      }
    }
    return items;
  };

  let gameItems: { path: string; bytes: number; dir: boolean }[] = [];
  try { gameItems = walk(gameDir); } catch { found.push('dossier: game/ is missing or not a directory'); }
  const gameFiles = gameItems.filter((i) => !i.dir);
  if (gameItems.length > (caps.game_max_files ?? 993)) {
    found.push(`dossier cap: game/ has ${n(gameItems.length)} files and directories (max ${n(caps.game_max_files ?? 993)})`);
  }
  const gameBytes = gameFiles.reduce((s, f) => s + f.bytes, 0);
  if (gameBytes > (caps.game_max_bytes ?? 50331648)) {
    found.push(`dossier cap: game/'s files come to ${n(gameBytes)} bytes (max ${n(caps.game_max_bytes ?? 50331648)})`);
  }
  const index = gameFiles.find((f) => f.path === 'index.html');
  if (!index) found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');

  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
  } catch { found.push('dossier: screenshots/ is missing or not a directory'); }
  if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > (caps.screenshots?.max ?? 4)) {
    found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(caps.screenshots?.max ?? 4)})`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const p = join(shotsDir, name);
    const bytes = lstatSync(p).size;
    if (bytes > (caps.screenshots?.max_bytes ?? 262144)) {
      found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(caps.screenshots?.max_bytes ?? 262144)})`);
    }
    const head = Buffer.alloc(8);
    const fd = openSync(p, 'r');
    try { readSync(fd, head, 0, 8, 0); } finally { closeSync(fd); }
    if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
  if (found.length === 0) return err.message;
  return [
    `buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
