import {z} from 'zod';
export const RESERVED_USERNAMES=['admin','administrator','support','renewflow','root','system','security','help','staff','api','login','account','profile','settings','moderator','official'] as const;
export const USERNAME_COOLDOWN_MS=7*86400000;
export const usernameNormalize=(v:string)=>v.trim().toLowerCase();
export const usernameValid=(v:string)=>/^[a-z0-9](?:[a-z0-9_.]{1,28})[a-z0-9]$/.test(v)&&!(RESERVED_USERNAMES as readonly string[]).includes(v);
export const displayNameValid=(v:string)=>v.trim().length>=1&&[...v.trim()].length<=60&&!/[\u0000-\u001f\u007f]/.test(v);
export const bioValid=(v:string)=>[...v.trim()].length<=200&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v);
export const profileSchema=z.object({display_name:z.string().trim().refine(displayNameValid,'profileBadName'),username:z.string().transform(usernameNormalize).refine(usernameValid,'profileBadUsername'),bio:z.string().trim().refine(bioValid,'profileBadBio')});
export function profileErrors(input:{display_name:string;username:string;bio:string}){
 return {display_name:displayNameValid(input.display_name)?'':'profileBadName',username:usernameValid(usernameNormalize(input.username))?'':'profileBadUsername',bio:bioValid(input.bio)?'':'profileBadBio'};
}
export function canChangeUsername(old:string,next:string,changedAt:string|null|undefined,now=Date.now()){return old===usernameNormalize(next)||!changedAt||now-Date.parse(changedAt)>=USERNAME_COOLDOWN_MS;}
export function initials(name:string,username:string){return [...(name.trim()||username||'?')].slice(0,2).join('').toUpperCase();}
export function avatarColor(identity:string){const colors=['#236c60','#4764a0','#9e5370','#62649e','#925c24','#357a89'];let hash=0;for(const c of identity)hash=(Math.imul(hash,31)+c.charCodeAt(0))|0;return colors[(hash>>>0)%colors.length];}
export const AVATAR_SOURCE_LIMIT=8*1024*1024,AVATAR_LIMIT=180*1024,AVATAR_SIZE=256;
export function avatarInputValid(type:string,size:number){return ['image/jpeg','image/png','image/webp'].includes(type)&&size>0&&size<=AVATAR_SOURCE_LIMIT;}
export function avatarDimensionsValid(width:number,height:number){return Number.isInteger(width)&&Number.isInteger(height)&&width>=32&&height>=32&&width<=4096&&height<=4096;}
// Read JPEG SOF marker without trusting extension; local uploads are produced by canvas.
export function jpegSize(bytes:Uint8Array):{width:number;height:number}|null{
 if(bytes.length<10||bytes[0]!==255||bytes[1]!==216||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)return null;
 let i=2;while(i+4<bytes.length){if(bytes[i++]!==255)return null;while(bytes[i]===255)i++;const marker=bytes[i++];if(marker===218||marker===217)return null;const len=bytes[i]*256+bytes[i+1];if(len<2||i+len>bytes.length)return null;
 if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)&&len>=7)return {height:bytes[i+3]*256+bytes[i+4],width:bytes[i+5]*256+bytes[i+6]};i+=len;
 }return null;
}
export function validateAvatarBytes(bytes:Uint8Array){const dimensions=jpegSize(bytes);return bytes.length<=AVATAR_LIMIT&&dimensions?.width===AVATAR_SIZE&&dimensions.height===AVATAR_SIZE;}
export function emailChangeValid(newEmail:string,oldEmail:string){return z.email().max(254).safeParse(newEmail.trim()).success&&newEmail.trim().toLowerCase()!==oldEmail.toLowerCase();}
export function deleteConfirmed(value:string,username:string){return value==='DELETE'||(!!username&&value===username);}
export function newLocalProfile(now=new Date()){return {display_name:'Renewflow',username:'local_user',bio:'',avatar_path:null,avatar_data:null,created_at:now.toISOString(),username_changed_at:null};}
