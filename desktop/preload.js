const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('trongveo', {
  platform: 'desktop',
  call: async (m, ...a) => { const r = await ipcRenderer.invoke('gom', m, a); if (r.ok) return r.v; throw Object.assign(new Error(r.e), { code: r.code }); },
  on: f => ipcRenderer.on('gom', (_, n, d) => f(n, d)),
  pathOf: f => webUtils.getPathForFile(f),
});
