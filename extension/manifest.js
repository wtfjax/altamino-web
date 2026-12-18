import { socketOrigins } from './permissions.js';

const settings = {
  manifest_version: 3,
  name: 'AltAmino Web · Chamadas',
  description: 'Cliente independente. Abre uma aba para conversar e testar chamadas LiveKit no AltAmino.',
  icons: {128:'icone128.png'},
  action: {default_title:'Abrir AltAmino Web',default_icon:'icone128.png'},
  host_permissions: ['https://service.altamino.top/*','https://media.altamino.top/*',...socketOrigins],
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
    permissions:firefox?['webRequest','webRequestBlocking']:['declarativeNetRequestWithHostAccess'],
    background:firefox?{scripts:['launcher.js']}:{service_worker:'launcher.js'},
    ...(firefox?{browser_specific_settings:{gecko:{
      id:'altamino-web@altamino-web.invalid',strict_min_version:'142.0',
      data_collection_permissions:{required:[
        'authenticationInfo','personalCommunications','personallyIdentifyingInfo','websiteContent','searchTerms','financialAndPaymentInfo',
      ]}
    }}}:{minimum_chrome_version:'121'}),
  };
}
