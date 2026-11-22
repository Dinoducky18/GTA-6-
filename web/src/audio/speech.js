// Spoken lines: the townsfolk (greetings, bumped, shot at, a car taken), the police, the
// people who give missions and the story's characters, the radio's DJs. They speak with
// the browser's speech synthesis, and only with a voice that runs on the device
// (`localService`: nothing goes over the network; the page must work offline).
//
// - Each character has a voice of their own: one of the device's voices picked by their
//   name, with a pitch and a rate of their own (a woman's line prefers a voice whose name
//   says so where the device names them, and a higher pitch).
// - One line at a time. Lines wait in a short queue by priority (the story first, then
//   the police, then the townsfolk); a line that has waited too long for its moment is
//   dropped, a townsperson does not repeat himself, and each kind has a pause after it,
//   so they never overlap and never chatter. A story line cuts in over a lesser one.
// - Volume: the Voices volume setting times the sound volume; a line from someone far
//   off is quieter, and beyond 35 m it is not said at all.
// - Subtitles for the lines that matter (the police, and whatever asks for them; the
//   missions show their own).
// - No voice on the device (or speech switched off): the line is shown as a subtitle if
//   it matters, and a murmur of syllables at the pitch of the voice is heard from where
//   the speaker is (a buzz through vowel formants, one long-lived voice: no nodes are
//   made per line).
// - The speaking character acts: game.people.speak(ped, secs, mood) turns them to the
//   player, talks with their hands and head, and moves the mouth (game/people.js); the
//   missions do the same for their speakers (missions/missions.js say()).

// what the townsfolk and the police say (all written for this game)
export const LINES = {
    greet: {
        morning: ['Morning.', 'Good morning.', 'Early start, huh?', 'Morning. Coffee first, then talk.'],
        day: ['Afternoon.', 'Hey there.', 'Nice day for it.', 'How is it going?', 'Hot one today.'],
        evening: ['Evening.', 'Getting late, friend.', 'Have a good night.', 'Evening. Mind how you go.'],
    },
    bumped: ['Hey, watch it!', 'Excuse you!', 'Do you mind?', 'Look where you are going!', 'Ow! What is your problem?', 'Easy, pal!'],
    hit: ['Are you out of your mind?', 'You nearly killed me!', 'Learn to drive!', 'Somebody get his plate!', 'My leg! My leg!'],
    gunfire: ['He has a gun!', 'Run!', 'Get down, get down!', 'Somebody call the police!', 'No, no, no!', 'Go, go, go!'],
    hurt: ['I am hit!', 'Help me!', 'Ah, my arm!', 'Why would you do that?'],
    carjack: ['Hey! That is my car!', 'Stop! Thief!', 'Get out of my car!', 'Somebody stop him!', 'I just paid that off!'],
    police: ['Police! Stop right there!', 'Pull over, now!', 'Hands where I can see them!', 'Suspect is on the move!', 'Drop the weapon!', 'You are under arrest!', 'Requesting backup, suspect is armed!', 'Stay down!', 'Stop the vehicle!'],
    policeLost: ['Lost visual on the suspect.', 'All units, suspect is gone. Stand down.', 'We lost him. Back to patrol.'],
};

const KINDS = {
    //            priority, longest wait in the queue (s), pause after (s), subtitle
    story: { pri: 4, wait: 1e9, gap: 0.15, sub: false },
    mission: { pri: 3, wait: 1e9, gap: 0.15, sub: false },
    police: { pri: 2, wait: 2.5, gap: 3.5, sub: true },
    ped: { pri: 1, wait: 1.6, gap: 1.4, sub: false },
    greet: { pri: 0.5, wait: 1.2, gap: 5, sub: false },
    dj: { pri: 0.4, wait: 4, gap: 0.5, sub: false },
};
const MAX_QUEUE = 4;
const HEAR = 35;                   // metres: further away a line is not said
const FEMALE = /female|woman|zira|samantha|victoria|karen|moira|tessa|fiona|susan|hazel|libby|sonia|aria|jenny|catherine|serena|kate|allison|ava|joanna|salli|kimberly|amy|emma|natasha|clara/i;
const MALE = /\bmale|david|mark|daniel|alex\b|fred|george|ryan|guy|james|thomas|oliver|arthur|aaron|rishi|lee|tom\b|matthew|brian|eric|christopher/i;

const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

