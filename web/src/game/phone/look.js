// The phone's look: a modern handset in one of two styles that the player picks (the phone's
// Settings app, or the game's settings, Interface): "iPhone" (lettered "iPhone 16 Pro": a camera
// pill at the top, icons with their names under them, a dock of four, large titles) or
// "Samsung Galaxy" (lettered "Galaxy S25": a punch-hole camera, One UI style headers that
// take the top third of the screen, a navigation bar). Real names as lettering only: the
// shapes, icons and wallpapers are our own simple drawings.
//
// Everything is HTML and CSS (the style sheet is added to the page once, at start-up): a
// rounded glass handset with thin bezels, a status bar (the game's time, the signal by where
// the player is, a battery that runs down with play), a lock screen with the clock and the
// wallpaper that slides away as the phone comes out, a home screen of rounded icons with a
// dock, app title bars, slide transitions between screens (CSS animations), and notification
// banners that drop from the top. Nothing of it runs while the phone is put away.
//
// The phone's settings are kept with the game's (ui.settings, localStorage): phoneLook
// ('iphone' | 'galaxy'), phoneWall (a wallpaper), phoneRing (a ringtone), phoneVol (0-1),
// phoneDark (true: dark screens).

import { box, merge } from '../../core/geom.js';

export const LOOKS = {
    iphone: { name: 'iPhone', model: 'iPhone 16 Pro', body: 0x8c8f94, glow: 0x9fd4ff, w: 0.074, h: 0.152, accent: '#0a84ff' },
    galaxy: { name: 'Samsung Galaxy', model: 'Galaxy S25', body: 0x1e2a44, glow: 0xa8c4ff, w: 0.071, h: 0.158, accent: '#3e91ff' },
};
// wallpapers: our own gradients and shapes
export const WALLS = {
    dusk: { name: 'Coastal dusk', css: 'radial-gradient(circle at 70% 30%, #ffd27a 0 7%, transparent 8%), linear-gradient(170deg, #ff9a6b 0%, #d9467e 42%, #3a1f6e 78%, #140f33 100%)' },
    ocean: { name: 'Deep water', css: 'radial-gradient(120% 60% at 20% 100%, #1fb6c9 0%, transparent 60%), radial-gradient(90% 50% at 90% 0%, #3c5bd8 0%, transparent 60%), linear-gradient(180deg, #0a1f4a, #04102a)' },
    aurora: { name: 'Northern lights', css: 'radial-gradient(70% 40% at 30% 30%, rgba(80,255,190,0.65), transparent 70%), radial-gradient(60% 40% at 75% 45%, rgba(150,90,255,0.6), transparent 70%), linear-gradient(180deg, #071a2a, #0d0b25)' },
    graphite: { name: 'Graphite', css: 'repeating-linear-gradient(135deg, rgba(255,255,255,0.035) 0 2px, transparent 2px 9px), linear-gradient(160deg, #3a3d45, #15161a)' },
    citrus: { name: 'Citrus', css: 'radial-gradient(circle at 25% 75%, #ffe36b 0 18%, transparent 19%), radial-gradient(circle at 80% 20%, #ff8a3d 0 22%, transparent 23%), linear-gradient(160deg, #ffb55c, #ff5f6d)' },
};
export const RINGS = {
    marimba: { name: 'Harbour marimba', notes: [[784, 0.09], [988, 0.09], [1175, 0.14]], wave: 'sine' },
    chirp: { name: 'Chirp', notes: [[1320, 0.05], [1760, 0.05], [1320, 0.05]], wave: 'triangle' },
    buzz: { name: 'Plain buzz', notes: [[155, 0.16], [155, 0.16]], wave: 'square' },
};

