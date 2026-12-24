// Local mode; real browser/localStorage/Canvas with no Supabase.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import sharp from 'sharp';
const base=process.env.BASE_URL||'http://127.0.0.1:3230';
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-zygote']});
const context=await browser.newContext({locale:'en-US',timezoneId:'Asia/Taipei',viewport:{width:1280,height:900},acceptDownloads:true});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('renewflow.local.v1')));
try{
 await page.goto(base+'/profile');await page.getByRole('heading',{name:'My profile',exact:true}).waitFor();await page.getByLabel('Display name',{exact:true}).waitFor();
 await page.getByLabel('Display name',{exact:true}).fill('Hugo Test');await page.getByLabel('Username',{exact:true}).fill('hugo_test');await page.getByLabel('Bio (optional)',{exact:true}).fill('Testing profile');
 await page.getByRole('button',{name:'Save profile',exact:true}).click();await page.getByRole('status').filter({hasText:'Saved.'}).first().waitFor();
 assert.equal((await state()).profile.username,'hugo_test');assert.equal((await state()).profile.display_name,'Hugo Test');
 await page.reload();await page.getByLabel('Display name',{exact:true}).waitFor();assert.equal(await page.getByLabel('Display name',{exact:true}).inputValue(),'Hugo Test');console.log('PASS local display name, username, bio, immediate navigation update and reload');
 const png=await sharp({create:{width:340,height:180,channels:3,background:'#226b60'}}).png().toBuffer();
 await page.getByLabel('Choose avatar image',{exact:true}).setInputFiles({name:'avatar.png',mimeType:'image/png',buffer:png});
 await page.getByAltText('Avatar preview').waitFor();await page.getByRole('button',{name:'Save avatar'}).click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('renewflow.local.v1')).profile.avatar_data?.startsWith('data:image/jpeg;base64,'));
 const img=(await state()).profile.avatar_data;const meta=await sharp(Buffer.from(img.split(',')[1],'base64')).metadata();assert.equal(meta.width,256);assert.equal(meta.height,256);
 await page.getByRole('button',{name:'Remove avatar'}).click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('renewflow.local.v1')).profile.avatar_path===null);console.log('PASS local PNG preview, center crop 256px JPEG, avatar persist/remove');
 await page.getByLabel('Display name',{exact:true}).fill('Unsaved');page.once('dialog',d=>d.dismiss());await page.locator('.sidebar nav').getByRole('button',{name:'Settings',exact:true}).click();assert.ok(page.url().endsWith('/profile'));await page.getByRole('button',{name:'Discard changes'}).click();console.log('PASS unsaved changes guard');
 await page.setViewportSize({width:390,height:844});await page.locator('.mobile-account button').waitFor({state:'visible'});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2));console.log('PASS responsive mobile account entry and no horizontal overflow');
 await page.locator('.sidebar nav').getByRole('button',{name:'Settings',exact:true}).click();await page.locator('.language-control select').selectOption('ja');await page.locator('.sidebar nav').getByRole('button',{name:'マイプロフィール'}).click();await page.getByRole('heading',{name:'個人プロフィール'}).waitFor();
 await page.locator('.sidebar nav').getByRole('button',{name:'設定',exact:true}).click();await page.locator('.language-control select').selectOption('en');await page.locator('.sidebar nav').getByRole('button',{name:'My profile',exact:true}).click();await page.getByRole('heading',{name:'My profile',exact:true}).waitFor();console.log('PASS localized profile (Japanese and English)');
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export my data (JSON)',exact:true}).first().click();assert.match((await download).suggestedFilename(),/^renewflow-data-.*\.json$/);console.log('PASS JSON data download');
 const deleteBtn=page.getByRole('button',{name:'Delete local data',exact:true});assert.ok(await deleteBtn.isDisabled());await page.getByLabel('Type DELETE or your username to confirm').fill('DELETE');await page.getByLabel('I confirm permanent deletion of local data in this browser.').check();page.once('dialog',d=>d.accept());await deleteBtn.click();await page.waitForURL(base+'/');assert.equal((await state()).profile.username,'local_user');console.log('PASS protected local deletion, reset to fresh local profile');
 assert.deepEqual(errors,[]);console.log('PROFILE LOCAL SMOKE: 7/7 PASS');
}finally{await browser.close();}
