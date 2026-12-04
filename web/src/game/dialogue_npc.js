// What townsfolk, drivers, the police and the shopkeepers say. Written for this game.
//
// Townsfolk have a persona (suit, worker, student, elder, tourist, jogger, tough, local: from
// their face in the roster), a place (the district's kind: downtown, docks, beach, old, villas,
// industry, suburb, village, farm, ...), the weather (rain, storm, snow, fog, hazy, clear),
// the hour (morning, day, evening, night) and what the player is doing (fast, gun, wanted,
// taxi, mask). A line with a tag is said when the moment fits it: p persona, d district,
// w weather, h hour, f what the player is doing. Plain lines fill the rest (audio/deck.js).

export const PED = {
    // the player walks up to someone, calm and unarmed
    greet: [
        "Hey.", "Hi there.", "How's it going?", "Mind how you go.",
        "You lost? You look a bit lost.", "Don't mind me. Just standing.",
        { t: "Morning. Or is it?", h: "morning" },
        { t: "Evening, if you can call it that.", h: ["evening", "night"] },
        { t: "Morning. Coffee first, then talk.", h: "morning" },
        { t: "Early start, huh?", h: "morning" },
        { t: "Good morning. Don't step on the cat.", h: "morning" },
        { t: "You're up with the bin lorries.", h: "morning" },
        { t: "Morning. Bus is late again.", h: "morning" },
        { t: "Afternoon.", h: "day" },
        { t: "Lunch hour. Everyone's in a mood.", h: "day" },
        { t: "Nice day to be somewhere else.", h: "day" },
        { t: "Don't stand in the sun. Take it from me.", h: "day", w: ["clear", "hazy"] },
        { t: "Evening. Mind how you go.", h: "evening" },
        { t: "Heading home? Lucky you.", h: "evening" },
        { t: "Getting late, friend.", h: "evening" },
        { t: "Dinner's calling. Don't hold me up.", h: "evening" },
        { t: "It's late. You should be home.", h: "night" },
        { t: "Streets get strange after midnight. Keep walking.", h: "night" },
        { t: "Couldn't sleep either?", h: "night" },
        { t: "You look like you've got somewhere to be. Go on.", h: "night" },
        { t: "Wet one, isn't it?", w: ["rain", "storm"] },
        { t: "Rain. Of course it's rain.", w: ["rain", "storm"] },
        { t: "Nobody told the clouds it was Tuesday.", w: ["rain", "storm"] },
        { t: "Keep warm out there.", w: "snow" },
        { t: "Can't see my own feet in this fog.", w: "fog" },
        { t: "Hot enough for you?", w: "hazy" },
        { t: "Mind how you go. The kerbs are slippery.", p: "elder" },
        { t: "Hello, dear. Isn't it a day?", p: "elder" },
        { t: "In my day, we said good morning properly.", p: "elder" },
        { t: "You've got the look of a good kid. Or a clever one.", p: "elder" },
        { t: "Sorry. Meeting. Can't stop.", p: "suit" },
        { t: "If you're selling, I'm not buying.", p: "suit" },
        { t: "Got a minute? No, I haven't either.", p: "suit" },
        { t: "Don't mind the suit. It's not my choice.", p: "suit" },
        { t: "Shift ends at six. Can't come soon enough.", p: "worker" },
        { t: "Don't ask me for directions. I only know the way to work.", p: "worker" },
        { t: "Tired. Feet hurt. How's your day?", p: "worker" },
        { t: "Got an exam at three. Wish me luck.", p: "student" },
        { t: "Can't talk, essay due.", p: "student" },
        { t: "Ugh, Mondays.", p: "student" },
        { t: "Excuse me, is this the right way to the pier?", p: "tourist" },
        { t: "Beautiful city. Mind taking a photo?", p: "tourist" },
        { t: "I got lost twice. Maybe three times.", p: "tourist" },
        { t: "Don't stop me, I'm on a PB.", p: "jogger" },
        { t: "Fourth lap. Don't talk to me.", p: "jogger" },
        { t: "Keep to the left, mate.", p: "jogger" },
        { t: "What are you looking at?", p: "tough" },
        { t: "You want something?", p: "tough" },
        { t: "Nothing to see here.", p: "tough" },
        { t: "Smells like diesel and salt. That's home.", d: "docks" },
        { t: "Gulls have taken my chips again.", d: "beach" },
        { t: "The sea's the only quiet thing here.", d: "beach" },
        { t: "You'd never find a parking space down here.", d: "old" },
        { t: "Mind the cobbles. They bite.", d: "old" },
        { t: "Another day, another meeting. This is downtown.", d: "downtown" },
        { t: "Cars, cars, cars. Down here, you cross at your peril.", d: "downtown" },
        { t: "Quiet round here. Too quiet, some say.", d: ["suburb", "village"] },
        { t: "Lovely street. Pity about the neighbours.", d: "suburb" },
        { t: "Hills are nice. The mortgage isn't.", d: "villas" },
        { t: "Welcome to the Rustbelt. Watch your boots.", d: "industry" },
        { t: "Nobody comes out this far. Not on purpose.", d: "farm" },
        { t: "Afternoon. Nice mask. Very mysterious.", f: "mask" },
        { t: "Is that a costume? Or a statement?", f: "mask" },
        { t: "I didn't see you. I didn't see you.", f: "mask" },
    ],
    // bumped into on foot
    bumped: [
        "Hey, watch it!", "Excuse you!", "Do you mind?", "Look where you're going!", "Ow! What's your problem?",
        "Easy, pal!", "Seriously?", "Oi! Walk on your own side!",
        { t: "My coffee! That was my coffee!", p: ["suit", "worker"] },
        { t: "Mind the suit! It's rented!", p: "suit" },
        { t: "I'm on a deadline, move!", p: "suit" },
        { t: "Respect your elders, young person.", p: "elder" },
        { t: "My hip! Oh, my hip!", p: "elder" },
        { t: "Eyes on the road, not your phone!", p: "student" },
        { t: "Oh, come on. I'm filming this.", p: "student" },
        { t: "Mind my pace!", p: "jogger" },
        { t: "Pay attention!", p: "tourist" },
        { t: "Where I'm from, you'd say sorry.", p: "tourist" },
        { t: "You want to say that again?", p: "tough" },
        { t: "Watch the arms, mate.", p: "tough" },
        { t: "Great, wet shoes now.", w: ["rain", "storm"] },
    ],
    // knocked over by the player's car
    hit: [
        "Are you out of your mind?", "You nearly killed me!", "Learn to drive!", "Somebody get his plate!", "My leg! My leg!",
        "Did you see that? Did anybody see that?", "I had the right of way!", "Is that how you pass the test?",
        { t: "I'm too old for this!", p: "elder" },
        { t: "That's my good hip, you animal!", p: "elder" },
        { t: "My phone! You broke my phone!", p: "student" },
        { t: "Lawyer. I want a lawyer!", p: "suit" },
        { t: "Sue! I will sue!", p: "suit" },
        { t: "Come back here and say that to my face!", p: "tough" },
        { t: "Come on, I run every morning!", p: "jogger" },
        { t: "I'm only on holiday!", p: "tourist" },
        { t: "I've got a shift in an hour!", p: "worker" },
    ],
    // gunfire near them
    gunfire: [
        "He's got a gun!", "Run!", "Get down, get down!", "Somebody call the police!", "No, no, no!",
        "Go, go, go!", "That's a gun! That's a real gun!", "Everybody inside!",
        { t: "Not again. Not again.", p: "elder" },
        { t: "Oh, my heart!", p: "elder" },
        { t: "Don't shoot, I'm just a tourist!", p: "tourist" },
        { t: "This isn't in the guidebook!", p: "tourist" },
        { t: "Wait, is this a movie?", p: "student" },
        { t: "I'm calling. I'm calling, I swear.", p: "suit" },
        { t: "Not my shift! Not my shift!", p: "worker" },
        { t: "Keep your head down and run.", p: "jogger" },
        { t: "Idiot. You'll bring the whole street down.", p: "tough" },
    ],
    hurt: [
        "I'm hit!", "Help me!", "Ah, my arm!", "Why would you do that?", "Somebody, please!",
        "It hurts! It really hurts!", "I didn't do anything!", "Oh God, oh God.",
        { t: "Call my wife.", p: ["suit", "worker"] },
        { t: "I'm too young for this!", p: "student" },
    ],
    carjack: [
        "Hey! That's my car!", "Stop! Thief!", "Get out of my car!", "Somebody stop him!", "I just paid that off!",
        "My bag's in there!", "That's got my whole life in it!", "Give it back!",
        { t: "The registration's under my mother's name!", p: "student" },
        { t: "That's a company car! They'll kill me!", p: ["suit", "worker"] },
        { t: "My shopping's in the boot!", p: "elder" },
        { t: "Hands off the leather!", p: "suit" },
    ],
    // a car going fast past them
    speeding: [
        "Slow down!", "Idiot!", "There are kids round here!", "Do you own the road?", "Where's the fire?",
        "You'll kill someone!", "Learn to read a sign!", "Take your time. Nobody's chasing you.",
        { t: "Where's a speed camera when you want one?", p: "suit" },
        { t: "In my day, we had speed limits.", p: "elder" },
        { t: "Sheesh. Dad would've killed me.", p: "student" },
        { t: "Mind the zebra, mate!", p: ["jogger", "worker"] },
        { t: "Taxi drivers, honestly.", p: "tourist" },
    ],
    // the player has a gun up
    gunpoint: [
        "Please, I've got a family!", "Take it, take whatever you want!", "I don't want any trouble!", "Easy. Easy now.", "Put that thing down!",
        "Don't! Please don't!", "Okay, okay, I'm going.", "I didn't see anything!",
        { t: "I'm just a schoolteacher!", p: "elder" },
        { t: "My wallet's in my left pocket. Left!", p: "suit" },
        { t: "It's only a bus pass in there!", p: ["student", "worker"] },
        { t: "I paid for this phone!", p: "student" },
        { t: "I'm filming. I'm filming this!", p: "student" },
        { t: "Whatever you want, mate. Whatever you want.", p: "tough" },
        { t: "I'm just visiting!", p: "tourist" },
    ],
    // the police are after the player and people see it
    wanted: [
        "Police are after him!", "That's the one! That's him!", "Sirens. Always sirens.", "Look at him go!", "Somebody's in trouble.",
        "Get off the street!", "Not here, not today.", "Is that for him?",
        { t: "Told you this neighbourhood was going downhill.", p: "elder" },
        { t: "Wait, that's him! I saw him earlier!", p: ["worker", "student"] },
        { t: "Great. There goes the traffic.", p: "suit" },
        { t: "Chase! Film it!", p: "student" },
    ],
    // the player is in a taxi (hers, theirs: someone hails)
    taxi: [
        "Taxi!", "Taxi! Taxi!", "Hey, are you free?", "Cab! Over here!", "Is that on the meter?",
        { t: "Airport! How much to the airport?", p: ["suit", "tourist"] },
        { t: "Can you take me to the station?", p: "elder" },
    ],
    // (round 22) the scenes of street life (game/streetlife.js): the player walks up to one
    sceneBusk: [
        "Any requests? I know four songs.", "Tips keep the music going!", "Stick around, the good part's coming.", "You look like you can clap. Clap!",
        "Thank you, thank you. I'm here all day. Literally.", "This one's for the guy who just walked up.", "Hat's on the ground, friend. No pressure.",
    ],
    sceneFilm: [
        "Hold it there, please. We're rolling.", "Just a minute, we're in the middle of a take.", "Can you go round? We're filming.", "Quiet on the pavement, please!",
        "No, I can't tell you what it is. I don't know either.", "You're in the shot. Now you're not. Thank you.", "It's a commercial. For what? Nobody told me.",
    ],
    scenePhoto: [
        "Hey, you're in the picture!", "Could you take one of all of us? No? Okay.", "One more! Everybody say cheese!", "Sorry, sorry, just one second.",
        "We came a long way for this picture.", "Is this the good side of the street?",
    ],
    sceneProtest: [
        "What do we want? You know what we want!", "Join us! There's room on the pavement!", "Louder! They can't hear us at the back!", "Not today! Not ever!",
        "Whose streets? Our streets!", "Take a sign! We've got spares!",
    ],
    sceneCart: [
        "End of the line's back there, friend.", "What'll it be?", "Fresh ten minutes ago. Maybe twenty.", "Cash only. The machine's been broken since March.",
        "Best on this street. Only one on this street.", "You want onions with that?",
    ],
    sceneWedding: [
        "Isn't she lovely?", "To the happy couple!", "I always cry at these.", "Mind the confetti!", "Are you with the bride or the groom?", "Twenty years I've known him. Never seen him in a tie.",
    ],
    sceneBus: [
        "Twenty minutes I've been here.", "It says four minutes. It always says four minutes.", "Has the bus been? You see it go by?", "Should have walked.",
        { t: "In my day the bus came when it said it would.", p: "elder" },
    ],
    sceneArgue: [
        "Stay out of it!", "Nobody asked you!", "This is between me and him.", "Great, now there's an audience.", "You want some too?", "Forget it. Just forget it.",
    ],
    // the player has a mask on
    mask: [
        "What's with the mask?", "Nice look. Very subtle.", "Are you a robber or a mime?", "I've seen that on the news.", "It's not Halloween.",
        "Take that off before somebody calls someone.", "I didn't see anything. I never do.",
        { t: "The cops will love that.", p: "tough" },
        { t: "Are you shooting a film?", p: "tourist" },
        { t: "I knew a bank robber who dressed like that.", p: "elder" },
    ],
    // chatter about the weather, said unprompted to nobody
    weather: [
        "Weather's doing its thing.", "Typical.", "You could set your watch by the clouds.", "Not the day for a picnic.", "Who checks the forecast anymore?",
        "I miss spring.",
        { t: "Rain again. My socks are never dry.", w: ["rain", "storm"] },
        { t: "That thunder's right overhead.", w: "storm" },
        { t: "I knew I should have taken the umbrella.", w: ["rain", "storm"] },
        { t: "Drizzle's the worst. It isn't even trying.", w: "rain" },
        { t: "Don't walk under the signs. They fly off.", w: "storm" },
        { t: "Gloves, scarf, hat. Why do I live here?", w: "snow" },
        { t: "Snow on the pavement. My knees hate this.", w: "snow" },
        { t: "Nice for the kids, awful for the bins.", w: "snow" },
        { t: "Fog's thick. I walked into a lamp-post.", w: "fog" },
        { t: "Can't see two cars ahead. Spooky.", w: "fog" },
        { t: "It's like walking in soup.", w: "fog" },
        { t: "The heat's making me crazy.", w: "hazy" },
        { t: "Ice cream. Now. Anyone?", w: "hazy" },
    ],
};

