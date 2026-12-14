// (round 30, sound) What each piece of street furniture is made of, for the sound it makes when a
// car knocks it over (oneshots.js knock). The numbers are the prop types of world/lots.js PROP;
// they are written out here so that the sound does not have to load the world's code.
//   0 lamp post, 1 bench, 2 bin, 3 hydrant, 4 bus shelter, 5 mail box, 6 umbrella, 7 lifeguard tower,
//   8 bollard, 9 cone, 10 barrier, 11 traffic light, 12 billboard, 13 phone box, 14 turbine, 15 windsock,
//   16 road light, 17 utility pole, 18 wire, 19 highway sign, 20 A-board, 21 planter, 22 news box,
//   23 bike rack, 24 cafe set, 25 produce stand, 26 ice chest, 27 barber pole
const BY_TYPE = ['metal', 'wood', 'plastic', 'metal', 'glass', 'metal', 'plastic', 'wood',
    'stone', 'plastic', 'plastic', 'metal', 'metal', 'glass', 'metal', 'metal',
    'plastic', 'wood', 'metal', 'metal', 'plastic', 'stone', 'metal',
    'metal', 'wood', 'wood', 'plastic', 'glass'];

export function propMaterial(prop) {
    if (!prop) return undefined;
    if (typeof prop.sound === 'string') return prop.sound;          // (a prop that says what it is)
    return BY_TYPE[prop.type];
}
