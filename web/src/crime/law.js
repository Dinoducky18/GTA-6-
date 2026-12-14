// The offences: what each is called, the wanted level it brings when the police hear of
// it (stars), and what it costs at an arrest (fine).

export const CRIME = {
    assault: { name: 'Assault', stars: 1, fine: 300 },
    murder: { name: 'Murder', stars: 3, fine: 6000, violent: true },
    manslaughter: { name: 'Causing death by dangerous driving', stars: 3, fine: 4000, violent: true },
    wounding: { name: 'Wounding with a firearm', stars: 2, fine: 2000, violent: true },
    shots: { name: 'Firing a gun in public', stars: 1, fine: 400 },
    copattack: { name: 'Attacking the police', stars: 3, fine: 5000, violent: true },
    arson: { name: 'Arson', stars: 2, fine: 3000 },
    explosion: { name: 'Causing an explosion', stars: 3, fine: 4000, violent: true },
    robbery: { name: 'Armed robbery', stars: 3, fine: 4000, violent: true },
    bankjob: { name: 'Bank robbery', stars: 4, fine: 20000, violent: true },
    burglary: { name: 'Burglary', stars: 2, fine: 1500 },
    mugging: { name: 'Mugging', stars: 2, fine: 900, violent: true },
    pickpocket: { name: 'Pickpocketing', stars: 1, fine: 200 },
    shoplifting: { name: 'Shoplifting', stars: 1, fine: 150 },      // (round 30: out of a shop's door without paying, game/shop/shopping.js)
    vandalism: { name: 'Criminal damage', stars: 1, fine: 250 },
    graffiti: { name: 'Graffiti', stars: 1, fine: 150 },
    hitrun: { name: 'Hit and run', stars: 2, fine: 1500 },
    pedhit: { name: 'Knocking down a pedestrian', stars: 1, fine: 500 },
    cartheft: { name: 'Car theft', stars: 1, fine: 800 },
    carjack: { name: 'Carjacking', stars: 2, fine: 1500, violent: true },
    joyriding: { name: 'Driving a stolen car', stars: 1, fine: 300 },
    ramming: { name: 'Ramming a police car', stars: 1, fine: 600 },
    speeding: { name: 'Speeding', stars: 1, fine: 150 },
    evading: { name: 'Evading the police', stars: 0, fine: 600 },
    fencing: { name: 'Handling stolen goods', stars: 0, fine: 500 },
};
export const STATUS = ['Nobody saw it', 'Seen, not reported', 'Reported: no description of you', 'Reported: they know it was you', 'Convicted'];
