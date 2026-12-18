// Read negotiated formats only for streams that have actually carried RTP.
// Never return codec IDs, track identifiers, SDP, IP addresses or metadata.
const labels=new Map([
  ['audio/opus','Opus'],['audio/red','RED (redundância)'],['audio/pcmu','PCMU'],['audio/pcma','PCMA'],['audio/g722','G.722'],
  ['video/vp8','VP8'],['video/vp9','VP9'],['video/h264','H.264'],['video/av1','AV1'],['video/h265','H.265'],
]);

export function codecLabels(report,direction) {
  const incoming=direction==='inbound-rtp';
  if(!incoming && direction!=='outbound-rtp')return [];
  const result=new Set();
  for(const entry of report?.values?.() || []) {
    if(entry.type!==direction || !(incoming ? entry.packetsReceived>0 : entry.packetsSent>0))continue;
    const codec=report.get(entry.codecId);
    if(codec?.type!=='codec'||typeof codec.mimeType!=='string')continue;
    const mime=codec.mimeType.toLowerCase();
    const name=labels.get(mime);
    if(!name)continue;
    const clock=mime.startsWith('audio/') && [8000,16000,24000,32000,44100,48000].includes(codec.clockRate) ?
      ' · '+String(codec.clockRate/1000).replace('.',',')+' kHz':'';
    result.add(name+clock);
  }
  return [...result].sort();
}
export async function readFormats(room) {
  const pc=room?.engine?.pcManager;
  async function list(transport,direction){
    try {return codecLabels(await transport?.getStats?.(),direction).join(' / ');}
    catch {return '';}
  }
  const [rx,tx]=await Promise.all([list(pc?.subscriber,'inbound-rtp'),list(pc?.publisher,'outbound-rtp')]);
  return rx || tx ? {rx,tx} : null;
}
