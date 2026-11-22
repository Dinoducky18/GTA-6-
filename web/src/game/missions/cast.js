// The people of the missions: who gives the jobs, who the jobs are about, and the
// specialists a heist crew can hire. All of them are invented for this game; each wears
// the face and build of one of the hundred people of the roster (humanroster.js ROSTER,
// by id), so they are drawn like everyone else and cost nothing new.

export const CAST = {
    odile: { name: 'Odile Fairweather', roster: 'office_04', role: 'runs a laundrette in the Old Quarter and plans the bigger jobs', color: '#ff3d9a' },
    bram: { name: 'Bram Kettering', roster: 'mechanic_02', role: 'buys cars nobody will miss, for a chop shop out by the works', color: '#9aa3ad' },
    ines: { name: 'Ines Achterberg', roster: 'builder_01', role: 'dock union steward who knows which containers are not on the manifest', color: '#ffb347' },
    sunny: { name: 'Sunny Okonkwo-Lau', roster: 'biker_01', role: 'leads the Gulls, a street racing crew in the suburbs', color: '#ffe066' },
    hester: { name: 'Hester Quill', roster: 'office_06', role: 'an investigative reporter who pays for pictures', color: '#7fd0ff' },
    pell: { name: 'Pell Varga', roster: 'biker_03', role: 'moves guns and explosives through the quarry country', color: '#c9a227' },
    ro: { name: 'Ro Halvard', roster: 'pilot_02', role: 'a skipper with a fast boat and no questions', color: '#2ad8c8' },
    cass: { name: 'Cass Mbeki-Ford', roster: 'farmer_01', role: 'farms Amber Fields and sells what falls off the back of a lorry', color: '#b9a25e' },
    gideon: { name: 'Gideon Marsh', roster: 'office_10', role: 'a councillor with a second income', color: '#ff7a3d' },
    tidewater: { name: 'the Tidewater crew', roster: 'street_09', role: 'a gang that runs the docks at night', color: '#ff4d4d' },
    abel: { name: 'Abel Strand', roster: 'street_11', role: 'a courier who skims the parcels he carries', color: '#ff9ecb' },
    noor: { name: 'Noor Calloway', roster: 'medic_02', role: 'a nurse at Brightwater Medical who calls in favours', color: '#7dff9a' },
};

// Hired hands for the heists: what they do, how good they are (0..1) and the share of the
// take they want. A better hand costs more; a poor one may be lost on the way out.
export const SPECIALISTS = [
    { id: 'wren', role: 'driver', name: 'Wren Castellano', skill: 0.88, cut: 0.12, note: 'drove getaway for the old Harbor firm; never lost a car' },
    { id: 'moss', role: 'driver', name: 'Moss Delaney', skill: 0.6, cut: 0.08, note: 'fast on a straight, nervous at a road block' },
    { id: 'kit', role: 'driver', name: 'Kit Ambrose', skill: 0.34, cut: 0.05, note: 'cheap, keen, and has crashed two of the last three cars' },
    { id: 'juno', role: 'hacker', name: 'Juno Szabo', skill: 0.92, cut: 0.12, note: 'wrote half the alarm firmware in the county' },
    { id: 'felix', role: 'hacker', name: 'Felix Oduya', skill: 0.64, cut: 0.08, note: 'good with cameras, slower with vault timers' },
    { id: 'pip', role: 'hacker', name: 'Pip Larkin', skill: 0.38, cut: 0.05, note: 'learned it all from forums last year' },
    { id: 'rook', role: 'gunman', name: 'Rook Mahler', skill: 0.9, cut: 0.11, note: 'ex-security, calm under fire' },
    { id: 'sasha', role: 'gunman', name: 'Sasha Brandt', skill: 0.6, cut: 0.07, note: 'steady, if a little loud' },
    { id: 'lenny', role: 'gunman', name: 'Lenny Quist', skill: 0.34, cut: 0.04, note: 'has a gun and a cousin who vouched for him' },
];
export const specialist = (id) => SPECIALISTS.find((s) => s.id === id) || null;

// The four playable characters, by index (roster.js CAST): names for the screens.
export const PLAYERS = ['Mara', 'Dez', 'Lena', 'Tomas'];
