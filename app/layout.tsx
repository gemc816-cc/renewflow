import type {Metadata,Viewport} from 'next';
import './globals.css';
import {translator} from '../lib/i18n';
import {I18nProvider} from '../components/I18nProvider';
const t=translator('zh-TW');
export const metadata:Metadata={title:t('appName')+' Renewflow',description:t('appDescription'),manifest:'/manifest.webmanifest',appleWebApp:{capable:true,title:t('appName'),statusBarStyle:'default'},icons:{apple:'/apple-touch-icon.png'}};
export const viewport:Viewport={themeColor:'#f6f8f8',width:'device-width',initialScale:1,viewportFit:'cover'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="zh-TW"><body><I18nProvider>{children}</I18nProvider></body></html>;}
