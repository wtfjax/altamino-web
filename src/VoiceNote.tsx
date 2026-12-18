import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, Square } from 'lucide-react';
import { ApkIcon } from './NativePresentation';
import { Dialog, Failure, Spinner } from './forum/shared';
import { mediaFailure } from './media-errors.js';
import { direct } from './runtime';
import { voiceFormat } from './direct-voice';

type Step = 'idle' | 'permission' | 'recording' | 'finishing' | 'ready' | 'sending' | 'unconfirmed';
const formats = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'];
const sizeLimit = 2 * 1024 * 1024;
const limit = 60000;
const clock = (seconds: number) => seconds >= 60 ? '1:00' : '0:' + String(seconds).padStart(2, '0');

export function VoiceNote({ title, reply, close, send }: {
  title: string; reply?: string; close: () => void; send: (data: Blob) => Promise<void>;
}) {
  const [step, change] = useState<Step>('idle');
  const [supported, allow] = useState<boolean | undefined>(direct ? undefined : true);
  useEffect(() => {
    if (direct) void voiceFormat().then(value => allow(!!value)).catch(() => allow(false));
  }, []);
  const [seconds, time] = useState(0);
  const [error, warn] = useState('');
  const [url, view] = useState('');
  const clip = useRef<Blob | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const generation = useRef(0);
  const sending = useRef(false);
  const type = typeof MediaRecorder === 'function' && typeof navigator.mediaDevices?.getUserMedia === 'function'
    ? formats.find(mime => MediaRecorder.isTypeSupported(mime)) : undefined;

  function release() {
    window.clearInterval(timer.current);
    const running = recorder.current;
    recorder.current = null;
    if (running) {
      if (running.state !== 'inactive') running.stop();
      running.stream.getTracks().forEach(track => track.stop());
    }
  }
  function finish() {
    if (!recorder.current) return;
    change('finishing'); release();
  }
  useEffect(() => () => { generation.current++; release(); clip.current = null; }, []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  async function record() {
    if (!type || step !== 'idle') return;
    const live = ++generation.current;
    warn(''); change('permission');
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (live !== generation.current) { stream.getTracks().forEach(track => track.stop()); return; }
      const source = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 64000 });
      const chunks: Blob[] = [];
      const start = performance.now();
      let bytes = 0;
      recorder.current = source;
      source.ondataavailable = event => {
        if (generation.current !== live) return;
        bytes += event.data.size;
        if (bytes > sizeLimit) finish();
        else if (event.data.size) chunks.push(event.data);
      };
      source.onerror = () => {
        if (live !== generation.current) return;
        generation.current++; release(); change('idle'); warn('A gravação foi interrompida. Tente de novo.');
      };
      source.onstop = () => {
        if (live !== generation.current) return;
        release();
        if (bytes > sizeLimit || !chunks.length || performance.now() - start < 400) {
          change('idle'); warn(bytes > sizeLimit ? 'O áudio ultrapassou 2 MB. Grave um trecho menor.' : 'Grave pelo menos meio segundo.');
          return;
        }
        const data = new Blob(chunks, { type: source.mimeType || type });
        clip.current = data; view(URL.createObjectURL(data)); change('ready');
      };
      source.start(500); change('recording'); time(0);
      timer.current = window.setInterval(() => {
        const elapsed = performance.now() - start;
        time(Math.min(60, Math.floor(elapsed / 1000)));
        if (elapsed >= limit) finish();
      }, 100);
    } catch (e) {
      stream?.getTracks().forEach(track => track.stop());
      if (live !== generation.current) return;
      generation.current++; release(); change('idle'); warn(mediaFailure(e, 'microphone').message);
    }
  }

  async function submit() {
    if (sending.current || !clip.current || step !== 'ready') return;
    sending.current = true; change('sending'); warn('');
    try { await send(clip.current); close(); }
    catch (e) {
      warn(e instanceof Error ? e.message : 'Envio sem confirmação.');
      change('unconfirmed');
    }
  }
  return createPortal(<Dialog label="Mensagem de voz" className="aa-voice-note" close={close} locked={step === 'sending'}>
    <h2>Mensagem de voz</h2>
    <p dir="auto">{title}{reply && ' · Em resposta a ' + reply}</p>
    {supported === undefined ? <Spinner/> : !supported ? <Failure message="Este navegador não consegue enviar áudio AAC. Envie uma mensagem de texto ou grave pelo aplicativo."/> :
      !type ? <Failure message="Este navegador não permite gravar áudio neste formato."/> : <>
      {step === 'idle' && <p>Grave até 1 minuto. Você pode ouvir e regravar antes de enviar.</p>}
      {step === 'permission' && <p role="status">Aguardando permissão para usar o microfone…</p>}
      {(step === 'recording' || step === 'finishing') && <div className="aa-record-time">{clock(seconds)} <span>/ 1:00</span></div>}
      {url && <audio controls src={url} preload="metadata" aria-label="Ouvir gravação"/>}
      {error && <Failure message={error}/>}
      {step === 'unconfirmed' && <p>Confira o histórico da conversa antes de gravar outra mensagem.</p>}
      <div className="aa-form-buttons">
        {step === 'ready' ? <button className="aa-pill" onClick={() => { clip.current = null; view(''); change('idle'); }}><RotateCcw size={16}/>Refazer</button> :
          <button className="aa-pill" disabled={step === 'sending'} onClick={close}>{step === 'unconfirmed' ? 'Fechar' : 'Cancelar'}</button>}
        {step === 'idle' && <button className="aa-pill aa-primary" onClick={() => void record()}><ApkIcon name="ic_voice_message_recorder_big"/>Gravar</button>}
        {step === 'recording' && <button className="aa-pill aa-stop-record" onClick={finish}><Square size={14} fill="currentColor"/>Parar</button>}
        {step === 'ready' && <button className="aa-pill aa-primary" onClick={() => void submit()}><ApkIcon name="ic_chat_bottom_send"/>Enviar áudio</button>}
        {(step === 'sending' || step === 'finishing') && <Spinner/>}
      </div>
    </>}
  </Dialog>, document.body);
}