export class Speech {
    constructor(A) {
        this.A = A;
        this.q = [];
        this.talking = null;          // the line being said: { text, kind, who, end, ... }
        this.gapUntil = 0;
        this.kindUntil = {};          // kind -> no line of that kind before this time
        this.voices = [];
        this.recent = new Map();      // speaker -> time of their last line (no repeats)
        this.lastPick = {};           // list name -> last index (no line twice in a row)
        this.stats = { said: 0, spoken: 0, murmured: 0, dropped: 0, overlaps: 0, cut: 0 };
        this.clock = 0;               // seconds, the game's real time (frames), for queue waits
        this.synth = typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined' ? speechSynthesis : null;
        this.loadVoices();
        if (this.synth && this.synth.addEventListener) { try { this.synth.addEventListener('voiceschanged', () => this.loadVoices()); } catch (e) { /* old browser */ } }
        this.murmurVoice = null;
    }

    // The device's own English voices (the list arrives late in some browsers).
    loadVoices() {
        let list = [];
        try { list = this.synth ? this.synth.getVoices() || [] : []; } catch (e) { list = []; }
        this.voices = list.filter((v) => v.localService && /^en/i.test(v.lang));
        if (!this.voices.length) this.voices = list.filter((v) => v.localService);
    }
    hasVoice() { return !!(this.synth && this.voices.length); }

    // A character's voice: who is a name (a cast id, a player's name, 'cop', 'dj0' ...) or
    // a townsperson's number; female for a woman's voice.
    profile(who, female) {
        const key = String(who), h = hashStr(key), r = (k) => ((h >>> (k * 5)) & 1023) / 1023;
        const fem = female === undefined ? (h & 1) === 1 : !!female;
        let pool = this.voices;
        if (pool.length > 1) {
            const pref = pool.filter((v) => (fem ? FEMALE : MALE).test(v.name));
            if (pref.length) pool = pref;
        }
        const voice = pool.length ? pool[h % pool.length] : null;
        return {
            key, voice, female: fem,
            pitch: fem ? 1.08 + 0.32 * r(1) : 0.72 + 0.3 * r(1),
            rate: 0.92 + 0.2 * r(2),
            hz: fem ? 190 + 50 * r(3) : 105 + 35 * r(3),         // the murmur's pitch
        };
    }

    // A line from a list (no line twice in a row).
    pick(list, name) {
        if (!list || !list.length) return '';
        let i = Math.floor(Math.random() * list.length);
        if (list.length > 1 && i === this.lastPick[name]) i = (i + 1) % list.length;
        this.lastPick[name] = i;
        return list[i];
    }

    // Say a line. o: { kind: 'story' | 'mission' | 'police' | 'ped' | 'greet' | 'dj',
    // who, female, name (for the subtitle), at: {x, y, z} (where the speaker is, for the
    // volume and the murmur), sub (show a subtitle), onStart(), onEnd(), actor (game.people
    // speaks for it) }. Returns the queued line, or null when it was dropped.
    say(text, o = {}) {
        if (!text) return null;
        const kind = KINDS[o.kind] ? o.kind : 'ped', K = KINDS[kind];
        const line = { text, kind, pri: K.pri, who: o.who ?? kind, female: o.female, name: o.name || '', at: o.at || null, sub: o.sub ?? K.sub, onStart: o.onStart, onEnd: o.onEnd, actor: o.actor || null, mood: o.mood || null, pitch: o.pitch || 0, t: this.clock + (o.delay || 0), spoken: false };
        // the same townsperson does not speak again so soon
        if (kind === 'ped' || kind === 'greet') {
            const last = this.recent.get(line.who);
            if (last !== undefined && this.clock - last < 8) { this.stats.dropped++; return null; }
        }
        if (line.at && this.A.space && kind !== 'story' && kind !== 'mission') {
            const L = this.A.space.L;
            if (Math.hypot(line.at.x - L.x, line.at.z - L.z) > HEAR) { this.stats.dropped++; return null; }
        }
        // a story line cuts in over anything lesser
        if (this.talking && line.pri >= 3 && this.talking.pri < 3) this.stop('cut');
        // the queue: by priority, then in order; the least is let go when it is full
        const q = this.q;
        if (q.length >= MAX_QUEUE) {
            let worst = 0;
            for (let i = 1; i < q.length; i++) if (q[i].pri <= q[worst].pri) worst = i;
            if (q[worst].pri >= line.pri) { this.stats.dropped++; return null; }
            q.splice(worst, 1); this.stats.dropped++;
        }
        let at = q.length;
        while (at > 0 && q[at - 1].pri < line.pri) at--;
        q.splice(at, 0, line);
        return line;
    }

