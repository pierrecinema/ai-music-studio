# Settings ⚙

> 📍 **In the app:** gear at the bottom of the left menu &nbsp;·&nbsp; [[Home]] &nbsp;·&nbsp; **click an option below** for the detailed description

![Settings, AI Engines](https://raw.githubusercontent.com/pierrecinema/ai-music-studio/main/docs/screenshots/settings-ai-engines-v1.png)

![Settings, Audio](https://raw.githubusercontent.com/pierrecinema/ai-music-studio/main/docs/screenshots/settings-audio-v1.png)


Open with the gear at the bottom of the left menu (Ableton layout: Ctrl+,). Close with ✕, **Esc** or the gear again.

### Options

<sub>Click a line to open the detailed description.</sub>

<details>
<summary>**General** &nbsp;<sub>Language:</sub></summary>

Language: the whole app in English, Deutsch, Français, Español, Italiano, Português, Русский and 中文

</details>

<details>
<summary>**Plugins** &nbsp;<sub>Your VST3 and VST2 plugins, 64-bit and 32-bit (a 32-bit plugin runs in its own 32-bit plugin host):</sub></summary>

Your VST3 and VST2 plugins, 64-bit and 32-bit (a 32-bit plugin runs in its own 32-bit plugin host): the folders that are searched (the usual ones, also under *Program Files (x86)*, plus **Add folder…** for your own), **Search for plugins** (also runs by itself on the first start), the list with name, vendor, type, format and bits, and a tick per plugin for the ones shown in the [[Studio]]. Files that could not be used (for example a plugin that crashed while being checked) are listed below. **Free plugins** (0.82): the 40 plugins of the LANDR list *Best Free VST Plugins (2026)*, filtered by effects, instruments and MIDI, each with ✓ when the plugin search found it. Open-source ones (Surge XT, Dexed, CHOW Kick, Stochas) **Install** with one click from their official release into the app's plugin folder; for the others **Download page ↗** opens the maker's site (some ask for a free account or their own installer app), then **Search for plugins** finds them. MIDI plugins (sequencers, arpeggiators) are listed; playing their notes through an instrument comes in a later version

</details>

<details>
<summary>**AI** &nbsp;<sub>Provider for the AI Chat (Claude, ChatGPT, Grok, Ollama), API key, model</sub></summary>

Provider for the [[AI Chat]] (Claude, ChatGPT, Grok, Ollama), API key, model

</details>

<details>
<summary>**AI Engines** &nbsp;<sub>Tick packages and Install selected:</sub></summary>

Tick packages and **Install selected**: see [[Installation and Setup]]. **Engines folder**: where the engines are installed (default: the app's data folder on the system drive; choose another drive if C is full; installed engines stay in the old folder). **ACE-Step fast** (Windows): ACE-Step 1.5 through Vulkan for AMD, Intel and NVIDIA cards, see [[Create Music]]; *advanced*: extra switches such as `--no-fa` (try it if songs sound wrong on an older card) and the planning step. PyTorch variant (CPU or NVIDIA CUDA). The log can be selected and copied (Ctrl+C or right-click)

</details>

<details>
<summary>**Hardware** &nbsp;<sub>Live cards for GPU, VRAM, CPU and RAM load (like in the Create progress panel);</sub></summary>

Live cards for GPU, VRAM, CPU and RAM load (like in the Create progress panel); what your PC can run and how fast: rating (*Entry* to *Studio*), per feature *Runs well* / *Slow here* / *Not possible* with reasons; *Show backend log file*

</details>

<details>
<summary>**Models** &nbsp;<sub>Downloaded models with size and state;</sub></summary>

Downloaded models with size and state; **Change folder…** (move the models to another drive), **Delete to free space**, **Free up space** (download caches), LoRAs

</details>

<details>
<summary>**Shortcuts** &nbsp;<sub>Key layout Ableton Live or Cubase, plus your own keys for free combinations (column Yours), with …</sub></summary>

Key layout **Ableton Live** or **Cubase**, plus your own keys for free combinations (column *Yours*), with the full list: [[Keyboard Shortcuts]]

</details>

<details>
<summary>**Audio** &nbsp;<sub>Sound packs:</sub></summary>

**Sound packs:** recorded instruments for MIDI tracks, each installed once with *Install*: **Band** (recorded drum kit, electric bass, electric / acoustic / nylon guitar, about 47 MB), **Salamander Grand Piano** (concert grand, 22 MB), **VSCO-2 Orchestra** (violin and cello sections, French horn, trombone, about 330 MB), **MuseScore General** (every General MIDI instrument, 48 MB) and **GeneralUser GS** (every GM instrument, 28 MB). The best installed pack plays each instrument (piano: Salamander; strings and brass: VSCO-2; drums, bass and guitars: Band; the rest: MuseScore General, then GeneralUser GS). *Remove* deletes a pack. Like the audio preferences of other DAWs. *Audio device:* driver type: **Windows** (standard) or **ASIO / other drivers** (through the plugin host: driver ASIO, Windows Audio or DirectSound, the device, its outputs, sample rate and buffer size, and **Driver settings (ASIO control panel)**; for the mainboard sound install ASIO4ALL or FlexASIO; the Library and Create previews stay on the Windows device), **audio input device** (recording, or *No input*), **audio output device** (used everywhere in the app; *Refresh* after plugging something in). *Sample rate:* playback rate (automatic or 44.1–96 kHz) and the **export sample rate**. *Latency:* **buffer size** with the real input, output and overall latency, **driver error compensation** (ms, moves recordings earlier). *Test:* **test tone** on / off with volume and frequency (to hear whether the right card plays) and **simulated CPU load** (turn it up while a song plays: if it crackles early, use a larger buffer) **Add your own SoundFont…** copies a `.sf2` / `.sf3` file of yours (for example Timbres Of Heaven; up to 1.2 GB) into the app; its instruments play first, before the installed packs, and **Delete** removes it again.

</details>

<details>
<summary>**MIDI** &nbsp;<sub>MIDI keyboards, pad controllers and Launchpads:</sub></summary>

MIDI keyboards, pad controllers and Launchpads: per device **Notes** (play and record the selected track) and **Control** (knobs and buttons drive the app); a ready mapping for known devices (Akai MPK Mini, Arturia MiniLab / KeyStep, Novation Launchkey), **Learn** for any control; a Launchpad grid for markers, mute, solo, select and volume. See [[Keyboard-Shortcuts]] for the keys.

</details>

<details>
<summary>**MCP** &nbsp;<sub>Everything to let AI agents (Claude Code and others) use the app:</sub></summary>

Everything to let AI agents (Claude Code and others) use the app: status and address of the MCP server with **Copy**, the ready command for Claude Code, the entry for other MCP clients, the list of tools and safety notes. See [[MCP]]

</details>

<details>
<summary>**Appearance** &nbsp;<sub>The look of the app:</sub></summary>

The look of the app: **Dark**, **Light** or **Hardware rack** (grey device fronts, green LCD, amber; the effect rack at the right folds away with ›)

</details>

<details>
<summary>**Updates** &nbsp;<sub>Current version, Check for updates, install with one click</sub></summary>

Current version, **Check for updates**, install with one click

</details>

<details>
<summary>**About** &nbsp;<sub>Version, project page on GitHub, report a problem, Donate with PayPal and Buy me a coffee (Buy Me…</sub></summary>

Version, project page on GitHub, report a problem, *Donate with PayPal* and *Buy me a coffee* (Buy Me a Coffee)

</details>

