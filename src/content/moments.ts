// The moments of the past you can visit, and what they tell. Checked against the sources listed in README.md.
// Where nobody knows how something looked, the text says so.
import { inCastle } from '../time/castle1697'
import type { Moment } from '../time/era'
import type { Beat, Site } from './sites'

/** A picture in a story that may also move things on: the people leave, the fire starts, the tower falls. */
export interface PastBeat extends Beat { act?: number }
export interface Gate {
  id: Moment; /** Where you can cross over, and how far from there it still works. */ pos: [number, number]; yaw: number; r: number; label: [number, number, number]
  offer: string; line: string; year: number; date: string; /** The date once the story has moved on. */ later?: string; /** Shown on the button in the list of places. */ name: string
  arrive: string; story: Site & { beats: PastBeat[] }
}
const c = (u: number, v: number, h: number): [number, number, number] => { const [x, y] = inCastle(u, v); return [x, y, h] }

export const GATES: Gate[] = [
  {
    id: '1520', pos: [17, -7], yaw: -72, r: 13, label: [15.6, -6.2, 17.4], year: 1520, date: 'Wednesday 7 November, midday', later: 'Thursday 8 November, morning', name: 'Stortorget in 1520', line: 'The day before the Bloodbath', offer: 'See this square in 1520',
    arrive: 'Stortorget on 7 November 1520. The town is celebrating its new king.',
    story: {
      id: 'past-1520', name: 'The last market day', line: 'Stortorget, 1520', pos: [15, -5], yaw: -60, r: 15, label: [4.2, 6.4, 18.6],
      beats: [
        { title: 'A town with a new king', text: 'Three days ago the Danish king Christian II was crowned in Storkyrkan, whose tower rises behind the roofs. Stockholm opened its gates to him in September, after a long siege. The feasting has gone on ever since. Somewhere between five and eight thousand people live here.', cam: [18.6, -7.4, 17], at: [-7, 18, 19.5], fov: 60 },
        { title: 'Brick, timber and red paint', text: 'By now most houses in town were built of brick, with some timber ones in between, and a few fronts were painted red. How tall each house was, and what its windows looked like, nobody wrote down. Those parts are guesswork, and so are the goods in the stalls.', cam: [8, -7.5, 16.4], at: [-18, -3, 18.5], fov: 58 },
        { title: 'The old town hall', text: 'Where Börshuset stands today was the town hall. The council met upstairs, above a wine cellar. It was used until 1732 and pulled down in 1768. No good picture of the medieval building survives, so this front is a careful guess.', cam: [7.5, -6, 16.2], at: [1.5, 17, 19.5], fov: 56 },
        { title: 'The pillory', text: 'Punishment was meant to be seen. People were tied up here and shamed in front of their neighbours. The copper man who later stood on top, and is now in a museum, came in the early 1600s, so you won’t find him yet.', cam: [2.6, -1.8, 15.3], at: [-3.2, 3.4, 15.2], fov: 48 },
        { title: 'The next morning', text: 'Yesterday the king’s guests were called to the castle, and the gates were shut behind them. Today, Thursday 8 November, trumpets have sounded and a proclamation forbids everyone to leave their house. The chronicler Olaus Petri later wrote it down.', cam: [19.2, -6.6, 16.6], at: [-4, 12, 16.4], fov: 60, act: 1 },
        { title: 'What happened on this square', text: 'People were led out here and beheaded, first the bishops Mattias of Strängnäs and Vincentius of Skara, then noblemen, mayors, councillors and ordinary townsmen. The executioner counted 82 dead. Others wrote of nearly a hundred. Sources disagree on whether it began on this day or the next.', cam: [-9, 8.6, 15.2], at: [10, -10, 17.5], fov: 58, act: 1 },
        { title: 'The end of a union', text: 'The king wanted to crush the resistance for good. Instead the revolt spread. In August 1521 it chose Gustav Vasa, whose father died here, as regent, and in 1523 he became king of a Sweden that had left the union with Denmark.', cam: [12.6, -11.4, 21.4], at: [-9, 24, 25], fov: 60, act: 1 },
      ],
    },
  },
  {
    id: '1697', pos: [75, 92], yaw: -28, r: 13, label: [76, 93.5, 16.6], year: 1697, date: '7 May, around two in the afternoon', name: 'The castle before the fire, 1697', line: 'Tre Kronor on Slottsbacken', offer: 'See this place in 1697',
    arrive: 'Slottsbacken on 7 May 1697. The castle Tre Kronor stands where the palace is today.',
    story: {
      id: 'past-1697', name: 'Tre Kronor', line: 'Slottsbacken, 1697', pos: [75, 92], yaw: -28, r: 17, label: c(26, -17, 23),
      beats: [
        { title: 'The castle before the palace', text: 'The Royal Palace you know was not built yet. In its place stood Tre Kronor, a medieval fortress that kings had added to for more than four hundred years. The tall gable on the left belongs to the Hall of State. Old paintings show the castle, but its exact sizes here are a best guess, and the houses across from it look as they do today.', cam: c(38, -43, 16.4), at: c(27, 12, 27), fov: 66 },
        { title: 'Three crowns', text: 'The round keep was some fifty metres tall, not counting the spire. The spire was added in 1588, with three gilded crowns on it. They gave the castle its name, and they are still the emblem of Sweden.', cam: c(52, -36, 14), at: c(39, 30, 56), fov: 50 },
        { title: 'Smoke over the Hall of State', text: 'At two o’clock fire broke out in the attic above the hall. Nobody ever found out why. Two men should have been on fire watch up there. One had gone to get food, and the other was out on an errand.', cam: c(33, -36, 14.2), at: c(9, 14, 34), fov: 56, act: 1 },
        { title: 'A king of fourteen', text: 'King Karl XI had died a month earlier, and his coffin still stood in the castle. It was carried out in time. His mother Hedvig Eleonora, who was sixty, had to be helped down the stairs. The new king, Karl XII, was fourteen years old. Everybody at court got out alive.', cam: c(50.5, -39.6, 12.6), at: c(53.5, -35.5, 12.45), fov: 46, act: 1 },
        { title: 'Books from the windows', text: 'The royal library held about 24,500 printed books and 1,400 manuscripts. People carried out what they could and threw the rest from the windows. Some 6,000 books and 300 manuscripts survived. One is the Codex Gigas, almost a metre tall, which is said to have hurt somebody as it landed.', cam: c(47, -20.5, 20.2), at: c(41, -1.5, 18.2), fov: 60, act: 1 },
        { title: 'The keep gives way', text: 'The fire ate its way through the floors of the keep until part of it collapsed. The cannons on its top came crashing down through the building. By the evening most of the castle was a ruin. Tessin’s new north wing was the only part that largely survived.', cam: c(45, -44, 16), at: c(37, 28, 44), fov: 62, act: 2 },
        { title: 'Three men and a new palace', text: 'The fire watchmen and their master were sentenced to death. Instead they had to run the gauntlet and do hard labour, and the fire master did not survive it. Tessin drew the palace that stands here now. The royal family had to wait until 1754 to move in.', cam: c(63, -37, 13.4), at: c(24, 6, 27), fov: 64, act: 2 },
      ],
    },
  },
]
