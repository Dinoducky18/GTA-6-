// What every vehicle is, apart from its shape: the model year of the version that is
// modelled, who makes it, a tier and how hard it is to steal. The car-theft code reads
// these (vehicle.meta, or metaOf(id or name)).
//
//   year           model year of the version modelled
//   manufacturer   the maker's name (lettering only, never a logo)
//   model          the model's name
//   tier           'Economy' | 'Classic' | 'Luxury' | 'Supercar' | 'Commercial'
//   securityLevel  1 old mechanical locks (a key cylinder in the column, no immobiliser)
//                  2 a keyed ignition with a transponder
//                  3 push-button start, keyless entry
//                  4 exotic or armoured: the hardest to take
//   kind           'car' | 'bike' | 'boat' | 'plane'
//
// Cars carry year, tier and securityLevel in their catalogue entry (carprofiles.js) or
// get them from the rules below; motorbikes, boats and aircraft are listed here.

export const TIERS = ['Economy', 'Classic', 'Luxury', 'Supercar', 'Commercial'];

const LUXURY_MAKES = /^(Mercedes|BMW|Audi|Tesla|Cadillac|Land Rover|Lincoln|Lexus|Porsche|Jaguar|Bentley|Rolls|Maserati|Genesis|Volvo|Acura|Infiniti|Alfa)/;
const COMMERCIAL_STYLES = new Set(['van', 'bus', 'truck']);

// A car's tier and security level from what the catalogue knows about it (an entry's own
// `tier` and `sec` win).
export function carMeta(p) {
    const year = p.year || 2018;
    let tier = p.tier;
    if (!tier) {
        if (p.taxi || p.police || p.siren || p.farm || (COMMERCIAL_STYLES.has(p.style) && !p.camper) || (p.phys && p.phys.mass > 3500)) tier = 'Commercial';
        else if (year < 1996) tier = 'Classic';
        else if (p.style === 'super' || p.price >= 48000) tier = 'Supercar';
        else if (p.price >= 24000 || LUXURY_MAKES.test(p.make)) tier = 'Luxury';
        else tier = 'Economy';
    }
    let sec = p.sec;
    if (!sec) {
        if (year < 1996) sec = 1;
        else if (p.armoured || (tier === 'Supercar' && year >= 2003)) sec = 4;
        else if (year < 2011) sec = 2;
        else if (tier === 'Commercial' && !p.police) sec = 2;
        else if (tier === 'Economy' && year < 2016 && p.price < 9000) sec = 2;
        else sec = 3;
    }
    return { year, manufacturer: p.make, model: p.model, tier, securityLevel: sec, kind: 'car' };
}

// name: [year, tier, securityLevel]
const BIKES = {
    'Ducati Panigale V4': [2022, 'Supercar', 3], 'Kawasaki Ninja H2': [2021, 'Supercar', 3], 'BMW S 1000 RR': [2022, 'Luxury', 3], 'Yamaha YZF-R1': [2020, 'Luxury', 2],
    'Suzuki Hayabusa': [2022, 'Luxury', 2], 'Yamaha MT-07': [2021, 'Economy', 2], 'Triumph Bonneville T120': [2019, 'Luxury', 2], 'Harley-Davidson Fat Boy': [2020, 'Luxury', 3],
    'Indian Chief': [2022, 'Luxury', 3], 'Vespa Primavera': [2019, 'Economy', 2], 'Honda Africa Twin': [2020, 'Economy', 2], 'BMW R 1250 GS': [2021, 'Luxury', 3],
    'KTM 450 EXC-F': [2020, 'Economy', 1], 'Honda CRF450R': [2021, 'Economy', 1],
};
const BOATS = {
    'Sea-Doo RXP-X': [2021, 'Luxury', 2], 'Boston Whaler 280 Outrage': [2019, 'Luxury', 2],
    // (round 10: the modelled boats of the Keys and the harbour, original makes)
    'Seagrape 24 Party Pontoon': [2020, 'Economy', 1], 'Marlinhawk 40 Sportfisher': [2018, 'Luxury', 3], 'Tradewind 30 Sloop': [2006, 'Classic', 1],
    'Backcountry 17 Flats Skiff': [2022, 'Economy', 1], 'Bayfront 50 Flybridge': [2021, 'Luxury', 3],
};
const PLANES = { 'Cessna 172 Skyhawk': [1998, 'Commercial', 1], 'Lockheed Martin F-22 Raptor': [2005, 'Supercar', 4], 'Sukhoi Su-57': [2020, 'Supercar', 4], 'Mikoyan MiG-31': [1981, 'Supercar', 4] };
const MAKERS = ['Harley-Davidson', 'Boston Whaler', 'Lockheed Martin', 'Land Rover', 'Aston Martin', 'AM General', 'Meridian Transit', 'Blue Bird', 'John Deere', 'Massey Ferguson', 'New Holland', 'Alfa Romeo', 'Rolls-Royce', 'Mercedes-Benz', 'Mercedes-AMG'];

function named(name, row, kind) {
    const maker = MAKERS.find((m) => name.startsWith(m + ' ')) || name.split(' ')[0];
    return { year: row[0], manufacturer: maker, model: name.slice(maker.length + 1), tier: row[1], securityLevel: row[2], kind };
}

export const VEHICLE_META = {};
for (const [n, r] of Object.entries(BIKES)) VEHICLE_META[n] = named(n, r, 'bike');
for (const [n, r] of Object.entries(BOATS)) VEHICLE_META[n] = named(n, r, 'boat');
for (const [n, r] of Object.entries(PLANES)) VEHICLE_META[n] = named(n, r, 'plane');

// Called by the car catalogue for each of its entries.
export function registerCar(id, p) {
    const m = carMeta(p);
    VEHICLE_META[id] = m;
    return m;
}

// By a car's catalogue id, by a bike's, boat's or aircraft's name, or by the vehicle itself.
export function metaOf(v) {
    if (!v) return null;
    if (typeof v === 'string') return VEHICLE_META[v] || null;
    return v.meta || VEHICLE_META[v.kind] || VEHICLE_META[v.name] || null;
}
