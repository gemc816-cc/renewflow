import sharp from 'sharp';
import {readdir} from 'node:fs/promises';
const res='android/app/src/main/res', brand='public/icon-512.png';
for(const [density,size] of Object.entries({mdpi:48,hdpi:72,xhdpi:96,xxhdpi:144,xxxhdpi:192})){
 for(const name of ['ic_launcher','ic_launcher_round'])await sharp(brand).resize(size,size).png().toFile(res+'/mipmap-'+density+'/'+name+'.png');
 const canvas=Math.round(size*108/48),logo=Math.round(canvas*.60);
 await sharp({create:{width:canvas,height:canvas,channels:4,background:'#00000000'}}).composite([{input:await sharp(brand).resize(logo,logo).png().toBuffer(),gravity:'centre'}]).png().toFile(res+'/mipmap-'+density+'/ic_launcher_foreground.png');
}
for(const dir of await readdir(res)){
 if(!dir.startsWith('drawable'))continue;
 const path=res+'/'+dir+'/splash.png';
 try{const {width,height}=await sharp(path).metadata();const s=Math.round(Math.min(width,height)*.25);await sharp({create:{width,height,channels:4,background:'#f3f6f5'}}).composite([{input:await sharp(brand).resize(s,s).png().toBuffer(),gravity:'centre'}]).png().toFile(path+'.tmp.png'); const {rename}=await import('node:fs/promises');await rename(path+'.tmp.png',path);}catch(e){if(e.code!=='ENOENT'&&!String(e).includes('Input file is missing'))throw e;}
}
