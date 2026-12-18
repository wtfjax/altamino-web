import project from '../package.json' with { type: 'json' };

// Somente loopback e sem cookies. Nunca feche um servidor que pode ter uma
// conversa ou chamada aberta. Reutilize somente a mesma versão deste app.
async function probe(port, request) {
  try {
    const response = await request('http://127.0.0.1:' + port + '/api/status', {
      signal: AbortSignal.timeout(2500), redirect: 'error', credentials: 'omit',
    });
    const data = response.ok && (await response.json());
    if (data?.name === 'AltAmino Web' && data.source?.package === 'com.altamino.amino.master' &&
        typeof data.version === 'string') return data.version === project.version ? 'current' : 'other';
  } catch (error) {
    if (error?.cause?.code === 'ECONNREFUSED') return 'free';
  }
  return 'unknown';
}

export async function localPort(request = fetch) {
  const primary = await probe(4318, request);
  if (primary === 'current') return { port: 4318, running: true };
  const alternate = await probe(4319, request);
  if (alternate === 'current') return { port: 4319, running: true };
  if (primary === 'free') return { port: 4318, running: false };
  if (primary === 'other' && alternate === 'free') return { port: 4319, running: false };
  throw new Error('Não foi possível confirmar o AltAmino Web nas portas 4318 e 4319. Confira quais servidores estão abertos.');
}
