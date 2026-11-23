// Contacts: the other three characters, the services and whoever other pieces add
// (game.phone.addContact). Ringing a character plays a spoken line in their own voice
// (audio/speech.js, with a subtitle) and offers the way to where they are; ringing a
// service asks for it (services.js). The last calls are listed under the contacts.

import { PLAYERS } from '../missions/cast.js';
import { SERVICE_NAMES } from './services.js';
import { row, line, head, dist, clock, ICON } from './kit.js';

// What each of the four says on answering (their own words, then what they are doing).
const HELLO = {
    mara: ['Mara. If it has wheels I can be there in ten.', 'Still got the meter running in my head, so talk fast.', 'You again. Go on, where to?'],
    dez: ['Dez. Speak up, there is a crane over my head.', 'If it is heavy, I am your man. If it is paperwork, lose my number.', 'Dez here. Make it quick, the kettle is on.'],
    lena: ['Lena. I was in the middle of a breath. Go on.', 'One shot, one call. What is it?', 'I am listening. Do not waste the light.'],
    tomas: ['Tomas speaking. Is it locked? Then it is only a matter of time.', 'I am listening. Quietly, as always.', 'Ah. I wondered when you would ring.'],
};

export function contactsApp(game, phone) {
    const svc = phone.svc;
    // a line said aloud, with its subtitle (and a murmur where the device has no voice)
    const say = (c, text) => {
        const secs = Math.min(8, 2 + text.length * 0.06);
        game.ui.subtitle(text, secs, c.name);
        const sp = game.audio && game.audio.ok ? game.audio.speech : null;
        if (sp) sp.say(text, { kind: 'mission', who: PLAYERS[c.i] || c.def.id, female: !!(c.def.look && c.def.look.female), name: c.name });
        phone.said = text;
        return secs;
    };
    const ringChar = (c) => {
        let lost = null;
        try { lost = game.missions && game.missions.state.lost; } catch (e) { lost = null; }
        phone.ring(c.name, 4);
        if (lost && lost.includes(c.i)) { game.ui.subtitle('The number you have called is no longer in service.', 4, 'Tideline'); return; }
        const list = HELLO[c.def.id] || ['Yes?'];
        const a = c.away;
        const doing = !a ? '' : a.onWay ? ' I am on the road right now.' : a.doing ? ` I am ${a.doing}.` : '';
        phone.callT = say(c, `${list[(phone.calls.length + c.i) % list.length]}${doing}`);
    };
    const charScreen = (c) => phone.push(c.def.short, (s) => {
        line(s, c.def.story, 'ph-text');
        const a = c.away;
        if (a) line(s, a.onWay ? 'On the move.' : `Now: ${a.doing || 'about'}.`);
        row(s, { title: `Call ${c.def.short}`, sub: 'Hear how they are', icon: ICON.contacts, pick: () => ringChar(c) }).dataset.act = 'call';
        if (a) {
            const p = game.playerPos();
            row(s, { title: 'Set the waypoint', sub: `Where ${c.def.short} is, ${dist(Math.hypot(a.x - p.x, a.z - p.z))}`, icon: ICON.map, pick: () => { game.nav.setWaypoint(a.x, a.z, c.name); } }).dataset.act = 'way';
        }
        return null;
    });
    // a service answers: either it is coming (a toast says so) or it says why not
    const ask = (name, why, coming) => {
        phone.ring(name, 2.5);
        if (why) { game.ui.message(why, 3.5); if (game.audio) game.audio.beep(3); phone.refusedService = why; return; }
        phone.refusedService = null;
        game.ui.toast(coming, { kind: 'good', key: 'svc', secs: 4 });
        phone.hide();
    };
    const open = (s) => {
        const R = game.roster;
        if (R) for (const c of R.chars) {
            if (c.i === game.who) continue;
            row(s, { title: c.name, sub: c.away ? (c.away.onWay ? 'on the move' : c.away.doing) : 'about', icon: c.def.short.charAt(0), pick: () => charScreen(c) }).dataset.contact = c.def.id;
        }
        head(s, 'Services');
        row(s, { title: SERVICE_NAMES.CAB, sub: 'A taxi to where you are. Pay by the distance', icon: ICON.taxi, pick: () => ask(SERVICE_NAMES.CAB, svc.callCab(), `${SERVICE_NAMES.CAB}: a cab is coming to the kerb near you`) }).dataset.contact = 'cab';
        row(s, { title: SERVICE_NAMES.MECH, sub: 'Brings your own car to the nearest kerb: $90', icon: ICON.wrench, pick: () => ask(SERVICE_NAMES.MECH, svc.callMechanic(), `${SERVICE_NAMES.MECH}: your car will be at the kerb in a moment`) }).dataset.contact = 'mechanic';
        row(s, { title: SERVICE_NAMES.AMB, sub: 'Patches you up where you stand: $150', icon: ICON.cross, pick: () => ask(SERVICE_NAMES.AMB, svc.callAmbulance(), `${SERVICE_NAMES.AMB}: a crew is on its way`) }).dataset.contact = 'ambulance';
        if (phone.contacts.length) {
            head(s, 'Others');
            for (const c of phone.contacts) row(s, { title: c.name, sub: c.role || '', icon: c.name.charAt(0), pick: () => { phone.ring(c.name, 3); try { if (c.call) c.call(); } catch (e) { console.warn(e); } } }).dataset.contact = c.id;
        }
        if (phone.calls.length) {
            head(s, 'Recent calls');
            for (const c of phone.calls.slice(0, 8)) line(s, `${clock(c.hour)}  ${c.name}`);
        }
        return null;
    };
    return { id: 'contacts', name: 'Contacts', icon: ICON.contacts, open };
}
