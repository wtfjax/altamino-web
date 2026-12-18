/// <reference types="vite/client" />

declare module 'aa:worker' {
  const WorkerClient: new () => Worker;
  export default WorkerClient;
}

declare const __PORTABLE_ASSETS__: Record<string, string> | undefined;
