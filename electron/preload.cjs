const { contextBridge, ipcRenderer } = require('electron');
const calls = ['boot', 'state', 'settings', 'make', 'pick', 'cancel', 'retry', 'remove', 'reveal', 'open-folder', 'key-set', 'key-clear', 'key-test', 'pack-start', 'pack-pause', 'pack-remove', 'base-pick', 'out-pick', 'engine-test', 'upload', 'save-face', 'add-character', 'remove-character', 'open-site', 'menu', 'licences', 'fullscreen', 'quit'];
contextBridge.exposeInMainWorld('vy', Object.fromEntries(calls.map((c) => [c.replace(/-(\w)/g, (_, x) => x.toUpperCase()), (x) => ipcRenderer.invoke(c, x)])));
contextBridge.exposeInMainWorld('vyOn', (name, fn) => { if (['changed', 'packs', 'theme', 'update'].includes(name)) ipcRenderer.on(name, (_e, d) => fn(d)); });
/* One-click updates: the window can only ask, start and switch. It never passes a web address or a file path. */
contextBridge.exposeInMainWorld('vyUpdate', { status: () => ipcRenderer.invoke('update-status'), check: () => ipcRenderer.invoke('update-check'), install: () => ipcRenderer.invoke('update-install'), setAuto: (on) => ipcRenderer.invoke('update-auto', on === true) });
