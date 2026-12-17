const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("srkNative", {
  request: (opt) => ipcRenderer.invoke("srk:request", opt),
  saveFile: (name, data) => ipcRenderer.invoke("srk:save", { name, data }),
});
