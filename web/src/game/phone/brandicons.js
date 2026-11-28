// The app icons in their brands' own colours and simple marks, for the owner's private build
// (the "Brand logos" setting of data/logos.js: off, the phone keeps the plain line pictures of
// icons.js). Each is a small flat SVG drawn here: a tile background and a mark on it.

const S = (body) => `<svg viewBox="0 0 24 24" width="100%" height="100%">${body}</svg>`;

// [tile background (CSS), mark (SVG markup)]
export const BRAND_ICONS = {
    uber: ['#000', S('<text x="12" y="15.2" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="7.6" fill="#fff">Uber</text>')],
    ubereats: ['#000', S('<text x="12" y="11" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="6" fill="#fff">Uber</text><text x="12" y="18" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="6" fill="#06c167">Eats</text>')],
    instagram: ['radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285aeb 90%)',
        S('<rect x="5" y="5" width="14" height="14" rx="4.2" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="12" cy="12" r="3.3" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="16.2" cy="7.8" r="1" fill="#fff"/>')],
    radio: ['#121212', S('<circle cx="12" cy="12" r="8" fill="#1ed760"/><path d="M7.6 9.6c3-.9 6.4-.6 9 .9M8.1 12.3c2.5-.7 5.2-.4 7.3.8M8.6 14.8c2-.5 4-.3 5.7.6" fill="none" stroke="#121212" stroke-width="1.5" stroke-linecap="round"/>')],
    bank: ['#00d632', S('<text x="12" y="17" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="15" fill="#fff">$</text>')],
    zillow: ['#006aff', S('<path d="M12 4.5l7.5 5.6v1.6l-7.5-5.4-7.5 5.4v-1.6z" fill="#fff"/><path d="M7 12.5h8.8l-6 5.3H17v1.7H6.8v-.8l6.1-5.3H7z" fill="#fff"/>')],
    carvana: ['linear-gradient(160deg, #00aeef, #0074c8)', S('<path d="M17.6 8.2a6.3 6.3 0 1 0 0 7.6" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M15.2 10.6l3.8 1.4-3.8 1.4z" fill="#ffd200"/>')],
    findmy: ['linear-gradient(160deg, #5fe08a, #23b14d)', S('<circle cx="12" cy="12" r="7.4" fill="none" stroke="#fff" stroke-width="1.5"/><circle cx="12" cy="12" r="4.4" fill="none" stroke="#fff" stroke-width="1.5"/><circle cx="12" cy="12" r="1.6" fill="#fff"/>')],
    photos: ['#fff', S('<g transform="translate(12 12)">' + ['#f6a623', '#f8d330', '#9bd34a', '#43c6a0', '#3e9bf0', '#7b6ff0', '#d65fd0', '#f2584e']
        .map((c, i) => `<ellipse cx="0" cy="-4.2" rx="2.3" ry="4" fill="${c}" opacity="0.85" transform="rotate(${i * 45})"/>`).join('') + '</g>')],
    contacts: ['linear-gradient(160deg, #5fe08a, #1fb14b)', S('<path d="M8 5.5h2.2l1.2 3.1-1.6 1a7.8 7.8 0 0 0 4.6 4.6l1-1.6 3.1 1.2v2.2a1.6 1.6 0 0 1-1.7 1.6A12.6 12.6 0 0 1 6.4 7.2 1.6 1.6 0 0 1 8 5.5z" fill="#fff"/>')],
    messages: ['linear-gradient(160deg, #6be37c, #27b23d)', S('<path d="M12 5.5c4 0 7 2.6 7 5.8s-3 5.8-7 5.8c-.8 0-1.6-.1-2.4-.3L6 18.3l1-3c-1.3-1-2-2.4-2-4 0-3.2 3-5.8 7-5.8z" fill="#fff"/>')],
};

// The tile for an app, or null (no brand look for it).
export function brandIcon(id) { return BRAND_ICONS[id] || null; }
