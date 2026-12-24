// Fictional conversations. People in the past know only what has happened so far.
import type { Person } from '../people/crowd'
import type { Era } from '../time/era'

export interface Line { text: string; clips: string[]; replies?: Reply[]; destination?: string }
interface Reply { label: string; line: Line }
export interface Conversation { name: string; role: string; opening: Line }

export function voiceFor(p: Person) {
  const child = p.body.scale < 0.8
  const voice = p.look.man && !child ? 'm' : 'f'
  // Keep the same pitch and cadence across all of this person's answers.
  const rate = (child ? 1.16 : 1) + (p.body.seed - 0.5) * 0.085
  return { voice, rate } as const
}

// Clip names are local to the speaker's Swedish voice. A response can join
// a short reaction to a longer clue, so both riddle outcomes share the clue.
const ask = (clip: string, label: string, text: string, ...replies: Reply[]): Reply => ({ label, line: { text, clips: [clip], replies } })
const names = [
  ['Liv', 'Karin', 'Maja', 'Sofia', 'Alva', 'Fatima', 'Jenny', 'Hanna', 'Linnea', 'Ebba', 'Saga', 'Elin', 'Ida', 'Alma', 'Noor', 'Vera', 'Emma', 'Nora', 'Sara'],
  ['Lars', 'Erik', 'Oskar', 'Amir', 'Anders', 'Nils', 'Carl', 'Filip', 'Bo', 'Gabriel', 'David', 'Axel', 'Johan', 'Elias', 'August', 'Ruben', 'Viktor', 'Anton', 'Leo'],
]
const oldNames = [
  ['Karin', 'Margareta', 'Ingeborg', 'Brita', 'Kerstin', 'Elin', 'Anna', 'Kristina', 'Märta', 'Ingrid', 'Gertrud'],
  ['Nils', 'Olof', 'Jöns', 'Hans', 'Per', 'Anders', 'Lars', 'Erik', 'Jakob', 'Henrik', 'Mats'],
]

// Each answer points to a detail you can find on the walk.
const riddles = [
  ['rune', 'I’m older than Stockholm. I stand on a corner with a cannon for company. What am I?', 'A runestone', 'A castle wall', 'The runestone is tucked into a wall at Kåkbrinken. Look down by the cannon or you’ll walk straight past it.'],
  ['george', 'I’ve raised my sword above a dragon for over a century. I still haven’t struck. Who am I?', 'Saint George', 'A palace guard', 'It’s Saint George. The bronze one at Köpmantorget has his sword up and his lance in pieces.'],
  ['trotzig', 'I’ve got 36 steps and no front door. At the top, two friends have to walk single file. What am I?', 'An alley', 'A church tower', 'Mårten Trotzigs gränd. Try walking up from the bottom. You can almost touch both walls with your elbows.'],
  ['tyska', 'My neighbours see me over the rooftops. Strange stone animals lean out from my tower. Who am I?', 'The German Church', 'The Royal Palace', 'Look up at Tyska kyrkan. Those animals on the tower are gargoyles.'],
  ['borshuset', 'People once came here to trade shares. Now they wait to hear a writer’s name. Where are we?', 'Börshuset', 'Storkyrkan', 'It’s Börshuset. The Swedish Academy announces the Nobel Prize in Literature there.'],
  ['schantz', 'I wear a red coat with white buttons. Two warriors lie across my doorway. Who am I?', 'The red house', 'The town well', 'Schantzska huset, on Stortorget. Try counting the white stones. My sister and I never get the same answer.'],
  ['palace', 'I had three crowns until one afternoon in May. Smoke took all three. What was I?', 'A castle', 'A sailing ship', 'Tre Kronor burned in 1697. On Slottsbacken, just below the Royal Palace, you can step back into that afternoon.'],
  ['stortorget', 'I left the square in 1857 because I was dry. Nearly a century later I came home. What am I?', 'The well', 'The market', 'The well on Stortorget went all the way to Brunkebergstorg and back. That’s a long walk for a well.'],
]
function riddle(index: number, flip: boolean): Reply {
  const [destination, question, right, wrong, clue] = riddles[index % riddles.length]
  const answer = (label: string, correct: boolean): Reply => ({ label, line: {
    text: (correct ? 'You got it! ' : 'Good guess. ') + clue,
    clips: [correct ? 'yes' : 'no', destination + '-clue'], destination,
  } })
  const a = answer(right, true), b = answer(wrong, false)
  return ask(destination, 'Give me a Stockholm riddle.', question, ...(flip ? [b, a] : [a, b]))
}

