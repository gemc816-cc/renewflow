import sharp from 'sharp';
const dir='ios/App/App/Assets.xcassets';
const brand='public/icon-512.png';
await sharp(brand).resize(1024,1024).flatten({background:'#f3f6f5'}).removeAlpha().png().toFile(dir+'/AppIcon.appiconset/AppIcon-512@2x.png');
await sharp(brand).resize(180,180).flatten({background:'#f3f6f5'}).removeAlpha().png().toFile('public/apple-touch-icon.png');
for(const name of ['splash-2732x2732.png','splash-2732x2732-1.png','splash-2732x2732-2.png']){
 const logo=await sharp(brand).resize(640,640).png().toBuffer();
 await sharp({create:{width:2732,height:2732,channels:3,background:'#f3f6f5'}}).composite([{input:logo,gravity:'centre'}]).removeAlpha().png().toFile(dir+'/Splash.imageset/'+name);
}
