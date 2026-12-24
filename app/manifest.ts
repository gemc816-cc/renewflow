import type {MetadataRoute} from 'next';
import {translator} from '../lib/i18n';
const t=translator('zh-TW');
export default function manifest():MetadataRoute.Manifest{return {id:'/',name:t('appName')+' Renewflow',short_name:t('appName'),lang:'zh-Hant-TW',description:t('appDescription'),start_url:'/',scope:'/',display:'standalone',orientation:'any',background_color:'#f6f8f8',theme_color:'#f6f8f8',icons:[{src:'/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'},{src:'/maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}]};}
