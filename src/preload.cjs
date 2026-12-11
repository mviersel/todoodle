const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('todoodle', {
  platform: process.platform,
  load: () => ipcRenderer.invoke('tasks:load'),
  save: (tasks) => ipcRenderer.invoke('tasks:save', tasks),
  getSortMode: () => ipcRenderer.invoke('sort:get'),
  setSortMode: (mode) => ipcRenderer.invoke('sort:set', mode),
  getAppearance: () => ipcRenderer.invoke('appearance:get'),
  setAppearance: (appearance) => ipcRenderer.invoke('appearance:set', appearance),
});
