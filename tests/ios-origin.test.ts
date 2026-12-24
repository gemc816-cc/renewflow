import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nativeOriginEnabled} from '../lib/native-origin.ts';
test('iOS and Android CORS opt-ins remain independent; never accept null or arbitrary host',()=>{
 const ios={ENABLE_IOS_API:'true'}, android={ENABLE_ANDROID_API:'true'};
 assert.equal(nativeOriginEnabled('capacitor://localhost',ios),true);
 assert.equal(nativeOriginEnabled('https://localhost',ios),false);
 assert.equal(nativeOriginEnabled('https://localhost',android),true);
 assert.equal(nativeOriginEnabled('capacitor://localhost',android),false);
 for(const origin of [null,'null','capacitor://evil.test','http://localhost','https://localhost.evil.test'])assert.equal(nativeOriginEnabled(origin,{...ios,...android}),false);
});
