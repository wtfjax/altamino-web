import { allowsAccount } from './policy.js';
import { createService } from './service.js';

const mode = import.meta.env.MODE === 'production' ? 'static' : import.meta.env.MODE;
const service = createService({ allowLogin: allowsAccount(mode, self.origin),
  onExpire: () => self.postMessage({bridge:"expired"}) });
self.onmessage = async ({ data }) => {
  if (!Number.isSafeInteger(data?.id)) return;
  try {
    self.postMessage({ id: data.id, ...await service.request(data) });
  } catch {
    self.postMessage({ id: data.id, status: 500, data: { error: 'Não foi possível processar os dados do AltAmino.' } });
  }
};
