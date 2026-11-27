// The phone: how each person who gives a job writes to you, the tips from the city's
// what's-on list, what the other three say when you ring them, what they say when you
// meet, and the lines the services close a receipt with. Written for this game.
//
// {name} the job's name, {blurb} what it is about, {who} who may take it, {where} the place,
// {d} how far away, {what} the place or thing.

// A job's text, by who sends it: their lead (what they write before the job). The rest of
// the text (the job's name, what it is, who may take it) follows it.
export const LEAD = {
    odile: [
        "Come by when you can. I have something that will not wait politely.",
        "The kettle's on and the door's unlocked. I have a job.",
        "Don't make me ask twice. I have work.",
        "The back room's quiet tonight. Come and see.",
        "I'd say it was urgent. But it is only profitable.",
        "A small favour. A large reward. You know how I write.",
    ],
    bram: [
        "Got a car that needs finding. Nobody will miss it.",
        "Come by the yard. Bring gloves.",
        "I've a buyer waiting and a list. You know the drill.",
        "Don't ask where it's going. Just bring it.",
        "A job. Wheels. No questions.",
    ],
    ines: [
        "Night shift needs a hand. You know the gates.",
        "Union's quiet tonight. The docks aren't.",
        "Meet me at the quay. Bring boots.",
        "I need somebody I can trust with a crane. You'll do.",
        "Something's gone missing off the manifest. Find it.",
    ],
    sunny: [
        "The Gulls are racing. Be there or be slow.",
        "Come see what your car's really got.",
        "Bring a full tank. And your nerve.",
        "Gates close in ten minutes. Run or be late.",
        "Road's clear and so is my schedule. Race?",
    ],
    hester: [
        "I have a story and no pictures. You're the picture.",
        "A phone call won't do. I need you in person.",
        "Eyes only. Don't text back.",
        "This one goes to print if you're quick.",
        "I need a favour that won't survive being written down.",
    ],
    pell: [
        "Quarry road, one hour. Bring your own muscle.",
        "Some freight needs a driver. You know the rest.",
        "Don't ask what's in the crate. Just carry it.",
        "A package. A road. A lot of dust.",
        "A job for people with steady hands.",
    ],
    ro: [
        "Tide's right. The boat's fuelled.",
        "A pickup off the water. You in?",
        "Bring a coat. Water's colder than it looks.",
        "No questions on the boat. Rule number one.",
        "Quiet night. Somebody should be on the water.",
    ],
    cass: [
        "Come out to the farm. Bring a truck, if you've got one.",
        "Harvest's late and so is the money. I have work.",
        "The roads out here don't have names. Ask for me.",
        "Cargo's in the barn. Don't let it sit.",
        "I could use a hand. Bring your own coffee.",
    ],
    noor: [
        "Called in a favour. I need one back.",
        "Someone needs help. Fast. Don't ask who.",
        "Night shift's long. Come by the ward.",
        "I can't say much. Just come.",
        "It's a medical favour. Not a legal one.",
    ],
    gideon: [
        "A small errand. Handsomely paid.",
        "Discretion is the whole job.",
    ],
    heist: [
        "The big one is ready when you are.",
        "Everything's in place. All it needs is you.",
        "Quiet, clean, fast. The plan's finished.",
        "The crew's waiting. So is the vault.",
        "This is the one. Dress for it.",
    ],
    setup: [
        "Groundwork for the job.",
        "A small step before the big one.",
        "Prep work. Boring and essential.",
        "Get this done and the rest falls into place.",
        "We need this first. Then the rest.",
    ],
    job: [
        "I have work.",
        "Got a minute? I have a job.",
        "Something's come up. Interested?",
        "A job, if you want it.",
        "Work, if you've got the time.",
        "Need a hand with something.",
    ],
};

// tips from "Meridian Life", the city's what's-on list
export const TIP = [
    "{what} is {d} from you. Worth a look.",
    "Nothing on? {what}, {d} away.",
    "Near you today: {what} ({d}).",
    "People are talking about {what}. It is {d} from where you are.",
    "{what}, {d} away. Go on, treat yourself.",
    "Spotted: {what}. {d} from here. No queue, they say.",
    "Overheard: {what} is worth the trip. {d} from you.",
    "Your day has a gap. {what} fills it. {d} away.",
    { t: "It's pouring. {what} is under a roof, {d} away.", w: ["rain", "storm"] },
    { t: "Dry spot of the day: {what}, {d} from you.", w: ["rain", "storm"] },
    { t: "Wrap up. {what} is {d} away and warm.", w: "snow" },
    { t: "Late-night find: {what}, {d} away.", h: "night" },
    { t: "Sleepless? {what} is {d} from you.", h: "night" },
    { t: "Morning tip: {what}, {d} from you.", h: "morning" },
    { t: "Out for the evening? Try {what}. {d} away.", h: "evening" },
    { t: "Sunny and clear. {what} is {d} from you.", w: "clear" },
];