// People in cars (and at the kerb with a car): the driver says it to the player's car
export const DRIVER = {
    // the player's car hits theirs
    crash: [
        "What the hell?", "You hit me! You actually hit me!", "Are you blind?", "My car! Look at my car!", "Pull over! Right now!",
        "That's a new bumper, you know.", "I'm calling my insurer!", "Did you even look?",
        { t: "I just had it valeted!", p: "suit" },
        { t: "My grandkids' seats are in the back!", p: "elder" },
        { t: "It's a hire car. They'll kill me.", p: "tourist" },
        { t: "I've got a delivery to make!", p: "worker" },
        { t: "Come out here and say that!", p: "tough" },
    ],
    // the player's car cuts across theirs
    cutoff: [
        "Whoa! Watch it!", "Where did you learn to drive?", "Indicators, mate! They're free!", "You nearly had my wing mirror!", "There's a lane for that!",
        "I'm on the horn, can you hear?", "Madness. Pure madness.",
        { t: "I've got a baby in the back!", p: ["elder", "worker"] },
        { t: "Learner plates would suit you.", p: "suit" },
        { t: "Rude. Very rude.", p: "elder" },
        { t: "Dead man driving!", p: "tough" },
    ],
    // honks back at the player who honked
    honk: [
        "Yeah? Yeah? Same to you!", "Patience, pal!", "What do you want, a parade?", "I'm going, I'm going!", "It's green, not magic.",
        "Hold your horses!",
    ],
};

