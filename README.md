# Gamla stan

**[Play it in the browser](https://chribben.github.io/stockholm-sim/)**

A walk through Stockholm's old town in the browser. You walk the streets of Stadsholmen among other people, seen from behind or through your own eyes, at any time of day, and open short stories at the historic places you pass.

The town opens at Christmas, with snow, the market on Stortorget and a Lucia choir. In Settings you can switch the season to late summer.

At two places you can cross over to the past: Stortorget on 7 November 1520, the day before the Stockholm Bloodbath, and Slottsbacken on 7 May 1697, when the old castle Tre Kronor burned down.

## Run it

You need Node.js 20.19 or later (22.12 or later on version 22).

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5188.

`npm run build` writes a finished version to `dist/`. It is plain static files, so any web host can serve it. `npm run preview` shows that version locally.

Every push to `main` builds the game and publishes it on GitHub Pages (`.github/workflows/pages.yml`).

## Controls

| | Computer | Phone |
|---|---|---|
| Walk | W A S D or arrow keys | Drag the thumbstick (drag on the left when the interface is hidden) |
| Look | Mouse, or drag | Drag outside the stick, on the right when the interface is hidden |
| Run | Hold Shift | Pull past the outer ring |
| See yourself, or look through your own eyes | V | Tap the camera |
| Move the camera closer or further away | Scroll | |
| Open a story | E | Tap the book |
| Talk to someone | Face them and press F | Tap Talk above their head |
| Choose a reply | 1, 2 or 3, or click | Tap a reply |
| Replay a spoken line | R | Hear again |
| Travel in time, there and back | Hold T | Hold the hourglass |
| Next or previous page | Arrow keys | Next and Back |
| Map | M | Tap the map or compass |
| Change the time of day | C, then adjust the slider | Tap the clock, then drag the slider |
| Hide the interface | H | Tap the four corners icon |
| Show the interface again | H or click | Tap anywhere |
| Close | Esc | Goodbye, Keep walking or × |

The toolbar and clock fade while you walk and return when you stop. Hide the interface for a clear view of the town. You can still walk and look around. On a computer, press Esc to release the mouse and use the toolbar.

The clock changes the time of day and how many people are out. Open Settings for the controls guide, season, walking speed, look speed, picture quality and crowd size. Visited places and settings are saved in the browser.

On phones and tablets, Automatic keeps nearby detail and simplifies distant ground and winter trees. It skips offscreen windows and doors, uses lighter shadows and aims for up to 60 frames per second. If the phone struggles, it tries a steady 30 before reducing resolution further. It can sharpen the picture again when you stand still. Choose High in Settings for full effects.

## Life in the streets

In the present day, look for the guide in red on Stortorget between 09:00 and 18:00. Follow the group from the gabled houses to Börshuset and the well. Visitors turn to look and take photos. The group waits if you stop someone to talk.

Watch the pigeons on Stortorget, Järntorget and Slottsbacken. A child may creep up, break into a run, then point as the birds take off. The family stays together if you start a conversation.

Try the clock at different times. Some walkers jog in the morning and early evening. Families and Christmas stallholders are out from 08:00 to 20:00. These hours are part of the simulation. The same streets are quieter late at night.

## Talking to people

Walk up to someone and look their way. A single Talk bubble shows who will answer. Walkers and their companions pause until you say goodbye. Try the stallholders at Christmas, the walking guide on Stortorget or someone sitting on a bench. In the present day you can also ask for a Stockholm riddle. After you guess, choose “Guide me” to follow the compass to the answer. Visiting its story or jumping somewhere on the map returns you to the usual route.

People speak Swedish with English subtitles. Select a reply to interrupt the current line, or choose Hear again to replay it. If the game is muted, Turn sound on restores sound and plays the current line. If playback is interrupted, tap Retry voice. In the past, people react to the curfew in 1520 and the stages of the castle fire in 1697. The dialogue is fictional and uses modern Swedish in every era.

In the present day, people you have spoken to may wave or nod when you come back during the same visit. Tomten also waves when you first approach him at the Christmas market.

The conversations in `src/content/conversations.ts` reference short MP3s under `public/voices/sv`. The two voice sets are shared across the crowd. Only the current line loads, with no speech service needed during play. Use `npm test` to check dialogue, recordings, targeting and crowd behaviour.

On phones, the browser's media player handles speech separately from the city's audio effects. Mouth movement follows the playback clock using `src/audio/voice-levels.json`. After changing any recordings, run `node scripts/voice-levels.mjs` with FFmpeg installed to refresh the animation data.

## The places

Stortorget, Schantzska huset, Börshuset, Storkyrkan, the Royal Palace, Saint George, Tyska kyrkan, Mårten Trotzigs gränd and the runestone at Kåkbrinken. At Christmas there is a tenth, Julmarknaden (the Christmas market). Texts and camera positions are in `src/content/sites.ts`.

## The past

The two crossings are at Stortorget and in the middle of Slottsbacken, marked with a white diamond on the map. Hold T until the other time has spread around you. If you let go early, it draws back. Each moment has its own story and moves on as you read: in 1520 the square empties on 8 November, and in 1697 the fire starts and the keep collapses. Left alone, the fire starts by itself after about a minute. Each moment ends in mist some 50 metres out.

Nothing violent is shown on Stortorget. The story tells what happened there.

- **1520, known:** the streets, the town hall on the north side, the pillory, a well, the church behind, mostly brick houses with some timber among them, red-painted fronts, Christian II's coronation three days before, and the curfew on 8 November.
- **1520, interpreted:** every single house, the front of the town hall, windows, roofs and chimneys, the paving, where the well stood, the stalls and their goods, the flags and the soldiers' equipment.
- **1697, known:** the castle's main parts (the Hall of State with its gable, the round keep with three gilded crowns, the corner towers, the walls), when and where the fire began, the missing fire watch, the royal family's escape, the books thrown from the windows, and the keep's collapse.
- **1697, interpreted:** exact sizes, windows, the outer wall and gatehouse, which windows the books came from, and how fast the fire spread. In reality it burned for hours. The houses across from the castle are today's.
- Sources disagree on whether the executions began on 8 or 9 November 1520. The game follows the Swedish accounts and shows the 8th.

Texts and camera positions are in `src/content/moments.ts`, and who is there and what they wear in `src/time/cast.ts`.

## What is real and what is interpreted

- **From map data:** the street layout, building outlines, street names, shoreline, stairs, and those heights and colours that are mapped.
- **Estimated:** street levels are interpolated between hand-set points. Building heights are guessed from the number of floors where no height is mapped.
- **Artistic interpretation:** windows, doors, ornaments, shop signs, most façade colours, the shapes of the landmarks and statues, and all the people. They are invented, and wear clothes of today.
- **Christmas:** the market really is on Stortorget and, from 2026, on Järntorget, and there is a big spruce on Skeppsbron every year. The number of stalls and where they stand, what they sell, the other trees, the straw goat, the garlands and the choir are invented.
- **Adjusted by hand:** the mapped house outlines leave 3.1 m between the walls of Mårten Trotzigs gränd. The model narrows it to about 1 m at the top, because the real lane tapers to 90 cm.

The number of white stones on Schantzska huset is approximate.

## How it is built

- Three.js draws everything. Surfaces, sky, people, wind, water, gulls, crowd murmur, bells, fire and carols are generated in code. The Swedish dialogue was generated with Sound, edited and levelled in advance. The carols (Stilla natt, O Tannenbaum, Deck the Halls and Jingle Bells) are old enough to be free to use.
- `scripts/fetch-osm.mjs` and `scripts/fetch-elevation.mjs` download the source data (`npm run fetch`).
- `scripts/build-city.mjs` turns it into `public/data/city.json` and `public/data/fields.bin` (`npm run city`, about 10 seconds).
- `src/world` builds the town, `src/render` does light and sky, `src/player` handles walking and the camera, `src/people` makes everyone else (`head.ts` shapes faces, `body.ts` sculpts bodies and clothes, `pose.ts` moves them, `crowd.ts` decides where they go, `folk.ts` draws them, `pigeons.ts` does the birds), `src/core/guide.ts` finds the way to the next stop, `src/core/season.ts` picks the season, `src/core/device.ts` spots phones, `src/core/pace.ts` keeps an even rhythm, and `src/main.ts` ties it together.

- The past lives in `src/time`: `town1520.ts` and `castle1697.ts` build the two moments with the houses in `old.ts` and the church in `church.ts`, `fire.ts` and `smoke.ts` make the fire, `cast.ts` lists the people, and `shift.ts` handles the crossing itself.
- Christmas lives in `src/world/christmas-plan.ts` (where things stand), `christmas.ts` (stalls, goat, garlands), `greenery.ts` (spruces and lights), `src/render/snow.ts` (snowfall and footprints) and `src/audio/choir.ts` (the carols).

You only need the scripts if you want to change or refresh the town itself. The raw downloads are not in the repository, so run `npm run fetch` before `npm run city`.

## Sources

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database License (ODbL). The credit on the start screen has to stay if you publish the project. Heights for the surrounding city come from EU-DEM (European Environment Agency, Copernicus programme).

Facts in the stories come from:

- English and Swedish Wikipedia articles on [Stortorget](https://en.wikipedia.org/wiki/Stortorget), [Schantzska huset](https://sv.wikipedia.org/wiki/Schantzska_huset), [Börshuset](https://sv.wikipedia.org/wiki/B%C3%B6rshuset_i_Stockholm), [Storkyrkan](https://en.wikipedia.org/wiki/Storkyrkan), [the Royal Palace](https://en.wikipedia.org/wiki/Stockholm_Palace), [Saint George and the Dragon](https://en.wikipedia.org/wiki/Saint_George_and_the_Dragon_(Notke)), [Tyska kyrkan](https://en.wikipedia.org/wiki/German_Church,_Stockholm), [Mårten Trotzigs gränd](https://sv.wikipedia.org/wiki/M%C3%A5rten_Trotzigs_gr%C3%A4nd), [the runestone U 53](https://sv.wikipedia.org/wiki/Upplands_runinskrifter_53) and [Kåkbrinken](https://sv.wikipedia.org/wiki/K%C3%A5kbrinken)
- [Kungliga slotten: Why is the palace so big?](https://www.kungligaslotten.se/english/articles-movies-360/the-royal-palace/2019-09-05-why-is-the-palace-so-big.html)
- [Svenska kyrkan](https://www.svenskakyrkan.se/default.aspx?id=551073)
- [AB Stadsholmen fact sheet](https://www.stadsholmen.se/app/uploads/2018/09/Echo1-FAKTABLAD.pdf)
- For the Christmas market: the organiser's pages [stortorgetsjulmarknad.com](https://www.stortorgetsjulmarknad.com/) and [its history](https://www.stortorgetsjulmarknad.com/julmarkandens-historia/), and Swedish Wikipedia on [the market](https://sv.wikipedia.org/wiki/Stortorgets_julmarknad), [Skeppsbron](https://sv.wikipedia.org/wiki/Skeppsbron,_Stockholm), [the straw goat](https://sv.wikipedia.org/wiki/Julbock), [the candle arch](https://sv.wikipedia.org/wiki/Adventsljusstake), [the advent star](https://sv.wikipedia.org/wiki/Adventsstj%C3%A4rna) and [Lucia](https://sv.wikipedia.org/wiki/Lucia)
- For 1520: Wikipedia on the Stockholm Bloodbath in [Swedish](https://sv.wikipedia.org/wiki/Stockholms_blodbad) and [English](https://en.wikipedia.org/wiki/Stockholm_Bloodbath), [the Swedish History Museum](https://historiska.se/en/explore-history/history-hub/the-stockholm-bloodbath/), and Swedish Wikipedia on [the town hall](https://sv.wikipedia.org/wiki/R%C3%A5dstugan,_Stockholm), [the pillory](https://sv.wikipedia.org/wiki/Skamp%C3%A5le), [the well](https://sv.wikipedia.org/wiki/Stortorgsbrunnen), [the city's history](https://sv.wikipedia.org/wiki/Stockholms_historia) and [the painting Vädersolstavlan](https://sv.wikipedia.org/wiki/V%C3%A4dersolstavlan). Clothes: [fashion 1500–1550](https://en.wikipedia.org/wiki/1500%E2%80%931550_in_European_fashion)
- For 1697: Swedish Wikipedia on [Tre Kronor](https://sv.wikipedia.org/wiki/Tre_Kronor_(byggnad)) and [the fire](https://sv.wikipedia.org/wiki/Slottsbranden_1697), [Kungliga slotten: a history of the palace](https://www.kungligaslotten.se/english/articles-movies-360/the-royal-palace/2018-04-13-the-royal-palace-of-stockholm-a-history.html) and English Wikipedia on [the Codex Gigas](https://en.wikipedia.org/wiki/Codex_Gigas). Clothes: [fashion 1650–1700](https://en.wikipedia.org/wiki/1650%E2%80%931700_in_Western_fashion)

Fonts: Libre Caslon Display, Barlow and Barlow Semi Condensed, all under the SIL Open Font License.
