import { build } from 'esbuild';
import { readFile, writeFile, mkdir, cp, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const directory=resolve(process.argv[2] || 'dist');
await mkdir(directory,{recursive:true});
const result=await build({entryPoints:['main.js'],bundle:true,target:['chrome95'],format:'iife',minify:false,write:false,legalComments:'eof'});
const license=await readFile('node_modules/three/LICENSE','utf8');
const js=`/*!\n${license}\n*/\n${result.outputFiles[0].text}`;
const [html, css]=await Promise.all(['index.html','style.css'].map(path=>readFile(path,'utf8')));
await Promise.all([
  writeFile(join(directory,'index.html'),html),
  writeFile(join(directory,'style.css'),css),
  writeFile(join(directory,'game.js'),js),
  cp('assets',join(directory,'assets'),{recursive:true}),
]);
if(process.argv[3]) {
  const files=await readdir('assets');
  const images=Object.fromEntries(await Promise.all(files.map(async name=>{
    const mime=name.endsWith('.png')?'image/png':'image/jpeg';
    return [name,`data:${mime};base64,${(await readFile(join('assets',name))).toString('base64')}`];
  })));
  const inlineScript=`<script>\nglobalThis.WILDLINE_ASSETS = ${JSON.stringify(images)};\n${js.replace(/<\/script/gi,'<\\/script')}\n</script>`;
  const document=html.replace('<link rel="stylesheet" href="style.css">',()=>`<style>\n${css}\n</style>`)
    .replace('  <script defer src="game.js"></script>\n','').replace('</body>',()=>`${inlineScript}\n</body>`);
  await writeFile(resolve(process.argv[3]),document);
}
