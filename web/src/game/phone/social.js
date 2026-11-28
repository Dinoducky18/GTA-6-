// Instagram and Photos (lettering only; our own icons).
//
// Photos: the gallery of the photographs taken with the Camera (phone.photos): look at one,
// download it, delete it, post it.
//
// Instagram: the player's own feed of the photographs posted from Photos or the Camera's
// gallery. Followers grow with fame (stunt jumps, missions done, postcards, the wanted level
// now, time played) and with every post; likes on a post come in over the next minutes of
// play and are worked out from its age when the app is opened (nothing runs while it is
// shut); townsfolk comment with lines of our own. Saved with the phone: followers and the
// last four posts (their small pictures, under 80 KB in all).

import { row, line, head, el, ICON } from './kit.js';

const HANDLES = ['harbourgull', 'cedarfork_kim', 'meridian.dave', 'brightwater_jo', 'palmrow_tess', 'ferryman88', 'nightbus_nia', 'pier.pete', 'saltyskates', 'dockside_ray', 'surfcheck_lu', 'old.lighthouse'];
const COMMENTS = ['this is so you', 'where is this?? need to go', 'the light in this', 'ok but the vibes', 'saw you downtown yesterday!', 'posting again already, legend', 'that car though', 'iconic', 'living your best life', 'framed it perfectly', 'teach me your ways', 'no filter needed', 'the sky out there tonight', 'this goes hard', 'meridian never looked better'];
const hash = (n) => { const x = Math.sin(n * 91.7 + 13.1) * 43758.5453; return x - Math.floor(x); };

// How famous the character is, as a number (a few hundred to a few thousand).
export function fame(game) {
    const pr = game.progress || {}, Mi = game.missions;
    let done = 0;
    try { done = Mi ? Mi.list().filter((m) => m.done).length : 0; } catch (e) { done = 0; }
    const wanted = game.police ? game.police.wanted : 0;
    return Math.round(40 * (pr.stunts || []).length + 150 * done + 12 * (pr.postcards || []).length + 90 * wanted + 3 * (game.playTime || 0) / 60);
}

export class Insta {
    constructor(game, phone) { this.game = game; this.phone = phone; this.reset(); }
    reset() { this.posts = []; this.boost = 0; this.seen = 0; }
    followers() { return 120 + fame(this.game) + this.boost; }
    // the likes a post has at its age (in seconds of play): a fast start, then slowly
    likes(p) {
        const age = Math.max(0, (this.game.playTime || 0) - p.at), top = Math.round(p.reach * (0.18 + 0.12 * hash(p.seed)));
        return Math.round(top * (1 - Math.exp(-age / 90)));
    }
    comments(p) {
        const age = Math.max(0, (this.game.playTime || 0) - p.at), n = Math.min(4, Math.floor(age / 25));
        const out = [];
        for (let i = 0; i < n; i++) out.push([HANDLES[Math.floor(hash(p.seed + i * 7) * HANDLES.length)], COMMENTS[Math.floor(hash(p.seed * 3 + i) * COMMENTS.length)]]);
        return out;
    }
    post(photo, caption) {
        const g = this.game, f = this.followers();
        const p = { img: photo.small || photo.big, big: photo.big, at: g.playTime || 0, reach: f, seed: Math.floor(((g.playTime || 0) * 17 + this.posts.length * 31) % 100000), cap: caption || '' };
        this.posts.unshift(p);
        if (this.posts.length > 12) this.posts.length = 12;
        this.boost += 5 + Math.round(f * 0.02);            // a post brings a few new followers
        this.posted = (this.posted || 0) + 1;
        return p;
    }
    serialize() {
        const out = { b: this.boost, p: [] };
        let size = 0;
        for (const p of this.posts) { const s = p.img || ''; if (out.p.length >= 4 || size + s.length > 80000) break; size += s.length; out.p.push({ i: s, at: +p.at.toFixed(1), r: p.reach, s: p.seed, c: String(p.cap || '').slice(0, 80) }); }
        return out;
    }
    load(d) {
        this.reset();
        if (!d || typeof d !== 'object') return;
        this.boost = Number.isFinite(d.b) ? Math.max(0, Math.min(1e6, d.b)) : 0;
        if (Array.isArray(d.p)) for (const q of d.p.slice(0, 4)) if (q && typeof q.i === 'string' && q.i.startsWith('data:image/')) this.posts.push({ img: q.i, big: q.i, at: Number.isFinite(q.at) ? q.at : 0, reach: Number.isFinite(q.r) ? q.r : 200, seed: Number.isFinite(q.s) ? q.s : 1, cap: String(q.c || '').slice(0, 80) });
    }
}

