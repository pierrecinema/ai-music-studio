# AI Chat 💬

> 📍 **In the app:** left menu → 💬 AI Chat &nbsp;·&nbsp; [[Home]] &nbsp;·&nbsp; **click an option below** for the detailed description

![AI Chat](https://raw.githubusercontent.com/pierrecinema/ai-music-studio/main/docs/screenshots/ai-chat-v1.png)

The chat is the **assistant panel on the right** of every page (it is not in the left menu any more). Close it with the **×**; open it again with **✦ AI assistant** in the top bar.


A music assistant for chords, lyrics, song structure, mixing tips and ideas, **that can use the app**: ask it to make a song ("make me an afro house track with female vocals") and it starts the music AI itself with the model chosen in Create music; the progress shows in the chat, and the finished song can go to the Studio with one click (it is in the Library too). It can also check a job, list LoRAs, split stems, master a track and suggest chords. Choose the provider in [[Settings]] → AI:

### Options

<sub>Click a line to open the detailed description.</sub>

<details>
<summary><b>Ollama</b> &nbsp;<sub>free, runs on your PC, no account | install from ollama.com, run ollama pull llama3.2 once, choos…</sub></summary>

free, runs on your PC, no account | install from ollama.com, run `ollama pull llama3.2` once, choose *Ollama* and the same model

</details>

<details>
<summary><b>Claude</b> (Anthropic) &nbsp;<sub>your own API key | paste the key, choose the model (or Other model ID…)</sub></summary>

your own API key | paste the key, choose the model (or *Other model ID…*)

</details>

<details>
<summary><b>ChatGPT</b> (OpenAI) &nbsp;<sub>your own API key | paste the key, choose the model</sub></summary>

your own API key | paste the key, choose the model

</details>

<details>
<summary><b>Grok</b> (xAI) &nbsp;<sub>your own API key | paste the key</sub></summary>

your own API key | paste the key

</details>

<details>
<summary><b>Gemini</b> (Google) &nbsp;<sub>your own key, free tier with limits | key from aistudio.google.com;</sub></summary>

your own key, free tier with limits | key from aistudio.google.com; models Gemini 3.5 Flash / Pro

</details>

<details>
<summary><b>Local server</b> &nbsp;<sub>free, on your PC | LM Studio, KoboldCpp or llama.cpp server (also through Vulkan on older AMD car…</sub></summary>

free, on your PC | LM Studio, KoboldCpp or llama.cpp server (also through Vulkan on older AMD cards); choose its address

</details>


Each provider remembers its own model. Keys are stored locally in the app's data folder. Without a key everything else in the app works; only the chat needs one (or Ollama).
