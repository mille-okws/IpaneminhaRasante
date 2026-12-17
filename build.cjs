const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const esbuild = require('esbuild');

const output = path.resolve('public');
const assets = path.join(output, 'assets');
fs.mkdirSync(assets, { recursive: true });

const models = {};
for (const name of ['Ipaneminha-amarelo', 'Soja-sprite', 'Araucaria']) {
  const file = fs.readdirSync(assets).find(file => file.startsWith(name + '.') && file.endsWith('.glb'));
  if (!file) throw new Error('Modelo ausente: ' + name);
  models[name] = 'assets/' + file;
}

let source = fs.readFileSync('src/land.js', 'utf8');
const start = source.indexOf('async function model(key)');
const end = source.indexOf('let seed=13819;');
source = source.slice(0, start)
  + 'const models = ' + JSON.stringify(models) + ';\n'
  + 'async function model(key) { return (await loader.loadAsync(models[key])).scene; }\n'
  + source.slice(end);

const bundle = esbuild.buildSync({
  stdin: { contents: source, resolveDir: path.resolve('src') },
  bundle: true,
  minify: true,
  write: false,
  target: 'es2020'
}).outputFiles[0].contents;
const hash = crypto.createHash('sha256').update(bundle).digest('hex').slice(0, 12);
const filename = 'voo.' + hash + '.js';
fs.writeFileSync(path.join(assets, filename), bundle);

for (const file of fs.readdirSync(assets)) {
  if (/^voo\.[a-f0-9]{12}\.js$/.test(file) && file !== filename) fs.unlinkSync(path.join(assets, file));
}
const html = fs.readFileSync('src/frame.html', 'utf8').replace(
  '<script>const assets=/*ASSETS*/;</script><script>/*CODE*/</script>',
  '<script defer src="assets/' + filename + '"></script>'
);
fs.writeFileSync(path.join(output, 'index.html'), html);
console.log('Ipaneminha Rasante gerado em public/');