// In the order of the signs in christmas-plan.ts.
const stalls: Voice[] = [
  ['baker', 'broken', 'Gingerbread baker', 'Careful with those hearts. The thin ones snap if you so much as look at them.', 'What happens to the broken ones?', 'My little brother takes care of those. Odd how many more break when he’s here.'],
  ['sweet', 'redsweet', 'Sweet seller', 'Pick a colour. I can tell a lot about a person from the first sweet they reach for.', 'I’ll take the red one.', 'Peppermint! You’re the sort who saves the last sweet for somebody else. Here, have two.'],
  ['glogg', 'orange', 'Glögg seller', 'Hej! Hold your hands over the pot for a moment. That’s half the point of glögg.', 'What’s that smell?', 'Cloves and orange. My father always throws in one extra peel when the wind picks up.'],
  ['candle', 'short', 'Candlemaker', 'See the little flames? I can tell which way the wind is coming down the lane without looking up.', 'Which one would you light?', 'The shortest one. Everyone saves their best candles for company. I light mine at breakfast.'],
  ['mittens', 'pair', 'Knitter', 'Two left mittens again. Somewhere in this town there’s another stall with all the right ones.', 'Can I have a mismatched pair?', 'Red and blue? Perfect. Now you’ll know which way to turn when somebody gives you directions.'],
  ['straw', 'carrot', 'Straw weaver', 'Start with four twists of straw. Tie on two horns. Suddenly you’ve got a goat looking back at you.', 'Why a goat at Christmas?', 'My grandfather said the goat used to bring the presents. I’d have left a carrot out, just in case.'],
  ['cheese', 'lunch', 'Cheesemonger', 'I cut the cheese into little pieces so people will stop for a chat. Seems to be working.', 'What goes well with it?', 'A piece of gingerbread. The baker laughed when I suggested it. Now we swap lunches.'],
  ['paper', 'crooked', 'Paper artist', 'Every year I make a star for my kitchen window. Every year somebody buys it.', 'Which star would you keep?', 'The crooked one. My daughter folded it herself. I’ve hidden it behind the counter.'],
]

