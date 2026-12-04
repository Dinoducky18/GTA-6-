// AI texture enhancement: the small progress line ("Enhancing textures with AI: 37 %", bottom right, never in the
// way, gone when done) and the Settings rows (On / Off, Re-run). See aiupscale/index.js.
import { AI, GOV, aiProgress, aiDeviceWords, aiStop, aiRerun, aiStatusLine } from './index.js';

let el = null, timer = 0, doneAt = 0;
const settings = () => (typeof window !== 'undefined' && window.__NH && window.__NH.settings) || {};
function note() {
    if (!AI.engine) return 'starting';
    if (AI.npu) return 'on the NPU';
    if (AI.engine === 'none') return 'no AI engine on this computer: plain sharpening';
    return `using ${aiDeviceWords()}: this computer has no NPU the game can use, so it takes longer`;
}
export function aiIndicator() {
    if (typeof document === 'undefined' || el) return;
    el = document.createElement('div');
    el.id = 'aitex';
    el.setAttribute('role', 'status');
    el.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:40;pointer-events:none;font:12px/1.35 system-ui,sans-serif;color:#e8f4ff;background:rgba(5,26,83,.72);border:1px solid rgba(0,171,235,.55);border-radius:8px;padding:6px 10px;max-width:300px;display:none';
    document.body.appendChild(el);
    timer = setInterval(update, 500);
}
function update() {
    // (Settings: Off stops the work at once)
    if (settings().aiTex === 'off' && (AI.state === 'running' || AI.state === 'starting')) aiStop();
    const st = AI.state;
    let html = '';
    if (st === 'running' || st === 'starting') {
        // (round 22: how far it is, on what, and whether it is working or waiting, and for what)
        html = `<b>Enhancing textures with AI: ${Math.floor(aiProgress() * 100)} %</b> <span style="opacity:.8">(${AI.done - AI.failed} of ${AI.total})</span><br><span style="opacity:.8">${note()}</span><br><span style="opacity:.8">${GOV.words()}</span>`;
    } else if (st === 'done' || st === 'done with errors') {
        if (!doneAt) doneAt = performance.now();
        if (AI.startedAt && performance.now() - doneAt < 5000) html = `<b>AI textures ready</b>${AI.failed ? ` <span style="opacity:.8">(${AI.failed} could not be made)</span>` : ''}`;
    }
    const hidden = !html || (window.__NH && window.__NH.photoMode);
    el.style.display = hidden ? 'none' : 'block';
    if (!hidden && el.innerHTML !== html) el.innerHTML = html;
    if ((st === 'done' || st === 'done with errors' || st === 'stopped') && doneAt && performance.now() - doneAt > 6000) { clearInterval(timer); timer = 0; el.style.display = 'none'; }
}
// ui.js buildSettings: two rows in Picture (Full and HD editions only).
export function aiSettingsRows(row, select, button) {
    if (typeof window === 'undefined' || !['full', 'hd'].includes(window.__NH_EDITION)) return;
    const status = aiStatusLine();
    row('AI texture enhancement', select('aiTex', ['on', 'off'], ['On: surfaces made 2x sharper once on this computer', 'Off']),
        `A small neural network makes the photographed surfaces twice as sharp (2048 px instead of 1024 px) once, and keeps the results for later starts. It works only while the game is on the title screen or paused, or while you stand or walk and the frames have time to spare: never while you drive or run, and never more than 4 milliseconds of a frame, so it cannot make the game stutter. The box in the corner says how far it is and whether it is working or waiting. It uses the NPU where there is one, else the graphics card (slower), else the processor. Needs High or above. Now: ${status}.`);
    row('AI textures: make again', button('Re-run', async (b) => { b.disabled = true; const now = await aiRerun(); b.textContent = now ? 'Running…' : 'At the next start'; }, 'btn small'),
        'Throws the kept AI textures away and makes them again (after a change of graphics card or driver, or if something looks wrong).');
}
