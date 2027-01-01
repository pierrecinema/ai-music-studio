# AI Chat 💬

> 📍 **In the app:** the window at the bottom of the Studio, the panel on the right of the other pages &nbsp;·&nbsp; [[Home]] &nbsp;·&nbsp; **click an option below** for the detailed description

![AI Chat](https://raw.githubusercontent.com/pierrecinema/ai-music-studio/main/docs/screenshots/ai-chat-v1.png)

The chat is the **assistant panel on the right** of every page (it is not in the left menu any more). Close it with the **×**; open it again with **✦ AI assistant** in the top bar. In [[Mastering]] it stays closed until you open it there (since 1.0.226), so that the equalizer has the whole width.

### The AI window in the Studio (since 1.0.229)

In the [[Studio]] the assistant is a **window at the bottom centre, over the tracks**. **✦ AI assistant** in the top bar opens it, **×** closes it. Drag it by its upper edge; a double-click there puts it back in the middle.

| Button | What it does |
| --- | --- |
| **⚡ Actions** | ready-made tasks: build a song together, add drums, a bass line or chords, effects, an automation, a better mix, what is missing |
| **+** | adds the selected track, the bars of the loop, or an audio or MIDI file to your question |
| **the name of the AI** | switches between the AIs that are set up |
| **⚙** | Settings → AI |
| **the window with the bar at the right** | shows the assistant at the side, as in the other menus; the button in its header brings it back to the bottom |
| **↑ / ■** | sends your question / stops the AI |

**Go on writing while it works** (since 1.0.230): what you send in the meantime waits under *Next, as soon as this is done* and goes out by itself, to the AI that is chosen then. **×** takes it away again. The line above it shows which AI is working and for how many seconds.

**Limits of the free services:** every step the AI takes in the Studio is one request; a larger order needs several. Since 1.0.232 the app waits by itself when a limit per minute is reached. When the limit of the day is reached it says so, with the time until the AI is available again, and offers another model or another AI.

**When an AI is overloaded or fails** (since 1.0.231): the app first tries again by itself for about half a minute. If that does not help, **Try again with …** asks the same AI once more, and **Go on with …** sends the same question to another AI you have set up; it answers from then on. What was already done in the project is not done twice.

**It builds in your project.** It knows the tracks, the selected track and clip, the playhead and the loop, so “this track” and “here” work. While it works, its steps are shown. When something is open, it asks a short question: click one of the answers or type your own. When it asks for the **genre** of a song, its suggestions come first and all other genres of the song generator are beside them (since 1.0.234). Below the answer, *… changes in the project* lists what it did, and **Take back** puts the project back to where it was before the answer (**Bring back** returns to it).

What to ask, for example: “Build a house song with me”, “Put a filter on the pad that opens until bar 9”, “Copy the chorus to bar 33”, “Make the synth pump with the kick”, “Which key is this in? Add a bass that fits”, “Measure the mix and make it better”.

How well it works depends on the model: large ones (Claude, ChatGPT, Gemini Pro) handle long orders best, small free ones do better with one task at a time.


A music assistant for chords, lyrics, song structure, mixing tips and ideas, **that can use the app**: ask it to make a song ("make me an afro house track with female vocals") and it starts the music AI itself with the model chosen in Create music; the progress shows in the chat, and the finished song can go to the Studio with one click (it is in the Library too). It can also check a job, list LoRAs, split stems, master a track and suggest chords. Set up one or more AIs in [[Settings]] → AI:

### Several AIs side by side (since 1.0.228)

[[Settings]] → **AI** shows every service one below the other, in groups: first what is **free** (with a free key, or on this PC without one), then the services with a **starting credit** and the **paid** ones. A **green tick** marks the ones that are set up. Beside every key field is the link **Create a key ↗** to the right page of the service, and **Check** tests the key at once: it fetches the list of models (they then stand in the list beside it) and asks the chosen model for one word, so you also see how fast it answers. That works for models a service leaves out of its list, too (Z.ai does that with its free one). With some services, above all NVIDIA's free one, a key can be right while a model hangs: then choose another model.

Save as many keys as you like. At the top of the assistant you **switch between all AIs that are set up**; *+ Set up another AI…* leads back to the settings.

| Service | What it costs | Good to know |
| --- | --- | --- |
| **Gemini** (Google) | free level with limits | choose **Flash-Lite**: many free requests a day; the larger Flash models only allow about 20 |
| **Groq** | free level, small limit per minute | very fast; long orders in the Studio can pause for a moment |
| **OpenRouter** | free models, about 50 requests a day | one key for hundreds of models; every step the AI takes in the Studio counts |
| **NVIDIA** | free for trying out | many open models; the account has to be confirmed with a phone number |
| **Cohere** | free trial key, about 1,000 requests a month | |
| **Z.ai** | GLM 4.7 Flash is free | all others cost money, GLM 5.3 Flash too; the free one is overloaded at times |
| **Cerebras** | small starting credit after adding a payment method, then paid | very fast |
| **Mistral** | depends on your plan there | from Europe |
| **DeepSeek** | very cheap, you load a small credit first | |
| **Claude, ChatGPT, Grok** | paid, your own key | the most reliable for long orders |
| **Other service** | | any service that works like OpenAI's: enter its address, your key and the model |
| **Ollama, local server** | free, on your PC, no key | nothing is sent to the internet |

Offers and limits change often; the page of the service always has the last word. With a free key some services may use what you write to improve their models: do not send anything private there.


### Options

<sub>Click a line to open the full description.</sub>

<details>
<summary><b>Ollama</b> &nbsp;<sub>free, on your PC, no account, no key</sub></summary>

Runs an AI model on your own computer. Nothing is sent to the internet.

1. Install Ollama from ollama.com (Windows installer).
2. Open a command prompt once and type `ollama pull llama3.2` (about 2 GB).
3. Keep Ollama running, then in [[Settings]] → AI choose **Ollama** and the same model in the model list.

Answers come slower than from the cloud on a PC without a strong graphics card, and small models know less.

</details>

<details>
<summary><b>Claude (Anthropic)</b> &nbsp;<sub>your own API key</sub></summary>

In [[Settings]] → AI choose **Claude**, paste your key (it starts with `sk-ant-`; **Show** / **Hide** lets you check it) and choose the model: Sonnet 5.5, Opus 5.5, Fable 5.1, Haiku 5.5, Sonnet 4.6, Opus 4.5, Sonnet 4.5 or Haiku 4.5. If a model name changes later, choose **Other model ID…** and type the exact ID.

</details>

<details>
<summary><b>ChatGPT (OpenAI)</b> &nbsp;<sub>your own API key</sub></summary>

Choose **ChatGPT**, paste your OpenAI key (it starts with `sk-`) and pick the model: GPT-4o, GPT-4o mini or GPT-4 Turbo. **Other model ID…** takes any current model name.

</details>

<details>
<summary><b>Grok (xAI)</b> &nbsp;<sub>your own API key</sub></summary>

Choose **Grok**, paste your xAI key (it starts with `xai-`) and pick **Grok 4.1 Fast** or **Grok 4.3**. **Other model ID…** takes any other model name.

</details>

<details>
<summary><b>Gemini (Google)</b> &nbsp;<sub>your own key, free tier with limits</sub></summary>

Choose **Gemini** and paste a key (it starts with `AIza`). Create the key at aistudio.google.com (**Get API key**). Google offers a free tier with limits per minute and per day, counted for each model. Models: **Gemini 3.5 Flash-Lite** (far more free requests a day than the others, since 1.0.232 the first choice), **Gemini 3.8 Flash** and **Gemini 3.6 Flash** (about 20 free requests a day) and **Gemini 3.5 Pro**. If a model name no longer exists, choose **Other model ID** and enter a current one.

</details>

<details>
<summary><b>Local server</b> &nbsp;<sub>free, on your PC, also on older AMD cards</sub></summary>

Any program that offers an OpenAI-compatible server works. LM Studio and KoboldCpp run models on the graphics card through **Vulkan**, which also works on older AMD cards.

1. Install LM Studio (lmstudio.ai) or KoboldCpp (`koboldcpp.exe`).
2. Choose **Vulkan** as backend (LM Studio: runtime *Vulkan llama.cpp*; KoboldCpp: preset *Use Vulkan*) and load a small GGUF model.
3. Start the server (LM Studio: Developer → Start Server; KoboldCpp starts it by itself).
4. In [[Settings]] → AI choose **Local server** and the address: buttons fill in the usual ones, **LM Studio** `http://127.0.0.1:1234/v1`, **KoboldCpp** `http://127.0.0.1:5001/v1`, **llama.cpp server** `http://127.0.0.1:8080/v1`.

The *model* field is the model loaded in the server; most servers answer with the loaded model whatever name is given.

</details>

<details>
<summary><b>What the assistant can do</b> &nbsp;<sub>chords, lyrics, ideas and it uses the app</sub></summary>

It answers questions about chords, lyrics, song structure and mixing, and it **uses the app**: ask “make me an afro house track with female vocals” and it starts the music AI with the model chosen in [[Create Music]]. The progress shows in the chat, and the finished song goes to the [[Studio]] with one click (it is in the [[Library]] too). It can also check a job, list LoRAs, split stems, master a track and suggest chords.

</details>

<details>
<summary><b>Panel and privacy</b> &nbsp;<sub>open, close, keys, where data stays</sub></summary>

The chat is the panel on the right of every page. Close it with **×**; open it again with **✦ AI assistant** in the [[Top Bar]]. Each provider remembers its own key and model. Keys are stored locally in the app's data folder. Without a key everything else in the app works; only the chat needs one (or Ollama / a local server).

</details>
