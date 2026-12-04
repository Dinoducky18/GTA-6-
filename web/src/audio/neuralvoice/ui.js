// Neural voices: the Settings row (Sound). See audio/neuralvoice/index.js.
import { nvStatusWords } from './index.js';

// ui.js buildSettings: one row under the Voices volume (Full and HD editions; the Light and Mini editions have no
// neural voices).
export function nvSettingsRows(row, select) {
    if (typeof window === 'undefined' || !['full', 'hd', 'lite'].includes(window.__NH_EDITION)) return;
    row('Natural voices', select('neuralVoice', ['on', 'off'], ['On: a neural voice for each person, where its files are installed', 'Off: the device\'s own voices']),
        `People, the police and the missions speak with a small neural speech model that runs on this computer's processor (nothing is sent anywhere), each person with a voice of their own by sex, age and city. Its files come with the desktop app; without them, or when a line cannot be made in time, the device's own voices speak as before. Now: ${nvStatusWords()}.`);
}
