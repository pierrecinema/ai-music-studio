# Studio ⊞

> 📍 **In the app:** left menu → ⊞ Studio &nbsp;·&nbsp; [[Home]] &nbsp;·&nbsp; **click an option below** for the detailed description

**Let the AI build with you** (since 1.0.229): **✦ AI assistant** in the top bar opens a window at the bottom centre. Say what you want, it adds tracks, chords, beats, effects and automation, asks back when something is open, and *Take back* undoes its last answer. See [[AI Chat]].

![Studio with the Piano Roll under the tracks](https://raw.githubusercontent.com/pierrecinema/ai-music-studio/main/docs/screenshots/studio-pianoroll-v1.png)

![The selected track's effects as rack modules](https://raw.githubusercontent.com/pierrecinema/ai-music-studio/main/docs/screenshots/studio-v1.png)


The arrangement view (DAW), with the shortcuts of Ableton Live or Cubase ([[Keyboard Shortcuts]]).

### Options

<sub>Click a line to open the detailed description.</sub>

<details>
<summary><b>Toolbar</b> &nbsp;<sub>One row, the functions in groups (on a narrow window it wraps):</sub></summary>

One row, the functions in groups (on a narrow window it wraps):

| Button | What it does |
|---|---|
| **+ Track ▾** | adds an **audio track**, a **MIDI track** or a **return track** (a shared reverb or delay; every track sends to it with its send knob) |
| **Import audio…** | wav, mp3, flac, ogg, m4a, aiff onto a track (dragging files from Explorer works too); MIDI files (.mid) become MIDI tracks |
| **↖ ✂ 🧲** | the tools: ↖ pointer (select, move, trim), ✂ scissors (click a clip to cut it there, or drag over a range, also over several tracks, to cut it out as its own clip; on the grid, Alt: exactly; afterwards the pointer is back), 🧲 grid on / off |
| **Grid, Quantize, ⚙** | grid from 1 bar to 1/64, triplets; the 🧲 button switches the grid off (yellow: everything moves freely, Ctrl+4); hold **Alt** to move freely once. Zoomed in far (up to 16×) the grid is magnetic: clips snap only near a grid line and move steplessly in between, for lining up beats. With the grid off, **← →** move the selected clip by one pixel |
| **⟳ Loop** | loop (cycle) on/off; drag the range in the strip under the markers |
| **Punch in / Punch out** | recording starts / stops at the range in the strip under the markers. Switching **Punch in** on puts the start of the range at the playhead, switching **Punch out** on puts its end there (while the loop is on, its range stays). The same buttons are at the bottom of the [[Mixer]] |
| **♩ (count-in)** | off, 1, 2 or 4 bars of clicks before recording |
| **+ Marker** | a marker at the playhead |
| **Tempo** | shows the tempo track (tempo changes during the song) |
| **Zoom − + ⤢** | zoom out, zoom in (also Ctrl + mouse wheel): the playhead stays where it is on the screen; ⤢ shows the whole song |
| **Master FX** | shows the effects on the master (built in or VST plugins, after all tracks); see [[Mixer]] |
| **Export** | quick export of the whole song as WAV or MP3 |
| **⋯** | **Channel** (the channel tab of the selected track: colour, volume, pan, mute/solo, the **instrument** of a MIDI track, effects, sends, group, automation, meter), **Sync all to … BPM** / **Sync N selected** (brings all audio, or the selected clips together, in time with the master BPM: [[Beat Matching and Sync]]), **Beat match…** (measures the selected audio clip and offers to sync it) |

</details>

<details>
<summary><b>Detail area</b> &nbsp;<sub>Under the tracks (when no Piano Roll or Mixer panel is open below):</sub></summary>

Under the tracks (when no Piano Roll or Mixer panel is open below):
- **A MIDI track:** on the left the track (instrument, **Room**, output, colour) and its effects; *Room* (1.0.224) puts a little room around an instrument of a sound pack or a recorded drum kit, 0 % is dry; on the right the **Piano Roll** itself, for the selected clip (draw, select, erase, grid, quantize, ● Rec, velocity; *Export / Import .mid* are in the full Piano Roll).
- **An audio track:** **Track** (recording input, output, colour), **Clip** (gain, song tempo, SYNC, MASTER, fades, WARP and the waveform) and **Effects (inserts)** (on / off, × remove, *+ Effect…*, a VST plugin's name opens its window, *Settings* opens the effects lane).
- **The waveform of the clip:** click or drag in it and the playhead jumps there. Ctrl + mouse wheel or **− / +** zooms, the mouse wheel moves along, **⤢** shows the whole clip.
- **Amount of an effect:** the small knob with the percentage next to *on* sets how much of the effect is heard (dry / wet), also for VST plugins. Drag it up or down; double-click: usual value. The same knob is in the channel tab and in the effects lane.

**▾** folds it away, **▴ Details** brings it back; drag its upper edge for more or less height (double-click: normal height).

</details>

<details>
<summary><b>Tracks and clips</b> &nbsp;<sub>Drag clips to move them (also to another track), drag their edges to trim.</sub></summary>

- **Drag** clips to move them (also to another track), drag their edges to trim. **Drag a clip onto the dashed area under the last track** ("+ Drag a clip here for a new track"): a new track is made for it (audio or MIDI).
- **Mark several tracks (since 1.0.248):** Ctrl+click on a track marks it as well, Ctrl+click again takes it out, Shift+click marks all up to this one. **M**, **S**, the track colour, **Put into a new group (Ctrl+G)** and **Delete** then work on all marked tracks. A plain click marks only that track again.
- **Select several clips:** Ctrl+click or Shift+click, drag a frame, or **Ctrl+A**. A bar shows *N clips selected* with **Sync together**, **Consolidate**, **Loop selection**, **Group tracks** and **Clear selection**.
- **Ctrl+C / Ctrl+X / Ctrl+V:** paste at the playhead; pressing again puts the next copy right behind. **Ctrl+D** duplicates right after the clip (loops line up without a gap).
- **Split at the playhead:** Ctrl+E (Cubase Alt+X). **Delete:** Del (Ctrl+Z brings it back).
- **Track height:** drag the lower edge of a track up or down; double-click the edge for the normal height.
- **Rename a track:** double-click its name. **Reorder:** drag the `⋮⋮` grip. **Zoom:** Ctrl+mouse wheel.
- **Lock a track:** click the small lock in its header. Its clips, notes, takes and automation can then not be changed, moved or recorded over by accident; volume, pan, mute, solo and effects still work. Click again to unlock.
- **On the clip** (audio): the white squares at the top corners set the fade in and out (drag inwards), the line across the clip is its volume (drag up or down); double-click resets.
- **Clip tools** (selected audio clip; in the detail area, or above the tracks when it is folded away or a panel is open below): gain, fade in/out, **Song tempo** (the tempo the song itself was made at, not the project tempo; correct it only if the measurement is off), **SYNC**, **MASTER**.

</details>

<details>
<summary><b>Right-click on a clip</b> &nbsp;<sub>SYNC to the master BPM (or SYNC the N selected clips together), Make this the MASTER tempo, Split at the playhead, Du…</sub></summary>

**SYNC to the master BPM** (or **SYNC the N selected clips together**), **Make this the MASTER tempo**, **Split at the playhead**, **Duplicate clip**, **Quantize**, **Consolidate selection (Ctrl+J)**, **Export as MIDI file (.mid)…** (MIDI clips), **Crossfade with the clip before (X)**, **Loop this clip (Ctrl+L)**, **Edit warp markers**, **Split into stems (Demucs)** (progress at the top right, the stems arrive as new tracks in a group), **Delete clip**.

</details>

<details>
<summary><b>Right-click on a track header</b> &nbsp;<sub>Rename track, Duplicate track, Show automation, Put into a new group (Ctrl+G) / Take out of the group / Ungroup, Dele…</sub></summary>

| Entry | What it does |
|---|---|
| **Rename track** | Edit the name in the header. |
| **Duplicate track** | Makes a copy of the track. |
| **Show automation** | Opens the automation lanes of this track (volume, pan, effects). |
| **Put into a new group (Ctrl+G)** | Groups the track; **Take out of the group** and **Ungroup** undo it. |
| **Delete track** | Removes the track with all its clips (**Ctrl+Z** brings it back). |
| **Track colour** | The palette or any colour; see *Track colour*. |

</details>

<details>
<summary><b>Playhead</b> &nbsp;<sub>The line in the accent colour shows where the song plays.</sub></summary>

The line in the accent colour shows where the song plays. **Click or double-click** any empty place to move it there, **drag it** (the line or the small triangle on top) to any point, or **click or drag in the bar numbers** of the ruler. It snaps to the grid; hold **Alt** for a free position. Dragged past the left or right edge of the lanes, the view scrolls along (faster the further out). While playing, playback jumps there when you let go. **Changing the tempo while playing:** synced songs are stretched to the new tempo first; the Studio shows *Adjusting to the new tempo…* and the old tempo plays on until then. **Home** (Ableton) or **Num .** (Cubase) goes back to the start.

</details>

<details>
<summary><b>Ruler, markers, tempo</b> &nbsp;<sub>Click the ruler to set the playhead.</sub></summary>

- Click the ruler to set the playhead. **Right-click the ruler:** time signature from this bar on. The button at the left of the ruler (*Ruler: bars / time*) switches between bar numbers and the time. With bars, the small grey numbers next to them are the **time** (minutes:seconds, following the tempo; far zoomed out only the bar numbers stay). The position display in the top bar shows bars or minutes:seconds: click it to switch.
- **Stop button:** it goes back to the start. **Right-click it** to choose another way (it is remembered): *stay where it is*, *back to where playback started*, or *back to the start of the previous clip* (each further press goes one clip back). *Previous clip* means the clip before the one that is playing. In the first two of these, a second press goes to the start of the song. Once you have chosen a way, the **space bar** does the same; before that it stops in place.
- **Markers:** double-click the marker row to add one, drag to move, click to jump, right-click to rename or delete. Double-click a cycle marker to loop that part. The app sets no markers by itself; part markers (*Intro*, *Verse* …) from projects made before 1.0.241 are taken out when the project is opened (since 1.0.255). Right-click the empty marker row to bring them back.
- **Tempo track:** double-click to add a tempo change, drag to move it, right-click to set the BPM or delete. **✎** switches the pencil on: hold the mouse down and draw the tempo, one step per beat (or per grid step if it is longer); the BPM is shown next to the mouse.
- **Type a value:** click the number next to a volume, pan, send or effect slider (in the track header also the letter of a send), type it and press Enter; Esc keeps the old value. Volume is in dB (`-6`), pan is `30 L`, `R 20` or `C`, sends are in per cent, frequencies can be `1.2k`.

</details>

<details>
<summary><b>Automation</b> &nbsp;<sub>A on the track (Ableton:</sub></summary>

**A** on the track (Ableton: A; or right-click → *Show automation*) opens **volume and pan** as two lanes below the track. In each lane: click adds a point, drag moves it (Shift: only in time, Alt: off the grid), double-click deletes it, **Clear** removes all. **▾ / ▸** makes a lane small, the selector switches it to another value (pan, a send), the **FX** menu picks an effect or plugin on the track and then the parameter to automate (EQ, compressor, filter, delay, reverb, VST plugins), **+** adds a lane, **×** closes it (the points stay). **Right-click** in a lane → *Learn a MIDI knob for this lane…* (or **Ctrl+M**) and then a knob or fader on a MIDI device (Akai MPK mini …) links that control to the open lane's parameter. Playback and export follow the curves.

**Pencil (✎ in the lane, since 1.0.180):** hold the mouse button and draw the curve freely. Only the part you draw over is replaced, the lane before and after it stays. Click ✎ again to edit single points.

**Record automation with the Record button (since 1.0.250):** while **●** is on and the song plays, every fader and knob you move is recorded, with the mouse or a MIDI controller. An existing curve is corrected only where you moved it; where there is none, a new one is made and stays where you left the knob. Without recording, a linked MIDI knob decides over the curve until you stop the song.

The lane opens with the first movement and draws the new part as a red line while you turn; a MIDI knob counts as let go after a second without movement (since 1.0.253). On an audio track ● also records the microphone. Without one (none chosen, none found, or blocked by Windows) the song plays and only the movements are recorded (since 1.0.252); a line at the bottom says so. To link a knob of your controller with a fader or an effect setting: press **Ctrl+M**, click it, move the knob ([[Settings]] → MIDI).

**Record automation (A next to the Record button, since 1.0.180):** press Play and move a control; its movement is written into its lane, which opens by itself. It works with volume, pan, sends, the settings of the built-in effects and **the knobs in the window of a VST effect or instrument** on a track, in the Studio, the [[Mixer]], the *Channel* panel and with MIDI faders and knobs that are linked to them. Click **A** to change the mode:
- **Touch:** records while you move or hold the control. When you let go, the lane goes on as before.
- **Latch:** records from the first movement until you stop; the control stays where you left it.

Recording again replaces that part, Ctrl+Z takes it back. Loading a preset in a plugin (many knobs at once) is not recorded. Plugins on the master have no lanes. The normal Record button records sound and notes, not controls.

Faders and pan knobs **move with their lane** while the song plays. While a lane has points, its control on the screen is locked unless you record (● or A).

**Effect and plugin parameters:** **Automate…** next to a built-in effect (EQ, compressor, filter, delay / reverb mix) or a plugin's *Open* (effects lane, effect rack, Channel → Instrument) lists its knobs; pick one and its lane opens under the track. Or in the selector of a lane, *Plugin parameter → <plugin>: choose a parameter…* lists every automatable parameter of a VST effect or instrument on the track (with a search box). The lane starts at the plugin's current value; draw it like volume. Playback and export follow it exactly.

**Presets:** *Presets…* next to a plugin's *Open* saves its current settings under a name (*Save current settings…*) and loads them again in any project.

</details>

<details>
<summary><b>Effects (FX)</b> &nbsp;<sub>FX on the track opens its effects lane:</sub></summary>

**FX** on the track opens its effects lane: **+ Effect…** adds an **EQ** (low / mid / high), **compressor**, **delay** (in beats), **reverb**, **filter** (low-pass / high-pass), and the processors of [[Mastering]]: **dynamic EQ**, **saturation / exciter**, **stereo / mono bass**, **stereo widener** (six ways, also stereo from a mono track; see [[Mastering]]), **noise gate**, **transient shaper**, **tilt EQ and sides**, **compressor with 8 bands**, **leveler**, **soft clipper** (these six since 1.0.230) and the **true-peak limiter**. **Point at the name** of an effect or plugin and a short text says what it is for; plugins the app does not know are shown as external VST plugins. Every effect has its settings as sliders (double-click: default), ⏻ on / bypass, ◀ ▶ for the order and × to remove it. **⧉** copies an effect with its current settings to the same track (right behind it) or to another track; **⇄** replaces it with another built-in effect or VST plugin at the same place (it asks first, because the settings of the old one are lost). The sound goes through them in order, before the fader.

The **Channel** panel on the right (button *Channel*) shows the same effects of the selected track: ⏻ on / off, **Open** (plugin window) or **Edit** (built-in effect: its sliders in the effects lane), ▲ ▼ order, × remove, and **+ Effect…** to add one.

**VST plugins:** your own VST3 and VST2 effects are listed in **+ Effect…** under *VST plugins* (the ones ticked in [[Settings]] → *Plugins*). **Favorites** (☆ there or in the Channel panel) and the **last used** ones are at the top of the menu. Adding one opens the plugin's own window; **Open** opens it again (it stays above the app). ⏻ bypasses it, ◀ ▶ and × work as with the built-in effects. The plugin's settings are saved with the project and the export includes the plugin. A plugin that cannot be loaded (for example after moving the project to another PC) is marked *not loaded* and the track plays without it; its settings stay in the project. 64-bit and 32-bit plugins work (32-bit ones are marked in the menu). On a MIDI track, **+ Effect…** also lists your VST instruments at the top (*VST instruments*): picking one makes it the instrument of the track, like *Channel → Instrument*. **Channel → Instrument** offers, once the **sound pack** is installed ([[Settings]] → *Audio*), about 50 real instruments in the groups *Sound pack: Drums / Keys / Guitar and bass / Orchestra / Solo and synth*; tracks with a built-in sound then play the matching real instrument by themselves. It also offers the **built-in sounds**: synth (soft, lead, bass), electric piano, clean and distorted guitar, 808 bass and a General MIDI **drum kit** (kick 36, snare 38, clap 39, hi-hats 42/46, toms, crash 49, ride 51 …). **🎻 AI instrument…** in the Channel tab opens [[AI Instruments]] with the track chosen. A built-in effect setting with an automation lane follows the lane on screen too: its knob in the effect rack and its slider in the effects lane show the value at the playhead. The **CH** button next to **FX** on each track opens the *Channel* panel for that track (instrument, effects, sends); it is green when the track plays a VST instrument.

</details>

<details>
<summary><b>Track colour</b> &nbsp;<sub>Right-click a track header, or click the colour strip at its left:</sub></summary>

Right-click a track header, or click the colour strip at its left: pick a colour from the palette or choose any colour. The colour is used for the strip, the clips' title bars, and the notes of MIDI clips.

</details>

<details>
<summary><b>Recording</b> &nbsp;<sub>MIDI:</sub></summary>

**MIDI:** select a MIDI track or a MIDI clip (or open the Piano Roll) and press ● (top bar), **Ctrl+R** or **● Rec** in the Piano Roll. The song plays; what you play on the Piano Roll's keyboard or on a MIDI keyboard becomes notes in the clip, as long as you hold the keys. Press again or Space to stop.
**Audio:** on an audio track the same buttons record from the microphone or audio interface. In a loop, every pass becomes a take in its own lane (**T** on the track shows them); click a take to use it.
**Arm a track:** the red **●** in a track header arms it (one track at a time): the recording goes to that track, audio or MIDI, whichever track is selected. While recording, the armed track has a red frame and the take grows on it as a red clip with the input's waveform.
**Input (audio tracks):** the small list next to the volume slider chooses the input device of the track (*Settings → Audio*, or any microphone, line input, audio interface or USB device) and which of its inputs: **In 1+2** (stereo), **In 1** or **In 2** (mono). A device chosen here applies to this track only. A microphone or guitar on one input of a stereo interface belongs on **In 1** / **In 2**: it is then recorded in the middle (pan it with the track's pan) instead of on one side.
**"Permission denied by system"**: Windows blocks the microphone for desktop apps. Open *Windows Settings → Privacy & security → Microphone* (with an empty Studio the app opens it): switch on *Microphone access* and *Let desktop apps access your microphone*, then record again.

</details>

<details>
<summary><b>Warp markers</b> &nbsp;<sub>Right-click → Edit warp markers:</sub></summary>

Warp markers let you stretch parts of an audio clip onto other beats without changing the pitch.

- Select the clip and press **WARP** in the clip bar (or right-click → *Edit warp markers*).
- **Double-click the waveform** to pin a moment of the audio with a marker.
- **Drag a marker onto another beat:** the audio between the markers is stretched or squeezed, the pitch stays.
- **Alt+click** a marker deletes it; **Clear N** in the clip bar removes all markers of the clip.

The clip bar also shows *Song tempo* (the measured tempo of the song, correct it with **÷2 / ×2** or by typing if the measurement is half, double or a bit off), **SYNC**, **MASTER**, **Gain** and **Fade in / out**. See [[Beat Matching and Sync]].

</details>

<details>
<summary><b>Track header</b> &nbsp;<sub>The colour strip on the left (click:</sub></summary>

The colour strip on the left (click: colour), the whole track name (double-click to rename), the type (Audio, MIDI, group, or the VST instrument) and the buttons **●** (arm for recording), **M** (mute), **S** (solo), **FX** (only when the track has effects: the effects lane) and **⋯** (rename, effects, channel, automation lanes, take lanes, duplicate, group, delete; the same as a right-click). The third row has (on audio tracks) the recording input, the **volume** fader with its value in **dB** (double-click: −1.9 dB), the **pan** knob (drag up / down, double-click: middle) and one small send slider per return track. The level meter is the thin bar on the right edge.

</details>

<details>
<summary><b>Clips and waveforms</b> &nbsp;<sub>A clip has a title bar in the track colour;</sub></summary>

A clip has a title bar in the track colour; below it the notes (MIDI) or the waveform (audio). The waveform is drawn from the samples themselves, like in [[Mastering]]: each column shows the lowest and highest sample of its time, so it stays detailed at every zoom, down to single waves. Select a clip to get the **clip bar**: **Gain** (0–200 %, double-click resets to 0 dB), **Song tempo** with **SYNC** and **MASTER**, **Fade in / Fade out** in seconds and **WARP**. Drag the ends of a clip to trim it, drag the clip to move it (it snaps to the grid).

</details>

<details>
<summary><b>Studio and Mixer height</b> &nbsp;<sub>Drag the divider between the Studio and the Mixer to any height;</sub></summary>

Drag the divider between the Studio and the [[Mixer]] to any height; double-click resets it.

**Groups:** a group track shows the clips of its tracks as bars with their name and waveform, one row per track (the group is as high as its tracks need). Double-click the group's lane (a bar or anywhere on it): the group's own row becomes large, every stem in it with a big waveform; another double-click, or the **⇕** button in the group's header, brings it back to its normal height (▶ / ▼ opens the group with its tracks below) (handy after *Split into stems*).

</details>

<details>
<summary><b>Instruments (VST)</b> &nbsp;<sub>MIDI effects:</sub></summary>

**MIDI effects:** on a MIDI track with a VST instrument, *Channel → MIDI effects → + MIDI effect…* puts an arpeggiator, sequencer or chord / pattern generator (BlueArp, Stochas, CodeFN42, HY plugins …) in front of the instrument. The instrument plays what the MIDI effect makes, in the Studio, the Piano Roll, from a MIDI keyboard and in the export. Several can be chained (▲ ▼), ⏻ bypasses one, *Open* shows its window. Plugins get the song's tempo and position, so arpeggiators and sequencers play in time.

A MIDI track plays its notes with the built-in synth, or with a **VST instrument**: *Channel → Instrument*, then pick one of your instrument plugins (Settings → Plugins; free ones: *Free instruments* there). Its window opens; **Open** opens it again, ⏻ switches back to the built-in synth. The built-in sounds (*Channel → Instrument*) include two **drum machines**, *Drum machine 808* and *Drum machine 909*: they play the General MIDI drum notes (36 kick, 38 snare, 39 clap, 42 / 46 hi-hats, toms, cowbell …) and are made in code, like the circuits of the machines (a long falling sine for the 808 kick, six square waves for the hats, bursts of noise for the clap); they sound like those machines, not like their recordings. For the acid bass of house and techno install the free **JC-303** (a TB-303 synthesizer, GPL-3) in *Settings → Plugins → Free instruments* with one click and put it on a MIDI track. The instrument plays the clips, the notes you play in the Piano Roll and on a MIDI keyboard, MIDI recordings and the export. Its settings are saved with the project.

</details>
