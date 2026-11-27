// Names lettered on signs and vehicles. The real names come from data/config/brands.txt
// and the CR-02 catalogue (docs/CR-02_PLAN.md section 6) of the full game: lettering only,
// never logos. The game's own invented names are mixed in.

export const SHOPS = [
    'STARBUCKS', "MCDONALD'S", 'SUBWAY', '7-ELEVEN', 'WALGREENS', 'CVS', 'TARGET', 'WALMART', 'BEST BUY',
    'HOME DEPOT', 'NIKE', 'ADIDAS', 'APPLE', 'SAMSUNG', "DUNKIN'", 'BURGER KING', 'KFC', 'TACO BELL',
    'PIZZA HUT', "DOMINO'S", "WENDY'S", 'COSTCO', 'IKEA', 'H&M', 'ZARA', 'GAP', 'FOOT LOCKER', 'GAMESTOP',
    'T-MOBILE', 'VERIZON', 'CHIPOTLE', 'SEPHORA',
];
export const HOTELS = ['HILTON', 'MARRIOTT', 'HYATT', 'SHERATON', 'HOLIDAY INN', 'RADISSON', 'WESTIN', 'FOUR SEASONS'];
export const FIRMS = ['FEDEX', 'UPS', 'DHL', 'AMAZON', 'CATERPILLAR', 'JOHN DEERE', 'GENERAL ELECTRIC', 'SHELL', 'CHEVRON', 'GOODYEAR', 'MICHELIN'];

// Along the roads of the counties: petrol stations (lettering only) and the plain words on
// a school, a feed store, a clubhouse and a sawmill.
export const ROADSIDE = ['EXXON', 'TEXACO', 'BP', 'GAS & GO', 'SCHOOL', 'FEED & SEED', 'COUNTRY DINER', 'GOLF CLUB', 'MILLBROOK LUMBER'];

// The places of the three counties beyond the old island (world/districts/): the words
// over their doors, Coral Beach's hotels and the clubs of its strips (all invented).
export const PLACE_SIGNS = [
    'STADIUM', 'MERIDIAN INTL', 'TERMINAL', 'SEAPORT', 'MARINA', 'YACHT CLUB', 'HOSPITAL', 'POLICE', 'FIRE DEPT', 'MALL',
    'OFFICE PARK', 'MOTEL', 'GENERAL STORE', 'SHERIFF', 'TRUCK STOP', 'DRIVE-IN', 'CAMPGROUND', 'BAIT & TACKLE', 'DRIVING RANGE',
    'DRAG STRIP', 'MUSEUM', 'CONVENTION CTR', 'CHURCH', 'BURGER BARN', 'TACO SHACK', 'CHICKEN COOP', 'CORAL PALMS', 'THE AZURE',
    'SEABREEZE', 'BELLE MAR', 'THE ORCHID', 'SUNRAY HOTEL', 'PELICAN', 'MOONGLOW', 'CLUB NOVA', 'VELVET', 'LUNA LOUNGE',
    'NEON RHUMBA', 'SALSA ROOM', 'AIRSTRIP',
    // the Everglades (world/everglades/)
    'AIRBOAT RIDES', 'GATOR PARK', 'VISITOR CENTER', 'RANGER STATION', 'TRADING POST', 'FISH CAMP', 'CRAFTS', 'SWAMP KINGDOM', 'SWAMP CAFE', 'BOARDWALK',
];

// Port Meridian's own businesses (invented for this game).
export const LOCAL = [
    'MERIDIAN BANK', 'HARBOR LIGHT DINER', 'NEON NOODLE', 'PIER 9 FISH', 'SALT & SAGE', 'RUST CITY TOOLS', 'OLD QUARTER BOOKS',
    'GULLWING CAFE', 'SUNSET PHARMACY', 'BLUE TIDE BAR', 'VIC\'S GARAGE', 'MERIDIAN POST', 'TIDEWATER DELI', 'CORAL CINEMA',
    'LUCKY ANCHOR', 'PORT RADIO', 'HILLTOP BAKERY', 'DRIFTWOOD SURF', 'CLOCKWORK REPAIRS', 'NIGHT OWL MARKET',
];

export const CAR_MODELS = {
    saloon: { make: 'Toyota', model: 'Camry' },
    pickup: { make: 'Ford', model: 'F-150' },
    muscle: { make: 'Chevrolet', model: 'Camaro' },
    super: { make: 'Lamborghini', model: 'Aventador' },
    suv: { make: 'Jeep', model: 'Grand Cherokee' },
    van: { make: 'Ford', model: 'Transit' },
    hatch: { make: 'Volkswagen', model: 'Golf' },
    police: { make: 'Ford', model: 'Police Interceptor' },
    taxi: { make: 'Toyota', model: 'Camry Taxi' },
};

export const BIKES = [
    { make: 'Ducati', model: 'Panigale V4' },
    { make: 'Kawasaki', model: 'Ninja H2' },
    { make: 'BMW', model: 'S 1000 RR' },
];
export const BOATS = [
    { make: 'Sea-Doo', model: 'RXP-X', kind: 'jetski' },
    { make: 'Boston Whaler', model: '280 Outrage', kind: 'boat' },
];
export const PLANES = [
    { make: 'Cessna', model: '172 Skyhawk', kind: 'light' },
    { make: 'Lockheed Martin', model: 'F-22 Raptor', kind: 'jet' },
    { make: 'Sukhoi', model: 'Su-57', kind: 'jet' },
    { make: 'Mikoyan', model: 'MiG-31', kind: 'jet' },
];

// Tuning parts (lettering in the garage).
export const PARTS = {
    turbo: ['Garrett', 'BorgWarner', 'Precision Turbo'],
    supercharger: ['Whipple', 'Magnuson', 'ProCharger'],
    exhaust: ['Akrapovic', 'Borla', 'MagnaFlow'],
    brakes: ['Brembo', 'StopTech'],
    suspension: ['Ohlins', 'KW', 'Bilstein'],
    tyres: ['Michelin', 'Pirelli', 'Toyo'],
    wheels: ['BBS', 'Volk Racing', 'HRE', 'Enkei', 'Vossen'],
};

export const ALL_SIGNS = [...SHOPS, ...LOCAL];