// The police: shouted from the car, on foot, on the radio
export const COP = {
    // the wanted level rises
    rise: [
        "Police! Stop right there!", "Pull over, now!", "Hands where I can see them!", "Suspect is on the move!", "Drop the weapon!",
        "You are under arrest!", "Requesting backup, suspect is armed!", "Stay down!", "Stop the vehicle!",
        "That's far enough. Out of the car!", "Dispatch, he's running. Repeat, running.",
        { t: "Drop it! Drop the gun, now!", f: "gun" },
        { t: "Armed suspect! Show me your hands!", f: "gun" },
        { t: "Slow down or we will box you in!", f: "fast" },
        { t: "Step out of the vehicle with your hands up!", f: "car" },
        { t: "He's in a stolen vehicle. All units.", f: "stolen" },
    ],
    // officers on foot, now and then, while the chase goes on
    foot: [
        "Don't make me chase you!", "On your knees!", "Stay where you are!", "I said stop!", "Put your hands on your head!",
        "We know who you are!", "There's nowhere to go!", "Cover the exits!", "Clear on the left!",
        "He's heading for the alley!",
        { t: "Hold it, or we'll shoot!", f: "gun" },
    ],
    // from a car, as the chase goes on
    chase: [
        "He's turning left! Left!", "Don't lose him!", "All units, he's on the move.", "Box him in at the junction.", "Stay on his tail.",
        "We have visual.", "I'm right behind him.", "Cut him off at the bridge!",
    ],
    // the radio, when the stars go
    lost: [
        "Lost visual on the suspect.", "All units, suspect is gone. Stand down.", "We lost him. Back to patrol.",
        "Suspect has left the area. Resume patrol.", "No further contact. Close the incident.", "He's slipped the net. Back to base.",
    ],
    // the radio, when the stars rise
    dispatch: [
        "All units, we have a wanted suspect in the area.", "Dispatch to units, respond. Suspect is on foot.",
        "Units in the vicinity, we have a report of shots fired.", "Be advised, suspect is considered dangerous.",
        "All units, possible stolen vehicle. Proceed with caution.", "Code three. All units respond.",
    ],
    // busted
    arrest: [
        "That's it. You're coming with us.", "Hands behind your back. Now.", "You have the right to remain silent.",
        "We've got him. Suspect in custody.", "Easy. Don't make this worse.", "Stand still. Don't move.",
    ],
};