type Voice = [openingClip: string, answerClip: string, role: string, greeting: string, question: string, answer: string]
const locals: Voice[] = [
  ['hello', 'cat', 'Local', 'Hej! You’ve got the look of someone who took a very interesting wrong turn.', 'Do you ever get lost here?', 'Once I followed a cat for ten minutes. It took me right back to my own door. I’ve trusted cats ever since.'],
  ['illustrator', 'red', 'Illustrator', 'I’m trying to draw all the crooked windows in town. I’ve run out of straight lines.', 'Which house is your favourite?', 'The red one on Stortorget. I drew it for my mum and she said I’d put too many white stones on it.'],
  ['neighbour', 'dog', 'Neighbour', 'Listen for a minute. You can hear footsteps coming round a corner long before you see anyone.', 'Can you tell who it is?', 'I know my neighbour’s walk. Two quick steps, a pause, two more. She stops to let her dog sniff every doorway.'],
  ['visitor', 'which', 'Visitor', 'I promised I’d meet a friend at “the old church”. I should have asked one more question.', 'Which church will you try?', 'Storkyrkan first. If I’m wrong, I’ll get a lovely walk to Tyska kyrkan out of it.'],
  ['bookseller', 'ball', 'Bookseller', 'I give directions in bookshops and bakeries. Street names go in one ear and out the other.', 'Have you got a favourite story?', 'The one about a cannonball on Stortorget. Everybody remembers the king. Hardly anyone remembers the furniture dealer.'],
  ['square', 'stop', 'Local', 'My favourite part of living here is watching people come out of the alleys and see the square for the first time.', 'What do they do?', 'They stop dead. Then the person behind them walks into them. I’ve done both.'],
]
function today(p: Person, winter: boolean, hour: number, met: boolean): Conversation {
  const wear = p.look.wear, name = names[p.look.man][p.row % names[0].length]
  const puzzle = riddle(p.row * 3, p.body.seed > 0.5)
  const talk = ([openingClip, answerClip, role, hello, question, answer]: Voice, extra?: Reply): Conversation => ({
    name, role, opening: {
      text: met ? 'Hej igen! ' + hello.replace(/^Hej! /, '') : hello,
      clips: met ? ['again', hello.startsWith('Hej! ') ? openingClip + '-again' : openingClip] : [openingClip],
      replies: [ask(answerClip, question, answer, ...(extra ? [extra] : [])), puzzle],
    },
  })
  if (wear.includes('tomte')) return {
    name: 'Tomten', role: 'Christmas market', opening: { clips: [met ? 'present' : 'tomte'], text: met ? 'Back again! Have you made up your mind about that present?' : 'God jul! I have room for one more present in the sack. What shall I put in?',
      replies: [{ label: 'A dragon, please.', line: { clips: ['dragon'], text: 'A live one? Think of the wrapping paper! I know a bronze one at Köpmantorget. Shall we see if he’ll fit?', destination: 'george' } },
        ask('socks', 'Something for you.', 'For me? Nobody ever asks. A dry pair of socks would be lovely. Two left ones will do.'), puzzle] },
  }
  if (p.goods !== undefined) return talk(stalls[p.goods])
  if (p.sing) return wear.includes('crown')
    ? talk(['lucia', 'window', 'Lucia choir', 'You caught me between verses. Can you see all the candles from there?', 'How do you keep so still?', 'I pick one window across the square and keep my eyes on it. Tonight there’s a little paper star in mine.'])
    : talk(['choir', 'nerves', 'Lucia choir', 'There’s a spot over by the listeners where you can hear us all at once.', 'Are you nervous?', 'Only until the first note. After that I can hear my friends on either side of me.'])
  if (p.body.scale < 0.8) return talk(['pigeon', 'sneeze', 'Young explorer', 'Shhh. I’m trying to see how close I can get to a pigeon.', 'What’s your record?', 'Three cobblestones! Then I sneezed and they all flew off.'])
  if (p.ring?.tour && p.own === 'talk') return talk(['guide', 'victims', 'Walking guide', 'My group is counting white stones. That usually gives me a minute or two.', 'What’s so special about the stones?', 'People say each one stands for a victim of the Bloodbath. But the front of the house is much younger than that.'],
    ask('crossing', 'What stood here in 1520?', 'Find the crossing on Stortorget and look towards Börshuset. You’ll see the old town hall in its place.'))
  if (p.own === 'photo') return talk(['photo', winter ? 'flake' : 'sun', 'Photographer', 'One more picture. I’ve been saying that for half an hour.', 'What are you waiting for?', winter ? 'A snowflake close enough to catch the light, and far enough away to leave the lens alone.' : 'The moment the sun slips behind a chimney and lights up just the edge of the roof.'])
  if (p.sitOn) return talk(['seat', 'ending', 'Taking a break', 'You’re welcome to stop here a while. I’ve got the best seat in town.', 'What makes it the best?', 'I can watch three separate conversations and make up my own ending.'])
  if (p.own === 'cup') return talk([winter ? 'cold' : 'coffee', 'fika', 'Local', winter ? 'I can’t feel my fingers until I’ve had a hot drink.' : 'Nothing like a coffee break in the open air.', 'What’s the hurry?', 'Exactly. My watch stopped at half past two. I’m calling it a very long fika.'])
  if (hour < 8 && p.row % 2) return talk(['morning', 'bread', 'Early riser', 'Morning! I like to get here before the rest of the town wakes up.', 'What gets you up so early?', 'The first batch of bread. I follow my nose all the way from the waterfront.'])
  if (hour >= 21 && p.row % 2) return talk(['evening', 'water', 'Night owl', 'Good evening. Funny how much bigger the squares feel after dark.', 'Where do you walk at night?', 'Down to the water. I like seeing the lamps twice.'])
  if (winter && p.row % 4 === 1) return talk(['market', 'lonely', 'Market visitor', 'I came for a pair of mittens and went home with a straw goat. So here I am again.', 'Still looking for mittens?', 'No, the goat looked lonely. I’m here for another one.'])
  return talk(locals[Math.floor(p.body.seed * locals.length)])
}

