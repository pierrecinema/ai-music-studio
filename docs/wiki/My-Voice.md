# My Voice

Make a voice profile of **your own voice** and let a song be sung with it.

🎬 **Video (2 minutes):** [Free AI Voice Cloner tutorial](https://www.youtube.com/watch?v=a7gzMFH3cPk)

## Make a voice

1. Open **My Voice** in the sidebar and press **Make a new voice**.
2. Choose your microphone. Record in a quiet room, the microphone about a hand away, and keep the level meter in the green part. The app listens to the chosen microphone at once: the meter moves and a line says whether the microphone works.
   - **Microphone volume** (since 1.0.192): the slider under the meter. Turn it up when the bar hardly moves, down when it gets red. The app remembers it for each microphone; double click sets 100 %. If the app says that the microphone itself is overloaded, move further away or turn it down in the sound settings of your computer.
3. Choose how detailed the recording should be:

   | | Time | Sentences | Notes (each on five vowels) |
   |---|---|---|---|
   | **Short** | about 3 min | 6 | 4 |
   | **Medium** | about 5 min | 12 | 6 |
   | **Detailed** (recommended for singing) | about 7 min | 20 | 8 |

4. **Read the sentences** aloud (press **Record** and read). **Continue** or the **space bar** keeps the sentence, shows the next one and records it at once. **Again** repeats the sentence, **Pause** stops, and **Listen** then plays the take. The sentences are in the **language of the app**. The app warns you when a take is too loud, too quiet or noisy, and you can record it again. At least 4 sentences are needed; **Straight to the singing** skips the others.
5. **Sing up the stairs:** press **Start singing**. The app plays a note and shows for three seconds which vowel comes next, with a countdown: only listen and read. When the bar runs, sing the same height. Every note comes on five vowels, "aaah", "oooh", "uuuh", "eeeh" and "eeee" (since 1.0.195), then it goes one step higher by itself, from the lowest to the highest.
   - **Call, do not sing nicely** (since 1.0.191): loud, as if to somebody across the street. Songs need strong high notes, and a soft, thin voice up there often sounds like somebody else. When an "aaah" was very soft, the app says so and records it once more.
   - The notes are chosen from the height of your speaking voice, so a deep voice gets deeper notes than a high one.
   - **Too high for me** leaves out the rest. Press it too when your voice gets thin. What you sang is kept.
   - Off-key does not matter: the app learns the sound of your voice, not the melody. Loud is good, but it must not hurt.
   - Click a step to hear yourself or to sing that note again. A yellow step was too quiet, too loud, too soft or not heard.
6. Give the voice a name (and its type, or let the app find it out) and press **Make the voice**. The singing can be left out, but it matters for sung songs.
7. If the voice exchange is installed, the **training** starts by itself (see below).

## A voice from an audio file

Since 1.0.201 you can use a recording you already have, without reading sentences and without training.

1. **My Voice** → **Voice from an audio file** → **Choose audio file…** (WAV, MP3, FLAC, M4A and others; several files of the same voice are possible).
2. Confirm that it is **your own voice, or that you have the permission of this person** to use it. Without that no voice is made.
3. Press **Make the voice**. You can choose it at once in Create → Singer, or press **Test sung**.

- Best is a clear recording of **one person, without music and echo**, 30 seconds to 2 minutes. At least 8 seconds of voice are needed. Take the vocals out of a song with the [[Stem Splitter]] first.
- Long pauses are left out. The first 15 minutes of a file are read, up to 25 seconds are used at once and up to 150 seconds for a training.
- **🎓 Train the voice** later makes it sound more like the person. With **🎵 Add singing** the person can add sung notes.
- The file stays on your PC.

## Train the voice

The voice exchange learns your voice from the sentences and notes you recorded. The result then sounds more like you than without the training.

- A new voice is trained at once. For a voice you made earlier press **🎓 Train the voice** on its card: **no new recording is needed**.
- It is done **once per voice**, on your PC; nothing is uploaded. The card shows the percent and the time left. The learning itself stops after 5 to 6 minutes at the latest: a slow PC makes fewer steps instead of taking longer. Loading the models and listening to the recording come on top.
- You can leave the page meanwhile. **Cancel** stops it; the voice then stays as it was. Songs that need the voice exchange wait until the training is over.
- A trained voice shows **✓ trained** and is used everywhere by itself: *Test sung*, Create → Singer and 🎤 Change the voice, with NVIDIA and AMD cards and on the processor.
- **Best setting** (since 1.0.185): after the training the app turns a few sung examples into your voice, measures which setting sounds most like your recording without getting hoarse, and uses it for sung songs. The card then shows the **likeness** in percent: a stranger reaches about 30 to 45 %, about 65 % or more is good. High singing always gets less, even your own. Since 1.0.187 it is measured with two different singers at the height a new song would have, and since 1.0.188 with the octave described below, so older values cannot be compared: measure again. It runs in the background for some minutes, and songs go first. For a voice trained earlier press **🎯 Find the best setting**. It needs a graphics card that does the voice exchange.
- **🎵 Add singing** (since 1.0.188): adds sung notes to a voice that exists, in about 4 minutes. The sentences are kept. Press **Add to the voice** at the end: the voice is trained again with the old and the new recordings. **Export** the voice first if you want to be able to go back.
- Since 1.0.178 the training uses **everything you recorded**. A voice made earlier has only a short recording: make it new for the better training.
- **Export** takes the training and all recordings along, so that the other PC does not have to do it again.
- The training needs about 4 GB of free memory: close big programs if it stops.

## Use it

- **Create → Singer:** your voices are in the group **My voices**. The music model makes the song first, then its vocals are turned into your voice (the voice exchange, Seed-VC; install it in Settings → AI Engines → Voice exchange). The line under the song shows the percent, the part, the step and the time left. The model's own take is put into the library first ("… (before the voice exchange)"), so nothing is lost if you stop.
- **Best way to a good song:** make songs with *Singer: None* until you like one. Then press **🎤 Change the voice** under that take (or in the [[Library]]), and there **only this one** next to your voice in **Choose the voices**, then **Excerpt with …** (about 12 seconds) or **Whole song with …**. The music stays exactly the same, only the voice changes. With a Singer chosen beforehand the music model makes another song.
- **Voice exchange quality** (Create, with a Singer chosen): **Auto** takes Normal where a graphics card does the voice exchange and Fast without one. You can also choose it when you change the voice of a finished song. **Fast** 10, **Normal** 25, **Best** 40 steps: more steps take longer and come closer to the voice.
- **Level:** the new voice follows the level of the original singer line by line (since 1.0.202). A song changed with an older version may have lines that are too quiet or too loud: change its voice again.
- **Test sung** on a voice card turns a 4 second sung example into your voice. It is quick with an NVIDIA graphics card and takes some minutes on a processor (**Cancel** stops it). The sample is stored: the next click plays it at once, **↻** makes it new.
- **AMD graphics card (Windows, experimental):** the voice exchange runs over **Vulkan**, also on older cards. Tick **Voice exchange** in Settings → AI Engines and press **Install selected** (3.1 GB, once). The progress line then starts with "Graphics card" (at the end of the line up to 1.0.171). If the card fails, the processor goes on; after two failures the card is not used until you install the voice exchange again (for example after a new graphics driver). On **Linux** AMD and Intel cards are tried by themselves (Vulkan).
- **Update:** the app replaces the program for the AMD card by itself at the start when a new version needs it (22 MB; the 3.1 GB stay).
- **Voice type** (male / female): the song is first sung by a model singer of this type. A wrong type sounds squeaky or too deep.
- **Rap and singing** (own voices): the app finds out by itself which one it is. A **rapped** song is moved to the height of your own speaking voice, up to 8 semitones. A **sung** song stays in the key of the music and is moved by a whole octave only when it lies far above or below your voice (since 1.0.188 already from 10 semitones above your speaking pitch, if it does not get too deep then; **Pitch +** on the card keeps it up), and so does a rap song with a sung hook. For this the prompt or the tags of the song have to say rap, hip hop, trap or similar. **Spoken and called out voices** (since 1.0.226), such as an announcement or a countdown, are moved towards the height of your speaking voice, up to an octave: when the prompt or the tags say spoken word, speech, talking, shouting, countdown or similar, or when the lyrics are a countdown.
- **New songs** (Create → Singer, since 1.0.180): a sung song that was just made is moved to the height where your voice sounds most like you, about 6 semitones above your speaking pitch: the whole song by up to 4 semitones, and the singing by an octave if needed. The drums stay as they are. It does not happen when you choose a **key**, for remixes, after **Pitch − / +**, or when you change the voice of a finished song.
- **Pitch − / +** moves the singing by a whole octave, for a voice that sounds far too high or too deep.
- **Rename:** the **✎** button on a card gives the voice your own name.
- **Another PC:** **Export** on a voice card saves it as one `.amsvoice` file; copy it over and use **Import a voice file…** there.
- Your voices do not sing notes in the [[Vocal Editor]]; they change the voice of a finished song.

## Online voice (ElevenLabs), optional

A paid service of another company, with your own account. It is quick on every PC, also without a graphics card.

**What is sent:** when a song is sung by an online voice, its **vocals** go over the internet to ElevenLabs and cost **credits of your account**. The music and the lyrics are not sent. The recordings of My Voice are sent **only when you clone a voice** (below), after you agreed. The privacy rules and prices of ElevenLabs apply.

1. Make an ElevenLabs account (elevenlabs.io) and create an API key there. The key needs the permissions **Voices** (read and write) and **Voice Changer**; **Voice Generation** for described voices; **User** (read) only shows your credits in the app.
2. **My Voices → Online voice (ElevenLabs):** paste the key and press **Connect**. The key is stored only on this PC.
3. Get a voice in one of four ways. It becomes a card with ☁:
   - **Voice library:** the public voices of ElevenLabs. Search by name or style, or filter by singers, rappers, gender, age and language. ElevenLabs has no list of singers and rappers, so the app shows the voices whose name or description says so. **▶** plays an example (no credits), **Add** puts the voice into your account and your voices. Voices with a price of their own are left out. ElevenLabs may ask for a paid plan to use library voices.
   - **My account:** the voices you already have at ElevenLabs. If you made **collections** on elevenlabs.io, choose one on the left to see only its voices. **↻** reads the account again.
   - **Clone a voice:** ElevenLabs makes a voice from a recording you made in My Voice; no new recording is needed. The recording is **sent to ElevenLabs**, so you have to confirm that it is your own voice or that the person agreed.
   - **Describe a voice:** write how the voice should sound (English works best), listen to the suggestions and keep one. This costs credits.
4. **Test sung** sends a 10 second example. Then choose the voice in **Create → Singer → My voices**, or under 🎤 **Change the voice** of a finished song. Online voices have a ☁ and "(ElevenLabs)" behind the name.

The Stem Splitter must be installed (it separates the vocals from the music on your PC). **Disconnect** removes the key from this PC. **×** on the card only takes the voice off the list; it stays in your ElevenLabs account.

| Message | What to do |
|---|---|
| ElevenLabs does not accept the key | Check the key on elevenlabs.io, or make a new one |
| The key lacks a permission | Allow Voices (read and write), Voice Changer and Voice Generation for the key |
| No free place for another voice | Delete a voice on elevenlabs.io |
| ElevenLabs wants to check this voice first | Confirm the voice once on elevenlabs.io |
| Credits are used up, or the plan does not include this | Look at your plan on elevenlabs.io |
| It takes the vocals for a protected song | ElevenLabs refuses such vocals; use a voice computed on your PC |

If ElevenLabs cannot be reached, the song keeps the voice of the music model.

## What to expect

You do not have to be able to sing: the music model sings in time and in tune, and the voice exchange lays the **sound of your voice** over it. Melody, words and the way of singing stay those of the model's singer.

- It comes closest when that singer is already near your voice: the same sex and about the same height.
- Vocals with a lot of reverb, choirs or doubled voices are harder.
- Always change the **original** song, not one whose voice was changed already.
- **Judging your own voice is hard**, because you normally hear it through your bones too. Play your recording and then the song to someone who knows you and ask who is singing.

## Good to know

- **A finished duet with two voices** (since 1.0.245): *Library → Change the voice* shows the box **Duet: both voices** when the song was made as a duet or its lyrics have tags like [Verse 1 - Female] and [Verse 2 - Male]. Choose a voice for the man and one for the woman and press **Whole duet**. If the man and the woman really sing a part at the same time in the original, that part sounds less clean: two voices at once are hard to change. The song *(before the voice exchange)* that the app keeps is the best start.
- **The PC or the app stopped during a voice exchange?** Open **Create**: below the takes it says that the voice exchange was interrupted. **Finish the exchange** goes on with the song, **Discard** forgets it. On AMD graphics cards every finished piece of the singing (up to 45 seconds) was kept, so only the rest is done (since 1.0.244). The song without the new voice is in the library in any case.
- Everything stays on your PC, except when you choose an online voice (see above). Delete a voice with **×** (the app asks first).
- Please use only your own voice or a voice you have the permission to use.
- How close the result is depends on your recording. Tell us how it sounds.