// Shopkeepers, barbers and the rest. Said as you come in (greet), after a good sale (thanks), or when asked (ask).
export const SHOP = {
    clothes: [
        "Take your time. The mirrors are honest.", "Anything catches your eye, shout.", "Fitting rooms at the back. Don't sit on the stock.",
        "New in this week. Don't touch the red one.", "We have it in your size. Maybe.", "Browse away. Just don't bleed on anything.",
        { t: "The cut is everything. Everything.", p: "designer" },
        { t: "You look like someone who appreciates a good lapel.", p: "designer" },
        { t: "Welcome to {shop}. Our prices are not a negotiation.", p: "designer" },
        { t: "Our budget range is round the back. Sorry.", p: "budget" },
        { t: "Three for the price of two, this week only.", p: "budget" },
        { t: "Everything on the rail's half price. Mostly.", p: "budget" },
    ],
    barber: [
        "Just a trim, or are we making a statement?", "Sit. Don't move. I've got scissors.", "The usual? Or something you'll regret?",
        "I'll try not to nick the ear.", "Take a seat. I have opinions.", "Short back and sides is a cry for help.",
        "You came to the right chair.",
    ],
    tattoo: [
        "Sit down. It'll hurt. That's the point.", "Don't flinch. I'm not erasing mistakes.", "Pick a design. Or tell me a story.",
        "You'll want to think about this. Nobody does.", "Ink lasts longer than relationships.", "What are we marking today?",
        "I only do things I'd put on myself.",
    ],
    mask: [
        "Nice mask. Very anonymous.", "We don't do refunds on masks. For obvious reasons.", "Don't tell me what you want it for.",
        "Fancy dress party, is it? Of course it is.", "Smile. Nobody will know.", "Take your time. Nobody's looking.",
    ],
    rich: [
        "Welcome back. We saved the good ones for you.", "May I offer a drink while you decide?", "For you, a private fitting.",
        "Our best pieces are in the back. Please.", "A pleasure. As always.",
    ],
    thanks: [
        "Suits you.", "Good choice. Wear it well.", "Thanks. Do come again.", "That one's a keeper.", "Walk tall in that.",
        "You'll have people asking where you got it.",
        { t: "A pleasure. Do come again.", f: "big" },
        { t: "Excellent taste, if I may say.", f: "big" },
    ],
    gun: [
        "Don't point it at the ceiling. Or me.", "No questions today. That's the deal.", "I don't sell to anyone who looks nervous. You're fine.",
        "Everything's legal, as far as I know.", "Dry-fire only inside. Keep your finger off.", "Careful. That one has a mind of its own.",
    ],
    hardware: [
        "Looking for something to break or something to fix?", "Everything's on the shelf. Or in the back.", "You can't go wrong with a good crowbar.",
        "Locks are two aisles down. Keys are optional.", "Cash only. For tools like these.", "Don't ask what the petrol's for. I won't.",
    ],
    dealer: [
        "She's got a lovely engine. Listen to that.", "Lease or buy? Or just look?", "Don't kick the tyres. They're new.", "I can do better on the price. Not much, but better.",
        "Test drive? Don't scratch her.", "That one only has two owners. Both careful.",
    ],
};

