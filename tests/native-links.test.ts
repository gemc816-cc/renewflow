import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nativeCallback} from '../lib/native-links.ts';
import {publicApiBase} from '../lib/native-platform.ts';
test('Android callbacks allow only known paths and PKCE code, not bearer tokens',()=>{
 assert.equal(nativeCallback('com.renewflow.app://auth/recovery?code=abcd'),'/auth/recovery?code=abcd');
 assert.equal(nativeCallback('com.renewflow.app://auth/verify?code=a%2Bb'),'/auth/verify?code=a%2Bb');
 assert.equal(nativeCallback('com.renewflow.app://auth/recovery?code=abcd&sb_flow_id=valid-flow_01'),'/auth/recovery?code=abcd&sb_flow_id=valid-flow_01');
 assert.equal(nativeCallback('com.renewflow.app://auth/email-change'),'/auth/email-change');
 assert.equal(nativeCallback('com.renewflow.app://auth/recovery#error=access_denied'),'/auth/recovery?error=access_denied');
 for(const bad of ['https://auth/recovery?code=a','com.renewflow.app://other/recovery?code=a','com.renewflow.app://auth/delete?code=a','com.renewflow.app://auth/recovery#access_token=secret','com.renewflow.app://auth/verify?refresh_token=secret','com.renewflow.app://auth/recovery'])assert.equal(nativeCallback(bad),null,bad);
});
test('remote API origin enforces HTTPS and rejects credential/path injection',()=>{
 const old=process.env.NEXT_PUBLIC_API_BASE_URL;
 try{for(const url of ['http://example.com','https://user:pass@example.com','https://example.com/api','https://example.com/?foo=bar']){process.env.NEXT_PUBLIC_API_BASE_URL=url;assert.throws(publicApiBase);}
 process.env.NEXT_PUBLIC_API_BASE_URL='https://example.com/';assert.equal(publicApiBase(),'https://example.com');}
 finally{if(old===undefined)delete process.env.NEXT_PUBLIC_API_BASE_URL;else process.env.NEXT_PUBLIC_API_BASE_URL=old;}
});
