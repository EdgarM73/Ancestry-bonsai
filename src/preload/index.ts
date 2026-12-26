import { contextBridge, ipcRenderer } from 'electron'
import { createApi } from '../shared/api'

contextBridge.exposeInMainWorld('api', createApi((channel, ...args) => ipcRenderer.invoke(channel, ...args)))
