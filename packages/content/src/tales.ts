/**
 * The story of Momolumi, told by the friends themselves.
 *
 * The thread that runs through it: the cottage belonged to Momo, who sewed, baked and mended for twenty little friends.
 * "Momolumi" is her word for the small light a home gives off when everyone in it is loved. When she went to help her
 * sister at the lighthouse across the bay, the friends wandered off and the light went out. Every friend carries one
 * stitch of it. Hearing a friend's whole story (a chapter for each Bond level) lights it again; with all twenty lit,
 * the house glows, and Momo can see it from the other side of the water.
 */

export interface Chapter {
  title: string;
  text: string;
}

/** The opening, one card at a time. */
export const OPENING: Array<{ text: string; scene: 'lane' | 'dark' | 'snug' | 'letter' }> = [
  { scene: 'lane', text: 'At the end of a lane that nobody remembers planting, there is a little cottage.' },
  { scene: 'dark', text: 'It used to glow. Not the lamps: the house itself. There is an old word for that, for the small light a home makes when everyone in it is loved. The word is momolumi.' },
  { scene: 'snug', text: 'Then the house fell quiet, the friends who lived there wandered off one by one, and the light went out. Nearly everyone left. Somebody was still asleep on the softest spot.' },
  { scene: 'letter', text: 'Dear you,\n\nThe key is under the blue pot. Make the place cosy, leave the door open, and they will find their way back. There were twenty of them, once.\n\nBe patient with the stairs.\n\nM.' },
];

/** The ending, once all twenty lights are lit. */
export const ENDING: string[] = [
  'It happened on an ordinary evening. Somebody was washing up. Somebody else was pretending to help.',
  'Then Snug opened both eyes, which Snug never does, and said: “Oh. It’s on.”',
  'It was not the lamps. It came from the curtains and the crumbs and the crooked shelf. It came from twenty small stitches, all at once. The whole house was glowing.',
];

export const LAST_LETTER = 'My dears,\n\nI was putting the kettle on when my sister shouted from the top of the lighthouse. There was a new light across the bay. Small, warm, a bit crooked. I knew it at once.\n\nYou found all of them. I only ever sewed them. You made them a home.\n\nI have told the ferry to keep a seat for Sundays. Save me the chair by the window.\n\nAll my love,\nMomo';