// what each of the four says when you ring (then what they are doing)
export const HELLO = {
    mara: [
        "Mara. If it has wheels I can be there in ten.",
        "Still got the meter running in my head, so talk fast.",
        "You again. Go on, where to?",
        "Mara. Make it a short fare.",
        "Cab's free. Say where.",
        "I'm in traffic. Be quick, be kind.",
    ],
    dez: [
        "Dez. Speak up, there's a crane over my head.",
        "If it's heavy, I'm your man. If it's paperwork, lose my number.",
        "Dez here. Make it quick, the kettle's on.",
        "Hold on. Putting a sandwich down.",
        "Yeah? Is it a lift or a lecture?",
        "Dez. Mind the echo. I'm in a container.",
    ],
    lena: [
        "Lena. I was in the middle of a breath. Go on.",
        "One shot, one call. What is it?",
        "I'm listening. Don't waste the light.",
        "Lena. Wind's up. Keep it brief.",
        "Quick. I have a clear sightline.",
        "Speak. I'll count the pauses.",
    ],
    tomas: [
        "Tomas speaking. Is it locked? Then it's only a matter of time.",
        "I'm listening. Quietly, as always.",
        "Ah. I wondered when you'd ring.",
        "Tomas. Hold a moment. Door's open.",
        "Yes? Make it interesting. I've a kettle on.",
        "A call, at this hour? Do go on.",
    ],
};

// when two of the four meet: what the one who greets says, and what the other says back
export const GREET = [
    "Still in one piece, then.|Just about.",
    "Keeping out of trouble?|Out of sight, anyway.",
    "You owe me a drink.|Put it on the list.",
    "Seen the others?|Not since last week.",
    "Quiet today.|Give it an hour.",
    "You look terrible.|You should see the other fellow.",
    "Anyone follow you?|Always. They're not good at it.",
    "How's the head?|Where I left it.",
    "Good to see you upright.|Fewer holes, anyway.",
    "Bring snacks?|Bring a plan.",
    "What's the weather doing?|Same as everything else.",
    "Don't say it.|Say what? I'm just standing here.",
    { t: "Dez still lifting things?|Only the ones that want it.", f: "dez" },
    { t: "Lena counted my steps again.|Four thousand. You're slow.", f: "lena" },
    { t: "Tomas, did you lock up?|I always do. Twice.", f: "tomas" },
    { t: "Mara, how's the cab?|It's a car now. The firm folded.", f: "mara" },
];

// what the services close a receipt with
export const RECEIPT = {
    cab: ["Thank you for riding with us.", "Hope the ride was smooth.", "Travel safe.", "Thanks. Tips go to the driver.", "We'll see you next time."],
    mech: ["It's at the kerb. Mind the oil.", "Drive safe. We've tuned the lot.", "She's warm. Don't flood it.", "The keys are in the usual place.", "We checked the brakes. You're welcome."],
    amb: ["Take it easy for the day.", "Drink water. Rest.", "Keep your feet up.", "You'll have a bruise. Show it off.", "Mind the stairs for a few days."],
};

// the taxi fare, talking on the way (after the destination and before the drop-off)
export const TAXI_CHAT = [
    "Quiet today. Not complaining.",
    "Did you hear about the road works on the ring? Months, they say.",
    "Is it always this busy, or are you a lucky charm?",
    "Third taxi today. First one that knows the way.",
    "My dad drove cabs. Said the secret is silence.",
    "Don't tell the driver I said this, but the seats are lovely.",
    "I've got a meeting. Don't let me be late.",
    "Don't mind me. I talk on the phone with my eyes closed.",
    { t: "Rain's not helping. Take it easy on the bends.", w: ["rain", "storm"] },
    { t: "Lovely evening for it.", h: "evening" },
    { t: "Late shift? Poor you.", h: "night" },
];

// someone you give a lift to: four lines (where, then two of chat, then "here will do")
export const LIFT_SETS = [
    ["Thanks for stopping. My car gave up on the ring road.", "You drive this way every day?", "My brother says the fish are biting off the old pier.", "Along here will do fine."],
    ["You're a lifesaver. The bus never came.", "I work nights at the cannery. The smell never leaves you.", "They say it'll rain by the weekend.", "Just up here is good."],
    ["I missed the last ferry, would you believe it.", "Nice car. Is it yours?", "My cousin runs a tow yard. Says business is booming.", "Anywhere along here."],
    ["Thank you! Nobody stops any more.", "I'm going to see my mother. She worries.", "Did you hear about the fire up in the hills?", "This is me, right here."],
    ["Oh, you're an angel. My feet are in bits.", "I've lost count of the cars that drove past.", "My daughter's got a school play at six. I'll just make it.", "Stop by the lamp-post. Perfect."],
    ["Oh, thank you. I thought I'd be walking all night.", "Sorry about the dust. I've been in the fields all day.", "You ever get tired of the road?", "That corner's fine, thanks."],
    ["Bless you. My phone's dead and so's my wallet.", "You must see everything, driving round.", "Do you know a good place for breakfast around here?", "Drop me at the next light. I'll find it."],
    ["Don't mind the guitar. It's not loaded.", "I busk on the pier. Pays for the coffee, not the rent.", "Do you like music? Everyone says yes. Nobody listens.", "Here's perfect. Thanks, truly."],
];
