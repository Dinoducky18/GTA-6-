// The offences: what each is called, the wanted level it brings when the police hear of
// it (stars), and what it costs at an arrest (fine).
//
// (round 31: 2026 dollars, prices.js) a fine with a real 2026 figure takes it (PRICE.fine: speeding, a
// misdemeanour, reckless driving); the other small offences are their old fine x 'service'; the felonies
// (robbery, burglary, car theft, violence, arson, the bank) are balanced against what crime pays, x 'reward'.

import { usd, PRICE } from '../game/prices.js';

export const CRIME = {
    assault: { name: 'Assault', stars: 1, fine: PRICE.fine.misdemeanor },
    murder: { name: 'Murder', stars: 3, fine: usd('reward', 6000), violent: true },
    manslaughter: { name: 'Causing death by dangerous driving', stars: 3, fine: usd('reward', 4000), violent: true },
    wounding: { name: 'Wounding with a firearm', stars: 2, fine: usd('reward', 2000), violent: true },
    shots: { name: 'Firing a gun in public', stars: 1, fine: usd('service', 400) },
    copattack: { name: 'Attacking the police', stars: 3, fine: usd('reward', 5000), violent: true },
    arson: { name: 'Arson', stars: 2, fine: usd('reward', 3000) },
    explosion: { name: 'Causing an explosion', stars: 3, fine: usd('reward', 4000), violent: true },
    robbery: { name: 'Armed robbery', stars: 3, fine: usd('reward', 4000), violent: true },
    bankjob: { name: 'Bank robbery', stars: 4, fine: usd('reward', 20000), violent: true },
    burglary: { name: 'Burglary', stars: 2, fine: usd('reward', 1500) },
    mugging: { name: 'Mugging', stars: 2, fine: usd('reward', 900), violent: true },
    pickpocket: { name: 'Pickpocketing', stars: 1, fine: usd('service', 200) },
    shoplifting: { name: 'Shoplifting', stars: 1, fine: usd('service', 150) },      // (round 30: out of a shop's door without paying, game/shop/shopping.js)
    vandalism: { name: 'Criminal damage', stars: 1, fine: usd('service', 250) },
    graffiti: { name: 'Graffiti', stars: 1, fine: usd('service', 150) },
    hitrun: { name: 'Hit and run', stars: 2, fine: usd('reward', 1500) },
    pedhit: { name: 'Knocking down a pedestrian', stars: 1, fine: PRICE.fine.recklessDriving },
    cartheft: { name: 'Car theft', stars: 1, fine: usd('reward', 800) },
    carjack: { name: 'Carjacking', stars: 2, fine: usd('reward', 1500), violent: true },
    joyriding: { name: 'Driving a stolen car', stars: 1, fine: usd('service', 300) },
    ramming: { name: 'Ramming a police car', stars: 1, fine: usd('service', 600) },
    speeding: { name: 'Speeding', stars: 1, fine: PRICE.fine.speeding },
    evading: { name: 'Evading the police', stars: 0, fine: usd('service', 600) },
    fencing: { name: 'Handling stolen goods', stars: 0, fine: usd('service', 500) },
};
// what an offence the table does not name costs
export const FINE_OTHER = usd('service', 200);
export const STATUS = ['Nobody saw it', 'Seen, not reported', 'Reported: no description of you', 'Reported: they know it was you', 'Convicted'];
