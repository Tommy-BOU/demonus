/* ============================================================
   Outil de développement (pas nécessaire pour jouer) :
   normalise les sprite sheets des ennemis de sources/ (grilles
   non alignées)
   en grilles uniformes prêtes pour Phaser :
     - sources/zombie 16x16.png   → assets/zombie.png    (idle, marche)
     - sources/skeleton 16x16.png → assets/squelette.png (idle, attaque)
     - sources/demon 64x64.png    → assets/demon.png     (idle, saut)
   Ré-exécuter après modification des feuilles source :
     node outils/normaliser-ennemis.js
   ============================================================ */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { inflateSync, deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const ALPHA_SOLIDE = 100;
const MARGE_DOUCE = 6;

// Une entrée par feuille : pose = une rangée de `colonnes` frames
const FEUILLES = [
  { source: 'sources/zombie 16x16.png', cible: 'assets/zombie.png',
    colonnes: 4, rangees: 2, cell: 48, pieds: 44, noms: ['idle', 'marche'] },
  { source: 'sources/skeleton 16x16.png', cible: 'assets/squelette.png',
    colonnes: 4, rangees: 2, cell: 48, pieds: 44, noms: ['idle', 'attaque'] },
  { source: 'sources/demon 64x64.png', cible: 'assets/demon.png',
    colonnes: 8, rangees: 2, cell: 112, pieds: 108, noms: ['idle', 'saut'] }
];

/* ----- Lecture PNG (RGBA 8 bits, non entrelacé) ----- */

function lirePng(chemin) {
  const buf = readFileSync(chemin);
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('pas un PNG');
  let off = 8, w = 0, h = 0;
  const idat = [];
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); }
    else if (type === 'IDAT') idat.push(data);
    off += 12 + len;
  }
  const brut = inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  const px = Buffer.alloc(w * h * 4);
  const prec = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const filtre = brut[y * (stride + 1)];
    const entree = brut.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const sortie = px.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? sortie[x - 4] : 0;
      const b = prec[x];
      const c = x >= 4 ? prec[x - 4] : 0;
      let val = entree[x];
      if (filtre === 1) val = (val + a) & 255;
      else if (filtre === 2) val = (val + b) & 255;
      else if (filtre === 3) val = (val + ((a + b) >> 1)) & 255;
      else if (filtre === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        val = (val + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
      sortie[x] = val;
    }
    prec.set(sortie);
  }
  return { w, h, px };
}

/* ----- Détection des rangées et des poses ----- */

function bandesDeLignes(img) {
  const { w, h, px } = img;
  const pleine = new Array(h).fill(false);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4 + 3] >= ALPHA_SOLIDE) { pleine[y] = true; break; }
    }
  }
  const bandes = [];
  let y = 0;
  while (y < h) {
    if (pleine[y]) {
      let y1 = y;
      while (y1 + 1 < h && pleine[y1 + 1]) y1++;
      bandes.push([y, y1]);
      y = y1 + 1;
    } else y++;
  }
  const fusion = [];
  for (const b of bandes) {
    if (fusion.length && b[0] - fusion[fusion.length - 1][1] < 12) {
      fusion[fusion.length - 1][1] = b[1];
    } else fusion.push(b);
  }
  return fusion;
}

function posesDeBande(img, y0, y1) {
  const { w, px } = img;
  const occupee = new Array(w).fill(false);
  for (let y = y0; y <= y1; y++) {
    for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4 + 3] >= ALPHA_SOLIDE) occupee[x] = true;
    }
  }
  const groupes = [];
  let x = 0;
  while (x < w) {
    if (occupee[x]) {
      let x1 = x;
      while (x1 + 1 < w && occupee[x1 + 1]) x1++;
      groupes.push([x, x1]);
      x = x1 + 1;
    } else x++;
  }
  const fusion = [];
  for (const g of groupes) {
    if (fusion.length && g[0] - fusion[fusion.length - 1][1] < 24) {
      fusion[fusion.length - 1][1] = g[1];
    } else fusion.push(g);
  }
  return fusion;
}

function bboxSolide(img, x0, x1, y0, y1) {
  const { w, px } = img;
  let bx0 = Infinity, bx1 = -1, by0 = Infinity, by1 = -1;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (px[(y * w + x) * 4 + 3] >= ALPHA_SOLIDE) {
        if (x < bx0) bx0 = x;
        if (x > bx1) bx1 = x;
        if (y < by0) by0 = y;
        if (y > by1) by1 = y;
      }
    }
  }
  return { x0: bx0, x1: bx1, y0: by0, y1: by1, l: bx1 - bx0 + 1, h: by1 - by0 + 1 };
}

