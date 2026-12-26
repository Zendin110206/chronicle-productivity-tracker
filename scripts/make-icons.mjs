/*
 * Draws the icons of the app from the nine squares of the logo.
 * Run it again after a change: node scripts/make-icons.mjs
 */
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const LEVELS = [1, 2, 4, 0, 3, 4, 1, 3, 2];
const COLORS = ["#1c5a41", "#2f7d5a", "#57aa80", "#97d9b3", "#e4faec"];
const FIELD = "#0f4a33";

/** `inset` is the empty space around the squares, and `radius` rounds the background. */
function svg({ size, inset, radius }) {
  const area = size - inset * 2;
  const gap = area * 0.085;
  const cell = (area - gap * 2) / 3;
  const squares = LEVELS.map((level, index) => {
    const x = inset + (index % 3) * (cell + gap);
    const y = inset + Math.floor(index / 3) * (cell + gap);
    const round = (value) => Number(value.toFixed(2));
    return `<rect x="${round(x)}" y="${round(y)}" width="${round(cell)}" height="${round(cell)}" rx="${round(cell * 0.2)}" fill="${COLORS[level]}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="${FIELD}"/>${squares.join("")}</svg>\n`;
}

const app = svg({ size: 512, inset: 104, radius: 112 });
// Android cuts maskable icons into circles and other shapes, and iOS rounds them by itself.
const full = svg({ size: 512, inset: 140, radius: 0 });
const apple = svg({ size: 512, inset: 108, radius: 0 });
const tab = svg({ size: 64, inset: 11, radius: 14 });

const png = (source, size) =>
  sharp(Buffer.from(source), { density: 300 }).resize(size).png().toBuffer();

/** A .ico file is a small header in front of a PNG. */
async function ico(source, size) {
  const image = await png(source, size);
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header.writeUInt8(size, 6);
  header.writeUInt8(size, 7);
  header.writeUInt16LE(1, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(image.length, 14);
  header.writeUInt32LE(22, 18);
  return Buffer.concat([header, image]);
}

await mkdir("public/icons", { recursive: true });
await Promise.all([
  writeFile("src/app/icon.svg", tab),
  ico(tab, 48).then((data) => writeFile("src/app/favicon.ico", data)),
  png(apple, 180).then((data) => writeFile("src/app/apple-icon.png", data)),
  png(app, 192).then((data) => writeFile("public/icons/icon-192.png", data)),
  png(app, 512).then((data) => writeFile("public/icons/icon-512.png", data)),
  png(full, 512).then((data) => writeFile("public/icons/icon-maskable-512.png", data)),
]);
console.log("Icons written.");