// A going-out place: the doorman, the barman, the keeper
export const VENUE = {
    bar: [
        "What'll it be?", "Tab's open. Don't make me regret it.", "Kitchen shuts at ten. Drinks don't.", "Sit anywhere. Not on the piano.",
        "Just ask for the usual. I'll pretend I know it.", "Ice is extra. Joke. Mostly.",
        { t: "Quiet night. Enjoy it while it lasts.", h: ["morning", "day"] },
        { t: "Busy tonight. Elbows out.", h: ["evening", "night"] },
    ],
    club: [
        "Hands stamped. In you go.", "Cloakroom's two dollars. Don't lose the ticket.", "No flash. No fights. No names.", "Mind the floor. It's sticky.",
        "Drinks upstairs. Dancing down.", "Bass will find you.",
    ],
    gym: [
        "Wipe the bench. Always.", "Towels are free. Dignity isn't.", "Shower's at the back. Hot, sometimes.", "Don't grunt. Lift.",
        "New here? We all were.", "Lockers are the left side. Padlock's your problem.",
    ],
    bowling: [
        "Shoes. Size?", "Lane four's free. It pulls to the left.", "Don't bowl overarm. Not again.", "Gutters are free. Dignity's extra.",
        "Strike gets you a free fizzy drink. Allegedly.", "Pick a ball. Not the pink one. That's mine.",
    ],
    arcade: [
        "Tokens are on the counter.", "Keep your hands off the cabinet. And your elbows.", "High scores are on the wall. Beat them.", "Don't kick the machine. It remembers.",
        "No refunds on lost games.", "If it eats your coins, I didn't see it.",
    ],
    cinema: [
        "Popcorn's fresh. Mostly.", "Screen two's the quiet one.", "Turn the phone off. I'm serious.", "Seats are a lottery. Pick fast.",
        "The film's long. The seats aren't.", "Don't spoil it. I haven't seen it.",
    ],
};

