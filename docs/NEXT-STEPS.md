# Next steps and working notes

Kept for the next working session (also read by Claude: see CLAUDE.md). State: version 0.98.6, 2026-11-23.


## Order (owner, 23.12.2026)

1. **Now: singing with your own voice.** 1.0.173 has the voice training; the owner tests it on the Radeon R9 290 (time, sound). Then version 1.1 with its two videos. **Owner, 27.12.2026: the big version is called 1.2.0 (this list still says 1.1); first the voice swap test, then the voice cloner video and 1.2.0.** **Videos, order (owner, 27.12.2026):** (1) tutorial "Free AI Voice Cloner" (**online since 27.12.2026: https://www.youtube.com/watch?v=a7gzMFH3cPk**; rack look, two songs, each original and own voice, zoom on the button that is pressed, a scene for producers about "Voice from an audio file"); (2) a tutorial only about the **Settings**, every menu item in Settings explained one by one (the next tutorial; content fixed by the owner on 28.12.2026, see *Settings tutorial* below); (3) the 1.2 video with all news since the 1.1 video.
2. **First step after the voice: the mastering analysis without autopilot** (issue #428, told gntaxxl-cpu there on 23.12.2026: after 1.1, no fixed date). It only shows what is wrong and where; the user corrects just that spot. In steps:
   - a list of the problem spots with timestamps, a click jumps to the spot; show the owner 5 layout proposals first;
   - checks in the order gntaxxl-cpu named: frequency balance per band, low end and mono stability, then the technical checks (inter-sample peaks, clicks, transients, phase of the upper bands);
   - masking between separate tracks later, in the Studio. They mostly analyse finished stereo mixes.
   - **the same analysis goes into the Mix section too** (owner, 24.12.2026: decided; wish of gntaxxl-cpu): build the checks once and use them in Mastering and in Mix. Order they named for the mix: frequency balance of the whole, clashing tracks / masking, phase, LUFS per track, stereo balance. New there: masking and the level per track, because Mix has the separate tracks.

**Videos for 1.1: use HyperFrames** (owner, 24.12.2026; HTML rendered to MP4, Apache-2.0, github.com/heygen-com/hyperframes). It is gone when a cloud session ends; again: clone the repository, copy `skills/hyperframes`, `hyperframes-cli`, `hyperframes-registry` and `media-use` to `~/.claude/skills/`. Run it with `HYPERFRAMES_NO_TELEMETRY=1` and `--cli-version 0.10.67` (tested: 4 s in Full HD rendered in 18 s). No usage notes to HeyGen, no paid HeyGen functions without asking.

## Settings tutorial: content (owner, 28.12.2026)

All 14 pages in Settings, in this order. Style as in the voice cloner video (rack look, zoom on the button that is pressed).

1. **General:** language, and *Interface size* (zoom) for small screens; shortcut Ctrl + plus / minus / 0.
2. **Plugins:** install a plugin, add a plugin folder, search for plugins, show the installed ones.
3. **AI:** for every service, show briefly where the API key comes from and how to make one; where it cannot be shown, describe it. On the page: Claude, ChatGPT, Gemini, Grok (own keys), Ollama and a local server (free, no key). The ElevenLabs key too (it is entered with the voices).
4. **AI Engines:** explain each one: what it is for, how to install it, what the log must say afterwards, possible error messages and what they mean.
5. **Hardware:** above all the part with the log.
6. **Models:** choose the model folder, for example on another drive.
7. **Keyboard shortcuts:** and how to set a key of your own.
8. **Audio:** the page and every setting on it.
9. **MIDI:** and how to teach it a key or fader of a device (*Learn*).
10. **MCP:** how to add it to Claude, and how it is with ChatGPT.
11. **Appearance:** show all 3 looks (Dark, Light, Hardware rack).
12. **Updates:** the app looks once a day by itself, or by hand with the button.
13. **Help:** then show the links or the wiki page.
14. **About:** mention a star on GitHub or a small donation to the developer.

**Names on the screen** (owner, 28.12.2026): show the name of each setting briefly as text in the picture, and use the same names as the YouTube chapters, so that viewers who look for one function find their place at once.

To settle before the script is written:

- Never show a real key, e-mail address or user name in the pictures (owner, 28.12.2026: keys only as dots ••••••••, no letters or digits, also on the pages of the services; sign-in pages without an account).
- ChatGPT and MCP: the app's server only runs on the own PC (`http://127.0.0.1:38765/mcp`). Check on the current OpenAI pages whether ChatGPT can reach such an address or only servers on the internet, and say in the video what is true.
- **One video for everything** (decided by the owner, 28.12.2026; not a second one for the AI Engines). So that it does not get too long: YouTube chapters for every page, the 19 engines in five groups (songs; stems and mastering; voices; instruments and MIDI; extras), one installation shown from start to end with its log, then the most common error messages with their solution.

## Singing with the own voice: what was tried (24.12.2026)

The owner: rap is great, singing "does not sound like me at all", still a little vocoder. A finished song must stay as it is (no transposing); the key may only be chosen when a new song is made. Their first recording had only 5 s of singing. Measured on two sung vocals (similarity = resemblyzer, harmonic part 0.57 in the original):

- training at half strength 0.79 / 0.58, full 0.82 / 0.50; training with recordings raised by calculation: no gain; a raised recording as the reference 0.74, only "la" as the reference 0.72;
- OpenVoice V2 pulls the melody down to speaking height: unusable. Voicebox only has text-to-speech engines; Qwen3-TTS is close when speaking (0.80 to 0.90), cannot sing, and took minutes per sentence on the processor.
- So real sung notes are needed: 1.0.178 records them (staircase, every note three times) and trains on all of it (`train.wav`). **Next:** the owner exports the new voice and sends it; measure the strength for sung songs (`SUNG_TRAINING`, now 0.5) with it. Then: choose a fitting key when a new song is made.

**A good example** (owner, 24.12.2026): with 1.0.177 and the old short training, an English song made with ACE-Step 1.5 XL Turbo and "40 steps" sounds clearly like the owner. Prompt: "Fusion of industrial rock and flamenco, raw male vocal with rhythmic spoken verses and intense melodic hooks, ... 115 bpm". 

  Measured (24.12.2026, original and exchanged song from the owner; similarity = resemblyzer against a held-out recording of the owner, whose speaking pitch is MIDI 44):

  | Song | Height after the exchange (MIDI) | Similarity |
  |---|---|---|
  | Ballad "velvet rain", not moved | 67 | 0.74 |
  | Same ballad, an octave down | 55 | 0.81 |
  | Indie rock duet, not moved | 55 | 0.82 |
  | Indie rock duet, 7 semitones down | 50 | 0.85 |
  | **Flamenco rock (this song), an octave down** | **50** | **0.89** |
  | Indie rock duet, an octave down | 45 | 0.90 |

  The lower the vocals, the more they sound like the owner. The original was at 62 (18 semitones above the speaking pitch), so it was moved down an octave. The raw voice also hides the roughness that such a move causes; in the ballad it was audible. **Next step:** ask the music model for a low song from the start (about 6 semitones above the speaking pitch of the chosen voice) when a new song is created with an own voice, so that nothing has to be moved.

### Likeness of a high voice (measured 25.12.2026)

- The likeness compares singing with speech. The owner reaches 76 %, a second voice (speaks low, demos 13 semitones above) 53 %. The owner's own "la" is much closer to their speech (0.64) than that of the second voice (0.44).
- Moving the examples to the height of a new song: 0.56 -> 0.59 on average (1.0.187 measures there).
- **The training gets no sung lines from the user** (owner: nobody should have to sing). Built and removed again before the release.
- Made-up singing from the spoken sentences (idea of BiSinger, PSOLA with kept formants) is close to the voice itself (0.73 to 0.75), but training with it did not raise the likeness: 0.547 / 0.634 before, 0.551 / 0.603 with it. Not built in.

## Issue #428, comment of 24.12.2026 (built in 1.0.180: DiffRhythm, AudioLDM 2, faders follow, pencil, Touch / Latch also for VST knobs; still open: last-touched parameter, Write)

- DiffRhythm: `py3langid` 0.4.0 has no `from_pickled_model`; pin `py3langid==0.3.0` in `installDiffRhythm` (requirements-ams.txt) and repair existing installs.
- AudioLDM 2: with transformers 5 `GPT2Model` has no `_update_model_kwargs_for_generation`; adding a small one that extends the attention mask works (4 s generated on the processor with transformers 5.13.1, diffusers 0.43.0).
- Volume / pan: fader and knob (Timeline, Mixer, Channel) do not follow their lane at the playhead; `useAutomatedP` in StudioLanes.tsx does this for effects.
- Ideas: last-touched parameter, pencil tool, recording automation (Touch / Latch / Write).

## Voice exchange on old AMD cards (state 23.12.2026, night)

- Owner's card: Radeon R9 290, 4 GB; 50 minutes per song on the processor. acestep.cpp runs on it through Vulkan, so the card can compute.
- 1.0.165: seedvc_gpu.py tries DirectML and Vulkan (onnxruntime-ep-webgpu, `dawnBackendType: Vulkan`; the plain onnxruntime-webgpu for Windows has no Vulkan) in processes of their own. Checked here only on a software Vulkan device (right result for the diffusion model); speed on a real card unknown.
- Voice exchange on the owner's Radeon R9 290: DirectX 12 reset the graphics driver at the start (1.0.165 to 1.0.168), and the ONNX WebGPU provider cannot load Vulkan on that Windows (vulkan-1.dll, error 87). Since 1.0.169 Windows uses **audio.cpp** (ggml Vulkan, `services/voicecpp.py`, workflow `audiocpp.yml`). Checked here: same voice similarity as before (0.774), Vulkan on a software device equal to the processor (0.34 dB). On the owner's card a whole song takes about 9 minutes. 1.0.169 lost the rhythm after 30 s (audio.cpp gave Whisper only the first 30 s): fixed in 1.0.170 by `.github/audiocpp/changes.patch`. Always check a source of more than 30 s against the original timing.
- If that is not quick enough: **audio.cpp** (github.com/0xShug0/audio.cpp, Apache-2.0, ggml with Vulkan like acestep.cpp, prebuilt for Windows) has Seed-VC singing conversion (`--task svc --family seed_vc --task-route v1_svc`, model audio-cpp/audio.cpp-gguf SeedVC-MLX-GGUF, Q8 3.1 GB). Built here with the owner's OK on 23.12., not measured yet.

## Where things are

- App releases: every version on GitHub Releases with `latest.yml` (in-app update). Changelog: `CHANGELOG.md`.
- Promo material (not in `main`): branch `promo` – YouTube video (v3, 2:12), `YouTube-Text.txt` (title, description
  under 3000 characters, chapters, hashtags, tags), soundtrack mix and sources, scripts for screenshots / video / mix.
- YouTube tour: https://youtu.be/FTNmsRxWuy4 (0.60, rack look, shown at the top of the README; older tour: https://youtu.be/F1hakwjWwEc). Video v4 and its YouTube text were made from scripts on the branch `promo` (adapted).
- Donations: https://paypal.me/djpedroflores and https://buymeacoffee.com/pierrecityu (Settings → About, README "Buy me a coffee", `.github/FUNDING.yml`); not in the
  release notes (owner's wish). No paid features yet;
  "Cloud Rendering (Pro)" is only a Coming soon page.
- Reddit drafts: `docs/reddit-posts.md` (two posts are live; waiting for feedback).

## Talking with the owner

- Always in German, informal: **du**, never Sie (owner, 22.11.2026). Code, docs and commits stay in English.
- **Professional design from the first version** (owner, 23.11.2026): every new screen, panel or control is designed like
  professional audio software (WaveLab, Ozone, Ableton, Cubase) right away, not as a plain first draft: clear layout,
  real waveforms and meters where they help, a proper transport with a large time display, no playful markers (e.g. no
  coloured dots as buttons). Check the look in the browser preview (`pnpm preview:browser`, Playwright screenshot)
  before releasing.
- Things that wait (loading, rendering) show it at once (spinner / "Preparing…") and stay stoppable; a second click
  must never restart the work.

## Tonight / next session

### Idea: YuE as an optional engine (user request, 27.11.2026)

A user asked for "YuE2" (no model of that name found; YuE by HKUST / M-A-P exists). Already listed as "planned" in `apps/server/services/music_engines.py`. Needs a lot of VRAM (about 16–24 GB for short pieces, more for full songs), so only as an optional engine for big GPUs; ACE-Step 1.5 covers lyrics to song on small PCs. Check the weight license first (code Apache 2.0, weights reported as Apache 2.0 or CC BY-NC 4.0). Ask the user for a link to "YuE2" and for a tester with 24 GB or more. A GitHub issue tracks it.


### Wishes from users (to plan)

- **Discussions on GitHub** can be read from a cloud session (`gh api repos/.../discussions`), but not answered (404): prepare the text, the owner pastes it.

- **Better covers, closer to the original** (GitHub issue #178, 29.11.2026): a cover of an existing song that keeps the original rhythm, instruments and sound quality. Today: Create → Advanced → *Source and reference* (ACE-Step cover/remix); how close it stays depends on the model and settings. Look at what the model can do (strength of the source, repaint), maybe a clear "Cover" mode with a strength slider and a short guide in the wiki.
- **Same issue, to check with the user's answers:** songs feel too short (point to Length in Song parameters; ACE-Step v1 up to 10 minutes), audio quality (steps, FLAC/WAV), render time (hardware). Wait for model, steps and graphics card before changing anything.
- ~~Warn before PyTorch is replaced when the disk is too full~~ (issue #118): done in 1.0.5 (`diskSpace.ts`, check in `installGroups` and `checkTorch`).
- **Hum to MIDI** (idea from a YouTube comment, 29.11.2026; the owner wants it when we work on MIDI): a button in the Studio that records the microphone and turns the humming straight into a MIDI melody. Today it works in three steps (record on an audio track, Audio → MIDI with *Melody*, put the result on an instrument), but there is no one-click version and it is not tested with real humming. Ideas: a **Hum** record mode on a MIDI track (record the microphone, then convert with the one-voice pitch tracker of Audio → MIDI), live pitch display while humming, key and tempo detection, quantize options, and a short video about it. Check first how accurate the one-voice method is for humming (steady pitch, breath, vibrato) with a few recordings.
- **Measured times on the owner's CPU** (29.11.2026): with the ACE-Step 1.5 **Turbo** model (8 steps) a 3 minute song takes about 30 minutes; the last two songs together took 58 minutes. All demo songs were made this way (Turbo, CPU only). Still to measure: ACE-Step v1 (3.5B, 60 steps) on the CPU, with a 30 s test song (prompt given to the owner); a user without a graphics card may have given up because it took too long. Ideas: show an estimated time before Create (from the hardware tier and the length), warn when the chosen model is too slow for the CPU, and make Turbo the suggested model on a PC without a graphics card.
- **Steps slider does nothing with the Turbo engine** (found 29.11.2026, the owner had it on 40 for all songs): the ACE-Step 1.5 Turbo job always renders with 8 steps (`music_gen.py`, the `song` dict of the ace15 job), only ACE-Step v1 uses the slider (`infer_step`). The default of 40 is shown for every engine. Fix: grey out or hide Steps when the Turbo engine is chosen, with the hint "Turbo renders with 8 steps"; maybe a default of 8 for Turbo and about 27-60 for v1.
- **Tutorial video style** (owner feedback 30.11.2026): the old videos looked like a photo slide show and the text like subtitles. New style: text stays at the bottom of the picture but is a designed title (big, animated, not subtitle style), callouts and zooms on the part of the UI that is used, cuts on the beat, 2:00 to 2:30. Music: a DJ style mix of the owner's songs, **one genre per video** (songs of the same genre and a similar tempo, and the same key where possible), a different genre for every video. A first mix of house plus indie rock sounded unprofessional because the genres do not fit; next mix: the rap songs plus "High Energy" (about 89 BPM). Mix script: `/tmp` work dir only (not in the repo); ideas for a more professional mix: key matching, bass swap (EQ) at the transitions instead of only sweeps, vocals out of the way during a transition, fewer effects.
- **Demo page: sort the songs by hardware** (owner, 30.11.2026): the page says "on the CPU" for every song, and that interests many people. With more songs (and a comparison on a newer NVIDIA card, maybe this week: same prompt, same seed, Turbo) add a hardware tag per song and a filter/sort (CPU, NVIDIA, ...), with the time it took. Songs made with the LoRA `hip_hop_acestep2.5v1` (owner's new rap songs, Turbo): say so on the page when the owner confirms it per song.
- **LoRA makes Turbo rap much better** (owner, 30.11.2026): the first new rap song made with ACE-Step 1.5 Turbo and the LoRA `hip_hop_acestep1.5v1` is "much better than without" (High Energy, whose settings the owner no longer knows, was good too). Ideas: (1) when the owner sends the song, put it on the demo page as "with LoRA hip_hop_acestep1.5v1", later with a same-prompt comparison without LoRA ("with / without LoRA"); (2) later, maybe: a hint in Create ("a hip-hop LoRA makes rap clearly better") for the genre tag rap; (3) a scene in the next Create tutorial: the style LoRA comparison.
- **Dettato as a third Audio → MIDI engine** (idea from topcheese, issue #421, 17.12.2026): `kobimusic/dettato` (github.com/kobimusic/dettato, Hugging Face collection kobimusic/dettato), Apache-2.0 (code and weights, trained on synthetic and CC data), about 20M parameters in four small models (transcriber, evidence repairer, grouper, drums), writes one MIDI track per instrument plus drums; benchmark composite F1 59.2 against MuScriptor 45.1. Weak spot named by the author: putting notes into the right instrument tracks. Next, when it is wanted: try it on 3 to 4 owner songs and compare with Basic Pitch / MuScriptor (CPU time, track grouping), check the licence of all four weights, then a worker like the other engines. Answered in the issue (noted as an idea, no date promised).
- **AI melody / chord ideas as MIDI** (owner, 30.11.2026, after a paid melody-AI plugin was found that we cannot ship: not free, no source on GitHub; a normal VST3/VST2 can still be loaded by users in Settings → Plugins): our own free way. Idea: in the Piano Roll / MIDI track a button **Melody ideas**: make a melody, a continuation or chords for the song's key and tempo, as notes on a new clip (with *Hum to MIDI* and *Audio → MIDI* as the sibling functions). Open models found on Hugging Face (30.11.2026, licence tags only, still to verify: weights, code AND training data): `amaai-lab/text2midi` (text prompt to MIDI, apache-2.0), `skytnt/midi-model-tv2o-medium` and `skytnt/midi-model` (MIDI event transformer, continues / generates, apache-2.0), `asigalov61/MIDI_Qwen2.5-0.5B-Instruct` (small, apache-2.0), `slseanwu/MIDI-LLM_Llama-3.2-1B` (text to MIDI, Llama 3.2 licence: conditions apply). Steps: (1) try two of them on the CPU: quality of melodies and speed; (2) read the licences (code, weights, data); (3) worker like the other engines (own environment, download on demand), (4) show 5 mock-ups of the button/panel first (standing rule), (5) a tutorial video together with Hum to MIDI. 29.12.2026 (#520, topcheese): thinks of moving the MIDI work to another program because its MIDI tracks are better (`maurizioorani/AiOrchestrator`: proprietary, no source, models may not be used outside of it, so nothing to take over). What it shows: a small own model on llama.cpp (MIT), trained among others on PDMX and the Groove MIDI Dataset (both CC BY 4.0, open to us too), four takes to choose from, an energy curve per part, rewriting a few bars. Our Song generator and band (`lib/songgen.ts`, `lib/band.ts`) are fixed rules. Asked which function, genre and what is better. Belongs together with "Notes first, then the song" (#332). Waits for the owner's decision. 30.12.2026 (#520, second comment) checked: **Groove MIDI Dataset** (CC BY 4.0, 1,150 MIDI recordings of real drummers, 13.6 hours, 3 MB, with style, tempo, time signature): could give the drummer of the Virtual band and the Song generator a real feel without an AI model, on every PC; smallest first step, needs a credit in Rights on Your Tracks. **PDMX** (over 250,000 public domain scores, use the `no_license_conflict` part): only training data. **MIDI-GPT** (`Metacreation-Lab/MIDI-GPT`: code MIT, **weights CC BY-NC 4.0**, gated, 83 to 359 MB, Windows packages, fills bars and writes tracks): at most an optional extra with a note, look at the Apache-2.0 models first. Asked again what is better in the other program (drums, melodies or chords, genre). Waits for the owner's decision.
- **Takes of the band (1.0.225, owner: "the drummer always stays on the same one"):** programmed grooves and fills are text in `lib/drumPatterns.ts`, bass and guitar lines in `lib/bandLines.ts`; take 1 of every style is still the part in `lib/band.ts`. Few recordings exist for Bossa and Reggae (2 each): after them the drummers go on with their other phrases, every second round on the ride. House and Disco borrow straight Funk and Pop drummers with the kick on all four beats.
- **Real drummers for the Virtual band and the Song generator (Groove MIDI Dataset): built in 1.0.221** after the owner heard the examples (30.12.2026). `tools/drum-grooves/build.py` chooses the passages and writes `apps/desktop/src/renderer/src/lib/drum-grooves.json`; `realDrummer()` in `band.ts` plays them. CC BY 4.0: whoever publishes a song with them has to name the source (`DRUM_CREDIT`, shown when the drums are added, wiki page Rights on Your Tracks). The switch *Real drummer* stays on by default (owner, 31.12.2026). Only one recording is good enough for disco / house. How the examples were made: the same generated song with today's drums and with passages of real recordings (pop, rock, funk, jazz, reggae, house), same loudness, rendered with the app's own sound packs. What was needed: map the pads of the Roland kit to our keys (22 to 42, 26 to 46, 40 to 38, 48 to 50, 45 to 47, 43 / 58 to 41, 55 / 57 / 52 to 49, 59 to 51); take out the constant lead of each recording (the drummers are 10 to 28 ms early against the click, median on the quarter notes) and keep the rest of the timing; pick 4 or 8 bars in a row with an even groove and a fill in the last bar, the chorus from a busier place of the same recording; bring kick, snare, hats and cymbals to our usual levels (the kick is played much softer) but keep the accents. Good material: rock, funk, hip hop, soul, jazz, latin, some reggae, and disco with a straight kick at 120 BPM for house. Nothing for trap, techno, tech house, metal: these keep the fixed patterns. **Found on the way:** in the Jazz genre the drums (GeneralUser jazz kit, program 160) are about 17 dB quieter than the rest of the band and can hardly be heard; solved in 1.0.221 with `levels` and `drumVel` in `songgen.ts` (about 9 dB). The kit itself is recorded like that: another SoundFont player gives the same balance.
- **Test plan for the NVIDIA PC** (owner has access next week, from 30.11.2026; note the card and its VRAM, ask the owner for them): 1. **Comparison for the demo page:** the same prompt and seed with ACE-Step 1.5 Turbo on the CPU and on the card, with the times (the page says "on the CPU" for every song; later tag and sort the songs by hardware). 2. **ACE-Step v1 (3.5B)** on the card: 30 s test song, 60 steps, loading and rendering time separately (it was too slow on the CPU). 3. **Stem splitter with Demucs on the card**: Balanced (4 stems) and 6 stems must work above 8.5 GB VRAM (fix 1.0.9, issue #194), time for a 4 minute song. 4. **LoRA training** (a user wants it, #168): how long, which settings, VRAM needed. 5. **Melody models** (the idea above): quality and speed on the card. 6. **YuE2** only with 24 GB (offered by the reporter of #172 too). 7. Test plan sections 76 to 80 on this PC. Write the results into this file and `docs/TESTPLAN.md`, and into the Hardware tier texts of the app if they differ.
- **Purify effect** (idea from #172, Pawelbrazda, 30.11.2026): a new built-in effect for the Studio against AI artefacts in voice stems: **de-hiss / de-noise** (spectral noise reduction: measure a noise profile, subtract it, mainly against white noise), **de-whistle** (a resonance suppressor: tame sharp spectral peaks) and perhaps **de-doubler** (the reporter was asked what he means: a doubled/smeared voice?). The Studio already has EQ, Dynamic EQ and Filter, but no real noise remover. DSP cores like the Mastering ones (self-contained classes, tests). Show 5 mock-ups of the effect first (standing rule for new pages/functions).
- **"Device lost" on the R9 290 (28.12.2026):** 185 s with XL failed three times in the first step with 1.0.216, 140 s worked with 1.0.215. Not a memory error (about 3 of 4 GB). Most likely the 2-second limit of Windows for one piece of work: up to 100 operations went to the card at once. Since 1.0.218 old cards get 4 at a time, after a failure 1 at a time (`WORK_PIECES` in `acecpp.py`). **Confirmed 28.12.2026:** 184 s with XL and a LoRA finished in 891.5 s with 1.0.218. But the music model took 549.9 s, 69 s per step; shorter songs on the same card (3.5 s per step for 65 s, nearly in proportion to the length) let expect about 13 s. Since 1.0.220 the log shows the seconds of every step and, after step 2, how much graphics memory is in use and how much of it Windows keeps in the computer's memory. Main suspicion: weights 2362 MB + working memory 620 MB + Windows and the app itself fill the 4 GB, a part is moved to the computer's memory and every operation on it is slow. If the owner's log shows that: smaller working memory for long songs (`DIT_SCORES_MB`). **If not, measure the operations.** The engine can do it (`GGML_VK_PERF_LOGGER=1`: a table of times per operation after every calculation), but build 4 stops with it at the second piece of the VAE (`GGML_ASSERT(ctx->compute_ctx.expired())` in `ggml-vulkan.cpp`, tried 29.12.2026). Removing that one assertion is enough: tried 29.12.2026 with a local build, the song is finished and the tables are complete. So first a new engine build with this change (part of `changes.patch`, count `BUILD` up), then switch it on for old cards with the detailed log and write only the slowest operations of two steps into the log. After that decide (more operations per piece, fewer parts of the attention, memory that moved to the computer's RAM).
- **YuE2 as an optional engine** (#172): YuE2 exists (`m-a-p/YuE2-3B`, `m-a-p/YuE2-Vae`, `m-a-p/SheetSage2`, ComfyUI files in `Comfy-Org/YuE2`). The weights are **CC BY-NC 4.0** (non-commercial: the app must say so when the engine is chosen). The authors name a 24 GB NVIDIA card and Linux; the ComfyUI int8 files (about 4 GB) are for ComfyUI. Build only when the reporter confirms he tests on a 24 GB card (offered). Worker like `ace15_worker.py`, own environment, checkpoints downloaded by the user. Idea from #332 (28.12.2026): use its ABC notation as MIDI in the Studio, played by a good piano plugin. The same user runs YuE2 on an RTX 5060 with 8 GB (about 4 minutes for a minute of piano, 28.12.2026). His MIDI file already opens in the Studio (three tracks), and the Salamander piano is one of our sound packs.
- **Notes first, then the song (idea from #332, 28.12.2026, not decided):** the model writes a score, the user edits it as MIDI in the Studio, the model makes the song from it. ACE Music v1 Flash can do this and its licence allows commercial use (conditions in the wiki, Rights on Your Tracks). Its app already has the interface we use (`docs/API.md` there): `POST /api/sessions` with `"abc": true, "music": false` writes only the score, `"score"` makes the song from an ABC score, `score_semitones` / `score_bpm` change key and tempo. `services/acemusic_ext.py` sends style, lyrics, length, seed, tempo, key and metre only. Missing on our side: ABC to MIDI and back. It can also sing with the voice of a finished song (`"voice"`), worth a try for "My Voice". Needs an NVIDIA card with 8 GB for tests (the owner plans an RTX 3060). 29.12.2026: the same user asks for it again, now with Flash: ACE Music runs on their RTX 5060 8 GB (after raising a memory limit of 3.5 GiB; asked which setting) and they like the piano very much. Wanted: write the score, print / save it, edit it in the Piano Roll, then make the song or play it with VSTs. They could test it. Waits for the owner's decision.
- **Flash and YuE2 without NVIDIA:** there are C++ versions with Vulkan (`ServeurpersoCom/acemusic.cpp`, `ServeurpersoCom/yue2.cpp`, both MIT; smallest Flash file 4.9 GB, YuE2 from 2.6 GB). Users of another studio report about an hour for a 3-minute YuE2 song on AMD cards with 8 GB or less, about 2 minutes on NVIDIA with 12 GB. ACE Music's own app now also has a way for AMD on Windows, set up by hand; our wiki page still says NVIDIA only.
- **Repair a bad vocal / pitch correction** (idea from a YouTube comment, 29.11.2026: "is it capable of repairing a bad vocalist?"): today the app can re-sing a song with another voice (Create → re-sing with a Vocal Editor voice) and turn a melody into MIDI and sing it (Vocal Editor), but there is no direct pitch/timing correction of an existing vocal. Ideas: a **Vocal Repair** tool for a vocal track or stem: detect the pitch with the one-voice tracker, show it on a pitch curve, snap notes to the key or scale (auto-tune style, with strength and speed) and nudge timing; a second route that keeps the words but re-sings the corrected melody with an AI voice. Check first how clean the result is on real, off-key recordings.
- **Next release, to put in the changelog:** Create: a line under *Takes* says how many takes will be made ("3 takes will be made: Songs × Versions × Queue."); done in the code on the work branch, not released yet. Idea: look at the other parameter rows (Steps, Seed, Precision) too: a one-line description under or beside each name, not only a tooltip.
- **Mastering: detailed analysis without autopilot** (idea of gntaxxl-cpu, #428, 22.12.2026; answered, no date promised, the owner decides): an analysis that only shows problems, the user fixes them. Basic level (loudness, true peak, LRA, crest, tone balance, correlation, a badge when an expert value is critical) and expert level (resonances, mud, phase per band, masking, pumping, clicks, inter-sample peaks, hum, jumps between sections) **with timestamps**; click to jump there, correct only that spot, A/B before confirming. The page has the basic values, single proposals with Apply and region edits already; missing: the list with timestamps, the jump and a correction (EQ) for a region only. Suggested first step: the timestamp list. Masking needs separate tracks (Studio). Asked: the three most useful checks, stereo mixes or projects. Show 5 mock-ups first (standing rule).
- **Favourite styles in Create** (idea of Skorpionus, #264, 12.12.2026, with screenshots and a video; owner: first the bugs and functions, then this): the genre styles (the long list that opens from the ▼ "More genre styles" button) get a **Favourite styles** row: **right-click** a style in the list adds it to the favourites row (limit 15), **left-click** on a favourite takes it off again; the list ("curtain") opens and closes smoothly with the magic button and closes itself when it is not used. Check how it fits with the existing style chips and the ★ favourite model of 1.0.110. Show 5 mock-ups first (standing rule).
- **Better, more natural own voice (My Voice), plan of the owner, 22.12.2026** (after research: ElevenLabs publishes only SDKs, its Professional clone *trains* on 30+ minutes; ours is zero-shot Seed-VC). Done in 1.0.158: voice exchange quality *Best* (40 steps), up to 20 s of sung notes kept in the reference, automatic pitch of the song to the voice, voice type and pitch on the card. The owner wants, in this order: (2) **Seed-VC fine-tuning per voice** ("train my voice": `train.py` with the singing preset `config_dit_mel_seed_uvit_whisper_base_f0_44k.yml`, about 100+ steps, 1 to 30 s clips, NVIDIA GPU; README says similarity improves a lot; checkpoint `ft_model.pth` + config go to the voice folder and are passed to `inference.py`). Build it even though it cannot be tested here: **a tester with an NVIDIA card is asked on GitHub**; for that, ask users in the posts (open and closed issues) for their graphics card, and make the hardware visible in the app's report (we know it only for some users). (3) **YingMusic-SVC** (github.com/GiantAILab/YingMusic-SVC, MIT, built on Seed-VC, checkpoint on Hugging Face) as a second voice-exchange engine, and in the finished-result preview a **choice of the voice models** (Seed-VC, YingMusic-SVC, later RVC) to hear them one after the other. (4) **RVC** with training per voice (10+ minutes of audio; DirectML on Windows for AMD) as an **advanced option**. Redesign rule: show mock-ups for any new page (the model chooser in the preview is a control of an existing screen).
  - **State 22.12.2026 (night):** 1.0.161 = optional online voice (ElevenLabs Voice Changer, own account and key; `services/elevenlabs.py`), tested only against a stand-in server: the owner checks sound, time and credits (test plan 224). 1.0.162 = Seed-VC on AMD / Intel cards through ONNX + DirectML (`services/seedvc_gpu.py`), numbers equal to PyTorch, **speed on a real card unknown** (test plan 225; the measured times of card and processor are in the log, lines "[voice exchange]"). On the processor ONNX is not quicker than PyTorch (5.3 s against 4.7 s per step). The owner wants the app to stay an offline tool apart from the paid options.
  - **RVC trial (5 min of training speech, processor):** similarity to the real voice after 5 / 15 epochs 0.71 / 0.74 (wavlm), Seed-VC with 10 steps 0.85: after 20 epochs 0.73 (no more gain): do not build it on 5 minutes of speech; it is much quicker though (0.5 times real time against about 7).
- **Loops and one-shot sounds from a prompt** (idea of BerndPeuser, #370, 13.12.2026; owner: OK, on the wish list, after bugs and stability): create drum loops, instrument loops and single sounds as WAV from a text prompt (BPM, key, length). Check first what ACE-Step / the light music model can do with short prompts like "drum loop, 120 BPM, no vocals" and how to cut and loop the result cleanly (bar-exact). Show 5 mock-ups of the page first (standing rule for new pages).
- **No layout or colour changes until version 1.1** (owner, 13.12.2026, told Skorpionus in #264): until everything runs stably in 1.0.x, no changes to layout or colours; his Display Colors proposal and the favourite styles idea wait for 1.1.
- YuE as an optional engine: see above (issue #172).

- **List from lightworksoffiziell-spec (issue #478, 25.12.2026; RX 7600 XT 16 GB, offers to test AMD versions; answered, nothing promised):** genre profiles from own reference tracks; arrangement by exact bars, DJ intro / outro, Radio Edit and Extended Mix; detection of crackling and metallic artifacts (asked for an example); MiniMax Music 3 (licence and local use to be checked); "ACE-Step Flash" (asked which one). LM Studio and VST2 / VST3 exist already.
- **Crackling in dense parts of fast ACE-Step songs (#478), measured 29.12.2026** (21 s house, processor, same seed): the engine's float sound and the kept 16-bit file are the same (-83 dB), decoding in tiles of 256 gives exactly the same samples as in one piece, the steps arrive (80/80), 40 against 80 steps 99.6 % correlation, 8 against 40 92 %. So it is the model (or the decoding on an AMD card, not checked). **4 bit against 8 bit** (Turbo, three seeds): 8 bit has 1.4 to 1.9 dB less at 16 to 20 kHz and 0.4 to 2.2 dB less at 12 to 16 kHz. The app installs 4 bit for everybody (`planModels`) and takes the smallest file it finds (`QUANT_ORDER`). Andreas (RX 7600 XT 16 GB) was asked to try the 8-bit file. If it is better: offer it for cards with 8 GB or more (Turbo 2.5 GB, XL 5.3 GB). Small and separate: songs peak at exactly 0 dB, so the export at 44.1 kHz can push single samples over it (one at most in three songs): leave a little headroom there. The command-line tool `ace-synth` ignores `peak_clip` from the request (always 10), the server does not: compare only with the server or `wav32`.
- **Why the owner's voice works and a low female voice does not (measured 25.12.2026):** same song, singer at 286 Hz. The owner (speaks at 92 Hz) got it one octave down, at 145 Hz; the woman (speaks at 151 Hz, very low) got it at 293 Hz. Likeness to the speaking voice (CAMPPlus / resemblyzer), 10 s each: at 293 Hz 0.69 / 0.76, one octave down 0.80 / 0.84, 5 semitones down 0.77 / 0.81. **A tenor as the singer of the source** (241 Hz) instead of a woman: 0.71 / 0.83 and much less of the AI singer left (0.26 instead of 0.39); a second example with little singing 0.62 / 0.77. The owner preferred the octave down by ear (closer, not yet perfect): built in 1.0.188 (`revoice.octave`). Also in 1.0.188: aaah / oooh / uuuh in the singing part and "Add singing" for an existing voice; whether the vowels help is not measured yet (needs a voice that recorded them). Still an idea: for a low female voice (about 150 to 170 Hz) ask the music model for a male tenor. Tried without gain: SoulX-Singer-SVC (Apache 2.0, zero-shot, keeps more of the source singer: 0.65 / 0.73 and 0.51), moving the resonances (they are right already), matching the tone colour with an equalizer.
- **Wishes of a musician (#428, 25.12.2026), not decided yet:** return tracks with any plugin (today only a reverb or a delay), effects and plugins on a single clip, the plugin list of the FX MASTER chain from top to bottom.
- **RVC once more, longer (owner, 25.12.2026: "build in everything that makes it better"):** another open-source app published its measurements of RVC training (github.com/mirli-ai/soundbox, docs/singing-voice-training.md): 200 epochs on 7 minutes of audio, 22 minutes on an RTX 5080, likeness (resemblyzer) 0.64 at the pitch of the source and 0.82 one octave down; an AI voice, nobody had listened to it. Our own trial stopped after 20 epochs, with speech only. So: train longer, with sentences **and** sung vowels, compare with Seed-VC by ear and by number, and build it in only if it is closer. The limit of 10 minutes of training stays.
  - **Interim result (25.12.2026):** 4 minutes of sentences and sung notes, 30 epochs on the processor (about 3 minutes each), three song excerpts one octave down. CAMPPlus against the speaking voice after 10 / 20 / 30 epochs: 0.60 / 0.57 / 0.64, Seed-VC as built in: 0.69. Resemblyzer after 30 epochs: 0.75 against 0.82 for Seed-VC; against the sung notes RVC is a little ahead (0.78 to 0.75). The pitch is kept equally well. After 40 / 50 / 60 epochs: CAMPPlus 0.61 / 0.67 / 0.67, Resemblyzer 0.77 / 0.77 / 0.77 (speaking voice): better than after 30, no more gain from 50 to 60, still behind Seed-VC. **Not built in.** One voice, three excerpts, measured only, the listening test is open. Try 200 epochs only when the RTX 3060 is there.
- **HeartMuLa as a second song model (owner, 25.12.2026; wait for the RTX 3060):** github.com/HeartMuLa/heartlib, 3B, Apache 2.0 (code and weights), lyrics and tags, up to 4 minutes, over 20 GB to download, runs on a 12 GB card with lazy loading (slow last step, their issue 66). Compare the same song with ACE-Step first. Its cover model MuLaCover is for non-commercial use only: do not ship it. Bark (looked at the same day): no.
- **Speech and singing of the same person (research and own measurement, 25.12.2026):** listeners also find it harder to match a singing clip to a speaking clip than two speaking clips (Stevenage et al. 2023, PMC9954053). Measured in the training recordings of two voices, first harmonic against the strongest of the next three (positive = soft, thin tone; negative = strong chest voice): the owner speaks at -1.7 dB and sings at -0.9 to -7.6 dB, so the way of singing stays that of the speech. The low female voice speaks at 0.8 dB, but sings at 4.6 dB from 3 semitones above the speech on and 6 to 10 dB from 7 semitones on: another, softer way of singing (probably head voice). The AI singer of the test song: -12.8 dB (strong). So the training gets no example of a strong high note of that voice. One recording each, a strong hint and no proof. Built in 1.0.191: the app asks to call the notes and repeats an "aaah" with more than 5 dB below 450 Hz once (`myvoice.softness`; on the two old recordings: 16 of 29 notes of the low female voice are soft, 0 of 30 of the owner). Compared: a training of the low female voice without its 16 soft notes is not better (likeness to the speech in three excerpts 0.55 / 0.63 / 0.69 with them, 0.57 / 0.60 / 0.64 without; second measure 0.67 / 0.66 / 0.76 against 0.65 / 0.65 / 0.75). So the soft notes do no harm and stay when singing is added. The same voice after "Add singing" (1.0.190, 30 more notes on three vowels, not called yet), both an octave down, same reference and seed: 0.65 / 0.65 / 0.80 before, 0.64 / 0.68 / 0.76 after; second measure 0.79 / 0.81 / 0.86 against 0.81 / 0.83 / 0.83; harmonic part 0.84 / 0.83 / 0.42 against 0.77 / 0.66 / 0.36 (a little rougher). So more notes alone bring nothing that can be measured. The octave does: the old voice without it had 0.55 / 0.63 / 0.69 and 0.67 / 0.66 / 0.76. The rise from 53 to 63 % in the app compares two versions of the measurement. Open: whether called notes help; that needs a new recording. Speech moved up artificially as training material brought no gain (0.55 / 0.60 / 0.64 against 0.55 / 0.63 / 0.69). R2Sing (arXiv 2612.10275, singing from speech with ACE-Step 1.5): the repository has only a licence so far, look again later.
- **Remix after the voice (owner, 25.12.2026):** the owner reports that the graphics card stays idle in 1.0.190 too; the log we have is from 1.0.189. Get a log of 1.0.190 first.
- **Second list from gntaxxl-cpu (issue #428, 25.12.2026; 2, 3, 4, 7, 8 and 9 built in 1.0.187; asked which list he means for 1; 5, 6 and pre / post fader are for later):** (1) plugin list vertical; (2) recent and favorite plugins; (3) type exact numbers; (4) ruler can show time instead of bars; (5) effects on a single clip (asked which ones); (6) meter with a scale per track, click opens a floating window (peak, true peak, LUFS, RMS); (7) automation pencil on the tempo line; (8) default volume of new tracks; (9) where the playhead goes on stop: stay, back to the start of playback, to the beginning, to the previous clip; (10) more returns (exists already: + Reverb / + Delay in the Mixer and the track menu, more than two) and pre / post fader for sends. Also sent a video made in the app (Google Drive link in the issue) and allowed its use.
- **List from gntaxxl-cpu (issue #428, 19.12.2026, Windows 1.0.142), answered on GitHub, nothing built yet:** bugs: (1) volume / pan automation does not move the fader / pan knob in the Mixer; (2) choppy, distorted audio on Play with VST2/VST3 plugins (asked for plugin names and buffer size); (3) Mastering render sometimes fails with an external VST (ZL Equalizer; asked for the error text); (4) **double-click on a saved project (.ams) does nothing: there is no file association in the electron-builder config and no "open the file given on the command line" handling** (File > Open works). Ideas: (5) plugin list vertical instead of horizontal; (6) recently used and favorite plugins; (7) vertical track zoom in the Studio; (8) type exact numbers into plugin parameters. Spam comment (PowerShell iex / irm) on this issue was deleted and the author warned (second time, see CLAUDE.md).

- **Cloud rendering: owner's decision 19.12.2026: prepaid credits we sell ourselves (model 2), with a margin.** Costs only arise when someone pays. Provider candidates (prices from memory, check before deciding): serverless per-second GPU (Modal, RunPod Serverless, Replicate, fal.ai: about 0.5 to 1.1 USD/h for L4/A10/4090, A100 2 to 2.5 USD/h; one 3-minute ACE-Step Turbo song roughly 1 to 3 cents, plus 20 to 60 s cold start) or hourly rental (Vast.ai, RunPod Pods, Lambda: idle time costs money). Open for the brainstorming (not before 1.1): small account / balance service between app and GPU provider, payment through a merchant of record (Paddle, Lemon Squeezy or Stripe, which handle VAT; fees make very small packs unattractive), prepaid only with rate limits so the balance never goes negative, clear notice that the song data leaves the PC (the app stays local first and cloud is opt-in), the owner's tax / business registration, and terms of use. The old "own API key" variant stays possible as a free alternative.

- **Cloud rendering as an optional paid way (owner, 13.12.2026, from topcheese #365):** maybe later: rendering on a service for PCs that are too small, and connections to online music services (ACE, Treblo) or OpenAI-compatible endpoints with API key. Not planned yet; the app stays local first (music and lyrics stay on the PC). ACE Music v1 Flash (1.0.118) has no tester yet (needs NVIDIA): ask in a forum if someone with an NVIDIA card wants to try it.

### Done in 1.0.2 (28.11.2026)

- VST3 bridge package removed (it was never built or shipped; the working VST host is `packages/plugin-host`).
- Problem report as a prepared GitHub issue (Feedback → Report on GitHub) and a crash prompt at the next start. No token in the app: the user submits the issue in the browser.

0. Plan to 1.0: `docs/ROADMAP-1.0.md`. Testing goes by `docs/TESTPLAN.md` (German checklist, the owner fills in results; fix ❌ first).

### Vocal Editor voices in Create (owner, 25.11.2026): built in 0.98.9

Own dropdown "Singer (Vocal Editor)". Voice exchange with Seed-VC (GPL-3, pinned commit in engines.ts SEEDVC_COMMIT,
f0 model, runs in the singer's venv, `services/seedvc_worker.py`, `services/revoice.py`). The music model is asked for
a singer of the same sex (a woman turned into a man sounded artificial, owner). A first try with faster-whisper words +
SoulX re-singing was dropped: sung words were recognised badly.

### Road to 1.0 (owner, 23.11.2026): in this order

1. **0.98.6: tested** (53.2, 53.4, 53.9–53.11 passed; 53.5 passed too; 53.7/53.8
   the YouTube user tests MIDI recording; 52.9 package "Everything" passed).
2. **0.99.x: layout changes**: go through **every menu item one by one** with the owner (owner, 24.11.2026); Create done in 0.99.0 (mock-up approved 25.11.), Library stays as it is (owner, 25.11.: "gefällt mir"); Studio done in 0.99.4–0.99.7 (with the Piano Roll in its detail area), Piano Roll got a "keys below" view in 0.99.8; Vocal Editor: mock-up C ("instrument": display, voice tiles, melody with syllables) chosen on 25.11.; AI Instruments done in 0.99.11–0.99.12 (stage, preview, ideas, AI render, sound pack Band), Mixer done in 0.99.13 (layout 4: cards + mix assistant); Stem Splitter done in 0.99.14 (layout 1: lanes under the song), Audio → MIDI in 0.99.15 (layout 5: goal cards + result table); Mastering stays as it is (owner, 26.11.2026); Karaoke Export, Video Composer and Cloud Rendering stay *Coming soon*. **Standing rule (owner, 25.11.2026): whenever something is redesigned, show 5 different modern layout proposals as pictures first, then build the chosen one.** start when the YouTube user reports back (53.7/53.8, 54.2–54.4) or on 25.11.2026. Ask the owner first which changes (screens, looks, what bothers them); design like
   professional audio software (see "Talking with the owner"), check every screen in the browser preview.
3. **0.99.x: fix every open bug** (owner, 23.11.2026): all fixes go into 0.99.1, 0.99.2 … until the test plan has no ❌.
   Then **RC 1.0** (release candidate): fixes only, nothing new any more. The owner said on 26.11.2026 that the old test points (sections 13–51) were tested before and need not be gone through again.
4. **New screenshots** for README and wiki: **done** (26.11.2026, rack look, all pages; README lists everything the app does, wiki Home rewritten). **Version 1.0.0 was released on 26.11.2026** and the owner installed it.
5. **New promo video** (owner, 26.11.2026: the AI steps (make a song, split stems, sing) as screenshots with captions; everything else as a real screen recording with a visible mouse, scripted with Playwright on the browser preview, sound added with ffmpeg; the owner's own sounds) (scripts and earlier versions on the branch `promo`; v4 was the last one) with the owner's
   sounds, plus a new YouTube text.
6. After 1.0: Linux version (AppImage), the posts in forums and blogs (list below), SignPath reapplication.

Still open from earlier: the YouTube user's results for MIDI recording (53.7/53.8) and the music generation (he tests
after his trip); the plugin-host crash on the first scan still lacks a user log; an own-voice prompt for SoulX.

1. Go through feedback: Reddit and YouTube comments, GitHub issues and stars. Fix what is needed first.
2. Write the posts (tone of each community, say openly that the owner is the developer, read each place's
   self-promotion rules, not everything on the same day):

   | When | Where |
   |---|---|
   | Day 1 | r/LocalLLaMA (local AI angle), r/opensource, add the app on AlternativeTo.net, write to Bedroom Producers Blog and CDM (Create Digital Music) |
   | Day 2 | Show HN (Hacker News), KVR Audio forum, Sequencer.de |
   | Then | Product Hunt (Tue/Wed), showcase channels of the ACE-Step and Ollama Discords, a 20–30 s short (song in → karaoke version out with the stem mixer) for TikTok / Reels / Shorts |
   | Ongoing | feedback / self-promo threads of r/WeAreTheMusicMakers and r/edmproduction; r/coolgithubprojects, r/musicproduction, r/aimusic |

   German outlets: Sequencer.de, recording.de, Musiker-Board.de; Amazona.de, Bonedo, delamar.de (news tips).
   Free-software lists: Rekkerd.org, Plugins4Free. "awesome" lists on GitHub (AI music / audio): pull requests.
   YouTube creators: small channels (5k–50k) that show free music tools; find current ones by searching.
3. Prepare the emails to the blogs (short: what it is, why it is different – local, free, open source –, video link,
   download link, one screenshot).

## Next after the ACE-Step fast test (owner, 01.12.2026)

When the fast ACE-Step engine is tested successfully (the techno prompt sounds like techno with 1.0.25, test plan 95), the owner wants a **small
redesign of Mastering**: use the space better and make it look more professional. Standing rule (CLAUDE.md): show **5 different modern layout
proposals as pictures (mock-ups)** first, then build the one the owner chooses. Do not start it before the ACE-Step test is done and the owner says so.

## Fast ACE-Step (acestep.cpp, owner 01.12.2026)

Built on 01.12.: engine "ACE-Step fast" (Settings → AI Engines), models `ace-step-cpp-xl` (XL Turbo Q4) and `ace-step-cpp` (Turbo Q4),
code in `apps/server/services/acecpp.py`, `apps/desktop/src/main/acecpp.ts` / `acecpp-files.ts`, program built by
`.github/workflows/acestep-cpp.yml` (pre-release `acestep-cpp-973517be`, not the latest release). Releases 1.0.20 to 1.0.23.

**Update, evening of 01.12.2026 (releases 1.0.33 to 1.0.39, read this first):**
- Found: on the Radeon R9 290 (`fp16: 0` in the engine log) the planning language model on the card writes codes of the right number but without meaning
  (babble). Since 1.0.35 the app plans on the processor on such cards (marker `.planning-on-cpu` in the models folder; flash attention off marker
  `.no-flash-attention`). Since 1.0.37 a song without lyrics is made instrumental when the style says so or names techno/trance/ambient (no invented lyrics).
- 1.0.38: Steps slider (8 to 50, since 1.0.200 to 100) works for the fast models. 1.0.200: `lm_seed` is sent, so the planning is repeatable; the singer's environment gets PyTorch 2.7.1 by itself on an RTX 50 card (not tested on such a card). 1.0.201 (owner, 27.12.2026): a voice from an uploaded audio file is wanted after all, only with the confirmed permission. 1.0.39: "Let the model think" switches the planning off for the fast models (Create), genre chips
  always include techno, rock, pop, edm, soul, jazz, metal, country, latin.
- Owner's last result (v1.0.38, XL Turbo, planning on, `techno, acid, 132 bpm`): "better, with a beat, but sounds like early 90s, not really techno".
- **Next steps:** (1) ask which variant sounded best: planning off, 32 steps, or a modern prompt without "acid" (e.g. `modern peak-time techno, Berlin warehouse, dark, 132 bpm`);
  (2) if the prompt without acid is better, take the 909 tag out of the techno features in `services/style_boost.py` and put "modern, 2020s production" first,
  keep the 303 only for "acid"; (3) test plan sections 101 to 107 are open; (4) the hardware-day tests (NVIDIA) and the Linux watch go on.

State at the end of 01.12.2026 (owner's tests on the Radeon R9 290, 4 GB, Vulkan, fp16: 0):
- Released: 1.0.24 (planning step = Create's "Let the model think", extra switches in Settings still there).
- **Not released yet, waiting for the owner's OK** (commit 9b49922 on the work branch `main-anw8a7`, no PR): small 0.6B language model instead of the
  1.7B (the 1.7B wrote gibberish and gave 0 codes on this card), planning step always on for the fast models (without the audio codes the
  songs were blurry: XL sounded like a ballad instead of techno, the small model "like nothing"), "Let the model think" shown as always on for them,
  the "advanced switches" field removed from Settings (owner: `--no-fa` must not be in the settings). The installer plan takes the 0.6B model; the
  owner has to tick "ACE-Step fast" and press Install selected once more (it downloads only what is missing, about 0.7 GB). Until then the app skips the
  planning step with a note. Release that as 1.0.25 (bump, changelog, README, test plan, PR) once the owner says go.
- What ACE Step Studio does (its engine log, sent by the owner): flash_attention auto (like ours, so `--no-fa` is not the cause), LM `lm-0.6b-q8`,
  text encoder Q8, DiT turbo q4 / xl-turbo q4 / xl-sft q4 / xl-sftturbo50 q4, standard VAE, always with the planning step. Its speed: 45 s for a
  turbo take, 82 s for two, 348 to 420 s for the big models: ours is the same (turbo 43 s, XL ~3 min).
- Last test (v1.0.23): "device lost" at step 1/8 of the XL model, twice. ACE Step Studio was open at the same time and shares the 4 GB card (its log shows
  a device lost at the same time too). The owner tests again with ACE Step Studio closed; if XL still loses the device at step 1, make the small turbo model
  the default for cards with 4 GB and keep XL as a choice.
- Known: the card drops out now and then (also in ACE Step Studio): the app restarts the engine and tries the take again (3 tries).
- Open: quality check of the new default (0.6B + planning) with "erstelle einen techno rave track mit acid sounds und ohne vocal" (Instrumental, 60 s);
  the owner noted a small difference between his prompt in ACE Step Studio and ours; ideas after that: solver / shift, XL SFT-turbo mix model, LoRA test.
- Linux/macOS builds of acestep.cpp are not offered yet (Windows only). CUDA build not made (Vulkan runs on NVIDIA too).

## Recorded drum kits (owner, 31.12.2026, built in 1.0.223)

- The owner heard three examples and chose both new kits: rock (Big Rusty Drums) and jazz (Virtuosity Drums), both CC0. Files in
  `apps/desktop/resources/drums`, made with `apps/desktop/scripts/drum-kits.py`; played by `buildKits` in `audio/soundbank.ts` as programs 192 and 193, so
  songs with program 128 keep their sound. Levels were set so the drums are as loud as before in the Studio (rock about -15 LUFS at track level).
- 1.0.224 (owner: "no room at all, or only as an option, that is done in the Studio"): the built-in room of 1.0.223 and before was about 6 to 14 dB louder
  than the instruments. New tracks are dry (`roomLevels` in `audio/soundbank.ts`, field `room`, slider *Room* in the Studio); projects saved before keep it
  in the old field `reverb` (`project/format.ts`).
- Open: drums from Audio → MIDI still use program 128; electronic styles of the drummer still use the kit of the sound pack or the synthesizer.

## Linux (owner, 30.11.2026)

- **#522, fixed in 1.0.222:** installation on distributions with Python 3.13+ only and `/tmp` in memory (Ubuntu 26.04). Checked with the real Linux app in a
  look-alike system (Python 3.14 without `ensurepip`, temporary folder on another file system), also from the half installation 1.0.221 left behind.
  Window buttons are drawn by the page on Linux (`WindowButtons` in TopBar.tsx), Electron 29 has none there.

- Supporter: UncleAndy (PRs #201 merged as #204, #203 open, third PR with build / release workflow / Nix files follows). He tests Linux himself; the owner has no Linux machine.
- Rules agreed: **Windows stays the main release** and starts as today. The Linux build is an **extra, separate job** that attaches its AppImage to the same release: if it fails, Windows is still out. The in-app updater stays Windows-only until that exists.
- Linux code stays behind the platform switch (`apps/desktop/src/main/platform.ts`). Every Linux PR that touches Windows code paths (like the two installer fixes: unzip, torchvision) is read in the diff and tested on Windows before the merge.
- **Standing rule (owner, 30.11.2026): for every bug report, check first whether it has to do with the Linux changes.** What went wrong on 30.11.: #201 (platform layer) was merged on its own as #204 although its `engines.ts` calls functions (`isWindows`, `pythonGuidance`, `osReleaseText`) that came with #206; versions 1.0.11 to 1.0.14 shipped with that, the engine status failed on Windows ("Engines: null", all engines "not installed"), fixed in 1.0.15. So: (1) read a split Linux PR together with the ones it depends on and merge them in order, (2) before every Linux merge run `pnpm typecheck` (it covers the main program since 1.0.15; before it did not) and read the diff for names that are used but not defined, (3) test the installer on Windows after every Linux merge, (4) the Linux PRs of UncleAndy touch `engines.ts`, `models.ts`, `package.json` and `release.yml`: read those parts line by line.
- Issues about Linux get the label `linux`. Per release ask UncleAndy for a short test note (distribution, graphics card, what worked). Release notes list Linux fixes on their own line.
- To test on Windows (NVIDIA week): fast vocal separation install + one split; Seed-VC install and check that the repository is complete.

- **Engines folder setting** (issue #199, 30.11.2026): the *Models folder* setting moves only the models. The Python engines (venv with PyTorch, 4 GB CPU / 8 GB CUDA, `engines/venv` in the app data folder on C:) and the pip cache stay on C:, so a user with a full C: drive and a big D: cannot install. Idea: a second folder setting *Engines folder* next to *Models folder* (venv, pip cache, temp), the free-space check on that drive. Workaround given on the issue: robocopy + `mklink /J` of `engines` to D: (not tested by us; the free-space check uses the drive of the path, which should follow the junction).

- **Reapply for free code signing (SignPath Foundation)** (owner, 30.11.2026; the first application was declined on 2026-11-11 for too little public visibility). There is **no fixed star count**: SignPath names no minimum (checked 30.11.: terms and open-source page: no proprietary parts, two-factor login for SignPath and the repository, a fully automated build from checked-in source, OSI-approved licence, public repository; "project health" is judged). The owner would try again at about **100 stars** (72 stars, 17 forks on 30.11.). Better as a whole picture: 100+ stars, one or two references from outside (a blog post, a list entry, a forum or Reddit post), the Linux releases running (shows active care), outside contributors (UncleAndy). Before applying: (1) add a short **code signing policy** to the repository (describe the automated release workflow, who approves, two-factor login), (2) read the current application page on signpath.org (it could not be read in full on 30.11.), (3) apply in a quiet week and ask for the exact reason if it is declined. Until then releases stay unsigned (SmartScreen warns on new installers, explained in the wiki).
  **13.12.2026: second application prepared** (143 stars, 28 forks, 3 contributors, 331 merged PRs, about 14,000 downloads); **submitted by the owner on 13.12.2026, no answer yet (16.12.2026)**; if it is declined, the owner passes on the reason and we fix exactly that.

## Plan (owner, 17.11.2026)

- **0.50.0: VST plugins, VST3 and VST2 at the same time:** host, scan, Settings → Plugins list with ticks, plugin
  windows, plugins in the Studio inserts, on the master and in the Mastering chain.
- **Translations:** Japanese and Korean were removed in 0.99.2 (owner: only complete languages). The mastering assistant writes its suggestions in German or English only. See `docs/TRANSLATING.md`.
- **Done in 0.60.0:** ASIO output through the plugin host, VST instruments on MIDI tracks, free instruments (Dexed, Surge XT), Hardware rack look rebuilt. Next: test them with the owner (TESTPLAN section 11); Swiss rebuilt in 0.70.0; the Analog console look was removed in 0.70.1 (owner did not like it).
- **(done) 0.60.0: Settings → Audio, sound cards (owner, 17.11.2026):** more options for the audio output: choose the sound card
  / output device, other driver types such as **ASIO** (also WASAPI exclusive), buffer size and sample rate per device,
  and a **test tone** button to check that the right card plays. Idea: the JUCE plugin host already has JUCE's audio
  device layer (ASIO needs the ASIO SDK, which Steinberg now publishes under GPL-3), so it could play the app's output;
  plain outputs also work in the page (setSinkId). Plan it first and let the owner add to it.
- **Linux version: only after RC 1.0** (owner, 17.11.2026). Then: AppImage build, engine install on Linux; the owner
  can test it in WSL2 (WSLg) or a VM on Windows 11. Not before.
- **Help in the app:** the manual / wiki inside the app, in the chosen language (owner's idea).
- **New promo video** once VST is in (the owner plans it soon).

## Pending list (owner)

- **Album mastering** (Mastering step 6): several songs, the same loudness, gaps, one export. Put on the list on 2026-11-19.
- Plugin automation and presets: done in 0.71 / 0.73. Dexed in the instrument selector, VST instruments in + Effect… and the CH/KA button: 0.73.2, tested OK (15.4c/d).

## Ideas from the owner (19.11.2026)

- **AI Instruments (0.80.0):** virtual drummer, bass player, guitarist (owner's wish), MIDI-DDSP orchestra, ACE-Step cover. The singer is the Vocal Editor (0.90). MIDI-DDSP could only be tested here with untrained models (the model download from GitHub was blocked in the cloud session): the owner's first real run is test 16.8. ACE-Step cover cannot be tested by the owner without NVIDIA.

- **MIDI hardware:** 0.72 has Settings → MIDI. Later: Launchpad as a clip grid (needs a session / clip view), more device profiles (the owner tests with an Akai MPK Mini and a few others).
- **External hardware synths:** midi.guide (github.com/pencilresearch/midi, CSV per device, CC BY-SA 4.0, attribution needed) lists the CC/NRPN numbers of many synthesizers: could give named CC automation lanes for a MIDI track that plays an external synth. cc.mxrlkn.com could not be reached from the cloud session.

## Open technical items

- **Beat sync, ideas from the projects the owner linked (studied 12.11.2026):**
  Mixxx (`src/track/beatutils.cpp`: constant regions, rounding within the error range, adjustPhase) and opendj
  (`crates/engine/src/gridfit.rs`: numbered beats, robust line fit, round tempo only if the beats fit it, tempo
  sections, "unsure" grids) — rounding check and the unsteady warning are in 0.18.6. Still open: tempo sections for
  live songs (one warp marker per section, set automatically). auto-dj-ai: phrase grid (16/32/64 beats from timbre
  changes) could put "Sync together" on phrase starts. MixingBear: offset search maximising coinciding beats, a
  possible cross-check of the phase. emcdjapp, BeatSync-Engine: plain librosa beat_track, nothing new;
  MixPerfect: uses the BASS library's tempo detection.

- Test with real models on the owner's PCs: "→ MIDI" (needs Audio → MIDI (basic-pitch) in AI Engines), the stem mixer
  remix export, ACE-Step 1.5 install, Grok / Ollama chat. Stem splitting and saving to the Library are confirmed working.
- Test the new "Vocals + Instrumental (fastest)" mode (0.18.0) on the R9 290: does DirectML work, how fast is it,
  does the fallback to the processor kick in? Written from the audio-separator code, tested here only with a stand-in.
- Demucs runs on the CPU with AMD / Intel graphics (DirectML lacks the complex STFT); "Fast" is ~4x quicker than
  "Balanced" (4 models). An NVIDIA card with the CUDA variant is much faster.
- torchaudio 2.9+ needs TorchCodec for load/save: do not use `torchaudio.load/save` in the backend (use soundfile /
  librosa); `torchaudio.functional` is fine.
- Code signing: the SignPath Foundation application was declined (too little visibility). Reapply in 2–3 months with
  stars, articles, videos as references. Until then releases stay unsigned (SmartScreen note in README / manual).
- Ideas for later: VST3 plugins, Vocal Editor, AI Instruments, Karaoke Export with lyrics, Video Composer, a cloud
  render service (check model licences first: MusicGen weights are non-commercial), Electron → Tauri.

## Owner's wishes for coming features

- **Simple first install for RC 1.0 (owner, 20.11.2026):** a first-start wizard that installs everything a user needs in one go (Python check, AI engines, sound pack, free plugins as chosen). Before installing it shows how much disk space each part and the whole will use, checks the free space on the drive (and lets the user pick another drive for the models), and only then starts.
- **Better sound packs (owner, 20.11.2026):** after 0.90: optional high-quality packs to install later, all free and redistributable, all reachable through the npm registry: Salamander Grand Piano V3 (CC-BY 3.0, `@audio-samples/piano-mp3-velocity*`), the VSCO-2 CE orchestra and VCSL (CC0, `@minicut/music-samples-1/2`), MuseScore General / FluidR3 Mono SF3 (MIT, `@librescore/sf3`, needs SF3 = Ogg samples). Needs a multisample loader next to the SF2 player.
- **MIDI to singer (user wish, 20.11.2026):** a user asked for "MIDI to singer": sing a MIDI melody with lyrics. Planned as part of the Vocal Editor (0.90).
- **Vocal Editor (12.11.2026):** very short vocals must be possible too, down to a single word or a short phrase,
  to make vocal samples (one-shots and short vocal loops for the Library / Samples). Think: word or phrase,
  voice (male / female / style), language, tempo and key; result trimmed to the sung part (no silence), saved to the
  Library with tags so it can be dragged into the Studio. Note: ACE-Step 1.5 sings little or nothing with a one-line
  text in a 60–90 s song, so short vocals need their own approach (short length, the word repeated, then cut).
- **Where we stopped (13.11.2026, 0.30.7):** area 7 (Mastering 0.30.x) tested by the owner; 6c.19 (ACE-Step 1.5 LoRA) and 6c.20 (Stem Splitter button) passed with 0.30.8; open: 6c.21 (0.30.9 load/download text). Mastering step 4 is in 0.31.x and tested (test plan 7c, 17.11.2026); next is step 5 (VST3) when the owner wants it. Open idea: translate the rest of the Mastering page to German.
- **Mastering:** steps 1–3 of `docs/MASTERING-PLAN.md` are in 0.30.0 (test plan area 7). Next, step by step with the
  owner: 4 (assistant, editing), 5 (VST3 host), 6 (album). AI Chat and the rest (test plan 7b): ask what is missing.

## Things learned about working with the owner

- Talk German with the owner; code, docs and commits in English.
- Texts for the owner (YouTube texts, posts, emails) always shown in the chat itself, not only as a file.
- The owner does not want manual release steps: see the release procedure in CLAUDE.md, merge own PRs when green.
- Do not name other commercial products in texts (no "alternative to ACE Studio", no "RipX"); describe our own features.
- Do not use or download "free pro version" repositories of commercial software (cracks / malware risk, licence).
- The app's MCP endpoint is on the owner's PC (`http://127.0.0.1:38765/mcp`, 38766 if the port is busy): only a
  Claude session running on that PC can reach it (`claude mcp add --transport http ai-music-studio <url>`).
- ElevenLabs free generations were often busy; Splice downloads spend credits (ask first).

## Remix / Mashup (owner, 05.12.2026)

New tab **⇄ Remix** in Create, right of Loops (Simple | Studio | Loops | Remix). Options: **Make me a remix** (one song in, another version out, other style by prompt) and **Mashup** (two songs: voice of one over the music of the other). Methods: AI cover (ACE-Step source/strength, `source_track`, `source_task=cover`, already in Create → Advanced) and **Exact notes** (audio → MIDI with tempo/key/chords, replayed by new instruments).
- Mashup building blocks: Stem Splitter (vocals/instrumental), tempo/first-beat in the Library, `services/samples.py` `stretch`, key detection in `services/transcribe.py` (`key_of`). **Missing: pitch shift of whole tracks** (needed for different keys). Tempo gap up to about ±10 %, half/double tempo ok.
- Not unique on the market (Loudly, MusicGPT, Somic AI, Fadr offer remixes): selling points are local, free, with Studio and Mastering in one program.
- Hint about rights for mashups of other people's songs (like MuScriptor).
- 5 layout mock-ups are in `docs/mockups/remix/`; the owner chose **option 3 (step by step)** on 05.12.2026. Built in 1.0.62 (`components/create/RemixWizard.tsx`, mode `remix` in `CreateMusic`): only *a remix of one song* via ACE-Step cover. **1.0.63: cover/remix works with all ACE-Step models** (v1 `audio2audio`; 1.5 via `GenerationParams.task_type=cover, src_audio, audio_cover_strength` in `ace15_worker.py`; acestep.cpp via multipart `/synth` with `request`+`audio`+`ref_audio`, `cover` / `cover-nofsq`, `acecpp.cover_params`). Written from the engines' docs, **not yet heard on real hardware** (owner has AMD + acestep.cpp: test plan 131); the mapping of the slider to strengths may need tuning. Next: *Exact notes* (audio → MIDI → instruments, works on the CPU, testable by the owner), then *Mashup* (needs pitch shift), and check whether acestep.cpp can do cover/repaint.
- Cover quality cannot be tested without an NVIDIA card (owner has none); needs testers.

## Linux 1.1.0 and videos (owner)

Linux 1.1.0 waits for UncleAndy's tests (he wrote in #275 that he tests with the LLM and other functions in the week after 05.12.2026). Linux is built in parallel with every release (AppImage, `latest-linux.yml`, in-app updater since 1.0.51). After 1.1.0: Linux section in README and wiki (credit only if he agrees), then a new video and tutorials (style rules above in this file).

## Layouts (planned for a later version)

The owner wants, next to light / dark, a choice of whole layouts (structure, type and controls, not only colours), and
they should not look like the usual "AI app" style. Mock-ups made on 2026-11-18; the owner liked:
1 **Analog console** (warm wood, amber display, mixer strips with VU needles at the bottom), 3 **Swiss / brutal**
(white and black, very large type, orange, transport as big blocks, navigation bar at the bottom) and 4 **Hardware rack**
(grey device fronts with screws, green LCD, LED buttons, effect rack with knobs). 1, 3 and 4 are in the app since 0.51.4 (Settings → Appearance: console, swiss, rack). Five further ideas were shown
(tape machine, modular with cables, vertical timeline, blueprint, pocket device); the owner's choice is still open.

### To do (owner, 06.12.2026): the next days only optics and small bugs; Mashup and the rest of Remix wait

- **Mashup (to do, later):** build only the version without a big graphics card: Stem Splitter (vocals of song A, instrumental of song B) + tempo match (`services/samples.py stretch`, library tempo / first beat) + **new pitch shift** for different keys (`key_of` in `services/transcribe.py`), all on the CPU. A mashup that uses an AI cover (ACE-Step) needs a card with 8 GB or more like the Remix, so it is not the first step. Show 5 layout mock-ups first (standing rule). Hint about rights for mashups of other people's songs.
- **Remix:** stays as it is (needs a large ACE-Step model and 8 GB graphics memory with the fast Turbo models, page says "Not tested yet"). Nobody on the team can test it now (owner AMD 4 GB, Skorpionus 4 GB, #264). Change nothing until somebody with a big card reports. *Exact notes* (audio → MIDI → instruments) is the next Remix step, also waits.
- **Not tested by the owner (no hardware this week):** Remix on big cards (test plan 130-132), the Linux AppImage and Nix files (Andy tests this week; then 1.1.0 with a new video and tutorials). Whatever is built from now on should be testable on the owner's PC (CPU / 4 GB AMD) or marked "not tested yet" in the app, README and wiki.
- KVR Audio forum post is live (06.12.2026): https://www.kvraudio.com/forum/viewtopic.php?p=9340443#p9340443 (KVR is blocked from the cloud session: the owner pastes replies as text).


## YouTube: what works, for the next videos (owner + analysis, 07.12.2026)

Numbers of the "Create your Track" tutorial after about one day: 889 views, click rate 9.7 % (2,444 impressions), average view 0:56 of 2:16 (41 %), +7 subscribers, 10 shares, 17 likes, 83.9 % of views from browse / suggested, only 4.8 % from notifications, search 2.8 %. Retention falls evenly, no single drop.

For every new video:
1. **Show the finished song in the first 5 to 10 seconds** (result first, then the how-to): the first seconds decide retention.
2. Same tutorial style and the same kind of thumbnail (the click rate of 9.7 % is good).
3. **Pinned comment** right after upload with the download link, the GitHub link and the demo songs page (owner does this; done for the tutorial).
4. **End screen / info cards** to the 1.0 video and the next tutorial (done for the tutorial).
5. Let the A/B title test run for some days before changing a title (running for the tutorial).
6. Keep titles with "free", "local", "no cloud" (search and suggested traffic).
- **Cover picture for a finished track** (idea of the owner, 13.12.2026): after a track is made in Create (or from the Library), a button makes a cover image for it from the title, style and lyrics (a prompt that can be edited), saves it next to the song and writes it into the MP3/FLAC as the album cover (ID3 picture), and shows it in the Library and in the album export. Check first which image model runs locally and on the owner's AMD card (a small Stable Diffusion / SD-Turbo type through DirectML, licence and size), how long it takes, and square 1:1 size for streaming services (3000 x 3000 upscaled). Show 5 mock-ups first (standing rule for new functions). Not before version 1.1.
  - **Licence check for the cover model (13.12.2026):** `IDKiro/sdxs-512-dreamshaper` and `IDKiro/sdxs-512-0.9` (SDXS, one step, small): **OpenRAIL++** (commercial use allowed, only use restrictions, no revenue limit): best candidate. `stable-diffusion-v1-5`: CreativeML OpenRAIL-M (also fine). `stabilityai/sd-turbo` / `sdxl-turbo`: **Stability AI Community License** (free below USD 1M revenue, commercial use must be registered with Stability AI, "Powered by Stability AI" must be shown): avoid. Speed (from FastSD CPU, Intel i7-12700, OpenVINO): SDXS about 0.8 s, SD Turbo 1.7 s per 512x512 image; plain PyTorch on an AMD CPU is slower (not measured). Still to measure on the owner's PC (R9 290, 4 GB, DirectML environment): load time, VRAM, seconds per image with SDXS and with SD 1.5 fp16; and the CPU-only time.
  - **Decision (owner, 13.12.2026):** only SDXS (OpenRAIL++) comes into question for cover pictures. The idea is parked for now (not before 1.1); measure on the owner's PC then.
  - **Variant: cover picture through an online service with the user's own API key** (owner's question, 13.12.2026; **low priority**, after 1.1): Gemini / Imagen, OpenAI or another image service; the user types in their own key, the app sends an editable image prompt and gets the picture back. Pro: much better pictures than SDXS, runs on every PC (also without a graphics card), no waiting. Contra: every picture costs the user a few cents; title, style and maybe lyrics leave the PC (against "your music stays on the PC"), so only optional with a clear warning before the first use; the key must be stored safely on the PC only and never in logs or feedback reports; each service has its own terms and prices. Fits with topcheese's wish (#365) for online services with API keys: one "Online services (optional)" settings page, first for cover pictures, maybe later for music. Local SDXS stays the other route.

## Video for 1.1 (owner, 14.12.2026): Mac + Linux + new look

The big milestone video: the owner wants to remake the "best video" when 1.1 comes (new layout and colours, Mac and Linux versions). Notes so far:

- **Numbers on 14.12.2026.** YouTube channel started from zero: 835 subscribers (872 incl. the second channel), about 95,600 views, 89,500 of them in the last 30 days, 606 watch hours. Videos: 1 "Free AI Music Maker & DAW for Windows" (26.11., after the first, 7.2k) → 2 "NEW: VST Instruments, ASIO & 5 Looks" (18.8k) → 3 "1.0 – 100% Free & Local: VST + ASIO, Stems, Mastering" (52.5k, by far the best, the algorithm liked it). Each main video more than doubled. Tutorials get far less (mastering 6.8k, create 2.7k, stems 0.9k): people watch tutorials after they know the program. 62 % of the views came through the subscriber feed, average viewed 35 %, the best short 97 %. Visitors: USA 25 %, Germany 15 %, India 11 %, Russia, Italy; 99 % male, mostly 35 to 64. GitHub: 71 % of the visitors come from youtube.com, ChatGPT sends some too; about 25,600 release downloads (about 12,000 of them are update checks, real installer downloads about 8,600: roughly 4,000 to 6,000 Windows users and about 1,000 on Linux; about 300 to 500 installations start the app per day).
- **Strategy.** (1) Milestone videos only when there is real news (Mac, Linux, 1.1 new look), same build as video 3: app screenshot, big "FREE", one sentence with the new thing, short (about 2 min), result with sound in the first 5 seconds. (2) Result instead of tutorial ("Make a full song with vocals, free, offline", "Free mastering before/after"); tutorials short as shorts or a playlist. (3) Search words from the analytics in title and description: "ai music studio", "free daw", "ai mastering", "free plugin", "local ai music generator". (4) Maybe a comparison "free local alternative" (honest, no brand bashing). (5) Answer the comments, pin a comment with the download link, Mac/Linux tester text. (6) Shorts with a finished song from the demo page.
- **Before the video:** the Mac build must be confirmed on a real Mac (issue #384, tester topcheese, M2 MacBook Pro 16 GB; the unsigned test build is the workflow "Mac test build (Apple Silicon)"); Linux is in (AppImage, UncleAndy). Show 5 mock-ups for the new layout first (standing rule); the layout and colour changes come in 1.1, not before.
- **Mac plan:** the owner has no Mac: GitHub builds it, testers run it. The owner's Mac/Linux "testers wanted" text was posted under about 25 YouTube comments (pointing to the issues page with the title "Mac tester").

## ElevenLabs as an online option (owner, 15.12.2026): next options, own brainstorming first

**Idea.** An optional online engine through ElevenLabs. The owner made radio jingles with it and found it very good: a large choice of voices (rapper, singer, presenter, hundreds of natural voices and languages). Interesting for vocals, voice-overs, jingles and maybe songs (Eleven Music).

**Rules from the owner.**
- **No money out of our pocket, no fixed costs.** The user who comes from us takes out his own ElevenLabs subscription and enters his own API key in Settings (same model as outsourcing cloud rendering and as the online variant of the cover picture). We never pay for or resell credits.
- A separate brainstorming session is planned to check **all** options (also the cloud rendering idea) before anything is built. Not before 1.1.

**What the research found (15.12.2026, check again before building).**
- Affiliate programme: about 22 % commission for the first 12 months on referred payments (some sources: 11 % on Business, unverified), paid through PartnerStack, disclosure required ("affiliate link"), commission is deducted on refunds, the programme can be ended by ElevenLabs at any time. Terms: elevenlabs.io/affiliates-terms. So a clearly marked "Create an ElevenLabs account" link in the app would be possible; reselling under our own name would need an own contract (no reseller terms found): not wanted.
- Eleven Music API: for paid plans, with monthly limits; commercial rights depend on the plan (film, TV and big games need Enterprise); putting output into a music library needs written permission. Terms: elevenlabs.io/eleven-music-model-specific-terms. Would go onto the wiki page "Rights on Your Tracks" if built.
- Swiss German: no proof that ElevenLabs sings or speaks it (only Swiss-French accent found); the 59 singing languages claim of a marketing page is unverified.
- No free Swiss German singing model exists (searched Hugging Face): only speech models (SwissDial-TTS, piper-swissdial CC BY-NC, Orpheus LoRA) and Swiss German speech recognition (Whisper variants). Own LoRA training for ACE-Step would be the clean way, later with an NVIDIA card (needs recordings with clear rights).
- First step for Swiss German today: ACE-Step with language German, lyrics in dialect spelling, style `swiss german dialect, bernese accent`; the owner tests it (15.12.2026). Dialect entries in the language menu only after a good test.

**Swiss German test, result (owner, 15.12.2026): works, "sounds very good Bernese".**
- Engine: ACE-Step 1.5 **Turbo fast** (acestep.cpp, Vulkan). It ran on the owner's old AMD Radeon R9 (4 GB): 156 s song in 235 s per take. XL Turbo does not fit in 4 GB (Vulkan out of memory at 184 s; the graph buffer grows with the song length).
- Settings: language German, 8 steps, 100 BPM, 4/4, a major key, 2:30 to 3:00, lyrics in Bernese dialect spelling.
- Style prompt that worked: `swiss german dialect, bernese accent, mundart pop, warm male vocals, acoustic guitar, light drums, 100 bpm, feel-good, singalong chorus, catchy melody, polished modern production, bright hooks, tight drums, memorable chorus`.
- Evening experiments planned: more dialects (Zurich, eastern Swiss) and a **rap** in dialect. Then decide on dialect entries in the language menu (they would map to German plus the style hint). Idea for the app: on a 4 GB card suggest Turbo fast and warn on XL Turbo.
- Other ideas to keep: the owner's Swiss songs with rights as training data for an ACE-Step LoRA (NVIDIA card, January); the speech models listed above as experiments; VoiceRSS as an online option (dialects unverified); "speech first, then Vocal Editor / voice conversion sings it" (untested).

**Questions for the brainstorming.** Which ElevenLabs function is meant (music, text-to-speech voices, voice changer, sound effects)? Where in the app (Create, Vocal Editor, Library, jingles)? How does the key get stored safely? Rights note per plan in the app.

## Remix as a club version (owner, 27.12.2026)

What the owner means by a remix: take **any song** (also a rock song) and make a **club version**: the **original vocals stay unchanged** and are only fitted to the new song, the music is new, **BPM and length can differ** from the original. Today's Remix page does something else (the model sings the song again, same length).

- **Vocals:** three choices: keep the original vocals, sing the lyrics again with a new voice, **no vocals at all**.
- **Settings the owner wants** (from a web remixer they sent): genre chips (House, Techno, EDM, Drum 'n' Bass, Reggaeton ...), an optional description, lyrics that can be edited, a tempo slider 60-180 BPM, voice of the singer; plus the length.
- **Prompt:** the user writes what kind of remix they want; whoever does not know is asked by the app (style, BPM, length, mood) and the prompt is made from the answers.
- Maybe a **paid option** later (idea of the owner, decide only when the sound convinces).
- **Built in 1.0.203** (`services/club_remix.py`, Remix page): the three choices for the singing, tempo, length, way (a). The owner approved the first test (27.12.2026: tempo and vocals are right). **Owner, 27.12.2026, the goal of the remix:** (1) the app analyses the song and recognises its genre and style (tempo, key, mood, voice), (2) it asks questions, (3) it makes the track from both. Being tried: the engine's own `/understand` (describes a song). **Owner, 27.12.2026:** the vocals either stay original (only the tempo changes) or sing in another key (built: pitch slider), maybe with AI functions (idea: the voice exchange on the separated vocals inside the remix); a club remix is for the dance floor and must hit the genre. **Still to do:** questions of the app for the prompt, a nicer layout (5 proposals first), report of the owner's Radeon (time, graphics card busy?).
- **Stem Splitter on AMD (owner, 27.12.2026: every mode should use the graphics card).** The two fast modes already can (DirectML). *Quality* (Demucs) runs on the processor: about 4:30 minutes for the first half of a 3:29 song on the owner's i7-3930K. Look for a Vulkan or DirectML way for Demucs.
- **Way that was tested:** separate the voice, bring it to the new tempo and into a new arrangement, then new music: (a) ACE-Step 1.5 **Base** with the task `complete`, which hears the voice (Turbo cannot do it), or (b) text to music with fixed tempo and key. The original voice is laid on top. Then 5 layout proposals before building.

- **Beats (28.12.2026, 1.0.204):** `services/beats.py` ("Beat This!", ONNX, MIT, final0 83 MB; small0 10 MB was worse in 2 of 20 songs). Checked by hand: in the owner's test song `samples.analyze` was exactly half a beat late (open hi-hats), so all tests and 1.0.203 had the vocals half a beat off. About half of 26 songs wander by 50 to 600 ms, which one tempo cannot follow: `club_remix.to_grid` moves every beat. `samples.analyze` uses the model when the file is there (it is downloaded with the first remix). Next: download it for the Studio too, and set warp markers from it.

- **Owner's verdict on the remix of 1.0.204 (28.12.2026): "terrible, the voice much too loud"**; the vocals themselves fit. Measured on their file: between 300 Hz and 5 kHz the voice is 13 to 15 dB above the music (in the original 2 dB below). The music of the Base model is almost only sub bass, and `finish` set the levels by plain RMS, which hears mostly bass. To do for 1.0.205: levels by ear (K-weighting, presence band), better music (being tried: Turbo `cover` of the song's own instrumental on the new grid, 8 calculations instead of 60).
- **Graphics card in a remix:** Compute 0 was at 99 % on the owner's Radeon, only its memory was half full: more speed needs fewer calculations.
- **Remix page:** the owner wants no free text for the style, but more fixed genres (20 in the mock-ups). 5 layouts with song analysis and questions: `docs/mockups/song-analysis/`. **Chosen (28.12.2026): proposal 3 (three suggestions) with the style map of proposal 5 and an optional prompt field: `option-6.png`.**

- **Built in 1.0.205 (28.12.2026), the way the owner approved ("right direction, much better"):** `services/club_arrange.py`: verse and hook of the song → arrangement → sketch from the song's own chords and the drums of the style → the chosen Turbo / XL Turbo model plays it new (cover, strength 0.4, parts as lyrics) → vocals arranged into it, tuned, level by ear. No Base model any more. Checked here: the whole way with one song (124 BPM), the planning with a rock song (70 → 126 BPM). **Still open:** the computing time on the owner's Radeon, other styles by ear, songs without a clear chorus. An old Base model (1.4 GB) stays on the disk of people who used 1.0.203/1.0.204: offer to delete it (ask first).
- **1.0.206: the new Remix page** (option 6 of `docs/mockups/song-analysis/`): `RemixWizard.tsx`, `remixStyles.ts` (map, suggestions), `services/song_analysis.py` (CLAP, Apache-2.0, only the hearing half, 78 MB; its words are precomputed in `data/song_words.npz`). Whether a man or a woman sings is not reliable, so the page says only "low / high voice", measured on the separated vocals. Mashup and "same notes, new instruments" are no longer announced on the page (still wanted, see below). **Next for the remix:** the owner's verdict and computing time, voice exchange in the remix, splitting the music into its tracks for the Studio.

- **Owner's test of 1.0.206 (28.12.2026): "quite good, right direction", under 3 minutes for 1:00 on the Radeon; "after 0:30 still a little strange".** Measured: beat exact (1.3 ms), voice level right, but the new music had no notes at all, only drums and noise (`club_arrange.notes`: 0.03; finished songs 0.23 to 0.43), so the vocals of the drop had no harmony. The key had not been given to the model either (D minor at 0.55, just under the limit). **1.0.207:** `finish` measures the new music and adds the chords of the song when there are none (`with_chords`), `key_name` accepts a little less when no other key comes close; tempo and length moved to the Parameters column (owner's wish), power and vocals stay beside the map.

- **1.0.208 (28.12.2026): instruments of the style** (`services/club_keys.py`), real break (`club_arrange.shape`), better words. Owner: melodic techno has everything now, progressive house sounds more like the genre and better; the vocals rather too loud in every version. **1.0.209:** vocals 3 dB quieter, slider -12 to +6 dB. **Open:** house was still heard as deep / progressive house in a test run; when the model already plays the style well, the instruments (level 2.2 in `KEYS_LEVEL`) may be too loud.
- **1.0.210: styles that differ.** Owner on 1.0.208: "it all sounds very alike". Causes: the same long list of words behind every style, and the sketch. Now the model plays freely (text2music, no source, no planning step) from the words of the style, tempo, key and parts. `own_beats` follows its beats from the first "one", `groove` measures the beat in the drops, `drums_for` adds the drums where it is missing. Owner on the demos: house and drum and bass well hit, melodic techno and progressive house "only pads, no beats" → drums added. **1.0.211:** the first measure took the trance bass for a kick ("only a break, no beat"); now a kick needs a strike at 110 to 400 Hz on the beat. **1.0.212:** owner on 1.0.211: kick is there, but "the music does not fit" and house has a double kick. The model keeps the key but plays its own chords: `club_harmony` puts the bars that fit the vocals and the song's chords in every place (fit melodic techno 0.38 → 0.62, disco 0.41 → 0.68). `without_kick` takes a faint kick out before the app's kick joins. **1.0.213:** owner on house with 1.0.212: "I hear no kick any more". A faint kick (3 to 4 dB over the bass) counted as a beat; now it needs 5.5 dB (audible ones have 7 to 11). The genre ranking (CLAP) did not agree with the owner's ear on drum and bass: his ear counts. XL Turbo took 3:10 for 1:00 on his PC with 1.0.209. Next idea: several short takes, the app keeps the one that fits the style best.
- **1.0.214: the song played anew.** Owner on 1.0.213: "the remix tool simply makes no good tracks, it must make better club tracks". Measured: the raw music of the model had little bass (-5 to -15 dB against the whole, good songs -1 to -3) and soft strikes. The owner's best own track had production words in its prompt (hard kick, rolling bass, modern polished club mix) and vocals, exactly what 1.0.210 had taken out. Now: the arranged song at the new tempo is the source (cover, strength 0.5), production words per style, the model's singing is separated out, the original vocals go on top, the music is not cut or layered any more. Owner on the first sample: "better than everything before". `club_harmony` and `club_keys` are gone (see git history).
- **LoRA with the fast engines (found 28.12.2026):** on Vulkan cards the 4-bit model cannot take a LoRA (no Q4_K → F32 in ggml-vulkan), so the app has made those songs without it since 1.0.30. Fixed in 1.0.215: engine build 2 (`.github/acestep/changes.patch`) merges on the processor and packs the weights again on all cores; the app replaces the program at the start (`updateAceCpp`). The trigger word is added since 1.0.214 (`lora_info.py`). Open: the default strength is 0.75 where most makers ask for 1.0.
## Remix memory (25.12.2026, 1.0.190)

Measured with acestep.cpp dea01b4 (CPU build, graph size of the music model, 4-bit models; weights Turbo 1379 MB, XL 2851 MB). Working memory with flash attention at 240 / 480 / 600 s: Turbo 579 / 1192 / 1512 MB, XL 855 / 1743 / 2200 MB; without: Turbo 959 / 3026 / 4491, XL 1673 / 5576 / 8364. A remix needs the same as a normal song of that length: the source is encoded in tiles before the music model is loaded, the tokeniser needs 1 MB. Formula: `acecpp.remix_needs_mb`. Not yet run on a real 4 GB card: the owner tests.

## Parked until the RTX 3060 is installed (owner, 16.12.2026)

No big engine changes and no tests on the 4 GB Radeon R9 until the owner has the 3060 ("tests with my card are pointless").
- **XL Turbo fast on 4 GB:** the other program "ACE-Step Studio" renders XL Turbo Q4 for a 186 s song fully on the GPU in about 8 minutes (8 steps); our app ran out of Vulkan memory at 184 s. Ideas: newer acestep.cpp (our build is commit 973517b from 17.11.2026, upstream was dea01b4 on 14.12.2026, mostly robustness fixes plus newer ggml/Vulkan); finer memory settings for XL. A newer build must NOT simply become the default: the app takes the newest pre-release tag `acestep-cpp-*` (see `pickBuild` in `acecpp-files.ts`), so test it as a separate, hand-chosen build first. Ask the owner for a backend log of the XL failure if he wants it looked at.
- Vocal versions (1.0.135) and the "change the voice of a finished song" button: the button on a finished take is not built yet; first see how the Seed-VC quality sounds.

## Height of new songs for an own voice (24.12.2026, 1.0.180)

- 8 clips of ACE-Step 1.5 (ballad, house; one seed each): "male vocals" sang at MIDI 57.5 / 58, "deep male vocals" 57.1 / 60, "deep bass-baritone male vocals, low register" 56 / 56.2, half-spoken wording 56.1 / 48.5. Words alone are not enough, so `revoice.song_fit` moves the new song (music at most 4 semitones, drums unchanged, vocals plus an octave if needed) to about 6.5 semitones above the speaking pitch.
- `services/transpose.py` is our own phase vocoder: noise beside the notes -44 dB, attacks within 2.5 ms; ffmpeg's rubberband was far worse with held chords.
- Not yet heard by the owner: how the moved music sounds, and whether ending at 5 semitones is too low.
