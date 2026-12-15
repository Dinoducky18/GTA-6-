// SBS - Sandbox Simulator, desktop edition: the bridge between the pages and the app.
// Runs sandboxed with context isolation: the pages get only the few calls below, never Node
// or Electron themselves. The main process checks which page is asking before it acts.
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const isLauncher = location.protocol === 'app:' && location.hostname === 'launcher';

if (isLauncher) {
    contextBridge.exposeInMainWorld('sbsLauncher', {
        info: () => ipcRenderer.invoke('sbs:launcher-info'),
        start: (edition, autoStart) => ipcRenderer.invoke('sbs:start', String(edition), !!autoStart),
        setAutoStart: (on) => ipcRenderer.invoke('sbs:set-auto-start', !!on),
        openExternal: (url) => ipcRenderer.invoke('sbs:open-external', String(url)),
        perf: () => ipcRenderer.invoke('sbs:perf-get'),
        setPerf: (key, value) => ipcRenderer.invoke('sbs:perf-set', String(key), !!value),
        resetCaches: () => ipcRenderer.invoke('sbs:reset-caches'),
        relaunch: () => ipcRenderer.invoke('sbs:relaunch'),
        // (round 26: "Build HD textures on this PC": on / paused / off, what is built, delete; desktop/hdtex.js)
        hdTex: {
            status: () => ipcRenderer.invoke('sbs:hdtex-status'),
            set: (mode) => ipcRenderer.invoke('sbs:hdtex-set', String(mode)),
            remove: () => ipcRenderer.invoke('sbs:hdtex-delete'),
        },
    });
} else if (location.protocol === 'app:') {
    // In the game: a way back to the launcher (also Ctrl+Shift+L) and to full screen (also F11).
    // (totalMemGB: the computer's memory, for the HD edition's automatic settings: the browser's own figure stops at 8 GB)
    let totalMemGB = 0;
    try { totalMemGB = Math.round(process.getSystemMemoryInfo().total / 1048576 * 10) / 10; } catch (e) { totalMemGB = 0; }
    contextBridge.exposeInMainWorld('sbsDesktop', {
        app: 'SBS - Sandbox Simulator',
        totalMemGB,
        backToLauncher: () => ipcRenderer.send('sbs:back-to-launcher'),
        toggleFullScreen: () => ipcRenderer.send('sbs:toggle-fullscreen'),
        // (round 22: the support report as a file. The app opens its own Save box; the answer is one word, never a path: desktop/report.js)
        saveReport: (text) => (typeof text === 'string' && text.length > 0 && text.length <= 262144 ? ipcRenderer.invoke('sbs:report-save', text) : Promise.resolve(typeof text === 'string' && text.length > 262144 ? 'too-big' : 'invalid')),
        // (round 22: saved games of the app's older editions, for the HD game. The main process answers the HD game's page only
        // and checks the edition, the slot and the city against its own lists: desktop/oldsaves.js)
        oldSaves: {
            list: () => ipcRenderer.invoke('sbs:old-saves-list'),
            get: (edition, slot, city) => ipcRenderer.invoke('sbs:old-saves-get', String(edition), String(slot), city === undefined || city === null ? 'miami' : String(city)),
        },
        // (round 20: the AI texture cache in the app data folder; the main process checks every call: desktop/aicache.js)
        aiCache: {
            list: (version) => ipcRenderer.invoke('sbs:ai-cache-list', String(version)),
            put: (version, name, bytes) => ipcRenderer.invoke('sbs:ai-cache-put', String(version), String(name), bytes instanceof Uint8Array ? bytes : new Uint8Array(0)),
            prune: (version, keep) => ipcRenderer.invoke('sbs:ai-cache-prune', String(version), Array.isArray(keep) ? keep.map(String) : []),
            clear: () => ipcRenderer.invoke('sbs:ai-cache-clear'),
            // (round 26: the launcher's choice for building them, and how far it is: desktop/hdtex.js)
            mode: () => ipcRenderer.invoke('sbs:hdtex-mode'),
            progress: (done, total, perMapSec) => ipcRenderer.invoke('sbs:hdtex-progress', Math.round(Number(done) || 0), Math.round(Number(total) || 0), Number(perMapSec) || 0),
        },
        // (round 22: the optional HD texture pack; no call takes a path or a name: the app opens the file dialog
        // itself and checks the chosen file: desktop/hdpack.js)
        // (round 31: the hardware monitor, read-only numbers or null where this PC does not give them: desktop/hwmon.js)
        hw: { read: () => ipcRenderer.invoke('sbs:hw-read') },
        hdPack: {
            status: () => ipcRenderer.invoke('sbs:hd-pack-status'),
            choose: () => ipcRenderer.invoke('sbs:hd-pack-choose'),
            verify: () => ipcRenderer.invoke('sbs:hd-pack-verify'),
            remove: () => ipcRenderer.invoke('sbs:hd-pack-remove'),
        },
        // (round 31: the four optional packs, found by the app next to the .exe or in its own folder. No call takes a path:
        // file() takes a pack kind and a name from that pack's own index; the app checks both and the file's SHA-256: desktop/packs.js)
        packs: {
            list: () => ipcRenderer.invoke('sbs:packs-list'),
            file: (kind, name) => ipcRenderer.invoke('sbs:packs-file', String(kind), String(name)),
            verify: () => ipcRenderer.invoke('sbs:packs-verify'),
            choose: () => ipcRenderer.invoke('sbs:packs-choose'),
            remove: (kind) => ipcRenderer.invoke('sbs:packs-remove', String(kind)),
        },
    });
}
