# Changelog

What changed in each version of AI Music Studio. The release workflow puts the section of the released version
on its GitHub release page, so every version needs a `## <version>` section here before it is released.

## 1.0.260

- **Fixed: the update stopped with "A new version is being published right now".** The update check took one of our engine programs for the newest app version and found no installer there. It now looks at app versions only. If your app still shows the message, press *Try again*, or download the installer from the [release page](https://github.com/pierrecinema/ai-music-studio/releases/latest) and install it over the old version: songs, settings and engines stay.
- The update messages are translated into all languages of the app.

## 1.0.259

- **New: YuE2, a model for real remixes.** It plays a new track with its own drums, bass and melodies in the style you choose, from the chords of your song, up to 5:30. Your original vocals are mixed into the track, a little below the music, with loud and soft words evened out and some room around them. For AMD, Intel and NVIDIA graphics cards from 4 GB (Windows): install *YuE2 for remixes* in *Settings → AI Engines* (3.2 GB), then choose it as the model in *Create → Remix*. It takes longer than the other models, so try 60 seconds first.
- **YuE2 is for non-commercial use only** (licence of the model, CC BY-NC 4.0). The app says so at the model, with the finished remix and in the details of the song in the Library.
- **Fixed: songs with ACE Music v1 Flash stopped when a language was chosen (#478).** The app sent "English" where the program expects "en". All 14 languages of the list work now. ACE-Step 1.5 is now also told when a song is Turkish, Arabic or Hindi.
- **Faster installation:** ACE Music v1 Flash and YuE2 alone no longer go through the Python packages first.

## 1.0.258

- **Fixed: VST instruments still sounded distorted while playing (#428).** As soon as a plugin was chosen for a track, its channel for notes played by hand kept running next to the song, and each of the two got only every second piece of the sound. The same happened at every pass of a loop. Now only one of them plays a plugin at a time, and notes you play during the song join in.
- **Fixed: notes that never stopped.** After Stop the plugin was not told to end its notes. Now every note is ended, also in plugins that do not listen to "all notes off".

## 1.0.257

- **Fixed: VST plugins sounded distorted while playing, but clean in the export (#428).** With a large buffer size in *Settings → Audio* (2048 or 4096 samples) a plugin's answer came too late, and part of the sound was silent many times per second. The time a plugin gets now follows the buffer size. The other tracks stay in time with it.
- **Fixed: effects missing in the effect lists.** *Surge XT Effects* and some other effect plugins were taken for instruments because of their name or category. They are now offered on every track, on the master and in Mastering. A plugin that is both is in both lists.

## 1.0.256

- **ACE Music v1 Flash: an honest progress bar.** It could stand at about 91 % for many minutes with "one minute left", because the last part of the work, turning the music into sound, was not counted. Now one bar covers the whole song and moves with every piece, and after the first song the time left follows the speed of your own computer.
- **Remix:** splitting the new music into its tracks, after the music is made, is now called the *last step*, so its own percentage no longer looks as if the remix began again. These lines are also translated now.

## 1.0.255

- **No more part markers in the Studio.** The song generator stopped setting markers such as *Intro*, *Verse* and *Drop* in 1.0.241, but projects from before still brought them along every time they were opened. They are now taken out when a project is opened. Markers you set yourself stay. If you want the old ones back: right-click the empty marker strip above the ruler.

## 1.0.254

- **MIDI knobs are heard at once.** A turned knob waited for the next picture, and every value drew the whole Studio again, so the sound came late, above all in big projects and on older computers. Now every value goes straight to the sound (volume, pan, sends, built-in effects, the master volume), the control on the screen follows, and the project is written when the knob rests.

## 1.0.253

- **MIDI learn mode:** **Ctrl+M** now shows every control that can be linked with a frame: click one, turn the knob on your device, click the next one, and end with Esc or *Done*. Linked controls are green and show the number of their knob. While the mode is on, a click does not move anything.
- **Open automation lanes can be linked one by one.** Before, Ctrl+M took the first open lane, often the volume, whatever you had clicked.
- **A linked knob always changes the value,** also when the song is stopped, and also where there is an automation curve: without Record your knob decides until you stop the song, then the curve is followed again. With Record the movement is written into the curve.
- Fixed: after a click on the number next to a control, Ctrl+M did nothing.
- **Recording a curve with a MIDI knob, turned slowly:** where a curve was there already, the value fell back to it after every small step, so a slow turn changed nothing. The knob now keeps the value until it has not moved for a second.
- **You see the curve while you record it:** the lane opens with the first movement and draws what is being written as a red line.
- Endless knobs turn a little further per step.

## 1.0.252

- **Endless knobs of MIDI controllers turn smoothly.** Knobs that send steps instead of a position jumped between minimum and full. The app now finds out by itself what kind of knob it is and turns on from where the value stands.
- **Link every fader with a MIDI knob:** click a control in the Studio (volume, pan, a send, or any setting of an effect), press **Ctrl+M** and move the knob on your device. A right-click on the control does the same and also removes the link. This works in the track header, the effects lane, the *Channel* panel, the effect rack, the Mixer and for the effects on the master.
- **Record works without a microphone:** on an audio track, Record (●, Ctrl+R) stopped with a message when there was no microphone, so no curve could be recorded either. Now the song plays, the movements of knobs and faders are recorded, and a line at the bottom says that no sound is recorded and why.

## 1.0.251

- **A second music model to try: ACE Music v1 Flash, now on graphics cards of any make** (AMD, Intel, NVIDIA, from 4 GB, Windows). Install it in **Settings → AI Engines** (about 4.4 GB), then choose **ACE Music v1 Flash (AMD / Intel / NVIDIA …)** as the music model in **Create**. It makes songs with vocals in many languages.
- **Remixes with it:** on the **Remix** page this model plays all of the music anew from the chords of your song, or from new chords that fit the vocals, and the original vocals are put on it. It can be a very different result from the ACE-Step models.
- This is a test: we do not know yet how fast it is on older cards. Please tell us your card and the time.

## 1.0.250

- **Built-in effects in real time.** Turning a knob of a built-in effect (EQ, compressor, filter, delay, reverb, limiter, saturation, stereo and all mastering units) is heard at once while the song plays, with the mouse and with a MIDI controller. Before, the playback started anew after every change, and you heard it only when the knob came to rest.
- **Record corrects and makes curves.** While the **Record** button is on and the song plays, every fader and knob you move is recorded: an existing automation curve is corrected exactly where you moved it, and where there is none, a new one is made. The **A** button still records automation without recording sound or notes.
- **Hear the knob although there is a curve.** Without recording, a MIDI knob now takes over while you turn it; then the curve goes on unchanged.
- **More settings can be automated:** nearly every setting of the built-in effects can have a curve now, also those of the mastering units, and the export follows them. Curves of effects on group tracks work too.

## 1.0.249

- **Fixed: MIDI knobs follow your hand.** A knob or fader of a MIDI controller that was linked to a track (Ctrl+M) moved the volume seconds too late and unevenly, above all in projects with many tracks and notes. It now follows almost at once, also while the song plays. The same goes for pan, sends, master, tempo and plugin settings.
- **Fixed:** a quick turn on a plugin knob could stop short of the last position. The last value now always arrives.
- **Faster:** moving a fader while a song with many notes plays takes less work.

## 1.0.248

- **Remix in its tracks.** The new music of a remix now comes in separate tracks: drums, bass, guitar, piano and synths next to the vocals and the vocal effects. **→ Studio** opens all of them in one group, and they are saved in the Library under *Stems*. The remix itself sounds exactly the same. Needs Stem separation (Demucs) under *Settings → AI Engines*; without it the music stays one track. The separation adds a little time.
- **Studio: mark several tracks.** Ctrl+click marks as many tracks as you like, Shift+click all up to the clicked one. Mute, solo, colour, a new group (Ctrl+G) and delete then work on all of them. Marked tracks are now clearly visible in every look.
- **Stems: a much higher waveform** that shows how loud the song is at every place. A mastered song no longer looks like a solid block. The waveforms of the separated stems are higher too.
- **Fixed: only 4 stems although guitar and piano were chosen.** Only the model *6 Stems* can separate guitar and piano, but they could be ticked with every model and were then missing in the result. Ticking one of them now chooses *6 Stems*.

## 1.0.247

- **Remix: much more freedom.** *How close to the song* has two new steps. **Much freedom**: the music model hears only the chords of your song and invents everything else. **Mega much freedom**: the chords are new too, chosen by the app to fit the vocals. The original vocals stay in both; they may fit less well in places.
- **Remix: drops that hit.** In every break and build-up the bass now goes out and comes back with the drop, just before the drop it is nearly silent for a moment, and the intro leaves room to mix it in. Styles without a big drop (hip hop, lo-fi, disco, synthwave, amapiano) stay as they were.
- **Long songs are made faster on older graphics cards** (AMD and others that need the slower attention mode): half of the music model only looks at a short part of the song, and now only that part is computed. The song is exactly the same. The engine program updates itself once (a small download).

## 1.0.246

- **Remix: closer to the song or more freedom.** The Remix page has a new choice *How close to the song*. **Closer to the song** is what the app did so far: the new music follows the melody and the chords. With **More freedom** the music goes its own way more; the vocals may then fit a little less. Both take the same time.

## 1.0.245

- **Change both voices of a finished duet.** *Library → Change the voice* now has a box *Duet: both voices* for every duet: choose one voice for the man and one for the woman, and press **Whole duet**. The song is not made again, only the singing changes. One of the two can also stay as it is.

## 1.0.244

- **The voice exchange goes on after a crash.** On AMD graphics cards the singing is now changed in pieces of up to 45 seconds, and every finished piece is kept on the disk. If the PC or the app stops in the middle, *Create* offers **Finish the exchange**: only what is missing is done. This also works for a duet with two own voices and for the voice exchange in the Library.
- **Less waiting:** on AMD graphics cards, places where nobody sings (an intro, a solo) are left out and cost no time any more.

## 1.0.243

- **Create: score first, then the song, with ACE Music v1 Flash (#332).** The model writes only melody and chords. Edit them as MIDI tracks in the Studio and the Piano Roll, with any sound or VST instrument, and then let the model make the song from your version. The box *Score first* is below the model.
- **Sheet music:** the score can be shown as notes, printed and saved as MIDI or ABC, with your changes.
- Needs an NVIDIA card with 8 GB and the free ACE Music app, like the model itself. Built without such a card, so feedback is welcome.

## 1.0.242

- **Audio → MIDI: Dettato, a second method for whole songs (#421).** It hears all instruments of a song at once, without splitting it first, and gives each one its own MIDI track with its name and sound, drums included. Install it under *Settings → AI Engines*, then choose it under *More options → Method*. It is free, also for commercial use (Apache 2.0). Without an NVIDIA card it takes about twice the length of the song. Some notes can land in the track of another instrument, so try both methods and keep the better result.

## 1.0.241

- **Mastering: Check the song (#428).** The new button 🔍 listens through the song and marks the spots that may be a problem: too much at one frequency, bass that gets lost in mono, parts that cancel each other out (phase), a loud part that is quieter than the loudest one, peaks above 0 dB between the samples, and clicks. Every spot is explained in plain words, with a small graph. You can hear it, also in mono, and put right just that spot, leave it, or take a correction back. Nothing is changed by itself, and the original file stays as it is.
- **Studio:** the song generator no longer puts markers (Intro, Verse, Drop …) above the tracks. They stayed behind when the tracks were deleted. Your own markers work as before.

## 1.0.240

- **Vocal Editor: the built-in voices sing the notes you entered (fixed, #223).** Every phrase was moved by a few semitones to a comfortable height for the voice, so a melody in C minor could come out in B minor. Singing now stays on your notes. Only when the melody is far too high or too low for the chosen voice is the whole song moved by full octaves, so it always stays in key.
- **Create:** YuE is no longer listed as a planned engine. Its newer model may only be used for non-commercial songs (#172).

## 1.0.239

- **Lyrics check:** the hints are now shown at once below the lyrics, with their buttons: up to five, more by scrolling; the warning about too much text comes first. Before, they were hidden until you opened them.

## 1.0.238

- **Duets with your own voices, parts for both:** the man and the woman now sing an octave apart, each in their own range. Before, both got the same height and melted into one voice, so only the woman was heard.
- **The woman's voice in a duet is no longer too low:** her own parts and the parts for both are now brought to her range separately, and high singing is no longer taken down an octave for an own woman's voice in a duet.
- Online voices that do not say whether they are male or female are treated in a duet as the place where you chose them says.

## 1.0.237

- **Lyrics check** in Create, below the lyrics: it tells you before the song is made when the text is too long for the chosen length (then words or whole parts get lost), when there is very little text, when a part such as `[Chorus]` has no words, and when a line is much longer than its neighbours. Most hints can be put right with one click.
- **Words that may be sung wrong:** numbers, symbols, abbreviations and English words with two pronunciations ("live", "read") are pointed out, in English and German with a suggestion to click.
- **Better lyrics from the AI** (✨ beside Lyrics): the amount of text now follows the length of the song, the verse no longer gives away the chorus, repeated choruses are written out, and in a duet the AI writes who sings.
- Fixed: the line numbers beside the lyrics no longer slip when a long line wraps.

## 1.0.236

- **Duets:** in Create, **Voice** has a fourth choice, **Duet**: a man and a woman in one song. They take turns in the verses and sing the choruses together; below **Voice per part** you can choose for every part who sings.
- **Your own voices in a duet:** choose one voice for the man and one for the woman (own, built-in or ElevenLabs), or only one of them: the music model sings the other. In a chorus for both, the two voices are laid over each other.
- A voice that gets singing far from its range in such a song is moved by an octave, so it does not sound too low or too high.
- **Who sings can also be written in the lyrics:** `[Verse 2 - Female]`, `[Verse 1 - Male Rap]`, `[Chorus - Both]`. Before, the app took such words out of the tag.
- **All together** in *Voice per part*: every voice of the song sings this part.

## 1.0.235

- **Several voices in one song:** in Create, below **Singer**, the new **Voice per part** lets you choose who sings each part of the lyrics, for example verse 1 and verse 2 with two different rappers and the chorus with your own voice. It works with your own voices, the built-in ones and ElevenLabs voices, and a part can also stay with the music model's own singer. The app listens to the finished song to find where each part begins (for the first such song it downloads 250 MB).
- ElevenLabs only gets the parts its voice sings, so a song with two online voices costs no more credits than one with a single voice.
- The app says when the music model left out a part of the lyrics in such a song.
- **Vocal versions** says more clearly that it makes one track per voice, and it is translated now.

## 1.0.234

- **20 more genres in the song generator,** 33 in all: indie, punk rock, rock 'n' roll, blues, country, deep house, progressive house, techno, melodic techno, trance, EDM, drum & bass, disco, synthwave, hip-hop, lo-fi, soul / R&B, Latin pop, bossa nova and chill-out. Each has its own tempo, chords, song form, band and instruments.
- **The AI assistant offers all of them:** when it asks for the genre of a song, its own suggestions come first and every other genre is a button beside them.
- Genres are understood in other spellings, too ("R&B", "drum and bass", "dark melodic techno").

## 1.0.233

- **Fixed: Check in Settings → AI said that a model does not exist although it works.** Z.ai leaves its free model GLM 4.7 Flash out of its list; the app now asks the model itself and trusts its answer.
- **Z.ai overloaded or without credit:** both have a clear message now, and the assistant tries again by itself when the free model is overloaded.
- Limits without a time in the message are waited for in growing steps instead of giving up at once.
- **Level meter in the top bar:** the two channels are one below the other, left on top and right below, each over the full length.
- The text beside Z.ai says which model is free: only GLM 4.7 Flash, not GLM 5.3 Flash.

## 1.0.232

- **Gemini with many more free requests:** Google only allows about 20 free requests a day for its larger Flash models, and every step the AI takes in the Studio counts as one. **Gemini 3.5 Flash-Lite**, with far more free requests, is now the first choice; Gemini 3.6 and 3.8 Flash stay in the list. A model you have chosen yourself stays chosen.
- **The daily limit has its own message:** it says that the limit of the day is reached and after how many hours the AI is available again, instead of "wait a minute". One click goes on with Gemini Flash-Lite or with another AI you have set up.
- **Limits per minute no longer stop the AI in the middle of its work:** the app waits as long as the service asks for and goes on by itself.
- **Models that are not free with your key** are named as such.
- Settings → AI tells you roughly how many free requests OpenRouter and Cohere allow.

## 1.0.231

- **Settings → AI shows at a glance what is free:** the services stand in clearly marked groups, everything that costs nothing first: with a free key (Gemini, Groq, OpenRouter, NVIDIA, Cohere, Z.ai) and on your own PC (Ollama, local server). Services with a starting credit (Cerebras, Mistral) and paid ones follow below. Your keys stay as they are.
- **When an AI is overloaded** (for example Gemini with "high demand", error 503), the assistant waits and tries again for about half a minute instead of giving up at once, also in the middle of its work.
- **Go on with another AI in one click:** if it still fails, buttons below the message ask the same AI again or send the same question to another one you have set up. What was already done in the project is not done twice.
- **Fixed: answers that were only "…".** Some models sent an empty answer or ran out of space while thinking; the assistant now asks again by itself and tells you if nothing comes.

## 1.0.230

- **New: six more units built into Mastering,** in the app's own design, there in every new song and switched off at first: **Leveler** (evens out quiet and loud parts), **Noise gate**, **Tilt EQ and sides**, a **compressor with 8 bands** for middle and sides, **Transient shaper** (more or less punch) and **Soft clipper** (louder without pumping). They are also effects for every track in the **Studio**.
- **What is this for?** Point the mouse at the name of a unit in Mastering or of an effect or plugin in the Studio: a short text says what it does and when it helps. Plugins from the app's list of free plugins are described too, all others are marked as external VST plugins.
- **Free plugins:** [master_me](https://github.com/trummerschlunk/master_me) installs with one click; ZL Compressor, ZL Splitter and LSP Plugins (Linux) are in the list with their download pages.
- **AI assistant: go on writing while it works.** What you send in the meantime waits and goes out as soon as the AI is done, to the AI that is chosen then. You see who is working and for how long.
- **Faster answers:** Gemini, Groq and Cerebras think for a shorter time before each step, and every AI is told to do several things in one step.
- **An AI that does not answer no longer blocks the assistant:** the app gives up after a few minutes and says so. **Check** in Settings → AI now also asks the chosen model for a word, because with some services a key can be right while the model hangs.
- **Volume in the top bar:** a knob at the far right, and the level meter is thicker, longer and on one line, left and right from the middle outwards.
- Thanks to the makers of the open-source tools the new units follow: master_me by Klaus Scheuermann (GPL-3), LSP Plugins (LGPL-3) and ZL Audio (AGPL-3).

## 1.0.229

- **New: the AI window in the Studio.** The assistant now floats at the bottom centre, over your tracks, and leaves the whole width to the song. Open it with **✦ AI assistant** in the top bar. **+** adds the selected track, the loop or a file to your question, **⚡ Actions** offers ready-made tasks, and one button moves the window to the side when you like it better there. In all other menus the assistant stays on the right as before.
- **The AI builds with you and asks back:** when genre, mood or tempo are open, it asks a short question with answers to click. While it works you see every step, **■** stops it, and **Take back** undoes everything the last answer changed.
- **More the AI can do in the Studio:** play chord progressions in ten styles, write beats and riffs as patterns, read the key and chords of your song so that new parts fit, draw finished automation shapes (fades, build-ups, pumping like a sidechain, waves), copy, insert, cut out or empty whole bars, measure the mix and take the suggestions, and find songs in your Library. AI agents get the same through MCP.
- **AI Instruments: straight into the Studio as heard.** Every musician and every idea has a button that puts exactly what you just heard into the Studio, at once and without rendering: same notes, same instrument, same sound. **The whole band into the Studio** adds drums, bass and guitar together, and the demo melodies of the orchestra can be taken as an audio track.
- Fixed: the preview of the Song Generator plays in the tempo of the new song, no longer in the tempo of the open project.

## 1.0.228

- **New: more AIs for the assistant, many with a free key.** Besides Claude, ChatGPT, Gemini, Grok, Ollama and local servers there are now **Groq, OpenRouter, NVIDIA, Cohere and Z.ai** (each gives a free key with limits), **Cerebras, Mistral and DeepSeek**, and **Other service** for any address that works like OpenAI's.
- **New: several AIs side by side.** Save as many keys as you like and switch between them with one click at the top of the assistant.
- **Settings → AI is clearer:** all services one below the other, a green tick on those that are set up, and right beside each key field the link to the page where you create the key. **Check** tests a key at once and fetches the current models of the service; it costs nothing.
- The assistant works with services that have small limits: it gets a short list of tools and fetches more when it needs them, waits when the service asks for a pause, and says clearly when a limit is used up.
- Your saved keys and models are kept.

## 1.0.227

- **New: Stereo widener,** built into **Mastering** (in every new song, switched off at first) and into the **Studio** as an effect for every track and the master. Six ways to make a sound wider: *Mid / side* and *Three bands* for finished songs, *Stereo from mono* for mono synths, pianos and basses, *Phase* for pads and strings, *Room* for voices and instruments, *Doubler* for guitars and backing vocals.
- The first three are safe in mono: on a mono speaker or a phone your song sounds exactly as before.
- The methods follow the free plugin [StereoWidener](https://github.com/JoergBitzer/stereo_widening) by Jörg Bitzer, Jade Hochschule (MIT License).

## 1.0.226

- **Own voice: spoken and called out songs, such as a countdown or an announcement, are recognised.** The music models call out far above the height at which most people speak, and the voice exchange left it there, so the result did not sound like the owner of the voice. Such a voice is now moved towards the height of your own voice, up to an octave. The app recognises it by the words in the prompt or the tags (spoken word, shouting, announcer, countdown …) or by lyrics that are a countdown.
- **Mastering equalizer with 12 or 34 bands:** a switch next to the title. Your curve is taken over.
- **18 starting curves for the equalizer:** Flat, Warm, Bright, Vocal, Techno, House, Trance, Drum & bass, Hip-hop, Rock, Metal, Pop, Soul, Funk, Jazz, Latin, Reggae and Classical. The faders are lower, so more of the page fits on the screen.
- **Mastering uses the whole width:** the AI assistant stays closed there. **✦ AI assistant** in the top bar opens it.
- **Fixed: the volume in the top bar did nothing outside the Studio.** It now works for everything the app plays: Studio, Library, Create music, Mastering, Stem Splitter and My Voice. It does not change your song: an export uses the master fader of the Mixer.
- **Stereo level meter in the top bar,** left and right, from green to red, for everything the app plays.
- **Windows: the buttons to minimize, maximize and close** have the colours of the chosen look, and they no longer cover the percent number of the volume.
- **Fixed:** a player sometimes stayed silent when it was started.

## 1.0.225

- **Fixed: the Take button of the virtual band often changed nothing.** With *Real drummer* off, and in the styles without recordings (Trap, Tech house, Afro house, Reggaeton, Drum & bass, Metal), the drummer played the same notes in every take. So did the bass player and the guitarist in most styles.
- **Every take is now another part:** 7 or 8 different grooves for each drum style, other fills from take to take, and 5 different parts for each bass and guitar style. The 808 bass follows the kick of the take. This also works for the takes of the Song generator.
- **More recorded drummers:** 12 takes for Rock and Funk (before: 5), 10 for Pop, House and Disco, 6 for Hip-hop, 5 for Ballad and Jazz. After the last one the drummers go on with another part of their recording.
- **A running preview changes with the take:** press *Take* while you listen and you hear the new take at once. The new **‹** button goes back to the take before.

## 1.0.224

- **Fixed: too much echo on the instruments.** Every instrument of a sound pack and the new drum kits had a built-in room that was louder than the instrument itself, and it could not be switched off. Instruments are now dry, in the preview and in the Studio; you add reverb there when you want it.
- **New in the Studio: Room.** Below the instrument of a MIDI track there is a *Room* slider for a little room around the instrument. It is at 0 % for new tracks. For more, add the *Reverb* effect as before.
- **The two recorded drum kits are drier too:** the room microphones are gone and the drums ring shorter.
- **Song generator:** drums, bass and the other instruments are balanced again without the room, so the bass is no longer buried. Previews are about equally loud.
- **Songs you already saved keep their sound.** Move their *Room* slider to 0 % to make them dry.

## 1.0.223

- **Two recorded drum kits come with the app: a rock kit and a jazz kit.** The real drummers of 1.0.221 played with real timing, but the drum sounds were dull. Now their hits sound like a real drum kit: up to five loudness levels per drum and several takes that play in turn, so two hits never sound exactly alike. Nothing to download, and the kits are public domain (CC0), so they need no credit.
- **Song generator:** Pop, Rock, Funk, Reggae and Metal play the rock kit, Jazz and Ballad the jazz kit. The electronic genres keep their drum machines.
- **Virtual band:** the drummer plays the rock kit for Rock, Pop, Hip-hop, Funk, Metal, Disco and Reggae, and the jazz kit for Jazz, Bossa nova and Ballad.
- **Studio:** both kits are at the top of the instrument list of every MIDI track, also without a sound pack: *Rock kit (recorded)* and *Jazz kit (recorded)*. Songs you already made keep their drums; choose the new kit there if you want it.
- **Fixed: the preview of the Song generator was not balanced.** It played every instrument equally loud, so the guitar covered the drums. It now has the same levels and the same room as the song in the Studio.

## 1.0.222

- **Linux: fixed the installation of the AI engines on new distributions such as Ubuntu 26.04 (#522).** On systems with Python 3.13 or newer the app sets up its own Python 3.11. That failed when the temporary folder is in memory or on another drive, and the app went on with a Python that does not fit. The own Python is now set up correctly. It is also used when the system's Python cannot create environments (on Ubuntu the package *python3-venv* is separate).
- **Linux: a half-finished installation is repaired.** If you had this error, open Settings → AI Engines and press *Install selected* once more; you do not have to delete anything. When a step fails, the app now says why, and the AI backend is no longer started again and again.
- **Linux: big downloads are no longer unpacked in memory.** The installation uses a folder next to the engines for its temporary files and empties it afterwards.
- **Linux: the window has buttons to minimize, maximize and close.** They were missing until now.
- The setup assistant and Settings → AI Engines no longer ask Linux users to install Python by hand when the app can set it up itself.

## 1.0.221

- **Real drummers in the Song generator and the virtual band.** The drums are now recordings of real drummers, with their own timing, quiet ghost notes and fills, instead of the same programmed bar again and again. There are 27 recordings for Rock, Pop, Hip-hop, House, Funk, Ballad, Jazz, Bossa nova, Disco and Reggae. One drummer plays the whole song, calmer in the verse and louder in the chorus, and every *Take* sounds different. It stays MIDI, so you can edit every hit. Switch *Real drummer* off to get the programmed patterns.
- **Please note:** the recordings come from the Groove MIDI Dataset (Google LLC, CC BY 4.0). You may use them commercially, but when you publish a song with them, name the source: "Drum grooves: Groove MIDI Dataset, Google LLC, CC BY 4.0 (adapted)". The app shows this line when you add the drums.
- **New drum style: Reggae** for the drummer of the virtual band.
- **Fixed: the drums in Jazz songs of the Song generator could hardly be heard.** They are now about 9 dB louder compared with the other instruments.

## 1.0.220

- **Higher song waveform in the Mixer.** The waveform of the whole song at the bottom of the Mixer is now 164 pixels high instead of 64, so you see much better where you are. In a low window it takes less, so that the faders keep their room.
- **Time per step and graphics memory in the log.** With the fast ACE-Step models the log now shows how many seconds each step of a song took and, on Windows, how much graphics memory was in use and what part of it was in the slower memory of the computer. This helps us to find out why long songs are slow on some graphics cards.

## 1.0.219

Two more wishes from a musician for the Studio (#332).

- **Punch out at the playhead.** When you switch Punch out on, the recording range ends at the playhead, just as Punch in puts its start there. Go to the first place and press Punch in, go to the second and press Punch out: exactly the part between them is recorded. While the loop is on, its range is used as before.
- **Loop, Punch in and Punch out in the Mixer.** The three buttons are now next to the waveform of the song at the bottom of the Mixer, and the range is shown in the waveform. You no longer have to go back to the Studio for it.

## 1.0.218

- **Songs of 3 minutes and more with the XL model on older graphics cards:** the card could be reset by Windows in the middle of the song ("device lost"), because one piece of work took it too long. Older cards now get their work in much smaller pieces, with exactly the same result. If a card is reset all the same, the app tries again with even smaller pieces and the same model, and remembers what worked. Only when that does not help either is the song made with the smaller Turbo model, and the app says so.
- **Fixed: the engine could stop during long songs on some graphics cards** that run without the fast attention mode (since 1.0.216). The app replaces the engine program (17 MB) by itself after the update.

## 1.0.217

Most of this version comes from a musician's wishes for the Studio (#332).

- **Amount of every effect (dry / wet).** Next to the on/off switch of each effect there is now a small knob with a percentage: for the built-in effects, for your VST plugins and on the master. You hear the change while the song plays.
- **Lock a track.** The small lock in the track header protects its clips, notes, takes and automation from accidental edits. Volume, pan, mute, solo and effects still work.
- **Click into the waveform.** The Mixer has a strip at the bottom with the whole song. The waveform of a clip in the details under the tracks works the same way: click or drag and the playhead jumps there, Ctrl + mouse wheel or − / + zooms.
- **Zoom at the playhead.** − / + in the Studio keep the playhead where it is on the screen, instead of moving away from it. Ctrl + mouse wheel does the same.
- **Punch in at the playhead.** When you switch Punch in on, the recording range starts at the playhead and no longer at the start of the song. While the loop is on, its range is used as before.
- **Stop does what you chose, also with the space bar.** Right-click the Stop button and choose where the playhead goes. Until now the space bar always stopped in place. *Start of the previous clip* now goes to the clip before the one that is playing.
- **Fixed: VST plugins with a delay of their own were heard too late** (for example some limiters and equalizers). They are now in time with the other tracks.
- **Fixed: the “+ Effect…” menu covered the switch of the first effect** in the effects lane in some languages.
- **Linux and Mac: the app's own Python can also be set up when GitHub refuses the list of the newest versions** (error 403).

## 1.0.216

- **Longer songs with the XL model on graphics cards with 4 GB.** On older cards (without the fast attention mode) a song of 3 minutes needed more memory than the card has. The engine now works in smaller steps with exactly the same result and needs about 1 GB less for 3 minutes, so by our measurements songs of up to about 5 minutes have room. The app replaces the engine program by itself at the start (about 17 MB, Windows).
- **No more endless retries.** When a song does not fit on the graphics card, the app makes it with the smaller Turbo model at once and says so, or tells you to make it shorter. The finished plan of a song is kept when a try fails, instead of being worked out again for minutes.
- **Remix: XL Turbo is chosen by itself** when it is installed, because the small Turbo model makes thin remixes. You can still choose the small one; the page then shows a note.
- **Fixed: the kick stopped for four bars in the middle of a drop** in longer remixes in which the app plays the drums of the style (for example trance).

## 1.0.215

- **LoRA works with the fast ACE-Step models on AMD, Intel and all other cards that use Vulkan.** Until now the graphics card could not work a LoRA into the 4-bit models, and the song was made without it. Now the processor does this step, about half a minute per song, and the song itself is still made on the graphics card. The app replaces the engine program by itself at the start (about 17 MB, Windows).
- **Linux: the app sets up its own Python 3.11** when the system has no fitting version. AI Instruments could not be installed on Ubuntu 24.04, Linux Mint 22 or Zorin OS 18, because these only have Python 3.12 (#512). Settings → AI Engines → tick AI Instruments → **Install selected**.
- **Fixed: the waveform on the Remix page was a solid block** for songs that are mastered loud. It now shows how loud the song is, so beats, breaks and drops can be seen, also in the three suggestions.
- **A clear message instead of "Failed to fetch"** when the AI part of the app does not answer: it now says what to do.

## 1.0.214

- **Remix, much better club tracks:** the music model now plays your whole song anew as a club version, in the arrangement, tempo and style of the remix. So the music fits the vocals from the start, with more bass and a stronger beat. Its own singing is taken out, and your original vocals go on top.
- **Remix: fine waveforms.** Your song is drawn as finely as on the other pages. The three suggestions show your song in the planned arrangement of that remix, with intro, build-up, drop and break.
- **Library: ⇄ Remix.** A new button at every song opens it on the Remix page.
- **LoRA: the trigger word is added by itself.** Many LoRAs do next to nothing without a certain word in the prompt. The app now looks it up in the files of the LoRA or on its Hugging Face page and puts it in front of your prompt (ACE-Step 1.5).
- **Fixed: LoRA folders whose weights file has a name of its own** (for example `techno-xl-v1.safetensors`) now work with ACE-Step 1.5.

## 1.0.213

- **Fixed: remixes with a kick that could hardly be heard,** most of all house. The app now asks for a clearly audible kick. When the new music has only a faint one, it is taken out and the kick and drums of the style play instead, once and not doubled.

## 1.0.212

- **Remix: the music follows the chords of your song.** The music model stayed in the key, but played chords of its own that clashed with the vocals. The app now compares every bar with the vocals and the chords of the song, and builds each part from the bars that fit. Where the new music has few of them, its chords step back and those of your song lead.
- **Fixed: double kick in some remixes.** The app did not recognize a soft kick in the intro and played its own on top. Music with a beat of its own is now left alone, and where the app does play the drums of the style, a faint kick of the new music is taken out first.

## 1.0.211

- **Fixed: remixes could still come out without a kick,** most of all trance. The app took a pumping bass line for a kick and added only quiet hi-hats. It now recognizes a kick by its strike on the beat, and plays the drums of the style from the first bar on when there is none.
- **Remix: claps and hi-hats of the added drums are louder.** They were hard to hear next to the kick.

## 1.0.210

- **Remix: the styles sound clearly different now.** Before, most remixes came out like deep house, whatever style you chose. The model now gets only the words of your style and plays the new music freely, at the tempo and in the key of your song.
- **Remix: no more remixes without a beat.** The app checks whether the new music has a beat. If it is missing, the drums of the style join in, exactly on the beat. In the Studio they are a track of their own (*Drums*).
- **Remix: the vocals start on the "one".** When the new music begins in the middle of a bar, the app finds the first beat and puts the vocals there.
- Tip: **ACE-Step 1.5 XL Turbo, fast** plays the styles more clearly than the small Turbo model.

## 1.0.209

- **Remix: volume of the vocals.** A new slider in the *Vocals* box makes the original vocals quieter or louder, from -12 to +6 dB.
- **Remix: the vocals are 3 dB quieter by default.** They were a little too loud against the new music.

## 1.0.208

- **Remix: every style brings its own instruments.** The app finds the chords of your song and plays them with the typical sounds of the style: a dark running arpeggio and wide pads for melodic techno, piano for house, wide synths for trance and EDM, a log drum for amapiano ... Before, a remix could sound like a beat only, whatever style you chose.
- **Remix: the break is a real break now.** Kick and bass stop, and they come back with the drop. Before, the music model sometimes just played on.
- **Remix: better words for the music model**, so that it plays chords and melodies of its own more often. The dark styles are no longer asked for as an "energetic" remix.
- **→ Studio** has one more track: *Instruments*. Make it louder or quieter, or replace it.
- **Limits:** the instruments are made by the app itself, not by the music model. They were tried by ear with melodic techno only; tell us which styles do not fit yet.

## 1.0.207

- **Fixed: a remix could come out without chords.** The new music was only drums and noise then, and the vocals hung in the air. The app now checks the new music, and if it has no chords, it adds those of your song, pumping with the kick.
- **Remix: the key of the song is recognized more often** and given to the music model. Before, the app left it out as soon as it was a little unsure.
- **Remix page: tempo and length are in the Parameters column on the right**, like on the other pages of Create. Leave them empty to keep the tempo and the length of the song.

## 1.0.206

- **New Remix page: the app listens to your song first.** It shows what the song sounds like, its tempo, key, mood and voice, and suggests three remixes: one close to the song, a harder one and a softer one. *Other suggestions* brings new ideas.
- **Style map:** all 20 styles on one map, from soft to hard and from dark to bright. Drag the point to the style you want; the map also shows where your song is.
- **Dials for tempo, power and length.** *Power* is new: from relaxed to peak time.
- **Your own prompt** is a field of its own now and can stay empty.
- **Faster start:** the vocals are separated while you are still choosing, and only once per song. A second remix of the same song starts sooner.
- The analysis runs on your computer. The first time it downloads a small model (78 MB, and the beat finder with 83 MB if it is not there yet). The genre and the mood are estimates ("sounds like").

## 1.0.205

- **Remix, made anew: a track of its own instead of a beat under the vocals.** The app now looks for the verse and the chorus of your song and plans a club track with intro, verse, build-up, drop and break. ACE-Step plays the whole music new in your style, from the chords of the song, and the original vocals are arranged into it: chopped in the build-up, the chorus in the drops, with room and echoes in the break.
- **Fixed: the vocals of a remix were much too loud.** Their level is now set by ear against the new music.
- **Remix: the vocals are in tune with the new music**, also when the song was recorded a little higher or lower than usual.
- **Remix: 20 styles to choose from.** New: progressive house, melodic techno, hard techno, dubstep, UK garage, disco, amapiano and moombahton, each with its own drums and tempo.
- **Remix: no further model to download.** Remixes with the original vocals and without vocals use the fast Turbo or XL Turbo model you have chosen. The 1.4 GB Base model that 1.0.203 downloaded is not used any more.
- **→ Studio** puts three tracks of a remix into the Studio: vocals, vocal effects (room and echoes) and music.
- **Limits:** the new way was tested with few songs so far, and not on every graphics card. A very short remix has no break.

## 1.0.204

- **Fixed: in a remix the original vocals could lie half a beat beside the drums.** In some songs the app took the open hi-hats between the beats for the beat. It now finds the beats and the first beat of every bar with a model made for this ("Beat This!" of the JKU Linz), downloaded once with the first remix (83 MB); it runs on the processor. Please make a remix from 1.0.203 again.
- **Remix: the vocals follow the beat of the song.** Many songs, also those made with AI, get a little faster and slower. Every beat of the song is now put exactly on the beat of the remix; before, the voice could slowly drift away.
- **Better tempo of songs in the Studio and the Library**, once the beat model is there: songs measured in a wrong tempo (130 instead of 98 BPM) or half a beat off are right now, and "The tempo is not steady" no longer comes up for steady songs.
- **Library: More like this.** *✦ More like this* under a song opens Create music with its prompt, lyrics and every setting and a random seed: press Create for new songs in the same style. A remix opens on the Remix page again.
- **Library: the seed of a song** stands with its prompt and lyrics (*📝 Prompt & lyrics*) and can be copied, even when it was set to *Random*.
- **Fixed: wrong tempo of songs whose beat moves by half a beat in the middle.** 128 BPM was measured as 128.5, so the song drifted out of time in the Studio.

## 1.0.203

- **Remix: make a club version of any song with the original vocals.** The voice of the song stays and is fitted to a new tempo; the music around it is new. This needs the fast ACE-Step engine; the first time, the app downloads a further model for it (1.4 GB). You can also let a new voice sing the lyrics, or make a remix without vocals.
- **Remix: choose the tempo (60 to 180 BPM) and the length.** A longer remix gets an intro, a break and an ending without vocals; a shorter one takes the part with the most singing.
- **Remix: the pitch of the original vocals** can stay as it is (only the tempo changes) or go up to 12 semitones up or down; the music follows.
- **Remix: styles sound more like their genre.** House, tech house, afro house, techno, trance, drum and bass, reggaeton and others have closer descriptions of their own for the dance floor, and a click on a style also sets its usual tempo.
- **Remix: the app plays the drums itself.** Kick, claps, hi-hats and percussion lie exactly on the beat, with patterns of their own for 12 styles, and with an intro, breaks, build-ups and drops. The AI model adds bass and synths, which make room for every kick. The vocals keep the eight-bar phrases of the song.
- **Remix: every track into the Studio.** *→ Studio* at a finished remix puts vocals, bass and synths, kick, claps, hi-hats, percussion and effects on tracks of their own, in one group and in time. Later you find them in the Library under *Stems*, where *All stems into the Studio* is new for every set of stems.
- **Remix: the graphics card separates the vocals** when *Fast vocal separation* is installed (Settings → AI Engines), also on AMD and Intel cards.

## 1.0.202

- **Voice exchange: the voice no longer gets louder and softer between the lines.** The new voice now follows the level of the original singer line by line. Before, one level was used for the whole song, so some lines were too quiet and others too loud. This works for every voice: your own, the built-in ones and ElevenLabs. To correct a finished song, change its voice again.

## 1.0.201

- **My Voices: a voice from an audio file.** Choose a recording of a voice, confirm that it is your own voice or that you have the permission to use it, and use it at once, without recording sentences and without training. You can still train it later. Everything stays on your PC.
- **Fixed: the seed "Fixed" with an empty field was still random.** The app now uses the number that the field shows (12345).

## 1.0.200

- **Fast ACE-Step: the same seed now gives the same song** (#478). The planning step used a random seed of its own, so a song made again with the same settings came out differently. Songs made with planning in earlier versions cannot be repeated exactly.
- **Fast ACE-Step: up to 100 steps** instead of 50 (#478). The default stays at 8, more steps take longer.
- **Voices on RTX 50 cards repair themselves.** After a change to an RTX 50 card, or with an old installation, the voices stopped with "no kernel image is available". The app now installs the right PyTorch the next time it uses a voice (once, about 3 GB, needs 12 GB of free space for a moment).

## 1.0.199

- **Library: tags are boxes now, and the app remembers them.** Press **Tags** under a song, type a tag and press Enter: it becomes a box, **✕** removes it. Below, **Used before** shows every tag you have used; one click adds it to the song. This also works for stems.

## 1.0.198

- **Fast ACE-Step: the highest peaks of a song are no longer cut off** (#478). The engine made every song as loud as possible and clipped its loudest moments, which could be heard as crackling. New songs can be a little quieter now; **Mastering** brings them to full loudness. Crackling that the music model itself makes can still happen.

## 1.0.197

- **Fixed: built-in voices, voice exchange and My Voice did not work after a new installation with Python 3.12** ("Numpy is not available", #489). The app repairs an existing installation by itself the next time it uses a voice (once, needs the internet).
- **Fixed: AI Instruments could not be installed** ("cannot import name 'runtime_version'", #489). Settings → AI Engines → tick AI Instruments → **Install selected**.
- **Fixed on the Mac: a song kept the voice of the music model** instead of My Voice ("Trying to convert ComplexFloat to the MPS backend", #481). Changing and training a voice now run on the processor there, which is slower.
- **Fixed: ACE-Step 1.5 stopped with longer songs on NVIDIA cards before the RTX 30 series** ("NaN or Inf latents", #471). The app now makes the song again with 32-bit numbers. That is slower and needs more graphics memory.

## 1.0.196

- **Fixed: no song when the fast ACE-Step engine crashed while planning** (#471). The app now goes on by itself: first with a safer setting of the graphics card, then with the planning step on the processor.
- **Fixed: no update on the Mac when the newest release has no Mac file yet.** The app now offers the newest version that has one.

## 1.0.195

- **My Voice: two more vowels.** Every note is now sung on "aaah", "oooh", "uuuh", "eeeh" and "eeee", so the training hears how your voice sounds on all of them.
- **Time to read:** before every recording the app shows the next vowel for three seconds and counts down, while it plays the note.
- To keep it short there are fewer notes: 4, 6 or 8 instead of 5, 8 or 10. A new voice takes about 3, 5 or 7 minutes to record, **🎵 Add singing** about 4.

## 1.0.194

- **New project** can now empty the song lists in **Mastering** too: when songs are open there, the dialog has a box for it. The app remembers your last choice. Your files, presets and the settings of each song stay.
- **Mastering, album:** the box **Also the whole album as one file** is remembered.
- **Mac (beta):** operations that PyTorch lacks on the graphics part of the Mac now run on the processor instead of stopping the job. This should fix "The operator 'aten::_fft_r2c' is not currently implemented for the MPS device" in My Voice. We have no Mac to test it on, so please tell us whether it works.

## 1.0.193

- **Fixed in My Voice:** the app got the height of a low note wrong when it was sung very softly, and then did not say that the note was too soft. Now it does, and records the note once more.

## 1.0.192

- **My Voice: microphone volume.** A slider under the level meter makes the microphone louder or quieter (10 to 400 %) for sentences and singing, also while you record. The app remembers it for each microphone. Double click: back to 100 %.
- When the **microphone itself is overloaded**, the app now says so: turning the volume down in the app would only hide it, the sound would stay distorted.
- Fixed: the end of the level meter in My Voice was always red, even at a low level. Now red means too loud.

## 1.0.191

- **My Voice, singing part: call instead of singing nicely.** Songs need strong high notes, but many people switch to a soft, thin voice up there, which sounds unlike them. The app now asks you to call each note out loud, as if to somebody across the street.
- **The app hears it:** when an "aaah" was sung with a thin voice, it says so and records this note once more by itself. If it is still soft, the note is kept and marked yellow. Above about 450 Hz this cannot be measured, so there is no warning.
- This also applies to **🎵 Add singing** for a voice you already have.

## 1.0.190

- **Remix of long songs on the graphics card (fast ACE-Step engines):** the app sent every song over about 90 seconds to the processor on a 4 GB card (150 seconds on 8 GB), which takes hours. The limit was far too careful. The app now works out how much memory the song really needs: by our measurements of the model, Turbo has room for a song of up to 10 minutes on a 4 GB card.
- If a song does not fit with the **XL** model, the remix is made with the smaller **Turbo** model on the graphics card (when it is installed), and a message says so. The same happens when the card fails twice. The processor is only the last way out.

## 1.0.189

- **Fixed: remix of a FLAC file** with the fast ACE-Step engines stopped with "Engine error 400: Failed to decode audio". The song is now converted before the remix, so FLAC, OGG, AIFF and M4A work as well as WAV and MP3.
- A song that cannot be read is now named in the message, before the engine starts.

## 1.0.188

- **My Voice, low voices singing high songs:** when a song lies far above your speaking voice and there is room below, the singing is now moved one octave down. In our test with a low female voice it came closer to its owner. The music stays in its key. If you prefer the high version, press **Pitch +** on the voice card.
- **My Voice, new singing part:** every note is now sung once as "aaah", once as "oooh" and once as "uuuh" instead of three times "la". It takes just as long, and the training hears more of your voice.
- **Add singing:** the new button **🎵 Add singing** on a voice card adds sung notes to a voice you already have, in about 2 minutes. The sentences are kept, and the voice is then trained again with the old and the new recordings.
- **Find the best setting** can be pressed again for voices measured before, because the height of the examples has changed for some voices.

## 1.0.187

- **Type values with the keyboard:** click the number of a volume, pan, send, return or effect knob (Studio, Mixer, effect rack, Mastering), type a value and press Enter. `-6`, `30 L` and `1.2k` all work.
- **Plugin menus:** your **favorites** (☆ in Settings → Plugins or in the Channel panel) and the **last used** plugins are at the top.
- **Ruler in time:** the button at the left of the ruler switches between bars and minutes:seconds.
- **Tempo track:** the **pencil ✎** draws tempo changes with the mouse held down.
- **Stop button:** right-click it for two more ways: back to **where playback started**, or back to the **start of the previous clip**. These two also work with the space bar.
- **Start volume for new tracks:** Settings → Audio → New tracks.
- **My Voice, likeness:** the measurement after the training is fairer. It uses two different singers, at the height a new song would have. Values of earlier versions cannot be compared with the new ones; press **Find the best setting** to measure again.

## 1.0.186

- **Online voice (ElevenLabs) → My account:** choose one of your **collections** from elevenlabs.io to see only the voices in it.
- The ElevenLabs page uses the whole width of the window, and languages are shown by name.

## 1.0.185

- **Online voice (ElevenLabs), new page:** search the public **voice library** by name, gender, age and language, with a filter for **singers** and **rappers**. Listen without using credits and add a voice with one click.
- **Clone a voice:** ElevenLabs can make a voice from a recording you already made in My Voice. The recording is sent only after you agreed.
- **Describe a voice:** write how a voice should sound, listen to the suggestions and keep one (uses credits).
- **My Voice, best setting:** after the training the app measures in the background which setting sounds most like your recording without getting hoarse, uses it for sung songs and shows the **likeness** in percent. Songs go first. For a voice you trained earlier press **Find the best setting**; no new recording is needed. Needs a graphics card that does the voice exchange.
- **Create → Singer** and **Change the voice** list your ElevenLabs voices together with your own under **My voices**.
- **Changing the voice of a song** is shown as "Voice exchange" with the name of the voice and real progress, no longer as "New take".
- Fixed: right after a start or an update, My Voice, Create and Change the voice could stay without your voices until you opened the page again.

## 1.0.184

- **My Voice, reading the sentences:** one big button that stays in its place. **Record** starts, **Continue** (or the **space bar**) keeps the sentence, shows the next one and records it at once. **Again** repeats a sentence, **Pause** stops. After two recordings in a row with a warning (too quiet, too loud, noisy) the app stops, so that you do not read on for nothing.
- **Online voice (ElevenLabs):** **Listen** plays the example of a voice before you add it. It costs no credits.
- **My Voice:** the microphone is opened once for the whole recording, no longer again for every sentence and every note. This is quicker and easier on the sound driver.

## 1.0.183

- **MusicLDM and AudioLDM 2:** a result without any sound is no longer shown as finished. On an NVIDIA card the app makes it once more with full precision, and if it is still silent you get a message.
- **Fixed:** on a slow PC the AI backend can need more than 20 seconds to start. The app then showed it as not running in Settings and in problem reports until the next start, although it worked.
- **My Voice:** making and training a voice now write to the log what they do, how much memory is free and why a training ended early.

## 1.0.182

- **Better problem reports (Feedback):** **Report on GitHub** needs one sentence about what happened. The report now also lists the page and your last actions (for example "generate, engine musicgen, 30 seconds") and whether the backend answered with an error. Prompts, lyrics, titles and names are not in this list.
- The log says **why the AI backend started again**: after an installation, a Cancel or a crash (with its exit code).
- **Fixed:** closing the plugin host was sometimes noted as an error in the error log.

## 1.0.181

- **Fixed: renaming a voice** (My Voice, the ✎ button on a voice card) did nothing. It now opens a small window for the new name.

## 1.0.180

- **Record automation (Studio, Mixer):** new button **A** next to Record. Press Play and move a fader, pan, a send, a knob of a built-in effect or **a knob in the window of a VST plugin**: the movement is written into its automation lane, which opens by itself. **Touch** records while you move or hold the control, **Latch** from the first movement until you stop.
- **Pencil ✎** in every automation lane: draw the curve freely with the mouse held down.
- **Faders, pan and sends move with their automation** while the song plays, in the Studio, the Mixer and the Channel panel. A changed volume, pan or send lane is heard at once, without a short restart of the sound.
- **New songs with your own voice** (Create → Singer → My voices): the app measures how high the song is sung and moves the new song by up to 4 semitones, together with an octave for the singing if needed, to the height where your voice sounds most like you. The drums stay unchanged. Songs with a chosen **key**, remixes and finished songs stay as they are.
- **Fixed: AudioLDM 2** stopped with "'GPT2Model' object has no attribute '_update_model_kwargs_for_generation'" with newer library versions.
- **Fixed: DiffRhythm** did not start after a new installation because of a newer language detection library. An existing installation is repaired at the next song.

## 1.0.179

- **Free plugins (Settings → Plugins):** three new effects in the list, all without an account. **Download page** opens the maker's releases:
  - **ZL Equalizer 2** by ZL Audio, an open-source dynamic equalizer, also good for sharp s sounds in vocals (Windows, Mac, Linux).
  - **oXygen** by Wamphyre, an open-source mastering suite. It is packaged for Linux; whether there is a ready build for Windows or Mac is on its releases page.
  - **Clampit Raw** by Remi Blaze, a free limiter with one knob (Windows, Mac).

## 1.0.178

- **My Voice, three trainings:** Short (about 2 minutes), Medium (about 3½) and Detailed (about 5). Every step says exactly what to do.
- **Sing la la la up the stairs:** new part of the recording. The app plays a note, you sing it three times, then it goes one step higher by itself, from your lowest to your highest la. The notes are chosen for your voice. **Too high for me** leaves the rest out. You do not have to be able to sing.
- **The training uses everything you record**, not only a short piece of it, and learns from the sung notes as often as from the sentences. It still takes only some minutes.
- **The sentences are always in the language of the app**, now 20 per language. The whole recording is translated into all languages of the app.
- To use it, make a new voice; voices you already have stay as they are. How much closer sung songs come to your voice is still being tested: tell us how it sounds.

## 1.0.177

- **MusicLDM works again:** it stopped with "'BaseModelOutputWithPooling' object has no attribute 'to'" when a newer version of a library was installed. Reported by gntaxxl-cpu.
- **DiffRhythm on RTX 50 cards:** the installation now takes a PyTorch version that supports these cards. Not yet confirmed on a real RTX 50 card.

## 1.0.176

- **Singing with your own voice sounds cleaner:** for a deep voice, many sung songs were moved down a whole octave and then sounded rough, like a vocoder. Singing now stays at its height unless it is really far above your voice.
- **Trained voices:** the training is made of your spoken sentences, so it now works more gently on sung songs. Rap uses it at full strength, as before. No new training is needed.

## 1.0.175

- **Free plugins (Settings → Plugins):** new in the list is **COLONY** by 13x Audio, a free multi-effect (tape, lo-fi, echo, space and more) for Windows, Mac and Linux, without an account. **Download page** opens the maker's page. Suggested and tested by abard35.

## 1.0.174

- **Rap at the height of your own voice:** when a song is rapped, the voice exchange now moves the rap to your speaking pitch, so that it sounds more like you. The app decides this by itself from the prompt and tags and from the vocals. Songs that are sung, also rap songs with a sung hook, stay in the key of the music.
- **My Voices:** the yellow hint about a missing NVIDIA card no longer appears on PCs where an AMD card does the voice exchange, nor during the training. *Test sung* uses the better quality there.

## 1.0.173

- **Train the voice (My Voices):** the voice exchange now learns your voice from the sentences and notes you recorded, so that songs sound more like you. New voices are trained at once; for a voice you already have press **🎓 Train the voice** on its card, no new recording is needed. Once per voice, on your PC, with percent, time left and Cancel. A slow PC makes fewer steps instead of taking longer.
- A trained voice is used everywhere by itself (Test sung, Create → Singer, Change the voice): on NVIDIA cards, on AMD cards over Vulkan and on the processor. **Export** takes the training along to another PC.
- **Fixed:** voices made with an older version had no stored speaking pitch, so the music model was not asked for a singer near your voice. The app now adds it by itself.

## 1.0.172

- **Voice exchange on AMD cards no longer hangs for ever:** when the graphics card stops answering, the app notices it after about two and a half minutes, starts the program again and tries once more. If that fails too, the processor goes on.
- **A singer near your voice:** with an own voice as Singer, the music model is asked for a deep, low or high singer when your voice is one (from your speaking pitch), so that less has to be changed.
- The progress line starts with "Graphics card" while the card does the voice exchange, so that it is not cut off.

## 1.0.171

- **Create with your own voice on graphics cards with little memory:** the fast music engine kept its last model on the card while the voice was changed. With 4 GB there was then too little room, and the slow processor could take over. The engine now gives the card free before the voice exchange starts.

## 1.0.170

- **Fixed: the voice exchange lost the rhythm on AMD graphics cards** in songs of more than 30 seconds (only in 1.0.169): the program heard only the first 30 seconds of the singing and stretched them over the whole song. Short excerpts were right. Songs that were changed with 1.0.169 on the graphics card have to be made again.
- The program for the graphics card (22 MB) updates itself when the app starts; the model (3.1 GB) stays.

## 1.0.169

- **Voice exchange on AMD graphics cards (Windows), rebuilt:** it now runs over **Vulkan** with audio.cpp, the same technique as the fast music engine. DirectX 12 is not used any more: it crashed the graphics driver of a Radeon R9 290. To get it: Settings → AI Engines, tick **Voice exchange** and press **Install selected** (3.1 GB, once). It sounds the same as before. If the card fails, the song goes on with the processor; after two failures the card is left alone.
- **Choose the part for the excerpt:** under **Change the voice**, drag over the waveform to mark 3 to 30 seconds, and listen to that part first. Without a mark the app takes the part with the most singing, as before.
- **Tidier list of takes:** under a new song there is only the button **Change the voice**; everything else opens when you press it.
- **Fixed:** with the quality on Auto, the first voice exchange used fewer steps than the graphics card allows. "Song 2 of 4" was shown twice in the progress.

## 1.0.168

- **Fixed: the first voice exchange could stand still for a long time or crash the graphics driver** (1.0.165 to 1.0.167, seen on an AMD Radeon R9 290). The app tried DirectX 12 and Vulkan one after the other, for up to 8 minutes each. Now DirectX 12 comes first; Vulkan is only tried when DirectX 12 is not clearly quicker than the processor.
- **A try takes 3 minutes at most**, and the progress line says what is being tried. A way that crashed the driver or the PC is remembered and not tried again (until **Voice exchange** is installed again in Settings → AI Engines).
- **Cancel** also works while the voice exchange is being prepared.
- **Less to download:** parts that are already installed are used, and Vulkan is only fetched when it is needed.

## 1.0.167

- **Better voice on AMD and Intel graphics cards:** with the quality on *Auto*, and for the excerpts, the voice was always made with the fast setting (10 steps) unless there was an NVIDIA card. Where a graphics card does the voice exchange, it is now 25 steps, as with NVIDIA.
- **Voice exchange quality** (Fast, Normal, Best) can also be chosen when you change the voice of a finished song or of a song in the Library.
- **Stricter check of the graphics card:** its result is now also compared with the processor at the full length of a song piece, not only for a short one. The card is checked once more after this update (a few minutes at the first voice exchange).

## 1.0.166

- **Choosing the voices is clear now** (under a finished take and in the Library): nothing is ticked unasked any more. Before, the button sang the song with every voice, one after the other. With exactly one voice of your own, that one is ticked; otherwise you choose first.
- **Your own voices are at the top** of the list, then online voices, women and men. **only this one** next to a voice ticks just that voice.
- The buttons say what they do: **Excerpt with (name)** and **Whole song with (name)**. From 5 voices on a note says that it takes long. **All** never ticks online voices, because those cost credits.

## 1.0.165

- **Voice exchange over Vulkan (experimental):** graphics cards of AMD and Intel can now also do the slow parts of the voice exchange through Vulkan, on Windows and Linux, also older cards. Until now there was only DirectX 12 on Windows.
- **The app finds the best way by itself:** at the first voice exchange it tries DirectX 12 and Vulkan on your card, compares both with the processor (same result, and really quicker for a whole song) and uses the quickest one. If a graphics driver crashes during the try, the app is not affected.
- **Nothing to install by hand:** the parts for the graphics card (about 100 MB, once, from the Python package index) are fetched at the first voice exchange. Without internet the processor is used as before.

## 1.0.164

- **Change the voice of any song in the Library.** Until now this was only possible right after a song was made; with the next song it was gone. Every song in the Library now has the button **🎤 Change the voice**: older songs and files you added, too. The music stays the same, the new song is saved next to the old one.
- **Sing the whole song at once:** with one voice ticked, the whole song can be started without an excerpt first.
- **Progress for the whole song:** you see how far the voice exchange is, and you can stop it. It runs on when you go to another page and is still shown when you come back.

## 1.0.163

- **Songs sound better after the voice exchange.** The new voice was put into the middle of the song in mono, so the width and the room of the original vocals (doubles, choirs, reverb) were lost. Now it is as wide as the vocals it replaces, moment by moment: a wide chorus stays wide, a dry verse stays dry. The width is made of the new voice only, the old voice is not mixed in. This goes for every Singer voice, for your own voices and for online voices.
- **The song is no longer turned down by one loud note.** When the new voice had a peak, the whole song was made quieter. Now only the peak itself is caught.
- **Tip:** choose a song you like first (Singer: *None*), then change only its voice: under the take, **Choose the voices** → your voice → **Hear the voices** → **Sing the whole song**. With a Singer chosen beforehand the music model makes another song.

## 1.0.162

- **Voice exchange on AMD and Intel graphics cards (experimental, Windows).** The two slow parts of the voice exchange (Seed-VC) can now run on a DirectX 12 graphics card; before, only NVIDIA cards were used and everything else ran on the processor. It stays offline and free. **To switch it on: Settings → AI Engines, tick Voice exchange again and press Install selected** (about 40 MB; the models are kept). The first voice exchange then prepares its models for the card once (a few minutes, 1.2 GB on the disk) and compares the card with the processor: the card is only used if it computes the same result and is clearly quicker, otherwise everything stays as it was. The progress line then ends with "graphics card". How much quicker it is has not been measured on a real AMD card yet: please tell us your card and the times.

## 1.0.161

- **Online voice (ElevenLabs), optional.** In **My Voices** there is a new tile **Online voice (ElevenLabs)**: connect your own ElevenLabs account with an API key, pick a voice of that account (for example your cloned voice), and it can be chosen in **Create → Singer** and in **Vocal versions** like your other voices. The vocals are changed by the ElevenLabs Voice Changer in its singing mode, so it needs no graphics card and no installed voice exchange (only the Stem Splitter). **This is a paid service of another company: the vocals of the song are sent to ElevenLabs and cost credits of your account.** The app says so wherever such a voice is chosen. The music, the lyrics and your recordings are not sent. The key is stored only on your PC. Nothing changes for the voices that are computed on your PC. New and not yet tested with many accounts: please tell us how it sounds.
- **Fixed:** the voice exchange and the recording of My Voice could stop with "No module named 'soxr'" on a PC where only some of the AI engines are installed.

## 1.0.160

- **My Voice: songs were sung out of key (fixed).** The automatic pitch and the **Pitch** setting of 1.0.158 and 1.0.159 moved the singing by single semitones while the music stayed where it was. Both now move by whole octaves only, so the singing always fits the music. A pitch that was set before is rounded to the octave. Samples and songs made with 1.0.158 or 1.0.159 should be made again.

## 1.0.159

- **A song is not lost when the voice exchange stops.** When a Singer voice is chosen, the music model's own take is now put into the library **before** the voice is changed, with the title "… (before the voice exchange)". If the app stops or crashes during the (long) voice exchange, the song is there and can be sung again with the voice exchange of the Vocal Editor. Before, everything was lost.
- **Voice exchange on a PC without an NVIDIA card is much quicker.** The new **Voice exchange quality** (Create → Singer) is on **Auto**: with an NVIDIA card 25 steps as before, on the processor only **10 steps** (the Seed-VC authors name 4 to 10 as the fastest setting), about 2.5 times quicker. **Fast** (10), **Normal** (25) and **Best** (40) can be chosen. A 45 second song took close to an hour on an AMD processor: with this, and the cut reference of 1.0.158, it should be several times quicker (not measured yet; the progress text shows the real pace).
- **The second try is faster.** The separation of the vocals from the music is kept for the song, so singing the same song again does not repeat it.

## 1.0.158

- **Voice exchange: a real progress.** While a song is sung with another voice (Create → Singer, and Test sung in My Voice), the line now reads for example "Changing the voice: 37 % · part 2 of 4 · step 30 of 80 · about 3 min left", and the progress bar moves. Before it only said "changing the voice".
- **Voice exchange: about 3 times faster for songs.** Seed-VC works in windows of 30 seconds and the reference voice takes part of each window: a 25 second reference left only 5 seconds of song per pass. The reference is now cut to 20 seconds (the stored voice stays whole), so a pass handles about 10 seconds of song. The result may sound a little different, tell us if it got worse.
- **My Voice: more sung notes, and the pitch does not matter.** The recording takes up to 20 seconds of sung notes (before 10), and they stay in the reference that is used for the song. It does not matter whether the notes are right. The app also remembers the speaking pitch of the voice and brings the song to it by itself (up to an octave), so people who cannot sing a high song get their own pitch. The **Pitch** setting is added on top of that.
- **Create: voice exchange quality.** With a Singer chosen, **Voice exchange quality** can be set to **Best (slower)**: 40 steps instead of 25 (the Seed-VC authors recommend 30 to 50 for singing). The voice gets closer, it takes about 1.6 times longer.
- **My Voice: the sample is stored.** **Test sung** is computed once and stored with the voice: the next click plays it at once. The new **↻** button makes it new.
- **My Voice: pitch of the voice.** The pitch of a song comes from the model singer, so a voice can sound squeaky or too deep. The card has a new **Pitch** setting (− / + in semitones, −12 to +12): it is used by the sample and by every song sung with this voice. Squeaky: go lower (try −3 to −6), then press ↻.
- **My Voice: voice type on the card.** A voice made with the wrong type (male / female) sounded squeaky or too deep, because the model singer has the same type as the voice. The card now has a **Voice type** choice: change it and make the sample again.

## 1.0.157

- **My Voice: honest about waiting.** Without an NVIDIA graphics card the voice exchange runs on the processor and needs minutes even for a short sample. On such a PC **Test sung** still works, but it is a rough sample (few steps) that takes some minutes, the card says so, and a **Cancel** button stops it. The voice exchange is only loaded in the background on PCs with an NVIDIA card. The sample now uses 20 steps (before 4: that sounded more digital than a song does, which uses 25).

## 1.0.156

- **My Voice: quick sample.** **Test sung** now turns only a 4 second piece with few steps into your voice and shows the seconds while it works. The voice exchange is loaded in the background as soon as the page is open, so the sample does not wait for it. If the voice exchange is not installed, the card says so (before it was only a tooltip).
- **My Voice: rename a voice.** The new **✎** button on every voice card gives it your own name; the name is also shown in Create → Singer.

## 1.0.155

- **My Voice: take a voice to another PC.** Every voice card has an **Export** button that saves the voice as one file (`.amsvoice`); **Import a voice file…** reads it on the other PC. The voice keeps its name and type.
- **Create → Singer:** the list of voices is read again when you click the field or come back to the program window, so a voice you just made in My Voice shows up without restarting. (The field stays grey until the voice exchange is installed: Settings → AI Engines → Voice exchange.)

## 1.0.154

- **My Voice: microphone check.** As soon as you open the recording view, the app listens to the chosen microphone: the level meter moves and a line tells you "The microphone works", or "No signal yet" if nothing arrives after 3 seconds (muted or wrong microphone). Choose another microphone and the check starts again.

## 1.0.153

- **New page "My Voice": clone your own voice.** Read a few sentences into your microphone (the sentences are in the language of the app), optionally sing a few notes, and the app makes a voice profile from them. The new page has a gallery of your voices (hear the recording, **Test sung**, delete) and a recording booth with one big sentence at a time, a live level meter and waveform, a microphone choice and checks for too loud, too quiet and noisy rooms. Your voices appear in **Create → Singer** (group "My voices"): the finished song is sung again with your voice (voice exchange, Seed-VC). Everything stays on your PC. Please use only your own voice or a voice you have the permission to use. Note: this is a first version; how well it sings depends on your recording, tell us how it sounds.

## 1.0.152

- **Export audio (Studio) shows progress.** The export dialog now shows percent and time left while the song is rendered (with or without VST plugins), then "Writing the MP3…" / "Writing the file…", so you can see that it is working. (Wish from issue #428.)
- **Copy an effect to another track.** The new **⧉** button next to every effect (in the effects lane, the Channel panel and the effect rack) copies it, with its current settings, to the same track (right behind the original) or to any other track. Works for the built-in effects and for VST plugins. (Wish from issue #428.)
- **Replace an effect directly.** The new **⇄** button swaps an effect for another built-in effect or VST plugin at the same place in the chain, with the same on / bypass state. It asks first, because the settings of the old effect are lost. (Wish from issue #428.)

## 1.0.151

- **Mastering with VST plugins: progress and a lighter measurement.** Rendering a master that has a VST plugin in the chain now shows percent and time left (for every song length), like the long-mix export does, so you can see that it is working. The automatic *after* measurement after every change of the chain no longer sends the whole song (or 8 minutes) through the plugin: with a VST plugin it measures 8 pieces of 15 seconds, so "measuring…" finishes much sooner and the plugin host is not busy for minutes after every click. (Reported in issue #428.)

## 1.0.150

- **Faster export and Mastering with VST plugins.** When a project or a mastering chain with a VST plugin is rendered (export), the plugin now gets big blocks (4096 samples instead of 512), because every block costs a round trip through the plugin host. That is 8 times fewer round trips: a render with plugins should be several times faster. Live playback is unchanged (it keeps the small blocks for low delay). If a plugin misbehaves in an export, please tell us its name.

## 1.0.149

- **Mastering: long mixes with a VST plugin in the chain.** Since 1.0.147 the 5-minute pieces of a long mix were rendered several at a time, which the plugin host cannot do (the pieces disturbed each other). A chain with a VST plugin now renders one piece at a time again, as before. Chains without a VST plugin keep the fast parallel engine.

## 1.0.148

- **Mastering: the master is now rendered by a much faster engine.** Exporting, the *after* measurement and the album functions no longer go through the browser's audio graph (slow, one processor thread) but run the very same processing code (EQ, compressor, multiband, stereo, dynamic EQ, saturation, limiter) directly in worker threads, several pieces at once. In our tests the processing stages come out bit-identical to the live chain; only the always-on filters at 1 Hz and just below half the sample rate (which an unused EQ slot used to run) are left out. A 2 hour mix that took about 40 minutes should take a few minutes now. Chains that contain a VST plugin are still rendered the old way.

## 1.0.147

- **Mastering: exporting a long mix is several times faster on computers with several cores.** The 5-minute pieces (1.0.146) are now rendered at the same time, up to 4 at once (each one runs on its own processor thread), and written in order. A 2 hour mix that needed about 40 minutes should now need roughly a third of it or less, depending on the processor; the progress bar shows the real time left. Writing MP3 and other compressed files afterwards still takes its time.

## 1.0.146

- **Mastering: exporting a long mix shows progress and is much kinder to the computer.** Songs over 10 minutes (for example a 2 hour MP3) are now mastered 5 minutes at a time, with percent and time left, instead of one single step that could run for 20 minutes or more without any sign of life. The window stays usable while it renders. Writing the files (MP3 and other compressed formats) still takes its time for a long song; the message says so.

## 1.0.145

- **Mastering: long mixes show the result of a change much sooner.** After "Apply" (or any change of the chain) the *after* values and curves of a long mix took very long to appear, because up to 20 minutes of audio were processed for the measurement. Songs over 10 minutes are now measured on 8 pieces of 1 minute spread over the song (8 minutes in all), about 2.5 times faster for a 1 hour mix, and the playback itself always uses the whole song.

## 1.0.144

- Fixed: the Mac installer of 1.0.143 could not be built (the project file type had a Windows-only icon), so 1.0.143 has no Mac download. 1.0.144 has everything of 1.0.143 and the Mac installer again.

## 1.0.143

### New
- **Mastering → Level out:** a new editing step that evens out slow loudness differences, for example a DJ set that starts quiet and gets louder, or a song with a loud and a quiet half. It measures every second, smooths over about 20 seconds and slowly pulls the song toward its typical loudness (up to +12 / −9 dB), so the dynamics inside a section stay. Works on the marked region or the whole song and can be undone like every step.
- **Double-click on a project (.ams) opens it** in AI Music Studio (Windows installer registers the file type; also works when the app is already running). (Issue #428.)

### Improved
- **Mastering: opening MP3, FLAC, M4A… shows real progress.** Bigger compressed files are converted with the built-in converter (ffmpeg) and the bar shows the percent and the time left; before it only moved without a number (a 2 hour MP3 looked frozen). The temporary file is deleted afterwards.
- **Mastering: "measuring…" shows a moving bar and the seconds** it has been working.

## 1.0.142

- **New: Interface size** (Settings → General). Makes the whole app bigger or smaller, from 80 % to 200 %, for small laptop screens or people who find the text too small. Ctrl / Cmd + plus, minus and 0 (back to 100 %) work everywhere in the app. The choice is remembered. (Asked for in issue #423.)

## 1.0.141

### New
- **Create → Hear the voices shows the time:** next to "Anna sings (2 of 5)" there is now a running clock for the current clip and, from the second clip on, "about 7:30 left". The first clip takes longer (it holds the one-time vocal separation), the display says so.

## 1.0.140

### Changed
- **Create → Hear the voices is about 3 times faster.** On a PC without a fitting graphics card one clip took more than 10 minutes. The clips now use fewer calculation steps (10 instead of 25) and a shorter excerpt (about 12 seconds), so a clip takes about 3 minutes on such a PC and is a little rougher than the whole song. **Sing the whole song** still uses the full quality.

## 1.0.139

### New
- **Create → Hear the voices: choose which voices.** Under the button there is now a list **Choose the voices (39 of 39)** with **All**, **None**, **Women** and **Men** and a tick box for every voice. Only the ticked voices are sung, so once you know the voices you like you no longer wait for all of them. Your choice is remembered for the next song. (Idea from the owner's test: 39 voices take a long time.)

## 1.0.138

### Fixed
- **Mac: Stems / Split into stems no longer fails with "No such file or directory: 'ffmpeg'".** A Mac app started from the Dock only knew a short list of folders, so a Homebrew ffmpeg was not found. The app now also looks in the Homebrew folders (`/opt/homebrew/bin`, `/usr/local/bin`). Thanks to topcheese for the report.

## 1.0.137

### New
- **Create → Hear all voices:** under every finished take there is a new button. It separates the vocals once and then sings an excerpt (about 20 seconds, the part with the most singing) with every voice of the Vocal Editor, one after the other. The clips appear as soon as they are ready, so you can click through the voices instead of waiting for whole songs. **Sing the whole song** on a clip makes the full song with that voice and saves it in the Library as "Title - Voice". Needs the Voice exchange (Settings → AI Engines).
- The vocal separation of a song is kept for the next voices (the last 3 songs), so each further voice is much faster.

## 1.0.136

### Fixed
- **Create → Vocal versions:** a version that was cancelled halfway, or whose voice change failed, was still saved as a take with the voice's name (it sounded like the model's own voice). Now no take is saved then (the warning says why). The progress counter also counts the vocal versions now instead of staying at "1 of 1".

## 1.0.135

### New
- **Create → Vocal versions:** below *Singer* there is a new list. Tick up to 6 voices of the Vocal Editor and every song also gets one take per voice: the same music, sung by that voice (the takes are named "Title - Voice" and land in the Library). So the vocals no longer all sound like the same AI singer. Each version takes a few minutes more (Voice exchange must be installed: Settings → AI Engines). Works with the ACE-Step 1.5 models (also the fast ones). Best with voices of the same sex as the model singer.

## 1.0.134

### Fixed
- **Create:** the model list no longer waits for the big PyTorch library. After an update it could take 2 minutes before the list (and the model picker) showed up. The list now answers at once from the last known hardware check (or a quick check the first time); the full check runs quietly in the background.
- **Create:** if the first question for the model list comes too early (backend still starting), the page asks again every 3 seconds instead of staying without the model picker for good.

## 1.0.133

### New
- **Create → Lyrics:** lyrics written for Suno now work. Free descriptions in the brackets, like `[Instrumental Underground Groove]`, `[Powerful Underground Drop]`, `[Outro - Intimate]` or `[Whispered vocals]`, are no longer handed to the model as they are (it could sing them): the section word stays in the lyrics (`[Instrumental]`, `[Drop]`, `[Outro]`) and the description is added to the style prompt (for example "underground groove, intimate, whispered vocals"). Normal tags like `[Verse 1]` and `[Chorus]` stay untouched.

## 1.0.132

### New
- **Mac:** the app sets up its own Python 3.11 for the AI features, like on Windows: a standalone Python for Apple Silicon (about 50 MB, once) is downloaded into the app's data folder, no administrator password and nothing else on the Mac is changed. Before, Python 3.10 to 3.12 had to be installed by hand.

### Fixed
- **Create:** the model list no longer waits 12 to 15 seconds on Windows. Since 1.0.118 it looked for the optional ACE Music app on 20 local ports one after the other (a closed port can take a second on Windows); the ports are now asked at the same time (reported by Skorpionus, issue 264).

## 1.0.131

### Fixed
- **Create:** the fast ACE-Step models ("Turbo, fast" and "XL Turbo, fast") showed "Using the CPU only … your graphics card is not used: PyTorch cannot use AMD cards" although they run on the graphics card through Vulkan. The line now names the graphics card that is used (reported by an RX 9070 XT user, issue 406).

## 1.0.130

### Fixed
- **Mastering:** a song opened for the first time now always starts from the default settings. Before, it took over the settings of the song you had open before (for example a high "Louder"), which could make a new track too loud or distorted. A song you mastered before still gets its own settings back.
- **Mastering assistant:** the loudness proposal now names the target that is really set (for Soul / R&B it said "about −12 LUFS" but −14 LUFS is reached).

## 1.0.129

### New
- **AI assistants (MCP, AI Chat) can now fill the Create page:** the new tool `app_fill_create` writes prompt, lyrics, title, language, voice, BPM, key and length into Create, uses your **favourite model** (the star in Create) unless another model is named, and can press Create. You see what the assistant wrote and can change it.
### Fixed
- `generate_music` (MCP) could not choose a model and always used ACE-Step v1, which runs on the processor on AMD cards. It now has `engine`, `language`, `voice`, `bpm`, `key` and `title`, and without `engine` it takes the model recommended for the PC.

## 1.0.128

### Changed
- **ACE Music v1 Flash** is now named clearly in the Model list: "needs the ACE Music app, NVIDIA only, untested". It is made by the separate ACE Music app, so there is no model file to add. The description and tooltips link to the new wiki guide "ACE Music v1 Flash".

## 1.0.127

### New
- **Mac:** the Mac app updates itself like the Windows one. It checks the GitHub releases at start and once a day, asks "Update available", downloads the new version, replaces itself and starts again. (The built-in updater does not work for apps that Apple has not signed, so the Mac has its own.)
- **Mac:** every release now carries the Mac installers: a `.pkg` with an install window (Welcome, Licence, Install, Done) and a `.dmg`, both for Apple Silicon. They are not signed by Apple yet, so macOS shows a warning at the first start that can be ignored (right-click → Open).

## 1.0.126

### New
- **Create:** the Key list has minor keys now (C minor to B minor) next to the major keys. Before, only major keys could be chosen.

## 1.0.125

### Fixed
- **Create:** the form keeps your settings, style prompt and lyrics when you switch to another page (for example to the Library to copy lyrics) and come back. They stay until you close the app.
- The licence of AudioLDM 2 is shown correctly now (CC-BY-NC-SA 4.0, non-commercial only).

## 1.0.124

### New
- **Rights on your tracks:** a new wiki page lists the licence of every model and tool and says which ones you may use commercially (ACE-Step, ACE Music v1 Flash, DiffRhythm: yes; MusicGen, so also Loops, AudioLDM 2, MusicLDM: non-commercial only).
- **Create:** models that are non-commercial only now show "Non-commercial use only" under the Model row, with a link to the wiki page.
- **Settings → About:** a short notice that the creator is responsible for holding the rights to the tracks, with the same link (German text included).

## 1.0.123

### Fixed

- **Fast vocal separation install:** the install no longer ends with "separator failed" (`No module named 'audioread'`): the missing package `audioread` is now installed with it. If you got this error, press **Install selected** again under **Settings → AI Engines**. Reported by zvyagaaa (#379).

## 1.0.122

### New

- **Create:** the genre buttons under the style field start with **house, tech house, trance, ambient** and **downbeat** in every mode (Simple, Studio and Loops), not only in Loops.

## 1.0.121

### Fixed

- **ACE Music v1 Flash** is now greyed out in the Model list on PCs without an NVIDIA graphics card (like DiffRhythm), with the reason in the tooltip. On NVIDIA PCs it stays selectable.

## 1.0.120

### New

- **Create → Loops:** the genre buttons under the style field now start with **house, tech house, trance, ambient** and **downbeat** in the Loops mode (the other modes are unchanged).
- **ACE Music v1 Flash:** the model list, the Create hint and the error message now say clearly that it works only with an **NVIDIA** graphics card and the ACE Music app.

## 1.0.119

### New

- **Create → Loops:** the style field now shows a loop example ("drum loop, tight kick and hi-hats, 120 bpm, no vocals"), and the wiki describes how to make loops from a prompt. Idea by Bernd (#370).

## 1.0.118

### New

- **ACE Music v1 Flash (#365, idea by topcheese).** A new entry in the **Model** list of Create: songs with vocals in many languages, very fast on a modern graphics card. It runs in the free **ACE Music** app (https://acemusic.ai) on your PC, so install and start that app first; AI Music Studio then sends it your style, lyrics and length and puts the song in the Library. The model list shows whether the app is running. Needs an NVIDIA graphics card with 8 GB or more (not AMD or Intel). The credit "ACE Music" with its link is shown in Create and in **Settings → About**. Written from the ACE Music API documentation and not yet tested with the real program: feedback welcome.

## 1.0.117

### New

- **Album mastering: export folder.** The album export now remembers its **Export folder** (asked once, change it with **Change…**) and writes every album into a subfolder named after the album title, so you no longer pick a folder each time. Idea by topcheese (#366).
- **Album mastering: Even out automatically before export.** A new tick in the album options evens the album out (loudness and tone, like **Even out the album**) before every export, so you do not have to press it each time. The tick is remembered.

## 1.0.116

### New

- **Mastering → One song: Close all.** A **Close all** button next to **Open…** closes every open song at once (the files stay where they are). It shows when two or more songs are open. Idea by the owner while testing 1.0.115.

## 1.0.115

### Fixed

- **VST2 plugins no longer crash the plugin host:** every VST2 plugin took the host down while it was loading ("The plugin host was stopped"), and the sound could stutter. The cause was in how the host talked to VST2 plugins about their speaker layout (a too-small buffer corrupted the host's memory). VST3 plugins were not affected. Found with the logs of #332, thank you!

## 1.0.114

### Fixed

- **MP3 and fades without ffmpeg installed:** Create showed "ffmpeg not found; kept the raw WAV (no format conversion or fades)" on PCs without their own ffmpeg. The app now uses its own ffmpeg (fetched once, like the mastering export does) for MP3/FLAC output, fades, MP3 in the Library export, training data and the karaoke video. Reported in #354, thank you!

## 1.0.113

### New

- **Album mastering:** a **Clear all** button next to **+ Add songs…** takes every song off the album at once.

### Fixed

- **Album mastering with long lists** (28 songs and more): the app no longer runs out of memory while it reads the song lengths. Each song is read once at a time, without an extra copy of the file in memory. Reported in #362, thank you!

## 1.0.112

### Changed

- **Plugin host:** when a plugin takes the host down while it loads or opens (as reported for VST2 plugins in #332), the error log (**Feedback → Copy log**, part *Errors (crash.log)*) now shows how far it got: `creating`, `created`, `buses set`, `prepareToPlay`, `ready`, or `editor … creating`. That tells us which step crashes. No change for plugins that work.

## 1.0.111

### Fixed

- **Voice change / Singer on NVIDIA RTX 50xx cards** (RTX 5060, 5070, 5080, 5090): the voice exchange failed with "CUDA error: no kernel image is available for execution on the device", because the singer's environment used a PyTorch build that does not know these cards. They now get PyTorch 2.7 with CUDA 12.8. If you have such a card and already installed the singer: AI engines → Install the **Singer** (or Voice change) once more, it replaces PyTorch in the singer's own environment. Found from the log of Alberto in #332, thank you!

## 1.0.110

### New

- **Create:** a ★ next to the **Model** list makes the chosen model your favourite. Create then starts with it every time, also after a restart and when you come back from another menu. Click the star again to remove it; the ↺ reset button keeps your favourite. If the favourite is not available on this PC (for example not installed), Create starts with the recommended model. Idea and first code by Skorpionus (#264), thank you!

## 1.0.109

### Fixed

- **Stem Splitter:** a split that is running is no longer lost when you open another menu and come back. The progress, the chosen song and settings, and the finished result stay where they were; the split keeps running in the background and shows its result when you return.

## 1.0.108

### New

- **Feedback window:** a warning at the top: only the owner (pierrecinema) and the assistant Claude answer in the GitHub issues of this project; spam accounts post fake "fixes" with PowerShell commands, and you should never run a command from a comment. The same warning is on the wiki page *Feedback and Troubleshooting* and on the GitHub page for new issues.

## 1.0.107

### Fixed

- **Plugin host:** when the plugin host stops (for example a VST2 plugin crashes it), the app now writes the exit code, the time it ran and what the host printed into the error log. **Feedback → Copy log** includes it, so a problem like "The plugin host stopped" can be found.

## 1.0.106

### Fixed

- **Create → One version per LoRA:** if one LoRA fails (for example the graphics card loses its driver on an old card, "device lost"), the run no longer stops: it names the LoRA in the notes, waits a few seconds and goes on with the next one. Finished takes are kept.

## 1.0.105

### New

- **Create → One version per LoRA:** every ticked LoRA now has its own **strength slider** (0 to 2, default 0.75) right in the list, so you can push a LoRA harder and hear a bigger difference between the versions.

## 1.0.104

### New

- **Create → One version per LoRA:** below *Takes* there is a new switch and a drop-down with a tick for every installed LoRA (and *Without LoRA*). With the switch on, every ticked LoRA makes its own version of each song, one after the other, all with the same seed, so you hear what each LoRA changes. The takes are named after the LoRA. The *Versions* number is not used while the switch is on.

## 1.0.103

### New

- **Settings → MIDI → Reconnect MIDI devices:** closes and opens every MIDI keyboard again, like unplugging and plugging it in. For the case that a keyboard (for example the Akai MPK mini after starting the PC) is listed but plays nothing while it works in other programs.
- The app also does this once by itself a few seconds after the start.

## 1.0.102

### Fixed

- **MIDI keyboard after a restart:** the keyboard (for example the Akai MPK mini) sometimes only worked again after unplugging and plugging it in once. Windows lets only one program use a MIDI input, and right after a restart the old process could still hold it. The app now opens the keyboard on purpose, tries again for about 30 seconds if it is busy, and lets go of it when it closes.

## 1.0.101

### Changed

- **Hardware display and status bar:** the bars in the left menu and the processor / graphics card in the bottom bar now have exactly the yellow of the main button (Create), in the Hardware rack look too. Before they were a darker orange.

## 1.0.100

### Changed

- **Mastering:** every unit of the chain (stereo, saturation, dynamic EQ, VST) now takes the whole width, one under the other, in every window width. On a wide window the small units used to sit two side by side, which looked like duplicated units.

## 1.0.99

### New

- **Settings → Help** (after Updates): opens the manual, the project wiki on GitHub, in your browser, with direct links to the most important pages (Studio, Piano Roll, Create Music, Settings, Installation, Keyboard Shortcuts, Feedback).

## 1.0.98

### Fixed

- **Create, Remix on a small graphics card:** while the music model runs on the processor (long source song), the progress line no longer looks frozen. It now shows the running time and says that the first step of a long song takes a long time; the time estimate appears as soon as the first step is done.

## 1.0.97

### Changed

- **Create, Remix:** a long source song is no longer cut into parts (1.0.96). The remix is always **one track in one piece**: if the song does not fit the graphics memory, the music model runs on the processor and the main memory instead (much slower, up to hours for a long song, but one continuous result). Cards that can hold the song work as before.

## 1.0.96

### Changed

- **Create, Remix:** a long source song no longer stops with "takes songs up to 90 s". On a card that cannot hold the whole song, the song is cut into parts (about 90 to 120 seconds each on 4–8 GB cards), every part is remixed and the parts are joined with a short crossfade. It takes longer (a 7-minute song is about 6 parts); the lyrics are spread over the parts by their sections. Part by part the progress shows "remix part 2 of 6".

## 1.0.95

### Changed

- **Create, Remix (source track):** a remix now works on graphics cards with less than 8 GB of memory too (it was blocked before). It takes longer, and the source song may be up to about 90 seconds (4–6 GB) or 120 seconds (6–8 GB) long: cut a longer song first in the Studio or Mastering. Bigger cards are as before.

## 1.0.94

### Changed

- **Calmer colours for the hardware display:** the bars in the left menu (GPU, VRAM, RAM, CPU) and the processor and graphics card in the bottom bar use the one accent colour of the app again, without brand colours (NVIDIA green, AMD red, Intel blue) and without glowing. The load is shown in the left menu.

## 1.0.93

### Fixed

- **Studio, MIDI notes:** Delete on a selected note removed the whole MIDI track when the note had just been drawn. It now removes only the selected notes.
- **Studio, Quantize:** the button said "Select a clip first." although notes were selected. It now quantizes the selected notes (or the whole clip of the selected track).
- **AI Instruments:** the outer margin and the gaps between the rack panels are now as small as on the other pages.

## 1.0.92

### Added

- **Studio, automation lanes:** right-click in an automation lane (volume, pan, send, effect or plugin parameter, on audio and MIDI tracks) and choose **Learn a MIDI knob for this lane…**, then move a knob or fader on your MIDI device (for example the Akai MPK mini). The control then drives exactly this parameter.
- **MIDI keyboard octave:** the piano roll toolbar has **◀ Oct ▶** to shift the notes of your MIDI keyboard up or down by octaves (for small keyboards that do not reach the octave you need). In Settings → MIDI the functions **Keyboard octave down / up** can be learned on buttons of the device too.

## 1.0.91

### Added

- **Studio, MIDI (piano roll in the Studio):** the **Quantize** button is now there too, right next to Draw, Select and Erase. Select notes (or none for the whole clip) and press it (or Ctrl+U); ⚙ opens the settings.

## 1.0.90

### Added

- **Studio, MIDI map (Ctrl+M):** with an automation lane open on the selected track, press **Ctrl+M** and move a knob or fader on any MIDI device (for example the Akai MPK mini): that control now drives exactly the parameter of the lane (volume, pan, a send, an effect or plugin setting). The lane shows "MIDI: move a knob…" while it waits. The link is kept in the device mapping like any learned control.
- **Settings → MIDI, Learn:** transport buttons that are neither a note nor a knob (for example the Record button of the Akai MPK mini IV) are now found. MIDI Machine Control (Record, Play, Stop, Pause, Fast forward, Rewind), MIDI Start / Continue / Stop and program changes can be learned like any other control.
- **Settings → MIDI, Learn:** new functions **Show / hide automation** (automation lanes of the selected track) and **Selected track: record arm**.

### Changed

- **AI Instruments:** the spaces between the panels are as small as on the other pages.

## 1.0.89

### Changed

- **Studio, automation:** every automation lane now has a visible **FX** menu next to its value menu. Pick an effect or plugin on the track there, then choose the parameter to automate (before this, it was hidden at the bottom of the value menu).

### Fixed

- **Studio, MIDI drawing:** a drawn note is now placed at the spot where the mouse button went down, even if the layout moved a little before it was released, so it no longer lands in the cell below.

## 1.0.88

### Fixed

- **Studio, MIDI notes:** selecting a drawn note and pressing Delete removed the whole MIDI track instead of the note. Delete now removes only the selected notes (also in the Piano Roll page); the clip and the track stay. Ctrl+Z still brings back what you delete.

## 1.0.87

### Changed

- **Narrow margins on every page:** Library, Vocal Editor, AI Instruments, Mixer, Stem Splitter and Mastering now have the same close panels as Create (a few pixels instead of 14 to 20), so there is more room for the content (#264).

### Fixed

- **Status bar:** the colours for the processor and the graphics card were missing in 1.0.84 to 1.0.86 (they were built into a part that is not shown). Now the bottom bar shows "Intel i7-12700 · CPU" and "NVIDIA T400 4GB · GPU" in the brand colours: Intel blue, **AMD red** (processor and graphics card), NVIDIA green. Dull when idle, bright and bold when working.

## 1.0.86

### Changed

- **Create:** the panels now sit close together (3 px gap, 3 px at the outer edge) like in the design Skorpionus showed in #264: much more room for the song, lyrics and parameters.

## 1.0.85

### Changed

- **Create:** the dark margins around the panels are half as wide (outer edge and the gap between the panels), so there is more room for the content (#264).

## 1.0.84

### New

- **Status bar (bottom right):** the graphics card and the processor are shown by name in their brand colour, for example "NVIDIA T400 4GB · GPU" and "Intel i7-12700 · CPU": NVIDIA green, Intel blue, **AMD red** (processor and graphics card). Dull while the part is idle, bright and bold when it works. Idea by Skorpionus (#264).

## 1.0.83

### Fixed

- **Create right after the start:** when the AI backend was still starting (for example the first start after an update), Create showed "The AI backend is offline" and kept showing it until you left the page and came back. It now asks again every 3 seconds and switches to normal by itself as soon as the backend answers.

## 1.0.82

### Changed

- **Create, several takes:** when more than one song is made (Songs × Versions × Queue), a number stands at the end of each name: "Deep house 1", "Deep house 2", ... The number is also in the name of the Studio track and in the Library. A single song keeps its name without a number.

## 1.0.81

### New

- **Computer display in the left menu:** the graphics card (GPU and VRAM) and the processor (CPU) bars now use their brand colour: NVIDIA green, AMD red, Intel blue. They are dull while the part is idle and light up when it works (music, stem splitting, ...). Near the limit the bar still turns to the warning colours. Idea and first version by Skorpionus (#264).

## 1.0.80

### Fixed

- **Create → Parameters (Seed):** with a long label such as the Russian "Фиксированный", the seed number box was pushed out of the panel and hidden behind its edge. The row now wraps, so the number is always visible (#264).

## 1.0.79

### Fixed

- **Create → style box:** a long style text no longer gets its last line cut off: the box grows with the text (up to about 8 lines). It does not shrink by itself, so a height you pulled with the corner handle stays. The normal size is unchanged (#264).

## 1.0.78

### Fixed

- **Progress of ACE-Step (fast):** while the music model works, the progress line now shows a real percentage and the time left (it showed only "Working…" before). The step counter of the engine ("Step 3/8") is read for it. Thanks for the idea (#311).

## 1.0.77

### Fixed

- **Python is set up by the app (Windows):** installing *AI Instruments* on a PC whose Python is 3.12 or newer no longer stops with "needs Python 3.10 or 3.11": the app sets up its own Python 3.11 (about 25 MB from python.org, only once) like for the other engines.
- **Clearer message without internet:** if the download of Python fails, the message now says what it is for, how big it is and that a Python 3.10 to 3.12 installed by hand is found too.

## 1.0.76

### Fixed

- **AI chat input:** the input field at the bottom right is twice as high now, so the whole hint text can be read in every language (#264).

## 1.0.75

### Changed

- **Window size:** the app opens with the size and place it had when you closed it (and maximised again if it was maximised). The very first start after installing opens maximised. Thanks to Skorpionus for the idea (#264).

### Fixed

- **Install of ACE-Step (fast):** the installer said "No engine program was found yet" because it only looked at the newest 40 releases and the engine program sits on an older one. It now searches the whole list of releases (#306).

## 1.0.74

### Changed

- **Settings → MCP (new):** all MCP options in one place: status and address of the MCP server with a Copy button, the ready command for Claude Code, the entry for other MCP clients, the list of tools and safety notes. The address is no longer shown at the bottom right of the status bar.
- **Status bar:** the **Feedback** button is wider (the Russian text was cut off) and, like the "AI backend offline - open Settings" link, uses the accent colour that the MCP link had.

## 1.0.73

### New

- **Settings → About:** next to *Donate with PayPal* there is now a **Buy me a coffee** button (Buy Me a Coffee page of the project).

## 1.0.72

### Changed

- **Settings → Appearance:** the *Swiss* look is removed (Dark, Light and Hardware rack remain). Whoever had Swiss selected gets Dark.
- **Settings → Shortcuts:** the key layout is now called *Ableton Live* (not "Ableton Live 12"); the keys are the same.

## 1.0.71

### Changed

- **Create → Takes:** Songs, Versions and Queue are now three number fields on one line (type the number directly) instead of steppers with plus and minus buttons that did not fit in a narrow window.

## 1.0.70

### Fixed

- **"The AI backend is offline" when opening Create right after the start** (reported with 1.0.68). The cleanup of duplicate files in the temp folder, done at every start, ran before the server was ready and could keep the app waiting for a long time when the temp folder held many large files. It now runs in the background after the server is ready.

## 1.0.69

### Fixed

- **Remix with a model that cannot do it (MusicGen, AudioLDM ...)** started anyway through the big Create button at the bottom, ignored your song and made noise from the style text alone. In the Remix tab that button is now locked for such models (and for graphics cards that are too small, and while no song is chosen); the page tells you to switch to an ACE-Step model.

## 1.0.68

### Fixed

- **Create → parameters:** with a narrow window the "+" of the Queue stepper (Takes row) was cut off; the steppers now wrap into a second line. A stray horizontal scroll bar at the bottom of the parameter panel is gone.

## 1.0.67

### Changed

- **Remix is for large ACE-Step models and graphics cards with enough memory.** A remix keeps the whole source song in the graphics memory, so it needs a card with at least 8 GB with the fast Turbo models (about 150 s of source song at 8-12 GB, 240 s at 16 GB, up to 10 minutes at 24 GB). On smaller cards the button is switched off with an explanation, and a song that is too long for the card is refused with a clear message.
- The long-song splitting of 1.0.64-1.0.66 is removed again: pieces made on their own changed tempo and style at every join and did not sound like a remix.
- Remix says **"Not tested yet"** on its page and asks for feedback (text is best).

## 1.0.66

### Fixed

- **Long remixes had dips in the volume and changes of tempo and style every minute or so** (a long song is remixed in pieces on small graphics cards). Now all pieces are told the tempo and key measured from the original, the pieces share 10 seconds and the join is made in the middle of that part (the engine fades the end of every piece, which caused the dips), with a short cross-fade.
- Known limit: every piece is made on its own, so the style can still drift a little between pieces on a very small card. More graphics memory means longer pieces and fewer joins.

## 1.0.65

### Fixed

- **Remix with the fast Turbo models showed no progress bar and no time left.** The engine reports no steps, so the bar now follows the pieces of the song that are done (a long song is remixed in pieces) and, inside a piece, the elapsed time; the "about … left" estimate appears after the first piece.

## 1.0.64

### Fixed

- **Remix ran out of graphics memory on small cards** (reported with an XL Turbo remix of an 8-minute song on a 4 GB card: "Device memory allocation failed"). The source song is part of the music model's working memory, so a long song needs a lot of it. The fast Turbo engine now remixes a long song **in pieces** that fit the card (about 30 s on a 4 GB card, 60 s on 6 GB, 90 s on 8 GB, up to 10 minutes at once on 24 GB), blends the pieces with a short cross-fade and gives you the **whole song**. If memory still runs out, the next try automatically uses smaller pieces. Songs longer than 10 minutes work too with the fast Turbo models.
- A remix on a small card takes longer, because every piece is made one after another.

## 1.0.63

### New

- **Create → ⇄ Remix now works with every ACE-Step model**: ACE-Step 1.5 Turbo and the fast Turbo models (ACE-Step 1.5 Turbo / XL Turbo, fast, AMD / Intel / NVIDIA) as well as ACE-Step v1. Before, only v1 (which needs an NVIDIA card) could work from a source song; the other models ignored it. The page offers to switch to a model that can do it.
- The slider *How close to the original* now steers the engine's cover modes: *free* uses the loose cover mode, *close* uses the "no FSQ" mode that stays near the original melody and structure (fast Turbo models); with ACE-Step 1.5 it sets how many steps see the source.
- **Instrumental remix** tick box and a lyrics field in the Remix page (the voice is sung again from the lyrics).
- A remix is as long as the song it comes from (up to 10 minutes).
- Not tested on real hardware yet (written from the engines' documentation): please report what you hear.

## 1.0.62

### New

- **Create → ⇄ Remix** (new tab right of Loops): a step-by-step page that makes another version of a song. 1 What do you want, 2 choose the song, 3 choose the style and how close to the original, 4 make the remix. The finished remix appears in the takes list with the buttons for the Studio, Mastering and the Library.
- For now the remix uses the ACE-Step cover mode, which only the model **ACE-Step v1 (3.5B)** supports (an NVIDIA graphics card is recommended); with any other model the page says so and offers to switch. *Mashup of two songs* and *Same notes, new instruments* are shown as "soon" and follow in the next versions.

## 1.0.61

### Fixed

- **Create: ACE-Step v1 is greyed out and marked "not installed" when it is not installed**, like MusicGen, AudioLDM 2 and MusicLDM since 1.0.60 (reported by a user: engines that are not installed looked selectable and the header said "Engine ready").

## 1.0.60

### Fixed

- **Create: engines that are not installed no longer look usable.** MusicGen, AudioLDM 2 and MusicLDM were listed as "runs well" or "slow here" even when their packages were missing. They now say "not installed" and cannot be picked until you install them in Settings → AI Engines → Light music generators (reported by a user).

## 1.0.59

### Fixed

- **Cleaning up duplicate work files is now certain:** a leftover copy in the temp folder is deleted only when its content is identical to a file in your library (checked with a SHA-256 checksum, not just the size). Before, the same file size was enough.

## 1.0.58

### New

- **"AI" instead of "KI" / "ИИ"** in the German and Russian interface (a user's suggestion), e.g. "AI-Engines".

### Fixed

- **Duplicate work files are cleaned up.** At start the app deletes leftover copies in the Windows temp folder (`ams_music`, stems, remixes) that are older than a day and are the same size as a file in your library. Files that are not in the library are never touched.

## 1.0.57

### New

- **Stems: Space starts and stops playback** in the stem mixer.
- The sidebar entry and the page title are now simply **Stems** (a user's suggestion).

### Fixed

- **Settings → AI Engines: "Light music generators" no longer show as installed when they are not.** The check needed only one common package; now all packages of the group must be there.

## 1.0.56

### Fixed

- **Stem Splitter: Lead and Backing lie in the same folder as the other stems** (drums, bass, instrumental). Before, they were left in a separate folder, so the stems of one song were spread over two places (reported by a user).

## 1.0.55

### New

- **Your own SoundFonts.** Settings → Audio → Sound packs → **Add your own SoundFont…** takes a `.sf2` or `.sf3` file (for example Timbres Of Heaven, GM/GS/XG sets) and copies it into the app. Its instruments play first on MIDI tracks, in the song generator and in the band; **Delete** removes it again. Files up to 1.2 GB (idea from a user).

## 1.0.54

### Fixed

- **Stem Splitter: Lead + Backing gave the wrong result.** The second step took its own output for the lead voice and left the backing voices out; now **Lead** is the main voice and **Backing** the backing voices.
- The **▶ button** of a stem lane is centred in its circle (drawn icon instead of a text character).

## 1.0.53

### New

- **Stem Splitter: Lead + Backing.** A new button next to the stems splits the vocals further into the lead voice and the backing voices (two lanes instead of Vocals). It uses the "Fast vocal separation" engine and a small extra model that is downloaded the first time (idea from a user).

## 1.0.52

### New

- **Create: a [Instrumental Break] button** between [Bridge] and [Outro] under the lyrics (idea from a user).

## 1.0.51

### New

- **Linux: the AppImage updates itself like the Windows version.** Every release now carries `latest-linux.yml`; the app (started as AppImage) checks at start and once a day, and Settings → Check for updates works the same way.

## 1.0.50

### Changed

- **Create: the GPU / VRAM / CPU / RAM cards are gone from the progress panel.** The load is shown only in the small hardware display at the bottom of the left menu (and in Settings → Hardware).

## 1.0.49

### New

- **Mastering: the 7-filter equalizer is now played directly on its curve.** The seven filters (low cut, low shelf, three bells, high shelf, high cut) are coloured points on the curve, drawn over the live spectrum; the rotary knobs are gone. Drag a point for frequency and gain, turn the mouse wheel on a bell for its width (Q), double-click a point to reset it, and click the line to take a free bell to that frequency (a ghost point shows where it would land). A small readout next to the point shows its exact values.

## 1.0.48

### Fixed

- **Mastering: opening a very long song is several times faster again.** The song is cut into stretches of about 90 seconds, and several worker threads measure them at the same time (up to 8, depending on your processor); the results are put together in order, so the values are the same as before. On a processor with many cores a 2 hour song is measured in well under a minute instead of minutes.

## 1.0.47

### New

- **Hardware display in the left menu** (wish from #264): at the bottom of the menu, above *Settings*, a small display shows the name of your graphics card and the live load of GPU, VRAM, RAM and CPU as thin bars (green to red). It replaces the cards on the *Cloud Rendering* page; the cards stay in the progress panel of *Create music* and in *Settings → Hardware*.

## 1.0.46

### Fixed

- **Mastering: opening a very long song was far too slow** (a 2.7 GB WAV needed about 12 minutes). The measurement of the integrated loudness went through every earlier block again for each new 100 ms, so the time grew with the square of the song length. It is now recomputed every 5 seconds and exactly once at the end (same result), and the true-peak filter got cheaper. A 40 minute song is measured in about 12 seconds on a normal PC (before about 90 seconds, and much worse for longer songs); the progress bar of a 2 hour song now moves steadily.

## 1.0.45

### Fixed

- **Create: "ACE-Step is not installed: results are silent placeholders" with ACE-Step 1.5 selected** (#170). The engine check behind that banner is about ACE-Step v1 only, but it was shown for every engine, so with ACE-Step 1.5 (or MusicGen) selected and installed the page still claimed nothing was installed. Every engine now shows its own state; if an engine is really missing, the banner says which one and where to install it.

## 1.0.44

### New

- **Mastering: songs of any length, like Audacity or WaveLab.** A WAV that is too big for the memory (about 2 hours 10 minutes and more at 48 kHz, for example a 3.4 hour DJ set) is no longer loaded into the memory at all. It stays on the disk: opening reads it once with a progress bar (the waveform and the loudness of the whole song are measured in that pass), playing streams it piece by piece through the chain, the waveform loads a finer picture when you zoom in, and the **export** masters the song 5 minutes at a time and writes the chosen formats with ffmpeg from the file (also files above 4 GB). Memory use stays small however long the song is. For such songs the "after" values and the assistant look at 8 pieces of one minute spread over the song, and cutting / editing is not available (the whole song is still exported).
- Songs below that size work as before, with all edit functions.

## 1.0.43

### Fixed

- **Mastering: songs of 2 to 3 hours and longer.** A big WAV was first read into separate arrays and then copied into the audio buffer, which needed twice the memory (a 3.4 hour song: over 9 GB) and failed with "too long to open in one piece". It is now read straight into the audio buffer, so such songs open on a PC with enough free memory, and if not, the message says how much memory the song needs.

## 1.0.42

### Fixed

- **Mastering: very big files.** A 1.96 GB WAV failed with "Array buffer allocation failed", and a 1.26 GB one took minutes and then showed an empty page (or froze the app). WAV files from 64 MB up are now read in pieces with a **progress bar**; the song is no longer copied several times in memory; and for songs longer than 20 minutes the loudness and tone measurements use 8 pieces spread over the song instead of the whole file (listening, editing and export still use the whole song). Other formats show a moving bar while they are decoded.

### New

- **Settings → Hardware** now shows the live GPU / VRAM / CPU / RAM cards at the top.

## 1.0.41

### New

- **Live hardware display.** Four cards show what your computer is doing right now: graphics card (GPU), its memory (VRAM), processor (CPU) and memory (RAM), each with a load bar that goes from green through yellow and orange to red. They sit in the progress panel of *Create music* while a song is made, and on the *Cloud Rendering* page. NVIDIA cards are read through the driver, AMD and Intel cards through Windows; if the PC cannot tell, the value shows a dash.

## 1.0.40

### Fixed

- **Installing only "ACE-Step fast" left Create showing every engine as not installed** (reported in #264). The fast engine needs no Python, but the AI backend that lists and starts the engines does, and the installer skipped setting up its Python environment when the fast engine was the only thing ticked. The environment is now set up first when it is missing, so the fast engine is active right after the install, without installing ACE-Step v1.
- **New installs and repairs no longer fail with the newest FastAPI.** FastAPI 0.165.1 and opentelemetry-api 1.46 do not work together (every request to the backend failed with a TypeError); the backend packages are now pinned to a combination that works. If you installed the engines in the last days and the backend does not answer, press *Setup assistant* → repair once.
- With the backend running, Create starts with the installed fast engine automatically (first visit, until you pick an engine yourself).

## 1.0.39

### New

- **Create: the genre chips under the style field always include techno, rock, pop, edm, soul, jazz, metal, country and latin** (they wrap onto a second line), followed by three changing ones; the arrow button shows other changing ones.
- **Fast ACE-Step: the planning step can be switched off in Create** (Parameters → Let the model think). Off: faster, and the music model works from your style text alone (with the genre features). If the planned songs miss the style (no beat), try it. It is on by default.

## 1.0.38

### New

- **Fast ACE-Step: the Steps slider works.** The Turbo models are made for 8 steps (the default), but you can now try 8 to 50 steps in Create, for example 32, which takes about four times as long for the music itself (on a card that makes 8 steps in 30 seconds, about 2 minutes). Other engines are unchanged.

## 1.0.37

### Fixed

- **Fast ACE-Step: no more invented vocals in instrumental styles.** When no lyrics were written and "Instrumental" was not ticked, the planning step invented lyrics (the log showed "[robotic voice] Bass" repeated for a techno prompt), and the music model sang them as babble. Now a song for the fast engine is made instrumental by itself when the style says so ("instrumental", "no vocals", "ohne Gesang" and the same in other languages) or names a genre that is normally made without singing (techno, acid, rave, trance, dubstep, drum and bass, ambient, synthwave, lo-fi) and does not ask for a voice. Write lyrics or ask for vocals, and nothing changes.

## 1.0.36

### New

- **More genre chips in Create:** rock, pop, edm, soul, jazz, metal, country and latin join the style suggestions under the prompt field. With the fast ACE-Step engine each of these genres (and edm, soul, jazz, country, latin, rock, pop) now also adds its typical features to your style text.

### Fixed

- **Fast ACE-Step: techno sounds more like techno and less like tech house.** The added features now ask for a dark warehouse techno with a pounding distorted kick, rumbling sub bass, metallic industrial percussion and a minimal, repetitive, hard sound.

## 1.0.35

### Fixed

- **Fast ACE-Step: on old graphics cards the planning step now runs on the processor.** Cards without fast 16-bit maths (the engine log says `fp16: 0`, for example the Radeon R9 290) calculate the language model wrongly: it writes the right number of audio codes, but they carry no meaning, and the music model turns them into babble. The app now recognises such a card, plans the song on the processor (about a minute longer, correct result) and remembers it for this PC. The music model itself still runs on the card. The log now also shows a line `plan: ...` with the codes, tempo and style text that went to the music model.

## 1.0.34

### Fixed

- **Fast ACE-Step: techno now asks for a prominent bass.** After 1.0.33 the tracks sounded like techno, but the bassline was missing. The genre features for techno, acid and the other dance styles now name a heavy rolling bassline with deep sub bass and a prominent TB-303 acid bass, early in the list where the model weighs them most.

## 1.0.33

### Fixed

- **Fast ACE-Step: flash attention is switched off automatically on graphics cards that calculate it wrongly.** Older cards (for example a Radeon R9 290, which has no 16-bit float support in Vulkan) can get wrong numbers from the "flash attention" shortcut, so the planning step wrote nonsense and the song did not sound like the style. When the planning result is unusable, the app now restarts the engine with flash attention off and tries again; if that works, it remembers it for this PC (no setting needed). The chain is now: graphics card, graphics card without flash attention, processor, no planning step.

## 1.0.32

### Fixed

- **Fast ACE-Step: a planning step that stops too early no longer makes a 4-second clip.** On a Radeon R9 290 the language model wrote nonsense and then only **21 audio codes** (about 4 seconds) instead of about 325 for a 65-second song; the music model follows the codes, so the track was a clip of 4 seconds. The app now checks that the codes fit the length. If they do not, the planning step is done on the processor, and if that gives nothing usable either, the song is made without the planning step at full length (with the genre features of 1.0.31).

## 1.0.31

### New

- **Fast ACE-Step: the typical features of a genre are added to your style.** The music model understands a long list of descriptive tags far better than one short line: "techno" alone often came out as synth-pop. Now, when your style text names a genre (techno, rave, acid, house, trance, drum and bass, dubstep, synthwave, hip hop, lo-fi, ambient, metal), the app adds its typical features (for techno: driving four-on-the-floor kick, punchy 909 drums, offbeat hi-hats, rolling analog bassline, hypnotic synth sequences, dark club atmosphere). It does not depend on the planning step, so it also works on graphics cards whose language model writes nonsense. A tag that is already in your text is not added twice; a style without a known genre stays as it is.

## 1.0.30

### Fixed

- **Fast ACE-Step: the planning step falls back to the processor.** On some older graphics cards the language model calculates wrongly and writes nonsense ("다가op shapeaoke …") with no audio codes; the song then comes out as plain synth-pop. Now, when the graphics card gives no usable planning result, the planning step is done once on the processor (a second program started for this step, slower, but without these errors) and the music model still runs on the graphics card. The next songs go straight to the processor for the planning. A note says what happened.
- **A LoRA no longer ends the engine.** The Vulkan engine cannot merge a LoRA into the 4-bit model yet (`Missing CPY op for types: q4_K f32`) and stopped with "the engine program does not answer". The engine is now started again and the song is made without the LoRA, with a note.

## 1.0.29

### Fixed

- **Fast ACE-Step: techno is more techno.** Two things pulled the style away from what you typed. (1) The planning step (the small language model) rewrote your style text and passed its own version on to the music model; now it keeps the text exactly as typed. A tempo written in the text ("132 bpm") is read as the tempo. (2) For instrumentals the app put `no vocals, no singing, no voice, no choir` in front of your style, which pushed the genre aside; the fast models now get your style first and just `instrumental` at the end (they get "[Instrumental]" as the lyrics anyway).

## 1.0.28

### New

- **Mastering: every module is a hardware unit, all of them fold up, small ones sit side by side.** *Stereo / mono bass*, *Saturation / exciter*, *Dynamic EQ* (and the VST slots) now have the same hardware look as the equalizer, compressor and Master: backlit knobs, rack ears. The small units take only half the width, so two of them sit in a row (for example Stereo and Saturation). Every unit minimizes with a click on its title or arrow; folded up, its title bar still shows what is set (for example "−18 dB · 2:1"). Modules that are switched off start folded up. The tiles of 1.0.26 are gone: the chain simply shows all units in its order.

## 1.0.27

### New

- **Mastering: the hardware units fold up.** Like the modules before, the equalizer, the compressor, the multiband compressor and the Master unit can be **minimized**: a click on the title or the arrow (▾ / ▸) folds a unit up to its title bar, another click opens it again. A click on a module's tile folds its unit too. The other modules (stereo, dynamic EQ, saturation, VST) fold up the same way.

## 1.0.26

### New

- **Mastering: new look and a 12-band equalizer.** The equalizer is now a **12-band graphic equalizer**: twelve vertical faders from 30 Hz to 18 kHz, each with a light ladder that is **green near zero, yellow further out and red at the maximum**. Above the faders the **curve can be shaped with the mouse** (drag a point or any place on the line; the faders follow and the other way round, Shift moves a single band, a double-click resets a band), over the live spectrum of the song. Starting curves: Flat, Warm, Bright, Techno, Vocal. The mastering assistant and the album tone matching work on the new equalizer as well. Songs and presets made with the older 7-filter equalizer open as before.
- **Compressor, multiband compressor and Master as hardware units.** Big **backlit knobs** with a scale and a glowing ring, a plain-language hint under every knob, rack ears and, in the middle, the **analog needle display** that swings with the gain reduction. The compressor has the starting points Glue / Punch / Gentle / Loud. The multiband compressor shows its three bands in their own colours with a light for the reduction and the two split frequencies as handles you drag. The **Master** unit holds Louder, Ceiling and Release of the limiter, a level display (short-term loudness, true peak, limiter reduction) and the loudness goal with *Reach … LUFS*. The colours follow the look you have chosen for the app.
- The chain is shown as the equalizer on top and **tiles** for the other modules: a click on a tile opens that module's unit.

## 1.0.25

### Changed

- **Fast ACE-Step now plans the song first, with the small language model.** Songs made by the music model alone (1.0.21 to 1.0.24) were blurry and missed the style: a request for techno came out as synth-pop. The fast models now let a small language model (0.6B, about 0.7 GB) plan the song first, as ACE-Step Studio does, and hand the music model the audio codes. The bigger 1.7B model was replaced because it wrote nonsense on an older Radeon. **After the update: Settings → AI Engines, tick *ACE-Step fast* and press *Install selected* once more** (only the small model is downloaded). Until then the planning step is skipped with a note. In Create, *Let the model think* shows as always on for the fast models.
- The *advanced* field with extra switches (1.0.23) is removed from the Settings again.

## 1.0.24

### Changed

- **Fast ACE-Step: the planning step is now Create's switch "Let the model think".** 1.0.23 had a second checkbox for it in Settings, which was a duplicate: it is removed. With the switch off (the default) only the music model runs, with it on the language model plans the song first (slower; on an older Radeon it wrote nonsense, so try it together with `--no-fa`). The extra switches (Settings → AI Engines → *ACE-Step fast: advanced*) stay.

## 1.0.23

### New

- **Fast ACE-Step: advanced switches (Settings → AI Engines → *ACE-Step fast: advanced*).** On some older graphics cards the fast engine finishes but the music sounds wrong (blurry, not the style you asked for), probably because the card calculates the *flash attention* shaders incorrectly. A field *Extra switches* passes switches on to the engine program: type `--no-fa` to turn flash attention off. Also allowed: `--clamp-fp16`, `--no-batch-cfg`, `--keep-loaded` and `--device NAME`. A checkbox turns the *planning step* (a language model writes structure and audio codes before the music model) on again; it is off by default because it was slow and wrote nonsense on an older Radeon. *Save and restart the engine* applies both.

## 1.0.22

### Fixed

- **Fast ACE-Step: "The engine answer had no audio part" on graphics cards with little memory.** The music model finished, but the last step (turning the song into sound) wanted 3.9 GB of graphics memory at once and a 4 GB card could not give it. The engine now works in smaller pieces for that step, sized from the graphics memory of your card (256 frames on 4 GB, 1024 on 12 GB and more), and if memory still runs out it starts again with half the size and tries the song again. A failure now says what happened ("The graphics card ran out of memory while making the song.") instead of an internal message.

## 1.0.21

### Fixed

- **Fast ACE-Step: "list index out of range" after a minute on older graphics cards.** The planning step (a language model that writes lyrics, structure and audio codes) wrote nonsense on a Radeon R9 290, took more than a minute and gave no audio codes, so the song failed. The fast engine now skips that step: the music model makes the song directly from the style and lyrics you typed in Create, which is also much faster. If the planning step is switched on by hand (`AMS_ACECPP_LM=1`) and answers without codes, the typed text is used and a note says so.

## 1.0.20

### New

- **Fast ACE-Step for AMD, Intel and NVIDIA graphics cards (Settings → AI Engines → *ACE-Step fast*).** ACE-Step 1.5 as a small program (acestep.cpp, MIT) instead of PyTorch, run through Vulkan: a 60 s song in well under a minute on a graphics card of any make, also old ones (tested on a Radeon R9 290). It adds two models to Create: **ACE-Step 1.5 XL Turbo, fast** (the larger 4B model in 4 bit, the best choice) and **ACE-Step 1.5 Turbo, fast** (the lighter 2B model). Both sing your lyrics, make instrumentals and take LoRA (plain LoRA folders; XL LoRAs for the XL model). It is about 7 GB (program and models in 4 bit, downloaded into the models folder), needs no Python, and once it is installed it is the model Create starts with. Windows only for now.
- **A lost graphics card no longer loses the song.** Older cards sometimes drop out in the middle of a song ("device lost"). The engine is started again and the song is tried again (up to three tries); finished versions are kept and a note says what happened.

## 1.0.19

### New

- **Engines folder (Settings → AI Engines).** The AI engines (each 1 to 3 GB) were always installed on the system drive, even when the app and the models folder were on another drive, and the setup helper then said there was no space on C. You can now choose where the engines are installed, and the free-space check looks at that drive. Nothing moves by itself: without a choice the engines stay where they are, and engines that are already installed stay in their old folder (after a change you install them again in the new one). *Default* switches back. Thanks to the user who reported it (#199).

## 1.0.18

### New

- **Linux groundwork by Andrei Velikoredchanin (UncleAndy).** The AI engines, the plugin search and the plugin host now know the platform they run on: plugin folders (Settings → Plugins) follow the system, the plugin host reads Windows and Linux plugin files, free instruments are fetched for the right system, and closing the app ends the whole backend process group. On Windows nothing changes for you except the fixes below. The release also gets a Linux AppImage.
- **DiffRhythm checks your graphics card first.** Without a supported NVIDIA card it now says so with a clear message instead of failing in the middle of a run. The hint for the missing eSpeak NG is written per system.

### Fixed

- The DiffRhythm eSpeak hint crashed with an internal error instead of showing the message.
- Installer fixes for the fast vocal separation, Seed-VC and AI Instruments (Python 3.12 as the default, 3.11 still works).

## 1.0.17

### New

- **New genre *Acid / Rave* in the song generator (AI Instruments → Composer).** One click makes a whole acid / rave track as MIDI at 132 BPM in a minor key: **909 drums** from the start (four on the floor, offbeat hats, claps), an **acid bass line**, **rave stabs** and a **rave lead**. It plays with the built-in sounds, so you do not have to install anything. *Take* makes another version.
- **Acid bass line (Bass player: *Acid*, 303 sequence).** One bar of sixteenth steps with rests, root, octave, minor third, fifth and minor seventh, **accents** (loud notes) and **slides** (a note held into the next one). The bar comes back for the whole song, transposed by the chord, because the repetition is what makes acid hypnotic. It stays exactly on the grid (no humanizing).
- **Two new built-in sounds (Channel → Instrument):** *Acid bass (303 style)* (a sawtooth through a resonant low-pass whose cutoff jumps with every note and falls back, accent, and a slide that glides from the note before) and *Rave synth (saw stack)* (three detuned sawtooths through a closing low-pass: the stab of the 90s). Both are made in code, so there is no licence to think about. They sound like those circuits, not like their recordings.
- If you want the real thing: the free **JC-303** (Settings → Plugins → Free instruments, since 1.0.16) plays the same MIDI notes; put the acid bass track on it.

## 1.0.16

### New

- **Two drum machines in the Studio: *Drum machine 808* and *Drum machine 909*.** Pick them under *Channel → Instrument* on a MIDI track. They play the General MIDI drum notes (36 kick, 38 snare, 39 clap, 42 / 44 / 46 hi-hats, 37 rim shot, toms, cowbell, claves, crash and ride), so every drum pattern of the app (the Drummer, the song generator, imported MIDI files) plays on them. The 808 has the long, deep kick, the soft snare and the metallic hats; the 909 is shorter and harder, with a punchy kick and a snappy snare. They are made in code (a falling sine, noise bursts, six square waves for the hats), so there are no recordings and no licence to think about. They sound like those machines, not like their recordings.
- **JC-303, a free TB-303 synthesizer, with one click.** *Settings → Plugins → Free instruments → JC-303 (Midilab)* downloads the current Windows release from GitHub (GPL-3, the Open303 engine inside), keeps only the VST3 and finds it in the plugin search. Put it on a MIDI track, write a 16th-note pattern with slides and accents, and you have the acid bass of house and techno. Nothing is bundled in the installer.

## 1.0.15

### Fixed

- **"AI backend offline", no model to choose in Create, every engine "not installed" (versions 1.0.11 to 1.0.14).** The first Linux pull request brought the part of the app that asks what is installed (hardware, Python, engines) in with its calls but without the functions behind them (they arrived with the next pull request). On Windows that part failed when it was asked, so the Settings → AI Engines page and Create saw no engine status and showed the backend as offline although it was running. Fixed by the missing pieces; the python check for AI Instruments is corrected as well (it never found an older Python when the default one was 3.12 or newer).
- **The type check now covers the main program of the app too** (it only covered the screens before, which is why this was not caught). The one remaining message there is fixed as well.

## 1.0.14

### Fixed

- **Create: *Instrumental* now keeps the voices out.** Before, the option only switched the lyrics off, and the models (ACE-Step, DiffRhythm) still added a singer, choirs or vocal chops in some styles (for example rave and techno). Now the prompt says "instrumental, no vocals, no singing, no voice, no choir", and the same words go into the negative prompt for the models that read one. It is a strong hint and not a hard guarantee: if a voice still sneaks in, split it off with the Stem Splitter (*Vocals + Instrumental*).

## 1.0.13

### New

- **Create: a "?" next to every control.** Click it and a short explanation opens (what the setting does, what low and high values mean, when to leave it alone). It is there for the song and lyrics fields, the parameters (model, compute, precision, length, tempo and key, time signature, language, voice, steps, takes, seed) and everything under *Advanced* (LoRA, source track, timbre reference, temperature, CFG scale, Top-P, Top-K, guidance, shift, solver, DCW, retake, output format, fades and more). A click anywhere else, or Esc, closes it. The texts are translated into all eight languages of the app.

## 1.0.12

### Changed

- **Library → Stems shows the date and the time.** A stem set used to show only the date, so two splits of the same song on one day could not be told apart. Now the time stands next to the date, like on the songs.

## 1.0.11

### New

- **Studio: the ruler shows the time.** Next to the bar numbers there are small grey numbers with the time (minutes:seconds), so you can see how far into the song you are. They follow the tempo and tempo changes. When you zoom far out and the bars get narrow, only the bar numbers stay. (The position display in the top bar already switches between bars and minutes:seconds when you click it.)
- **The Stop button can stay where it is.** Right-click it and choose *Stop: back to the start* (as before) or *Stop: stay where it is*. In the second mode the first press stops in place, and a second press goes back to the start. The choice is remembered.

## 1.0.10

### Changed

- **Studio: stems you split in the Studio are now also in Library → Stems.** *Split into stems* (right-click a clip) used to put the stems only on new tracks. Now they are also saved in the Library, in the *Stems* tab (one set per song, with the tempo and the song name), like *Save to library* on the Stem Splitter page. The new tracks play the Library copies, so they stay available after the temporary files are cleaned up.

## 1.0.9

### Fixed

- **Stem splitter: 4 and 6 stems work on graphics cards with more than 8.5 GB again.** On those PCs the Demucs chunk size was set to 15 seconds, but the transformer models (htdemucs) accept about 7.8 seconds at most: the split failed with *shape '[1, 4, -1, 343980]' is invalid*. The chunk size is now limited to what the model accepts. The same fix applies to the voice exchange and the vocal isolation (thanks to the reporter of #194 for the exact analysis).
- **Install: a missing Git is explained.** The older music engine *ACE-Step v1* is fetched with Git. Without it the log now says right away to install *Git for Windows* (and that ACE-Step 1.5 does not need Git), instead of a pip error.
- **Install: ACE-Step 1.5 on a PC with an older Python.** ACE-Step 1.5 needs Python 3.11 or 3.12. A PC that only had Python 3.10 failed with "Install Python 3.12 from python.org". The app now sets up its own Python 3.11 for it, like it does when there is no Python at all. Nothing to do by hand.

## 1.0.8

### New

- **Library: open a song in Create with all its settings.** Every song made in Create music now keeps the settings it was made with (model, steps, length, tempo, key, language, voice, LoRAs, Source Track, format and the advanced values). In the song's details, **Open in Create with all settings** opens Create music with all of them and the song's own seed, ready for one new take: change what you want and render again. A *Settings* line under the song shows the main ones at a glance. Songs made before this version only have the prompt, lyrics and seed (*Use again in Create music* as before).
- **Create: better style prompts and lyrics from the AI assistant.** The sparkle buttons now ask for a complete style prompt in the order that works best with ACE-Step (genre, vocal and delivery, drums, bass, instruments, mood, mix, tempo, "original, no direct imitation of any specific artist or song") and for tighter, easier-to-chant lyrics (rap: rhythmic verses with a sung hook). Real artist names are never used.

## 1.0.7

### Fixed

- **Create: a Source Track now loads on PCs where TorchCodec is missing.** Newer PyTorch versions (2.9 and later) read audio files through TorchCodec, which needs its own DLLs and a shared FFmpeg. On some Windows PCs they are missing and a Source Track failed with *Failed to create AudioDecoder*. The app now reads the file itself (WAV, FLAC, MP3 and OGG directly, other formats through its own FFmpeg). Nothing to install by hand.
- **Create: the Steps slider is greyed out with the Turbo model.** That model always renders with 8 steps, so the slider did nothing there (and showed 40). It now shows 8 and is locked; the slider still works for ACE-Step v1.

### New

- **Create: a hint under Takes** says how many songs will be made ("4 takes will be made: Songs × Versions × Queue.").

## 1.0.6

### Fixed

- **Mastering: turning a knob no longer makes the sound distort for a moment.** The cause: every change in the chain (whichever knob was turned) sent the settings to all processors, and the multiband compressor and the stereo / mono bass processor started their filters from zero each time, which clicked. They now keep their filters and only take the new values. Gains (the *Louder* knob and the master fader, make-up gain, band levels, stereo width and balance, saturation) and the EQ glide to a new value within about 10 ms instead of jumping.
- **Create: the number of songs and versions is easy to find again.** *Takes* now shows three labelled steppers: **Songs**, **Versions** and **Queue** (before they were three numbers without names). *Songs* and *Versions* are also in the Simple mode now.

### New

- **Album mastering: the bar of each song is a fader.** Drag the bar of a song to make it louder or quieter; the song is measured again and gets its own *Louder* setting (two rounds, because of the limiter). Before, the bar only showed the loudness and could not be moved.

## 1.0.5

### Fixed

- **A full disk no longer leaves PyTorch broken.** Installing or repairing PyTorch (Settings → AI Engines → Install selected, or the setup assistant) is a big download: the CUDA build needs about 8 GB free while it is installed. If there is too little room, the app now says so first, with the numbers and what to do (free about 10 GB), and changes nothing. Before, the download stopped with "No space left on device" in the middle and stem splitting stayed broken (GitHub issue #118).

## 1.0.4

### Changed

- **The AI Chat is no longer an item of the left menu.** It is the assistant panel on the right side of every page; if you closed it with the ×, open it again with **✦ AI assistant** in the top bar. The menu is shorter and shows only the pages.

## 1.0.3

### Improved

- **Cleaner problem reports:** the errors in a report now show only the last 7 days (older ones from earlier versions are only counted, not shown), so nobody mistakes an old error for the current problem.
- **Shorter text in the prepared GitHub issue:** the browser gets a compact report (system, engines that are installed or missing, the latest errors, the last 25 lines of the AI backend log without progress bars). The full report is still copied to the clipboard.

## 1.0.2

### New

- **Report a problem on GitHub in two clicks:** *Feedback → Report on GitHub* opens GitHub in your browser with a prepared issue (your description, system details, engine status, the latest errors). The full report is also copied to the clipboard in case the text in the browser is cut. You read it and press Submit; the app sends nothing by itself.
- **Crash report after a crash:** if the app closed unexpectedly or the window stopped working, the next start asks whether to prepare such a report (with "Don't ask again"). Only the installed app does this.
- **Privacy:** your Windows user name is removed from file paths in every report (also in the copied one).

### Cleaned up

- Removed the unfinished VST3 Bridge package from the source code (it never shipped). The VST host in the app is not affected.

## 1.0.1

### Fixed

- **ACE-Step v1: songs failed at the very end with "TorchCodec is required for save_with_torchcodec".** New PyTorch versions (torchaudio 2.9 and newer) save audio through TorchCodec, and ACE-Step v1 saves its songs that way. The app now saves with a fallback that does not need TorchCodec, so the song is kept (GitHub issue #171).
- **Create page starts on a model that is installed:** if ACE-Step v1 is not installed but ACE-Step 1.5 is, the Create page now starts on ACE-Step 1.5 instead of showing "Engine not installed" (GitHub issues #168, #170).

## 1.0.0

The first stable version. Everything in the menu works, except the three items that are still marked *Coming soon* (Karaoke Export, Video Composer, Cloud Rendering).

### What 1.0 brings together

- **A new look for every page since 0.99:** the **Studio** with the Piano Roll right under the tracks, the **Create** page, the **Vocal Editor** (39 built-in voices in five styles), **AI Instruments** on a stage (composer, drummer, bass player, guitarist, orchestra, AI soloist), a new **Mixer** with the mix assistant, the **Stem Splitter** with a lane per stem, **Audio → MIDI** with goal cards and a result table.
- **Recording, plugins and sound:** recording in the Studio (audio and MIDI, count-in, punch, comping), VST3 / VST2 effects and instruments, ASIO output, recorded sound packs for MIDI tracks.
- **Mastering:** a full workspace with an assistant, album mastering, export in eight formats.
- **Easy start:** a setup assistant installs the AI engines with one click, the app updates itself, and it speaks eight languages.

### Fixed

- The Mixer said "1 suggestions"; it now says "1 suggestion" (in every language).

### Documentation

- New screenshots of every page in the final layout, a README that lists everything the app can do, and a rewritten wiki start page with a picture on every page.

## 0.99.15

### New

- **A new Audio → MIDI page**: you first say what should become MIDI (*Whole song*, *Melody*, *Bassline*, *Drum pattern* or *Choose parts*), then press **Convert**. The result is a clean table, one row per part, with the number of notes, a note preview, the instrument, how sure the detection is, ▶ / ■ to listen and a tick for the Studio; above it the tempo, key, length and chords. Quantize and its strength sit next to the button, the rest is under *More options*. Empty page: a big drop area; a new song dragged onto the page replaces the old one.

## 0.99.14

### New

- **A new Stem Splitter**: your song is drawn as a waveform at the top, and after the split every stem gets its own coloured lane under it with its waveform, **M** / **S**, volume, **▶** (hear only this stem) and a **⋯** menu (→ MIDI, → Studio, Mastering, save as file). One white play line runs through all lanes; click or drag anywhere to jump. The page shows the recommended setting (*Balanced · 4 stems*), the split has a progress bar with the time left and a **✕ Cancel** button, and a new song dragged onto the page replaces the old one. Name, tags and saving to the Library are in one row below the lanes.

## 0.99.13

### New

- **A new Mixer** (a page of its own): a card for every track with its name in the track colour, M / S, the fader with the LED meter, pan, a send slider per reverb / delay, the effects and where it goes; the master next to them; on the right the master loudness, the mix assistant and the returns (add, level, mute, remove).
- **Mix assistant**: *✦ Measure my mix* plays every track offline (first minute, without effects and sends), measures each one and the whole mix (LUFS, true peak, how much sits below 140 Hz) and suggests, with a reason and a **Do it** button: lift the vocals, balance bass and drums, lift a track that is far too quiet, spread instruments from the middle, take low end out of the drums, lower the master when there is no headroom. **✦ Balance the whole mix** takes all of them; Ctrl+Z takes them back. Tracks with a suggestion show a ⚠ hint on their card. The loudness of the mix is shown against your target (streaming −14, podcast −16, loud −9, broadcast −23 LUFS).

## 0.99.12

### Fixed

- **AI Instruments, no sound in the preview**: the samples of the sound packs (Band, MuseScore General, orchestra) were not decoded before a preview or an AI render's guide was played, so they were silent. They are decoded first now.
- **AI Instruments, buttons not found**: Preview, The whole band, 3 ideas, Add to the song and AI render are now a bar right under the stage, next to the musician's description; the device is below in the full width.
- **Vocal Editor, Stop**: while singing (or turning singing into MIDI) a **■ Stop** button ends it.

## 0.99.11

### New

- **AI Instruments on a stage**: the musicians (composer, drummer, bass player, guitarist, orchestra, AI soloist) stand on a lit stage; a click opens their desk: who they are and what every control does, their own device, and on the right **▶ Preview** (hear it before it goes into the song), **▶ The whole band**, **✦ 3 ideas** (listen and take one), **+ Add to the song**.
- **AI render for the band**: *Add and AI render (real sound)* adds the part and lets the music AI (ACE-Step) play it as a real-sounding recording on a new audio track (minutes without an NVIDIA card; it goes on when the page is left).
- **Sound pack "Band"**: a recorded drum kit (soft and hard hits, hi-hats that cut each other), electric bass, electric, acoustic and nylon guitar (free: CC0 and MIT). Install it once in Settings → Audio → Sound packs; the drummer, bass player and guitarist then play it instead of the General MIDI sounds.

## 0.99.10

### Changed

- **Vocal Editor, melody**: the notes can be held and dragged: sideways in time (on the grid, Alt: free), up and down in pitch (you hear the new note), at the right edge for the length. A click without dragging opens the syllable to correct it.

### Fixed

- **Vocal Editor, vocals lost when leaving the page**: leaving the Vocal Editor while it sang stopped waiting for the result, so no vocal track arrived. Singing now goes on in the background, the track arrives in the Studio (the Studio says so), and the progress is shown again when the page is opened.
- **Vocal Editor, level in the display**: it showed movement the whole time while the singer worked, the same as while a voice played. Now it shows the real level of the voice you listen to; while the singer works, a calm light runs across it instead.

## 0.99.9

### Changed

- **A new Vocal Editor**: a display at the top shows the chosen voice and style (with a level while a voice plays or sings), the styles and switches next to it; all voices as tiles with filters (female / male, clear / vibrato / powerful); the melody as note blocks with the syllables written right on them (click to correct), the lyrics below, and Sing with its progress on the right. Melody and singer are chosen at the top.

## 0.99.8

### New

- **Piano Roll with the keyboard below**: a switch in the Piano Roll's toolbar turns the view: **Keys left** (as before) or **🎹 Keys below**, the keyboard across the bottom like a real piano with the notes coming down onto the keys (time runs upwards). Drawing, moving, lengthening (top edge), selecting, erasing and recording work the same; playing notes light up on the keys. The choice is remembered; also in the Piano Roll under the Studio.
- Draw, Select and Erase in the Piano Roll are translated.

## 0.99.7

### Changed

- **The Piano Roll in the Studio**: with a MIDI track selected, the detail area under the Studio shows the Piano Roll itself (draw, select, erase, grid, quantize, record, velocity), so notes are edited right there; the track's instrument, colour and effects are on the left. The detail area's height can be dragged at its upper edge.

## 0.99.6

### Fixed

- **Dragging the playhead back**: dragged past the left edge of the Studio (even into the menu) it did not go back; now the view scrolls along in both directions while you drag over the edge, and the playhead lands where the view starts.
- **Changing the tempo while playing**: with synced songs (AUTO SYNC) the new tempo seemed to come only after Stop and Play. Every step of the BPM field (typing, mouse wheel, arrow keys) started stretching the songs again; now the stretch starts once the tempo stays put, and the Studio shows "Adjusting to the new tempo…" until the new tempo plays.

## 0.99.5

### Fixed

- **Waveforms right away**: with a song already in the project, the waveforms in the Studio appeared only after pressing Play (or after a long wait). The audio files are now read as soon as the Studio shows them; until then the clip says so.

## 0.99.4

### Changed

- **A new Studio layout**: one toolbar in groups (+ Track ▾, import, tools, grid, loop / punch / count-in, marker and tempo, zoom, Master FX, export, ⋯ for channel and sync); track headers with a colour strip, large ● M S buttons, a volume fader with its value in dB, a pan knob and a level meter; clips with a title bar in the track colour and their notes or waveform below.
- **Detail area under the Studio**: the selected track (instrument, input, output, colour), its clip (the notes on a small piano-roll grid, or the waveform with gain, tempo, fades and warp) and its effects. It can be folded away.
- **Detailed waveforms at every zoom**: audio clips are drawn from the samples like in Mastering (lowest and highest sample per pixel), no more blocks when zoomed in.

## 0.99.3

### New

- **Drag tracks into Create**: an audio file from the Explorer, or a finished take from the takes list, can be dragged onto *Source track* and *Timbre reference* (Advanced); clicking still opens the file dialog.

## 0.99.2

### Changed

- **Every language complete**: about 540 texts of the newer functions were still English in Spanish, French, Italian, Portuguese and Chinese (360 in Russian); they are translated now. Only names and units stay as they are.
- **Japanese and Korean removed**: only their menu was translated; the app offers the languages that are complete (English, German, French, Spanish, Italian, Portuguese, Russian, Chinese). If one of them was chosen, the app starts in English.

## 0.99.1

### Changed

- **Loops is a mode of its own in Create** (next to Simple and Studio, one of the main functions): loop length 1, 2, 4, 8 or 16 bars, tempo (120 to start with), key, time, and all settings of the Studio mode; instrumental to start with. Simple and Studio make songs.

## 0.99.0

### Changed

- **Create has a new, more professional layout**: the song (title, style, a lyrics editor with line numbers and coloured sections) on the left, a compact parameter column on the right (model, length, tempo and key, voice, singer, loop, steps, takes, seed; the rare settings under *Advanced*), the songs below as **takes** with their waveform (click to play), and a fixed render bar with Create / Stop, the destination and the progress. Explanations moved into tooltips.

## 0.98.9

### New

- **Songs sung by the voices of the Vocal Editor**: Create has a new list "Singer (Vocal Editor)" with the built-in voices (women and men). The music model makes the song with a singer of the same sex, then the vocals are separated from the music and turned into the chosen voice (voice exchange with Seed-VC, GPL-3: words, melody and timing stay as sung) and mixed back at the same level. A few minutes more per song.
- **Voice exchange** in Settings → AI Engines (about 2.4 GB; installs the singer too) and in the setup assistant's package *Everything*.

## 0.98.8

### Fixed

- **Installing the singer failed on Windows** with "Done, but these packages failed: singer" (WinError 1314): a part of it (whisper-base) was stored with symbolic links, which Windows allows only with admin rights or developer mode. It is now stored as plain files. Pressing *Install* again keeps the 2.8 GB singer model; singers installed before keep working without installing again.

## 0.98.7

### Fixed

- **Music generation failed on older NVIDIA cards** (GTX 900 / 1000 / 1600, RTX 20) with "CUBLAS_STATUS_NOT_SUPPORTED (CUDA_R_16BF)" or "GET was unable to find an engine to execute this computation": these cards cannot compute bfloat16, which ACE-Step used on cards with little memory. Older cards now use float32 automatically, and if such an error still comes, the app loads the model again in float32 and renders the song again.

### New

- **Precision** in Create (under the music model, ACE-Step): automatic, bf16 (less memory, RTX 30 and newer) or fp32 (any graphics card).

## 0.98.6

### Fixed

- **Recording failed with "Permission denied by system"**: Windows blocked the microphone for desktop apps. The app now explains it and opens the right Windows settings page (Privacy & security → Microphone), where "Microphone access" and "Let desktop apps access your microphone" are switched on. Without any input device it says so and points to the track's input list.

## 0.98.5

### New

- **Any input device per audio track**: the input list of an audio track (next to its volume) now also offers every input device Windows knows (microphones, line inputs, audio interfaces, USB devices), each with In 1+2, In 1 or In 2. A device chosen there applies to that track only; *Settings → Audio* stays the default.

## 0.98.4

### New

- **Arm a track for recording**: the red **●** in each track header arms the track; recording (● or Ctrl+R) goes to the armed track, audio or MIDI. The armed track has a red frame while recording.
- **You see the recording while it happens**: the take grows on the track as a red clip with the waveform of the input, instead of appearing only when recording stops.
- **Recording input per audio track**: **In 1+2** (stereo), **In 1** or **In 2** (mono). A microphone on one input of a stereo interface is now recorded in the middle instead of on one side.

### Fixed

- **MIDI recording crackled and stuttered**, even with no plugins and a large buffer: every played note restarted the whole playback. Notes played while recording no longer restart it; in a loop they are heard from the next pass on.

## 0.98.3

### Fixed

- **The setup assistant still did not appear after a new installation** when AI Music Studio was installed "for all users": the installer left its mark in the shared program data instead of your own app data. The mark now always goes to your own app data, and the installation also leaves an installation number next to the app, so the app recognises every new installation in any case.
- **Uninstalling with "Yes" did not remove the AI engines and settings** for an installation "for all users": they are now removed from your own app data.

## 0.98.2

### Fixed

- **The setup assistant did not appear after a new installation when old AI engines were still on the PC** (for example after uninstalling an older version, whose uninstaller did not ask yet): every new installation (not an update) now opens the setup assistant on the first start, whatever is on the PC. If the engines are already there, it checks them and repairs what is missing.

## 0.98.1

### Changed

- **Uninstalling asks whether to remove the AI engines, models and settings too**: answer *Yes* and the next installation starts like the very first one, with the setup assistant (nothing to delete by hand). Songs and projects always stay. Updates never ask and never remove anything.

## 0.98.0

Release candidate: the first install is now easy.

### New

- **Setup assistant on the first start**: instead of the welcome window, a setup assistant opens on a PC without the AI engines. It shows what the computer brings along (graphics card, processor, memory, free space, Python), offers three packages (*Recommended*, *Everything*, *Studio only*) with their size, warns before downloading if the drive is too full, and installs the chosen package with one click: each step, the percentage and the time left are shown, *Show details* opens the log, *Cancel* and *Try again* work at any time. Also in Settings → AI Engines → *Setup assistant* (it repairs a broken installation, too).
- **No Python to install by hand**: if the PC has no Python 3.10 to 3.12 (none, or only a newer one such as 3.13), the app sets up its own Python 3.11: the official python.org installer, silently, only for this user, in the app's data folder.
- **ACE-Step 1.5 without Git**: if Git is not installed, the music AI is fetched as a ZIP from GitHub instead.
- NVIDIA graphics cards are used automatically (the CUDA build of PyTorch is chosen by the assistant).

## 0.97.7

### New

- **Album: drag songs in**: drop audio files from the Explorer onto the album view and they are added at its end; drag a song in the list (⋮⋮) to another place to change the order.

### Changed

- **Album view is tidier**: the song tabs, *Open…*, *Example song* and *Recent…* of the single-song view no longer show above the album (the songs are in the album list), and the single song is not loaded in the background while the album view is open (faster, less memory). The album's total length is shown correctly.

## 0.97.6

### Fixed

- **Album player still took about 20 seconds to start**: before the first sound it read every song of the album completely (for the lengths and waveforms), after every start of the app. Now the lengths come from the file headers in a moment, the waveforms are made in the background (paused while the album plays) and kept for the next time, and a song is never read twice at the same time.

## 0.97.5

### Fixed

- **Album player: play and stop took up to 20 seconds**: ■ now stops at once (also while the first piece is still being prepared, which used to start it again), the play button shows a spinner and "Preparing…", the sound starts with a short first piece, and the next song is read in advance so the change of song does not wait.

## 0.97.4

### New

- **Album player redesigned**: a time ruler, every song as a block with its real waveform and title, the playing song highlighted, the pauses as dark gaps (hover one: "hear the transition", click it to play from 8 seconds before the end into the next song), a large time display and the current track. Click anywhere in a song to play from there.
- **Vocal Editor: every voice in every style, to hear at once**: under the styles, *▶ Pop ▶ Rock ▶ Ballad ▶ Soul* play the chosen voice singing the same line in each style (finished recordings, no computing).
- **Mastering: example song**: *♪ Example song* opens an unmastered song (made with ACE-Step 1.5) to try the presets and compare Before / After without a song of your own.

## 0.97.3

### New

- **Album player**: the album appears as one timeline (all songs and pauses). **Click anywhere** to play from there, ⏮ ⏭ jump between songs, and the yellow **⇄** marks (or *Hear the transition* in the list) play each transition from 8 seconds before the end of a song into the next. It plays through each song's chain and starts at once, also with long songs, because it renders just ahead of what is heard.

## 0.97.2

### New

- **Album: hear the whole album in the app**: *▶ Hear the album* plays all songs through their chains with the pauses between them (the next song is prepared while one plays); a click on a song's number plays the album from there.
- **Album: the pause is set right at each transition** (0 to 8 seconds).

### Fixed

- **Album: "Hear the transition" took very long with long songs** (and locked the page meanwhile): only the seconds that are heard are rendered now, so it starts in a moment. Measurements stay when you switch to a song and back.

## 0.97.1

### New

- **Library: prompt and lyrics of a song with one click**: *📝 Prompt & lyrics* shows the prompt (style) and the lyrics a song was made with, each with a *Copy* button, and *Use again in Create music* opens Create music with them filled in, for a new version.

## 0.97.0

### New

- **Album mastering**: the Mastering page has a new **💿 Album** view for an album or EP. Put the songs in order, **measure** them all (loudness before and after, with the target), and **even out the album**: every song is made equally loud (quiet songs like a ballad may stay a little quieter), and its lows and highs are gently brought towards the album's average. Each song keeps its own chain, which can still be changed on its page. **Hear the transitions** with the pause between the songs, and **export the album** at once: numbered files ("01 - Title") with album, artist and track number in the tags, and if wanted the whole album as one file.

## 0.96.6

### New

- **Scissors range is clear now**: while you drag, the range that will be cut shows in yellow over the whole track height (on the grid); after cutting, a bar asks **Delete it** or **Keep it** (Delete also works).
- **Zoomed out all the way, the whole song fits**, with a few bars after its end, also for long songs; the new ⤢ button next to the zoom shows the whole song at once. Bar numbers thin out when zoomed far out.

## 0.96.5

### Fixed

- **Stem splitting failed with "Could not load this library: libtorchaudio.pyd"** (reported on GitHub): a later package could replace PyTorch with another build, so torchaudio no longer fitted. Installing engines now keeps the installed PyTorch, checks at the end that PyTorch and torchaudio load together, and installs them again as a matching pair if not. The error now says how to repair it: Settings → AI Engines → tick "Stem separation (Demucs)" → Install selected.

## 0.96.4

### New

- **Rap examples**: with the style *Rap*, five finished examples (male / female, 90 to 140 BPM, English and German) can be heard with one click before the AI singer works for minutes.

- **Scissors: cut out a range**: with ✂, drag over a range (also over several tracks): it is cut at both ends and becomes its own clip(s), selected, ready to move or delete. A click still cuts at one point. After cutting, the pointer is back by itself.
- **Right-click on a recording in the Studio → "My singing → MIDI melody (Vocal Editor)"**: the Vocal Editor opens and turns that clip into a melody right away.

### Fixed

- **Starting the app needed a second click** (the app ran, but its window stayed hidden until it was started again; also from a pinned taskbar icon): the window now always appears, at the latest after a few seconds. Starting the app while it is still closing opens it again instead of being lost.

## 0.96.3

### New

- **Studio tools**: a *Tools* box in the Studio's top bar with the pointer ↖, the **scissors ✂** (click a clip to cut it there, on the grid; Alt: exactly where you click; Esc goes back to the pointer) and the **grid magnet 🧲**, with room for more tools.
- **All 39 voices now have their 16-second demo.**

### Fixed

- **Vocal Editor right after the app starts**: while the AI backend was still starting, the built-in voices looked "not installed" and *Install the singer* appeared again (it was installed). The page now waits for the backend and shows "The AI backend is starting…".
- **When *Sing* is grey, it says why** (no melody yet, backend still starting, singer not installed, no lyrics).

## 0.96.2

### New

- **The built-in voices have names** (Anna, Bella, Clara … Adam, Ben, Carlos …) instead of numbers.
- **AI Instruments: click an instrument to hear it**: each of the 13 instruments plays a short melody at once (a finished recording, no computing).
- **Fine-tuning clips in the Studio**: zoomed in far (4× and more), the grid is magnetic: a clip snaps only near a grid line and moves steplessly in between, so two beats can be lined up exactly. The zoom goes four times further (16×), and the waveform is drawn sharp for the visible part, so the beats are easy to see.
- **Grid on / off button** with a magnet 🧲 at the top of the Studio ("Grid off" shows in yellow). With the grid off, the ← → keys move the selected clip by one pixel.
- **Library search**: choose where to search (name and tags, name only, tags only), clear it with ×, and filter with the list of all tags (click several to see tracks that have all of them); the number of hits is shown.
- **Lyrics go onto the notes by themselves**: a moment after you type (or change the language) the lyrics are spread over the notes, and *Sing* does it too when the notes have none yet; correct single syllables under *Notes and syllables*.
- **Click a voice to hear it at once**: each voice sings a 16-second song line in its typical style (clear: pop, with vibrato: ballad, powerful: rock), with the style's effects. The demos are finished recordings in the app, so listening needs no computing; a second click stops it.

### Fixed

- **The app did not open again after closing it** (it kept running in the background, seen in the Task Manager, until the PC was restarted): closing the window now ends the app for sure (AI backend and plugin host included, at most a few seconds), and if an older run is still in the background, starting the app opens its window again. A crashed page is loaded again instead of staying blank.
- **VST plugins: the list stayed empty** after the search with the red message "cannot read properties of null (reading 'name')": a plugin that prints its own text while it is checked no longer breaks the list; such entries are skipped and all other plugins are shown.

## 0.96.1

### Fixed

- **Installing the singer showed 0 % the whole time** and the AI backend went offline meanwhile. The installation now shows its four steps (Python environment, PyTorch, packages, singing model) with a real percentage from the downloads, and the AI backend keeps running while the singer installs; it restarts once at the end.

## 0.96.0

### New

- **Built-in voices: singing without importing anything.** In the Vocal Editor, *Built-in voices* sing your MIDI melody and lyrics note for note, with 39 voices from 20 singers (female and male), grouped as *clear* (pop), *with vibrato* (ballads, soul) and *powerful* (belt, good for rock). Each voice has a demo to listen to. The singing model (SoulX-Singer, Apache 2.0) is installed once with *Install the singer* (about 4 GB) and runs on the processor, faster with an NVIDIA graphics card.
- **Styles: Pop, Rock, Ballad, Soul** for every voice. Each style changes how the line is sung (rock: hard attacks, sliding up into the notes, short notes and a fall at the end of a phrase; ballad: lots of vibrato, legato; soul: turns and slides; pop: light vibrato) and puts matching effects on the new vocal track (rock: saturation, strong compressor, EQ; ballad: long reverb and delay; pop: compressor and reverb). The effects can be switched off.
- **Rap with a real flow**: the style *Rap* has the AI singer (ACE-Step 1.5) rap your lyrics in the song's tempo, with a male or female voice and punchy vocal effects. It follows the rhythm and the words, not every single note.
- The voices are short recordings from VocalSet (Wilkins et al. 2018, CC BY 4.0), named with each voice.

## 0.95.1

### New

- **Your singing becomes a MIDI melody**: in the Vocal Editor, *My singing (Studio clip) → MIDI* (or *A recording file → MIDI*) turns a recorded vocal line into a MIDI track, in the project tempo from where the clip starts. Put lyrics on it and press *Sing*, or edit it in the Piano Roll.

## 0.95.0

### New

- **Vocal Editor: your melody, sung.** A MIDI melody is sung with your lyrics, on a new track in the Studio, in time with the song.
  - **DiffSinger voices sing every note exactly** (pitch, timing, length) and in seconds on a CPU. Import a DiffSinger voicebank in the OpenUtau format (for example Nishiren or Tiger: English, German, Spanish …); the app downloads the vocoder it needs once. Voices with their own timing, pitch and expression models sing more naturally; simple ones get vibrato from the app.
  - **Lyrics on the notes with one click** for English, German and Spanish: each word on its note, further syllables held with `+` (pronunciation dictionaries and models from OpenUtau, MIT). Correct any syllable by hand; lyrics are saved with the project.
  - **AI singer (ACE-Step 1.5)**: sings your lyrics a cappella in the tempo, key and length of the melody, in many languages, without following every note.
- Voices are not included in the app: each belongs to its author, whose terms are shown with the voice.

## 0.94.1

### Fixed

- **Audio → MIDI stayed at 60 %**: the page no longer stacks status requests while the AI backend is busy, says so when the backend was restarted or does not answer for a minute (instead of waiting forever), and shows the seconds so far. The result is always sent as valid data, and every step is written to the log with its time.
- A conversion keeps running when you open another page, and the page follows it again when you come back.
- **Icons**: the Piano Roll has a keyboard 🎹, Audio → MIDI the note ♪.

## 0.94.0

### New

- **Audio → MIDI, a new page**: a whole song (for example one made by the music AI) becomes MIDI tracks you can edit and play with any instrument.
  - The song is split into vocals, bass, drums, piano, guitar and the rest, and each part is turned into notes with the method that suits it: one-voice lines for vocals and bass (no doubled or overtone notes), chords for piano, guitar and keys, and **drums as kick, snare and hi-hat hits** (new: drums could not be converted before).
  - **Tempo, the first bar, key and chords** are found in the song; the notes land on the bars and beats, with quantize and strength.
  - Before anything changes you see the tempo, key, chords and, for every part, the notes, how sure the detection is, a preview and the stem to listen to; choose the parts and the instrument of each.
  - Into the Studio with one click: the project tempo, the original song (muted, lined up to compare), a chord track and chord markers if you like.
  - Open it from the sidebar, with **→ MIDI** in the Library and on Create music results, with **All stems → MIDI** in the Stem Splitter, or for a clip selected in the Studio.
  - Measured: bass 0.66 → 0.77 (note F-measure), drums 0.69, tempo and first bar right in 6 of 6 test songs (details on the wiki page).
- **MCP**: `app_audio_to_midi` and `app_audio_to_midi_status` let AI agents do the same.

## 0.93.3

### Fixed

- **Export through MCP timed out** on longer songs with VST plugins: `app_export_audio` now mixes in the background and answers at once; the new `app_export_status` tells the agent when the file is ready.
- **The AI Chat started the slow music AI for a drummer**: it now makes band parts (drummer, bass player, guitarist) and Studio songs as MIDI in seconds, and uses the music AI only when you ask for an AI recording with vocals.

## 0.93.2

### Fixed

- **Text fields took no typing** (for example the style and lyrics on Create music) after a message box or a plugin window had been open: the app now gives the keyboard back to its page by itself.

## 0.93.1

### Fixed

- **A song started by an AI agent or the AI Chat now shows its progress in the app**: in the status bar at the bottom (percent and step, click it for the Create music page, ✕ cancels) and on the Create music page. The song lands in the Library.
- **AI agents pick the right tool for "write a song"**: the MCP server now tells them that a song for the Studio is made with the song generator (MIDI tracks, seconds), and that the music AI (an audio recording with vocals) is slow, often 10–30 minutes or more on a PC without NVIDIA graphics. The progress check gives them a short line (step, percent, time so far).

## 0.93.0

### New

- **AI agents can now do everything in the Studio over MCP**: 50 tools work on the project open in the app (Claude and other MCP clients, and the AI Chat in the app):
  - **Files**: new project, open, save, undo / redo, import audio or MIDI files, export the mix (WAV / MP3) and MIDI.
  - **Tracks**: add (MIDI, audio, vocal, group), copy, move, delete, group; name, color, volume, pan, mute, solo.
  - **Clips and notes**: read, write and replace notes; transpose, quantize, velocity, length; move, cut, repeat and delete clips; clip gain and fades.
  - **Sound**: instrument (VST or sound pack), MIDI effects, built-in effects and VST effects on tracks and the master with their settings, VST plugin parameters, open plugin windows, return tracks and sends, automation lanes (volume, pan, sends, effect settings).
  - **Song**: the song generator (genre, key, tempo, parts) and the band (drummer, bass player, guitarist) from the AI Instruments page, markers, loop, transport, tempo and time signature, pages of the app.
- **The AI Chat in the app uses the same tools**: ask it to build or change the song in the Studio.

### Fixed

- **Song generator**: a genre in its other key (for example a ballad in A minor) now plays the chords of that key (Am, C, Dm, E) instead of a mix of major and minor chords.

## 0.92.0

### New

- **More sound packs, all free, each installed with one click** in *Settings → Audio → Sound packs* (with download and disk size):
  - **Salamander Grand Piano**: a concert grand recorded at 4 velocities (22 MB, CC BY 3.0).
  - **VSCO-2 Orchestra**: violin section, cello section, French horn and trombone played by real musicians (about 330 MB download, CC0).
  - **MuseScore General**: every General MIDI instrument in a newer, fuller recording than GeneralUser GS (48 MB, MIT).
  - **GeneralUser GS** as before (28 MB).
- **The best installed pack plays each instrument by itself**: the grand piano from Salamander, strings and brass from VSCO-2, everything else from MuseScore General, then GeneralUser GS. The instrument list in the Studio shows which pack plays each instrument. The song generator, the band and existing projects use them at once.

## 0.91.0

### New

- **AI agents can work on the open project (MCP):** new tools for Claude and other MCP clients: add MIDI tracks, choose the instrument (a VST like Dexed or Surge XT, or a sound-pack instrument), put MIDI effects (BlueArp, Stochas …) in front of it, write notes, set volume / pan / mute / solo and the tempo, start and stop playback, list the plugins and read the project. They change the project shown in the app window. Set up once: `claude mcp add --transport http --scope user ai-music-studio http://127.0.0.1:38765/mcp` (see the wiki page MCP).
- Channel: a note when a MIDI plugin (BlueArp …) is chosen as the instrument: it makes no sound, a synthesizer belongs there and the MIDI plugin under MIDI effects.

## 0.90.1

### New

- Channel → MIDI effects shows while the song plays how many MIDI events went into the MIDI effects and how many came out to the instrument, and the song's tempo the plugins see. It shows at once where notes get lost (for example an arpeggiator whose pattern is still empty).
- *+ MIDI effect…* lists every plugin (MIDI plugins first): many MIDI plugins, BlueArp among them, call themselves instruments and were missing from the list.

## 0.90.0

### New

- **MIDI effects** (arpeggiators, sequencers, chord and pattern generators such as BlueArp, Stochas, CodeFN42 or HY plugins) work on MIDI tracks: *Channel → MIDI effects → + MIDI effect…*. They sit in front of the track's VST instrument: what they play is what the instrument plays, in the Studio, in the Piano Roll, from a MIDI keyboard and in the export. Several can be chained (▲ ▼ change the order), each can be bypassed (⏻) and opened in its own window; their settings are saved with the project.
- **Mixer with many tracks**: the track strips scroll sideways (a clearly visible scroll bar, and the mouse wheel over the strips scrolls left / right); the MASTER strip stays on the right. Before, the mixer was cut off and could not be scrolled.
- **Plugins follow the song's tempo and position**: instruments, effects and MIDI effects now get the tempo, the position in the song and whether it is playing. Arpeggiators and sequencers play in time, tempo-synced delays and LFOs lock to the song, tempo changes included.

## 0.86.0

### New

- **Russian** (Русский) as a new language: the whole app, in *Settings → General → Language*.

### Fixed

- Studio: long track names are readable. The name has the whole first row of the track header; the type and the M, S, FX, CH, A buttons moved to the row below (a full name also shows when you point at it).
- Studio: a clicked clip no longer shows through the track header. The header of the selected track was see-through, so clips scrolled under it looked as if they started on the header; now they always start right of it.
- Channel tab: when volume or pan has an automation lane, the slider follows the lane and cannot be moved; a note now says so (change the points in the lane, or delete the lane).

## 0.85.1

### Fixed

- Mixer: the pan knob also turns when dragged sideways (left / right), not only up and down; before, a sideways drag did nothing.
- Mixer: the channel strips are a little narrower, so more tracks fit side by side.

## 0.85.0

### New

- **The Mixer looks like a studio console**: dark blue-grey channel strips with a white-cap fader and a dB scale, two orange LED meters with a red / yellow / white scale, lit mute and solo keys, the fader value and the held peak in dB under each strip, and a black pan knob. The faders use the height there is (the Mixer as a panel under the Studio, or on its own). Fine moves with Shift, mouse wheel, double-click for 0 dB.

## 0.84.0

### New

- **Sound pack: real instruments.** Recorded grand piano, electric pianos, organ, acoustic and electric guitars, basses, seven drum kits (standard, room, power, electronic, 808/909, jazz, brushes), strings, choir, brass, saxophones, flutes and pads for every MIDI track. Install it once in *Settings → Audio → Sound pack* or on the *AI Instruments* page (GeneralUser GS by S. Christian Collins, about 28 MB, free for use in software). Without it the built-in synthesizer plays as before.
- MIDI tracks with a built-in sound (drums, bass, keys, guitar, lead) play the matching real instrument automatically. Any of about 50 instruments can be picked per track in *Channel → Instrument* (groups *Sound pack: Drums / Keys / Guitar and bass / Orchestra / Solo and synth*).
- **The song generator picks a band per genre**: funk with clavinet, slap bass and brass; jazz with alto sax, acoustic bass, piano and jazz kit; ballad with piano, strings and brushes; afro house with marimba, Rhodes and an electronic kit; rock and metal with overdrive and distortion guitars; and more.
- **A first mix**: each part gets a starting level (drums and bass in front, keys and guitar behind the melody) and a little room reverb that fits the instrument (none on the bass, more on strings and pads).

### Fixed

- A new song from the song generator starts at bar 1 instead of after the end of the project, where it was out of sight and the new tracks looked empty.
- The song generator page no longer crashes when every part (melody, keys, bass, drums, guitar) is switched off; *Create* is disabled then.

## 0.83.2

### Fixed

- **Generated songs no longer sound distorted.** The built-in sounds (drums, bass, keys, guitar, lead) are now prepared a few seconds ahead while the song plays, instead of all notes of the song at once. A song from the song generator has up to 5000 notes; preparing them all at the start overloaded the audio processing (measured: 10 s of song needed 83 s of computing), so everything crackled, including audio tracks playing at the same time. Now 10 s need about 1 s.
- Exporting a song with the built-in sounds is much faster for the same reason (a 3-minute generated song: about 30 s instead of over 20 minutes).

## 0.83.1

### Fixed

- **The graphics card shows in the status bar again** on PCs where Windows' hardware query (WMI) does not answer: the app now reads the card's name from the Windows registry first (instant), then asks PowerShell. Seen on an AMD Radeon R9 290, which showed as "none · CPU".
- The backend's status check no longer holds up other requests while the hardware is being checked.

## 0.83.0

- **AI Instruments redesigned after classic plugin front panels, each device in its own style:**
  - **Song Generator** like a light vocal plugin: silver front, a big tempo knob with a dark face and a cyan ring, the chorus melody as a curve, LED buttons in the lower strip.
  - **Drummer** like a dark synth: a green pattern display (crash, hats, percussion, toms, snare, kick) and operator panels (groove, feel, fills, part) with small knobs; the chords and the whole band sit in its top bar.
  - **Bass player** and **Guitarist** like light rack effects with an orange and a blue edge: black knurled knobs with their value in a white box, a dark side block with the name, a screen (notes) or a VU meter, and a silver intensity knob.
  - **Orchestra** like a navy multi-voice harmonizer: sections with title bars, an instrument browser in three columns, vertical faders for vibrato, dynamics, brightness and attack.
  - **Text Instrument** like the vocal plugin in dark: a big knob for "follow the notes".
- The previews change at once with the style and the knobs.

## 0.82.1

- **Fixed: the AI backend kept running after the app crashed or was ended hard** (for example while an update installed). Its AI workers (ACE-Step, MIDI-DDSP) went on using the processor and memory: playback in the Studio crackled and sounded distorted, the next start needed several tries ("Failed to fetch" in Hardware and the Library) and the graphics card or processor name was not found. The backend now ends itself and its workers when the app is gone, and a backend left over from an earlier run is ended when the app starts.
- **Fixed:** the status bar showed "none · CPU" instead of the graphics card (e.g. Radeon R9 290, Intel graphics on a laptop) when the PC was busy at the start; the card is now looked for again.
- **Lighter built-in sounds:** the guitars and the electric piano need about half the processor time, so songs from the song generator play smoothly on older PCs.
- **AI orchestra:** long parts are played phrase by phrase with progress after each phrase and an estimate of the time left (a long melody stood at 0 % for minutes and looked stuck).

## 0.82.0

- **Free plugins catalog** (Settings → Plugins): the 40 plugins of the LANDR list "Best Free VST Plugins (2026)": 15 effects (Valhalla Supermassive, TDR Nova, Deelay, …), 15 instruments (Surge XT, Dexed, Vital, TAL-NoiseMaker, TyrellN6, Spitfire LABS, BBC Symphony Orchestra Discover, …) and 10 MIDI plugins. Each shows whether it is installed. Open-source ones install with one click (Surge XT, Dexed, CHOW Kick, Stochas); for the others the maker's page opens (some ask for a free account), and *Search for plugins* then finds them. MIDI plugins are listed; playing their notes through an instrument comes in a later version.
- **Fixed:** installing PyTorch for NVIDIA cards failed on some PCs ("Installing 'torch' failed", reported with a GTX 1080). The app now picks the CUDA build that fits the card (CUDA 12.6 for GTX 9xx to RTX 40xx, 12.8 for RTX 50xx), tries the next one if it fails, and falls back to the processor build instead of stopping.

## 0.81.0

- **MIDI song generator** (AI Instruments): a whole song as MIDI from a genre (pop, rock, ballad, house, tech house, afro house, trap / rap, funk, reggaeton, jazz, reggae, metal), a key, major or minor and a tempo. It writes the chords of each part (intro, verse, pre-chorus, chorus, bridge or drop, outro) from typical progressions of the genre, a melody that follows them (higher in the chorus), and lets the band play keys, bass, drums and guitar, louder in the chorus. Each part becomes a MIDI track; markers name the parts; *Take* makes another version.
- **AI Instruments look like studio devices:** rotary knobs, LCD displays for styles, lit pads for the orchestra instruments, the page uses the whole width when the AI assistant is closed. The fields to type chords and the instrument for the text instrument are marked "type here".
- **Fixed:** installing the AI Instruments (MIDI-DDSP) failed on Windows with "No module named 'resource'" (a Unix module that tensorflow-datasets loads); press *Install selected* again.
- **Fixed:** ACE-Step 1.5 with several takes ran out of memory on a PC with 12 GB RAM after three of four takes ("not enough memory"). The memory is now given back after each take, and if it still runs out, the finished takes are kept and ACE-Step starts again for the rest.

## 0.80.0

**AI Instruments** (menu 🎻 AI Instruments, until now "coming soon"):

- **Virtual band:** a **drummer** (rock, pop, hip-hop, trap, house, tech house, afro house, funk, reggaeton, drum & bass, ballad, jazz, bossa nova, metal, disco; intensity, feel, swing, fills), a **bass player** (10 styles: long notes, rock eighths, root and fifth, octaves, walking bass, funk, house, 808, reggae, afro) and a **guitarist** (strumming, ballad, fingerpicking, power chords, funk, reggae, afro, jazz; clean or distorted). They follow the chords of your song, read from its MIDI tracks bar by bar or typed in (`Am F C G`, `C | G Am | F -`), and each becomes a MIDI track you can edit. *Take* plays the part a little differently; *Add the whole band* adds all three. Works on every PC, nothing to install.
- **AI orchestra (MIDI-DDSP by Google Magenta):** a MIDI track played like a real musician on violin, viola, cello, double bass, flute, oboe, clarinet, saxophone, bassoon, trumpet, French horn, trombone or tuba, with vibrato, dynamics, brightness and attack controls; chords are spread over several players. Runs on the processor. Install once in Settings → AI Engines → *AI Instruments (MIDI-DDSP)* (about 1.5 GB, Python 3.10 or 3.11). The result is an audio track in the Studio and in the Library.
- **Any instrument by text (ACE-Step cover):** describe an instrument or style and ACE-Step plays your MIDI track in it, with *Follow the notes* from free to close. Needs ACE-Step; fast with an NVIDIA card.
- **New built-in sounds** for MIDI tracks (Channel → Instrument): General MIDI drum kit, clean and distorted guitar, electric piano, 808 bass, besides the synths.
- **Channel → 🎻 AI instrument…** opens the AI Instruments page with the track chosen.

## 0.73.3

- **Automated effect knobs move:** when a built-in effect (EQ, compressor, filter, delay, reverb) has an automation lane, its knobs in the effect rack and its sliders in the effects lane now follow the lane while the song plays (and show the lane's value at the playhead). Before, only the sound followed it.

## 0.73.2

- **VST instruments in *+ Effect…* on MIDI tracks:** the effect list of a MIDI track (effects lane, Channel panel, effect rack) now lists the VST instruments (Dexed, Surge XT …) at the top. Picking one makes it the instrument that plays the track's notes, as in *Channel → Instrument*.
- **CH button on every track** (next to FX): opens the Channel panel of that track, with the instrument (VST instruments such as Dexed), the effects and the sends. It turns green when the track plays a VST instrument.

## 0.73.1

- **Dexed missing from the instrument selector:** some plugins (newer Dexed builds, for one) do not mark themselves as instruments, so the selector left them out although Settings → Plugins listed them. An instrument is now also recognised by its category, by having no audio input, or as a known synth. Any other plugin can be tried as an instrument too (*Other plugins* in the selector), and Settings → Plugins shows the type the app uses.

## 0.73.0

- **Automation of the built-in effects:** *Automate…* next to EQ (low, mid, high), compressor (threshold, ratio, attack, release, gain), filter (frequency, resonance), delay and reverb (mix), in the effects lane and the effect rack. The lane opens under the track; playback and export follow it.
- **Automate… showed only the search box:** the list of parameters was cut off by the effects lane and the effect rack; it now floats over everything (also in the selector of an automation lane).
- **VST instruments that disappeared:** a new plugin search no longer drops a plugin that worked before but did not answer this time (it stays in the list), and the folder of the free instruments (Dexed, Surge XT) is always searched. The instrument selector also shows instruments that are switched off in Settings → Plugins.

## 0.72.1

- **Automate… next to every plugin** (effects lane, effect rack, Channel → Instrument): choose a knob of the plugin and its automation lane opens under the track, ready to draw. Before, the parameter was only in the selector of an automation lane.
- **Presets** stand out more (★ Presets…).
- **Launchpads:** recognised by their short Windows port names (LPX MIDI, LPMiniMK3 MIDI, LPProMK3 MIDI); older models now work too: Launchpad MK2, Launchpad Pro (MK2), and the original Launchpad, S and Mini MK1/MK2.

## 0.72.0

- **Settings → MIDI:** every connected MIDI device (keyboards, pad controllers, Launchpads) is listed as soon as it is plugged in. Per device, like in Ableton: **Notes** (keys and pads play the selected track and are recorded) and **Control** (knobs, faders and buttons drive the app).
- **Known devices with a ready mapping:** Akai MPK Mini (MK3, Play, Plus, MK2), Arturia MiniLab 3 / MK II, KeyStep, Novation Launchkey and Launchkey Mini. On the MPK Mini, K1 is the volume and K2 the pan of the selected track, K3–K8 turn the first knobs of its effect or instrument (built-in or VST).
- **MIDI Learn:** *Learn* next to a function (play, stop, record, loop, metronome, markers, volume, pan, mute, solo, send, plugin knobs 1–8, previous / next track, master volume, tempo), then move a control on the device. Saved per device; *Reset mapping* goes back to the known one.
- **Launchpad (X, Mini MK3, Pro MK3):** the grid drives the Studio and lights up: top row jumps to markers 1–8, the rows below are tracks 1–7 with mute, solo, select and volume in five steps.

## 0.71.0

- **Automation of plugin parameters:** in an automation lane of a track (**A**), the selector now offers *Plugin parameter → <plugin>: choose a parameter…*: pick any parameter of a VST effect or instrument on the track (search box), then draw its curve like volume or pan. Playback and export follow it to the sample (the plugin host cuts its blocks at each change).
- **Presets for plugins:** *Presets…* next to *Open* (effects lane, effect rack, Channel → Instrument): *Save current settings…* under a name, load them again in any project, delete them. They are kept per plugin in the app's data folder.
- **Plugin windows:** a minimised plugin window comes back when you press *Open* again.

## 0.70.2

- **Narrow windows:** the Studio no longer pushes the effect rack (Hardware rack look) and the AI panel out of the window; its toolbar wraps instead. The fold key › of the effect rack is now at its left, always in view.
- **Piano Roll:** the *Velocity* field (German: *Anschlag*) is wider and sits next to its label.

## 0.70.1

- **Projects:** effects on the master were lost when a project was opened again, and so were markers, the loop range, tempo and time-signature changes and return tracks. Everything in the project file is now opened again.
- **Piano Roll:** with the draw tool (crosshair) a drag on empty space draws a frame that selects several notes; a click still places a note. *Velocity* and *Length* are always in the toolbar (greyed out until notes are selected), and the toolbar wraps on narrow windows. The velocity lane is taller with a readable label.
- **Hardware rack look:** the effect rack at the right can be folded to a narrow strip (› at its top, click the strip to open it again).
- **Swiss look:** the tempo is fully visible.
- **Looks:** the Analog console look was removed; who used it gets Dark. Four looks remain: Dark, Light, Swiss and Hardware rack.

## 0.70.0

- **Effects on the master:** built-in effects and VST plugins on the master of the Studio, after all tracks and return tracks. *Master FX* in the Studio toolbar and at the bottom of the Mixer. Saved with the project and in the export; plugin delay is made up for.
- **MIDI files (.mid):** drop a .mid file into the Studio, or use *Import audio…* / *Import .mid…* in the Piano Roll. Every track (and channel) of the file becomes a MIDI track; in an empty project the file's tempo is taken. Export a MIDI clip with right-click → *Export as MIDI file (.mid)…* or *Export .mid* in the Piano Roll.
- **Piano Roll:** a velocity lane under the notes (drag a bar up or down; selected notes move together), and *Velocity* and *Length* fields for the selected notes.
- **Fades and volume right on the clip:** audio clips have a square at each top corner for the fade in and out (drag inwards) and a line for the clip volume (drag up or down). Double-click resets.
- **Analog console look:** a mixing desk along the bottom of the Studio and Piano Roll with VU needles, pan knobs, faders and mute / solo for every track and the master; serif type for titles and track names.
- **Swiss look:** big title, position and tempo numbers, transport as big black blocks, track names large in capitals, marker labels readable.
- **Menu icons:** Library in the same colour as the other menu icons; the Create music star in the colour of the AI assistant key.

## 0.60.5

- **Light and Swiss looks:** clip names in the Studio are now dark and readable; before they were white on the light clip colours.
- **New screenshots** on the GitHub page: Studio, Piano Roll, Mixer, Mastering and Settings in the Hardware rack look, and the same Studio project in all five looks.

## 0.60.4

- **ASIO: no sound.** The app stopped the plugin host when no plugin was in use, and with it the opened ASIO device; the Studio then started a new host without the device and stayed silent while Settings still showed it open. The host now keeps running while ASIO is chosen, and if it has to start again the device is reopened and the sound reconnected by itself.

## 0.60.3

- **VST instruments:** the first note no longer waits until every plugin of the project is loaded (with big plugins that took up to a minute, and again after switching the audio driver): only the instrument is loaded, and it is made ready as soon as it is chosen.
- **ASIO:** on a PC without an ASIO driver the app now says so ("No ASIO driver is installed…") instead of "the device could not be opened", and points to ASIO4ALL / FlexASIO.

## 0.60.2

- **VST instruments:** right after choosing an instrument, the notes of the Piano Roll sometimes stayed silent until it was switched off and on: opening its window and the first note each loaded their own copy of the plugin, and the notes went to the copy nobody heard. Now only one copy is loaded, and the notes always go to it.
- **ASIO:** after the **ASIO control panel** the device is no longer opened a second time (with ASIO4ALL that failed with "could not be opened"); the driver's changed settings are just read. Closing the device (back to *Windows*) releases the ASIO driver fully, so the Windows sound works again without restarting the app.

## 0.60.1

- **Hardware rack look:** the menu is back at the side (as rack keys), which leaves more room for the pages; the effect rack at the right only shows in the Studio, Piano Roll and Mixer.

## 0.60.0

- **VST instruments on MIDI tracks:** a MIDI track can now be played by an instrument plugin (VST3 / VST2, 64- and 32-bit) instead of the built-in synth: *Channel → Instrument*. The plugin plays the notes of the clips, the notes you play in the Piano Roll and on a MIDI keyboard (held keys sound until you let go), MIDI recordings, and the export. **Open** shows the plugin's window; its settings are saved with the project.
- **Free instruments:** *Settings → Plugins → Free instruments* installs **Dexed** (FM synth like the DX7) and **Surge XT** (big all-round synth), both open source (GPL-3), with one click from their official releases.
- **ASIO:** *Settings → Audio → Driver type* now has **ASIO / other drivers**: the sound of the Studio and Mastering plays through the plugin host on an ASIO device (or Windows Audio, DirectSound), with the device's sample rates and buffer sizes, the outputs to use and the **ASIO control panel**. For the sound of the mainboard, install ASIO4ALL or FlexASIO.
- **Hardware rack look, rebuilt:** a wide green LCD for position and tempo, the menu as rack keys, the selected track's effects as rack modules with knobs and lamps at the right, and the Studio framed like a device screen.
- With plugins, the first notes and clips at the start of the song are no longer late (live and in the export).
- **Mastering:** the three meters next to the master gain fader no longer shift sideways while a song plays.

## 0.51.7

- **Own shortcuts with Ctrl+Alt (again):** with Ctrl+Alt held, Windows does not always send the letter of the key (it depends on the keyboard layout), so a key like Ctrl+Alt+K could be set but did nothing. The letter or digit is now taken from the key itself, the same on every keyboard layout. Ctrl+Alt keys are written to the diagnostics log, so a key that still does nothing can be traced.

## 0.51.6

- **Studio groups:** the second double-click now really brings a large group back to its normal height (the view no longer scrolls away under the mouse after the first one). A new **⇕** button in the group's header does the same.
- **Own shortcuts with Ctrl+Alt:** Windows reports Ctrl+Alt as AltGr, so keys like Ctrl+Alt+K could not be set or used. They work now; AltGr characters (@, €, …) are still left to typing.

## 0.51.5

- **Studio groups:** a double-click on a group now makes the group's own row large, with every stem in it shown with a big waveform, instead of opening the tracks below it; another double-click brings it back to the normal height.
- **Your own shortcuts:** *Settings → Shortcuts* has a new column **Yours**: press **+ Key** next to an action and then the keys. Only free keys are accepted (a taken key shows which action uses it); they work in addition to the Ableton or Cubase layout and are kept.

## 0.51.4

- **Three new looks** in *Settings → Appearance*, next to Dark and Light. They change more than the colours:
  - **Analog console:** warm wood at the sides, amber and brown, round transport keys and a glowing amber position display.
  - **Swiss:** white and black, heavy type, no rounded corners, orange as the only colour, and the menu as a bar along the bottom of the window.
  - **Hardware rack:** grey device fronts with screws, a green LCD for position and tempo, keys with a light, amber.
- The waveform, spectrum and EQ curve in Mastering, the mastering knobs and the highlights all over the app take the colour of the chosen look.

## 0.51.3

- **Mastering: round knobs.** Every control of the chain (EQ, compressor, multiband, dynamic EQ, saturation, stereo) and of the loudness limiter is now a round knob with a ring of lights, like on a mastering unit, instead of a slider. Drag up or down to turn it (hold **Shift** for fine steps), or use the mouse wheel or the arrow keys; a **double-click** sets it back to its starting value.
- **Studio groups:** a double-click on a group (on a bar or anywhere on its lane) opens it and makes all its tracks twice as high, with big waveforms; another double-click brings them back to the normal height.

## 0.51.2

- **Studio groups:** a group is now as high as its tracks need, and every bar in it shows the track's name and its waveform, so the stems are easy to tell apart even with the group closed.
- **Mastering:** the plugin menu sits on the left, in front of **+ Add…**, with a **VST** label.

## 0.51.1

- **Mastering:** the VST plugins have their own menu **+ VST plugin…** next to **+ Add…**, so they are easy to find.
- **Studio groups:** the bars of a group fill its lane (one row per track), and a double-click anywhere on the group's lane opens it with every track at normal height and its waveform, then scrolls them into view.

## 0.51.0

- **VST plugins in Mastering:** **+ Add…** in the mastering chain now lists your VST plugins (VST3 / VST2, 64- and 32-bit) next to the built-in modules. The plugin sits anywhere in the chain, its window opens with **Open the plugin window**, ⏻ switches it on and off (the timing stays the same), and its settings are kept with the song and used in the export.
- **Stem Splitter → Studio:** **All stems into the Studio** puts every stem on its own track in the Studio, in one group, with the levels and mutes of the stem mixer; **→ Studio** on a stem puts only that one.
- **Studio groups:** a group shows the clips of its tracks as bars; double-click a bar and the group opens and shows that track with its waveform.
- Exports with plugins use the plugins' current settings, also ones not saved yet.
- **Settings → Audio, new:** laid out like the audio preferences of other DAWs: **audio output device** (used everywhere in the app) and **audio input device** for recording, **sample rate** of playback, **buffer size** with the real input, output and overall latency, **driver error compensation** for recordings, a **test tone** (on / off, volume, frequency) to check the right card plays, and a **simulated CPU load** to find a buffer that does not crackle. ASIO follows in 0.61.

## 0.50.1

- **Effects in the channel tab:** the *Channel* panel on the right of the Studio now lists the effects of the selected track (built-in and VST plugins) with on / off, **Open** for a plugin's window, the order and remove, and **+ Effect…** to add one. Before, effects were only reachable through the small **FX** button on the track.
- A plugin window that is opened again is built fresh, and pressing **Open** while a project's plugins are still loading no longer loads the plugin a second time.

## 0.50.0

- **VST plugins:** your own VST3 and VST2 effects in the Studio. *Settings → Plugins* searches your plugin folders (by itself on the first start, afterwards when you press **Search for plugins**), lists every plugin with vendor, type and format, and a tick decides which ones appear in the app. In the Studio, **+ Effect…** on a track lists them under the built-in effects; adding one opens the plugin's own window, **Open** opens it again. Plugin settings are saved with the project, and the export (WAV / MP3) includes the plugins.
- Plugins run in their own small program (the plugin host). If a plugin crashes, the app keeps running and loads it again with its last saved settings. The host only runs while a plugin is in use.
- Tracks with plugins stay in time with the others (the plugins' delay is made up for).
- **64-bit and 32-bit plugins:** a 32-bit plugin runs in its own 32-bit plugin host (the app finds out by itself which one a plugin needs). The search also covers the usual folders under *Program Files (x86)*, and **Add folder…** adds your own. Plugins on the master and in Mastering, and instrument plugins on MIDI tracks, come in the next versions.
- The small **✦ AI** tab at the right edge of the window is gone: the **✦ AI assistant** button in the top bar opens the AI panel. The top bar shows the default project name in your language.

## 0.40.1

- **AI Music Studio is no longer labelled beta:** the welcome window, the Feedback dialog, the release notes and the documentation no longer call it a test version. Feedback stays as welcome as before (Feedback button at the bottom right).

## 0.40.0

- **The app speaks your language:** every screen is now translated: Studio, Mastering, Library, Create music, Stem Splitter, Settings, the dialogs and the messages. Fully translated: **German, French, Spanish, Italian, Portuguese and Chinese** (Settings → General → Language). Japanese and Korean show the menu in their language and the rest in English for now.
- **Save before closing:** closing the app with unsaved changes asks whether to save the project first (Save / Don't save / Cancel). Without changes the app closes as before.
- **Library:** with the AI assistant closed the list uses the whole width, and every song shows its full name (the buttons moved to their own row).
- **Update messages** in the app are now English like the rest of the app (and translated with it); before they were always German.

## 0.31.6

- **Mastering waveform: move through the song with the mouse,** like in the Studio: drag the white play line (its ▼ grip) or along the time ruler to go back and forth, also while the song plays; a click still jumps there and dragging elsewhere marks a region. Zoomed in, the wheel scrolls and the view follows the play position.
- **Fix: the empty room after the end of the song was not shown** (the waveform was stretched over the whole width), so zooming out showed nothing new. Now the end of the song is followed by empty room.

## 0.31.5

- **Fix: the "✦ AI assistant" button in the top bar could not be clicked** in the installed app (the top bar is the area for moving the window). It works now, sits further left, and a **✦ AI** tab at the right edge opens the panel as well.
- **Mastering waveform:** zoom out further than the whole song (more empty room after the end), **⤢** for the whole song; Ctrl + wheel no longer scrolls the page at the same time.

## 0.31.4

- **AI assistant button at the top:** with the AI panel closed, a **✦ AI assistant** button at the top right opens it again (instead of the small tab at the side).
- **Mastering, new order on the right:** goniometer and spectrum, loudness over time, whole song, live meters, and the master gain fader at the bottom.

## 0.31.3

- **Mastering layout:** with the AI panel closed, the master fader and all meters move to the right edge of the window, in their own column that is always in view (no scrolling down to see them). With the AI panel open the layout stays as before. The app remembers whether the AI panel is open.

## 0.31.2

- **Master gain fader:** a big fader like on a mixing desk makes the master louder or quieter, through the limiter (no clipping), with live true peak, loudness and limiter meters next to it.
- **Assistant easier to use:** every proposal has its own **Apply** button; **✓ Apply all ticked** and **↶ Undo** are at the top. After applying, the bars show the **master** (the original as a grey outline), so you see what changed. **Analyse the master again** makes a second round on the master; its EQ proposals add to the settings.
- **Edit bar in German** (with the app in German); the volume change is now a clear "Volume … dB · Apply".
- **Waveform:** the view reaches a little past the end of the song, so the end is easy to see and to mark; the zoom stays after an edit.

## 0.31.1

- **Mastering assistant in your language:** its proposals, bands and buttons are in German when the app is set to German.
- **You see what the assistant changed:** after *Apply* a green box lists what was applied, the app switches to "After" so you hear the result, and it shows when the loudness target is being set. It says what the song is compared with; a new style or reference song measures again at once.
- **Fix: after a cut the waveform disappeared for a few seconds;** it now stays while the song is measured again.
- **The edit bar shows the song's values** (length, loudness, peak, RMS) and the last step, so you see what Gain, Normalise or Trim did.

## 0.31.0

**Mastering: assistant, cutting and new effects.**

- **✨ Analyse & suggest:** measures tone balance (eight bands), dynamics, stereo, clipping and silence, compares the song with a style (Techno / House, Afro House, Trance / EDM, Pop, Hip-hop, Rock, Soul / R&B, Funk, Acoustic, Podcast) or with a reference song, and proposes settings for the chain, each with its reason. Tick what you want, *Apply*, and the loudness target is reached; *Undo* brings the chain back. Runs on your PC in seconds, no internet.
- **Cut and edit:** mark a region in the waveform, then **Cut**, **Copy**, **Paste**, **Delete**, **Crop**, **Silence**, **Fade in / out** (S-curve, linear, logarithmic), **Gain**, **Normalise** (peak or LUFS), **Trim silence**, **DC offset**; Ctrl+X / C / V, Del, Ctrl+Z / Y; markers with names. The original file is never changed: the steps are applied on export.
- **New effects in the chain:** **Dynamic EQ** (turns a frequency down only while it is too loud) and **Saturation / exciter** (warmth and air).
- **Mastering effects in the Studio:** dynamic EQ, saturation, stereo / mono bass and the true-peak limiter can be added to any track (FX → + Effect…).
- Each song keeps its own chain; stems open in Mastering from the Stem Splitter.
- **New project asks for its name.**

## 0.30.9

- **ACE-Step 1.5 says whether it downloads or only loads its model.** The model (about 10 GB) is downloaded only once and kept; every song then loads it from the disk, which takes a minute or two. The progress text used to say "the first time it downloads the model" on every song, which looked like a new download each time. Now it says "Loading … from the disk (already downloaded)", or, if a part of the model is really missing, "Downloading … missing: <part>" (also in the backend log).

## 0.30.8

- **Fix: ACE-Step 1.5 LoRAs from 0.30.6 failed to load** ("module name can't contain '.'"): the adapter now gets a fixed name.
- **Fix: "not enough memory" with a LoRA on PCs with 12–16 GB:** before loading a LoRA, ACE-Step kept a full copy of the model (several GB) so the LoRA could be removed again later. The app makes each song in its own run and never removes a LoRA, so this copy is no longer made.

## 0.30.7

- **Finished songs go to the Stem Splitter with one click:** next to *Add to project* and *Mastering*, the results in Create music and every song in the Library now have a **Stem Splitter** button. The song opens there with its name, ready to split.

## 0.30.6

- **Fix: ACE-Step 1.5 LoRAs from Hugging Face were left out** ("not an ACE-Step 1.5 LoRA (no adapter_config.json)"). The app's Hugging Face download saved only the weights of such a LoRA, not the small `adapter_config.json` that ACE-Step 1.5 needs. New downloads keep both in one folder; LoRAs downloaded before are recognised by their weights, and the first time one is used the app fetches its `adapter_config.json` from Hugging Face (or writes one from the weights if that is not possible).

## 0.30.5

- **Removed: the built-in retro music player** (Ctrl+M and the button in the bottom bar). It had nothing to do with making music; the app is a little smaller, and Ctrl+M is free.

## 0.30.4

- **Fix: long songs with ACE-Step 1.5 stopped after 10 minutes** ("Music generation timed out after 600 seconds … GPU ran out of VRAM"). ACE-Step has its own 10-minute limit per song, which a processor reaches with songs of about 2 minutes and more. The app now allows 6 hours; *Cancel* still stops a song at any time.

## 0.30.3

- **Mastering, Before / After also switches the controls:** in "Before" every control of the chain jumps to its starting value (read-only, grey) and the EQ curve goes flat; in "After" your settings come back and every control you moved is marked purple with a dot. So you see at a glance what you changed.

## 0.30.2

- **Mastering, Before / After shows the side you hear:** the waveform, the numbers (large and bright), the spectrum and the loudness curve switch to the original or the master, so you see what the chain changed.
- **"Same loudness" can be switched off:** with it on (default) the louder side is turned down while comparing, so you judge only the sound; off, you hear how much louder the master really is.
- **Fix:** for the comparison the original was turned *up* and could distort; now the louder side is turned down instead. The live meters always show the real level.

## 0.30.1

- **Fix: in the Studio the "Drag a clip here for a new track" area covered the first return track** (e.g. Reverb). It now sits between the last track and the return tracks.
- **Mastering:** the equalizer's controls are grouped per filter (low and high cut, low shelf, each band, high shelf), so frequency, gain and width of a band stay together.
- The screenshots on the project page show the current version.

## 0.30.0

**Mastering, rebuilt.** The Mastering page is now a full mastering workspace:

- **Open a song** by dragging it in from the Explorer, with *Open…*, or with one click from the Library, Create music
  and the Studio (*File → Send song to Mastering*). Several songs as tabs, recent files.
- **Listen and compare:** play, click in the waveform to jump, drag to loop a region, zoom. **A/B** switches between
  the master and the original, played at the same loudness so you judge the sound, not the volume.
- **Built-in chain:** equalizer (with its curve over the live spectrum), compressor, three-band multiband compressor,
  stereo width and mono bass, and a **true-peak limiter** (4x oversampled, look-ahead) with a **Louder** control.
  Slots can be switched off, moved, added and removed; built-in and your own presets.
- **Loudness targets:** Streaming −14, Apple −16, Loud −9, Broadcast −23, Podcast −16 LUFS: *Reach* sets the song to it.
- **Meters, before → after:** integrated loudness (ITU-R BS.1770 / EBU R128), true peak, sample peak, loudness range,
  RMS, crest factor, clipping; live momentary / short-term loudness, true peak, gain reduction, stereo correlation,
  goniometer, spectrum and loudness over time.
- **Export:** WAV, AIFF, FLAC, ALAC, MP3, AAC, OGG and Opus, several at once; 44.1 to 96 kHz, 16 / 24 / 32-bit with
  dither; title, artist, album, year, ISRC, comment and cover picture; presets for streaming, CD, Bandcamp, hi-res,
  YouTube and more. What you hear while playing is exactly what is written to the file.
- The reference match (Matchering) is still there and opens its result as a new tab.

## 0.20.7

- **Voice previews take about half the time:** *Preview voices* now makes three takes of 10 seconds (before 20) with your first two lines. On the processor most of the time goes into turning each take into audio (the bar stands at 80 %), and that time halves with the length.

## 0.20.6

- **Fix: Ctrl+R did nothing in the installed app** (Record in the Ableton and Cubase layouts; Ctrl+Shift+R, Export in the Ableton layout, too). A helper meant to stop the page from reloading swallowed the keys before the app saw them; it is now only used during development.

## 0.20.5

- **Create music: the newest song on top.** When a run makes several songs or versions, the newest is now shown at the top of the results and the first at the bottom (each keeps its take number).

## 0.20.4

- **Voice previews: the voice alone, and faster.** *Preview voices* now makes three takes of the voice without music (a cappella), all singing your first lines, so the voices are easy to compare (before, a take could be only an instrumental intro). ACE-Step 1.5 loads the model once for all three takes instead of once per take; the same goes for several songs made in one run.
- **Fix: LoRAs greyed out with ACE-Step 1.5 turbo.** The Create page now asks the backend which model a LoRA fits, with the same check used to load it (PEFT folders, LoKr files, packs); only LoRAs made for ACE-Step v1 or the XL model are greyed out.
- **Fix: Ctrl+R records MIDI** also when a MIDI clip is selected or the Piano Roll was clicked last (before, it could start a microphone recording instead).

## 0.20.3

- **Fix: the AI chat with Gemini stopped with "Error code: 400" when it made a song.** Gemini 3 attaches a signature to every tool call and needs it back in the next step; the app dropped it. The tool call now goes back exactly as Gemini sent it. If a song has already started when an error comes, the chat still shows it with its progress, and errors show the provider's own reason instead of only the code.

## 0.20.2

- **Updates:** new versions are published by themselves as soon as they are ready. The app looks for one when it starts and then once a day (before: every 4 hours), so testers are not asked too often; Settings → Updates → *Check for updates* finds a new version at once.

## 0.20.1

- **The AI chat can use the app:** with every provider (Claude, ChatGPT, Gemini, Grok, Ollama and local servers that support tools) the assistant can now **make a song itself** ("make me an afro house track with female vocals"), check how far it is, list LoRAs, split stems, master a track, suggest chords and read the system info: the same tools the app offers over MCP. A song it starts shows its progress in the chat and, when ready, can go to the Studio with one click; it is saved in the Library. It uses the music model chosen in Create music.
- **Gemini 3.5:** the model list now offers Gemini 3.5 Flash and Pro; the older models Google switched off are replaced on start. **Fix:** the Gemini key and the local server address were not saved and were gone after a restart.
- **Fix: exports at 44.1 kHz.** ACE-Step 1.5 makes songs at 48 kHz, and *Export…* in the Library and the Stem Splitter kept that rate, so a platform rejected the file. Exports now use the rate from **Settings → Audio** (44.1 kHz unless changed; the setting did nothing before), converted in high quality; the export dialog shows the rate and can keep the file's own. File → Export audio uses the same setting.

## 0.20.0

- **Studio: automation in its own lanes.** The A button (or right-click → Show automation) opens **volume and pan as two lanes** below the track; each lane can be made small (▸ / ▾), switched to another value or closed, and more lanes (sends) can be added with +.
- **Studio: effects in every track (FX).** The FX button opens an effects lane: **EQ, compressor, delay, reverb, filter**, each with its settings, on / bypass and order. They are heard in playback and in the export. VST3 plugins will appear in the same place later.
- **Track colour:** right-click a track header (or click the colour strip at its left) and pick a colour.
- **MIDI recording:** the record button, **Ctrl+R** and the new **● Rec** in the Piano Roll record MIDI when a MIDI track is selected or the Piano Roll is open. What you play on the Piano Roll's keyboard or on a **MIDI keyboard** appears as notes right away, as long as you held the keys.
- **Create music – lyrics:** buttons insert **[Intro] [Verse] [Pre-Chorus] [Chorus] [Bridge] [Outro]** at the cursor; **Auto structure** turns stanzas into verses and choruses (a stanza that comes back is the chorus); lyrics without sections are structured automatically.
- **Create music – preview voices:** three short takes of your first lines with different voices (ACE-Step); **Use this voice** makes the whole song with that voice (its seed). Previews are not saved in the Library.
- **Create music – LoRAs per model:** the LoRA list shows the LoRAs that fit the chosen model; the others are greyed out with the reason (made for XL, made for ACE-Step v1).
- **AI chat: Google Gemini** (with your own key, free tier) and **Local server** (LM Studio, KoboldCpp, llama.cpp; on older AMD cards through Vulkan).
- **Top bar:** the position display shows bar . beat . sixteenth (1.1.1 = the start) and switches to minutes:seconds with a click. **Channel tab:** pan shows L / R and "Center".

## 0.18.13

- **ACE-Step 1.5 songs end where the music ends:** the end is now found relative to the song's own loudness (quiet reverb tails and hiss no longer leave about a second of "nothing"), and a song that already dies away is no longer faded out a second time; only a song that stops abruptly is faded.

## 0.18.12

- **LoRAs work with ACE-Step 1.5 turbo:** a LoRA made for ACE-Step 1.5 (a folder with adapter_config.json, or a LoKr file) is now loaded with its strength. Packs with several LoRAs in one folder (like "...-5-LoRAs") show each LoRA on its own. LoRAs for the larger XL model ("xl" in the name) and LoRAs of ACE-Step v1 do not fit the 2B turbo model: they are left out with a note, and a LoRA that fails to load never stops the song. One LoRA per song (the strongest).

## 0.18.11

- **ACE-Step 1.5: no empty bar at the end:** when the model ends the song by itself before the length asked for, the extra seconds were silence. The silence at the end is now cut (a quarter second of the decay is kept) before the fade-out. The backend log also shows what the model got (style, number of lyric lines, language), to find out why a song came without vocals.
- **Changing the tempo while the song plays keeps it playing:** pressing Enter in the BPM field stopped the music for the moment every synced song was stretched to the new tempo. The old sound now keeps playing until the new one is ready, then it switches over at the same place in the song, in time with the metronome (measured: every kick within 1 ms of its click before and after the change). The position is also counted in the old tempo up to the switch, so the song no longer jumps.
- **ACE-Step 1.5: a clear message when Windows runs out of virtual memory** ("the paging file is too small", error 1455). On the processor the model needs about 12 to 14 GB; with 16 GB RAM Windows covers the rest with its paging file, which is often set too small. The message now says how to fix it once in Windows (let Windows manage the paging file size, or set 16–32 GB).

## 0.18.10

- **The project tempo can be typed again:** the BPM field at the top took every key on its own, so typing "1" on the way to 128 was refused and the field jumped back. Now type the tempo and press Enter (or leave the field); decimals work (95.5), arrow keys and the mouse wheel change it by 1 (Shift: 0.1). The field is wider, so the whole tempo is visible.
- **Click or double-click anywhere in the Studio to move the playhead there** (snapped to the grid, Alt: free). A double-click on an empty audio track no longer opens the file dialog (use *Import audio…*); on a MIDI track it still makes a clip.
- **SYNC keeps a song tempo you corrected by hand:** the clip bar field is now called *Song tempo* (the tempo the song itself was made at) and shows the project tempo it plays at; SYNC used to measure again and put the measured tempo back.

## 0.18.9

- **Track height:** every audio and MIDI track in the Studio can be made higher or lower by dragging its lower edge with the mouse (36 to 320 pixels); a double-click on the edge sets the normal height again. The height is saved with the project.
- **ACE-Step 1.5 songs end cleanly:** the model renders exactly the length asked for and then simply stops, often in the middle of the music, so the end of a song seemed cut off. It now renders 5 seconds more and fades out over the last 3 seconds (a fade-out set under Advanced is used instead).
- **ACE-Step 1.5 shows its phase:** at 80 % it decodes the song into audio, which takes a few minutes on the processor without further progress. The progress now says so ("Decoding audio…"), so a standing bar is not taken for a hang.

## 0.18.8

- **Synced songs hit the beat exactly, from the first kick on:**
  - **Stretched beat by beat**, like the "Beats" warp mode of DAWs: a synced clip is cut at every beat of its grid and each piece is stretched on its own, starting exactly at its place. Every kick now lands within 1 ms of its beat. Before, whole songs over 90 s went through a phase vocoder that smeared every kick over about 60 ms and moved single beats by up to 40 ms ("it does not start exactly on the beat"); loops could be up to 15 ms off.
  - The metronome no longer misses the click on the first beat when the computer is busy at the start.
  - A clip that starts right on a kick keeps its full attack (the fade against clicks at the clip start is 2 ms instead of 6 ms).

## 0.18.7

- **Move the playhead by hand:** drag the blue playhead line (or the small triangle on top of it) to any point in the Studio, or click and drag in the bar numbers of the ruler. It snaps to the grid (Alt: free). While the song plays, playback jumps there when you let go. No more pressing Stop to get back.
- **Fix: "'charmap' codec can't encode characters" when making a song** (seen with ACE-Step 1.5): the AI backend wrote its log in the old Windows code page, and a single character outside it (a progress bar of block characters, an arrow, lyrics in Japanese) stopped the song. The backend and its helpers now write UTF-8 and never fail on a character.

## 0.18.6

- **Beat grid, checked against Mixxx and opendj:** a tempo is rounded to a whole (or half) BPM only when the song's kicks really sit on the rounded grid, as in those programs. Before, a song at 124.07 BPM was rounded to 124 and was 50 ms off after three minutes; now it stays at 124.07 (on test tracks within 1–2 ms over three minutes).
- **Warning for songs with an unsteady tempo** (live playing, a drummer without a click): Sync now says which clips should be checked by ear, instead of syncing them silently with a grid that drifts in and out.
- **ACE-Step 1.5 install, third fix:** ACE-Step asks for an old setuptools (<72) while current PyTorch needs a new one (≥77), so pip could find no solution once PyTorch was held. That requirement is now skipped (both versions work). If torchvision still does not match PyTorch ("operator torchvision::nms does not exist"), it is removed: it is only used by training tools, not for making music.
- **Sync several clips together:** select songs, loops or stems in the Studio (Ctrl/Shift+click, drag a frame or Ctrl+A), then click **Sync together** in the selection bar, **AUTO SYNC**, the toolbar's *Sync … selected* or *SYNC the selected clips together* in the right-click menu. Every clip is stretched to the master BPM and beat 1 of each one is put on the same bar line, so they all start together and stay in time. If a song has an intro before its beat 1, all clips move to a later bar so no intro is cut off.

## 0.18.5

- **ACE-Step 1.5 install, second fix:** one of its packages made pip replace the installed PyTorch with an older one that no longer matched torchvision ("operator torchvision::nms does not exist"). PyTorch is now held at its installed version while the packages are installed, a broken PyTorch is repaired by *Install selected*, and torchao / torchcodec are left out if no version of them fits.
- **Beat matching and AUTO SYNC rebuilt like DJ software builds a beat grid:**
  - **Whole songs are synced too.** The Studio stretched only files up to 90 seconds; longer songs kept their own tempo next to the synced grid and drifted away from the metronome ("every song a little different"). Long files are now stretched on the AI backend to the project tempo, exactly to the length the grid expects.
  - **Exact tempo:** after the beat tracker, the tempo is fine-tuned over up to four minutes of the song (the tempo at which its attacks line up best), so 124 is 124 and not 123.6, and real in-between tempos such as 127.3 stay as they are.
  - **Exact phase:** the grid sits on the kick, not on loud off-beat hi-hats (beat trackers often lock half a beat off), and on the attack itself, not a few milliseconds before or after. On test tracks within 1–7 ms (before: up to half a beat).
  - **Bar sync:** the downbeat (beat 1 of a bar, found by its low-end attack) is put on a bar line of the project, not just on any beat.
  - Songs saved earlier are measured again when they are synced (only loops keep their stored tempo).

## 0.18.4

- **ACE-Step 1.5 installs on Windows:** its package list asks for *nano-vllm* (its language model runtime, not on PyPI) and a CUDA build of PyTorch pinned to its own server, so pip stopped with "No matching distribution found for nano-vllm". The install now takes the list without these (the music part used here does not need them), installs PyTorch for your PC, and checks that ACE-Step 1.5 starts.

## 0.18.3

- **Resizable Studio and panel:** drag the line between the Studio and the panel below it (mixer, piano roll, ...) up or down; double-click resets it. The Studio now takes all the height the panel leaves.
- **New-track zone in the Studio:** under the last track there is always a dashed "+ Drag a clip or an audio file here for a new track" area; it lights up while you drag a clip there.
- **Split into stems in the Studio** shows its progress next to the toolbar and uses the graphics-card models when *Fast vocal separation* is installed (else Demucs Fast); the message says where the stems are (new tracks at the bottom, in a group).
- **Piano Roll: select several notes:** draw a frame with the *Select* tool (or Shift+drag with any tool), Shift/Ctrl+click adds or removes a note, **Ctrl+A** selects all notes (after a click in the Piano Roll). Selected notes move and get deleted together, and *Quantize* acts on all of them.
- **Only one app at a time:** starting AI Music Studio again now brings the open window to the front. Before, every start ran its own AI backend (the logs showed three at once), so stem splits and songs waited on each other.
- **ACE-Step 1.5 repair:** its environment lacked NumPy, so it never started. *Install selected* now installs NumPy and checks that ACE-Step 1.5 really starts; the error message says how to repair it.
- **No more hard distortion:** a safety limiter at the end of the master stops many notes or loud clips together from clipping.

## 0.18.2

- **Every new clip gets its own track:** *Studio: synced* / *as is* in the Samples tab no longer put every sample onto the selected track; like *Add to project* in the Library, each one now gets a new audio track.
- **Stem Splitter can be cancelled:** *✕ Cancel* next to the progress bar stops a split (the fast modes at once, Demucs after its current chunk). A split that waits for an earlier one still running now says "Waiting for the previous split to finish…" instead of sitting at 0 %.
- **Drag a clip below the last track** in the Studio: a dashed frame shows "Release here: new audio track" (or MIDI track), and on release the clip moves onto a new track of its kind.
- **Test plan** for systematic testing: [docs/TESTPLAN.md](docs/TESTPLAN.md) (German).

## 0.18.1

- **Stem Splitter: "4 Stems on the graphics card":** vocals, drums, bass and other with four small MDX-Net models that run on the graphics card like *Vocals + Instrumental* (AMD / Intel through DirectML, also the R9 290, and NVIDIA). Much faster than Demucs *Fast* on these cards, a little less clean than *Balanced*. Uses the same *Fast vocal separation* engine; the models download on the first split.
- Release pages show the changelog and the install notes; the donation link is only on the project page ("Buy me a coffee").

## 0.18.0

- **Stem Splitter: "Vocals + Instrumental (fastest)":** a new mode with an MDX-Net model (through audio-separator) that is much faster than Demucs, ideal for karaoke and acapellas. It uses the graphics card on AMD and Intel (DirectX 12 through DirectML, also older cards like the R9 290) and on NVIDIA (CUDA), and falls back to the processor. Install it once in Settings → AI Engines → *Fast vocal separation*; it has its own environment and does not touch the others.
- **Waveform previews:** in the Library (My tracks, Stems, Samples) the real waveform appears under what is playing, and the stem mixer shows the waveform of all stems; click or drag in it to jump anywhere, with the time so far and the length.
- **Demucs "Fast" is quicker:** fewer overlapping chunks (10 % instead of 25 %), with hardly any audible difference.

## 0.17.0

- **Stem mixer in the Stem Splitter:** after splitting, play all stems together and set **Solo**, **Mute** and the **volume** of each stem while listening (double-click a slider: 100 %).
- **Export remix:** mixes the stems you hear at these levels into one file (WAV, AIFF, FLAC or MP3). Mute *Vocals* for a karaoke version, *Drums* for a version without drums; the file is named after what was left out.
- **Audio → MIDI:** *→ MIDI* on a stem (vocals, bass, piano, guitar, other) turns its melody into notes on a new MIDI track and opens it in the Piano Roll. Needs *Audio → MIDI (basic-pitch)* in Settings → AI Engines.

## 0.16.3

- **Stem Splitter with a progress bar:** percent, what it is doing, the time so far and about how long is left. The split runs in the background, so the app stays responsive (also the Studio's *split clip*).
- A hint explains the speed: *Balanced* runs 4 models one after the other; on the processor (also with AMD / Intel graphics, which Demucs cannot use) *Fast* is about 4 times quicker.

## 0.16.2

- **Stem Splitter fixed:** with current PyTorch versions every stem came out as an empty file (shown as "Ready to export"), so *Save to library* said "There were no stem files to save". Audio is now read and written without torchaudio's file functions, the stems keep the song's own level, and a missing Demucs or a failed split shows its reason instead of empty stems.
- **Export:** an empty file now says so instead of "Format not recognised".
- **Library → Stems:** *Open Library → Stems* in the Stem Splitter now opens the Stems tab, and *My tracks* points to the Stems tab when stems are saved.

## 0.16.1

- **Support the project:** Settings → About has a *Donate with PayPal* button, next to the GitHub star. Everything stays free.
- **Cloud Rendering (Pro)** appears in the menu as *Coming soon*: an optional paid extra that renders on fast NVIDIA graphics cards in the cloud. Everything you have now stays free and local.

## 0.16.0

- **Stems are kept and exported properly:** after splitting, *Save to library* puts the stems into their own folder in the Library (tab *Stems*, grouped by song, with tags and tempo). *Export…* writes every stem as its own file in the format your DAW wants: WAV 16/24/32-bit, AIFF, FLAC or MP3.
- **Library with tabs and search:** *My tracks* (songs and loops from Create music, imports), *Stems* and *Samples*. Search by name, tag or BPM (`124`, `120-130`). Tags can be set when creating (Create music → Tags), when saving stems, and later on every item. Every item can be exported. Samples can be copied into the Library (*+ Library*).
- **Loops stay in sync:** loops go into the Studio with their exact tempo and beat 1 at the file start, so AUTO SYNC and *Sync all* no longer measure them again and nudge them off the grid.
- **Cancel stops within seconds:** a model that cannot stop in time (ACE-Step on the CPU) makes the AI engine restart itself.
- **Updates no longer ask you to close the app:** the AI engine and its workers are ended before installing.
- **More graphics cards:** MusicGen medium and large run on AMD / Intel cards with 8 / 16 GB through DirectML (small on any DirectX 12 card).
- **AI assistant: Grok (xAI) and Ollama.** Ollama runs a model on your own PC: free, no account, no key.
- **Settings → About:** project, links, and a request for a GitHub ⭐. Vocal Editor, AI Instruments, Karaoke Export and Video Composer show "Coming soon" until they are finished.
- Windows *Settings → Apps* shows the description, project page and help link.

## 0.15.1

- **Copying text works again:** since 0.14.2 Ctrl+C, Ctrl+A, Ctrl+V and Ctrl+X were taken by the Studio everywhere, so log texts could not be copied. They now copy clips only in the Studio, piano roll and mixer, and never while text is selected or a dialog is open.
- **Right-click menu for text:** Copy / Cut / Paste / Select all on selected text and in text fields.

## 0.15.0

- **ACE-Step 1.5 turbo (experimental): songs with vocals also without a suitable graphics card.** The 2B turbo model needs only 8 steps and runs "DiT only" (without its language model), the mode the project recommends for small machines. On the processor it is slow but works with 16 GB RAM; with an NVIDIA card choose the CUDA variant of PyTorch. Install: *Settings → AI Engines → ACE-Step 1.5* (needs Python 3.11 or 3.12 and Git; the model, about 10 GB, downloads on the first song). Written from the project documentation and not yet tested on real hardware.
- **Code signing prepared** (SignPath Foundation): the release workflow signs the installer as soon as the project is approved.

## 0.14.4

- **MusicGen makes several clips side by side on the CPU:** with more than one song or variation, up to 4 clips are rendered together in one pass (as many as the free memory allows). One clip alone keeps the processor busy only in short bursts, because MusicGen writes one token after the other; clips side by side share every step, so all cores have work and several clips take far less than that many times as long. The graphics card path (DirectML) still makes them one after the other.
- Install notes explain the Windows SmartScreen warning of the unsigned installer.

## 0.14.3

- **The CPU is used fully** when a model runs on the processor: the AI now computes on all CPU threads (hyper-threads included) instead of one per core, and the AI backend runs at below-normal priority so the app and Windows stay responsive. `AMS_CPU_THREADS` still sets another number.
- **Loop titles** say what they are: "Deep house – Loop 124 BPM 4 bars" (in the library and as the track name in the Studio).

## 0.14.2

- **Copy, cut and paste in the Studio** (Ctrl+C, Ctrl+X, Ctrl+V, in the Ableton and the Cubase layout): pasting puts the clips at the playhead and moves the playhead behind them, so pressing Ctrl+V again lines up copies without a gap (ideal for loops). Clips from one track go onto the selected track. Ctrl+D with several clips duplicates all of them.
- **Shortcuts no longer go dead** after choosing a value in a drop-down list (Grid, Count-in, ...) or clicking a button: Space, Ctrl+C and the rest work at once. Space also plays and pauses while a number field (BPM) has the focus.
- Undo no longer leaves a deleted clip selected (Ctrl+X or Delete did nothing afterwards).

## 0.14.1

- **Faster on the CPU:** the AI used at most 4 CPU threads (a 6-core/12-thread CPU sat at about 25 %). It now computes on one thread per physical core (all cores of CPUs without hyper-threading, minus one on CPUs with up to 4 threads). Set the environment variable `AMS_CPU_THREADS` to choose another number.

## 0.14.0

- **Create loop** in Create music: a loop of exactly 1, 2, 4, 8 or 16 bars that starts on beat 1 and repeats seamlessly. The generator renders a little more music than needed; the loop is cut on the beat grid of the tempo the model really played, and the music after the loop end is crossfaded into its start, so copies placed one after the other (Ctrl+D in the Studio) play endlessly without a gap or a click. Loops go into the Studio synced to the project tempo and are saved as FLAC/WAV without fades.

## 0.13.1

- **Cancel button in Create music** (and a ✕ next to the progress in the status bar): stops a running or waiting generation at the next step. External workers (DiffRhythm, the DirectML graphics-card worker) are stopped at once. Songs that were already finished stay in the library.

## 0.13.0

- **Studio works like Ableton and Cubase:** drag a loop in the ruler (seamless wrap), markers and cycle markers, tempo and time-signature changes, multi-select and consolidate, crossfades, volume/pan automation lanes, reverb/delay return tracks with per-track sends, group tracks, loop recording into take lanes with comping, warp markers, count-in, punch in/out, a channel tab, split a clip into stems from the right-click menu, quick export.
- **Shortcuts** for all of the above in both the Ableton Live 12 and the Cubase layout (Settings → Shortcuts).
- **Create music** is translated into German and warns *before* rendering when the chosen model cannot sing.
- **Vocals fix:** lyrics sent to ACE-Step now always carry a vocal tag and a structure tag, which should stop typed lyrics from coming out as an instrumental (still to be confirmed with the real model on an NVIDIA PC).
- **Detailed log for beta testers** in the Feedback dialog (on/off, copy, save as file).
- AI engines are no longer shown as "not installed" when they are.
