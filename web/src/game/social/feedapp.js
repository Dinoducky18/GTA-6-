// The phone's Feed app (added only when the phone has no Instagram app of its own: then
// that app reads game.social instead). The top shows fame (the level, followers, how far to
// the next) and "Post a photo" (one of the camera's photographs, with a caption); under it
// the posts, newest first: clips (Enter plays the replay), photos, the townsfolk's posts,
// LIVE streams and BREAKING news. Likes are written again twice a second while it shows.

import { row, line, head, el } from '../phone/kit.js';
import * as T from './text.js';

const CSS = `
.sf-fame{background:linear-gradient(135deg,rgba(0,171,235,.25),rgba(255,200,55,.18));border-radius:.6rem;padding:.5rem .6rem;margin-bottom:.4rem}
.sf-fame b{display:block;font-size:.95rem}
.sf-fame span{opacity:.85;font-size:.75rem}
.sf-fame i{display:block;height:.3rem;border-radius:.2rem;background:rgba(255,255,255,.2);margin-top:.35rem;overflow:hidden}
.sf-fame i u{display:block;height:100%;background:#ffc837}
.ph-row.sf-post .sf-pic{flex:none;width:2.4rem;height:4.2rem;border-radius:.3rem;object-fit:cover;display:block;background:#0b1530}
.ph-row.sf-post .sf-pic.wide{width:4.2rem;height:2.4rem}
.ph-row.sf-post .sf-ph{flex:none;width:2.4rem;height:4.2rem;border-radius:.3rem;display:flex;align-items:center;justify-content:center;font-size:1.1rem;background:linear-gradient(160deg,#051a53,#0a3a7a);color:#ffc837}
.ph-row.sf-post .ph-what>span{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sf-badge{display:inline-block;font-size:.6rem;font-weight:800;border-radius:.2rem;padding:0 .25rem;margin-left:.3rem;vertical-align:middle}
.sf-live{background:#e8283c;color:#fff}.sf-news{background:#ffc837;color:#051a53}.sf-clip{background:#00abeb;color:#051a53}.sf-mine{background:#9a4dff;color:#fff}
.sf-com{font-size:.75rem;line-height:1.35;margin:.15rem 0}.sf-com b{margin-right:.3rem}
`;
let styled = false;
const ICON = { clip: '▶', photo: '▣', town: '•', live: '●', news: '9', fan: '★', milestone: '★' };

