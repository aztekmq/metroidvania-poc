import {copyFile, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const revision = process.env.GITHUB_SHA || execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if (!/^[0-9a-f]{40}$/.test(revision)) throw new Error('Expected a Git commit ID');
const files = [
  'index.html','styles.css','game.js','three-room.js','character-art.js','character-mesh.js',
  'traversal.js','checkpoint.js','combat.js','mantle.js','landmarks.js','routes.js','route-art.js','keepers.js','guide.js','guide.css','visions.js','audio.js',
  ...['opening','floodline','choir','reservoir','warden','foley','ruins'].map(name=>'assets/audio/'+name+'.mp3'),
  'touch-controls.js','environment-art.js','scenery.js','wasm/core.js','wasm/echoes_core.js','wasm/echoes_core.wasm',
  'assets/aztekmq.jpg','assets/favicon.ico','assets/models/pilgrim.glb','assets/echoes-vanta-favicon-source.png',
  'assets/ash-choir.png','assets/vanta-action-cycle.png','assets/vanta-walk-cycle.png',
  'assets/vanta-adversaries.png','assets/vanta-pilgrim.png',
  ...['floodline','reservoir','choir','sunken','relics','stonework'].map(name=>'assets/environments/'+name+'.png')
];
const three = ['LICENSE','build/three.module.js','examples/jsm/loaders/GLTFLoader.js','examples/jsm/utils/BufferGeometryUtils.js'];
await rm('dist',{recursive:true,force:true});
for (const file of [...files,...three.map(name=>'vendor/three/'+name)]) {
  const target = 'dist/'+file;
  await mkdir(dirname(target),{recursive:true});
  if (file==='index.html' || file==='three-room.js') {
    const source = await readFile(file,'utf8');
    await writeFile(target,source.replaceAll('https://unpkg.com/three@0.160.0/','./vendor/three/'));
  } else {
    await copyFile(file.replace(/^vendor\//,'node_modules/'),target);
  }
}
await writeFile('dist/revision.txt',revision+'\n');
console.log('Built eov ' + revision);
