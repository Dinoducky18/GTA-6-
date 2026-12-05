// What the four say on a job, each in their own voice (spoken through audio/speech.js
// with the character's own voice key, subtitled with their name). All lines are written
// for this game. Keys are the events the squad calls out (squad.js callout()).
//
//   LINES[event][character index] = [line, line, ...]      (0 Mara, 1 Dez, 2 Lena, 3 Tomas)

export const LINES = {
    reload: [['Reloading!', 'Changing mags, cover me.'], ['Reloading. Give me a second.', 'Empty. Loading.'], ['Reloading.', 'Mag out.'], ['Reloading, reloading!', 'Hold on, loading.']],
    flankL: [['Flanker on the left!'], ['Left side! Someone going round left!'], ['Left flank, moving.'], ['They are coming round the left!']],
    flankR: [['Flanker right!'], ['Right side, right side!'], ['Right flank.'], ['Somebody on our right!']],
    roof: [['They have got people on the roof!'], ['Roof! SWAT on the roof!'], ['Shooter on the roof. I see him.'], ['Up high, on the roof!']],
    swat: [['That is SWAT. Heads down.'], ['Armour coming in. SWAT.'], ['Tactical team. Aim for the gaps.'], ['SWAT! This just got serious.']],
    hurt: [['I am hit. I am fine. I am hit.'], ['Took one. Still standing.'], ['Hit. Falling back.'], ['Ah! I am too old for this.']],
    down: [['I am down! Somebody!'], ['I am down, I need a hand!'], ['Down. Need help.'], ['Help me up, please!']],
    revive: [['Up you get. Come on.'], ['I have got you. On your feet.'], ['Up. Now. We are leaving.'], ['Easy, easy. Up you come.']],
    reviving: [['Going for them, cover me!'], ['On my way to you, stay down!'], ['Moving to them.'], ['Hold on, I am coming!']],
    kill: [['Got one.', 'He is down.'], ['That one is done.', 'Down he goes.'], ['Target down.', 'One less.'], ['I got him! I think I got him.', 'He is down.']],
    grenade: [['Grenade out!'], ['Frag out! Get down!'], ['Grenade.'], ['Throwing one, heads down!']],
    smoke: [['Smoke out, move through it!'], ['Popping smoke!'], ['Smoke. Move.'], ['Smoke going down!']],
    suppress: [['Keeping his head down, go!'], ['I have got him pinned, go round!'], ['Suppressing. Move up.'], ['He is pinned! Someone get round him!']],
    flanking: [['Going round. Keep him busy.'], ['I will go round the side.'], ['Flanking.'], ['I will try the side, cover me.']],
    clear: [['That is the last of them.'], ['Clear. For now.'], ['Area clear.'], ['Is that all of them? I think that is all.']],
    ammo: [['Here, take some of mine.'], ['Catch. Spare magazines.'], ['Ammo. Do not waste it.'], ['Take these, I have plenty.']],
    hostageRun: [['Hey! Get back down!'], ['Down! On the floor! Now!'], ['Stop. Down.'], ['No no no, back on the floor, please!']],
    teller: [['Hands off the counter!'], ['Away from the button. Now.'], ['Hands where I can see them.'], ['I saw that. Step away from the desk.']],
    crowd: [['Everybody down, nobody gets hurt!'], ['On the floor! Phones out where I can see them!'], ['Down. Hands flat. Stay calm.'], ['Everyone sit, please, it will be over soon.']],
    stacked: [['In position.'], ['On the door.'], ['Set.'], ['Ready when you are.']],
    breach: [['Going in!'], ['Door! Move move move!'], ['Breaching.'], ['In we go.']],
    hackStart: [['Working the vault. Give me time.'], ['On the vault. Keep them off me.'], ['On the panel. Ninety seconds.'], ['Right. Let me talk to this lock.']],
    hackPause: [['I cannot work like this, they are shooting at me!'], ['Pinned at the vault!'], ['Under fire. Vault on hold.'], ['I cannot do this with bullets flying!']],
    hackDone: [['Vault is open!'], ['Door is open! Get the bags!'], ['Open.'], ['There she goes. Open.']],
    bag: [['Bag full.', 'Got another one.'], ['Bag. Heavy one.', 'That is another.'], ['Bagged.', 'One more.'], ['Bag is full.', 'Another bag.']],
    carMoving: [['Cops at the corner. I am moving the car, I will find you.'], ['Patrol right by me, moving the car.'], ['Police close. Relocating.'], ['Too many blue lights here, I am moving.']],
    carNew: [['New pick-up. Follow the marker.'], ['I am round the other side, come to me.'], ['Pick-up moved. Marker.'], ['I have moved. Look for the marker.']],
    carReady: [['Engine is running. Get in.'], ['Car is here, come on!'], ['In. Now.'], ['Your carriage is waiting. Quickly.']],
    driveGo: [['Hold on to something.'], ['Belts. Not that it matters.'], ['Going.'], ['Here we go, here we go.']],
    driveBlock: [['Road block ahead, going round.'], ['Blocked! Taking the alley!'], ['Block ahead. Turning.'], ['They have closed the road, other way!']],
    driveLost: [['I think we lost them.'], ['Nobody behind us.'], ['Clean.'], ['We are clear. Breathe.']],
    // the orders (orders.js): the answer to each
    follow: [['Right behind you.'], ['On you.'], ['Following.'], ['Lead the way.']],
    hold: [['Holding here.'], ['Not moving.'], ['Holding.'], ['I will stay put.']],
    loud: [['Loud it is.'], ['Finally.'], ['Weapons free.'], ['Oh dear. All right.']],
    quiet: [['Quiet. Got it.'], ['Keeping it down.'], ['Weapons tight.'], ['Softly, softly.']],
    cover: [['Taking cover!'], ['Getting behind something.'], ['In cover.'], ['Finding somewhere to hide!']],
    regroup: [['To the car!'], ['Back to the car!'], ['Moving to the car.'], ['To the car, everyone!']],
    attack: [['On your target.'], ['I see him. Going.'], ['Engaging your target.'], ['That one? Right.']],
    nothing: [['I do not see a target.'], ['At what?'], ['No target.'], ['Which one?']],
};

