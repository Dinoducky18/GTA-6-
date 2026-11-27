// Names lettered on signs and vehicles. The real names come from data/config/brands.txt
// and the CR-02 catalogue (docs/CR-02_PLAN.md section 6) of the full game: lettering only,
// never logos. The game's own invented names are mixed in.

export const SHOPS = [
    'STARBUCKS', "MCDONALD'S", 'SUBWAY', '7-ELEVEN', 'WALGREENS', 'CVS', 'TARGET', 'WALMART', 'BEST BUY',
    'HOME DEPOT', 'NIKE', 'ADIDAS', 'APPLE', 'SAMSUNG', "DUNKIN'", 'BURGER KING', 'KFC', 'TACO BELL',
    'PIZZA HUT', "DOMINO'S", "WENDY'S", 'COSTCO', 'IKEA', 'H&M', 'ZARA', 'GAP', 'FOOT LOCKER', 'GAMESTOP',
    'T-MOBILE', 'VERIZON', 'CHIPOTLE', 'SEPHORA',
    // the stores that are places to go in (data/chains.js), and the brand shops of the clothes
    'PUBLIX', 'WAWA', 'CHICK-FIL-A', 'AUTOZONE', 'SUPREME', 'GUCCI', 'LOUIS VUITTON', 'CARHARTT',
];
export const HOTELS = ['HILTON', 'MARRIOTT', 'HYATT', 'SHERATON', 'HOLIDAY INN', 'RADISSON', 'WESTIN', 'FOUR SEASONS'];
export const FIRMS = ['FEDEX', 'UPS', 'DHL', 'AMAZON', 'CATERPILLAR', 'JOHN DEERE', 'GENERAL ELECTRIC', 'GOODYEAR', 'MICHELIN'];

// Along the roads of the counties: petrol stations (lettering only) and the plain words on
// a school, a feed store, a clubhouse and a sawmill.
export const ROADSIDE = ['EXXON', 'SHELL', 'CHEVRON', 'SCHOOL', 'FEED & SEED', 'COUNTRY DINER', 'GOLF CLUB', 'MILLBROOK LUMBER'];
export const FUEL = ['SHELL', 'CHEVRON', 'EXXON'];

// The places of the three counties beyond the old island (world/districts/): the words
// over their doors, the hotels of the beach and the clubs of its strips. These are the
// internal names the district builders ask for; SIGN_TEXT below letters some of them
// with their Miami names (the arena, the stadium, the airport, the Ocean Drive hotels).
export const PLACE_SIGNS = [
    'STADIUM', 'MERIDIAN INTL', 'TERMINAL', 'SEAPORT', 'MARINA', 'YACHT CLUB', 'HOSPITAL', 'POLICE', 'FIRE DEPT', 'MALL',
    'OFFICE PARK', 'MOTEL', 'GENERAL STORE', 'SHERIFF', 'TRUCK STOP', 'DRIVE-IN', 'CAMPGROUND', 'BAIT & TACKLE', 'DRIVING RANGE',
    'DRAG STRIP', 'MUSEUM', 'CONVENTION CTR', 'CHURCH', 'BURGER BARN', 'TACO SHACK', 'CHICKEN COOP', 'CORAL PALMS', 'THE AZURE',
    'SEABREEZE', 'BELLE MAR', 'THE ORCHID', 'SUNRAY HOTEL', 'PELICAN', 'MOONGLOW', 'CLUB NOVA', 'VELVET', 'LUNA LOUNGE',
    'NEON RHUMBA', 'SALSA ROOM', 'AIRSTRIP',
];

// Miami's own small businesses: the Spanish words over the doors of Little Havana (a
// window cafe, a bakery, a laundry), mixed in with the town's invented names.
export const LOCAL = [
    'BAYSIDE SAVINGS', 'HARBOR LIGHT DINER', 'NEON NOODLE', 'PIER 9 FISH', 'SALT & SAGE', 'RUST CITY TOOLS', 'CAFE CUBANO',
    'GULLWING CAFE', 'FARMACIA', 'BLUE TIDE BAR', 'VIC\'S GARAGE', 'VENTANITA', 'TIDEWATER DELI', 'CORAL CINEMA',
    'LUCKY ANCHOR', 'PANADERIA', 'BODEGA', 'DRIFTWOOD SURF', 'LAVANDERIA', 'NIGHT OWL MARKET',
];
// The Spanish signs: on Little Havana's shop fronts one in two signs is one of these
// (world/lots.js shopSign), elsewhere in the city they turn up among the rest.
export const SPANISH = ['CAFE CUBANO', 'VENTANITA', 'FARMACIA', 'PANADERIA', 'BODEGA', 'LAVANDERIA'];

// What a sign says when it is not its internal name: the places of the map with their
// Miami names (lettering only).
export const SIGN_TEXT = {
    'STADIUM': 'HARD ROCK STADIUM', 'MERIDIAN INTL': 'MIAMI INTL (MIA)', 'SEAPORT': 'PORTMIAMI', 'MARINA': 'BAYSIDE MARINA',
    'MUSEUM': 'PEREZ ART MUSEUM', 'CONVENTION CTR': 'CONVENTION CENTER', 'POLICE': 'MIAMI-DADE POLICE', 'SHERIFF': 'MIAMI-DADE POLICE',
    // Ocean Drive's hotels by their own names
    'CORAL PALMS': 'THE CARLYLE', 'THE AZURE': 'COLONY', 'SEABREEZE': 'BREAKWATER', 'BELLE MAR': 'THE TIDES', 'THE ORCHID': 'CARDOZO',
    'SUNRAY HOTEL': 'CLEVELANDER', 'PELICAN': 'AVALON', 'MOONGLOW': 'THE LESLIE',
    'BURGER BARN': "MCDONALD'S", 'TACO SHACK': 'TACO BELL', 'CHICKEN COOP': 'CHICK-FIL-A',
};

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
export const signText = (name) => SIGN_TEXT[name] || name;
