# Library 🎵

> 📍 **In the app:** left menu → 🎵 Library &nbsp;·&nbsp; [[Home]] &nbsp;·&nbsp; **click an option below** for the detailed description

![Library](https://raw.githubusercontent.com/pierrecinema/ai-music-studio/main/docs/screenshots/library-v1.png)


Everything you made or collected, kept with its tempo. Files are stored in `Music\AI Music Studio`. Three tabs:

### Options

<sub>Click a line to open the detailed description.</sub>

<details>
<summary><b>My tracks</b> &nbsp;<sub>Songs and loops from Create Music and files you added.</sub></summary>

Songs and loops from [[Create Music]] and files you added. Each song shows its full name, the details below it and its buttons in a row underneath; the list uses the whole width of the window (more room when the AI assistant is closed).

| Button / control | What it does |
|---|---|
| **▶** | Plays; the real waveform appears below. Click or drag in it to jump |
| **Search** | by name, tag or BPM: `124` finds 123–125 BPM, `120-130` a range; click a tag to show everything with it |
| **☆ Favourite** | marks the song |
| **Rename** (or double-click the name) | renames it |
| **Tags** | genre, mood or anything to search for. Type a tag and press **Enter** (or a comma): it becomes a box, **✕** removes it. **Used before** shows every tag you have used; one click adds it to the song, and typing narrows the list. **✕** on a tag that no song has any more makes the app forget it |
| **Add to project** | puts it into the [[Studio]], always on a **new audio track** (at bar 1, or at the playhead) |
| **⇄ Remix** | opens the song in [[Create Music]] on the **Remix** page, to make a club version of it |
| **Mastering** | opens the song in [[Mastering]] |
| **Stem Splitter** | opens the song in the [[Stem Splitter]], ready to split |
| **🎤 Change the voice** | sings the song with another voice, for example your own or an ElevenLabs voice you added ([[My Voice]]); the music stays the same. Tick the voices under **Choose the voices** (**only this one** ticks a single voice), then **Excerpt with …** (about 12 seconds each, or the part you mark by dragging over the waveform) or, with one voice ticked, **Whole song with …** at once. You see how far it is, and it runs on when you go to another page. The new song is saved here next to the old one. Works for every song with vocals, also for older ones and files you added. Needs the Voice exchange (Settings → AI Engines) |
| **Export…** | saves a copy as WAV 16/24/32 bit, AIFF, FLAC or MP3 in a folder you choose |
| **Show file** / **Open folder** | opens Windows Explorer there |
| **Start on beat 1** / **Restore original** | cuts the lead-in of an older song so it starts on beat 1; the original is kept and can be restored |
| **Delete** | removes it from the library (**Delete file** also from the disk) |
| **Add files to the library…** | adds your own audio files |

</details>

<details>
<summary><b>Stems</b> &nbsp;<sub>Stems saved from the Stem Splitter, grouped by song:</sub></summary>

The **Stems** tab holds stems saved from the [[Stem Splitter]], grouped by song; a set shows its date and time. For each stem you can **play** it and give it **tags**. **Add to project** puts the stems on new tracks in the [[Studio]] (one track per stem). **Export all…** writes every stem as its own file into a folder you choose.

</details>

<details>
<summary><b>Samples</b> &nbsp;<sub>Your sample folders (nothing is copied, the files stay where they are).</sub></summary>

Your sample folders (nothing is copied, the files stay where they are).
- **Ableton Live found on this computer → Use this library**, or **Add folder…** for any folder; **✕** removes a folder from the list.
- Search by file and folder name, **▶** preview with waveform and seeking.
- Tempo is read from the name ("130 bpm"); **BPM?** measures it.
- **Studio: synced** puts the sample at the playhead on a new track and stretches it to the project tempo (pitch stays). **Studio: as is** puts it in unchanged. One-shots (under 1 second) are never stretched.
- **+ Library** copies it into *My tracks* (searchable, with tags, exportable).

</details>

<details>
<summary><b>Prompt and lyrics of a song</b> &nbsp;<sub>📝 Prompt & lyrics under a song shows the prompt (style), the lyrics and the seed it was made with.</sub></summary>

*📝 Prompt & lyrics* under a song shows the prompt (style), the lyrics and the seed it was made with. *Copy* puts each of them on the clipboard. The seed is there even when it was set to *Random*: the same seed with the same settings gives practically the same song again, another one a new version; *Use again in Create music* opens Create music with both filled in, to make a new version.

**More like this:** *✦ More like this* under a song opens Create music with its prompt, lyrics and all settings, but with a random seed: every press of *Create* makes a new song in the same style. To make the very same song again, use *Open in Create with all settings* below, which keeps the seed.

**Open in Create with all settings** (songs made since 1.0.8): the app saves every setting of Create music with the song (model, steps, length, tempo, key, language, voice, LoRAs, Source Track, format and the advanced values). The button opens Create music with all of them, with the song's own seed, ready for one new take: change what you want and render again. The line *Settings* under the song shows the most important ones at a glance. Older songs only have the prompt, lyrics and seed (*Use again in Create music*). A Source Track or LoRA that was moved or deleted must be chosen again.

</details>
