// The stories. Facts were checked against the sources listed in README.md; where sources disagree, the text says so or stays general.
import { XMAS } from '../core/season'

type V3 = [number, number, number] // east, north, height above sea level
export interface Beat { title: string; text: string; cam: V3; at: V3; fov?: number }
export interface Site { id: string; name: string; line: string; pos: [number, number]; yaw: number; r: number; label: V3; beats: Beat[] }

export const SITES: Site[] = [
  {
    id: 'stortorget', name: 'Stortorget', line: 'Start here', pos: [15, -5], yaw: -60, r: 8, label: [7.5, 0.5, 19.6],
    beats: [
      { title: 'The oldest square in the city', text: 'People were gathering here long before anyone wrote down the name Stortorget, “the big square”, in 1420. When archaeologists dug, they found the medieval square only half a metre under today’s stones.', cam: [23, -4.5, 16.4], at: [-14, -5, 19.5], fov: 58 },
      { title: 'November 1520', text: 'The Danish king Christian II had just been crowned in Storkyrkan, whose tower you see behind the big pale building. Within days, nobles, bishops and townspeople who had opposed him were executed on this square. The executioner counted 82 dead. History remembers it as the Stockholm Bloodbath.', cam: [-10.6, -20.4, 14.9], at: [-29, 45, 34], fov: 60 },
      { title: 'A cannonball with a cover story', text: 'There is a cannonball in the wall of the corner house by Skomakargatan. Legend says it was fired at Christian II in 1521 and missed. In fact a furniture dealer named Grevesmühl had it walled in when he rebuilt the house in 1795.', cam: [-3.4, -14.8, 15.6], at: [-0.22, -20.6, 17.7], fov: 34 },
      { title: 'The well that left and came back', text: 'Erik Palmstedt designed the well in 1778. When it ran dry it was moved across town to Brunkebergstorg, in 1857. It came home to Stortorget in 1953.', cam: [15.5, -5.5, 15.5], at: [7.5, 0.5, 16.2], fov: 46 },
    ],
  },
  {
    id: 'schantz', name: 'Schantzska huset', line: 'Stortorget 20, the red house', pos: [-9.5, -9], yaw: -105, r: 6, label: [-17.6, -10.4, 18.6],
    beats: [
      { title: 'A secretary’s house front', text: 'The red house front dates from around 1650. The owner was Johan Eberhard Schantz, secretary to King Karl X Gustav, and the house still carries his name.', cam: [6, -6.5, 16.2], at: [-18.4, -10.6, 24.5], fov: 54 },
      { title: 'Count the white stones', text: 'A popular story says each white stone stands for a victim of the Bloodbath. It cannot be true: this house front is about 130 years younger than the killings. People don’t even agree on the number. Some count 82 stones, others 94.', cam: [-8.6, -8.4, 20.4], at: [-18.4, -10.6, 22], fov: 50 },
      { title: 'Warriors over the door', text: 'Johan Wendelstam carved the portal, with two Roman warriors resting on top. The inscription is in German and comes from Psalm 37: commit your way to the Lord.', cam: [-12, -9.6, 14.9], at: [-18.2, -10.6, 15.6], fov: 44 },
    ],
  },
  {
    id: 'borshuset', name: 'Börshuset', line: 'The old stock exchange', pos: [1, 11], yaw: 10, r: 6.5, label: [3.4, 20.2, 19.8],
    beats: [
      { title: 'On top of the town hall', text: 'Stockholm’s medieval town hall stood here until the city wanted a stock exchange. Erik Palmstedt’s building went up between 1773 and 1778. King Gustav III came to open it in 1776, before it was finished.', cam: [10, -10.8, 15.7], at: [4.7, 19, 22.5], fov: 60 },
      { title: 'Where the literature prize is decided', text: 'The Swedish Academy has had its rooms upstairs since 1914. This is where it chooses, and announces, the winner of the Nobel Prize in Literature.', cam: [-3, 4, 19.5], at: [3.4, 20.6, 24], fov: 52 },
      { title: 'From shares to prizes', text: 'The stock exchange moved out in 1998. Since 2001 the building has also held a museum about the Nobel Prize and the people who have won it.', cam: [2.5, 6.5, 15.2], at: [4.7, 19, 17], fov: 50 },
    ],
  },
  {
    id: 'storkyrkan', name: 'Storkyrkan', line: 'Stockholm Cathedral', pos: [27, 93], yaw: -100, r: 8, label: [16.5, 92.5, 24],
    beats: [
      { title: 'The town’s first church', text: 'A church here is mentioned in 1279, when Stockholm was still young, and this one was consecrated in 1306. For a long time it was the only parish church in town. It became a cathedral as late as 1942.', cam: [-6, 38, 46], at: [-41, 80, 52], fov: 52 },
      { title: 'Dressed up for the neighbours', text: 'The church is really a medieval brick building. Between 1736 and 1742 Johan Eberhard Carlberg gave it a baroque exterior to match the new palace next door. Inside, you can still see the Gothic brick.', cam: [38, 92, 15.6], at: [15.5, 92.4, 22.5], fov: 56 },
      { title: 'Crowns, rings and a dragon', text: 'Christian II was crowned here days before the Bloodbath, and Crown Princess Victoria was married here in 2010. Since New Year’s Eve 1489 it has also been home to a wooden Saint George, busy with his dragon. You can meet his bronze copy at Köpmantorget.', cam: [27, 97.5, 15.3], at: [15.2, 92.6, 19.5], fov: 52 },
    ],
  },
  {
    id: 'palace', name: 'Royal Palace', line: 'Kungliga slottet', pos: [82, 131], yaw: 25, r: 9, label: [88.5, 148, 25.5],
    beats: [
      { title: 'The night Tre Kronor burned', text: 'A castle called Tre Kronor, Three Crowns, stood here until 7 May 1697. When the fire started, one of the two soldiers on fire watch had gone to the kitchen for something to eat. The other was running an errand for the fire marshal’s wife. The castle burned down, and most of the national library and archives with it.', cam: [66, 104, 14.5], at: [88, 149, 24], fov: 58 },
      { title: 'A palace that took two generations', text: 'Nicodemus Tessin the Younger drew the replacement. Work stood still from 1709 to 1727, and he died the year after it started again. Carl Hårleman took over. The royal family finally moved in in 1754.', cam: [79, 134, 12.6], at: [88, 148.5, 19], fov: 54 },
      { title: '964 windows', text: 'The palace has more than 600 rooms on eleven floors. Its colour has changed with fashion: first brick red, then pale yellow under Hårleman, and red again from around 1900.', cam: [38, 66, 58], at: [72, 190, 30], fov: 54 },
    ],
  },
  {
    id: 'george', name: 'Saint George', line: 'Köpmantorget', pos: [164.5, 9], yaw: 60, r: 7, label: [171.9, 13.3, 16.6],
    beats: [
      { title: 'A thank-you for a battle', text: 'Sten Sture the Elder ordered the original sculpture after beating the Danish king at Brunkeberg in 1471. Saint George has already broken his lance on the dragon. Now he lifts his sword for the final blow.', cam: [164, 7.6, 11.6], at: [171.9, 13.3, 13.6], fov: 48 },
      { title: 'The bronze copy', text: 'The original stands in Storkyrkan and is usually credited to Bernt Notke. It is mostly oak, but the dragon’s spikes are real elk antlers. This copy in bronze was put up here in 1912.', cam: [176.6, 18.8, 13.2], at: [171.9, 13.3, 13.9], fov: 48 },
      { title: 'The merchants’ narrow gate', text: 'Köpmantorget means merchants’ square, but it was never a market. A gate in the city wall stood here until the late 1600s, and it was only about 1.6 metres wide.', cam: [158, 11.5, 11.8], at: [176, 11.6, 11.6], fov: 58 },
    ],
  },
  {
    id: 'tyska', name: 'Tyska kyrkan', line: 'The German Church', pos: [33.5, -96], yaw: 120, r: 7, label: [41, -99, 19],
    beats: [
      { title: 'The German corner of town', text: 'German merchants had their guild house on this spot in the 1300s. A German parish was founded in 1571, and Hans Jacob Kristler from Strasbourg rebuilt the church between 1638 and 1642.', cam: [108, -52, 58], at: [52, -97, 38], fov: 60 },
      { title: 'Higher than anything around', text: 'The old tower burned in 1878. The new one, by Julius Raschdorff, is 96 metres tall, the highest point in Gamla stan. That is why you keep seeing it at the end of the lanes.', cam: [4, -58, 46], at: [44.2, -102.5, 66], fov: 56 },
      { title: 'Look up for the gargoyles', text: 'Gargoyles in the shape of strange animals lean out from the tower, a rare sight in Sweden. Over the gate facing Tyska Brinken, gilded letters say in German: “Fear God! Honour the King!”', cam: [27.5, -93.5, 46.5], at: [37.5, -101, 49.5], fov: 50 },
    ],
  },
  {
    id: 'trotzig', name: 'Mårten Trotzigs gränd', line: 'The narrowest street', pos: [114.6, -228.9], yaw: 18, r: 6, label: [116.1, -224.4, 8.2],
    beats: [
      { title: 'Ninety centimetres', text: 'This is the narrowest street in Stockholm. At its tightest there are only 90 centimetres between the walls. Its 36 steps climb to Prästgatan.', cam: [114.6, -228.9, 6.7], at: [119.0, -215.5, 9.6], fov: 60 },
      { title: 'The man on the sign', text: 'Mårten Trotzig came here from Wittenberg in 1581, traded in iron and copper, and became one of the richest merchants in Stockholm. He bought property by the alley in 1597 and 1599. In 1617 he was beaten to death.', cam: [117.0, -221.6, 8.2], at: [121.2, -208.8, 12.6], fov: 66 },
      { title: 'Closed for a century', text: 'In the mid-1800s the alley was fenced off with boards at both ends. It opened again in 1945, and got its present name officially in 1949.', cam: [122.3, -205.6, 11.9], at: [118.1, -218.2, 8.2], fov: 60 },
    ],
  },
  {
    id: 'rune', name: 'The runestone', line: 'Corner of Prästgatan and Kåkbrinken', pos: [-42.9, -28.6], yaw: 92, r: 5, label: [-39.6, -28.9, 13.4],
    beats: [
      { title: 'Older than the city', text: 'The corner of this house holds a Viking Age runestone. It was carved around 1070 to 1100, well before Stockholm existed.', cam: [-43.6, -28.6, 12.6], at: [-39.4, -28.6, 12.1], fov: 52 },
      { title: 'For a son', text: 'The runes say that Torsten and Frögunn had the stone raised in memory of their son. The part with his name is missing.', cam: [-41.1, -29.5, 12.1], at: [-39.37, -28.54, 11.85], fov: 46 },
      { title: 'A cannon on guard', text: 'The old cannon barrel beside it is there to protect the corner of the house. In 1937 the stone was taken out, cleaned, and set back into the wall where it is easier to see.', cam: [-42.3, -26.8, 12.5], at: [-39.7, -28.0, 11.7], fov: 46 },
    ],
  },
]

