/* ============================================================
   Outil de développement (pas nécessaire pour jouer) :
   normalise la sprite sheet source « sources/Knight sprite sheet.png »
   (grille non alignée, 7 rangées × 4 poses)
   en une grille uniforme 56×56 prête pour Phaser :
   assets/chevalier.png — 4 colonnes × 7 rangées, dans l'ordre :
   idle, attaque, soin, blessé, dash, saut, course.

   Ré-exécuter après avoir remplacé la feuille source :
     node outils/normaliser-chevalier.js
   ============================================================ */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { inflateSync, deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = join(racine, 'sources', 'Knight sprite sheet.png');
const CIBLE = join(racine, 'assets', 'chevalier.png');

// Réglages de la grille de sortie
const CELL = 56;          // taille d'une frame (px)
const PIEDS = 52;         // ligne de sol du personnage dans la frame
const MAX_H = 52;         // hauteur de dessin max (0 → PIEDS)
const MAX_W = 56;         // largeur de dessin max
const ALPHA_SOLIDE = 100; // seuil alpha : au-delà = personnage (ignore halos/éclats)
const MARGE_DOUCE = 6;    // pixels de débord pour garder les bords anti-aliasés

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
  // fusionne les bandes trop proches (bruit éventuel)
  const fusion = [];
  for (const b of bandes) {
    if (fusion.length && b[0] - fusion[fusion.length - 1][1] < 12) {
      fusion[fusion.length - 1][1] = b[1];
    } else fusion.push(b);
  }
  return fusion;
}

function posesDeBande(img, y0, y1, limiteG, limiteD) {
  const { w, px } = img;
  const occupee = new Array(w).fill(false);
  for (let y = y0; y <= y1; y++) {
    for (let x = 0; x < w; x++) {
      if (x <= limiteG || x >= limiteD) continue;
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
  ihdr[8] = 8; ihdr[9] = 6; // RGBA 8 bits
  const brut = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) {
    brut[y * (w * 4 + 1)] = 0; // filtre « aucun »
    rgba.copy(brut, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    morceau('IHDR', ihdr),
    morceau('IDAT', deflateSync(brut, { level: 9 })),
    morceau('IEND', Buffer.alloc(0))
  ]);
  writeFileSync(chemin, png);
}

/* ----- Programme principal ----- */

const img = lirePng(SOURCE);
const bandes = bandesDeLignes(img);
const N_RANGEES = 7; // idle, attaque, soin, blessé, dash, saut, course
console.log(`Rangées détectées : ${bandes.length} (${bandes.map(b => b[1] - b[0] + 1).join(', ')} px)`);
if (bandes.length !== N_RANGEES) throw new Error(`${N_RANGEES} rangées attendues`);

const NOMBRES = ['idle', 'attaque', 'soin', 'blesse', 'dash', 'saut', 'course'];
const cellW = CELL * 4, cellH = CELL * N_RANGEES;
const canvas = Buffer.alloc(cellW * cellH * 4); // transparent

for (let r = 0; r < N_RANGEES; r++) {
  const [y0, y1] = bandes[r];
  // bornes latérales : milieu des vides entre poses voisines (évite les fuites)
  const poses = posesDeBande(img, y0, y1, -1, img.w);
  console.log(`Rangée ${r} (${NOMBRES[r]}) : ${poses.length} poses`);
  if (poses.length !== 4) throw new Error(`4 poses attendues en rangée ${r}`);

  const bboxes = poses.map(([px0, px1]) => bboxSolide(img, px0, px1, y0, y1));
  const echelleRangee = Math.min(MAX_H / mediane(bboxes.map(b => b.h)),
                                 MAX_W / mediane(bboxes.map(b => b.l)));

  for (let c = 0; c < 4; c++) {
    const b = bboxes[c];
    // élargit la zone de copie pour garder les bords doux, sans toucher aux voisines
    const borneG = c === 0 ? 0 : Math.floor((poses[c - 1][1] + poses[c][0]) / 2) + 1;
    const borneD = c === 3 ? img.w - 1 : Math.ceil((poses[c][1] + poses[c + 1][0]) / 2) - 1;
    const sx0 = Math.max(borneG, b.x0 - MARGE_DOUCE);
    const sx1 = Math.min(borneD, b.x1 + MARGE_DOUCE);
    const sy0 = Math.max(y0 - MARGE_DOUCE, b.y0 - MARGE_DOUCE);
    const sy1 = Math.min(y1 + MARGE_DOUCE, b.y1 + MARGE_DOUCE);
    const sl = sx1 - sx0 + 1, sh = sy1 - sy0 + 1;

    // échelle de la pose : celle de la rangée, réduite si la pose déborde
    const s = Math.min(echelleRangee, MAX_H / b.h, MAX_W / b.l);
    const dl = Math.max(1, Math.round(sl * s));
    const dh = Math.max(1, Math.round(sh * s));
    const dx0 = Math.round(CELL / 2 - dl / 2);
    const dy0 = PIEDS - Math.round((b.y1 + MARGE_DOUCE - sy0 + 1) * s); // pieds calés

    for (let ty = 0; ty < dh; ty++) {
      const sy = sy0 + Math.floor(ty * sh / dh);
      for (let tx = 0; tx < dl; tx++) {
        const sx = sx0 + Math.floor(tx * sl / dl);
        const src = (sy * img.w + sx) * 4;
        const dst = ((r * CELL + dy0 + ty) * cellW) + (c * CELL + dx0 + tx);
        const d = dst * 4;
        canvas[d] = img.px[src];
        canvas[d + 1] = img.px[src + 1];
        canvas[d + 2] = img.px[src + 2];
        canvas[d + 3] = img.px[src + 3];
      }
    }
    // bbox solide dans la cellule (pour régler le corps de collision)
    const cellule = { x0: dx0, x1: dx0 + dl - 1, y0: dy0, y1: dy0 + dh - 1 };
    console.log(`  pose ${r * 4 + c} : source ${b.l}×${b.h} → cellule [${cellule.x0}–${cellule.x1}, ${cellule.y0}–${cellule.y1}]`);
  }
}

mkdirSync(join(racine, 'assets'), { recursive: true });
ecrirePng(CIBLE, cellW, cellH, canvas);
console.log(`Écrit : ${CIBLE} (${cellW}×${cellH}, frames ${CELL}×${CELL})`);
