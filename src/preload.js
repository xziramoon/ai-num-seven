'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const call = (ch) => (a) => ipcRenderer.invoke(ch, a);
contextBridge.exposeInMainWorld('seven', { ...Object.fromEntries(['state', 'pull', 'copy', 'preview', 'send', 'save', 'test', 'check', 'remove', 'recount', 'friend', 'update', 'folder', 'log', 'north', 'steps', 'previewNorth', 'tryBig'].map((c) => [c, call(c)])), onState: (f) => { ipcRenderer.on('state', (e, s) => f(s)); } });
