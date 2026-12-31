// What an effect or a plugin does and what it is good for, shown when the mouse is over its name (Mastering and Studio).
// The app knows its own effects and the free plugins of its list; every other plugin is just an external VST plugin.
import { UNITS, UNIT_TYPES } from '../audio/master/units'
import { FREE_PLUGINS } from './freeCatalog'
import { tr } from '../i18n/tr'
import type { InsertFx, VstRef } from '../types'

const EQ = 'Equalizer: makes lows, mids and highs louder or quieter. For more bass, less boom, clearer voices or more shine.'
const COMP = 'Compressor: evens out loud and quiet moments. The sound gets denser and steadier; voices, bass and drums sit better in the mix.'
const LIMITER = 'Limiter: no peak gets above the ceiling. Makes a song loud without clipping; it belongs at the very end.'

/** the built-in effects of the Studio and the units of the Mastering page, by their type */
export const ABOUT: Record<string, string> = {
  eq: EQ, geq: EQ, compressor: COMP, comp: COMP, limiter: LIMITER,
  multiband: 'Multiband compressor: evens out lows, mids and highs on their own, so a loud kick does not push the voice down. For a dense, powerful master.',
  reverb: 'Reverb: puts the sound into a room, from a small chamber to a big hall. For voices, snares, pads and pianos.',
  delay: 'Delay: repeats the sound as an echo in time with the song. For voices, guitars and synths.',
  filter: 'Filter: takes the highs away (low-pass) or the lows (high-pass). For build-ups, breaks and a duller or thinner sound.',
  saturation: 'Saturation: adds warm overtones like tape and tubes. The sound gets fuller and stands out better, also on small speakers.',
  stereo: 'Stereo width and mono bass: makes the song wider or narrower, keeps the bass in the middle and sets the balance between left and right.',
  widen: 'Stereo widener: makes a narrow or mono sound wide, with six methods from gentle for a finished song to a doubler for guitars and backing vocals.',
  dyneq: 'Dynamic EQ: turns a frequency down only while it is too loud. For sharp s sounds, harsh guitars and booming bass.',
  ...Object.fromEntries(UNIT_TYPES.map((t) => [t, UNITS[t].note])),
}

const DIRT = 'Distortion: makes the sound rough, dirty or broken on purpose. For drums, bass and synths.'
const SWIRL = 'Flanger and phaser: a moving, swirling sound. For guitars, synths, pads and transitions.'
const SYNTH = 'Synthesizer: makes electronic sounds for basses, leads, pads and effects. It plays the notes of a MIDI track.'
const DRUMS = 'Drums or drum machine: it plays the drum notes of a MIDI track.'
const REAL = 'Recorded instrument, for example piano, guitars or orchestra. It plays the notes of a MIDI track.'
const MIDI = 'MIDI plugin: makes or changes notes (arpeggios, patterns, melodies) and passes them on to the instrument of the track. It makes no sound of its own.'

/** the kinds of plugins in the list of free plugins (`what` in freeCatalog.ts) */
export const ABOUT_KIND: Record<string, string> = {
  'Reverb and delay': ABOUT.reverb, Delay: ABOUT.delay, 'Dynamic EQ': ABOUT.dyneq, Compressor: COMP, Limiter: LIMITER, Filter: ABOUT.filter, Saturation: ABOUT.saturation,
  Chorus: 'Chorus: doubles the sound with slightly detuned copies. Makes guitars, synths and voices wide and soft.',
  Flanger: SWIRL, Phaser: SWIRL, Bitcrusher: DIRT, Distortion: DIRT,
  Tremolo: 'Tremolo: the volume goes up and down in a rhythm. For electric pianos, guitars and pads.',
  'Lo-fi tape': 'Lo-fi tape: sounds like an old cassette, with wobble, hiss and dull highs. For lo-fi, hip-hop and intros.',
  'Multi-effect': 'Multi-effect: several effects in one plugin, for moving, unusual sounds.',
  'Mastering suite': 'Mastering suite: equalizer, compressor, loudness and limiter in one plugin, for the finished song.',
  Splitter: 'Splitter: takes a sound apart, for example into hits and tails, middle and sides or lows and highs, so that each part can be treated on its own.',
  'Mixing and mastering collection': 'A big collection of plugins for mixing and mastering: equalizers, compressors, limiters, gates, clippers and measuring tools.',
  'Hybrid synthesizer': SYNTH, 'FM synthesizer (DX7)': SYNTH, 'Wavetable synthesizer': SYNTH, 'Analog-style synthesizer': SYNTH, 'Bass and analog synthesizer': SYNTH,
  'TB-303 acid bass synthesizer (Open303 engine)': 'Bass synthesizer in the style of the TB-303: the typical acid bass of house and techno. It plays the notes of a MIDI track.',
  'Acoustic drums': DRUMS, 'Analog drum machine': DRUMS, 'Drum synthesizer': DRUMS, 'Kick drum synthesizer': DRUMS,
  Sampler: 'Sampler: plays your own recordings and sample packs as an instrument.',
  Guitars: REAL, Piano: REAL, 'Rhodes electric piano': REAL, Orchestra: REAL,
  'Rack of instruments and effects': 'Rack: many instruments and effects in one plugin.',
  'Rhythmic gate': 'Rhythmic gate: chops held sounds into a rhythm.',
  'Step sequencers': MIDI, 'MIDI generators and arpeggiators': MIDI, 'MIDI pattern generator': MIDI, 'Rhythm generator': MIDI, 'Rhythm and melody generator': MIDI,
  Arpeggiator: MIDI, 'Arpeggiator and sequencer': MIDI, 'MIDI melody generator': MIDI, 'Probability sequencer': MIDI,
}

/** a plugin of the user: described when it is in the app's own list, else who made it */
export function aboutPlugin(p: Pick<VstRef, 'name' | 'vendor'> | undefined): string {
  if (!p) return tr('External VST plugin')
  const f = FREE_PLUGINS.find((x) => x.match.test(p.name))
  return f && ABOUT_KIND[f.what] ? `${p.name}\n${tr(ABOUT_KIND[f.what])}` : `${tr('External VST plugin')}: ${p.name}${p.vendor ? ` (${p.vendor})` : ''}`
}

export const aboutType = (type: string): string => (ABOUT[type] ? tr(ABOUT[type]) : '')
export const aboutFx = (fx: Pick<InsertFx, 'type' | 'vst'>): string => (fx.type === 'vst' ? aboutPlugin(fx.vst) : aboutType(fx.type))