const k = (n) => (n >= 10000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}K` : n.toLocaleString('en-US'));

export function instagramApp(game, phone) {
    const I = phone.insta;
    const handle = () => { const R = game.roster; const nm = R ? R.cur.def.short || R.cur.name : 'you'; return `${String(nm).toLowerCase().replace(/[^a-z0-9]+/g, '')}.meridian`; };
    // choose a photograph to post
    const choose = () => phone.push('New post', (s) => {
        if (!phone.photos.length) { line(s, 'No photographs yet. Take one with the Camera first.'); row(s, { title: 'Open the Camera', icon: ICON.camera, pick: () => phone.openApp('camera') }); return null; }
        line(s, 'Choose a photograph to share.');
        phone.photos.forEach((p, i) => {
            const r = row(s, { title: `Photo ${i + 1}`, sub: 'Share it', pick: () => { I.post(p); game.ui.toast('Instagram: posted', { kind: 'good', key: 'insta', secs: 2.5 }); phone.back(); }, cls: 'ph-shot' });
            const img = el('img'); img.src = p.small; img.alt = ''; r.insertBefore(img, r.firstChild);
            r.dataset.photo = i;
        });
        return null;
    });
    const open = (s) => {
        const f = I.followers();
        const prof = el('div', 'ph-prof', null, s);
        const cell = (n, w) => { const d = el('div', null, null, prof); el('b', null, n, d); el('span', null, w, d); return d; };
        cell(String(I.posts.length), 'Posts');
        const fol = cell(k(f), 'Followers').firstChild;
        cell(String(48 + (fame(game) % 37)), 'Following');
        line(s, `@${handle()}: fame grows with stunts, missions and trouble. Post photos to reach more people.`);
        row(s, { title: 'New post', sub: 'Share a photo from the Camera', icon: ICON.camera, pick: choose }).dataset.act = 'post';
        if (!I.posts.length) line(s, 'Nothing posted yet.');
        const likeEls = [];
        for (const p of I.posts) {
            const c = el('div', 'ph-item ph-card ph-post', null, s);
            const who = el('div', 'who', null, c); el('i', null, null, who); el('span', null, handle(), who);
            const img = el('img', null, null, c); img.src = p.big || p.img; img.alt = 'A posted photograph';
            const lk = el('div', 'likes', `${k(I.likes(p))} likes`, c);
            likeEls.push([p, lk]);
            if (p.cap) el('div', 'cm', p.cap, c);
            for (const [h, t] of I.comments(p)) { const d = el('div', 'cm', null, c); el('b', null, h, d); d.appendChild(document.createTextNode(` ${t}`)); }
        }
        let n = 0;
        return { tick: () => { if (++n % 4) return; fol.textContent = k(I.followers()); for (const [p, e] of likeEls) { const t = `${k(I.likes(p))} likes`; if (e.textContent !== t) e.textContent = t; } } };
    };
    return { id: 'instagram', name: 'Instagram', icon: ICON.camera, open };
}

export function photosApp(game, phone) {
    const look = (p, n) => phone.push(`Photo ${n}`, (s) => {
        const img = el('img', 'ph-photo', null, s);
        img.src = p.big; img.alt = `Photo ${n}`;
        row(s, { title: 'Share to Instagram', sub: 'Post it to your feed', icon: ICON.camera, pick: () => { phone.insta.post(p); game.ui.toast('Instagram: posted', { kind: 'good', key: 'insta', secs: 2.5 }); phone.back(); } }).dataset.act = 'post';
        row(s, { title: 'Download', sub: 'Save it as a file', pick: () => {
            const a = document.createElement('a');
            a.href = p.big; a.download = `SBS-photo-${n}.jpg`;
            document.body.appendChild(a); a.click(); a.remove();
            phone.downloads = (phone.downloads || 0) + 1;
        } }).dataset.act = 'download';
        row(s, { title: 'Delete', sub: 'Remove it from the library', pick: () => { const i = phone.photos.indexOf(p); if (i >= 0) phone.photos.splice(i, 1); phone.back(); } }).dataset.act = 'delete';
        return null;
    });
    const open = (s) => {
        head(s, `Library (${phone.photos.length})`);
        if (!phone.photos.length) { line(s, 'No photographs yet. The Camera takes them.'); row(s, { title: 'Open the Camera', icon: ICON.camera, pick: () => phone.openApp('camera') }); return null; }
        phone.photos.forEach((p, i) => {
            const r = row(s, { title: `Photo ${i + 1}`, sub: i === 0 ? 'The newest' : '', pick: () => look(p, i + 1), cls: 'ph-shot' });
            const img = el('img'); img.src = p.small; img.alt = ''; r.insertBefore(img, r.firstChild);
        });
        return null;
    };
    return { id: 'photos', name: 'Photos', icon: ICON.camera, open };
}