const CSS = `
#phone.ph2 { right: 1.1rem; bottom: 0.7rem; --ph-accent: #0a84ff; --ph-bg: #000; --ph-fg: #f5f5f7; --ph-dim: rgba(235,235,245,0.6); --ph-card: #1c1c1e; --ph-sep: rgba(84,84,88,0.55); --ph-head: #000; }
#phone.ph2.light { --ph-bg: #f2f2f7; --ph-fg: #111; --ph-dim: rgba(60,60,67,0.62); --ph-card: #fff; --ph-sep: rgba(60,60,67,0.2); --ph-head: #f2f2f7; }
#phone.ph2.look-galaxy { --ph-accent: #3e91ff; }
#phone.ph2.look-galaxy.light { --ph-bg: #f6f6f8; --ph-head: #f6f6f8; }
#phone.ph2 #ph-body { position: relative; width: 17.2rem; height: min(35.5rem, 90vh); padding: 0.42rem; border-radius: 2.65rem; border: 0; background: linear-gradient(145deg, #c9ccd1, #6e7278 40%, #9a9ea4 70%, #55585d); box-shadow: 0 1.2rem 2.6rem rgba(0,0,0,0.55), inset 0 0 0 0.08rem rgba(255,255,255,0.35); overflow: visible; }
#phone.ph2.look-galaxy #ph-body { width: 16.8rem; border-radius: 2.1rem; background: linear-gradient(145deg, #3a4866, #18213a 45%, #2b3756 75%, #0f1528); }
#phone.ph2 #ph-body::before { content: ''; position: absolute; right: -0.22rem; top: 7rem; width: 0.22rem; height: 3.2rem; border-radius: 0 0.2rem 0.2rem 0; background: inherit; filter: brightness(0.9); }
#phone.ph2 #ph-body::after { content: ''; position: absolute; left: -0.22rem; top: 5.8rem; width: 0.22rem; height: 2.2rem; border-radius: 0.2rem 0 0 0.2rem; background: inherit; filter: brightness(0.9); box-shadow: 0 2.8rem 0 0 #6e7278; }
#phone.ph2.look-galaxy #ph-body::after { box-shadow: none; }
#phone.ph2 #ph-glass { position: relative; height: 100%; display: flex; flex-direction: column; border-radius: 2.25rem; overflow: hidden; background: var(--ph-bg); color: var(--ph-fg); box-shadow: inset 0 0 0 0.18rem #000; }
#phone.ph2.look-galaxy #ph-glass { border-radius: 1.75rem; }
#phone.ph2 #ph-glass.home { background: var(--ph-wall); }
#phone.ph2 #ph-cam { position: absolute; left: 50%; top: 0.62rem; transform: translateX(-50%); width: 5.6rem; height: 1.45rem; border-radius: 1rem; background: #000; z-index: 9; box-shadow: inset 0.9rem 0 0 -0.55rem #111; }
#phone.ph2 #ph-cam::after { content: ''; position: absolute; right: 0.5rem; top: 0.42rem; width: 0.6rem; height: 0.6rem; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #34405e, #05070d 70%); }
#phone.ph2.look-galaxy #ph-cam { width: 0.85rem; height: 0.85rem; top: 0.72rem; border-radius: 50%; box-shadow: 0 0 0 0.12rem #0a0a0a; }
#phone.ph2.look-galaxy #ph-cam::after { right: 0.18rem; top: 0.18rem; width: 0.48rem; height: 0.48rem; }
#phone.ph2 #ph-bar { position: relative; z-index: 4; height: 2.55rem; padding: 0.95rem 1.55rem 0 1.75rem; gap: 0; font: 650 0.8rem/1 -apple-system, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif; color: var(--ph-fg); background: var(--ph-head); }
#phone.ph2.look-galaxy #ph-bar { padding: 0.75rem 1.1rem 0 1.25rem; height: 2.2rem; font: 500 0.74rem/1 Roboto, 'Segoe UI', sans-serif; }
#phone.ph2 #ph-glass.home #ph-bar, #phone.ph2 #ph-glass.home #ph-head { background: transparent; color: #fff; }
#phone.ph2 #ph-clock { color: inherit; min-width: 0; flex: 1; }
#phone.ph2 #ph-net { min-width: 0; height: 0.7rem; gap: 0.1rem; }
#phone.ph2 #ph-net i { width: 0.17rem; background: currentColor; }
#phone.ph2 #ph-net i.off { opacity: 0.3; }
#phone.ph2 #ph-batt { display: inline-flex; align-items: center; gap: 0.2rem; margin-left: 0.4rem; font-size: 0.68rem; }
#phone.ph2 #ph-batt b { position: relative; display: inline-block; width: 1.35rem; height: 0.66rem; border-radius: 0.2rem; border: 0.07rem solid currentColor; opacity: 0.95; }
#phone.ph2 #ph-batt b::after { content: ''; position: absolute; right: -0.18rem; top: 0.18rem; width: 0.1rem; height: 0.26rem; border-radius: 0 0.1rem 0.1rem 0; background: currentColor; }
#phone.ph2 #ph-batt b i { position: absolute; left: 0.08rem; top: 0.08rem; bottom: 0.08rem; border-radius: 0.1rem; background: currentColor; }
#phone.ph2 #ph-batt b.low i { background: #ff453a; }
#phone.ph2 #ph-head { position: relative; z-index: 3; background: var(--ph-head); padding: 0.25rem 1rem 0.35rem; }
#phone.ph2 #ph-head .back { display: block; min-height: 1rem; color: var(--ph-accent); font: 500 0.82rem -apple-system, 'Segoe UI', Roboto, sans-serif; cursor: pointer; pointer-events: auto; }
#phone.ph2 #ph-title { display: block; text-align: left; font: 750 1.55rem/1.15 -apple-system, 'SF Pro Display', 'Segoe UI', Roboto, sans-serif; letter-spacing: 0.01em; color: var(--ph-fg); }
#phone.ph2.look-galaxy #ph-head { padding: 2.2rem 1.2rem 0.9rem; }
#phone.ph2.look-galaxy #ph-head .back { position: absolute; left: 1rem; top: 0.3rem; font-size: 0; width: 1.6rem; height: 1.6rem; }
#phone.ph2.look-galaxy #ph-head .back::before { content: ''; position: absolute; left: 0.35rem; top: 0.45rem; width: 0.55rem; height: 0.55rem; border-left: 0.14rem solid var(--ph-fg); border-bottom: 0.14rem solid var(--ph-fg); transform: rotate(45deg); }
#phone.ph2.look-galaxy #ph-title { font: 400 1.9rem/1.1 Roboto, 'Segoe UI', sans-serif; text-align: left; }
#phone.ph2 #ph-glass.home #ph-head { display: none; }
#phone.ph2 #ph-screen { border-radius: 0; background: var(--ph-bg); color: var(--ph-fg); padding: 0.3rem 0.75rem 0.6rem; font: 400 0.84rem/1.3 -apple-system, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif; }
#phone.ph2 #ph-glass.home #ph-screen { background: transparent; display: flex; flex-direction: column; padding: 0.4rem 0.7rem 0.5rem; overflow: hidden; }
#phone.ph2 #ph-screen.ph-in { animation: ph-in 0.2s cubic-bezier(.2,.8,.2,1) both; }
#phone.ph2 #ph-screen.ph-back { animation: ph-back 0.2s cubic-bezier(.2,.8,.2,1) both; }
#phone.ph2 #ph-screen.ph-zoom { animation: ph-zoom 0.22s cubic-bezier(.2,.8,.2,1) both; }
@keyframes ph-in { from { transform: translateX(35%); opacity: 0.3; } to { transform: none; opacity: 1; } }
@keyframes ph-back { from { transform: translateX(-28%); opacity: 0.3; } to { transform: none; opacity: 1; } }
@keyframes ph-zoom { from { transform: scale(0.88); opacity: 0; } to { transform: none; opacity: 1; } }
#phone.ph2 #ph-keys { position: relative; background: var(--ph-bg); color: var(--ph-dim); padding: 0.15rem 0.4rem 0.75rem; font: 500 0.62rem -apple-system, 'Segoe UI', Roboto, sans-serif; }
#phone.ph2 #ph-glass.home #ph-keys { background: transparent; color: rgba(255,255,255,0.75); }
#phone.ph2 #ph-keys::after { content: ''; position: absolute; left: 50%; bottom: 0.3rem; transform: translateX(-50%); width: 5.4rem; height: 0.26rem; border-radius: 0.2rem; background: var(--ph-fg); opacity: 0.85; }
#phone.ph2.look-galaxy #ph-keys { padding-bottom: 1.45rem; }
#phone.ph2.look-galaxy #ph-keys::after { width: 8rem; height: 0.8rem; bottom: 0.35rem; border-radius: 0; opacity: 0.7; background: linear-gradient(90deg, transparent 0 0.6rem, currentColor 0.6rem 0.72rem, transparent 0.72rem 0.84rem, currentColor 0.84rem 0.96rem, transparent 0.96rem 1.08rem, currentColor 1.08rem 1.2rem, transparent 1.2rem) left/2rem 100% no-repeat, radial-gradient(circle, transparent 0.24rem, currentColor 0.25rem 0.33rem, transparent 0.34rem) center/1.2rem 100% no-repeat, linear-gradient(transparent, transparent); }
/* home screen */
#phone.ph2 .ph-grid { flex: 1; grid-template-columns: repeat(4, 1fr); gap: 0.85rem 0.3rem; align-content: start; padding: 0.7rem 0 0; }
#phone.ph2 .ph-tile { gap: 0.28rem; padding: 0; background: none; border: 0; border-radius: 0.6rem; }
#phone.ph2 .ph-appico { width: 3.05rem; height: 3.05rem; border-radius: 0.78rem; color: #fff; box-shadow: 0 0.12rem 0.35rem rgba(0,0,0,0.35), inset 0 0.05rem 0 rgba(255,255,255,0.25); }
#phone.ph2.look-galaxy .ph-appico { border-radius: 1.05rem; }
#phone.ph2 .ph-tile .ph-appico svg { width: 1.75rem; height: 1.75rem; }
#phone.ph2 .ph-tile .ph-appico.ph-brand svg { width: 2.75rem; height: 2.75rem; }
#phone.ph2 .ph-tile .ph-name { font: 500 0.62rem -apple-system, 'Segoe UI', Roboto, sans-serif; color: #fff; text-shadow: 0 0.05rem 0.2rem rgba(0,0,0,0.6); white-space: nowrap; max-width: 3.9rem; overflow: hidden; text-overflow: ellipsis; }
#phone.ph2 .ph-tile.sel { background: none; border: 0; }
#phone.ph2 .ph-tile.sel .ph-appico { box-shadow: 0 0 0 0.16rem #fff, 0 0 0 0.3rem var(--ph-accent); transform: scale(1.06); }
#phone.ph2 .ph-tile .ph-badge { top: -0.3rem; right: 0.15rem; background: #ff3b30; color: #fff; }
#phone.ph2 .ph-dots { display: flex; justify-content: center; gap: 0.35rem; margin: 0.3rem 0 0.45rem; }
#phone.ph2 .ph-dots i { width: 0.36rem; height: 0.36rem; border-radius: 50%; background: rgba(255,255,255,0.45); }
#phone.ph2 .ph-dots i:first-child { background: #fff; }
#phone.ph2 .ph-dock { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.3rem; padding: 0.6rem 0.5rem; border-radius: 1.6rem; background: rgba(255,255,255,0.22); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
#phone.ph2.look-galaxy .ph-dock { background: transparent; backdrop-filter: none; -webkit-backdrop-filter: none; padding: 0.4rem 0.3rem; }
#phone.ph2 .ph-dock .ph-name { display: none; }
#phone.ph2.look-galaxy .ph-search { margin: 0.2rem 0.2rem 0.4rem; padding: 0.5rem 0.9rem; border-radius: 1.2rem; background: rgba(255,255,255,0.85); color: #555; font: 400 0.72rem Roboto, 'Segoe UI', sans-serif; }
#phone.ph2 .ph-widget { margin: 0.5rem 0.2rem 0; padding: 0.55rem 0.8rem; border-radius: 1.1rem; background: rgba(255,255,255,0.2); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); color: #fff; display: flex; justify-content: space-between; align-items: center; font: 500 0.7rem -apple-system, 'Segoe UI', Roboto, sans-serif; }
#phone.ph2 .ph-widget b { font: 300 1.7rem -apple-system, 'Segoe UI', Roboto, sans-serif; }
#phone.ph2.look-galaxy .ph-widget { background: transparent; backdrop-filter: none; padding: 0.4rem 0.4rem 0; }
#phone.ph2.look-galaxy .ph-widget b { font: 200 2.3rem Roboto, 'Segoe UI', sans-serif; }
/* lists in the apps */
#phone.ph2 .ph-row { background: var(--ph-card); border: 0; border-radius: 0; margin: 0; padding: 0.55rem 0.7rem; box-shadow: inset 0 -0.05rem 0 var(--ph-sep); }
#phone.ph2 .ph-row:first-child, #phone.ph2 .ph-head + .ph-row, #phone.ph2 .ph-note + .ph-row, #phone.ph2 .ph-text + .ph-row, #phone.ph2 canvas + .ph-row, #phone.ph2 .ph-card + .ph-row { border-top-left-radius: 0.75rem; border-top-right-radius: 0.75rem; }
#phone.ph2 .ph-row:last-child, #phone.ph2 .ph-row:has(+ .ph-head), #phone.ph2 .ph-row:has(+ .ph-note), #phone.ph2 .ph-row:has(+ .ph-card), #phone.ph2 .ph-row:has(+ canvas), #phone.ph2 .ph-row:has(+ .ph-led), #phone.ph2 .ph-row:has(+ .ph-block) { border-bottom-left-radius: 0.75rem; border-bottom-right-radius: 0.75rem; box-shadow: none; margin-bottom: 0.4rem; }
#phone.ph2.look-galaxy .ph-row { padding: 0.7rem 0.85rem; }
#phone.ph2.look-galaxy .ph-row:first-child, #phone.ph2.look-galaxy .ph-head + .ph-row { border-top-left-radius: 1.2rem; border-top-right-radius: 1.2rem; }
#phone.ph2 .ph-row .ph-ico { background: var(--ph-accent); color: #fff; width: 1.85rem; height: 1.85rem; border-radius: 0.5rem; font: 700 0.85rem -apple-system, 'Segoe UI', Roboto, sans-serif; }
#phone.ph2.look-galaxy .ph-row .ph-ico { border-radius: 50%; }
#phone.ph2 .ph-what b { font-weight: 600; font-size: 0.84rem; color: var(--ph-fg); }
#phone.ph2 .ph-what span { color: var(--ph-dim); font-size: 0.72rem; }
#phone.ph2 .ph-right { color: var(--ph-dim); font-weight: 500; }
#phone.ph2 .ph-row.done .ph-right { color: #30d158; }
#phone.ph2 .ph-item.sel { background: var(--ph-card); box-shadow: inset 0 0 0 0.14rem var(--ph-accent); }
#phone.ph2 .ph-row.unread .ph-what b { color: var(--ph-fg); }
#phone.ph2 .ph-row.unread::before { background: var(--ph-accent); }
#phone.ph2 .ph-head { color: var(--ph-dim); font: 600 0.66rem -apple-system, 'Segoe UI', Roboto, sans-serif; letter-spacing: 0.06em; margin: 0.8rem 0.6rem 0.3rem; }
#phone.ph2 .ph-note { color: var(--ph-dim); }
#phone.ph2 .ph-text { background: var(--ph-card); color: var(--ph-fg); border-radius: 1rem 1rem 1rem 0.3rem; }
#phone.ph2 .ph-block, #phone.ph2 .ph-wx, #phone.ph2 .ph-card { background: var(--ph-card); border: 0; border-radius: 0.9rem; }
#phone.ph2 .ph-kv b { color: var(--ph-fg); } #phone.ph2 .ph-kv span { color: var(--ph-dim); }
#phone.ph2 .ph-balance b { color: var(--ph-fg); font: 700 2rem -apple-system, 'Segoe UI', Roboto, sans-serif; }
#phone.ph2 .ph-led { border-color: var(--ph-sep); }
#phone.ph2 .ph-led.in b { color: #30d158; }
#phone.ph2 button { color: var(--ph-accent); }
#phone.ph2 a.ph-row { text-decoration: none; color: var(--ph-accent); font-weight: 600; }
#phone.ph2 a.ph-row .ph-what { color: var(--ph-accent); }
/* lock screen and banners */
#phone.ph2 #ph-lock { position: absolute; inset: 0; z-index: 6; display: flex; flex-direction: column; align-items: center; padding-top: 3.4rem; background: var(--ph-wall); color: #fff; pointer-events: none; border-radius: inherit; }
#phone.ph2 #ph-lock .d { font: 600 0.85rem -apple-system, 'Segoe UI', Roboto, sans-serif; opacity: 0.9; }
#phone.ph2 #ph-lock .t { font: 700 4.2rem/1 -apple-system, 'SF Pro Display', 'Segoe UI', Roboto, sans-serif; letter-spacing: -0.02em; text-shadow: 0 0.1rem 0.6rem rgba(0,0,0,0.25); }
#phone.ph2.look-galaxy #ph-lock { align-items: flex-start; padding: 4rem 1.4rem 0; }
#phone.ph2.look-galaxy #ph-lock .t { font: 200 4.4rem/1 Roboto, 'Segoe UI', sans-serif; order: -1; }
#phone.ph2 #ph-lock .u { position: absolute; bottom: 2.4rem; font: 500 0.7rem -apple-system, 'Segoe UI', Roboto, sans-serif; opacity: 0.85; }
#phone.ph2 #ph-lock.go { animation: ph-unlock 0.3s cubic-bezier(.5,0,.8,.4) 0.42s both; }
#phone.ph2 #ph-lock.gone { display: none; }
@keyframes ph-unlock { from { transform: none; opacity: 1; } to { transform: translateY(-105%); opacity: 0.4; } }
#phone.ph2 #ph-banner { position: absolute; left: 0.45rem; right: 0.45rem; top: 2.35rem; z-index: 7; display: none; gap: 0.5rem; align-items: center; padding: 0.55rem 0.7rem; border-radius: 1.1rem; background: rgba(40,40,46,0.92); color: #fff; font: 400 0.72rem/1.25 -apple-system, 'Segoe UI', Roboto, sans-serif; box-shadow: 0 0.4rem 1rem rgba(0,0,0,0.4); pointer-events: none; }
#phone.ph2.light #ph-banner { background: rgba(250,250,252,0.96); color: #111; }
#phone.ph2 #ph-banner.go { display: flex; animation: ph-banner 3.4s ease both; }
#phone.ph2 #ph-banner .ph-appico { width: 1.7rem; height: 1.7rem; border-radius: 0.45rem; flex: none; }
#phone.ph2 #ph-banner .ph-appico svg { width: 1.05rem; height: 1.05rem; }
#phone.ph2 #ph-banner b { display: block; font-weight: 650; }
#phone.ph2 #ph-banner span { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
@keyframes ph-banner { 0% { transform: translateY(-140%); } 9% { transform: none; } 88% { transform: none; opacity: 1; } 100% { transform: translateY(-140%); opacity: 0; } }
/* app screens' own parts */
#phone.ph2 .ph-map { display: block; width: 100%; aspect-ratio: 1 / 0.82; border-radius: 0.8rem; margin: 0.1rem 0 0.5rem; background: #0e2a3a; }
#phone.ph2 .ph-card { padding: 0.6rem 0.75rem; margin-bottom: 0.5rem; }
#phone.ph2 .ph-big { font: 700 1.25rem -apple-system, 'Segoe UI', Roboto, sans-serif; color: var(--ph-fg); }
#phone.ph2 .ph-player { text-align: center; padding: 0.4rem 0.2rem 0.6rem; }
#phone.ph2 .ph-art { width: 9.5rem; height: 9.5rem; margin: 0.2rem auto 0.7rem; border-radius: 0.6rem; display: flex; align-items: center; justify-content: center; color: rgba(255,255,255,0.9); box-shadow: 0 0.5rem 1.2rem rgba(0,0,0,0.35); }
#phone.ph2 .ph-art svg { width: 3.4rem; height: 3.4rem; }
#phone.ph2 .ph-bar2 { height: 0.25rem; border-radius: 0.2rem; background: var(--ph-sep); margin: 0.6rem 0.2rem 0.2rem; overflow: hidden; }
#phone.ph2 .ph-bar2 i { display: block; height: 100%; background: var(--ph-fg); border-radius: inherit; }
#phone.ph2 .ph-ctl { display: flex; justify-content: center; gap: 0.5rem; margin: 0.4rem 0; }
#phone.ph2 .ph-ctl .ph-item { min-width: 2.6rem; height: 2.6rem; border-radius: 1.3rem; display: flex; align-items: center; justify-content: center; background: var(--ph-card); color: var(--ph-fg); font: 700 0.75rem -apple-system, 'Segoe UI', Roboto, sans-serif; padding: 0 0.6rem; cursor: pointer; }
#phone.ph2 .ph-ctl .ph-item.on { color: #30d158; }
#phone.ph2 .ph-ctl .ph-item.big { min-width: 3.2rem; height: 3.2rem; border-radius: 1.6rem; background: var(--ph-fg); color: var(--ph-bg); }
#phone.ph2 .ph-ctl svg { width: 1.2rem; height: 1.2rem; }
#phone.ph2 .ph-post img { width: 100%; display: block; border-radius: 0.5rem; }
#phone.ph2 .ph-post { padding: 0.5rem; margin-bottom: 0.6rem; }
#phone.ph2 .ph-post .who { display: flex; align-items: center; gap: 0.4rem; font-weight: 650; margin-bottom: 0.35rem; }
#phone.ph2 .ph-post .who i { width: 1.4rem; height: 1.4rem; border-radius: 50%; background: linear-gradient(160deg, #8f6bff, #d1428d); display: inline-block; }
#phone.ph2 .ph-post .likes { font-weight: 650; margin-top: 0.35rem; }
#phone.ph2 .ph-post .cm { color: var(--ph-dim); font-size: 0.74rem; }
#phone.ph2 .ph-post .cm b { color: var(--ph-fg); }
#phone.ph2 .ph-prof { display: flex; justify-content: space-around; text-align: center; margin: 0.2rem 0 0.6rem; }
#phone.ph2 .ph-prof b { display: block; font-size: 1rem; color: var(--ph-fg); }
#phone.ph2 .ph-prof span { font-size: 0.68rem; color: var(--ph-dim); }
#phone.ph2 .ph-wallpick { display: flex; gap: 0.35rem; }
#phone.ph2 .ph-swatch { flex: 1; height: 3.2rem; border-radius: 0.6rem; border: 0.12rem solid transparent; cursor: pointer; }
#phone.ph2 .ph-swatch.on { border-color: var(--ph-accent); }
#phone.ph2 .ph-clockbig { text-align: center; font: 200 3rem -apple-system, 'Segoe UI', Roboto, sans-serif; color: var(--ph-fg); margin: 0.4rem 0 0.6rem; }
`;