    // Is this line (or any, with no argument) still being said or waiting?
    busy(line) { return line ? this.talking === line || this.q.includes(line) : !!this.talking || this.q.length > 0; }

    // Stop what is being said (and, with all, everything waiting).
    stop(why = 'stop', all = false) {
        const cur = this.talking;
        if (cur) {
            this.talking = null;
            if (cur.spoken && this.synth) { try { this.synth.cancel(); } catch (e) { /* none */ } }
            if (cur.murmur) this.hush();
            if (why === 'cut') this.stats.cut++;
            this.finish(cur);
        }
        if (all) { for (const l of this.q) if (l.onEnd) l.onEnd(false); this.q.length = 0; }
    }
    finish(cur) {
        this.gapUntil = this.clock + KINDS[cur.kind].gap * 0.25 + 0.12;
        this.kindUntil[cur.kind] = this.clock + KINDS[cur.kind].gap;
        if (cur.onEnd) { try { cur.onEnd(true); } catch (e) { /* the caller's */ } }
    }

    // Every frame (the game's real time; paused: everything stops).
    update(dt, game) {
        // (wall-clock seconds: the queue's waits and the guards are real time, however slow the frames)
        const wall = typeof performance !== 'undefined' ? performance.now() / 1000 : 0;
        this.clock += this.wall ? Math.max(0, Math.min(1, wall - this.wall)) : dt;
        this.wall = wall;
        const now = this.clock;
        if (game && game.state === 'paused' && (this.talking || this.q.length)) { this.stop('pause', true); return; }
        const cur = this.talking;
        if (cur) {
            // the speech's own end, or the guard time (some browsers never say it has ended)
            if (cur.done || now > cur.guard) { this.talking = null; if (!cur.done && cur.spoken && this.synth) { try { this.synth.cancel(); } catch (e) { /* none */ } } if (cur.murmur) this.hush(); this.finish(cur); }
            else return;
        }
        // waited too long: dropped (the wait counts from the first frame that saw the line: a
        // frame that took seconds does not drop everything that was said meanwhile)
        for (let i = this.q.length - 1; i >= 0; i--) {
            const l = this.q[i];
            if (!l.seen) { l.seen = true; if (l.t < now) l.t = now; continue; }
            if (now - l.t > KINDS[l.kind].wait) { this.q.splice(i, 1); this.stats.dropped++; if (l.onEnd) l.onEnd(false); }
        }
        if (now < this.gapUntil || !this.q.length) return;
        // the first line whose kind may speak now
        let k = -1;
        for (let i = 0; i < this.q.length; i++) if (!(now < (this.kindUntil[this.q[i].kind] || 0)) && this.q[i].t <= now) { k = i; break; }
        if (k < 0) return;
        const line = this.q.splice(k, 1)[0];
        this.begin(line, game);
    }

    begin(line, game) {
        const A = this.A, s = A.settings || {};
        const p = line.prof || (line.prof = this.profile(line.who, line.female));
        if (line.pitch) p.pitch = Math.max(0.6, Math.min(1.6, line.pitch * (p.female ? 1.05 : 1.0)));
        const words = line.text.split(/\s+/).length;
        const est = 0.35 + words / (2.7 * p.rate) + (line.text.match(/[,.!?]/g) || []).length * 0.12;
        line.est = est;
        line.started = this.clock;
        line.guard = this.clock + est * 1.8 + 1.5;
        // how loud: the Voices volume, the sound volume, and how far away
        let near = 1;
        if (line.at && A.space) { const L = A.space.L, d = Math.hypot(line.at.x - L.x, line.at.z - L.z); near = d <= 4 ? 1 : Math.max(0, 4 / d - 0.08); }
        const chan = line.kind === 'dj' ? Math.min(1, (s.music ?? 0.5) * 1.6) : (s.voices ?? 0.9);       // (the DJ is the radio: the Music volume)
        const vol = Math.max(0, Math.min(1, (A.muted ? 0 : (s.volume ?? 0.8)) * chan * near * 1.15));
        line.vol = vol;
        if (this.talking) this.stats.overlaps++;
        this.talking = line;
        this.stats.said++;
        if (line.who !== undefined && (line.kind === 'ped' || line.kind === 'greet')) this.recent.set(line.who, this.clock);
        if (this.recent.size > 200) this.recent.clear();
        if (line.sub && game && game.ui && game.ui.subtitle) game.ui.subtitle(line.text, Math.max(2, est + 0.6), line.name);
        if (line.actor && game && game.people && game.people.speak) game.people.speak(line.actor, est + 0.3, line.mood || (line.kind === 'ped' ? 'angry' : 'talk'));
        if (line.onStart) { try { line.onStart(line); } catch (e) { /* the caller's */ } }
        if (vol <= 0.001) { line.guard = this.clock + est; return; }          // silent: the line still takes its time (and its subtitle)
        if (this.hasVoice() && p.voice && s.speech !== false) {
            try {
                const u = new SpeechSynthesisUtterance(line.text);
                u.voice = p.voice; u.lang = p.voice.lang; u.pitch = p.pitch; u.rate = p.rate; u.volume = vol;
                u.onend = u.onerror = () => { line.done = true; };
                line.spoken = true;
                this.stats.spoken++;
                this.synth.speak(u);
                return;
            } catch (e) { line.spoken = false; }
        }
        // no voice on the device: a murmur from where the speaker is
        this.murmur(line, p, words, vol);
        line.guard = this.clock + est;
    }

