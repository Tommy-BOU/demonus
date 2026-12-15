/* ============================================================
   Outil de développement (pas nécessaire pour jouer) :
   extrait du tilemap « sources/dark fantasy tilemap.png » les tuiles
   terrain et les décors utilisés par le jeu, les redimensionne et
   les écrit dans assets/.
   Affiche d'abord la liste des sections/éléments détectés.
   Ré-exécuter : node outils/extraire-tuiles.js
   ============================================================ */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { inflateSync, deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = join(racine, 'sources', 'dark fantasy tilemap.png');
const ALPHA_SOLIDE = 40;   // le tilemap a des bords doux : seuil bas
const HAUTEUR_LABEL = 50;  // bande plus basse = texte de section, ignorée

/* Sections du tilemap, dans l'ordre vertical, et éléments à découper :
   [index de bande (0 = première bande d'art), index d'élément, fichier cible,
    hauteur d'affichage en px — null = tuile de terrain 32×32] */
const SECTIONS = ['TERRAIN', 'ARCHITECTURE', 'PROPS', 'FOREST', 'PLATFORMS', 'DECOR'];
const EXTRAITS = [
  [0, 0, 'tuile-sol.png', null],      // herbe + terre (surface)
  [0, 9, 'tuile-terre.png', null],    // terre pleine (profondeur)
  [4, 3, 'tuile-plateau.png', null],  // bloc de pierre (plateformes)
  [3, 0, 'decor-arbre.png', 90],      // arbre mort
  [3, 7, 'decor-champignon.png', 26], // champignons bleus
  [3, 11, 'decor-buisson.png', 24],   // fougère
  [2, 0, 'decor-pierre.png', 30],     // pierre tombale
  [2, 1, 'decor-croix.png', 38],      // croix de pierre
  [2, 11, 'decor-feu.png', 30],       // feu (arène du boss)
  [5, 10, 'decor-brume.png', 26]      // brume (remplace les nuages)
];

/* ----- Lecture PNG (RGBA 8 bits, non entrelacé) ----- */

function lirePng(chemin) {
  const buf = readFileSync(chemin);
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
      if (y1 - y + 1 >= HAUTEUR_LABEL) bandes.push([y, y1]); // ignore les titres
      y = y1 + 1;
    } else y++;
  }
  const fusion = [];
  for (const b of bandes) {
    if (fusion.length && b[0] - fusion[fusion.length - 1][1] < 16) {
      fusion[fusion.length - 1][1] = b[1];
    } else fusion.push(b);
  }
  return fusion;
}

function elementsDeBande(img, y0, y1) {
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
    if (fusion.length && g[0] - fusion[fusion.length - 1][1] < 10) {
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
  return { x0: bx0, y0: by0, l: bx1 - bx0 + 1, h: by1 - by0 + 1 };
}

/* ----- Découpe et redimensionnement (plus proche voisin) ----- */

function decouper(img, bbox, cible, hCible) {
  const { px, w } = img;
  const m = 2; // marge pour les bords doux
  const sx0 = Math.max(0, bbox.x0 - m), sy0 = Math.max(0, bbox.y0 - m);
  const sl = Math.min(img.w - sx0, bbox.l + 2 * m);
  const sh = Math.min(img.h - sy0, bbox.h + 2 * m);
  const dh = hCible ?? 32;
  const dl = hCible === null ? 32 : Math.max(1, Math.round(sl * dh / sh));
  const out = Buffer.alloc(dl * dh * 4);
  for (let ty = 0; ty < dh; ty++) {
    const sy = sy0 + Math.floor(ty * sh / dh);
    for (let tx = 0; tx < dl; tx++) {
      const sx = sx0 + Math.floor(tx * sl / dl);
      const src = (sy * w + sx) * 4;
      const d = (ty * dl + tx) * 4;
      out[d] = px[src]; out[d + 1] = px[src + 1];
      out[d + 2] = px[src + 2]; out[d + 3] = px[src + 3];
    }
  }
  return { dl, dh, out };
}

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

/* ----- Programme principal ----- */

const img = lirePng(SOURCE);
const bandes = bandesDeLignes(img);
console.log(`${bandes.length} sections d'art détectées (labels ignorés)`);
const elements = bandes.map(([y0, y1]) => {
  const el = elementsDeBande(img, y0, y1).map(([x0, x1]) => bboxSolide(img, x0, x1, y0, y1));
  return el;
});
bandes.forEach((b, i) => {
  console.log(`Section ${i} (${SECTIONS[i] || '?'}, y ${b[0]}–${b[1]}) : ${elements[i].length} éléments — ` +
    elements[i].map(e => `${e.l}×${e.h}`).join(', '));
});

mkdirSync(join(racine, 'assets'), { recursive: true });
for (const [bande, index, cible, hCible] of EXTRAITS) {
  const el = elements[bande][index];
  if (!el) { console.error(`!! section ${bande} élément ${index} introuvable pour ${cible}`); continue; }
  const { dl, dh, out } = decouper(img, el, cible, hCible);
  ecrirePng(join(racine, 'assets', cible), dl, dh, out);
  console.log(`Écrit : assets/${cible} (${dl}×${dh})`);
}
