import React from 'react';
import {createRoot} from 'react-dom/client';
import {App} from '@capacitor/app';
import {Browser} from '@capacitor/browser';
import {Capacitor} from '@capacitor/core';
import {Filesystem,Directory} from '@capacitor/filesystem';
import {I18nProvider} from '../components/I18nProvider';
import {Renewflow} from '../components/Renewflow';
import {nativeCallback} from '../lib/native-links';
import '../app/globals.css';
import './native.css';
const native=Capacitor.isNativePlatform();
function routeLink(url:string){const route=nativeCallback(url);if(!route)return false;localStorage.setItem('renewflow.mode.v1','cloud');history.replaceState({},'',route);return true;}
async function start(){
 if(native){
  const launch=await App.getLaunchUrl();if(launch?.url)routeLink(launch.url);
  await App.addListener('appUrlOpen',({url})=>{if(routeLink(url)){void Browser.close().catch(()=>{});location.reload();}});
  if(Capacitor.getPlatform()==='android')await App.addListener('backButton',({canGoBack})=>{if(canGoBack)history.back();else if(location.pathname!=='/')history.replaceState({},'','/'),window.dispatchEvent(new PopStateEvent('popstate'));else void App.minimizeApp();});
  await App.addListener('appStateChange',({isActive})=>{if(isActive)window.dispatchEvent(new Event('focus'));});
  document.addEventListener('click',e=>{const a=(e.target as Element)?.closest?.('a[href]') as HTMLAnchorElement|null;if(!a)return;const url=new URL(a.href,location.origin);if(url.origin!==location.origin){e.preventDefault();if(url.protocol==='https:')void Browser.open({url:url.href});}},true);
  // Clear prior export files from private cache, never other plugin data.
  void Filesystem.readdir({directory:Directory.Cache,path:''}).then(({files})=>Promise.all(files.filter(f=>/^renewflow-data-\d{4}-\d{2}-\d{2}\.json$/.test(f.name)).map(f=>Filesystem.deleteFile({directory:Directory.Cache,path:f.name})))).catch(()=>{});
 }
 createRoot(document.getElementById('root')!).render(<I18nProvider><Renewflow/></I18nProvider>);
}
void start().catch(()=>{createRoot(document.getElementById('root')!).render(<I18nProvider><Renewflow/></I18nProvider>);});