    // ---------------------------------------------------------------- the murmur
    // One long-lived voice: a buzz through three formant bands into a spatial emitter.
    makeMurmur() {
        const A = this.A, ctx = A.ctx;
        if (!ctx || !A.space) return null;
        const m = {};
        m.osc = ctx.createOscillator(); m.osc.type = 'sawtooth'; m.osc.frequency.value = 140;
        m.env = ctx.createGain(); m.env.gain.value = 0;
        m.out = ctx.createGain(); m.out.gain.value = 1;
        m.f = [0, 1, 2].map((i) => { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = [700, 1200, 2600][i]; f.Q.value = [6, 8, 9][i]; return f; });
        const g = [0.9, 0.6, 0.25];
        m.osc.connect(m.env);
        m.f.forEach((f, i) => { const k = ctx.createGain(); k.gain.value = g[i] * 3; m.env.connect(f).connect(k).connect(m.out); });
        m.osc.start();
        m.em = A.space.emitter('voice');
        m.out.connect(m.em.input);
        m.dry = ctx.createGain(); m.dry.gain.value = 0;
        m.out.connect(m.dry).connect(A.dry);
        return m;
    }
    murmur(line, p, words, vol) {
        const A = this.A;
        if (!A.ok || !A.ctx) return;
        const m = this.murmurVoice || (this.murmurVoice = this.makeMurmur());
        if (!m) return;
        this.stats.murmured++;
        line.murmur = true;
        const t0 = A.now() + 0.03, syl = Math.max(2, Math.round(words * 1.4)), each = Math.min(0.24, line.est / syl);
        const VOW = [[730, 1090, 2440], [530, 1840, 2480], [300, 2200, 3000], [570, 840, 2410], [440, 1020, 2240]];
        const fq = m.osc.frequency, g = m.env.gain;
        fq.cancelScheduledValues(t0); g.cancelScheduledValues(t0);
        for (let i = 0; i < syl; i++) {
            const t = t0 + i * each, v = VOW[(hashStr(line.text) + i * 7) % VOW.length];
            const up = i === syl - 1 && line.text.endsWith('?') ? 1.25 : 1;
            fq.setTargetAtTime(p.hz * (1 + 0.12 * Math.sin(i * 1.7)) * up, t, 0.03);
            for (let k = 0; k < 3; k++) m.f[k].frequency.setTargetAtTime(v[k] * (p.female ? 1.15 : 1), t, 0.02);
            g.setTargetAtTime(0.09 * vol, t, 0.012);
            g.setTargetAtTime(0.0, t + each * 0.7, 0.02);
        }
        g.setTargetAtTime(0, t0 + syl * each, 0.03);
        // from the speaker's place, or close by when there is none
        if (line.at) { m.em.set(line.at.x, (line.at.y || 0) + 1.6, line.at.z, 1.5); A.set(m.dry.gain, 0, 0.02); }
        else { m.em.off(); A.set(m.dry.gain, 0.8, 0.02); }
        this.murmurEnd = t0 + syl * each + 0.2;
    }
    hush() {
        const m = this.murmurVoice, A = this.A;
        if (!m) return;
        const now = A.now();
        m.env.gain.cancelScheduledValues(now); m.env.gain.setTargetAtTime(0, now, 0.02);
        m.em.off();
    }
}
