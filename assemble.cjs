// Prepare the static website. Run with Node.js 20 or later from the repository root.
// Large media are stored in numbered parts for reliable uploads. Browsers receive one
// seekable MP4 or M4A per title. Build fails if the assembled bytes do not match.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const out = path.resolve(__dirname, 'public');
fs.mkdirSync(out, {recursive: true});
for (const entry of ['quick', 'main.css', 'objects.css', 'editorial.css', 'resume.css', 'folio.css', 'edition.css', 'a', 'art', 'read', 'media']) {
  fs.cpSync(path.join(__dirname, entry), path.join(out, entry), {recursive: true});
}
// Keep styles editable in source order and remove the six blocking CSS requests in production.
const template = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const page = template.replace(/<link rel="stylesheet" href="([a-z]+\.css)">/g, (_, file) => {
  const css = fs.readFileSync(path.join(__dirname, file), 'utf8');
  return '<style>\n' + css + '\n</style>';
});
// Files in /quick/ have immutable cache headers. Their names must change with their bytes.
const seen = new Set(page.match(/quick\/[-a-z0-9]+\.[a-f0-9]{12}\.(?:css|webp)/g) || []);
for (const file of seen) {
  const bytes = fs.readFileSync(path.join(out, file));
  const sha = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
  if (!file.includes('.' + sha + '.')) throw Error('Stale preview filename: ' + file);
}
fs.writeFileSync(path.join(out, 'index.html'), page);
for (const {name, parts, bytes, sha256} of require('./media-source/videos.json')) {
  if (!/^[a-z-]+\.(mp4|m4a)$/.test(name)) throw Error('Invalid filename');
  const hash = createHash('sha256');
  const target = path.join(out, 'media', name);
  const f = fs.openSync(target, 'w');
  try {
    for (let n = 0; n < parts; n++) {
      const chunk = fs.readFileSync(path.join(__dirname, 'media-source', name, String(n).padStart(3, '0') + '.part'));
      hash.update(chunk);
      fs.writeFileSync(f, chunk);
    }
  } finally {
    fs.closeSync(f);
  }
  if (fs.statSync(target).size !== bytes || hash.digest('hex') !== sha256) throw Error('Corrupt media: ' + name);
  console.log('Ready: media/' + name);
}
