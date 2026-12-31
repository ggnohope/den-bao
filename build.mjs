// Puts the readable source files into one page, dist/index.html. No bundler, no minifying.
import fs from 'node:fs';

const read = f => fs.readFileSync(new URL('src/' + f, import.meta.url), 'utf8').trimEnd();
const parts = {
  STYLE: 'style.css', ENGINE: 'engine.js', BOTS: 'bots.js', TEXTURE: 'texture.js',
  ART: 'art.js', PACE: 'pace.js', VIEW: 'view.js', SOUND: 'sound.js', NET: 'net.js', GAME: 'game.js',
};

let page = read('page.html');
for (const [mark, file] of Object.entries(parts)) {
  if (!page.includes(`/*${mark}*/`)) throw new Error(`page.html has no place for ${file}`);
  page = page.replace(`/*${mark}*/`, () => read(file));
}
fs.mkdirSync(new URL('dist/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('dist/index.html', import.meta.url), page + '\n');
console.log(`dist/index.html ${(page.length / 1024).toFixed(0)} KB`);