const mediane = (t) => {
  const s = [...t].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};

/* ----- Écriture PNG ----- */

function ecrirePng(chemin, w, h, rgba) {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  const crc32 = (b) => {
    let c = 0xffffffff;
    for (const octet of b) c = table[(c ^ octet) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const morceau = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'ascii');
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const brut = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) {
    brut[y * (w * 4 + 1)] = 0;
    rgba.copy(brut, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  writeFileSync(chemin, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    morceau('IHDR', ihdr),
    morceau('IDAT', deflateSync(brut, { level: 9 })),
    morceau('IEND', Buffer.alloc(0))
  ]));
}

/* ----- Normalisation d'une feuille ----- */

function normaliser(cfg) {
  const img = lirePng(join(racine, cfg.source));
  const { cell, pieds, colonnes, rangees } = cfg;
  const bandes = bandesDeLignes(img);
  console.log(`\n=== ${cfg.source} : ${bandes.length} rangées (${bandes.map(b => b[1] - b[0] + 1).join(', ')} px)`);
  if (bandes.length !== rangees) throw new Error(`${rangees} rangées attendues dans ${cfg.source}`);

  const cellW = cell * colonnes, cellH = cell * rangees;
  const canvas = Buffer.alloc(cellW * cellH * 4);
  const stats = [];

  for (let r = 0; r < rangees; r++) {
    const [y0, y1] = bandes[r];
    const poses = posesDeBande(img, y0, y1);
    console.log(`Rangée ${r} (${cfg.noms[r] || '?'}) : ${poses.length} poses`);
    if (poses.length !== colonnes) throw new Error(`${colonnes} poses attendues en rangée ${r} de ${cfg.source}`);

    const bboxes = poses.map(([px0, px1]) => bboxSolide(img, px0, px1, y0, y1));
    const maxH = cell - 4, maxL = cell;
    const echelle = Math.min(maxH / mediane(bboxes.map(b => b.h)), maxL / mediane(bboxes.map(b => b.l)));

    for (let c = 0; c < colonnes; c++) {
      const b = bboxes[c];
      const borneG = c === 0 ? 0 : Math.floor((poses[c - 1][1] + poses[c][0]) / 2) + 1;
      const borneD = c === colonnes - 1 ? img.w - 1 : Math.ceil((poses[c][1] + poses[c + 1][0]) / 2) - 1;
      const sx0 = Math.max(borneG, b.x0 - MARGE_DOUCE);
      const sx1 = Math.min(borneD, b.x1 + MARGE_DOUCE);
      const sy0 = Math.max(y0 - MARGE_DOUCE, b.y0 - MARGE_DOUCE);
      const sy1 = Math.min(y1 + MARGE_DOUCE, b.y1 + MARGE_DOUCE);
      const sl = sx1 - sx0 + 1, sh = sy1 - sy0 + 1;

      const s = Math.min(echelle, maxH / b.h, maxL / b.l);
      const dl = Math.max(1, Math.round(sl * s));
      const dh = Math.max(1, Math.round(sh * s));
      const dx0 = Math.round(cell / 2 - dl / 2);
      const dy0 = pieds - Math.round((b.y1 + MARGE_DOUCE - sy0 + 1) * s);

      for (let ty = 0; ty < dh; ty++) {
        const sy = sy0 + Math.floor(ty * sh / dh);
        for (let tx = 0; tx < dl; tx++) {
          const sx = sx0 + Math.floor(tx * sl / dl);
          const src = (sy * img.w + sx) * 4;
          const d = ((r * cell + dy0 + ty) * cellW + c * cell + dx0 + tx) * 4;
          canvas[d] = img.px[src];
          canvas[d + 1] = img.px[src + 1];
          canvas[d + 2] = img.px[src + 2];
          canvas[d + 3] = img.px[src + 3];
        }
      }
      stats.push(`${cfg.cible} f${r * colonnes + c} : solide ~${Math.round(b.l * s)}×${Math.round(b.h * s)} px`);
    }
  }

  mkdirSync(join(racine, 'assets'), { recursive: true });
  ecrirePng(join(racine, cfg.cible), cellW, cellH, canvas);
  console.log(`Écrit : ${cfg.cible} (${cellW}×${cellH})`);
  stats.forEach((l) => console.log('  ' + l));
}

FEUILLES.forEach(normaliser);
