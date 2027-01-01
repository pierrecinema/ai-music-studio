# AI Instruments

> 📍 **In the app:** left menu → 🎻 AI Instruments &nbsp;·&nbsp; [[Home]] &nbsp;·&nbsp; **click an option below** for the detailed description

![AI Instruments stage](https://raw.githubusercontent.com/pierrecinema/ai-music-studio/main/docs/screenshots/instruments-v1.png)


Musicians for your song (menu **🎻 AI Instruments**, new in 0.80).

### Options

<sub>Click a line to open the detailed description.</sub>

<details>
<summary><b>The stage (0.99.11)</b> &nbsp;<sub>The musicians stand on a lit stage:</sub></summary>

The musicians stand on a lit **stage**: **Composer** (song generator), **Drummer**, **Bass player**, **Guitarist**, **Orchestra** and **AI soloist** (text instrument). Those already in your song glow and say *● in your song*. **Click a musician** and their desk opens below:

- **top left:** who they are and what each control does (ⓘ);
- **below:** their own device (each with its own look);
- **top right:** **▶ Preview** (hear it before it goes into the song: the band the first 4 bars, the composer the chorus, the orchestra a demo of the instrument, the AI soloist the notes it will play), **▶ The whole band** (drums, bass and guitar together), **✦ 3 ideas** (three suggestions, each with ▶ to listen, **+ Studio** to put it into the Studio as heard and *Use it* to take over its settings), **+ Into the Studio as heard** (since 1.0.229: exactly what you heard, same notes, same instrument, same sound, at once and without rendering; the orchestra's demo melody goes in as an audio track), **+ The whole band into the Studio** (drums, bass and guitar as three MIDI tracks) and, for the band, **✦ Add and AI render (real sound)**: the part is added and the music AI (ACE-Step) plays it as a real-sounding recording on a new audio track; the MIDI track is muted (minutes without an NVIDIA card; the progress stays under the buttons and it goes on when you leave the page).

The settings of each musician are kept while you look at another one.

The devices: the drummer shows its pattern as a step grid, bass player and guitarist a mini piano roll, all updated as you turn the knobs:
turn a **knob** by dragging it up or down (Shift: finer, mouse wheel, arrow keys; double-click: back to its default),
step through an **LCD** with ◀ ▶ or click it for the list. With the AI assistant closed the page uses the whole width.

</details>

<details>
<summary><b>Sound packs: real instruments (every PC)</b> &nbsp;<sub>The song generator, the band and every MIDI track sound much better with the sound packs:</sub></summary>

The song generator, the band and every MIDI track sound much better with the **sound packs**: recorded instruments instead of the simple synthesizer. Install them once in [[Settings]] → *Audio* → *Sound packs* (or with **Install** at the top of this page while none is installed): **Band** (a recorded drum kit with soft and hard hits, electric bass, electric, acoustic and nylon guitar: the AI band plays them, about 47 MB), **Salamander Grand Piano** (concert grand, 22 MB), **VSCO-2 Orchestra** (strings and brass, about 330 MB), **MuseScore General** (48 MB) and **GeneralUser GS** (28 MB). The best installed pack plays each instrument; the instrument list in the Studio shows which one. The song generator then picks a band for each genre (for example funk: clavinet, slap bass, brass section; jazz: alto sax, upright bass, piano, jazz kit; ballad: piano, strings, brushes) and sets a first mix: levels per part and a little room reverb. Any track can switch to another instrument in the Studio: *Channel → Instrument*.

**Dry by default** (1.0.224): all these instruments play without any room or echo, in the preview and in the Studio. In the Studio the *Room* slider below the
instrument of a track adds a little room; for more add the *Reverb* effect. Songs saved with an older version keep the room they had.

**Recorded drum kits** (1.0.223, part of the app, nothing to install): a **rock kit** and a **jazz kit** with several loudness levels per drum and
takes that play in turn. Pop, Rock, Funk, Reggae and Metal songs and the drummer's acoustic styles play the rock kit; Jazz, Bossa nova and Ballad the
jazz kit; the electronic genres keep their drum machines. In the Studio choose them for any MIDI track under *Drums*: *Rock kit (recorded)*, *Jazz kit
(recorded)*. Songs from older versions keep their drums. For the drums of a sound pack or of
your own SoundFont choose *Drum kit (standard)* there. Both kits are public domain (CC0): [Big Rusty Drums](https://github.com/sfzinstruments/karoryfer.big-rusty-drums)
by Karoryfer Samples and [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums) by Versilian Studios.

**Your own SoundFont:** in the same place, *Add your own SoundFont…* takes a `.sf2` or `.sf3` file (for example Timbres Of Heaven). The app copies it, shows it in the list and plays its instruments first; the limit is 1.2 GB (SF3 is compressed). Files you add are not part of the app and are not shared.

</details>

<details>
<summary><b>Song generator (0.81, every PC)</b> &nbsp;<sub>A whole song as MIDI.</sub></summary>

A whole song as MIDI. Choose the **genre** (33 since 1.0.234: pop, indie, rock, punk rock, rock 'n' roll, blues, country, ballad, house, deep house,
progressive house, tech house, techno, melodic techno, trance, EDM, **acid / rave**, afro house, drum & bass, disco, synthwave, hip-hop, lo-fi, soul / R&B, trap / rap, funk,
reggaeton, Latin pop, bossa nova, chill-out, jazz, reggae, metal), the **key**, **major or minor** and the **tempo** (knob; the genre sets a typical one).
The coloured strip shows the form (intro, verse, pre-chorus, chorus, bridge or drop, outro) and the line under it the
length and the first chords. **Parts** switch melody, keys, bass, drums and guitar on or off.

**Real drummer** (1.0.221, on by default): the drums are recordings of real drummers with their timing, ghost notes and fills, instead of
programmed patterns. There are recordings for pop, rock, ballad, house (drummers with a straight kick), funk, jazz and reggae; tech house,
acid, afro house, trap, reggaeton and metal keep the patterns. One drummer plays the whole song, calmer in the verse and louder in
the chorus; another *Take* has another drummer or another part of the groove. Switch it off for the programmed patterns.
When you publish a song with these drums, name the source, see [[Rights on Your Tracks]].

**Make the song in the Studio** adds one MIDI track per part after what is already in the project, sets the project
tempo (switch) and puts a marker at each part (switch). The chords of a part stay the same each time it comes back;
the melody follows them and sits higher in the chorus; the band plays louder in the chorus and the drop.
**Acid / Rave** (132 BPM, minor) plays with the built-in sounds *Drum machine 909*, *Acid bass (303 style)* and *Rave synth*: the bass is one repeating bar of sixteenth steps with accents and slides, transposed by the chord; for the real 303 sound put it on the free JC-303 plugin ([[Settings]] → *Plugins*). **🎲 Take** makes another version. Every part can be edited in the [[Piano Roll]] and played by any built-in sound or
VST instrument, or by the AI orchestra below.

</details>

<details>
<summary><b>Virtual band (every PC, nothing to install)</b> &nbsp;<sub>A drummer, a bass player and a guitarist play along with your song.</sub></summary>

A **drummer**, a **bass player** and a **guitarist** play along with your song.

1. **Chords:** *From the song* reads the chords of your MIDI tracks bar by bar (drum tracks are left out), or choose
   *Type them* and write them in the field marked *Chords (type here)*: `Am F C G`, `C | G Am | F -` (`|` separates bars, two chords in a bar share it, `-` holds
   the chord). Chords like `Am`, `F`, `C#m7`, `Bb`, `G7`, `Fmaj7`, `Dsus4`, `E5`, `F/A` are understood. The line under
   it shows what the players will play.
2. **Where:** from which bar, for how many bars. **Take n ›** makes the players play another part: another groove and other fills (since 1.0.225 in every style: 7 or 8 grooves for each drum style, 5 parts for each bass and guitar style). A running preview goes on with the new take, **‹** goes back to the take before.
3. Pick a style for each player and press **Add to the Studio**, or **Add the whole band**.

| Player | Styles | Settings |
|---|---|---|
| 🥁 Drummer | Rock, Pop, Hip-hop / boom bap, Trap, House, Tech house, Afro house, Funk, Reggaeton, Drum & bass, Ballad, Jazz (swing), Bossa nova, Metal, Disco, Reggae | **Real drummer** (recordings, see below), Intensity (sparse … busy), Feel (exact … loose), Swing, Fills every 4 / 8 bars or none; a crash on the first bar and after each fill |
| 🎸 Bass player | Long notes, Rock eighths, Root and fifth, Octaves (disco), Walking bass (jazz), Funk, House (offbeat), 808 (trap), Reggae (one drop), Afro house, **Acid (303 sequence: sixteenth steps, accents, slides)** | Intensity |
| 🎸 Guitarist | Strumming, Ballad, Fingerpicking, Power chords (rock), Funk scratch, Reggae / ska, Afro / highlife picking, Jazz comping | Intensity, Distorted guitar |

**Real drummer** (1.0.221, the button next to the style, on by default) plays recordings of real drummers for Rock, Pop, Hip-hop, House, Funk, Ballad, Jazz,
Bossa nova, Disco and Reggae; the other styles have none and play the programmed patterns. *Intensity* chooses a calmer or a busier part of the
recording, *Take* another drummer, *Feel* at 30 % is exactly the timing that was played (0 % puts it on the grid, more makes it looser), and *Fills* are the
drummer's own. *Swing* only changes recordings that are played straight. Only in 4/4. When you publish a song with it, name the source, see [[Rights on Your Tracks]].

Each player becomes a new **MIDI track** with one clip: edit it in the [[Piano Roll]], move it, copy it. It plays with
a sound of the app (recorded drum kit, bass, clean or distorted guitar, 808): change it in **Channel → Instrument** to another
built-in sound or any VST instrument. Swing set at the drummer also swings the bass and the guitar.

The **singer** comes with the Vocal Editor (0.90).

</details>

<details>
<summary><b>AI orchestra (MIDI-DDSP)</b> &nbsp;<sub>A MIDI track played by AI like a real musician.</sub></summary>

A MIDI track played by AI like a real musician. **MIDI-DDSP** (Google Magenta, Apache 2.0) was trained on recordings
of real players: it decides how each note is played (bow, breath, vibrato, swell, attack) and makes the sound.
13 instruments: violin, viola, cello, double bass, flute, oboe, clarinet, saxophone, bassoon, trumpet, French horn,
trombone, tuba. It runs on the processor: no graphics card needed.

- Install once: [[Settings]] → AI Engines → **AI Instruments (MIDI-DDSP)** → Install selected (about 1.5 GB, needs
  Python 3.10 or 3.11). The models (about 80 MB) come from GitHub.
- Choose the **MIDI track** and the **instrument**. Notes outside the instrument's range are moved by octaves
  (a hint shows how many), or use **Transpose**.
- **Vibrato, Dynamics, Brightness, Attack** change how the AI plays; **Velocity** sets how much the velocities of
  your notes count.
- **Players for chords:** the instrument plays one note at a time; chords are spread over this many players
  (like a section).
- **Play with the AI instrument:** the result is a new **audio track** under the others, starting at the bar of the
  first note, and it is kept in the [[Library]] (folder *AI Instruments*). *Mute the MIDI track afterwards* is on by
  default. A minute of music takes a few minutes on an older processor.

In the [[Studio]], **Channel → 🎻 AI instrument…** opens this page with that track chosen.

</details>

<details>
<summary><b>Any instrument by text (ACE-Step cover)</b> &nbsp;<sub>Describe the instrument or style in the field Instrument / style (type here), or click one of the suggestions (electr…</sub></summary>

Describe the instrument or style in the field *Instrument / style (type here)*, or click one of the suggestions (*electric guitar, overdrive*, *jazz piano trio*, *sitar*, *string orchestra* …):
ACE-Step plays your MIDI track in it. The MIDI track is first played by the built-in sound as a guide, then ACE-Step
makes a cover of it. **Follow the notes**: low lets the AI play freely in the style, high keeps it close to your notes
and timing. Needs the ACE-Step engine ([[Settings]] → AI Engines → Music generator (ACE-Step)); fast with an NVIDIA
graphics card, very slow on the processor (the page says so). The result is an audio track in the Studio and in the
Library.

</details>
