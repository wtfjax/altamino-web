import { useState } from 'react';
import { ExternalLink, Headphones, Mic, Radio } from 'lucide-react';
import { api } from '../api';
import { extension } from '../runtime';
import { ExtensionDownload, useCallExtension } from './CallInvite';
import { Dialog, Spinner, useForum } from './shared';

export default function CallsGuide({ close }: { close: () => void }) {
  const { profile, chat } = useForum();
  const addon = useCallExtension();
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState('');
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
    </> : addon === 'ready' ? <>
      <p>Extensão conectada. Em um chat com chamada, escolha <b>Ouvir</b> ou <b>Falar</b>. A extensão abre a conversa em uma aba com login próprio.</p>
      <button type="button" className="aa-pill aa-primary aa-block" data-aa-calls=""><ExternalLink size={17}/>Abrir extensão</button>
    </> : addon === 'checking' ? <Spinner/> : <>
      <p>Para testar voz e vídeo, instale a extensão do AltAmino Web. Ela abre uma aba com login próprio. Você pode continuar conversando por texto sem instalar nada.</p>
      <ExtensionDownload/>
    </>}
  </Dialog>;
}
