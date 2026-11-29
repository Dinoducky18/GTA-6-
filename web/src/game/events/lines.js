// What people say during the street events (events/kinds.js), and the posts the town makes
// about what the player did (events/index.js). All original lines. A list is picked from
// at random; {place} is the district's name, {name} the player's handle, {cash} a sum.

export const LINES = {
    robber: ['Empty the till. Slowly.', 'Nobody be a hero today.', 'Bag it up, all of it, come on!', 'Eyes on the floor, friend.'],
    robberJoin: ['Ha! A partner. Fine, take your cut and go.', 'You want in? Grab it and walk.'],
    robberFlee: ['Forget this!', 'I\'m gone, I\'m gone!'],
    clerk: ['Please, just take it and go!', 'Somebody call someone!', 'I have kids, man, please.'],
    clerkThanks: ['You stopped him. I don\'t know how to thank you.', 'I owe you one. Come back any time.'],
    clerkJoin: ['You\'re with him?! Unbelievable.', 'Take it. Just take it.'],

    injured: ['My leg... I can\'t feel my leg.', 'Help. Somebody, please.', 'Did anyone see that car?'],
    injuredThanks: ['Thank you for stopping. Most people just drive by.', 'You\'re a good person. I mean it.'],
    dispatcher: ['Emergency services, what is your location? A unit is on the way.', 'Paramedics are four minutes out. Stay with them.'],
    paramedic: ['We\'ve got it from here. Good work.', 'You kept them talking. That helps.'],

    racer: ['Nice car. Shame about the driver. Light goes green, we go?', 'You hear that engine? Bet you can\'t beat it to the bridge.', 'Lights, then the finish. Put your money where your mouth is.'],
    racerLose: ['Next time I bring a real car.', 'You got lucky. That\'s all.'],
    racerWin: ['Too slow! Thanks for the cash.', 'Pay up, champ.'],
    racerDecline: ['Thought so. Chicken.', 'Go home then, grandma.'],

    rider: ['Hey! Can you get me across town? I\'ll make it worth it.', 'Missed my bus. Any chance of a ride?', 'Please, I\'m late for a shift. Can you drive me?'],
    riderRefused: ['Wow. Thanks for nothing.', 'Hope you get a flat!'],
    riderTalk: ['This city never sleeps, huh.', 'My cousin says the Keys are the only place worth living.', 'Do you know a good taco place? Mine shut down.', 'Watch the bridge, they ticket everyone there.'],
    riderThanks: ['Right on time. Here, keep the change.', 'You\'re a lifesaver.'],

    victim: ['My bag! He took my bag!', 'Stop him! Thief!'],
    victimThanks: ['You got it back! Everything is still in it!', 'Oh thank goodness. Here, please take something.'],
    snatcherCaught: ['Ow! Alright, alright, take it!'],

    stranded: ['Engine just died on me. Could you give me a push to the side?', 'Of all the days to break down. Got a minute?'],
    strandedThanks: ['You\'re a star. Thank you!', 'Didn\'t think anyone would stop.'],
    strandedRobbed: ['Are you serious? I just needed a push!', 'Take it, take it. Unbelievable.'],

    gang: ['You picked the wrong block!', 'Say that again, I dare you.', 'This is our corner.', 'Back off or get dropped.'],
    gangBackOff: ['Wait. That\'s the one from the news. Let\'s go.', 'Not worth it. Not with them. Move.'],
    gangTurn: ['Who asked you?!', 'Get them too!'],

    tourist: ['Excuse me! Which way to the beach? Our phone died.', 'Sorry, we are lost. Is the old town near here?', 'Hello! The bus said it stops here, but where is here?'],
    touristThanks: ['Thank you so much! What a friendly city.', 'Wonderful, thank you! We will leave a good review.'],
    touristPrank: ['Through the swamp? Ok... if you say so.', 'Twenty miles that way? Really? Ok, thanks...'],

    hitrunVictim: ['He didn\'t even slow down...', 'My hip. Oh, my hip.'],
    hitrunDriver: ['I didn\'t see them, I swear!', 'Alright! I\'ll pay for it, I\'ll pay!'],

    vanRobber: ['Move it, move it, ninety seconds!', 'Grab the bags, leave the coins.', 'Anyone looks this way, they regret it.'],
    vanGrab: ['Hey! That\'s our score!', 'Drop the bag or you drop!'],
    guard: ['They hit us out of nowhere...', 'Call it in, call it in!'],

    ranger: ['Thanks for moving it along. They only bite when cornered.', 'Good call. Rangers appreciate it.'],
    boater: ['Over here! The engine\'s dead and we\'re drifting!', 'Help! We\'re out of fuel!'],
    boaterThanks: ['You came out for us! Drinks are on me.', 'Thank you! I thought we were going out to sea.'],

    // what people near the player say now and then, by reputation
    thanks: ['Hey, you\'re the one who helped that guy! Respect.', 'Thank you for what you did the other day.', 'This town needs more people like you.'],
    fear: ['Don\'t look at them. Just keep walking.', 'That\'s the one. Let\'s go, let\'s go.', 'Please, I don\'t want any trouble.'],
};

// Posts in the feed about what the player did (by kind of deed). {place} the district.
export const POSTS = {
    good: [
        'Somebody just stopped a robbery in {place}. Actual hero stuff.',
        'Saw a stranger help someone hurt in {place}. Faith in people: restored.',
        'Shout-out to whoever stopped in {place} today. You know who you are.',
        'A driver in {place} went out of their way for a stranger. Respect.',
    ],
    bad: [
        'Someone in {place} just made a bad day a lot worse. Stay safe out there.',
        'Watch yourselves in {place}. Some people have no shame.',
        'Just watched someone rob a person who needed help. {place}, what happened to you?',
        'Police everywhere in {place}. Heard someone joined in on a robbery.',
    ],
    ignored: [
        'Something went down in {place} and everyone just walked past.',
        'Nobody stopped in {place}. Typical.',
    ],
    wild: [
        'A gator on the road in {place}! Someone actually moved it along.',
        'Street race in {place} last night. I could hear it from my balcony.',
    ],
};

// Townsfolk handles for those posts (made up).
export const HANDLES = ['palmstreet_jo', 'kerbside.kai', 'bayview_neha', 'notacop_greg', 'sunburnt.sam', 'theothermila', 'nightbus_ade', 'coffee.and.cats', 'reefwatcher', 'bikelane_ben', 'mangomarisol', 'lowtide.lou'];

export const pick = (list, r = Math.random()) => list[Math.floor(r * list.length) % list.length];
export const fill = (s, vars = {}) => s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
