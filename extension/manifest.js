import { socketOrigins } from './permissions.js';

// Only this production origin can detect the add-on and show a launch button.
export const siteMatch = 'https://altamino-web.vercel.app/*';
const settings = {
  manifest_version: 3,
  name: 'AltAmino Web · Chamadas',
  description: 'Abra um chat do AltAmino Web em uma aba da extensão para ouvir ou pedir a palavra. Cliente independente em teste.',
  icons: {128:'icone128.png'},
  action: {default_title:'Abrir AltAmino Web',default_icon:'icone128.png'},
  host_permissions: ['https://service.altamino.top/*','https://media.altamino.top/*',...socketOrigins,siteMatch],
  content_scripts:[{matches:[siteMatch],js:['site.js'],run_at:'document_start',all_frames:false}],
  content_security_policy: {
    extension_pages:[
      "default-src 'none'", "script-src 'self'", "worker-src 'self'", "object-src 'none'",
      "style-src 'self' 'unsafe-inline'", "img-src 'self' https: data: blob:", "font-src 'self' data:",
      "media-src https: blob:", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
      "connect-src 'self' https://service.altamino.top https://media.altamino.top https://rtc.kioraa.xyz wss://rtc.kioraa.xyz "+
        socketOrigins.map(url=>url.slice(0,-2)).join(' '),
    ].join('; ')
  },
};
export function manifest(target,version) {
  if(!['Firefox','Chrome'].includes(target)) throw new Error('Destino de extensão desconhecido');
  const firefox=target==='Firefox';
  return {...settings,version,
    permissions:firefox?['webRequest','webRequestBlocking','scripting']:['declarativeNetRequestWithHostAccess','scripting'],
    background:firefox?{scripts:['launcher.js']}:{service_worker:'launcher.js'},
    ...(firefox?{browser_specific_settings:{gecko:{
      id:'altamino-web@altamino-web.invalid',strict_min_version:'142.0',
      data_collection_permissions:{required:[
        'authenticationInfo','personalCommunications','personallyIdentifyingInfo','websiteContent','searchTerms','financialAndPaymentInfo',
      ]}
    }}}:{minimum_chrome_version:'121'}),
  };
}