// Only at Christmas, right after the first stop.
if (XMAS) SITES.splice(1, 0, {
  id: 'julmarknad', name: 'Julmarknaden', line: 'The Christmas market', pos: [24, -1.8], yaw: 0, r: 6.5, label: [24, 8, 18.4],
  beats: [
    { title: 'Back on the square in 1837', text: 'Christmas trade in Stockholm goes back to the Middle Ages. In the 1600s the market opened every year on St Thomas’s Day, 21 December. It spent the 1700s in the palace courtyard and returned to Stortorget in 1837, with 95 stalls. Today’s market counts its age from then.', cam: [24.2, -1.5, 15.7], at: [23.6, 12, 16.2], fov: 60 },
    { title: 'Closed, then rescued', text: 'In the early 1900s the market had become run-down and rowdy, and it was shut. The society Stockholms-Gillet paid for 16 new stalls and opened it again on 20 December 1915. The red stalls of today were drawn by the architect Nils Tesch in the 1950s.', cam: [10.3, 5.2, 15.5], at: [12.4, 11.5, 15.5], fov: 56 },
    { title: 'The goat had the job first', text: 'In the 1800s, a man dressed as a goat was the one who handed out the presents. Little by little the tomte, Sweden’s Santa, took over. The goat stayed on, made of straw.', cam: [9.4, -8.2, 15.3], at: [5.5, -11.4, 15.2], fov: 50 },
    { title: 'Seven lights and a star', text: 'Look at the windows. The paper star came from Herrnhut in Germany. The arch with seven electric candles is a Swedish idea: Oscar Andersson, who worked in a Philips warehouse in Gothenburg, built the first one in 1934 from leftover tree lights.', cam: [-11, -12, 18.5], at: [-18.4, -10.6, 19.6], fov: 42 },
    { title: 'A crown of candles', text: 'Lucia is celebrated on 13 December, in the darkest part of the year. She wears white, with a red sash and candles in her hair, and her maids and star boys sing with her. In 1928 the newspaper Stockholms Dagblad held a Lucia contest, with a public procession through Stockholm.', cam: [4.6, -7.2, 15.6], at: [0.2, -5.9, 15.0], fov: 44 },
  ],
})
