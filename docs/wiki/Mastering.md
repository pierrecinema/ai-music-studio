# Mastering ◎

> 📍 **In the app:** left menu → ◎ Mastering &nbsp;·&nbsp; [[Home]] &nbsp;·&nbsp; **click an option below** for the detailed description

A mastering workspace: drop a song in, hear it through a mastering chain, compare it with the original at the same
loudness, see every measurement before and after, and export it in any format. Everything runs in the app (no
plugin needed); what you hear while playing is exactly what is written to the file.

![Mastering: waveform with a marked region, edit bar and meters](https://raw.githubusercontent.com/pierrecinema/ai-music-studio/main/docs/screenshots/mastering-v1.png)

### Options

<sub>Click a line to open the detailed description.</sub>

<details>
<summary><b>Open a song</b> &nbsp;<sub>Drag audio files (WAV, MP3, FLAC, OGG, M4A, AIFF) from the Explorer onto the page, or press Open….</sub></summary>

- **Drag** audio files (WAV, MP3, FLAC, OGG, M4A, AIFF) from the Explorer onto the page, or press **Open…**.
- **Library:** the **Mastering** button on a song. **Create music:** **Mastering** under a result.
  **Studio:** **File → Send song to Mastering** (renders the mix and opens it here).
- Open songs are tabs at the top (× closes one, **Close all** closes all of them at once); **Recent…** lists the last 12.

**Speed:** the master is rendered by the same processing code as the live chain, but directly in several worker threads (not through the browser's audio graph), so a long mix takes minutes. A chain with a VST plugin is rendered the slower way (through the plugin host), with percent and time left; the automatic *after* measurement then uses 8 short pieces.

**Long mixes:** over 10 minutes **Export…** renders 5 minutes at a time (up to 4 pieces at the same time on a computer with several cores) with percent and time left; also over 10 minutes the *after* values are measured on 8 pieces of one minute spread over the song (playing always uses the whole song), so they appear soon after every change.

**Big files:** a WAV from 64 MB up is read in pieces with a progress bar. A WAV that is too big for the memory (from about 2 hours 10 minutes at 48 kHz, for example a 3 hour DJ set) stays on the disk, like in Audacity or WaveLab: opening reads it once (waveform and loudness of the whole song), playing streams it through the chain, zooming in loads a finer waveform, and **Export…** masters it 5 minutes at a time and writes the formats from the file (files above 4 GB too; the formats are written by ffmpeg, so a very long song needs it, it is installed on first use). For such a song the *after* values and the assistant look at 8 pieces of one minute spread over the song, and cutting / editing is not available. Other formats (MP3, FLAC…) from 8 MB up are converted by ffmpeg to a temporary WAV first, with percent and time left (the temporary file needs about 1.4 GB per hour and is deleted afterwards), then opened like a WAV; they must fit into the memory.

</details>

<details>
<summary><b>Listen and compare</b> &nbsp;<sub>▶ Play / ❚❚ Pause (or Space on this page), ⏮ back to the start.</sub></summary>

- **▶ Play / ❚❚ Pause** (or **Space** on this page), **⏮** back to the start.
- **After / Before (A/B):** "Before" is the original, "After" the master. The whole page follows: the numbers, the
  waveform, the spectrum and the loudness curve of the side you hear are shown bright, the other side dim. In "Before"
  every control of the chain shows its starting value (read-only); in "After" each control you moved is marked
  purple with a dot.
- **Same loudness** (on by default): while comparing, the louder of the two is turned down, so you judge the sound,
  not the volume. Switch it off to hear how much louder the master really is. The meters always show the real level.
- **Waveform:** follows Before / After (or both, grey and purple), clipping in red. Click to play from there; **drag the white play line (its ▼ grip) or along the time ruler** to move through the song, also while it plays; **drag elsewhere to mark a region**,
  **⟲ Loop** plays it again and again. **Ctrl + wheel** or the slider zooms, also further out than the whole song; the view always reaches past the end of the song (darker), so the end is easy to see and to mark; **⤢** shows the whole song.

</details>

<details>
<summary><b>Edit (cut and more)</b> &nbsp;<sub>Drag in the waveform to mark a region, then in the Edit bar:</sub></summary>

Drag in the waveform to mark a region, then in the **Edit** bar:
- **✂ Cut** (Ctrl+X), **Copy** (Ctrl+C), **Paste** at the play position (Ctrl+V), **Delete** (Del), **Crop** (keep only the region), **Silence**.
- **Fade in / Fade out** over the region with an **S-curve**, **linear** or **logarithmic** shape.
- **Gain dB** and **Normalise** (peak −1 dBFS or −14 LUFS) for the region, or the whole song when nothing is marked; **Level out** evens out slow loudness differences (a DJ set that starts quiet and gets louder, a loud and a quiet half): every second is measured and the song is slowly pulled toward its typical loudness (up to +12 / −9 dB), the dynamics inside a section stay; **Trim silence** at start and end; **DC** removes a DC offset.
- **↶ / ↷** (Ctrl+Z / Ctrl+Y) undo and redo; **n steps ▸** lists them. **+ Marker** at the play position (names can be edited, click the time to jump there).
- The original file is never changed: the steps are applied when you export. They are kept while the app runs.

</details>

<details>
<summary><b>VST plugins in the chain</b> &nbsp;<sub>VST + VST plugin… (in front of + Add…) lists your VST plugins (from Settings → Plugins).</sub></summary>

**VST + VST plugin…** (in front of **+ Add…**) lists your VST plugins (from [[Settings]] → Plugins). A plugin can sit anywhere in the chain: move it with **↑ ↓**. **Open the plugin window** shows its own controls; **⏻** switches it on and off without changing the timing of the song. Its settings are saved with the song and used in the export. Plugins are processed in the same order as the built-in modules, from the top slot down.

</details>

<details>
<summary><b>Check the song</b> &nbsp;<sub>🔍 marks the spots that may be a problem and explains them</sub></summary>

Press **🔍 Check the song** at the top right. After a few seconds the list **Spots found** is on the right and the spots are numbered in the waveform. Red: should be put right. Yellow: listen and decide.

| Area | What is found |
|---|---|
| **Tone balance** | one frequency is much louder than in the rest of the song for at least 3 seconds |
| **Bass and mono** | the bass below 120 Hz gets quieter when left and right are put together (club, phone) |
| **Phase** | left and right work against each other above the bass |
| **Loudness** | a loud part is quieter than the loudest one |
| **Peaks** | the wave goes above 0 dB between the samples (true peak) |
| **Clicks** | a few samples jump out of the wave |

Choose a spot to see what the problem is, how it can be fixed, and a small graph. **Hear the spot** plays only this part in a loop, **Hear in mono** puts left and right together while listening. **Apply only here** changes just that spot by the value you set (with a soft change at both ends), **Take back** undoes it, **Leave as it is** ticks it off. **Check again** looks once more, with your corrections.

Nothing is changed by itself: a solo or a quiet intro can be meant like that. The corrections are steps of **Edit** and are part of the export; the original file stays as it is. The check looks at the song before the chain. Songs that are too long for the memory cannot be checked.

</details>

<details>
<summary><b>Assistant</b> &nbsp;<sub>✨ Analyse & suggest measures the song:</sub></summary>

![The assistant: measurements against the genre and its suggestions](https://raw.githubusercontent.com/pierrecinema/ai-music-studio/main/docs/screenshots/mastering-assistant-v1.png)

**✨ Analyse & suggest** measures the song: tone balance in eight bands (sub bass to air), dynamics (crest factor), stereo (bass width, correlation), clipping and silence. It compares the tone balance with a **Style** (Techno / House, Afro House, Trance / EDM, Pop, Hip-hop, Rock, Soul / R&B, Funk, Acoustic, Podcast) or with a **Reference song**, shows the bands (purple: song, green: target) and lists proposals with their reason (e.g. "Low mids +8 dB above Techno: band 1 at 300 Hz −4 dB"). Press **Apply** on a proposal to use just that one, or tick several and press **✓ Apply all ticked** (top right); the loudness target is reached afterwards, the page switches to *After* and a green box lists what was applied. The bars then show the **master** (purple), the original as a grey outline and the target in green. **Analyse the master again** starts a second round on the master; its EQ proposals add to what is set. **↶ Undo suggestions** brings the chain from before back. The loudness proposal names the target that is really set (for example −14 LUFS for Soul / R&B). A song you open for the first time always starts from the default chain, never from the settings of the song before; a song you mastered before gets its own settings back. It works with measurements and rules, without internet, in a few seconds.

</details>

<details>
<summary><b>Master gain fader</b> &nbsp;<sub>With the AI panel closed, the meters and the fader move to the right edge of the window (their own column):</sub></summary>

With the AI panel closed, the meters and the fader move to the right edge of the window (their own column): goniometer and spectrum, loudness over time, whole song, live, and the master fader at the bottom; with the AI panel open they sit beside the chain. **✦ AI assistant** in the top bar opens the AI panel again.

A big fader like on a mixing desk (right, above the meters) makes the master louder or quieter. It drives the song into the limiter, so it gets louder without clipping; next to it the live true peak, short-term loudness and how much the limiter holds back (orange). Drag, mouse wheel (Shift: fine), arrow keys, −1 / 0 / +1; double-click: 0 dB. It is the same value as *Louder* in the limiter.

</details>

<details>
<summary><b>The chain</b> &nbsp;<sub>Slots are processed from top to bottom.</sub></summary>

Slots are processed from top to bottom. Every module is a **hardware unit**, in the order of the chain, the equalizer at the top. **Point at the name of a unit** and a short text says what it does and what it is for (since 1.0.230). Every unit takes the whole width, one under the other, however wide the window is. A click on a unit's title (or the ▾ arrow) **minimizes** it to its title bar, which still shows its main setting; another click opens it again. Modules that are switched off start minimized. On a unit (and on a tile's light) **⏻** switches it off (bypass), **↑ ↓** moves it, **↺** resets it, **×** removes it; **+ Add…** adds one (also a second EQ or compressor).

The controls are big backlit knobs with a scale and a glowing ring: drag up or down to turn one (**Shift**: fine steps), or use the mouse wheel or the arrow keys; a **double-click** sets it back to its starting value. A name in the accent colour with a dot marks a knob that was moved. The needle display of the compressor and the multiband compressor swings with the gain reduction.

**The equalizer:** twelve faders (30 Hz to 18 kHz) or, since 1.0.226, **34 faders** (20 Hz to 20 kHz) with a light ladder next to each one: green near 0 dB, yellow further out, red at the maximum (±12 dB). Above them the **curve** can be shaped with the mouse: drag a point or any place of the line (the neighbouring bands follow a little, **Shift** moves only one band), double-click resets a band. The faders and the curve always follow each other. The switch **12 / 34** next to the title changes the number of bands: your curve is taken over, and going back without a change gives exactly the faders from before (after a change with 34 bands only the rough shape is left with 12). The buttons above the curve are **starting curves**: Flat, Warm, Bright, Vocal, Techno, House, Trance, Drum & bass, Hip-hop, Rock, Metal, Pop, Soul, Funk, Jazz, Latin, Reggae and Classical; **Output** is the final volume of the equalizer, **Width (Q)** how far each fader reaches to its neighbours. Songs and presets made with the older 7-filter equalizer keep working.

| Slot | What it does |
|---|---|
| **Equalizer (12 or 34 bands)** | faders with a light ladder and a curve you shape with the mouse, drawn over the live spectrum; (the older **Equalizer (7 filters)**: low cut, low shelf, three bands, high shelf, high cut, all seven as coloured points on the curve: drag a point for frequency and gain, mouse wheel on a band for its width (Q), double-click to reset a point, click the line to take a free band to that frequency) |
| **Compressor (glue)** | a hardware unit: threshold, ratio, knee, attack, release, make-up, the gain-reduction needle in the middle; starting points Glue / Punch / Gentle / Loud |
| **Multiband compressor** | a hardware unit with three bands (own colour, threshold, ratio, attack, release, level, a light for the reduction), the needle for the biggest reduction, the two split frequencies as handles you drag |
| **Stereo / mono bass** | width (0 % mono … 200 %), bass below a frequency in mono, balance |
| **Stereo widener** (since 1.0.227) | makes the sound wider in one of six ways, each with its own knobs: **Mid / side** (a finished song: wider above the bass, with air on the sides) · **Three bands** (own width for lows, mids and highs, the bass stays in the middle) · **Stereo from mono** (a mono synth, electric piano or bass gets real stereo) · **Phase** (pads, strings, percussion) · **Room** (a voice or instrument in a small room) · **Doubler** (guitars, organs, backing vocals). The first three are **safe in mono**: both sides together stay exactly the same sound. Check the other three in mono. It is there in every new song and switched off: ⏻ or a click on a way switches it on. The methods follow [StereoWidener](https://github.com/JoergBitzer/stereo_widening) by Jörg Bitzer, Jade Hochschule (MIT License) |
| **Leveler** (since 1.0.230) | rides the volume like a hand on the fader: quiet parts come up slowly, loud ones go down. **Target** loudness, how much it may **raise** and **lower** at most, **Reaction** in seconds, and **Waits below**: in very quiet moments it does nothing, so breaks stay breaks. The display shows by how much it raises or lowers right now |
| **Noise gate** (since 1.0.230) | turns the sound down in the pauses (hiss, hum, room): threshold, max. cut, attack, hold, release |
| **Tilt EQ and sides** (since 1.0.230) | one knob for the whole tone, brighter or warmer, around a **turning point**; a **low cut**; and **Sides**, which lifts or lowers only what is at the edges of the stereo picture |
| **Compressor with 8 bands** (since 1.0.230) | eight frequency ranges, middle and sides apart. Strength and threshold run from the lows to the highs; while nothing is too loud, the sound passes unchanged. Eight bars show what is held |
| **Transient shaper** (since 1.0.230) | **Attack** makes the beginning of every hit stronger or softer, **Sustain** the time after it, at every volume |
| **Soft clipper** (since 1.0.230) | cuts only the very tips of the drums before the limiter: **Drive**, **Ceiling**, **Softness**. It works at four times the sample rate, so no false tones appear; everything below the tips stays untouched |
| **Dynamic EQ** | turns one frequency down only while it is too loud (sharp highs, booming bass): frequency, width, threshold, ratio, max. cut, attack, release; add it twice for two bands |
| **Saturation / exciter** | warmth (soft tape-like saturation: drive, mix) and air (new harmonics above a frequency), output level |
| **Master · loudness** (limiter / maximizer, always last) | a hardware unit: **Louder** drives the song into the limiter; **Ceiling** is the highest true peak allowed (4x oversampled, look-ahead), **Release**; a level display (short-term loudness, true peak, limiter reduction) and the **goal** with **Reach … LUFS** |

Each song keeps its own chain: opening it again brings its settings back. New units are in every **new** song, switched off; for a song you mastered before, add them with **+ Add…**. The leveler, the gate, the tilt EQ and the 8-band compressor follow [master_me](https://github.com/trummerschlunk/master_me) by Klaus Scheuermann (GPL-3), the clipper and the transient shaper ideas of [LSP Plugins](https://github.com/lsp-plugins/lsp-plugins) (LGPL-3) and [ZL Audio](https://github.com/ZL-Audio) (AGPL-3).

**Target** (Streaming −14 LUFS, Apple −16, Loud −9, Broadcast −23, Podcast −16) and **Reach … LUFS** set *Louder* and
the ceiling so the song reaches that loudness. **Load preset…** offers built-in starting points; **Save** keeps your
own chain under a name.

</details>

<details>
<summary><b>Meters</b> &nbsp;<sub>Whole song, before → after:</sub></summary>

- **Whole song, before → after:** integrated loudness (LUFS, ITU-R BS.1770 / EBU R128), true peak, sample peak,
  loudness range, RMS, crest factor, short-term maximum, clipping; how far the song is from the target.
- **Live:** momentary and short-term loudness, true peak (with maximum), RMS, integrated since play, gain reduction of
  the limiter, the compressor and each multiband band, stereo correlation.
- **Goniometer**, **spectrum** (before grey, after purple) and **loudness over time** (before, after, target).

</details>

<details>
<summary><b>Export…</b> &nbsp;<sub>Formats, several at once:</sub></summary>

- **Formats, several at once:** WAV, AIFF (16 / 24 / 32-bit float), FLAC, ALAC (16 / 24-bit), MP3 (128–320 kbps or
  VBR), AAC, OGG Vorbis, Opus.
- **Sample rate** 44.1 / 48 / 88.2 / 96 kHz (converted in high quality), **dither** (TPDF) when the bit depth is reduced.
- **Metadata:** title, artist, album, year, ISRC, comment and a **cover picture** (JPG / PNG), written into every format.
- **Preset for…** streaming, CD, Bandcamp, hi-res, YouTube, Apple, web. Choose a **folder** and a **file name**.
  Compressed formats use ffmpeg; if it is not on the computer, the app downloads it once.

</details>

<details>
<summary><b>Album</b> &nbsp;<sub>Switch the page from One song to 💿 Album to master an album or EP as a whole.</sub></summary>

![Album mastering: the songs on one timeline](https://raw.githubusercontent.com/pierrecinema/ai-music-studio/main/docs/screenshots/album-mastering-v1.png)


Switch the page from *One song* to **💿 Album** to master an album or EP as a whole.

1. **Drag audio files** from the Explorer onto the album view, or **+ Add songs…** (or **+ All open songs**), and put them in order by dragging a song (⋮⋮) or with ▲ ▼; × takes a song off the album, **Clear all** takes all of them off at once. A click on a name opens that song on its own page (its chain, editing, meters). **The bar of each song is a fader:** drag it to make that song louder or quieter (its own *Louder* is set, measured again in two rounds).
2. Choose the loudness target (Streaming −14 LUFS …). **Measure** shows every song's loudness before (grey) and after its chain (green: on target), with the target as a line.
3. **Even out the album**: every song gets the same loudness (its own chain's *Louder* is set, in two rounds because of the limiter). *Quiet songs may stay a little quieter* keeps part of the difference, like a ballad on a real album (never louder than the target + 1 LU). *Even out lows and highs too* moves each song's EQ low and high shelf half way to the album's average (at most 3 dB).
4. **Pause** (chosen at any transition, 0 to 8 s, the same for the whole album) and **▶ Hear the transition**: the last 8 seconds of a song, the pause and the first 8 seconds of the next. The **album player** shows the album as one timeline: click anywhere to play from there, ⏮ ⏭ jump between songs, the yellow ⇄ marks play a transition; a click on a song's number plays from that song.
5. **Export the album…**: the first time you choose a base folder (remembered; **Change…** next to *Export folder* picks another one); every album goes into a subfolder named after the album title, and every song is written as "01 - Title" in the formats of the song export, with album, artist and track number in the tags. *Also the whole album as one file* adds one file of all songs with their pauses. The tick **Even out automatically before export** evens the album out by itself before every export (remembered). The app remembers whether **Also the whole album as one file** is ticked (since 1.0.194).

</details>

<details>
<summary><b>Reference match</b> &nbsp;<sub>Reference match (sound like another song) matches loudness, tone balance and stereo width to a song you like</sub></summary>

**Reference match (sound like another song)** matches loudness, tone balance and stereo width to a song you like, using Matchering (it needs *Mastering* in [[Settings]] → AI Engines).

1. Open the section with its **▸** arrow.
2. **Reference song…** chooses the audio file you want to sound like (the name is shown next to the button).
3. **Match to the reference** starts it (the button shows *Matching…* meanwhile).

The result opens as a new tab, and you can then work on it with the chain. Errors appear in red below the button. Your original stays unchanged.

</details>
