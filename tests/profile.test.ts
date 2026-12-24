import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {usernameNormalize,usernameValid,displayNameValid,bioValid,profileSchema,canChangeUsername,avatarColor,initials,avatarInputValid,avatarDimensionsValid,validateAvatarBytes,emailChangeValid,deleteConfirmed} from '../lib/profile.ts';
import {createLocalDb,localRequest,LOCAL_KEY} from '../lib/local-store.ts';
test('username case normalization, reserved words, boundary and no whitespace',()=>{
 assert.equal(usernameNormalize('  Hugo_2027 '),'hugo_2027');for(const v of ['hugo','ab.c','a_b','123','x'.repeat(30)])assert.ok(usernameValid(v),v);
 for(const v of ['a','ab','admin','renewflow','a.b.','_abc','a b','Hugo','x'.repeat(31),'中文'])assert.equal(usernameValid(v),false,v);
 assert.equal(profileSchema.parse({display_name:'  Hugo  ',username:'HUGO',bio:' hello '}).username,'hugo');
});
test('personal fields, cooldown and deterministic avatar',()=>{
 assert.equal(displayNameValid(' '),false);assert.equal(displayNameValid('Hugo 王'),true);assert.equal(displayNameValid('a\nb'),false);assert.equal(bioValid('x'.repeat(201)),false);
 assert.equal(canChangeUsername('orig','next','2027-01-01T00:00:00Z',Date.parse('2027-01-07')),false);assert.equal(canChangeUsername('orig','next','2027-01-01T00:00:00Z',Date.parse('2027-01-08')),true);
 assert.equal(avatarColor('user'),avatarColor('user'));assert.equal(initials('','hugo'),'HU');
});
test('avatar file, dimensions and actual JPEG validation',async()=>{
 assert.ok(avatarInputValid('image/png',1024));assert.equal(avatarInputValid('image/svg+xml',1024),false);assert.equal(avatarInputValid('image/jpeg',9*1024*1024),false);assert.equal(avatarDimensionsValid(4097,100),false);
 const data=await sharp({create:{width:256,height:256,channels:3,background:'#226b60'}}).jpeg().toBuffer();assert.ok(validateAvatarBytes(data));
 const bad=await sharp({create:{width:500,height:256,channels:3,background:'#226b60'}}).jpeg().toBuffer();assert.equal(validateAvatarBytes(bad),false);assert.equal(validateAvatarBytes(new Uint8Array([255,216,0,255,217])),false);
});
test('local v0.4 backfill and v0.5 save, reload, avatar remove and delete confirmation',async()=>{
 const mem=new Map<string,string>();const storage={getItem:(k:string)=>mem.get(k)??null,setItem:(k:string,v:string)=>mem.set(k,v)};const old=createLocalDb('en');delete old.profile.username;delete old.profile.display_name;storage.setItem(LOCAL_KEY,JSON.stringify(old));
 const a=await localRequest('snapshot',undefined,'en',storage);assert.equal(a.profile.username,'local_user');
 await localRequest('profile-save',{display_name:'Hugo',username:'HUGO_01',bio:'profile'},'en',storage);
 const b=await localRequest('snapshot',undefined,'en',storage);assert.equal(b.profile.display_name,'Hugo');assert.equal(b.profile.username,'hugo_01');
 await assert.rejects(localRequest('profile-save',{display_name:'Hugo',username:'another',bio:''},'en',storage),/profileUsernameCooldown/);
 const bytes=await sharp({create:{width:256,height:256,channels:3,background:'red'}}).jpeg().toBuffer();const fd=new FormData();fd.append('file',new File([new Uint8Array(bytes)],'avatar.jpg',{type:'image/jpeg'}));
 await localRequest('avatar-upload',fd,'en',storage);assert.ok((await localRequest('snapshot',undefined,'en',storage)).profile.avatar_data.startsWith('data:image/jpeg;base64,'));
 await localRequest('avatar-remove',{},'en',storage);assert.equal((await localRequest('snapshot',undefined,'en',storage)).profile.avatar_data,null);
 assert.equal((await localRequest('export-profile',undefined,'en',storage)).profile.username,'hugo_01');
 await assert.rejects(localRequest('delete-local',{confirmation:'wrong',confirm:true},'en',storage),/profileDeleteType/);
 await localRequest('delete-local',{confirmation:'DELETE',confirm:true},'en',storage);assert.equal((await localRequest('snapshot',undefined,'en',storage)).profile.username,'local_user');
});
test('email and delete confirmation validation',()=>{assert.ok(emailChangeValid('new@example.com','old@example.com'));assert.equal(emailChangeValid('OLD@example.com','old@example.com'),false);assert.equal(emailChangeValid('x','old@example.com'),false);assert.equal(deleteConfirmed('delete','hugo'),false);assert.ok(deleteConfirmed('hugo','hugo'));});