// Little jobs and the people in them
export const JOB = {
    // the taxi fare names the place
    taxiAsk: [
        "and step on it.", "no rush. Just keep it smooth.", "I'm late already.", "mind the bumps, please.", "the quick way, if you know it.",
        "and don't talk to me. Please.", "and turn the radio down.", "and if you take the long way, I'll know.",
        "and the meter had better be honest.", "please, I've got a train.",
    ],
    taxiRough: [
        "Where did you learn to drive?", "I want to get out. Now.", "Never again.", "That's my lunch back in my throat.", "Are you doing this on purpose?",
        "I'm filing a complaint. Several.", "Slow down! Slow! Down!",
        { t: "I get carsick, you know.", p: "elder" },
        { t: "I'm paying for this?", p: "suit" },
    ],
    taxiThanks: [
        "Smooth ride. Keep the change.", "Thanks, driver.", "That was quick. Here you go.", "Cheers. Have a good one.", "Spot on. You know the roads.",
        "Better than the app. Don't tell the app.", "Five stars. Maybe six.", "Best fare I've had all week.",
        { t: "You're a gentleman. Or lady. Whichever.", p: "elder" },
        { t: "Do you take a card? No? Here's cash.", p: "suit" },
    ],
    taxiNoTip: [
        "Here. No tip.", "Take it. And don't expect a rating.", "That's the meter. Nothing more.", "Next time, brake earlier.",
        "I'll walk next time.", "I won't be asking for you again.",
    ],
    // a passenger who is being driven talks to the driver (the lift)
    lift: [
        { t: "Nice weather for a lift.", w: "clear" },
        { t: "Thanks for stopping. Everyone else drove past.", p: ["worker", "suit"] },
        { t: "Don't mind me. I'll just look out of the window.", p: ["student"] },
        { t: "Been walking since six. My feet are done.", p: ["worker"] },
        { t: "My car died this morning. It's a long story.", p: ["suit", "local"] },
        { t: "People round here don't stop anymore. Bless you.", p: ["elder"] },
        { t: "Is this seat clean? Joke. It's fine.", p: ["tourist", "student"] },
        "Left at the lights. Then straight on. Then I'll tell you.",
        "Mind the speed bumps. I don't like speed bumps.",
        "You've got a nice car. Is it yours?",
        "Radio's fine. I'm not fussy.",
        "Last month, my brother's car went on fire. Ha.",
    ],
    // the bus: people getting on
    busBoard: [
        "Morning, driver.", "Cheers.", "Twenty-three, right? Not the twenty-four?", "Hold the door, hold the door!", "Is this the one for the market?",
        "Thanks. Back of the bus is quieter.", "Same time tomorrow, driver.", "Don't wait for the other one. She's always late.",
        { t: "Mind the step, dear.", p: "elder" },
    ],
    busLate: [
        "You're late. Again.", "I've been standing here twenty minutes.", "Ten past! I'll miss the meeting.", "The timetable is a work of fiction.",
        "Don't tell me. Traffic.", "I nearly gave up.",
    ],
    // the patient in the paramedic's rig
    patient: [
        "Is it bad? Tell me it isn't bad.", "Please. Hurry.", "I can't feel my fingers.", "It's cold. Why is it cold?", "Stay with me. Talk to me.",
        "Just breathe. I'll be fine.", "My head. My head.", "Don't let them cut my jacket.",
    ],
    patientThanks: [
        "Thank you. Thank you.", "You saved my life.", "I'll never forget this.", "You were quick. Really quick.", "Good driving. Good everything.",
        "I owe you a drink.", "Don't tell my wife how bad it was.",
    ],
    // the stranded driver and the tow
    stranded: [
        "It just died on me. Could you push it to the lay-by up ahead?", "Engine's gone. Could you give it a shove?", "Not again. Not today.",
        "Thank goodness. I've been standing here an hour.", "I've called the garage. They said tomorrow.",
    ],
    strandedTow: [
        "A tow truck! Could you take it to the yard for me?", "Is that the tow? Bless you.", "The garage is on the other side of town. Please.",
        "It's the gearbox. Always the gearbox.", "I've never been so glad to see a flatbed.",
    ],
    strandedThanks: [
        "That will do. Thank you, you're a star.", "Brilliant. I owe you one.", "You've no idea how much this helps.", "God bless. And I mean it.",
        "Cheers, mate. Drinks on me.", "I'd have been here all night.",
    ],
    // the robber, the keeper, the one on the run
    keeperShout: [
        "Stop! Thief!", "He took the till! Somebody stop him!", "After him!", "He's got my takings!", "Call the police! Call them now!",
        "Not the cash box! Anything but the cash box!",
    ],
    keeperThanks: [
        "Bless you! Here, take this for your trouble.", "You're a hero. A proper hero.", "Take it. Please. It's the least I can do.", "I'll tell everyone about you.",
        "Honest to God, I thought I'd lost everything.",
    ],
    surrender: [
        "All right, all right! I give up!", "Don't shoot! I'm done!", "I quit. I quit!", "Okay. You win.", "Take me in. I'm too tired.",
        "It was a bad idea. I knew it was a bad idea.",
    ],
    drunk: [
        "I'm fine, officer. Only had the two.", "Honestly, I'm perfectly sober.", "Three. Three drinks. Maybe four.", "Walking in a straight line? Watch this.",
        "It's the road that's bent. Not me.",
    ],
    fighter: [
        "Who asked you? Come on, then!", "Stay out of it!", "He started it!", "Mind your own business!", "You want some too?",
    ],
    fighterDone: [
        "All right, all right. It's over.", "We're done. We're done.", "It was a misunderstanding.", "Fine. Fine. Walk away.", "Not worth it.",
    ],
    bounty: [
        "You picked the wrong street.", "You'll regret this.", "Do you know who I am?", "I'll be out by morning.", "Run. Just run.",
    ],
    owner: [
        "{name}! There you are! Thank you, thank you.", "Oh, you found {name}! I'm so grateful.", "{name}, you silly thing. Come here.",
        "I thought I'd lost {name}. I didn't sleep.", "Bless you. {name} never runs off. Never.",
    ],
};