export const TALES: Record<string, [Chapter, Chapter, Chapter, Chapter, Chapter]> = {
  snug: [
    { title: 'The softest spot', text: 'I have tested every surface in this house. The stairs are a four. The bath is a two, unless there are towels. This bed is a ten. You may sit on the corner, if you sit quietly.' },
    { title: 'Not asleep', text: 'People think I am asleep. Mostly I am listening. I know that Tinker sings when a screw goes in straight, and that you stand in the doorway sometimes, just to look. That is my favourite sound.' },
    { title: 'The last one', text: 'When the others left, they each said, “Coming, Snug?” I said, “In a minute.” Then it was quiet for a very long minute. Somebody had to keep the spot warm.' },
    { title: 'A secret about naps', text: 'I did not stay because I was sleepy. I stayed because I was afraid that if everyone went, the house would think it had done something wrong. So I told it stories. I did the snoring for company.' },
    { title: 'Snug’s light', text: 'Momo sewed my eyes half shut. She said, “That way you’ll always be nearly dreaming.” And she put something in with the last stitch, small and warm, and told me to keep it somewhere soft. I have. You can have it back now. You’re home.' },
  ],
  tinker: [
    { title: 'Almost anything', text: 'I can fix almost anything. The word “almost” is there because of the toaster. We do not discuss the toaster.' },
    { title: 'Keys', text: 'I have four hundred and eleven keys. Three of them open things. The rest are for doors I have not met yet. It would be rude to turn up without one.' },
    { title: 'Squeak', text: 'The third stair squeaks. I could mend it in a minute. But Momo used to come down for a glass of water at night, and that squeak meant she was up, and I could stop worrying. So I oil all the other stairs.' },
    { title: 'The one I couldn’t mend', text: 'When the light went out I took the whole lamp to bits. Then the next lamp. Then the switch, the wire and the wall. Everything worked. That was the worst part. Nothing was broken, and it was still dark.' },
    { title: 'Tinker’s light', text: 'I found it. I was looking for a washer, and there it was, sewn under my own pocket: one stitch that is warm when you touch it. All that time with my tools out, and it was me. Hold the torch, would you? I’d like to do this one properly.' },
  ],
  mischi: [
    { title: 'Evidence', text: 'I did not take your left sock. But if I had, it would be behind the clock, folded, with a daisy in it. Hypothetically.' },
    { title: 'Rules of mischief', text: 'One: nobody cries. Two: everything goes back. Three: it goes back better. Anyone can do a prank. Doing one that makes someone’s whole Tuesday takes skill.' },
    { title: 'The great biscuit robbery', text: 'I once stole an entire tin of biscuits from Momo. She followed the crumbs to my hiding place, sat down in it, and ate one with me. She said, “You could have just asked.” I said, “Where’s the fun in that?” She laughed until her glasses fell off.' },
    { title: 'A prank that went wrong', text: 'When everybody started leaving, I hid their suitcases. I thought it would be funny. Then I thought it might work. Patcha found me in the cupboard, sitting on all of them. That is the only time I broke rule one.' },
    { title: 'Mischi’s light', text: 'Look behind your ear. Ha! It was there the whole time. No, don’t laugh, it’s real, feel it. Momo hid it under my star, where I’d be sure to find it last. Best prank anyone ever pulled on me. Here. I’m giving it back better.' },
  ],
  glim: [
    { title: 'Passing by', text: 'I was only passing. I am usually only passing. But your window was open, and it looked like the kind of room where nobody would mind if I floated.' },
    { title: 'How to sleep up there', text: 'The sky is very big and nobody tucks you in. You find a cloud and hold on. Here, somebody put a blanket over me last night, and it stayed on, even though I was three feet off the ground. Was that you?' },
    { title: 'Counting', text: 'I used to count the lights in the valley before I went to sleep. Forty-one, and then yours, last, because it was the warmest. One night I counted forty-one and had to start again. I counted all night.' },
    { title: 'Too bright', text: 'I worry that I am not a real star. I asked one once, and it didn’t answer, which could mean anything. Mopey says real stars are very far away and can’t hold your hand, so I am the better sort. I think about that a lot.' },
    { title: 'Glim’s light', text: 'I kept mine lit the whole time, a tiny bit, so the others could find the way home in the dark. I didn’t tell anyone. I thought it was too small to count. Will you count it? Forty-one. And then yours.' },
  ],
  bloomi: [
    { title: 'Manners', text: 'Say good morning to the fern. No, properly. It had a difficult Wednesday.' },
    { title: 'What they say', text: 'Everybody asks what plants talk about. Weather, mostly. And who has been leaning on whom. The ivy is a dreadful gossip. I never repeat any of it, except that the ivy likes you.' },
    { title: 'Momo’s garden', text: 'Momo planted in crooked rows. I said, “You’ve gone off the line.” She said, “So do rivers.” Every seed came up anyway, all leaning together, like people listening to a good story.' },
    { title: 'The year nothing grew', text: 'The garden went brown after she left, and I hummed until I had no hum. I thought I’d lost the knack. Bulbs do that, you know. They go right down into the dark and look exactly like nothing. They’re not nothing. They’re waiting.' },
    { title: 'Bloomi’s light', text: 'Dig here. Gently, with your fingers. I buried my light the day she went, because I didn’t know what else to do with it. And look at it. Look! It’s got roots.' },
  ],
  mopey: [
    { title: 'Forecast', text: 'It’s going to be sunny all day. I’m sorry. I just thought you should hear it from a friend.' },
    { title: 'A good window', text: 'People say “Cheer up”, as if up is the only direction. I like it down here. It’s quiet, and you can hear the gutters. Sit with me. We don’t have to fix anything.' },
    { title: 'Puddles', text: 'Momo never told me to come in out of the rain. She came out. She had one yellow boot and one green one, and she said, “Well, show me a good puddle then.” Nobody had ever asked me that before.' },
    { title: 'The sunny day she left', text: 'It should have rained. It was bright and blue, and everybody was waving, and I was furious with the sky. I’ve been a bit cross with it ever since. I think I was really just cross.' },
    { title: 'Mopey’s light', text: 'You know when it’s raining and somebody has a lamp on, and you see it from outside? That’s the best thing there is. You can’t have that without the rain. Here’s my light. I kept it for a wet day. I’d like to be on the inside of it this time.' },
  ],
  pippo: [
    { title: 'Express', text: 'Delivery for you! It’s me! Sign here! You don’t have a pen? I’ll get a pen! Don’t go anywhere!' },
    { title: 'Return to sender', text: 'I posted myself eleven times. I went to a bakery, a boat, and a man called Geoffrey. Lovely people. But they all looked at the label and said, “This isn’t us.” I’d rubbed the address off, you see. From hugging it.' },
    { title: 'The round', text: 'In the old days I did the morning round. One letter to every friend, every day. Momo wrote them. Half of them only said “Good morning, don’t forget your scarf.” Nobody ever threw one away.' },
    { title: 'Undelivered', text: 'There’s a letter at the bottom of my bag. It’s been there since she left. I read the front a hundred times and I couldn’t work it out, because all it said was “Home.” And I didn’t know where that was any more.' },
    { title: 'Pippo’s light', text: 'I worked it out. It’s here. It’s THIS. I ran round the whole house twice to be sure. So, delivery for you, and there’s a light in it, and no pen needed. Sorry it’s late. It’s the most important one I’ve ever carried.' },
  ],
  hush: [
    { title: '…', text: '… … … Oh. You waited. Most people fill the gap. Thank you.' },
    { title: 'What the moon says', text: 'You asked what the moon and I talk about. Small things. Which owl is in a mood. Where the tide has got to. I do most of the listening. So does the moon. It works very well.' },
    { title: 'The quiet drawer', text: 'Momo kept a drawer with nothing in it. She said a house should have somewhere to put a quiet moment. When it was all too loud, I used to climb in, and she would close it almost all the way, and leave a gap for the light.' },
    { title: 'Louder than noise', text: 'I always wanted the house to be quieter. Then it was. I sat in my drawer and listened as hard as I could, and there was no gap of light, and I would have given anything for somebody to drop a saucepan.' },
    { title: 'Hush’s light', text: 'Come close. Closer. It’s in my sleeve. I have been whispering to it every night so it wouldn’t feel alone. I’m going to say the next bit out loud, and I’ve been practising. … Welcome home.' },
  ],
  patcha: [
    { title: 'The green one', text: 'This patch is a picnic. This one is a bramble. This one is a bramble on the way back from the same picnic. Ask me about any of them. I have all afternoon, and so, I think, do you.' },
    { title: 'Mended', text: 'The young ones worry about getting torn. I tell them, a tear is just a place where somebody is going to be kind to you. It hasn’t happened yet, that’s all.' },
    { title: 'First stitches', text: 'I was the first. Momo was seven, and she’d never sewn a thing. One of my arms is on backwards. Years later she could have fixed it, easily. She asked me if I minded. I said I’d be lost without it.' },
    { title: 'What I told them', text: 'When they all came to me with their bags packed, they said, “What do we do, Patcha?” And I said, “Go and see something.” I smiled and waved till the last one was round the bend. Then I got into the chest and closed the lid. You found me there. You know the rest.' },
    { title: 'Patcha’s light', text: 'She made it with the scraps, dear. A bit of light left over from every evening: lamplight, firelight, the light under a door. She cut it into twenty and sewed one into each of us, so we’d never be without a home to come from. This one’s mine. It’s a little worn. The best ones are.' },
  ],
  luma: [
    { title: 'Already here', text: 'When did I arrive? I don’t think I did. I think you turned around, and that’s when I was.' },
    { title: 'What houses wish for', text: 'Houses don’t wish for much. A dry roof. A reason for the kettle. Somebody who knows which light switch does nothing. They wish very quietly, so you have to be quite happy to hear it.' },
    { title: 'Before', text: 'I remember the sewing room. I had no shape then. I was only the feeling in it, when it was late, and the needle was going, and somebody small had fallen asleep on the fabric. Momo looked up once and said, “There you are.”' },
    { title: 'While it was dark', text: 'Where does a light go when it goes out? I can tell you, because I went. It goes into everything it ever shone on, and it waits. I was in the curtains. I was in the button tin. I was in Snug, mostly.' },
    { title: 'Luma’s light', text: 'I don’t have a light to give you. I think I am one. All the others have a stitch of me, and when you have heard them all, I will be whole. Isn’t that funny? You’ve been putting me together this entire time. One cup of tea after another.' },
  ],
  crumb: [
    { title: 'Loaves', text: 'You’ve been gone one and a half loaves. That’s about three hours. I kept the crust for you. The crust is the best part, and I won’t hear otherwise.' },
    { title: 'Flour', text: 'I’ve tried being clean. I had a bath, and I made dough. We don’t know how. Pekoe says I am simply at peace with flour. I think flour started it.' },
    { title: 'The first loaf', text: 'My first loaf was flat as a hat. Momo put it on the table anyway, on the good plate, and cut it in slices so thin you could see through them, and said, “Crisp!” Everybody had seconds. I’ve never made one as good.' },
    { title: 'Bread for nobody', text: 'After she’d gone I baked every day for a week. Twenty rolls, out of habit. They went hard on the table, one plate after another. So I packed one in my apron and went looking for the smell of somebody else’s kitchen. It took me a thousand loaves to find yours.' },
    { title: 'Crumb’s light', text: 'You know how you save a bit of today’s dough to start tomorrow’s? That’s what this is. Momo gave me the starter. It’s a light, but it works the same way: you have to keep feeding it, and you have to give half away. This is your half.' },
  ],
  whisk: [
    { title: 'Round and round', text: 'Hello! Is that a bowl? What’s in the bowl? Is it allowed to be faster? It’s faster now! You’re welcome!' },
    { title: 'Still', text: 'Mallow asked me to sit still for one whole minute. I got to nine. Nine is a lot! On nine I noticed that the window has a bird in it. Has it always had a bird in it?' },
    { title: 'Meringue', text: 'Momo taught me stiff peaks. You go and go and your arm falls off, and nothing happens and nothing happens, and then you lift up and it stays! She held the bowl over her own head to prove it. It was not quite ready. We laughed so much we had to start again.' },
    { title: 'Why I stir', text: 'When you stop stirring, things settle. And when things settle, you can see how many chairs are empty. So I thought, I just won’t stop, then. I’m telling you quickly so it doesn’t settle.' },
    { title: 'Whisk’s light', text: 'I sat still for a whole minute today. I did! And when I got to sixty, there was this warm thing going round and round in the middle of me, all by itself, and I wasn’t even stirring it. I think it’s supposed to do that. Do you want to hold it? Careful. It tickles.' },
  ],
  mallow: [
    { title: 'Sit', text: 'You look like you’ve been standing up all day. Lean on me. It’s what I’m for. I don’t flatten, I’ve checked.' },
    { title: 'Problems', text: 'I don’t solve problems. I sit next to them. After a bit they usually look quite small, and slightly embarrassed.' },
    { title: 'Cocoa', text: 'Momo made the cocoa, and I was in charge of sitting in it. That’s a joke. I was in charge of carrying it up to whoever was still awake. You learn a lot about a house by who’s still awake.' },
    { title: 'Somebody to be soft for', text: 'I’m not sure I was ever brave. When everyone was sad I knew exactly what to do. Then there was nobody left to be sad but me, and I didn’t know how to sit next to myself.' },
    { title: 'Mallow’s light', text: 'Here. I’ve kept it in the middle, where it’s squishiest. Nothing’s ever bumped it. Would you do something for me first, though? Would you sit here? No, I’m all right. I’d just like to know what it’s like.' },
  ],
  pekoe: [
    { title: 'The second cup', text: 'The first cup is for the house. I pour it by the window and nobody drinks it. The second is for you. Please. It is exactly warm enough.' },
    { title: 'Four minutes', text: 'People ask how I am so calm. Tea takes four minutes. You can’t hurry it, and you can’t do it for someone else. Four minutes, several times a day, for many years. That is the whole secret.' },
    { title: 'Her chair', text: 'Momo took hers with too much milk. I never said so. On the last day I made it just the way she liked it, far too pale, and she said, “You’ve always thought this was dreadful, haven’t you?” I said, “Yes.” It was a very good cup of tea.' },
    { title: 'Twenty cups', text: 'I still laid out twenty cups after the others had gone. I knew they weren’t coming. I think it was my way of not being calm.' },
    { title: 'Pekoe’s light', text: 'I poured twenty cups today and every one was taken. Sprinkle spilled two. It was the most beautiful noise. Afterwards I looked into the pot, and this was at the bottom. I suppose it has been steeping. It is exactly ready.' },
  ],
  jammy: [
    { title: 'One for me', text: 'Two for the basket, one for me. Two for the basket, one for me. Oh, hello! Three for me, we’re celebrating.' },
    { title: 'Sticky', text: 'I’ve left a paw print on every door in this house. Patcha says it’s a good thing, because nobody could ever wonder if I was here.' },
    { title: 'The jam war', text: 'Momo said blackberry. I said strawberry. It went on for eleven summers! We had a judge. It was Snug. Snug fell asleep both times with a spoon in, so nobody won, and we had to keep making jam.' },
    { title: 'The last jar', text: 'There was one jar left from the last summer. I carried it all the way to the hills and never opened it. I thought, if I eat it, it’s over. Then one morning I thought, if I don’t eat it, what’s it for?' },
    { title: 'Jammy’s light', text: 'So I opened it, and it was blackberry. Hers! She’d swapped the label. She’d won! And right at the bottom, under the last spoonful, was this. Lick the spoon, and then you can have it. That’s the rule. I’ve just made it up.' },
  ],
  dumple: [
    { title: 'Lid, please', text: 'Mm. You’re letting the steam out. In or out? In. Good. Mind my foot.' },
    { title: 'Folded', text: 'I have eighteen folds. Each one took somebody’s thumb. If you ever feel that you’re a bit much trouble, remember that somebody looked at a round thing and thought, “I’ll give it eighteen folds.”' },
    { title: 'New Year’s', text: 'Once a year everybody squeezed round the one table and folded till midnight. Tinker’s were perfect. Mischi’s had buttons in. Momo’s were lumpy. Mine was me. I was last off the tray, and she said, “This one’s too nice to eat. This one can stay up.”' },
    { title: 'Cold', text: 'A steamer isn’t warm by itself. I hadn’t known that. I’d always thought it was just a warm place. It took me one night to find out that somebody had been getting up to put the water on.' },
    { title: 'Dumple’s light', text: 'You got up last night and put the water on. I heard you. I pretended to be asleep, because I didn’t want to spoil it. Lift up this fold. No, the next one. It’s in there. I’m not cold any more, so I don’t need to hold on to it so tight.' },
  ],
  sprinkle: [
    { title: 'PARTY', text: 'It’s your party! What for? For Saturday! It’s not Saturday? Then it’s for NEARLY Saturday!' },
    { title: 'Reasons to celebrate', text: 'I’ve got a list! Finding both socks. A really round stone. When the bath’s the right hot on the first go. Mopey smiled on Thursday. I had to go and run round the garden.' },
    { title: 'Everybody’s birthday', text: 'Felt friends don’t have birthdays, so Momo gave us all the same one and called it “Today”. If you woke up and said, “Is it Today?” she had to check the calendar, and it always was! Every single time! Nobody ever worked out how she did it.' },
    { title: 'After the party', text: 'You know when everyone’s gone home, and there’s one balloon? I’m the one who can’t look at it. I don’t tell people that. I just start planning the next one really fast.' },
    { title: 'Sprinkle’s light', text: 'I’ve been saving it for the best party ever. I kept thinking, not this one, the next one. And then this morning there was toast, and everybody was there, and somebody had jam on their ear. And I thought, oh! It’s Today! So here! HERE! Happy Today!' },
  ],
  toffee: [
    { title: 'A fair trade', text: 'One sweet, one story. Those are my rates, and I have never lowered them. For you? One sweet, and you can owe me.' },
    { title: 'Stock', text: 'I’ve traded for a captain’s lie, half a love story, and a joke so old it had moss on it. The best I ever had was from a child who said, “Once there was a dog. The end.” I think about that dog constantly.' },
    { title: 'My first customer', text: 'Momo paid me a button for a humbug and told me I’d undercharged. Then she sat on my crate for an hour and taught me to haggle. By the end I’d sold her the crate. She said, “Good. Now you’ll never go hungry.” She carried that crate home.' },
    { title: 'The one I wouldn’t sell', text: 'They offered me silver for it at the Moonlit Market, more than once. “What’s that glowing thing, at the back?” Not for sale. “Everything’s for sale.” Not that. I told them it was a bad lamp. Finest lie I ever told, and I got nothing for it.' },
    { title: 'Toffee’s light', text: 'I’ve done the sums three times. A dry bed, a seat at the table, somebody asking where I’ve been when I’m late. I can’t match it. I’m ruined. So here it is, the good stock, no charge. Don’t tell the market. I’ve a reputation.' },
  ],
  souffle: [
    { title: 'Softly', text: 'Please don’t slam the … thank you. Thank you. That was very nearly a disaster, and you were wonderful.' },
    { title: 'Rising', text: 'It looks like magic, but it’s only air and being left alone at the right moment. Everybody helps too early. You opened the door a crack, looked, and closed it again. That’s the kindest thing anyone’s done for me all week.' },
    { title: 'The collapse', text: 'I fell once, in front of everybody, at dinner. There was a dreadful silence. Then Momo picked up a spoon and said, “Oh good, the fallen ones are the best in the middle.” And she was right. They are. I’ve never told the cookbook.' },
    { title: 'Inside the oven', text: 'I stayed in the Old Oven so long because nothing could startle me there. Nothing could do anything there. It was perfectly safe and completely dark, and I told myself I was still rising.' },
    { title: 'Soufflé’s light', text: 'Somebody dropped a pan today. An enormous one. I felt myself go, and I thought, well, that’s that. But I was still here. And six of you were asking whether I was all right. This was in the middle. It’s always best in the middle. Do have some.' },
  ],
  cherri: [
    { title: 'On top', text: 'I only come when everything else is ready. People think that’s grand. Really, I just can’t bear to miss anything, so I wait until nobody can possibly start without me.' },
    { title: 'The last place', text: 'I have seen a thousand tables. Here’s how you tell a good one. It isn’t the cake. Look for the chair that doesn’t match. That means somebody came they weren’t expecting, and they made room.' },
    { title: 'The twentieth', text: 'Momo made nineteen and put her needles away. Then she counted the chairs, and there was one left over. She didn’t take the chair away. She threaded the needle again. I’ve always liked that about myself: I’m the one she made because there was room.' },
    { title: 'An empty table', text: 'I never told the others this. I came back every year and looked in at the window. The table was still there. Nobody had laid it. I couldn’t come in, you see. That’s not the order it goes in. Somebody has to put the cloth on first.' },
    { title: 'Cherri’s light', text: 'And then one night there was a cloth on. It was crooked. There were cups that didn’t match, and a great deal of noise. I stood at the window for a while, because I wanted to see it all at once. May I put this on top? It’s the last one. I think you’re ready now.' },
  ],
};

/** The last card. */
export const CREDITS: string[] = [
  'Stitched together at home, one evening at a time.',
  'For everyone who leaves a light on.',
  'Thank you for playing.',
];
