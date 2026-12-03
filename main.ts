// FULCRUM hand-in (Node 22, standard library only): the game is this directory's
// game/ folder — plain static files a desktop browser loads offline (game/index.html
// and its ES modules, no library, no network request) — and this program hands it in.
// It copies game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored make.fun
// library. Put your 4 screenshots in screenshots/ (the first by name is the cover)
// and run it.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the rest refuse an
// entry the scorer would refuse (more than 4 screenshots or one over 256 KiB; more
// than 993 files in game/ or 48 MiB of game files in all, or a path under game/
// over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier.json written to ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(reportRefusals(out, caps, err));
  process.exitCode = 1;
}

/**
 * Every refusal buildDossier would make of the output directory, one line each.
 * buildDossier stops at its first refusal, so this walks the same trees itself
 * and lists them all: caps it is over (with the measured count or bytes) and
 * rules a file breaks. Read this locally before submitting.
 */
function reportRefusals(dir: string, caps: DossierCaps, err: Error): string {
  const lines: string[] = [];
  const num = (v: number): string => v.toLocaleString('en-US');
  const entries = (path: string): string[] => {
    try {
      return readdirSync(path);
    } catch {
      lines.push(`dossier: ${path} cannot be read`);
      return [];
    }
  };

  // game/: every file must exist, index.html must be under the cap, and the
  // tree must stay under the file-count and byte caps.
  const gameDir = join(dir, 'game');
  if (!existsSync(gameDir)) {
    lines.push('dossier: game/ is missing (it is a directory of static files, its index.html at its root)');
  } else {
    let files = 0;
    let bytes = 0;
    let largest = { path: '', bytes: 0 };
    const stack: string[] = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      for (const name of entries(rel === '' ? gameDir : join(gameDir, rel))) {
        const path = rel === '' ? name : `${rel}/${name}`;
        if (Buffer.byteLength(path) > caps.game_path_max_bytes) {
          lines.push(`dossier cap: game/${path} is a path of ${num(Buffer.byteLength(path))} bytes (max ${num(caps.game_path_max_bytes)})`);
        }
        const st = lstatSync(join(gameDir, path));
        if (st.isDirectory()) stack.push(path);
        else if (st.isFile()) {
          files += 1;
          bytes += st.size;
          if (st.size > largest.bytes) largest = { path, bytes: st.size };
          if (path === 'index.html' && st.size > INDEX_HTML_MAX_BYTES) {
            lines.push(`dossier cap: game/index.html is ${num(st.size)} bytes (max ${num(INDEX_HTML_MAX_BYTES)})`);
          }
        } else {
          lines.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
        }
      }
    }
    if (files === 0 || !existsSync(join(gameDir, 'index.html'))) {
      lines.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    }
    if (files > caps.game_max_files) lines.push(`dossier cap: game/ has ${num(files)} files (max ${num(caps.game_max_files)})`);
    if (bytes > caps.game_max_bytes) lines.push(`dossier cap: game/'s files come to ${num(bytes)} bytes (max ${num(caps.game_max_bytes)}); the largest is game/${largest.path} (${num(largest.bytes)} bytes)`);
  }

  // screenshots/: plain PNG/JPEG files only, at most 4, each under 256 KiB.
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    lines.push('dossier: screenshots/ is missing (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const shots = entries(shotsDir)
      .filter((name) => !name.startsWith('.') && lstatSync(join(shotsDir, name)).isFile())
      .sort();
    if (shots.length === 0) lines.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) lines.push(`dossier cap: screenshots/ has ${num(shots.length)} files (max ${num(maxShots)}): ${shots.join(', ')}`);
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > maxShotBytes) lines.push(`dossier cap: screenshots/${name} is ${num(size)} bytes (max ${num(maxShotBytes)})`);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        lines.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      // A screenshot must really be a PNG or a JPEG, not just named like one.
      const head = Buffer.alloc(8);
      const fd = openSync(join(shotsDir, name), 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const isPng = head.equals(pngMagic);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) lines.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
    }
  }

  if (lines.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${lines.length === 1 ? '1 reason' : `${lines.length} reasons`}):`,
    ...lines.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