// The meeting at the safehouse: the four plan the first job together (their own words).
export const MEETING = [
    [2, 'Four of us, one table. I did not think I would live to see it.'],
    [1, 'I did not think Tomas would come. He hates crowds.'],
    [3, 'Four is not a crowd. Four is a crew. Five is a crowd.'],
    [0, 'So. Banks. Small one first, then bigger, then the one nobody touches.'],
    [3, 'Corbel Savings in the Old Quarter. The alarm panel is older than my glasses. I can open the vault.'],
    [2, 'I keep the room. Nobody stands up, nobody touches a button.'],
    [1, 'I carry. Every bag, if I have to.'],
    [0, 'And I wait outside with the engine running and get us out. Like the old days, except I am the fare.'],
    [2, 'One rule. Nobody gets left behind. Down means somebody comes for you.'],
    [1, 'Agreed.'],
];

// The short briefing before each job, by heist (who says it, what).
export const BRIEF = {
    f4_branch: [[0, 'In, vault, bags, out. Under five minutes.'], [3, 'Four. I timed it.'], [2, 'Stay behind the counters if it goes wrong.']],
    f4_armoured: [[1, 'The Larkspur truck stops at the lights on the industrial road. It does not start again.'], [2, 'I will be up high with the rifle. Anyone who gets out with a gun, I see first.'], [0, 'And I park across the lane like I am lost.']],
    f4_vault: [[3, 'Halvard and Crane keep the vault in the basement with a time lock. I need longer this time.'], [1, 'Then we give you longer.'], [2, 'They will send the tactical team. Watch the roofs.']],
    f4_central: [[0, 'The Central Bank. No one has ever done it.'], [3, 'No one had the four of us.'], [1, 'Six bags. I will need a bigger back.'], [2, 'Everyone comes home. That is the only number that matters.']],
};

// (round 23f) another city's four do not name Miami's places in their lines (crew4/data.js cityWords)
import { cityWords } from './data.js';
for (const l of MEETING) l[1] = cityWords(l[1]);
for (const k of Object.keys(BRIEF)) for (const l of BRIEF[k]) if (Array.isArray(l)) l[1] = cityWords(l[1]);
