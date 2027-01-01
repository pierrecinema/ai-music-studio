# Create Music ✨

> **Can I use what I make commercially?** It depends on the model: see [[Rights on Your Tracks]]. MusicGen (and so the Loops mode) is non-commercial only.

> 📍 **In the app:** left menu → ✨ Create Music &nbsp;·&nbsp; [[Home]] &nbsp;·&nbsp; **click an option below** for the detailed description

![Create Music](https://raw.githubusercontent.com/pierrecinema/ai-music-studio/main/docs/screenshots/create-studio-v1.png)


Make songs and loops with AI on your own PC. Three modes at the top right: **Simple** (style, lyrics, Create), **Studio** (all settings) and **⟳ Loops** (loops of exactly 1 to 16 bars, with all settings of the Studio mode). Every result is saved to the [[Library]] at once.

### Options

<sub>Click a line to open the detailed description.</sub>

<details>
<summary><b>The page</b> &nbsp;<sub>Header:</sub></summary>

- **Header:** the music model and its state (green dot: ready), Simple / Studio.
- **Song** (left): title, tags for the Library, the style, genre suggestions and the **lyrics editor** with line numbers (section lines such as [Verse] in colour). Above it: *With music / Instrumental / A cappella*, 🎤 voice preview, ✦ auto structure, ✨ AI lyrics. Below it: buttons that insert a section at the cursor.
- **Parameters** (right): model, compute, precision, length (in the Loops mode: the loop length in bars), tempo and key, time, language, voice, singer, steps, takes (**Songs** × **Versions** × **Queue**, each with its name and, when there are several takes, a number at the end such as "Deep house 1", "Deep house 2"; Songs and Versions are also in the Simple mode) and seed. Everything rarely changed (LoRA, source and reference, language model and rendering settings, output) is under **Advanced**.
- **Takes** (below): every song of this session as a row with its waveform (click to play from there), its name (click to rename), seed, and → Studio, Master, Stems, → MIDI. A song being made shows its stages, the time left and what the computer is doing.
- **Render bar** (bottom): **Create** (while making: **Stop**), where the songs go (*Library only* or *New track(s) in the Studio*) and the progress.

</details>

<details>
<summary><b>Song</b> &nbsp;<sub>Music model:</sub></summary>

- **Music model:** the AI model, each rated for your PC (runs well / slow here / not possible):

| Model | Can do |
|---|---|
| ACE-Step v1 | full songs with vocals, up to 10 minutes, LoRA |
| ACE-Step 1.5 XL Turbo, fast / Turbo, fast | the same songs with vocals through the small program acestep.cpp (Vulkan): a 60 s song in well under a minute on a graphics card of any make, also old AMD and Intel cards. Install it under Settings → AI Engines → *ACE-Step fast* (about 7 GB, no Python). XL is the best choice; LoRA made for XL fit the XL model, the others the Turbo one. If the card drops out mid-song the engine restarts and tries again |
| ACE Music v1 Flash (AMD / Intel / NVIDIA), a test since 1.0.251 | songs with vocals in many languages and remixes, on graphics cards of any make from 4 GB (Windows). Install it under Settings → AI Engines (4.4 GB). No LoRA, no Steps. Music model by [ACE Music](https://acemusic.ai). More: [[ACE Music v1 Flash]] |
| YuE2 (since 1.0.259), only on the ⇄ Remix page | remixes up to 5:30 on graphics cards of any make from 4 GB (Windows). Install *YuE2 for remixes* under Settings → AI Engines (3.2 GB). No LoRA, no Steps. **For non-commercial use only** (CC BY-NC 4.0), see [[Rights on Your Tracks]] |
| ACE Music v1 Flash (needs the ACE Music app) | songs with vocals in many languages, up to 10 minutes, very fast on an NVIDIA graphics card (8 GB or more; not for AMD or Intel cards). It is made by the separate, free [ACE Music](https://acemusic.ai) app on your PC: install and start it first; the model list shows whether it is running. No LoRA, no source song, no Steps. Not tested by the owner (needs an NVIDIA card). Setup: [[ACE Music v1 Flash]] |
| ACE-Step 1.5 turbo (experimental) | songs with vocals from your lyrics; the small model also runs on the processor (slow, but works with 16 GB RAM) |
| MusicGen small / medium / large | instrumentals; longer tracks are built in 30-second steps with crossfaded seams. Small runs on old PCs and on AMD/Intel graphics cards |
| AudioLDM 2, MusicLDM | short instrumental clips (research models) |
| DiffRhythm 1.2 (experimental) | songs with vocals in one step, NVIDIA 8 GB+ only |

- **Loops and sounds from a prompt (idea by Bernd, #370):** switch to **⟳ Loops** and describe the loop, for example `drum loop, tight kick and hi-hats, 120 bpm, no vocals` or `warm bass line, 90 bpm, minor`; choose 1 to 16 bars. The loop repeats without a gap (copy it with Ctrl+D in the Studio). MusicGen small makes it, also on AMD/Intel cards (about 2.5 minutes for 15 seconds on an older AMD card). Single one-shot sounds (one kick, one snare) are planned for later.
- **Instrumental** (next to *Lyrics*): no singing. The prompt then also says "no vocals, no singing, no voice, no choir" and the negative prompt lists vocals, singing, choir, vocal chops and rap. That is a strong hint, not a guarantee: if a voice still sneaks in, split it off with the [[Stem Splitter]] (*Vocals + Instrumental*).
- **The "?":** next to every control there is a small **?**; a click opens a short explanation of the setting (what it does, what lower or higher values mean), a click elsewhere or Esc closes it.
- **Compute:** automatic, graphics card or processor (for models that can use the graphics card).
- **Precision** (ACE-Step): *automatic* uses bf16 on NVIDIA RTX 30 cards and newer and fp32 on older ones (GTX 900 / 1000 / 1600, RTX 20), which cannot compute bf16. *fp32* works on every card but needs more memory. If an older card still fails with a bf16 error, the app loads the model again in fp32 by itself.
- **The same song again:** since 1.0.200 the fast ACE-Step models give the same song for the same seed and the same settings. Songs made with planning before that cannot be repeated exactly.
- **Fixed seed:** type a number of your own, or leave the field empty to use the number it shows (since 1.0.201; before, an empty field was random).
- **Loudness of the fast ACE-Step models:** the peaks are not cut off, so a new song can be a little quieter than others. [[Mastering]] brings it to full loudness.
- **ACE-Step 1.5 on NVIDIA cards before the RTX 30 series:** it computes in 16-bit numbers, which can fail in longer songs. The app then makes the song again in 32-bit numbers (slower, needs more graphics memory) and says so.
- **Title** and **Style:** the genre buttons below the field start with house, tech house, trance, ambient and downbeat (⇄ shows others); describe genre, mood, instruments, tempo. ✨ lets the AI improve the style text.
- **Tags:** for searching in the [[Library]] later (separate with commas).

</details>

<details>
<summary><b>Lyrics</b> &nbsp;<sub>Instrumental, or A cappella (voice only):</sub></summary>

- **Instrumental**, or **A cappella (voice only)**: only the singing, no instruments (the app removes leftover sounds with Demucs). Needs a model that can sing.
- **Language**, **Voice** (any / male / female).
- **Singer (Vocal Editor)**: a list of its own with the built-in voices of the Vocal Editor (women and men). Choose one and the song is sung in that voice: the music model makes the song with a singer of the same sex, then the vocals are separated from the music and turned into the chosen voice (voice exchange with Seed-VC: words, melody and timing stay as sung), and mixed back at the same level. Takes a few minutes more per song (on the processor it can take very long, much faster with an NVIDIA card or, on Windows, an AMD card: see [[My Voice]]). Needs **Settings → AI Engines → Voice exchange** (installs the singer too, about 2.4 GB more; with an AMD card on Windows 3.1 GB on top). If the song has no vocals or the exchange fails, the song keeps the music model's voice and a note says why. Your own voices and the voices you added from ElevenLabs (☁) are together under **My voices** ([[My Voice]]).
- **Voice per part** (below *Singer*, since 1.0.235): several voices in one song. Click *One voice for the whole song* and choose who sings each part of the lyrics, for example *Verse 1* and *Verse 2* with two rappers and the chorus with your own voice; *same as Singer* keeps the voice chosen above (or the music model's own singer). The lyrics need parts in square brackets such as `[Verse 1]` and `[Chorus]`. When the song is made, the app listens to its vocals to find where each part begins (half a minute; for the first such song it downloads a speech recognition, 250 MB) and turns only these parts into each voice, so an online voice costs only what it sings. If the music model left out a part, the app names it. When too little of the words can be understood (shouted or very blurred singing), the main singer sings the whole song and the app says so. *All together* lets every voice of the song sing a part.
- **Duet** (*Voice* → *Duet*, since 1.0.236): a man and a woman in one song. Without more settings the music model sings both: they take turns in the verses and sing the choruses together. *Singer (man)* and *Singer (woman)* give each of them a voice: your own, a built-in one or one of ElevenLabs; with only one of them chosen, the music model sings the other. Under *Voice per part* you see who sings what and can change it: *Man*, *Woman*, *Both together*. For a part that two chosen voices sing together, the same singing is turned into both voices and laid over each other; a man and a woman sing it an octave apart, each in their own range (since 1.0.238). You can also write it in the lyrics: `[Verse 2 - Female]`, `[Verse 1 - Male Rap]`, `[Chorus - Both]`. How clearly the music model changes between man and woman differs from take to take: try another seed.
- **Vocal versions** (below *Singer*): one track per voice, each with one voice for the whole song. tick up to 6 more voices and every song also comes out as one take per voice (same music, sung by that voice, named "Title - Voice"). That way the vocals do not all sound like the same AI singer. Every version takes a few minutes more; it needs the Voice exchange (Settings → AI Engines) and works with the ACE-Step 1.5 models. Voices of the same sex as the model singer sound best.
- **🎤 Excerpt with … / Whole song with …** (under every finished take: press **🎤 Change the voice** to open it; and later at every song in the [[Library]] with **🎤 Change the voice**): the quick way to another voice. Tick one or more voices under **Choose the voices**: your own are at the top, **only this one** ticks a single voice; the choice is remembered. Nothing is ticked unasked, except your own voice when you have exactly one. **Excerpt with …** separates the vocals once and sings the part with the most singing (about 12 seconds; without a graphics card with fewer calculation steps, so a little rougher) with each ticked voice, one after the other. To choose the part yourself, **drag over the waveform** under the buttons (3 to 30 seconds; a click marks 12 seconds); **Listen to this part** plays it, **Automatic** goes back to the part with the most singing. The clips appear as they are ready, a clock shows the time and, from the second clip on, how much is left. **Voice exchange quality** next to the buttons: Fast, Normal or Best (closest to the voice; without a graphics card the excerpts are always made with Fast). **Whole song with …** (one voice ticked) or **Sing the whole song** on a clip makes the full song and saves it in the [[Library]] as "Title - Voice". **All** ticks every voice except online voices, which cost credits. Needs the Voice exchange (Settings → AI Engines). While a whole song is changed, the progress row says **Voice exchange** with the name of the voice and how far it is.
- **Lyrics:** the buttons **[Intro] [Verse] [Pre-Chorus] [Chorus] [Bridge] [Instrumental Break] [Outro]** insert a section at the cursor; **Auto structure** turns stanzas (separated by an empty line) into verses and choruses; lyrics without sections are structured automatically. Lyrics from Suno also work: free descriptions in brackets (`[Powerful Underground Drop]`, `[Whispered vocals]`, `[Outro - Intimate]`) are turned into plain section tags (`[Drop]`, `[Outro]`) and the description is added to the style prompt, so the model does not sing it. ✨ lets the AI write lyrics.
- **Lyrics check** (the line below the lyrics, since 1.0.237): *all fine*, or the hints with their number (since 1.0.239 there is nothing to open: five are seen, the rest by scrolling). It looks at the amount of text for the chosen *Length* (estimated from the syllables; rap may have more), parts such as `[Chorus]` without words, lines much longer than the others of their part, and words that may be sung wrong: numbers, symbols, abbreviations and, in English, words with two pronunciations. *Line …* marks the line in the text, the coloured buttons put it right, × hides a hint. These are estimates and nothing is changed by itself: you can always press Create. With *Length* on auto the amount of text is not checked.
- **🎤 Preview voices (3 × 10 s):** three short takes of the voice alone (a cappella, no music), each singing your first two lines with another voice (ACE-Step). The model is loaded once for all three. **Use this voice** fixes it (its seed) for the whole song; similar, but not always identical, because the song is longer.

</details>

<details>
<summary><b>Song parameters</b> &nbsp;<sub>Length (seconds), BPM, key, time signature.</sub></summary>

| Control | What it does |
|---|---|
| **Model** | The AI that makes the music. *ACE-Step 1.5 Turbo* is the fast one that also sings; *ACE-Step v1* is the older, larger one; *MusicGen* makes instrumentals only; *DiffRhythm* makes whole songs on NVIDIA cards. The list says which ones run well on this PC. The **★** next to the list makes the chosen model your favourite: Create starts with it every time (click the star again to remove it). |
| **Compute** | Where the AI runs: **Automatic** (what suits this PC), **graphics card** (faster, where the model can) or **Processor only** (always works, slowest). |
| **Precision** | How exactly the numbers are calculated. bf16 needs less memory but only RTX 30 cards and newer handle it; older cards use fp32. Auto picks for you. |
| **Length** | Seconds. Empty: the model decides (about 60 s). Minimum 5 s. |
| **Tempo · Key** | BPM (30–300) and musical key (major keys, and minor keys such as "A minor"). Empty: the model decides. A request to the model, usually followed but not guaranteed. |
| **Time** | Time signature, for example 4/4 or 3/4 (waltz). Empty: the model decides. |
| **Language** | The language the lyrics are sung in. |
| **Voice** | Any, male or female singer, or **Duet**: a man and a woman in one song (since 1.0.236). |
| **Loop length** | With **Create loop** on (see *Loop*): exactly 1, 2, 4, 8 or 16 bars. |

**Complete the metadata** fills empty fields with AI; the **↺** button next to *Parameters* resets everything to the engine defaults.

</details>

<details>
<summary><b>Loop</b> &nbsp;<sub>Switch on Create loop, choose 1, 2, 4, 8 or 16 bars and the BPM (empty = 120).</sub></summary>

Switch on **Create loop**, choose **1, 2, 4, 8 or 16 bars** and the BPM (empty = 120). The result is exactly that long, starts on beat 1 and repeats without a gap or click. It is named like *"Deep house – Loop 124 BPM 4 bars"*. In the [[Studio]], **Ctrl+D** puts copies right behind it, exactly on the bars.

</details>

<details>
<summary><b>Source and reference</b> &nbsp;<sub>A source track for a cover or remix, and a reference for the sound.</sub></summary>

| Control | What it does |
|---|---|
| **Source track** | The track the new song is based on, for a cover or remix. Click the field to choose a file, or drag an audio file from the Explorer, or a finished take from the takes list, onto it. |
| **Task** | **Cover / remix**, **Repaint** or **Extend** (repaint and extend need a newer engine build). |
| **Source strength** | How closely the result follows the source (0–1). High stays close, low gives the model more freedom. |
| **Timbre reference** | A track whose sound (colour of voice and instruments) the new song follows, without copying its melody. |

The remix page works the same way: see *Remix* below.

</details>

<details>
<summary><b>LoRA</b> &nbsp;<sub>Style or sound add-ons for ACE-Step:</sub></summary>

Style or sound add-ons for ACE-Step:
- The **+ Add LoRA** list shows the LoRAs that fit the chosen model; LoRAs made for another model (v1 or XL) are greyed out with the reason. The backend decides, with the same check it uses to load them (PEFT folders, LoKr files, packs).
- **Import LoRA file… / folder…** (`.safetensors`, `.pt`, `.bin`), **+ Add LoRA**, strength slider. One LoRA is used per run (the strongest).
- **Find LoRA on Hugging Face…:** search, see license, likes and downloads, check if it fits the engine, **Download** with progress. An ACE-Step 1.5 LoRA is saved as a folder with its `adapter_config.json`; one downloaded before 0.30.6 as a single file gets its config fetched (or written from the weights) the first time it is used.
- **Trigger word:** many LoRAs need a certain word in the prompt. With ACE-Step 1.5 the app looks it up in the files of the LoRA or on its Hugging Face page and adds it by itself (since 1.0.214).
- **LoRA with the fast models (Vulkan: AMD, Intel, NVIDIA):** works since 1.0.215. The processor works the LoRA into the 4-bit model first, about half a minute per song; the progress says so.
- **Which LoRA fits which model:** ACE-Step v1 uses LoRAs made for v1. **ACE-Step 1.5 turbo** uses LoRAs made for ACE-Step 1.5 (a folder with `adapter_config.json`); LoRAs for the larger **XL** model ("xl" in the name) do not fit turbo and are left out with a note.
- **Train your own LoRA…:** choose a folder of songs you own, describe each one, choose length and rank; trains on an NVIDIA card or builds a ZIP bundle for another PC.

</details>

<details>
<summary><b>Quality and Advanced</b> &nbsp;<sub>Steps (locked at 8 with the Turbo model, which always renders with 8 steps), songs × versions, queue, seed;</sub></summary>

**Steps** — the calculation steps of the render. More is slower and usually cleaner. The Turbo model always uses 8, so the slider is locked there. The fast models can use 8 to 100: they are made for 8, and more steps can sound cleaner. Compare them with the same seed.

**Takes** — *Songs × Versions × Queue*: songs are separate plans, versions are further renders of the same plan with the next seeds, the queue repeats the whole batch.

**One version per LoRA** — below Takes: with this box ticked, *Choose LoRAs* opens a list with a tick for every installed LoRA (those that do not fit the model are grey) and *Without LoRA*. Every ticked entry makes its own version of each song, one after the other, all with the same seed, so the only difference you hear is the LoRA. The takes are named *Title · LoRA name*, and every ticked LoRA has its own **strength slider** right in the list (0 to 2, 0.75 by default): the higher, the more of its style and the bigger the difference between the versions. The *Versions* number is not used while the box is ticked.

**Seed** — Random: every take differs. Fixed: the same seed with the same settings gives a very similar result, handy to compare changes.

**Advanced ▾ — planning model:**
- **Let the model think:** plans the song first (metadata, lyrics if there are none, structure); slower, often better arranged. If the fast engine crashes in this step, the app goes on by itself without flash attention or on the processor (since 1.0.196).
- **Rewrite the style:** the model may enrich your style text; off keeps your exact words.
- **Temperature** (0–2) low = safe, high = surprising. **CFG scale** (0–10) how strictly it follows your text. **Top-P** (0–1) and **Top-K** (0–200) limit it to the most likely choices.
- **Melodic variation** (1.00–1.50): against melodies stuck in a loop; 1.00 is off, about 1.05–1.15 helps.
- **Negative prompt:** what the song should not be, e.g. “distorted, noisy, off-key”.
- **LM seed:** same number and text give the same plan. **Audio codes:** the structure as the planner wrote it; with codes it does not plan again.

**Rendering:** **Guidance** (1–30) how strictly the sound follows text and lyrics; higher is closer but harsher. **Shift** (0–10) spreads the steps between the big picture and fine detail. **Solver** (Euler, Heun, Ping-pong), **Schedule** (Linear-Quadratic, Linear), **DCW** (optional correction: mode, strength, high band), **Custom timesteps** (replaces steps and shift), **Retake** (0 keeps the take, 1 is the retake seed's take), **Latent shift / scale** (technical, for experiments). Leave these at the defaults if unsure.

**LoRA by layer:** strength per part of the model; the main strength is enough for most people.

**Output:** **Output format** FLAC, MP3 or WAV (WAV and FLAC keep full quality), **MP3 bitrate** (192 or 256 is good for listening), **Fade in / Fade out** in seconds (0 = none).

</details>

<details>
<summary><b>Create, cancel, results</b> &nbsp;<sub>Create starts;</sub></summary>

- **Create** starts; one job at a time, in the background. The progress shows the phase, percent, time left and what is used (graphics card or processor). It stays visible in the bottom bar when you switch menus. The bottom bar also shows your graphics card and processor by name in their brand colour (NVIDIA green, Intel blue, AMD red): dull when idle, bright when working.
- **✕ Cancel** stops within seconds; finished songs of the job are kept.
- **Results** (newest on top, the first take at the bottom): play, rename (name field above the player), **Into project** (onto new tracks in the [[Studio]]), **Mastering** (opens it in [[Mastering]]), **Stem Splitter** (opens it in the [[Stem Splitter]], ready to split). Every song is cut to start exactly on beat 1.

</details>

<details>
<summary><b>Hardware display</b> &nbsp;<sub>At the bottom of the left menu (above Settings) a small display always shows your graphics card and the live load of …</sub></summary>

At the bottom of the left menu (above *Settings*) a small display always shows your graphics card and the live load of GPU, VRAM, CPU and RAM. While a song is being made, the bars show how busy each part is. A GPU bar near 100 % means the card is at its limit and the song just needs time; if RAM is full the PC starts swapping and becomes slow. The larger cards are in *Settings → Hardware*.

</details>

<details>
<summary><b>How fast is it?</b> &nbsp;<sub>A measured example:</sub></summary>

A measured example: on an **NVIDIA RTX 5090**, ACE-Step made **4 songs of 2 minutes each in about 90 seconds** (about 22 seconds per song, more than 5 times faster than real time). Smaller cards, longer songs and larger models take longer; the display at the bottom of the left menu shows the load while a song is made.

</details>

<details>
<summary><b>Remix (tab ⇄ Remix)</b> &nbsp;<sub>Next to Loops:</sub></summary>

Next to *Loops*: this page makes a **club version** (or any other version) of a song. New layout since 1.0.206.

1. **The song:** choose a file, drag a song from the [[Library]] or the takes onto the button, or press **⇄ Remix** at a song in the Library. The app listens to it and shows its length, what it sounds like, tempo, key, mood and voice. Genre and mood are estimates. Everything runs on your computer; the first time two small models are downloaded (together 160 MB). While you choose, the vocals are already being separated, so the remix starts sooner.
2. **Three suggestions:** one close to the song, a harder one and a softer one. **Choose this** takes over style, tempo, length and power. **Other suggestions** shows new ones.
3. **Or set it yourself:**
   - **Style map:** 20 styles from *soft* to *hard* and from dark to *bright*. Drag the point or click a style; it also sets its usual tempo. The blue ring is your song.
   - **Power:** from relaxed to peak time: how strong the drums are and how hard the music is played.
   - **Tempo** and **Length** are in the *Parameters* column on the right, like on the other pages (since 1.0.207). An empty field means *like the song*.
     **Tempo:** a tempo close to that of the song sounds best: the further away, the more the voice is stretched. Songs without a steady tempo (live playing) can drift a little against the new beat.
     **Length** in seconds: the app plans a track of that length: intro, verse, build-up, drop and break. (With a new voice it works from the song as it is.)
4. **Vocals:**
   - **Keep the original:** the voice of the song is separated from the music, fitted to the new tempo at the same pitch, and arranged into a new track. This needs a **fast ACE-Step** model (Turbo or XL Turbo).
     If the new music comes out without any chords, the app adds the chords of the song to it, so the vocals always have a harmony (since 1.0.207).
     **Volume of the vocals** (since 1.0.209): *Normal* is set by the app against the new music; with the slider the vocals are up to 12 dB quieter or 6 dB louder.
     **Pitch of the vocals:** *Original* changes only the tempo. With the slider the vocals sing up to 12 semitones higher or lower, and the music follows; a few semitones sound most natural.
   - **New voice:** paste the lyrics, and the song is sung again. *How close to the original*: a low value is a loose reinterpretation, a high one keeps the melody and structure.
   - **No vocals:** only music.
5. **Your own prompt** (optional): more words for the music, for example *with saxophone, dark, a warm bass*. English words work best.
6. **Make remix.** The result appears in the takes list with the buttons for the [[Studio]], [[Mastering]] and the Library.

**Breaks and drops** (since 1.0.247): in every break and build-up the bass goes out and comes back with the drop, and the first half of the intro has less bass, so that a DJ can mix it in. Hip hop, lo-fi, disco, synthwave and amapiano stay even.

**How close to the song** (since 1.0.246): with **Closer to the song** the new music follows the melody and the chords of the song. With **More freedom** it goes its own way more and sounds less like the original; the vocals may then fit a little less. With **Much freedom** (since 1.0.247) the music model hears only the chords of the song and invents everything else. With **Mega much freedom** the chords are new too: the app chooses four that fit what is sung. The freer, the less it sounds like the original, and the vocals may be off in places. If the key of the song is not clear, *Mega much freedom* keeps its chords. Tip: make several with the same seed and compare.

**On the beat:** the app follows every beat of the song (model "Beat This!", 83 MB, downloaded with the first remix) and puts it exactly on the beat of the remix, also when the song gets a little faster or slower.

**How it is made** (with the original vocals and without vocals): the app finds the verse and the chorus of the song (the chorus is what is sung strongly and comes back) and lays the song out as a club track, at the new tempo. The ACE-Step model you have chosen then plays all of it anew in your style (since 1.0.214), so the new music fits the vocals from the start. The app puts it exactly on the beat, takes the model's own singing out and arranges the original vocals into it: a hint of the chorus in the intro, chopped faster and faster in the build-up, the chorus in the drops, more room in the break, echoes at the ends of the lines. Their level is set by ear. If the new music has no beat of its own, the **drums of the style** join in.

**The waveforms:** at the top your song, below it in every suggestion the same song in the planned arrangement of that remix. It is a preview of the arrangement, not of the finished sound.

**Which model:** *ACE-Step 1.5 XL Turbo, fast* plays the styles more clearly than the small Turbo model, so the page chooses it by itself when it is installed (since 1.0.216). Every seed gives another remix: if one does not sound like the style, make another one.

**YuE2 (since 1.0.259):** makes the most independent remixes. It does not hear your song: it gets the chords (**Much freedom**) or new chords that fit the vocals (**Mega much freedom**), the tempo and the form as a score, and plays a new track with drums, bass and melodies of its own. The original vocals are then mixed in about 5 dB below the music, follow its loudness and get a little room; **how loud the vocals are** still works. It is slow: try a remix of 60 seconds first to see how long your graphics card needs. If the card fails during the song, the app starts again with smaller pieces of work and remembers that. What YuE2 makes is **for non-commercial use only**.

**Mix it yourself:** with the original vocals, **→ Studio** puts the tracks of the remix on tracks of their own, in one group and in time: vocals, vocal effects, drums, bass, synths and, where the music has them, guitar and piano (since 1.0.248; needs *Stem separation (Demucs)* under Settings → AI Engines, without it the music is one track). They are also saved in the [[Library]] under *Stems*: **All stems into the Studio**.

**Tip:** with *Fast vocal separation* (Settings → AI Engines) the vocals are separated on the graphics card, also on AMD and Intel cards. Without it, Demucs separates them, which runs on the processor when there is no NVIDIA card.

A remix works with **every ACE-Step model**; v1 cannot keep the original vocals or change the tempo and the length. With another model (MusicGen…) the page says so and offers *Switch to* a model that can.

**Requirements:** a remix is made in one piece, so the graphics memory limits the length. Since 1.0.190 the app works out what a song needs (calculated from measurements of the model, not tested on every card): with **Turbo** a song of up to 10 minutes has room on a 4 GB card, with **XL** about 5 minutes on 4 GB and 10 minutes on 8 GB. Since 1.0.216 this is also true for older cards that need the slower attention mode (the app finds this out by itself). When a song does not fit with XL, the app takes the Turbo model on the graphics card if it is installed, and the processor (up to hours) only as the last way out. A message under the song says which way was taken.

</details>
