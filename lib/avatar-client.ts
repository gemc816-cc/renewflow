import {avatarInputValid,avatarDimensionsValid,AVATAR_SIZE,AVATAR_LIMIT} from './profile';
export async function cropAvatar(file:File):Promise<File>{
 if(!avatarInputValid(file.type,file.size))throw Error('profileAvatarFile');
 const bitmap=await createImageBitmap(file).catch(()=>{throw Error('profileAvatarFile');});
 try{if(!avatarDimensionsValid(bitmap.width,bitmap.height))throw Error('profileAvatarDimensions');
  const canvas=document.createElement('canvas');canvas.width=canvas.height=AVATAR_SIZE;const ctx=canvas.getContext('2d');if(!ctx)throw Error('profileAvatarFile');
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,AVATAR_SIZE,AVATAR_SIZE);const side=Math.min(bitmap.width,bitmap.height);
  ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,AVATAR_SIZE,AVATAR_SIZE);
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',0.84));
  if(!blob||blob.size>AVATAR_LIMIT)throw Error('profileAvatarFile');return new File([blob],'avatar.jpg',{type:'image/jpeg'});
 }finally{bitmap.close();}
}