let styled = false;
function addStyle() {
    if (styled || typeof document === 'undefined') return;
    styled = true;
    const st = document.createElement('style');
    st.id = 'phone-look';
    st.textContent = CSS;
    document.head.appendChild(st);
}
const mk = (tag, id, cls, parent, before) => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; if (parent) parent.insertBefore(e, before || null); return e; };

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export class Look {
    constructor(phone) {
        this.phone = phone;
        const g = phone.game, s = g.settings || {};
        if (!LOOKS[s.phoneLook]) s.phoneLook = 'iphone';
        if (!WALLS[s.phoneWall]) s.phoneWall = 'dusk';
        if (!RINGS[s.phoneRing]) s.phoneRing = 'marimba';
        if (!(s.phoneVol >= 0 && s.phoneVol <= 1)) s.phoneVol = 0.8;
        if (typeof s.phoneDark !== 'boolean') s.phoneDark = true;
        addStyle();
        this.build();
        this.apply();
        // the game's settings: Interface, the phone's look (the same as its own Settings app)
        if (g.ui && g.ui.addSettings) {
            g.ui.addSettings(({ section, row, select }) => {
                section('Interface');
                row('Phone', select('phoneLook', Object.keys(LOOKS), Object.values(LOOKS).map((l) => `${l.name} (${l.model})`)), 'The handset T takes out: also in the phone\'s own Settings app, with its wallpaper, ringtone and dark mode.');
            });
            const prev = g.ui.onSettingsChanged;
            g.ui.onSettingsChanged = (key) => { if (prev) prev(key); if (String(key).startsWith('phone')) this.apply(); };
        }
    }
    get settings() { return this.phone.game.settings || {}; }
    get id() { return LOOKS[this.settings.phoneLook] ? this.settings.phoneLook : 'iphone'; }
    get def() { return LOOKS[this.id]; }

    // The handset's parts round the elements phone.js already has (its ids stay as they were).
    build() {
        const e = this.phone.e, body = e.body;
        if (!body || this.glass) return;
        e.root.classList.add('ph2');
        const glass = this.glass = mk('div', 'ph-glass', null, body);
        for (const c of [e.bar, e.screen, e.keys]) if (c) glass.appendChild(c);
        mk('div', 'ph-cam', null, body);
        // the status bar: the clock, (the title moves to the app's header), the signal, the battery
        const bar = e.bar;
        const batt = this.batt = mk('span', 'ph-batt', null, bar);
        this.battPct = mk('span', null, null, batt); this.battBox = mk('b', null, null, batt); this.battFill = mk('i', null, null, this.battBox);
        const head = this.head = mk('div', 'ph-head', null, glass, e.screen);
        this.backEl = mk('span', null, 'back', head);
        head.appendChild(e.title);
        this.backEl.addEventListener('click', () => { if (this.phone.isOpen) { this.phone.sound(); this.phone.back(); } });
        const lock = this.lock = mk('div', 'ph-lock', 'gone', glass);
        this.lockDate = mk('div', null, 'd', lock); this.lockTime = mk('div', null, 't', lock); mk('div', null, 'u', lock).textContent = 'Unlocked';
        this.banner = mk('div', 'ph-banner', null, glass);
        lock.addEventListener('animationend', () => { lock.classList.remove('go'); lock.classList.add('gone'); });
        this.banner.addEventListener('animationend', () => this.banner.classList.remove('go'));
    }
    apply() {
        const e = this.phone.e, s = this.settings, id = this.id;
        if (!e.root) return;
        e.root.classList.toggle('look-iphone', id === 'iphone');
        e.root.classList.toggle('look-galaxy', id === 'galaxy');
        e.root.classList.toggle('light', s.phoneDark === false);
        e.root.style.setProperty('--ph-wall', (WALLS[s.phoneWall] || WALLS.dusk).css);
        e.root.dataset.look = id;
        this.mesh();
        if (this.phone.isOpen) this.phone.render();
    }
    // the handset in the character's hand: the look's shape and colour (one small mesh; its geometry swapped)
    mesh() {
        const m = this.phone.mesh;
        if (!m) return;
        const L = this.def, key = this.id;
        if (m.userData.look === key) return;
        const body = [0, 0.7, 0.1, 0], glow = [0, 0.4, 0, 1];
        const parts = [
            box(L.w, L.h, 0.0125, L.body, 0, 0.06, 0.05, body),
            box(L.w - 0.006, L.h - 0.008, 0.003, L.glow, 0, 0.0605, 0.0575, glow),
        ];
        // the cameras on the back: a square bump (iPhone) or three lenses in a row (Galaxy)
        if (key === 'iphone') parts.push(box(0.03, 0.03, 0.004, 0x5d6066, -0.016, 0.06 + L.h / 2 - 0.022, 0.0425, body));
        else for (let k = 0; k < 3; k++) parts.push(box(0.011, 0.011, 0.003, 0x0b0e16, -0.022, 0.06 + L.h / 2 - 0.016 - k * 0.015, 0.0428, body));
        const old = m.geometry;
        m.geometry = merge(parts);
        m.userData.look = key;
        if (old && old !== m.geometry) old.dispose();
    }

    // ------------------------------------------------------------------ while the phone shows
    // The phone came out: the lock screen shows the time and slides away.
    shown() {
        const g = this.phone.game, l = this.lock;
        this.status(true);
        this.lockTime.textContent = this.phone.e.clock.textContent;
        const day = Math.floor((g.hour || 0) / 24) + Math.floor((g.playTime || 0) / Math.max(60, (g.settings.dayMinutes || 24) * 60));
        this.lockDate.textContent = `${DAYS[(5 + day) % 7]} ${27 + (day % 3)} ${MONTHS[10]}`;
        l.classList.remove('gone', 'go'); void l.offsetWidth; l.classList.add('go');
    }
    hidden() { this.lock.classList.remove('go'); this.lock.classList.add('gone'); this.banner.classList.remove('go'); }
    // The status bar (twice a second while the phone shows): the signal by where the player is, the battery by play time.
    status(force) {
        const g = this.phone.game;
        let bars = 4;
        try { const p = g.playerPos(); const d = Math.hypot(p.x, p.z); bars = d < 900 ? 4 : d < 1800 ? 3 : d < 2600 ? 2 : 1; } catch (e) { bars = 4; }
        const pct = Math.max(5, Math.round(100 - ((g.playTime || 0) / 90) % 95));
        if (!force && bars === this.bars && pct === this.pct) return;
        this.bars = bars; this.pct = pct;
        const net = this.phone.e.root.querySelectorAll('#ph-net i');
        net.forEach((n, i) => n.classList.toggle('off', i >= bars));
        this.battFill.style.width = `${Math.max(0.08, pct / 100) * 1.08}rem`;
        this.battBox.classList.toggle('low', pct <= 20);
        this.battPct.textContent = this.id === 'galaxy' ? `${pct}%` : '';
    }
    // What render() sets for a screen: home or an app, the header, the slide.
    screen(depth, title, dir) {
        const e = this.phone.e;
        this.glass.classList.toggle('home', depth <= 1);
        this.backEl.textContent = depth > 2 ? '‹ Back' : depth === 2 ? (this.id === 'iphone' ? '‹ Home' : 'Back') : '';
        e.title.textContent = title;
        const sc = e.screen;
        sc.classList.remove('ph-in', 'ph-back', 'ph-zoom');
        if (dir) { void sc.offsetWidth; sc.classList.add(dir > 0 ? (depth === 2 ? 'ph-zoom' : 'ph-in') : 'ph-back'); }
    }
    // A notification banner from the top while the phone is out (the HUD's toast while it is away).
    notify(from, text, appId) {
        const b = this.banner;
        b.textContent = '';
        const meta = this.phone.apps.find((a) => a.id === (appId || 'messages'));
        if (meta && this.phone.iconOf) b.appendChild(this.phone.iconOf(meta));
        const w = mk('div', null, null, b);
        mk('b', null, null, w).textContent = from;
        mk('span', null, null, w).textContent = text;
        b.classList.remove('go'); void b.offsetWidth; b.classList.add('go');
        this.banners = (this.banners || 0) + 1;
    }
    // The ringtone (a message, an alarm): a few tones at the phone's own volume.
    ring() {
        const A = this.phone.game.audio, R = RINGS[this.settings.phoneRing] || RINGS.marimba, vol = this.settings.phoneVol ?? 0.8;
        if (!A || !A.ok || !A.tone || vol <= 0) return;
        // (round 18: the gain and the length were the wrong way round, and the notes' times were
        // relative where tone() wants the audio clock: every note after the first started in the
        // past, all at once, a blip instead of a tune)
        let at = A.now() + 0.02;
        for (const [f, d] of R.notes) { A.tone(f, 0.13 * vol, d, R.wave, 0, null, at); at += d + 0.03; }
    }
}