export function feedApp(game, phone, S) {
    if (!styled && typeof document !== 'undefined') { styled = true; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }

    const badge = (p) => (p.kind === 'live' && p.live ? '<span class="sf-badge sf-live">LIVE</span>' : p.kind === 'news' ? '<span class="sf-badge sf-news">BREAKING</span>' : p.kind === 'clip' ? '<span class="sf-badge sf-clip">CLIP</span>' : p.mine ? '<span class="sf-badge sf-mine">YOU</span>' : '');
    const fameBox = (s) => {
        const L = S.fame, next = T.FAME_LEVELS[L + 1];
        const box = el('div', 'sf-fame', null, s);
        const b = el('b', null, `Fame: ${T.FAME_LEVELS[L].name}`, box);
        b.dataset.act = 'fame';
        el('span', null, `@${S.handle} · ${T.big(S.followers)} followers${next ? ` · ${T.big(next.followers - S.followers)} to "${next.name}"` : ''}`, box);
        const bar = el('i', null, null, box), u = el('u', null, null, bar);
        const lo = T.FAME_LEVELS[L].followers, hi = next ? next.followers : lo + 1;
        u.style.width = `${next ? Math.round(100 * (S.followers - lo) / (hi - lo)) : 100}%`;
        return box;
    };

    // one post as a row: its picture (or a mark of its kind), who, what, the likes
    const postRow = (s, p) => {
        const r = row(s, { title: `@${p.user}`, sub: p.text, right: `♥ ${T.big(p.likes)}`, cls: 'sf-post', pick: () => openPost(p) });
        r.tEl.innerHTML = `@${escHtml(p.user)}${badge(p)}`;
        if (p.pic) {
            const img = el('img', `sf-pic${p.kind === 'photo' ? ' wide' : ''}`, null, null);
            img.src = p.pic; img.alt = '';
            r.insertBefore(img, r.firstChild);
        } else {
            const ph = el('span', 'sf-ph', ICON[p.kind] || '•', null);
            r.insertBefore(ph, r.firstChild);
        }
        r.dataset.post = p.id;
        r._post = p;
        return r;
    };

    const openPost = (p) => {
        if (p.kind === 'clip' || (p.kind === 'news' && p.link)) {
            const target = p.kind === 'news' ? S.posts.find((x) => x.id === p.link) || p : p;
            if (target.kind === 'clip') { S.open(target); return; }
        }
        phone.push(`@${p.user}`, (s) => {
            if (p.pic) { const img = el('img', 'ph-photo', null, s); img.src = p.pic; img.alt = ''; }
            line(s, p.text, 'ph-text');
            line(s, `♥ ${T.big(p.likes)} · ${T.big(p.views || p.likes * 7)} views · ${p.ago ? p.ago() : ''}${p.place ? ` · ${p.place}` : ''}`);
            if (p.kind === 'live' && p.live) line(s, 'LIVE now: walk over to be on the stream.');
            head(s, 'Comments');
            for (const c of p.comments.slice(0, 10)) { const d = el('div', 'sf-com', null, s); el('b', null, c.user, d); d.appendChild(document.createTextNode(c.text)); }
            return null;
        });
    };

    // posting one of the camera's photographs, with a caption chosen from three
    const postPhoto = () => phone.push('Post a photo', (s) => {
        if (!phone.photos || !phone.photos.length) { line(s, 'No photographs yet: take one with the Camera app first.'); return null; }
        phone.photos.slice(0, 8).forEach((ph, i) => {
            const r = row(s, { title: `Photo ${i + 1}`, sub: 'Post it to the feed', cls: 'ph-shot', pick: () => caption(ph) });
            const img = el('img', null, null, null); img.src = ph.small; img.alt = '';
            r.insertBefore(img, r.firstChild);
            r.dataset.act = `photo${i}`;
        });
        return null;
    });
    const CAPS = ['Miami, you are beautiful ☀️', 'Just another day in {place}', 'No filter needed', 'Living my best life', 'Guess where I am 👀'];
    const caption = (ph) => phone.push('Caption', (s) => {
        const place = S.place();
        const opts = [...CAPS].sort(() => Math.random() - 0.5).slice(0, 3);
        for (const c of opts) {
            const text = T.fill(c, { place });
            row(s, { title: text, sub: 'Post with this caption', pick: () => {
                S.post({ text, pic: ph.small, kind: 'photo', ckind: 'any' });
                if (game.ui) game.ui.toast('Posted to your feed', { kind: 'good', key: 'social', secs: 2.5 });
                phone.back(); phone.back();
            } }).dataset.act = 'caption';
        }
        return null;
    });

    const open = (s) => {
        fameBox(s);
        row(s, { title: 'Post a photo', sub: 'From the camera’s gallery', icon: 'camera', pick: postPhoto }).dataset.act = 'post';
        head(s, 'Feed');
        if (!S.posts.length) line(s, 'Nothing yet. Do something people will want to film.');
        const rows = S.posts.slice(0, 30).map((p) => postRow(s, p));
        let n = S.posts.length, top = S.posts[0];
        return {
            tick: () => {
                // a new post at the top: the list again (the highlight stays where it was)
                if (S.posts.length !== n || S.posts[0] !== top) { n = S.posts.length; top = S.posts[0]; phone.render(); return; }
                for (const r of rows) { const t = `♥ ${T.big(r._post.likes)}`; if (r.rEl.textContent !== t) r.rEl.textContent = t; }
            },
        };
    };
    return { id: 'feed', name: 'Feed', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/><path d="M12 13.5s-3-1.9-3-3.9a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 2-3 3.9-3 3.9z"/></svg>', open, badge: () => 0 };
}
const escHtml = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
