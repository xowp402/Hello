const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("myterminal", Object.freeze({
  getInfo: () => ipcRenderer.invoke("app:info"),
  getLaunchFile: () => ipcRenderer.invoke("app:launchFile"),
  minimizeWindow: () => ipcRenderer.invoke("window:minimize"),
  toggleMaximize: () => ipcRenderer.invoke("window:toggleMaximize"),
  closeWindow: () => ipcRenderer.invoke("window:close"),
  isMaximized: () => ipcRenderer.invoke("window:isMaximized"),
  onLaunchFile: callback => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on("app:launch-file", handler);
    return () => ipcRenderer.removeListener("app:launch-file", handler);
  },
  onWindowState: callback => { const handler = (_event, data) => callback(data); ipcRenderer.on("window:state", handler); return () => ipcRenderer.removeListener("window:state", handler); },
  detectTools: () => ipcRenderer.invoke("tools:detect"),
  chooseToolPath: payload => ipcRenderer.invoke("tools:choosePath", payload),
  openFile: () => ipcRenderer.invoke("file:open"),
  saveFile: payload => ipcRenderer.invoke("file:save", payload),
  runFile: payload => ipcRenderer.invoke("runner:run", payload),
  stopRun: payload => ipcRenderer.invoke("runner:stop", payload),
  openExternal: url => ipcRenderer.invoke("shell:openExternal", url),
  onRunnerData: callback => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on("runner:data", handler);
    return () => ipcRenderer.removeListener("runner:data", handler);
  }
}));
