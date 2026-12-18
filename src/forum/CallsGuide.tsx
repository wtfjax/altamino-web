import { useState } from 'react';
import { Download, Headphones, Mic, Radio, ShieldCheck } from 'lucide-react';
import { api } from '../api';
import { extension, portable } from '../runtime';
import { Dialog, Spinner, useForum } from './shared';

export default function CallsGuide({ close }: { close: () => void }) {
  const { profile, chat } = useForum();
  const [firefox, setFirefox] = useState(/Firefox\//.test(navigator.userAgent));
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState('');
  const name = firefox ? 'Firefox' : 'Chrome';
  const zip = 'AltAmino-' + name + '.zip';
  async function check() {
    if (!profile || testing) return;
    setTesting(true);
    setNotice('');
    try {
      if (typeof RTCPeerConnection !== 'function') return setNotice('O WebRTC está indisponível neste navegador.');
      await api('/rtc/check', { method: 'POST', body: {} });
      setNotice('O AltAmino respondeu à extensão. Entre em uma sala para conferir o áudio e o vídeo.');
    } catch {
      setNotice('A conexão de chamadas não respondeu. Confira o acesso da extensão aos endereços do AltAmino e tente novamente. O chat continua por atualização periódica.');
    } finally { setTesting(false); }
  }
  return <Dialog label="Chamadas no PC" close={close} className="aa-info aa-calls-guide">
    <div className="aa-guide-top"><span><Headphones size={25}/></span><div>
      <small>EXTENSÃO EXPERIMENTAL</small><h2>Chamadas no PC</h2>
    </div></div>
    {extension ? <>
      <p>Você está na aba da extensão. O áudio e o vídeo usam LiveKit. A compatibilidade com o aplicativo Android está em teste.</p>
      <ol className="aa-portable-steps">
        <li>Abra uma conversa com chamada em andamento.</li>
        <li>Escolha <b>Entrar</b> para ouvir. Seu microfone e sua câmera começam desligados.</li>
        <li>Para participar, use o microfone. Algumas salas exigem aprovação.</li>
      </ol>
      {profile && <button type="button" className="aa-pill aa-block" onClick={check} disabled={testing}>
        {testing ? <Spinner/> : <Radio size={17}/>}Verificar conexão de chamadas
      </button>}
      {notice && <p className="aa-guide-note" role="status">{notice}</p>}
      <button type="button" className="aa-pill aa-primary aa-block" onClick={() => {close();chat();}}>
        <Mic size={17}/>{profile ? 'Abrir chats' : 'Entrar para abrir chats'}
      </button>
    </> : <>
      <p>Para testar voz e vídeo, abra o AltAmino pela extensão. Ela roda em uma aba própria e pede outro login. A conversa por texto continua disponível na edição com conta.</p>
      <div className="aa-guide-switch" role="group" aria-label="Escolha seu navegador">
        <button aria-pressed={!firefox} onClick={() => setFirefox(false)}>Chrome</button>
        <button aria-pressed={firefox} onClick={() => setFirefox(true)}>Firefox</button>
      </div>
      <ol className="aa-portable-steps">
        <li>{portable || import.meta.env.DEV ? <>No pacote do projeto, extraia <b>docs/{zip}</b>.</> : <>Baixe e extraia <b>{zip}</b>.</>}</li>
        {firefox ? <>
          <li>Abra <code>about:debugging</code> e escolha <b>Este Firefox</b>.</li>
          <li>Use <b>Carregar extensão temporária</b> e selecione <code>manifest.json</code>. Repita após reiniciar o Firefox.</li>
        </> : <>
          <li>Abra <code>chrome://extensions</code> e ative o <b>Modo do desenvolvedor</b>.</li>
          <li>Escolha <b>Carregar sem compactação</b> e selecione a pasta que contém <code>manifest.json</code>.</li>
        </>}
        <li>Clique no ícone da extensão, entre na sua conta e abra uma sala em <b>Chats</b>.</li>
      </ol>
      {!portable && !import.meta.env.DEV && <a className="aa-pill aa-primary aa-block" download={zip} href={'./'+zip}>
        <Download size={17}/>Baixar para {name}
      </a>}
      <p className="aa-guide-note"><ShieldCheck size={18}/>Pacote de teste independente, sem assinatura de loja. Use uma cópia de confiança. A comunicação com Android ainda precisa de validação.</p>
    </>}
  </Dialog>;
}
