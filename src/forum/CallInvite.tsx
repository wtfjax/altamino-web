import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Download, ExternalLink, Headphones, Mic, Radio, ShieldCheck } from 'lucide-react';
import { version } from '../../package.json';
import { type AddonState, type Intent, callLink, observeCallExtension } from '../call-link.js';
import { extension, pages, portable } from '../runtime';
import { Dialog, useForum } from './shared';

const release = 'https://github.com/wtfjax/altamino-web/releases/download/v' + version + '/';

export function useCallExtension() {
  const [state, setState] = useState<AddonState>(extension ? 'ready' : 'checking');
  const { notice } = useForum();
  const message = useRef(notice);
  message.current = notice;
  useEffect(() => {
    if (extension) return;
    const stop = observeCallExtension(document, setState);
    const failure = () => message.current('Abra o AltAmino pelo ícone da extensão e confira se ela tem acesso a este site.');
    document.addEventListener('aa:calls-failed', failure);
    return () => { stop(); document.removeEventListener('aa:calls-failed', failure); };
  }, []);
  return state;
}

export function ExtensionDownload({ intent }: { intent?: Intent }) {
  const [firefox, setFirefox] = useState(/Firefox\//i.test(navigator.userAgent));
  const browser = firefox ? 'Firefox' : 'Chrome';
  const file = 'AltAmino-' + browser + '.zip';
  const how = useRef<HTMLDetailsElement>(null);
  const integratedSite = location.origin === 'https://altamino-web.vercel.app';
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  function showSteps() {
    const el = how.current;
    if (!el) return;
    el.open = true;
    requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest' }));
  }
  return <>
    <div className="aa-guide-switch" role="group" aria-label="Navegador do computador">
      <button type="button" aria-pressed={!firefox} onClick={() => setFirefox(false)}>Chrome</button>
      <button type="button" aria-pressed={firefox} onClick={() => setFirefox(true)}>Firefox</button>
    </div>
    <a className="aa-pill aa-primary aa-block aa-download" href={release + file}
      target="_blank" rel="noopener noreferrer" onClick={showSteps}>
      <Download size={18}/>Baixar extensão para {browser}
    </a>
    {mobile && <p className="aa-guide-note">A extensão é para computador. No celular, você pode usar o aplicativo ou continuar no chat de texto.</p>}
    <details className="aa-install" ref={how} open={!intent}>
      <summary>Como instalar no {browser}<ChevronDown size={16}/></summary>
      <ol className="aa-portable-steps">
        <li>Extraia <b>{file}</b> em uma pasta no computador.</li>
        {firefox ? <>
          <li>Abra <code>about:debugging</code> e escolha <b>Este Firefox</b>.</li>
          <li>Escolha <b>Carregar extensão temporária</b> e selecione <code>manifest.json</code>. Repita após reiniciar o Firefox.</li>
        </> : <>
          <li>Abra <code>chrome://extensions</code> e ative o <b>Modo do desenvolvedor</b>.</li>
          <li>Escolha <b>Carregar sem compactação</b> e selecione a pasta que contém <code>manifest.json</code>.</li>
        </>}
        {integratedSite ? <li>Permita o acesso a <b>altamino-web.vercel.app</b>. Volte ao chat e clique em <b>{intent === 'speak' ? 'Falar' : 'Ouvir'}</b>. Também é possível abrir a extensão pelo ícone do navegador.</li> :
          <li>Clique no ícone da extensão no navegador para abrir o AltAmino e escolher uma conversa.</li>}
        <li>Faça login na nova aba. Na conversa, toque em <b>Entrar</b> para ouvir.{intent === 'speak' && <> Use o microfone para pedir a palavra e confirme antes de falar.</>}</li>
      </ol>
      {integratedSite && <p className="aa-guide-note">Já instalou e ainda vê o convite? Confira se a extensão está ativa, atualizada e com acesso a este site.</p>}
      {!portable && !import.meta.env.DEV && <a className="aa-link" href={'./' + file} download={file}>
        Se o GitHub não abrir, baixe pelo site <Download size={14}/>
      </a>}
      <p className="aa-guide-note"><ShieldCheck size={16}/>Pacote experimental, sem assinatura de loja. Chamadas com Android ainda estão em teste.</p>
    </details>
  </>;
}

type RoomProps = {
  threadId: string; ndcId: number; title: string;
  activity: { label: string } | null; initialLive?: boolean;
};

export function WebCallBar({ threadId, ndcId, title, activity, initialLive }: RoomProps) {
  const status = useCallExtension();
  const ready = status === 'ready';
  const [intent, select] = useState<Intent>('listen');
  const [open, setOpen] = useState(false);
  const checked = useRef(false);
  useEffect(() => {
    if (ready || !activity) setOpen(false);
    if (checked.current || initialLive === undefined || status === 'checking') return;
    checked.current = true;
    if (initialLive && activity && !ready && !portable && !pages &&
        !document.hidden && !document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) setOpen(true);
  }, [status, ready, !!activity, initialLive]);
  if (!activity) return null;
  const close = () => { checked.current = true; setOpen(false); };
  return <>
    <div className="aa-web-call">
      <Radio size={18} aria-hidden/><span>{activity.label}</span>
      {ready ? <div className="aa-launch-options" role="group" aria-label="Abrir na extensão">
        {(['listen', 'speak'] as const).map(mode => <button type="button" key={mode}
          data-aa-calls={callLink(ndcId, threadId, mode)} className={intent === mode ? 'preferred' : ''}
          title={mode === 'listen' ? 'Abrir na extensão para ouvir' : 'Abrir na extensão para pedir a palavra'}>
          {mode === 'listen' ? 'Ouvir' : 'Falar'}<ExternalLink size={12}/>
        </button>)}
      </div> : <button type="button" disabled={status === 'checking'} onClick={() => setOpen(true)}>Entrar</button>}
    </div>
    {open && !ready && createPortal(
      <Dialog label="Quer entrar na chamada?" className="aa-calls-guide aa-invite" close={close}>
        <header className="aa-invite-title">
          <div className="aa-live-tag"><Radio size={16}/>{activity.label}</div>
          <h2>Quer entrar na chamada?</h2>
          <bdi dir="auto">{title}</bdi>
        </header>
        <div className="aa-intents" role="group" aria-label="Como quer participar?">
          <button type="button" aria-pressed={intent === 'listen'} onClick={() => select('listen')}>
            <Headphones size={23}/><strong>Só ouvir</strong><span>Microfone desligado</span>
            {intent === 'listen' && <Check size={17}/>}
          </button>
          <button type="button" aria-pressed={intent === 'speak'} onClick={() => select('speak')}>
            <Mic size={23}/><strong>Quero falar</strong><span>Com permissão da sala</span>
            {intent === 'speak' && <Check size={17}/>}
          </button>
        </div>
        <p aria-live="polite">{intent === 'speak' ? 'Para falar no PC, instale a extensão e peça a palavra na sala. Só você liga o microfone.' :
          'Para ouvir no PC, instale a extensão do AltAmino Web. Entre na sua conta na aba da extensão.'}</p>
        <ExtensionDownload intent={intent}/>
        <button type="button" className="aa-link aa-stay" onClick={close}>Continuar só no chat</button>
      </Dialog>, document.body)}
  </>;
}