export function conversation(p: Person, era: Era, act: number, winter: boolean, hour: number, met: boolean): Conversation {
  if (era === 'now') return today(p, winter, hour, met)
  const name = oldNames[p.look.man][p.row % oldNames[0].length]
  const talk = (clip: string, role: string, text: string, ...replies: Reply[]): Conversation => ({ name, role, opening: { text, clips: [clip], replies } })
  const wears = p.look.wear, guard = wears.includes('halberd') || wears.includes('breast')
  if (era === '1520') {
    if (act) return talk('curfew', guard ? 'King’s guard' : 'Town official', 'Indoors, now. You heard the trumpets. Nobody is to be out on the square.',
      ask('doors', 'Where is everyone?', 'Behind their doors, if they have any sense. The order came this morning.'),
      ask('guests', 'What about the king’s guests?', 'They went up to the castle yesterday. The gates shut behind them. That is all I know.'))
    if (guard) return talk('hall', 'King’s guard', 'Keep the way to the town hall clear. The council has business there.',
      ask('king', 'Who gave the order?', 'We serve King Christian. They put the crown on his head three days ago in the church behind those roofs.'),
      ask('vigil', 'Why so many guards?', 'A city under siege for months and now a feast. You’d keep your eyes open too.'))
    if (p.trade) return talk('trade-' + p.trade, 'Market trader', 'Come closer. I’ve got ' + p.trade + ' to sell, and precious few hours to do it.',
      ask('trade', 'How’s trade?', 'Better since the gates opened. During the siege I’d have given you half my stall for a decent meal.'),
      ask('sister', 'Why the hurry?', 'My sister went to watch the feasting and left me to pack up alone. Next time it’s my turn.'))
    if (p.body.scale < 0.8) return talk('tag', 'Playing tag', 'Quick, did you see which way the others ran?',
      ask('well', 'Try the well.', 'They always hide there. This time I’ll go round the other side.'),
      ask('soldiers', 'Try the town hall.', 'Past the soldiers? You go first!'))
    if (wears.includes('robe')) return talk('feast', 'Merchant', 'There’s talk of more feasting up at the castle. My invitation must have gone astray.',
      ask('bolt', 'Would you go?', 'Of course. Though I’d send word home first. My wife likes to know when to bolt the door.'),
      ask('wine', 'Where do the merchants meet?', 'At the town hall. The council sits upstairs. I prefer the cellar. They keep the wine there.'))
    return p.row % 2 ? talk('bells', 'Townsfolk', 'You should have heard the bells when they crowned him. My ears are still ringing.',
      ask('christian', 'Who was crowned?', 'Christian, the Danish king. Three days ago, in Storkyrkan.'),
      ask('siege', 'Are you pleased?', 'I’m pleased the siege is over. Ask me about the king another day.'))
      : talk('fishprice', 'Townsfolk', 'The market’s busy again. I never thought I’d be glad to hear people shouting over the price of fish.',
        ask('quiet', 'Was it quiet before?', 'For months, with the town under siege. The gates opened in September.'),
        ask('post', 'What’s that post for?', 'The pillory. Stand there for an hour and all your neighbours know your business.'))
  }
  if (!act) return guard ? talk('gate', 'Castle guard', 'Keep back from the gate. If you want a good look at the crowns, take a few steps down the hill.',
    ask('crowns', 'How many crowns?', 'Three, one above the other. That’s why we call the castle Tre Kronor.'),
    ask('watch', 'Who’s on watch?', 'I’ve got the gate. There ought to be two men on fire watch above the Hall of State.'))
    : talk('hill', 'On Slottsbacken', 'I always look up at the crowns when I pass. Imagine the view from up there.',
      ask('family', 'Who lives here?', 'The royal family. The old king died a month ago. His son is only fourteen.'),
      ask('gable', 'What’s that great gable?', 'The Hall of State. Look up to the left of the keep.'))
  if (p.royal) return { ...talk('count', 'Tre Kronor', 'We’re all here. I keep counting us over and over.',
    ask('stairs', 'How did you get out?', 'Down the stairs together. The smoke was already following us.'),
    ask('court', 'Is anyone missing?', 'Everyone at court is safe. I wish I could say as much for the castle.')), name: 'The royal family' }
  if (p.looks?.[0].wear.includes('armful')) return talk('path', 'Saving the library', 'Leave a path for the books! We’re taking out armfuls and there are still whole rooms full.',
    ask('ash', 'Why throw them out?', 'There’s no time for the stairs. A torn cover can be mended. Ash is ash.'),
    ask('titles', 'Which do you save first?', 'Whichever one my hand touches. I daren’t stop to read the titles.'))
  if (p.looks?.[0].wear.includes('bucket')) return talk('bucket', 'Bucket line', 'A full bucket up the hill, an empty one back down. My arms are shaking.',
    ask('flames', 'Can you reach the roof?', 'Look how high the flames are. All we can do is keep them from spreading.'),
    ask('first', 'Where did it start?', 'Above the Hall of State. I saw the first smoke myself.'))
  if (guard) return talk('firegate', 'Castle guard', 'Stand clear of the gate. We need the whole width of it.',
    ask('safe', 'Is the king safe?', 'Yes. The court is out. Now they’re trying to save the library.'),
    ask('cause', 'What caused the fire?', 'I’ve heard six different tales in as many minutes. Nobody knows.'))
  return act === 1 ? talk('smoke', 'Onlooker', 'Do you see the smoke? A moment ago I could see every window.',
    ask('attic', 'Where did it start?', 'Up in the attic over the Hall of State. Look how far it’s spread already.'),
    ask('books', 'What are they carrying?', 'Books from the royal library. The ones they can’t carry they’re throwing from the windows.'))
    : talk('stones', 'Onlooker', 'I can still feel the stones shake under my feet. The keep came down right in front of us.',
      ask('cannons', 'What was that crash?', 'The cannons. They were up on the keep when the floors gave way.'),
      ask('survive', 'Did anything survive?', 'I saw people coming out with books in their arms. Some of them went straight back for more.'))
}
