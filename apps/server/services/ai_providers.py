"""The online AI services of the assistant that speak OpenAI's chat format: address, limits, and which tools they get.

Several of them can be used with a free key, but with small limits. Groq's free level takes about 8,000 tokens per
minute, and the description of every app tool alone needs about 7,400. Those services get the short tool list: the tools
for the work at hand, plus `more_tools`, with which the AI fetches the others when it needs them.
"""
from typing import Any

PROVIDERS: dict[str, dict[str, Any]] = {
    # Gemini thinks at length before every step by default; Google names the level "low" for work with tools.
    # Where the limit per minute is small, thinking also uses it up
    "gemini": {"url": "https://generativelanguage.googleapis.com/v1beta/openai/", "effort": "low"},
    "grok": {"url": "https://api.x.ai/v1"},
    "groq": {"url": "https://api.groq.com/openai/v1", "short": True, "effort": "low"},
    "openrouter": {"url": "https://openrouter.ai/api/v1", "short": True},
    "nvidia": {"url": "https://integrate.api.nvidia.com/v1"},
    "cohere": {"url": "https://api.cohere.ai/compatibility/v1"},
    "zai": {"url": "https://api.z.ai/api/paas/v4"},
    "mistral": {"url": "https://api.mistral.ai/v1"},
    "cerebras": {"url": "https://api.cerebras.ai/v1", "short": True, "effort": "low"},
    "deepseek": {"url": "https://api.deepseek.com"},
}

# what the short list always has: look, tracks, notes, effects, and the two that make whole parts
CORE = ("app_get_project", "app_add_track", "app_set_track", "app_set_instrument", "app_add_notes", "app_add_effect",
        "app_add_chords", "app_add_pattern", "app_band_part", "app_generate_song", "app_set_bpm")

# the rest by topic; the names of the topics are what the AI reads
GROUPS: dict[str, tuple[str, ...]] = {
    "notes_and_clips": ("app_get_notes", "app_set_notes", "app_edit_notes", "app_edit_clip", "app_split_clip", "app_duplicate_clip",
                        "app_remove_clip", "app_add_midi_track", "app_get_harmony"),
    "tracks": ("app_remove_track", "app_duplicate_track", "app_move_track", "app_group_tracks", "app_ungroup", "app_list_styles",
               "app_sound_packs", "app_set_project"),
    "effects_and_automation": ("app_list_effect_types", "app_set_effect", "app_remove_effect", "app_set_automation", "app_automation_shape", "app_add_return",
                               "app_set_return", "app_remove_return", "app_set_send", "app_add_midi_effect"),
    "plugins": ("app_list_plugins", "app_plugin_params", "app_set_plugin_param", "app_open_plugin"),
    "song_and_markers": ("app_fill_create", "app_add_marker", "app_remove_marker", "app_set_loop", "app_transport", "app_undo",
                         "app_show", "app_arrange"),
    "mix": ("app_mix_report", "app_mix_apply"),
    "files_and_export": ("app_new_project", "app_open_project", "app_save_project", "app_import_file", "app_export_audio",
                         "app_export_status", "app_export_midi", "app_audio_to_midi", "app_audio_to_midi_status", "app_list_library"),
    "music_ai": ("generate_music", "get_music_job", "list_loras", "split_stems", "master_track", "generate_chord_progression",
                 "system_info"),
}

# the AI asks back: the app shows the choices as buttons under the question
ASK_TOOL = {
    "name": "ask_user",
    "description": "Ask the user one question and stop until they answer. choices: 2 to 6 short answers they can click (they can also type their own; for a genre the app adds all others it can play).",
    "inputSchema": {"type": "object", "properties": {"question": {"type": "string"}, "choices": {"type": "array", "items": {"type": "string"}}},
                    "required": ["question"]},
}

MORE_TOOLS = {
    "name": "more_tools",
    "description": "You see only the most used tools. This fetches the others of one topic; they can be used from the next step on.",
    "inputSchema": {"type": "object", "properties": {"topic": {"type": "string", "enum": list(GROUPS)}}, "required": ["topic"]},
}


def url(provider: str) -> str | None:
    return PROVIDERS.get(provider, {}).get("url")


def is_short(provider: str) -> bool:
    return bool(PROVIDERS.get(provider, {}).get("short"))


def effort(provider: str) -> str | None:
    """How long the model may think before each step (None = as the service does it by itself)."""
    return PROVIDERS.get(provider, {}).get("effort")


def start_tools(tools: list[dict]) -> list[dict]:
    """The short list to begin with. Without the app window there are few tools: all of them stay."""
    core = [t for t in tools if t["name"] in CORE]
    return core + [t for t in tools if t["name"] == ASK_TOOL["name"]] + [MORE_TOOLS] if core else list(tools)


def add_topic(shown: list[dict], tools: list[dict], topic: str) -> tuple[list[dict], str]:
    """The list with the tools of a topic added, and the answer for the AI."""
    if topic not in GROUPS:
        return shown, "There is no such topic. Topics: " + ", ".join(GROUPS)
    have = {t["name"] for t in shown}
    new = [t for t in tools if t["name"] in GROUPS[topic] and t["name"] not in have]
    names = [t["name"] for t in tools if t["name"] in GROUPS[topic]]
    return shown + new, "You can use now: " + ", ".join(names) if names else "None of these tools can be used right now."
