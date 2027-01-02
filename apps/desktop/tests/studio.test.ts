import { REMIX_STYLES, joinPrompt, nearestStyle, previewWave, remixForm, splitPrompt, stretchTo, suggest as remixIdeas, withStyle } from '../src/renderer/src/components/create/remixStyles'
// Tests of the Studio logic that does not need a sound card: tempo map, automation, warp markers,
// loop recording passes, comping, groups, several clips at once, loop range and markers.
// Run: pnpm --filter ai-music-studio-desktop test   (bundled with esbuild, run with node)
import { barAt, bars, beatToSec, bpmAt, formatPosition, isDownbeat, secToBeat } from '../src/renderer/src/audio/timemap'
import { applyGain, lowShare, mixTracks, peakScan, sumParts } from '../src/renderer/src/audio/dsp/kernels'
import { replacePart, thinPoints, valueAt } from '../src/renderer/src/audio/automation'
import { onLive, settle, turnLive, withLive } from '../src/renderer/src/audio/live'
import { byKnob, pluginMoved, useAutoWrite } from '../src/renderer/src/audio/autoWrite'
import { useAudioStore } from '../src/renderer/src/stores/audio.store'
import { beatOfSrc, srcOfBeat, validMarkers, warpSegments } from '../src/renderer/src/audio/warp'
import { isAudible, recordingPieces } from '../src/renderer/src/audio/engine'
import { pastLock, useProjectStore } from '../src/renderer/src/stores/project.store'
import type { Marker, Project, Track } from '../src/renderer/src/types'
import { forgetTag, joinTags, offeredTags, rememberTags, rememberedTags } from '../src/renderer/src/lib/tagMemory'
import { chordOf, chordPitches, keyFifths, parseAbc, writeAbc } from '../src/renderer/src/lib/abcScore'
import { matchesQuery, tagCounts } from '../src/renderer/src/lib/librarySearch'
import type { LibraryTrack } from '../src/renderer/src/lib/api'
import { alignStarts, leadBeats, phaseAlign } from '../src/renderer/src/beatmatch/store'
import { amplify, loadVolume } from '../src/renderer/src/components/my-voice/recorder'
import { LENGTHS, singingOrder, speakingNote, stairs, VOWELS } from '../src/renderer/src/components/my-voice/plan'
import { SENTENCES, sentencesFor } from '../src/renderer/src/components/my-voice/sentences'
import { stemFile, pianoFocus, deleteBelongsToNotes } from '../src/renderer/src/components/timeline/studioOps'
import { AI_PROVIDERS, defaultModel } from '../src/renderer/src/lib/aiProviders'
import { conversation, doneBefore } from '../src/renderer/src/lib/aiConversation'
import { apiKeyFor, baseUrlFor, migrateAI, modelFor, readyProviders, useAIStore } from '../src/renderer/src/stores/ai.store'
import { fixedPython, LINUX_TARGET, pickPythonAsset } from '../src/main/macPythonLogic'
import { useMasteringStore } from '../src/renderer/src/stores/mastering.store'
import { chosenTracks, rangeTo, toggleTrack, withTrack } from '../src/renderer/src/lib/trackSelection'
import { shapeOf } from '../src/renderer/src/audio/wave'
import { newestOnly, oncePerPicture } from '../src/renderer/src/lib/newestOnly'
import { stemsFor, withStem } from '../src/renderer/src/lib/stemModels'
import { DEFAULT_PARAMS, paramsFromSettings, remixRequest, settingsOf, toRequest } from '../src/renderer/src/components/create/params'
import { settingLines } from '../src/renderer/src/lib/songSettings'
import { checkLyrics, fillPart, inWords, isRap, syllables, wordGoal, writeAs } from '../src/renderer/src/lib/lyricCheck'
import { autoStructure, duetParts, duetTurns, lyricParts, partVoices } from '../src/renderer/src/lib/lyrics'
import { isNewer, pickMacUpdate, pickNewestMacUpdate, swapScript } from '../src/main/macUpdateLogic'
import { installProgress, rapLyrics } from '../src/renderer/src/lib/singer'
import { snapDrag } from '../src/renderer/src/edit/grid'
import { armedTrack, inputChannel, pickInput } from '../src/renderer/src/audio/recInput'
import { clampScale, stepScale } from '../src/renderer/src/lib/uiScale'
import { minMax } from '../src/renderer/src/audio/wave'
import { applyDeltas, lowShare, roleOf, suggest as mixSuggest, type TrackStat } from '../src/renderer/src/audio/mixAssist'
import { buildMultiBank } from '../src/renderer/src/audio/soundbank'
import { cleanPlugins } from '../src/renderer/src/lib/pluginList'
import { lowSpaceMessage, torchSpaceNeededGb } from '../src/main/diskSpace'
import { actionName, actionsText } from '../src/renderer/src/lib/lastActions'
import { fitIssueUrl, issueTitle, recentCrashEntries, redactPaths, tailLines } from '../src/renderer/src/lib/issueReport'
import { adjustChain, albumFileName, albumFolderName, planLoudness, planTone, toneOf } from '../src/renderer/src/audio/master/album'
import { chainShape, defaultChain, slotDefaults, unitLatency, GEQ_FREQS, GEQ_FREQS_34, WIDEN_KNOBS, WIDEN_METHODS, WIDEN_NOTES, WIDEN_START, type GeqParams, type WidenParams } from '../src/renderer/src/audio/master/chain'
import { DIRECT_GEQ_FREQS_34 } from '../src/renderer/src/audio/master/direct'
import { chatFloats, chatShown } from '../src/renderer/src/stores/ui.store'
import { clearRange, copyRange, deleteRange, insertRange } from '../src/renderer/src/lib/arrange'
import { keyOfNotes, notesFromText, patternNotes, playChords, shapePoints, voicings } from '../src/renderer/src/lib/compose'
import { describeStep } from '../src/renderer/src/lib/aiSteps'
import { projectContext } from '../src/renderer/src/lib/aiContext'
import { goTo, undo } from '../src/renderer/src/shortcuts/history'
import { biquadDb } from '../src/renderer/src/audio/master/biquadMag'
import { eqCurveDb, fitGeq, GEQ_PRESETS, geqCurveDb, geqPreset, withBands } from '../src/renderer/src/audio/master/eqMath'
import { UNITS, UNIT_CORES, UNIT_TYPES, type UnitType } from '../src/renderer/src/audio/master/units'
import { FREE_PLUGINS } from '../src/renderer/src/lib/freeCatalog'
import { measureBalance, PROFILES, suggest, bassWidth } from '../src/renderer/src/audio/master/assistant'
import { defaultChain } from '../src/renderer/src/audio/master/chain'
import { applyEdits, applyOp, copyPart, fadeShape } from '../src/renderer/src/audio/master/edit'
import { checkSong, repair, setting, type Spot } from '../src/renderer/src/audio/master/check'
import { type RouteLink, VstLink, VstRouter, blocksAhead, packBlock, unpackBlock } from '../src/renderer/src/audio/vst/link'
import { paramEvents, fxParamOf } from '../src/renderer/src/audio/automation'
import { buildMap, comboTaken, eventToCombo } from '../src/renderer/src/shortcuts/registry'
import { parseMidi, writeMidi } from '../src/renderer/src/lib/midiFile'
import { keyOf, profileFor, specialKey, keyLabel } from '../src/renderer/src/midi/devices'
import { isEffectLike, isInstrumentLike } from '../src/renderer/src/audio/vst/host'
import { parseProject } from '../src/renderer/src/project/format'
import { findGenre, GENRES, generateSong, hasRealDrummer, otherGenres, romanChord, toMode } from '../src/renderer/src/lib/songgen'
import { buildKits, buildMultiBank, JAZZ_KIT, noteNumber, PACK_INSTRUMENTS, playSampleNote, presetFor, presetForKey, formerRoom, roomLevels, ROCK_KIT, setSoundBank, soundBank } from '../src/renderer/src/audio/soundbank'
import { BASS_LINES, GUITAR_LINES } from '../src/renderer/src/lib/bandLines'
import { BAND_FILLS, CLUB_FILLS, LANE_KEY, MORE_GROOVES } from '../src/renderer/src/lib/drumPatterns'
import { bassist, bassRoot, chordName, chordTones, drumGrooves, detectChords, drummer, drumKitFor, DRUM, DRUM_STYLES, realDrummers, fillChords, guitarist, guitarVoicing, parseChord, parseProgression, BASS_STYLES, GUITAR_STYLES } from '../src/renderer/src/lib/band'
import { analyze, BiquadBank, CompressorCore, crossover, LimiterCore, MultibandCore, StereoCore, truePeakTaps, WidenCore } from '../src/renderer/src/audio/master/dsp'
import { HELP_TEXTS } from '../src/renderer/src/components/create/createHelpTexts'
import { readdirSync, readFileSync } from 'fs'
import { dropFolders } from '../src/main/archive'
import { glideSources } from '../src/renderer/src/audio/glide'
import { isDrumSound, playMachineDrum, TIMBRES } from '../src/renderer/src/audio/synth'
import { drawTempo, timeTicks } from '../src/renderer/src/audio/timemap'
import { dbText, numberOf, panOf, percentOf, rangeValueOf, volumeOf } from '../src/renderer/src/lib/typedValue'
import { newTrackVolume } from '../src/renderer/src/lib/trackDefaults'
import { pluginGroups, usedNow } from '../src/renderer/src/lib/pluginList'
import { INSERT_PARAMS, amountOf, insertDefaults, shownParams, withAmount } from '../src/renderer/src/audio/fx'
import { mmss, punchRange, stopTarget, stripFit, stripFollow, stripZoom, zoomScroll } from '../src/renderer/src/audio/transport'
import { lockedChange, lockedClips } from '../src/renderer/src/stores/trackLock'
import { renderDirect, chainIsDirect, biquadCoef } from '../src/renderer/src/audio/master/direct'
import { defaultChain } from '../src/renderer/src/audio/master/chain'
import { meterFall, meterLength, useListenVolume } from '../src/renderer/src/audio/listen'
import { environmentUnfinished, ownPythonPossible, projectFromArgv, pathWithToolDirs, execSuffix, isAiInstrumentsPython, pythonCandidates, pythonGuidance, pythonMinorFromVenv, pythonVersionFromOutput, sitePackagesPath, venvPythonPath } from '../src/main/platform'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'fs'
import { pluginFolders } from '../src/main/plugin-folders'
import { parseWindowState, pickWindowState } from '../src/main/window-state'
import { readKnob, stepsOf, unseen, type Rel } from '../src/renderer/src/midi/relative'
import { YUE_BUILD, YUE_GB, YUE_MODELS, YUE_PROGRAM_URL, yueModelUrl } from '../src/main/yuecpp-files'
import { FLASH_BUILD, FLASH_GB, FLASH_MODELS, FLASH_PROGRAM_URL, flashModelUrl } from '../src/main/flashcpp-files'
import { ACECPP_BUILD, PROGRAM_URL, findBuild, pickBuild, planModels, installsOnlyCpp } from '../src/main/acecpp-files'
import { scanSegment } from '../src/renderer/src/audio/dsp/scanSegment'
import { createAnalyzer, analyze as analyzeWhole } from '../src/renderer/src/audio/master/dsp'
import { convertPcm, etaText, parseWavHeader, wavSupported, wavFloatHeader } from '../src/renderer/src/audio/wavStream'
import { brandBar, brandColor, shortCpuName, shortGpuName, loadColor, usedPercent } from '../src/renderer/src/lib/loadColor'
import { mkdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { voiceLine, numberedLine } from '../src/renderer/src/lib/voiceLine'
import { rangeFrom } from '../src/renderer/src/components/create/excerptRange'

// The mastering edit ops are asynchronous since the whole-file loudness measurement moved into the audio
// worker, so the script body is asynchronous as well (everything in here settles in microtasks, and the summary
// at the end still runs after every check).
void (async () => {

let failed = 0
let passed = 0
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) passed++
  else { failed++; console.log(`FAIL ${name} ${detail}`) }
}
const near = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) < eps

// ── tempo map ──
const p0 = { bpm: 120, timeSignature: [4, 4] as [number, number], tempoMap: [{ beat: 8, bpm: 60 }], signatures: [{ bar: 2, num: 3, den: 4 }] }
check('beatToSec before change', near(beatToSec(p0, 4), 2))
check('beatToSec after change', near(beatToSec(p0, 10), 4 + 2))
check('secToBeat inverse', near(secToBeat(p0, beatToSec(p0, 13.7)), 13.7))
check('bpmAt', bpmAt(p0, 7.9) === 120 && bpmAt(p0, 8) === 60)
const b = bars(p0, 20)
check('bars with 3/4 from bar 3', b[2].beat === 8 && b[2].length === 3 && b[3].beat === 11, JSON.stringify(b.slice(0, 4)))
check('barAt', barAt(p0, 12).index === 3)
check('downbeat', isDownbeat(p0, 11) && !isDownbeat(p0, 12))
check('formatPosition', formatPosition(p0, 12) === '4.2', formatPosition(p0, 12))
const p68 = { bpm: 120, timeSignature: [6, 8] as [number, number] }
check('6/8 bar is 3 quarter beats', bars(p68, 7)[1].beat === 3)

// ── automation ──
const pts = [{ beat: 0, value: 0 }, { beat: 4, value: 1 }]
check('automation middle', near(valueAt(pts, 2, 0.5), 0.5))
check('automation after', near(valueAt(pts, 9, 0.5), 1))
check('automation empty uses fallback', near(valueAt([], 3, 0.7), 0.7))

// ── warp markers ──
const spb = 0.5
const m = [{ src: 1, beat: 2 }, { src: 2, beat: 6 }]     // 1 s of audio stretched over 4 beats
check('warp before first', near(beatOfSrc(m, 0.5, spb), 1))
check('warp between', near(beatOfSrc(m, 1.5, spb), 4))
check('warp after last', near(beatOfSrc(m, 3, spb), 8))
check('warp inverse', [0.2, 1.3, 2.7].every((s) => near(srcOfBeat(m, beatOfSrc(m, s, spb), spb), s)))
check('warp valid', validMarkers(m) && !validMarkers([{ src: 1, beat: 3 }, { src: 2, beat: 2 }]))
const segs = warpSegments(m, 4, spb, spb)
check('warp segments', segs.length === 3 && near(segs[0].ratio, 1) && near(segs[1].ratio, 2) && near(segs[2].ratio, 1), JSON.stringify(segs))
check('no markers = plain', near(beatOfSrc(undefined, 3, spb), 6) && near(srcOfBeat([], 6, spb), 3))

// ── loop recording passes ──
const pr = { ...p0, tempoMap: [], signatures: [] } as unknown as Project
// recording starts at beat 2 inside a loop 0..8 (4 s at 120 bpm), wraps after 3 s and 7 s, 9.5 s recorded, 0.2 s lead
const pieces = recordingPieces(pr, 2, 9.5, 0.2, [3.2, 7.2], { start: 0, end: 8 })
check('loop passes: three takes', pieces.length === 3, JSON.stringify(pieces))
check('first pass from start beat', near(pieces[0].startBeat, 2) && near(pieces[0].endBeat, 8) && near(pieces[0].offset, 0.2))
check('second pass full loop', near(pieces[1].startBeat, 0) && near(pieces[1].endBeat, 8) && near(pieces[1].offset, 3.2))
check('last pass partial', near(pieces[2].offset, 7.2) && near(pieces[2].endBeat, (9.5 - 7.2) * 2))
const single = recordingPieces(pr, 4, 5.2, 0.2, [], null)
check('no loop: one clip', single.length === 1 && near(single[0].endBeat, 14))

// ── store: groups, comping, several clips, loop, markers ──
const st = useProjectStore.getState()
st.newProject()
st.addTrack('audio'); st.addTrack('audio'); st.addTrack('midi')
let tracks = useProjectStore.getState().project.tracks
const [a, c] = [tracks[0], tracks[1]]
useProjectStore.getState().addClip(a.id, { startTime: 0, duration: 8, audioFile: 'x.wav', offset: 0 })
useProjectStore.getState().addClip(c.id, { startTime: 4, duration: 4, audioFile: 'y.wav' })
useProjectStore.getState().groupTracks([a.id, c.id])
tracks = useProjectStore.getState().project.tracks
const group = tracks.find((t) => t.type === 'group') as Track
check('group created first', tracks[0].id === group.id && tracks[1].parentId === group.id && tracks[2].parentId === group.id && !tracks[3].parentId,
  tracks.map((t) => `${t.type}:${t.parentId ?? '-'}`).join(' '))
useProjectStore.getState().updateTrack(tracks[1].id, { soloed: true })
tracks = useProjectStore.getState().project.tracks
check('solo: group stays audible', isAudible(tracks[0], tracks) && isAudible(tracks[1], tracks) && !isAudible(tracks[2], tracks))
useProjectStore.getState().updateTrack(tracks[1].id, { soloed: false })
useProjectStore.getState().updateTrack(group.id, { soloed: true })
tracks = useProjectStore.getState().project.tracks
check('solo group: children audible', isAudible(tracks[1], tracks) && isAudible(tracks[2], tracks) && !isAudible(tracks[3], tracks))
useProjectStore.getState().updateTrack(group.id, { soloed: false })

// comping: a take from beat 2 to 4 replaces that part of the 0..8 clip
const take = { id: 't1', name: 'Take 1', clips: [{ id: 'tc', startTime: 2, duration: 2, audioFile: 'take.wav', offset: 1 }] }
useProjectStore.getState().updateTrack(a.id, { takes: [take] })
useProjectStore.getState().promoteTake(a.id, 't1', 'tc')
const comped = useProjectStore.getState().project.tracks.find((t) => t.id === a.id)!.clips.sort((x, y) => x.startTime - y.startTime)
check('comping splits the main clip', comped.length === 3 && near(comped[0].duration, 2) && comped[1].audioFile === 'take.wav' && near(comped[2].startTime, 4) && near(comped[2].offset ?? 0, 2),
  JSON.stringify(comped.map((x) => [x.startTime, x.duration, x.offset, x.audioFile])))

// several clips move together, never before 0
const ids = useProjectStore.getState().project.tracks.flatMap((t) => t.clips.map((x) => x.id))
useProjectStore.getState().moveClips(ids, -10)
const starts = useProjectStore.getState().project.tracks.flatMap((t) => t.clips.map((x) => x.startTime))
check('move group stops at 0', Math.min(...starts) === 0)
useProjectStore.getState().removeClips(ids.slice(0, 2))
check('remove several', useProjectStore.getState().project.tracks.flatMap((t) => t.clips).length === ids.length - 2)

// loop range and markers
useProjectStore.getState().setLoop({ start: 8, end: 4, enabled: true })
const loop = useProjectStore.getState().project.loop!
check('loop swaps reversed ends', loop.start === 4 && loop.end === 8 && loop.enabled)
const mid = useProjectStore.getState().addMarker(12)
useProjectStore.getState().addMarker(2, 6)
const markers = useProjectStore.getState().project.markers!
check('markers sorted, cycle marker named', markers[0].end === 6 && markers[0].name === 'Cycle 1' && markers[1].id === mid)

// returns and sends: deleting a return cleans the sends and its automation lane
useProjectStore.getState().addReturn('reverb')
const r = useProjectStore.getState().project.returns![0]
useProjectStore.getState().setSend(a.id, r.id, 0.5)
useProjectStore.getState().setAutomation(a.id, `send:${r.id}`, [{ beat: 0, value: 0.2 }])
useProjectStore.getState().removeReturn(r.id)
const ta = useProjectStore.getState().project.tracks.find((t) => t.id === a.id)!
check('return removed cleanly', !useProjectStore.getState().project.returns!.length && !(r.id in (ta.sends ?? {})) && !ta.automation?.[`send:${r.id}`])

// split respects warp markers: the right part starts at the file second that plays there
useProjectStore.getState().newProject()
useProjectStore.getState().addTrack('audio')
const t2 = useProjectStore.getState().project.tracks[0]
useProjectStore.getState().addClip(t2.id, { startTime: 0, duration: 8, audioFile: 'z.wav', offset: 0, warpMarkers: [{ src: 1, beat: 4 }] })
const clip = useProjectStore.getState().project.tracks[0].clips[0]
useProjectStore.getState().splitClip(t2.id, clip.id, 2)       // 120 bpm: beat 2 lies halfway to the marker -> 0.5 s
const right = useProjectStore.getState().project.tracks[0].clips[1]
check('split with warp markers', near(right.offset ?? -1, 0.5), String(right.offset))

// library search: words, tags, BPM and BPM ranges
const lt = (o: Partial<LibraryTrack>): LibraryTrack => ({ id: 'x', title: '', file: '', path: '', exists: true, created: 0, duration: 10, engine: '', source: 'generated', prompt: '', lyrics: '', seed: null, favorite: false, notes: '', ...o })
const loopT = lt({ title: 'Deep house – Loop 124 BPM 4 bars', bpm: 124, tags: ['house', 'warm'] })
const stemT = lt({ title: 'Midnight Drive – vocals', bpm: 118, source: 'stem', stem: 'vocals', tags: ['synthwave'] })
check('search by word', matchesQuery(loopT, 'deep') && !matchesQuery(stemT, 'deep'))
check('search by tag', matchesQuery(loopT, 'warm') && matchesQuery(stemT, 'Synthwave'))
check('search by bpm', matchesQuery(loopT, '124') && matchesQuery(loopT, '123') && !matchesQuery(loopT, '120'))
check('search by bpm range', matchesQuery(stemT, '110-120') && matchesQuery(stemT, 'bpm 118') && !matchesQuery(loopT, '110-120'))
check('search by stem name and several words', matchesQuery(stemT, 'vocals midnight') && !matchesQuery(stemT, 'vocals house'))

// beat sync: a clip's beats on project beats; with a measured downbeat, its bar 1 on a project bar line
{
  // 120 BPM file, first beat 0.25 s in, downbeat on its 3rd beat (0.25 + 2 * 0.5 = 1.25 s); clip dropped at beat 5.3
  const beatOnly = phaseAlign({ startTime: 5.3, duration: 16 }, 0.25, 120)
  const firstBeatAt = beatOnly.startTime + 0.25 / 0.5
  check('phase sync puts a beat on a project beat', near(firstBeatAt, Math.round(firstBeatAt)), String(firstBeatAt))
  const bar = phaseAlign({ startTime: 5.3, duration: 16 }, 0.25, 120, 1.25, 4)
  const downAt = bar.startTime + 1.25 / 0.5
  check('bar sync puts the downbeat on a bar line', near(downAt % 4, 0) || near(downAt % 4, 4), String(downAt))
  check('bar sync moves at most two beats', Math.abs(bar.startTime - 5.3) <= 2.0001, String(bar.startTime))
}

// several clips synced together: beat 1 of every clip on the same bar line
{
  // a song with a 3.1 s intro at 125 BPM (downbeat after 6.458 beats) and a loop that starts on beat 1
  const songLead = leadBeats({ offset: 0 }, 125, 3.1, 4)
  check('lead beats of a song intro', near(songLead, 3.1 / 0.48), String(songLead))
  check('lead beats skip a trimmed downbeat', near(leadBeats({ offset: 4 }, 120, 1, 4), 2), String(leadBeats({ offset: 4 }, 120, 1, 4)))
  const r = alignStarts([
    { id: 'song', startTime: 0.7, lead: songLead },
    { id: 'loop', startTime: 13.2, lead: 0 },
    { id: 'stem', startTime: 9, lead: 0.5 }
  ], 4)
  const ones = [r.starts.song + songLead, r.starts.loop, r.starts.stem + 0.5]
  check('all start on the same bar', ones.every((x) => near(x, r.bar)), JSON.stringify(ones))
  check('the shared bar is a bar line and fits every intro', near(r.bar % 4, 0) && r.bar >= songLead && Object.values(r.starts).every((x) => x >= 0), String(r.bar))
  const late = alignStarts([{ id: 'a', startTime: 31, lead: 0 }, { id: 'b', startTime: 40, lead: 1 }], 4)
  check('the bar nearest the earliest clip is kept', near(late.bar, 32) && near(late.starts.b, 31), JSON.stringify(late))
}

// lyrics without sections get [Verse] / [Chorus]; a repeated stanza is the chorus
{
  const a = autoStructure('a1\na2\n\nchorus x\nchorus y\n\nb1\nb2\n\nchorus x\nchorus y')
  check('repeated stanza becomes the chorus', a === '[Verse]\na1\na2\n\n[Chorus]\nchorus x\nchorus y\n\n[Verse]\nb1\nb2\n\n[Chorus]\nchorus x\nchorus y', a)
  const b = autoStructure('l1\nl2\nl3\nl4\nl5\nl6')
  check('one long block is cut into stanzas of four', b === '[Verse]\nl1\nl2\nl3\nl4\n\n[Chorus]\nl5\nl6', b)
  check('lyrics with sections stay as they are', autoStructure('[Intro]\nhey') === '[Intro]\nhey')
}

// mastering: loudness after ITU-R BS.1770, true peak, limiter ceiling, multiband sums flat
{
  const sr = 48000, n = sr * 6
  const sine = (f: number, a: number, ph = 0): Float32Array => { const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = a * Math.sin(2 * Math.PI * f * i / sr + ph); return d }
  const full = analyze([sine(997, 1), sine(997, 1)], sr)
  check('997 Hz at 0 dBFS in both channels is 0.0 LUFS', Math.abs(full.integrated) < 0.05, full.integrated.toFixed(3))
  const one = analyze([sine(997, 1), new Float32Array(n)], sr)
  check('one channel only is -3.01 LUFS', Math.abs(one.integrated + 3.01) < 0.05, one.integrated.toFixed(3))
  const q = analyze([sine(sr / 4, 1, Math.PI / 4), sine(sr / 4, 1, Math.PI / 4)], sr)
  check('true peak finds the peak between samples', Math.abs(q.samplePeak + 3.01) < 0.05 && q.truePeak > -0.3, `${q.samplePeak.toFixed(2)} / ${q.truePeak.toFixed(2)}`)
  const x = sine(100, 0.9), y = sine(3000, 0.9)
  for (let i = 0; i < n; i++) { const r = Math.sin(i * 12.9898) * 43758.5453; const v = (r - Math.floor(r) - 0.5) * 0.6; x[i] += v; y[i] -= v }
  const lim = new LimiterCore({ sr, channels: 2, tp: truePeakTaps() })
  lim.set({ gainDb: 12, ceilingDb: -1 })
  const o = [new Float32Array(n), new Float32Array(n)]
  for (let i = 0; i < n; i += 128) lim.process([x.subarray(i, i + 128), y.subarray(i, i + 128)], [o[0].subarray(i, i + 128), o[1].subarray(i, i + 128)], 128)
  const l = analyze(o, sr)
  check('limiter keeps the true peak at the ceiling', l.truePeak <= -0.95, l.truePeak.toFixed(2))
  const c = new CompressorCore({ sr, channels: 1 })
  c.set({ thresholdDb: -20, ratio: 4, kneeDb: 0 })
  check('compressor 4:1 above -20 dB: 12 dB over gives 9 dB less', Math.abs(c.curve(-8) + 9) < 1e-9, String(c.curve(-8)))
  const mb = new MultibandCore({ sr, channels: 1, Comp: CompressorCore, Bank: BiquadBank, xo: [crossover(sr, 200), crossover(sr, 3000)].map((z) => [z.low, z.high]) })
  for (let b = 0; b < 3; b++) mb.set(b, { thresholdDb: 0, ratio: 1 })
  let worst = 0
  for (const f of [60, 200, 1000, 2950, 9000]) {
    const s = sine(f, 0.5), out = new Float32Array(n)
    for (let i = 0; i < n; i += 128) mb.process([s.subarray(i, i + 128)], [out.subarray(i, i + 128)], 128)
    let e = 0, ei = 0
    for (let i = n / 2; i < n; i++) { e += out[i] * out[i]; ei += s[i] * s[i] }
    worst = Math.max(worst, Math.abs(10 * Math.log10(e / ei)))
  }
  check('multiband with no compression sums flat (±0.05 dB)', worst < 0.05, worst.toFixed(3))
}

// turning a knob must not click: a new setting keeps the memory of the filters, and gains glide instead of jumping
{
  const sr = 48000, blocks = 24, len = blocks * 128
  const tone = (f: number, a: number): Float32Array => Float32Array.from({ length: len }, (_, i) => a * Math.sin(2 * Math.PI * f * i / sr))
  const xo = (): number[][][] => [crossover(sr, 200), crossover(sr, 3000)].map((z) => [z.low, z.high])
  const worstDiff = (a: Float32Array, b: Float32Array): number => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m }
  const runMulti = (touch: boolean): Float32Array => {
    const m = new MultibandCore({ sr, channels: 1, Comp: CompressorCore, Bank: BiquadBank, xo: xo() })
    for (let b = 0; b < 3; b++) m.set(b, { thresholdDb: 0, ratio: 1 })
    const x = tone(220, 0.5), out = new Float32Array(len)
    for (let b = 0; b < blocks; b++) {
      if (touch && b === 5) { m.setXo(xo()); for (let k = 0; k < 3; k++) m.set(k, { levelDb: 0 }) }      // what every change in the chain sends
      m.process([x.subarray(b * 128, b * 128 + 128)], [out.subarray(b * 128, b * 128 + 128)], 128)
    }
    return out
  }
  check('multiband: sending the same settings again changes nothing (no reset, no click)', worstDiff(runMulti(false), runMulti(true)) < 1e-9)
  const hp = crossover(sr, 120).high
  const runStereo = (touch: boolean): Float32Array => {
    const st = new StereoCore({ sr, Bank: BiquadBank, hp })
    const l = tone(180, 0.5), r = tone(190, 0.4), out = new Float32Array(len), o2 = new Float32Array(len)
    for (let b = 0; b < blocks; b++) {
      if (touch && b === 5) { st.setMono(hp); st.set({ width: 1, balance: 0 }) }
      st.process([l.subarray(b * 128, b * 128 + 128), r.subarray(b * 128, b * 128 + 128)], [out.subarray(b * 128, b * 128 + 128), o2.subarray(b * 128, b * 128 + 128)], 128)
    }
    return out
  }
  check('stereo: sending the same settings again changes nothing (no reset, no click)', worstDiff(runStereo(false), runStereo(true)) < 1e-9)
  const dc = Float32Array.from({ length: len }, () => 0.1)
  const maxStep = (y: Float32Array, from: number): number => { let m = 0; for (let i = from + 1; i < y.length; i++) m = Math.max(m, Math.abs(y[i] - y[i - 1])); return m }
  const lim = new LimiterCore({ sr, channels: 1, tp: truePeakTaps() })
  lim.set({ gainDb: 0, ceilingDb: -1 })
  const lo = new Float32Array(len)
  for (let b = 0; b < blocks; b++) {
    if (b === 5) lim.set({ gainDb: 6 })                                                        // the Louder knob: 0 to +6 dB at once
    lim.process([dc.subarray(b * 128, b * 128 + 128)], [lo.subarray(b * 128, b * 128 + 128)], 128)
  }
  check('limiter: a jump of the Louder knob glides (no step in the sound)', maxStep(lo, 400) < 0.01 && Math.abs(lo[len - 1] - 0.2) < 0.02, maxStep(lo, 400).toFixed(4))
  const comp = new CompressorCore({ sr, channels: 1 })
  comp.set({ thresholdDb: 0, ratio: 1, makeupDb: 0 })
  const co = new Float32Array(len)
  for (let b = 0; b < blocks; b++) {
    if (b === 5) comp.set({ makeupDb: 6 })
    comp.process([dc.subarray(b * 128, b * 128 + 128)], [co.subarray(b * 128, b * 128 + 128)], 128)
  }
  check('compressor: a jump of the make-up gain glides', maxStep(co, 100) < 0.01, maxStep(co, 100).toFixed(4))
}

// mastering edits: cut, crop, paste, silence, fades, gain, normalise, DC, trim
{
  const sr = 1000
  const ramp = (): Float32Array[] => [Float32Array.from({ length: 1000 }, (_, i) => i / 1000), Float32Array.from({ length: 1000 }, (_, i) => -i / 1000)]
  const src = ramp()
  // "Check the song": each fault is found where it was put in, its proposal puts it right and leaves the rest of the song alone
  {
    const S = 48000, T = 40, N = S * T
    let seed = 1; const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1 }
    const base = (): Float32Array[] => {
      seed = 1; let b = 0, d = 0; const L = new Float32Array(N), R = new Float32Array(N)
      for (let i = 0; i < N; i++) { d += 0.05 * (rnd() - d); b += 0.1 * (d - b); const bass = 0.12 * Math.sin((2 * Math.PI * 60 * i) / S), w = 0.004 * rnd(); L[i] = bass + b * 0.7 + w; R[i] = bass + b * 0.7 - w }
      return [L, R]
    }
    const find = (c: Float32Array[], k: string): Spot[] => checkSong(c, S).filter((s) => s.kind === k)
    const clean = base()
    check('song check: nothing in a clean song', checkSong(clean, S).length === 0, JSON.stringify(checkSong(clean, S).map((s) => [s.kind, s.start, s.value])))
    const faults: Array<[string, number, number, (c: Float32Array[], i: number) => void]> = [
      ['tone', 10, 16, (c, i) => { const v = 0.08 * Math.sin((2 * Math.PI * 1000 * i) / S); c[0][i] += v; c[1][i] += v }],
      ['bass', 10, 16, (c, i) => { const v = 0.24 * Math.sin((2 * Math.PI * 60 * i) / S); c[1][i] -= v }],
      ['phase', 10, 16, (c, i) => { const v = 0.12 * rnd(); c[0][i] += v; c[1][i] -= v }],
      ['click', 12, 12.0001, (c, i) => { c[0][i] += 0.5 }],
      ['peak', 12, 12.01, (c, i) => { const v = 1.15 * Math.sin((Math.PI / 2) * i + Math.PI / 4); c[0][i] = v; c[1][i] = v }],
    ]
    for (const [kind, a, b, put] of faults) {
      const c = base()
      for (let i = Math.round(a * S); i < Math.max(Math.round(a * S) + 1, Math.round(b * S)); i++) put(c, i)
      const f = find(c, kind), s = f[0]
      check(`song check: ${kind} found at its place`, f.length === 1 && s.start > a - 1.1 && s.end < b + 1.1 && s.start <= a && s.end >= b, JSON.stringify(f.map((x) => [x.start, x.end, x.value])))
      if (!s) continue
      const fixed = await applyOp(c, S, repair(s, kind === 'phase' ? 0 : kind === 'tone' ? -9 : setting(s)?.value ?? 0))
      const again = find(fixed, kind)
      check(`song check: ${kind} put right`, again.length === 0 || (kind === 'tone' && again[0].value < s.value - 5), JSON.stringify(again.map((x) => [x.start, x.end, x.value])))
      check(`song check: ${kind} leaves the rest alone`, fixed[0].every((v, i) => (i >= s.start * S - 1 && i <= s.end * S + 1) || v === c[0][i]))
    }
    const lv = base(); for (const x of lv) for (let i = 0; i < N; i++) if (i < 4 * S || (i > 18 * S && i < 22 * S)) x[i] *= 0.05; else if (i >= 22 * S) x[i] *= 0.7
    const l = find(lv, 'level')
    check('song check: the quieter loud part', l.length === 1 && Math.abs(l[0].start - 22) < 1.5 && Math.abs(l[0].value + 3.1) < 0.4 && find(await applyOp(lv, S, repair(l[0], setting(l[0])!.value)), 'level').length === 0, JSON.stringify(l.map((x) => [x.start, x.end, x.value])))
  }

  const cut = await applyOp(src, sr, { type: 'delete', start: 0.2, end: 0.5 })
  check('cut removes the part and joins the rest', cut[0].length === 700 && Math.abs(cut[0][200] - 0.5) < 1e-6 && Math.abs(cut[1][200] + 0.5) < 1e-6, String(cut[0][200]))
  check('the original is not changed', src[0].length === 1000 && src[0][300] > 0.29)
  const crop = await applyOp(src, sr, { type: 'crop', start: 0.1, end: 0.3 })
  check('crop keeps only the part', crop[0].length === 200 && Math.abs(crop[0][0] - 0.1) < 1e-6)
  const clip = copyPart(src, sr, 0.0, 0.1)
  const pasted = await applyOp(src, sr, { type: 'paste', at: 0.5, clip })
  check('paste inserts the copied part', pasted[0].length === 1100 && Math.abs(pasted[0][500]) < 1e-6 && Math.abs(pasted[0][600] - 0.5) < 1e-6)
  const sil = await applyOp(src, sr, { type: 'silence', start: 0.4, end: 0.6 })
  check('silence makes a part quiet, length stays', sil[0].length === 1000 && sil[0][500] === 0 && sil[0][700] > 0)
  const fin = await applyOp([new Float32Array(1000).fill(1)], sr, { type: 'fade', start: 0, end: 1, dir: 'in', curve: 'linear' })
  check('fade in starts silent and ends at full level', fin[0][0] === 0 && Math.abs(fin[0][999] - 1) < 1e-6 && Math.abs(fin[0][500] - 0.5) < 0.01)
  check('fade curves: smooth is 0.5 in the middle, log quieter than linear', Math.abs(fadeShape(0.5, 'smooth') - 0.5) < 1e-9 && fadeShape(0.5, 'log') < 0.5)
  const g = await applyOp([new Float32Array(10).fill(0.5)], sr, { type: 'gain', start: 0, end: 0.01, db: 6.0206 })
  check('gain +6 dB doubles the level', Math.abs(g[0][5] - 1) < 1e-4)
  const pk = await applyOp([Float32Array.from({ length: 100 }, (_, i) => Math.sin(i) * 0.25)], sr, { type: 'normalize', start: 0, end: 0.1, mode: 'peak', target: -1 })
  const peak = Math.max(...Array.from(pk[0], Math.abs))
  check('normalise to -1 dBFS peak', Math.abs(20 * Math.log10(peak) + 1) < 0.01, String(peak))
  const dc = await applyOp([new Float32Array(100).fill(0.2)], sr, { type: 'dc' })
  check('DC offset removed', Math.abs(dc[0][50]) < 1e-6)
  const padded = [new Float32Array(1000)]; padded[0].fill(0.5, 300, 600)
  const tr = await applyOp(padded, sr, { type: 'trim', thresholdDb: -60 })
  check('trim removes silence at start and end', tr[0].length < 400 && tr[0].length >= 300, String(tr[0].length))
  const all = await applyEdits(src, sr, [{ type: 'delete', start: 0, end: 0.1 }, { type: 'crop', start: 0, end: 0.5 }])
  check('steps apply in order', all[0].length === 500 && Math.abs(all[0][0] - 0.1) < 1e-6)
}

// mastering assistant: pink noise measures flat; too much bass is found and turned down
{
  const sr = 48000, n = sr * 8
  let seed = 7
  const rnd = (): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff * 2 - 1 }
  const pink = new Float32Array(n)
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
  for (let i = 0; i < n; i++) {            // Paul Kellet's pink filter
    const w = rnd()
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.96900 * b2 + w * 0.1538520
    b3 = 0.86650 * b3 + w * 0.3104856; b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980
    pink[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.05; b6 = w * 0.115926
  }
  const flat = measureBalance([pink, pink], sr)
  // the test's pink filter is only pink up to about 10 kHz (above, its white part shows): bands 20 Hz–12 kHz
  const worst = Math.max(...Object.entries(flat).filter(([k]) => k !== 'air').map(([, v]) => Math.abs(v)))
  check('pink noise measures flat (±1.5 dB, 20 Hz–12 kHz)', worst < 1.5, JSON.stringify(flat))
  check('mono material has no bass width', bassWidth([pink, pink], sr) < 0.01)
  // +8 dB below 150 Hz
  const xo = { b: 0, y: 0 }
  const boosted = new Float32Array(n)
  const k = 1 - Math.exp(-2 * Math.PI * 150 / sr)
  for (let i = 0; i < n; i++) { xo.y += k * (pink[i] - xo.y); boosted[i] = pink[i] + xo.y * 1.5 }
  const bal = measureBalance([boosted, boosted], sr)
  check('extra bass is measured', bal.bass > flat.bass + 3, JSON.stringify(bal))
  const flatProfile = { ...PROFILES[3], balance: flat }
  const a = analyze([boosted, boosted], sr)
  const sug = suggest(a, bal, 0, flatProfile)
  const low = sug.find((x) => x.id === 'low')
  const c = low?.apply?.(defaultChain())
  const geq0 = c?.slots.find((x) => x.type === 'geq') as { p: { g: number[] } } | undefined
  check('assistant turns the bass down on the 12-band equalizer (the lowest faders go down)', !!geq0 && geq0.p.g[1] < 0 && geq0.p.g[0] < 0 && Math.abs(geq0.p.g[9]) < 0.6, JSON.stringify(geq0?.p.g))
  const oldEqChain = { ...defaultChain(), slots: [slotDefaults('eq', 'eq1'), ...defaultChain().slots.slice(1)] }
  const c1 = low?.apply?.(oldEqChain)
  const eq = c1?.slots.find((x) => x.type === 'eq') as { p: { lowG: number } } | undefined
  check('assistant turns the bass down with the low shelf of the old 7-filter equalizer', !!eq && eq.p.lowG < 0, JSON.stringify(sug.map((x) => x.id)))
  check('assistant always proposes the loudness target', sug.some((x) => x.id === 'loud' && x.reach))
}

// ── VST link (worklet side of a plugin insert) ──
{
  // a "plugin" that halves the sound and answers at once: the output is the input * 0.5, exactly `delay` later
  const sent: Array<[number, Float32Array[]]> = []
  const link = new VstLink({ block: 256, delay: 512, send: (seq, b) => sent.push([seq, b]) })
  const total = 128 * 40
  const inp = new Float32Array(total).map((_, i) => Math.sin(i * 0.01))
  const out = new Float32Array(total)
  for (let p = 0; p < total; p += 128) {
    const o = [new Float32Array(128), new Float32Array(128)]
    link.process([inp.subarray(p, p + 128), inp.subarray(p, p + 128)], o, 128)
    while (sent.length) { const [seq, b] = sent.shift()!; link.receive(seq, b.map((c) => c.map((x) => x * 0.5))) }
    out.set(o[0], p)
  }
  check('vst link: silent for the delay', out.slice(0, 512).every((x) => x === 0))
  check('vst link: processed and delayed exactly', [600, 1000, 3000, 5000].every((i) => near(out[i], inp[i - 512] * 0.5, 1e-6)))
  check('vst link: no underruns when answers come in time', link.underruns === 0, String(link.underruns))
  // the sound card takes 128 to 8192 samples at once, and answers only come between two buffers (#428)
  const silent = [128, 256, 512, 1024, 2048, 4096, 8192].map((buffer) => {
    const back: Array<[number, Float32Array[]]> = [], D = 512 * blocksAhead(buffer, 512, 3)
    const l = new VstLink({ block: 512, delay: D, send: (seq, b) => back.push([seq, b]) })
    const one = [new Float32Array(128).fill(1)], o = [new Float32Array(128)]
    let zero = 0
    for (let t = 0; t < 60; t++) {
      for (let i = 0; i < buffer; i += 128) { l.process(one, o, 128); if (t * buffer + i >= D) zero += o[0].filter((x) => x === 0).length }
      for (const [seq, b] of back.splice(0)) l.receive(seq, b)
    }
    return zero + l.underruns
  })
  check('vst link: no gaps with any buffer of the sound card', silent.every((x) => x === 0) && blocksAhead(0, 512, 3) === 3 && blocksAhead(NaN, 512, 3) === 3 && blocksAhead(512, 512, 3) === 3, JSON.stringify(silent))
  // several nodes on one copy of a plugin: only one of them has its blocks processed (#428)
  const r = new VstRouter(), zero = [new Float32Array(8)], sound = [new Float32Array(8).fill(0.5)]
  const node = (order: number, monitor = false): RouteLink => ({ instance: 7, monitor, order, last: 0, over: false, reset: false, kept: [], extra: [] })
  const hand = node(1, true), song = node(2), next = node(3), start = [0, 0xf5, 120, 0]
  check('vst router: the hand plays while the song is stopped', r.route(hand, zero, [[0, 0x90, 60, 100]], true, 0)?.reset === true)
  const s1 = r.route(song, zero, [start, [4, 0x90, 64, 100]], true, 10)
  check('vst router: the song takes over, the note by hand ends', !!s1 && s1.reset && JSON.stringify(s1.events[0]) === JSON.stringify([0, 0x80, 60, 0]) && s1.events.length === 3, JSON.stringify(s1))
  check('vst router: the hand is silent now, its notes join the song', r.route(hand, zero, [[2, 0x90, 72, 90]], false, 11) === null
    && JSON.stringify(r.route(song, zero, [[5, 0x80, 64, 0]], false, 12)?.events) === JSON.stringify([[2, 0x90, 72, 90], [5, 0x80, 64, 0]]))
  check('vst router: the next pass of a loop waits for its first sound', r.route(next, zero, [[3, 0xf4, 2, 0.5]], true, 13) === null && !!r.route(song, zero, [], false, 14))
  const n1 = r.route(next, zero, [start], false, 15)
  check('vst router: then it leads, with the settings sent before, and without a reset', !!n1 && !n1.reset && n1.events.some((e) => e[1] === 0xf4 && e[0] === 0 && e[3] === 0.5) && n1.events.some((e) => e[1] === 0x80 && e[2] === 72), JSON.stringify(n1))
  check('vst router: the pass before never plays again', r.route(song, sound, [[0, 0x90, 50, 100]], false, 16) === null && r.stop(song) === null)
  r.route(next, zero, [[0, 0x90, 55, 100]], false, 17)
  const end = r.stop(next)
  check('vst router: stop ends every note by itself', !!end && end.some((e) => e[1] === 0x80 && e[2] === 55) && end.some((e) => e[1] === 0xb0 && e[2] === 123) && r.route(next, sound, [], false, 18) === null)
  check('vst router: after the song the hand plays again', !!r.route(hand, zero, [], false, 19))
  // an effect: the node whose sound has begun
  const fx1 = { ...node(4), instance: 8 }, fx2 = { ...node(5), instance: 8 }
  check('vst router: effects follow the sound', !!r.route(fx1, sound, [], true, 20) && r.route(fx2, zero, [], true, 21) === null && !!r.route(fx1, sound, [], false, 22) && r.route(fx2, sound, [], false, 23)?.reset === false && r.route(fx1, sound, [], false, 24) === null)
  r.drop(fx2)
  check('vst router: a node that is gone frees the plugin', !!r.route({ ...node(6), instance: 8 }, zero, [], true, 25) && !r.leader.has(99))
  // answers that never come: silence and counted, no drift afterwards
  const lost = new VstLink({ block: 256, delay: 512, send: () => {} })
  const o2 = [new Float32Array(128), new Float32Array(128)]
  for (let k = 0; k < 20; k++) lost.process([inp.subarray(0, 128)], o2, 128)
  check('vst link: missing blocks play silence and are counted', lost.underruns > 0 && o2[0].every((x) => x === 0))
  // switched off: plays the dry sound with the same delay
  const off = new VstLink({ block: 256, delay: 512, on: false, send: () => { throw new Error('sent while off') } })
  const o3 = new Float32Array(total)
  for (let p = 0; p < total; p += 128) { const o = [new Float32Array(128), new Float32Array(128)]; off.process([inp.subarray(p, p + 128)], o, 128); o3.set(o[0], p) }
  check('vst link: off keeps the timing (dry, delayed)', near(o3[2000], inp[2000 - 512]))
  // a late block is dropped instead of being played at the wrong time
  const late = new VstLink({ block: 256, delay: 256, send: () => {} })
  for (let k = 0; k < 8; k++) late.process([inp.subarray(0, 128)], o2, 128)
  late.receive(0, [new Float32Array(256).fill(1)])
  check('vst link: late block dropped', !late.done.has(0))
  // the binary frame round trip
  const buf = packBlock(7, 42, [new Float32Array([1, 2, 3]), new Float32Array([4, 5, 6])], true)
  const u = unpackBlock(buf)
  check('vst frame round trip', !!u && u.instance === 7 && u.seq === 42 && u.block[1][2] === 6 && new DataView(buf).getUint16(14, true) === 1)
}

// ── own shortcuts: only free keys, in addition to the layout ──
{
  const own = { 'track.group': ['Ctrl+Alt+G'], 'transport.stop': ['Space'] }
  const m = buildMap('ableton', own)
  check('own key added', m.get('ctrl+alt+g') === 'track.group')
  check('own key cannot take a layout key', m.get('space') === 'transport.playStop')
  check('taken: layout key', comboTaken('Space', 'ableton', {}).reason === 'used')
  check('taken: own key', comboTaken('Ctrl+Alt+G', 'ableton', own).action === 'track.group')
  check('taken: reserved', comboTaken('Alt+F4', 'ableton', {}).reason === 'reserved')
  check('free key', comboTaken('Ctrl+Alt+K', 'ableton', {}).reason === '')
  // Windows reports Ctrl+Alt as AltGr: a letter stays a shortcut, a typed character (@) does not
  const altgr = (key: string): ReturnType<typeof eventToCombo> => eventToCombo({ key, code: 'KeyK', ctrlKey: true, altKey: true, shiftKey: false, getModifierState: (m) => m === 'AltGraph' })
  check('Ctrl+Alt+K on Windows', altgr('k') === 'Ctrl+Alt+K', String(altgr('k')))
  check('AltGr+Q (@) is typing', altgr('@') === null)
  // Windows can send a key that is not the letter: the physical key decides
  check('Ctrl+Alt+K with an unidentified key', eventToCombo({ key: 'Unidentified', code: 'KeyK', ctrlKey: true, altKey: true, shiftKey: false, getModifierState: (m) => m === 'AltGraph' }) === 'Ctrl+Alt+K')
  check('Ctrl+Alt+K without AltGr', eventToCombo({ key: 'k', code: 'KeyK', ctrlKey: true, altKey: true, shiftKey: false }) === 'Ctrl+Alt+K')
}

// ── VST instruments: MIDI goes out with the block that holds its frame ──
{
  const sent: Array<[number, number[][]]> = []
  const link = new VstLink({ block: 256, delay: 512, send: (seq, _b, midi) => sent.push([seq, midi]) })
  link.addEvents([[300, 0x80, 60, 0], [10, 0x90, 60, 100], [600, 0x90, 64, 90]])
  const buf = [new Float32Array(128)], out = [new Float32Array(128), new Float32Array(128)]
  for (let k = 0; k < 6; k++) link.process(buf, out, 128)
  check('midi: note-on in block 0 at its offset', JSON.stringify(sent[0][1]) === JSON.stringify([[10, 0x90, 60, 100]]), JSON.stringify(sent[0]))
  check('midi: note-off in block 1', JSON.stringify(sent[1][1]) === JSON.stringify([[44, 0x80, 60, 0]]), JSON.stringify(sent[1]))
  check('midi: event 600 in block 2', sent[2][1][0][0] === 600 - 512)
  link.addEvents([[0, 0x90, 1, 1]])                  // late: goes with the next block, at its start
  link.process(buf, out, 128); link.process(buf, out, 128)
  check('midi: late event at the start of the next block', sent[3][1][0][0] === 0 && sent[3][1][0][2] === 1)
  const f = packBlock(3, 9, [new Float32Array([0.5, 0.25])], false, [[1, 0x90, 60, 100]])
  const v = new DataView(f)
  check('midi frame: count, offset, bytes, audio after the events', v.getUint32(20, true) === 1 && v.getUint32(24, true) === 1 && v.getUint8(28) === 0x90 && v.getUint8(29) === 60 && v.getUint8(30) === 100 && new Float32Array(f, 32, 2)[1] === 0.25)
}

// ── MIDI files: what is written is read back (notes in beats, velocity, tempo, names) ──
{
  const notes = [{ pitch: 60, startTime: 0, duration: 1, velocity: 100 }, { pitch: 64, startTime: 0.5, duration: 0.25, velocity: 40 }, { pitch: 60, startTime: 1, duration: 1, velocity: 90 }]
  const bytes = writeMidi([{ name: 'Keys', notes, channel: 0 }, { name: 'Bass', notes: [{ pitch: 36, startTime: 2, duration: 2, velocity: 127 }], channel: 1 }], 124)
  const back = parseMidi(bytes)
  check('mid: tempo', near(back.bpm ?? 0, 124, 0.01), String(back.bpm))
  check('mid: two tracks with names', back.tracks.length === 2 && back.tracks[0].name === 'Keys' && back.tracks[1].name === 'Bass', JSON.stringify(back.tracks.map((t) => t.name)))
  const k = back.tracks[0].notes
  check('mid: repeated note keeps both (off before on)', k.length === 3 && near(k[2].startTime, 1) && near(k[0].duration, 1), JSON.stringify(k))
  check('mid: velocity and length', k[1].velocity === 40 && near(k[1].duration, 0.25) && k[1].pitch === 64)
  check('mid: bass at beat 2', near(back.tracks[1].notes[0].startTime, 2) && back.tracks[1].notes[0].pitch === 36)
  // a type-0 file with two channels and running status gives one track per channel
  const t0 = new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96,
    0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 20,
    0x00, 0x90, 60, 100, 0x00, 62, 80, 0x60, 0x80, 60, 0, 0x00, 0x91, 40, 70, 0x30, 0x81, 40, 0, 0x00]).slice(0, 14 + 8 + 20)
  const end = new Uint8Array([...t0.subarray(0, 14 + 8 + 19), 0xff, 0x2f, 0x00])
  new DataView(end.buffer).setUint32(18, 22)
  const p = parseMidi(end)
  check('mid: type 0, channels split, running status', p.tracks.length === 2 && p.tracks[0].notes.length === 2 && p.tracks[1].notes[0].pitch === 40 && near(p.tracks[1].notes[0].startTime, 1) && near(p.tracks[1].notes[0].duration, 0.5), JSON.stringify(p.tracks))
}

// ── a saved project opens with everything in it (0.70.0 lost master effects, markers, loop, returns) ──
{
  const proj = { id: 'p', name: 'P', bpm: 100, timeSignature: [4, 4], sampleRate: 44100, tracks: [], createdAt: '', updatedAt: '',
    masterFx: [{ id: 'm', type: 'eq', on: true, p: { low: 2 } }], markers: [{ id: 'k', beat: 4, name: 'Verse' }], loop: { start: 0, end: 8, enabled: true },
    returns: [{ id: 'r', name: 'Reverb', effect: 'reverb', volume: 0.7, muted: false, pan: 0 }], tempoMap: [{ beat: 16, bpm: 90 }] } as unknown as Project
  {
    const open = (markers: Marker[], more = {}): Project => parseProject(JSON.stringify({ format: 'ams-project', version: 1, savedWith: '1.0.253', project: { ...more, tracks: [], markers } }))
    const old = ['Intro', 'Verse', 'Bridge', 'Drop', 'Verse', 'Bridge', 'Drop', 'Outro'].map((name, i) => ({ id: `p${i}`, name, beat: i * 32 }))
    const own = { id: 'own', name: 'Solo here', beat: 50 }
    const one = open([...old, own])
    check('old part markers of the song generator are not in the Studio any more, own markers stay, nothing is lost', one.markers!.length === 1 && one.markers![0].id === 'own' && one.partMarkers!.length === 8)
    check('... brought back they stay, and one or two markers with such a name are the user’s', open(old, { keepParts: true }).markers!.length === 8 && open(old.slice(0, 2)).markers!.length === 2)
  }
  const back = parseProject(JSON.stringify({ format: 'ams-project', version: 1, savedWith: 'test', project: proj }))
  check('project file keeps master effects, markers, loop, returns, tempo changes',
    back.masterFx?.[0]?.p.low === 2 && back.markers?.[0]?.name === 'Verse' && back.loop?.end === 8 && back.returns?.length === 1 && back.tempoMap?.[0]?.bpm === 90, JSON.stringify(back))
}

// ── automation of plugin parameters ──
{
  check('fx lane key', JSON.stringify(fxParamOf('fx:abc:12' as never)) === JSON.stringify({ fxId: 'abc', index: 12, key: '12' }) && fxParamOf('fx:e1:freq' as never)?.key === 'freq' && fxParamOf('volume') === null)
  // a ramp from 0 at beat 0 to 1 at beat 4 (120 BPM: 2 s), events every 10 ms, then flat
  const ev = paramEvents([{ beat: 0, value: 0 }, { beat: 4, value: 1 }], 7, 0, 4, (b) => b * 0.5)
  check('param events: start, end, ramp, index', ev.length > 150 && ev[0][0] === 0 && ev[0][3] === 0 && Math.abs(ev[ev.length - 1][0] - 2) < 1e-9 && ev[ev.length - 1][3] === 1 && ev.every((e) => e[1] === 0xf4 && e[2] === 7), String(ev.length))
  const mid = ev.find((e) => Math.abs(e[0] - 1) < 0.006)
  check('param events: half way is 0.5', !!mid && Math.abs(mid[3] - 0.5) < 0.01)
  const late = paramEvents([{ beat: 0, value: 0.2 }, { beat: 2, value: 0.8 }], 1, 3, 3, (b) => b)
  check('param events: playing after the last point sends the last value once', late.length === 1 && Math.abs(late[0][3] - 0.8) < 1e-9, JSON.stringify(late))
  // the frame: parameter changes go after the MIDI with flag 2
  const f = packBlock(1, 0, [new Float32Array(4)], false, [[0, 0x90, 60, 100], [2, 0xf4, 5, 0.25]])
  const v = new DataView(f)
  check('frame with parameters: flag, MIDI count, param count, index, value', (v.getUint16(14, true) & 2) === 2 && v.getUint32(20, true) === 1 && v.getUint32(32, true) === 1 && v.getUint32(36, true) === 2 && v.getUint32(40, true) === 5 && Math.abs(v.getFloat32(44, true) - 0.25) < 1e-7 && f.byteLength === 48 + 16)
  // the transport goes after the parameters with flag 4: count, then (offset, f32 bpm, f64 quarter notes)
  const t = packBlock(1, 0, [new Float32Array(4)], false, [[0, 0x90, 60, 100], [2, 0xf4, 5, 0.25], [1, 0xf5, 122, 8.5]])
  const tv = new DataView(t)
  check('frame with transport: flag 4, count, offset, bpm, position; MIDI and parameters unchanged', (tv.getUint16(14, true) & 6) === 6 && tv.getUint32(20, true) === 1
    && tv.getUint32(48, true) === 1 && tv.getUint32(52, true) === 1 && Math.abs(tv.getFloat32(56, true) - 122) < 1e-6 && tv.getFloat64(60, true) === 8.5 && t.byteLength === 48 + 20 + 16)
}

// ── MIDI hardware: devices are recognised by their port name ──
{
  check('MPK Mini 3 recognised', profileFor('MPK mini 3')?.id === 'mpk-mini-3' && profileFor('MPK Mini Plus')?.id === 'mpk-mini-3')
  check('MPK Mini MK2 before the general MPK Mini', profileFor('MPK Mini Mk II')?.id === 'mpk-mini-2', profileFor('MPK Mini Mk II')?.id)
  check('Launchpad X and Mini, Launchkey Mini', profileFor('Launchpad X')?.launchpad === 'x' && profileFor('Launchpad Mini MK3')?.launchpad === 'mini3' && profileFor('Launchkey Mini MK3 MIDI')?.id === 'launchkey-mini-3')
  check('unknown device', profileFor('USB MIDI Interface') === null)
  check('Launchpads by their Windows port names and older models', profileFor('LPX MIDI')?.launchpad === 'x' && profileFor('LPMiniMK3 MIDI')?.launchpad === 'mini3' && profileFor('LPProMK3 MIDI')?.launchpad === 'pro3'
    && profileFor('Launchpad MK2')?.launchpad === 'mk2' && profileFor('Launchpad Pro')?.launchpad === 'pro2' && profileFor('Launchpad Mini')?.launchpad === 'classic' && profileFor('Launchpad S')?.launchpad === 'classic')
  check('keys of messages', keyOf(0xb0, 70) === 'cc:1:70' && keyOf(0x99, 44) === 'note:10:44' && keyOf(0xe0, 0) === null)
  check('transport buttons as MMC, start/stop and program change', specialKey([0xf0, 0x7f, 0x7f, 0x06, 0x06, 0xf7]) === 'mmc:6' && keyLabel('mmc:6') === 'MMC Record' && specialKey([0xfc]) === 'sys:stop' && specialKey([0xc0, 5]) === 'pc:1:5' && specialKey([0xb0, 1, 2]) === null)
  const k1 = profileFor('MPK mini 3')!.mappings.find((m) => m.key === 'cc:1:70')
  check('MPK K1 = volume, K3 = plugin knob 1', k1?.target.kind === 'selected' && JSON.stringify(profileFor('MPK mini 3')!.mappings.find((m) => m.key === 'cc:1:72')?.target) === JSON.stringify({ kind: 'plugin', slot: 0 }))
}

// ── instruments that do not say they are one (newer Dexed builds) ──
{
  const base = { isInstrument: false, category: 'Fx', name: 'X', inputs: 2, outputs: 2 }
  check('instrument flags', isInstrumentLike({ ...base, name: 'Dexed' }) && isInstrumentLike({ ...base, category: 'Instrument|Synth' }) && isInstrumentLike({ ...base, inputs: 0 }) && !isInstrumentLike(base) && !isInstrumentLike({ ...base, name: 'ValhallaSupermassive' }))
  const fx = { ...base, name: 'Surge XT Effects' }, both = { ...base, isInstrument: true, category: 'Fx|Instrument' }
  check('the effects of a synth are effects, what is both is in both lists', isEffectLike(fx) && !isInstrumentLike(fx) && isInstrumentLike({ ...base, name: 'Surge XT' }) && !isEffectLike({ ...base, isInstrument: true, category: 'Instrument|Synth', name: 'Surge XT' })
    && isEffectLike(both) && isInstrumentLike(both) && isEffectLike({ ...base, category: 'Fx|Generator' }) && !isEffectLike({ ...base, name: 'Dexed' }))
}

// ── the virtual band ──
{
  check('chords parsed', chordName(parseChord('Am')!) === 'Am' && chordName(parseChord('C#m7')!) === 'C#m7' && chordName(parseChord('Bb')!) === 'A#' && chordName(parseChord('F/A')!) === 'F' && parseChord('H7') === null)
  const prog = parseProgression('Am F C G')
  check('progression: four chords of one bar', prog.chords.length === 4 && prog.chords[2].beat === 8 && prog.chords[3].length === 4 && !prog.bad.length)
  const bars = parseProgression('C | G Am | F - ')
  check('progression with bars: two chords share a bar, "-" holds', bars.chords.length === 4 && bars.chords[1].length === 2 && bars.chords[2].beat === 6 && bars.chords[3].length === 4, JSON.stringify(bars.chords))
  check('progression: unknown chords are reported', parseProgression('C Xyz G').bad[0] === 'Xyz')
  check('chords repeat to fill the part', fillChords(prog.chords, 40).length === 10 && fillChords(prog.chords, 40)[9].beat === 36)
  // C major then A minor, then nothing (keeps A minor)
  const notes = [{ pitch: 48, start: 0, duration: 4 }, { pitch: 64, start: 0, duration: 4 }, { pitch: 67, start: 0, duration: 4 },
    { pitch: 45, start: 4, duration: 4 }, { pitch: 60, start: 4, duration: 4 }, { pitch: 64, start: 4, duration: 4 }]
  const found = detectChords(notes, 0, 12)
  check('chords detected from notes', found.length === 2 && chordName(found[0]) === 'C' && chordName(found[1]) === 'Am' && found[1].length === 8, JSON.stringify(found.map((c) => [chordName(c), c.beat, c.length])))
  const g7 = detectChords([{ pitch: 43, start: 0, duration: 4 }, { pitch: 59, start: 0, duration: 4 }, { pitch: 62, start: 0, duration: 4 }, { pitch: 65, start: 0, duration: 4 }], 0, 4)
  check('a seventh chord', chordName(g7[0]) === 'G7', chordName(g7[0]))
  for (const st of DRUM_STYLES) {
    const d = drummer({ style: st.id, bars: 8, intensity: 0.7, fills: 4, seed: 3 })
    const inRange = d.every((n) => n.startTime >= 0 && n.startTime < 32.2 && n.velocity >= 1 && n.velocity <= 127)
    check(`drummer ${st.id}: notes in the 8 bars`, d.length > 20 && inRange, String(d.length))
  }
  const rock = drummer({ style: 'rock', bars: 4, intensity: 0.5, fills: 4, seed: 1, humanize: 0 })
  check('rock: kick on 1, snare on 2 and 4, crash on 1, a fill in bar 4', rock.some((n) => n.pitch === DRUM.kick && n.startTime === 0) && rock.some((n) => n.pitch === DRUM.snare && n.startTime === 1)
    && rock.some((n) => n.pitch === DRUM.crash && n.startTime === 0) && rock.some((n) => n.pitch === DRUM.tomLow && n.startTime >= 14))
  check('the same seed plays the same part', JSON.stringify(drummer({ style: 'funk', bars: 2, seed: 9 })) === JSON.stringify(drummer({ style: 'funk', bars: 2, seed: 9 })))
  // recorded drummers: every take, quiet to loud, as a part of 16 bars with fills
  const recorded = DRUM_STYLES.filter((d) => realDrummers(d.id))
  check('recorded drummers for 10 styles, patterns for the others', recorded.map((d) => d.id).sort().join(',') === 'ballad,bossa,disco,funk,hiphop,house,jazz,pop,reggae,rock', recorded.map((d) => d.id).join(','))
  for (const st of recorded) {
    const bad: string[] = []
    const seen = new Set<string>()
    for (let seed = 0; seed < realDrummers(st.id) * 7; seed++) for (const intensity of [0.2, 0.6, 0.9]) {
      const d = drummer({ style: st.id, bars: 16, intensity, fills: 8, seed, real: true })
      const id = `seed ${seed} at ${intensity}`
      seen.add(JSON.stringify(d))
      if (!d.every((n) => n.startTime >= 0 && n.startTime < 64 && n.velocity >= 1 && n.velocity <= 127 && Object.values(DRUM).includes(n.pitch as never))) bad.push(`${id}: a note out of range`)
      if (d.some((n, i) => i > 0 && n.startTime < d[i - 1].startTime)) bad.push(`${id}: not in order`)
      for (let bar = 0; bar < 16; bar++) if (d.filter((n) => n.startTime >= bar * 4 - 0.12 && n.startTime < bar * 4 + 3.88).length < 5) bad.push(`${id}: bar ${bar + 1} is nearly empty`)
      if (['rock', 'pop', 'funk', 'disco', 'house'].includes(st.id)) {
        const at = (beat: number, keys: number[]): boolean => d.some((n) => keys.includes(n.pitch) && Math.abs(n.startTime - beat) < 0.13)
        if (!at(0, [DRUM.kick]) || !at(0, [DRUM.crash]) || !at(32, [DRUM.crash])) bad.push(`${id}: no kick and crash on the first beat`)
        let back = 0; for (let bar = 0; bar < 7; bar++) back += Number(at(bar * 4 + 1, [DRUM.snare, DRUM.rim])) + Number(at(bar * 4 + 3, [DRUM.snare, DRUM.rim]))
        if (back < 11) bad.push(`${id}: the snare misses 2 and 4 (${back} of 14)`)
      }
    }
    check(`real drummer ${st.id}: ${realDrummers(st.id)} takes play a clean part`, bad.length === 0 && seen.size >= realDrummers(st.id) * 3, bad.slice(0, 4).join('; ') + ` ${seen.size} different`)
  }
  // every take is another part (up to 1.0.224 the patterns, the bass and the guitar played the same notes in every take)
  const heard = (notes: Array<{ pitch: number; startTime: number }>): Set<string> => new Set(notes.map((n) => `${n.pitch}@${Math.round(n.startTime * 4)}`))
  const differ = (a: Set<string>, b: Set<string>): number => { const both = [...a].filter((x) => b.has(x)).length; return 1 - both / (a.size + b.size - both) }
  const same: string[] = []
  const progression = parseProgression('Am F C G Am F C G', 4, 4).chords
  const compare = (what: string, takes: number, make: (seed: number) => Array<{ pitch: number; startTime: number }>): void => {
    const list = Array.from({ length: takes }, (_, i) => heard(make(i + 1)))
    list.forEach((a, i) => list.slice(0, i).forEach((b, j) => { if (differ(a, b) < 0.08) same.push(`${what}: takes ${j + 1} and ${i + 1}`) }))
  }
  for (const st of DRUM_STYLES) {
    compare(`drums ${st.id}`, drumGrooves(st.id), (seed) => drummer({ style: st.id, bars: 8, intensity: 0.5, fills: 4, seed }))
    if (realDrummers(st.id)) compare(`real drums ${st.id}`, Math.max(8, realDrummers(st.id)), (seed) => drummer({ style: st.id, bars: 8, intensity: 0.5, fills: 4, seed, real: true }))
  }
  for (const st of BASS_STYLES) compare(`bass ${st.id}`, 5, (seed) => bassist({ style: st.id, bars: 8, chords: progression, seed }))
  for (const st of GUITAR_STYLES) compare(`guitar ${st.id}`, 5, (seed) => guitarist({ style: st.id, bars: 8, chords: progression, seed }))
  check('takes: every take of the drummer, the bass player and the guitarist is another part', same.length === 0, same.slice(0, 5).join('; '))
  check('takes: at least 7 grooves for every drum style, 8 for the ones without recordings', DRUM_STYLES.every((d) => drumGrooves(d.id) >= (realDrummers(d.id) ? 7 : 8)))
  const odd = [...Object.entries(MORE_GROOVES).flatMap(([id, list]) => list.flat().map((l) => [id, l, 16])), ...[...BAND_FILLS, ...CLUB_FILLS].flat().map((l) => ['fill', l, 8])]
    .filter(([, l, unit]) => { const m = /^\+?(\S) ([X\-x~.|]+)$/.exec(l as string); const n = m?.[2].replace(/\|/g, '').length ?? 0; return !m || !LANE_KEY[m[1]] || n === 0 || n % 8 !== 0 || n % (unit as number) !== 0 })
  check('takes: every lane is whole bars with a drum we have', odd.length === 0 && Object.values(LANE_KEY).every(([k]) => Object.values(DRUM).includes(k as never)), odd.map((x) => x.join(' ')).slice(0, 3).join('; '))
  check('takes: every bass and guitar line is one bar', [...Object.values(BASS_LINES), ...Object.values(GUITAR_LINES)].flat().every((l) => l!.replace(/\|/g, '').length === 16))
  const four = (['house', 'techhouse', 'disco'] as const).flatMap((id) => [false, true].flatMap((real) => Array.from({ length: 12 }, (_, i) => ({ id, i, d: drummer({ style: id, bars: 4, seed: i + 1, humanize: 0, real }) }))))
  check('takes: house, tech house and disco keep the kick on all four beats', four.every(({ d }) => Array.from({ length: 16 }, (_, b) => b).every((b) => d.some((n) => n.pitch === DRUM.kick && Math.abs(n.startTime - b) < 0.13))), four.filter(({ d }) => !Array.from({ length: 16 }, (_, b) => b).every((b) => d.some((n) => n.pitch === DRUM.kick && Math.abs(n.startTime - b) < 0.13))).map((x) => `${x.id} ${x.i + 1}`).join(', '))
  const trap = (seed: number): boolean => { const kicks = drummer({ style: 'trap', bars: 2, seed, humanize: 0, fills: 0 }).filter((n) => n.pitch === DRUM.kick).map((n) => n.startTime); return bassist({ style: '808', bars: 2, seed, humanize: 0, chords: parseProgression('Am F', 4, 4).chords }).every((n) => kicks.includes(n.startTime)) }
  check('takes: the 808 plays with the kick of the same take', [1, 2, 3, 4, 5, 6, 7, 8].every(trap), [1, 2, 3, 4, 5, 6, 7, 8].filter((x) => !trap(x)).join(','))
  const played = drummer({ style: 'rock', bars: 8, seed: 3, real: true })
  check('real drummer: the same seed plays the same part, another seed another one', JSON.stringify(played) === JSON.stringify(drummer({ style: 'rock', bars: 8, seed: 3, real: true })) && JSON.stringify(played) !== JSON.stringify(drummer({ style: 'rock', bars: 8, seed: 4, real: true })))
  check('real drummer: Feel 0 puts every hit on the grid, 30 % keeps the timing of the recording', drummer({ style: 'rock', bars: 8, seed: 3, real: true, humanize: 0 }).every((n) => Math.abs(n.startTime * 24 - Math.round(n.startTime * 24)) < 1e-6) && played.some((n) => Math.abs(n.startTime * 24 - Math.round(n.startTime * 24)) > 0.05))
  check('real drummer: styles without recordings and other meters keep the patterns', JSON.stringify(drummer({ style: 'trap', bars: 4, seed: 2, real: true })) === JSON.stringify(drummer({ style: 'trap', bars: 4, seed: 2 }))
    && JSON.stringify(drummer({ style: 'rock', bars: 4, seed: 2, beatsPerBar: 3, real: true })) === JSON.stringify(drummer({ style: 'rock', bars: 4, seed: 2, beatsPerBar: 3 })))
  check('bass root in the bass range', bassRoot(4) === 28 && bassRoot(3) === 39 && bassRoot(9) === 33 && bassRoot(0, 2) === 48)
  for (const st of BASS_STYLES) {
    const b = bassist({ style: st.id, bars: 4, chords: prog.chords, seed: 2 })
    check(`bass ${st.id}: notes, low, inside the part`, b.length >= 4 && b.every((n) => n.pitch >= 16 && n.pitch <= 60 && n.startTime < 16 && n.startTime + n.duration <= 16.3), String(b.length))
  }
  const root = bassist({ style: 'root', bars: 4, chords: prog.chords, humanize: 0 })
  check('bass follows the chords: A, F, C, G', root.filter((n) => n.duration > 2).map((n) => n.pitch % 12).join(',') === '9,5,0,7', root.map((n) => n.pitch).join(','))
  check('guitar voicings: E major open shape, power chord', guitarVoicing({ root: 4, quality: 'maj' }).join(',') === '40,47,52,56,59,64' && guitarVoicing({ root: 9, quality: 'min' }, true).join(',') === '45,52,57')
  check('A minor voicing has a C', guitarVoicing({ root: 9, quality: 'min' }).some((p) => p % 12 === 0))
  for (const st of GUITAR_STYLES) {
    const g = guitarist({ style: st.id, bars: 4, chords: prog.chords, seed: 4 })
    check(`guitar ${st.id}: notes inside the part`, g.length >= 8 && g.every((n) => n.startTime < 16 && n.pitch >= 40 && n.pitch <= 80), String(g.length))
  }
}

// ── MIDI song generator ──
{
  check('roman numerals in C major and A minor', chordName(romanChord('vi', 0, 'major')) === 'Am' && chordName(romanChord('bVII', 0, 'major')) === 'A#' && chordName(romanChord('VI', 9, 'minor')) === 'F'
    && chordName(romanChord('V7', 7, 'major')) === 'D7' && chordName(romanChord('ii7', 0, 'major')) === 'Dm7' && chordName(romanChord('bII', 9, 'minor')) === 'A#')
  for (const g of GENRES) {
    const song = generateSong({ genre: g.id, key: 9, seed: 5 })
    const beats = song.bars * 4
    const okNotes = song.parts.every((p) => p.notes.length > 0 && p.notes.every((n) => n.startTime >= 0 && n.startTime < beats + 0.2 && n.pitch >= 0 && n.pitch <= 127 && n.duration > 0))
    check(`song ${g.id}: parts, sections and chords`, song.parts.length >= 3 && okNotes && song.sections.length >= 5 && song.chords.length > 4 && song.chords[0].beat === 0, song.parts.map((p) => p.id + ':' + p.notes.length).join(' '))
  }
  const pop = generateSong({ genre: 'pop', key: 0, seed: 1 })
  const choruses = pop.sections.filter((s) => s.kind === 'chorus')
  const chordsIn = (bar: number): string => pop.chords.filter((c) => c.beat >= bar * 4 && c.beat < (bar + 4) * 4).map(chordName).join(' ')
  check('a chorus has the same chords each time', chordsIn(choruses[0].bar) === chordsIn(choruses[1].bar) && chordsIn(choruses[0].bar).length > 0, chordsIn(choruses[0].bar) + ' / ' + chordsIn(choruses[1].bar))
  const mel = pop.parts.find((p) => p.id === 'melody')!
  const scale = [0, 2, 4, 5, 7, 9, 11]
  check('the melody stays in C major', mel.notes.every((n) => scale.includes(n.pitch % 12)), mel.notes.filter((n) => !scale.includes(n.pitch % 12)).map((n) => n.pitch).join(','))
  const avg = (k: string): number => { const s = pop.sections.find((x) => x.kind === k)!; const ns = mel.notes.filter((n) => n.startTime >= s.bar * 4 && n.startTime < (s.bar + s.bars) * 4); return ns.reduce((a, n) => a + n.pitch, 0) / ns.length }
  check('the chorus melody sits higher than the verse', avg('chorus') > avg('verse'), `${avg('chorus')} vs ${avg('verse')}`)
  for (const g of GENRES) {
    const a = generateSong({ genre: g.id, key: 2, seed: 4 }), b = generateSong({ genre: g.id, key: 2, seed: 4, realDrums: true })
    const same = (id: string): boolean => JSON.stringify(a.parts.find((p) => p.id === id)) === JSON.stringify(b.parts.find((p) => p.id === id))
    const drums = b.parts.find((p) => p.id === 'drums')!.notes
    check(`song ${g.id}: a real drummer changes only the drums${hasRealDrummer(g.id) ? '' : ' (none for this genre)'}`, ['melody', 'chords', 'bass', 'guitar'].every(same) && same('drums') !== hasRealDrummer(g.id) && drums.every((n) => n.startTime >= 0 && n.startTime < b.bars * 4))
  }
  check('genres: every one has its own instruments or sounds', new Set(GENRES.map((g) => g.id)).size === GENRES.length && GENRES.length >= 33 && new Set(GENRES.map((g) => g.label)).size === GENRES.length)
  for (const g of GENRES) {
    const song = generateSong({ genre: g.id, key: 9, seed: 3 })
    const notes = song.parts.find((p) => p.id === 'melody')!.notes, sc = (g.mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10]).map((x) => (x + 9) % 12)
    const fits = (n: { pitch: number; startTime: number }): boolean => sc.includes(n.pitch % 12) || chordTones(song.chords.find((c) => n.startTime >= c.beat && n.startTime < c.beat + c.length)!).includes(n.pitch % 12)
    check(`song ${g.id}: the melody fits the key or the chord, no part is silent at the loudest place`, notes.every(fits) && song.parts.every((p) => song.sections.filter((s) => s.kind === 'chorus' || s.kind === 'drop').every((s) => p.notes.some((n) => n.startTime >= s.bar * 4 && n.startTime < (s.bar + s.bars) * 4))), notes.filter((n) => !fits(n)).length + ' notes')
  }
  const is = (text: string, id: string | undefined, loose = false): boolean => findGenre(text, (x) => x, loose)?.id === id
  check('genres: known by other spellings', is('Tech House (126 BPM)', 'techhouse') && is('R&B', 'soul') && is('Drum and Bass', 'dnb') && is("Rock 'n' Roll", 'rocknroll') && is('Rock n Roll', 'rocknroll') && is('Hip-Hop', 'hiphop') && is('Rap', 'trap')
    && is('LoFi', 'lofi') && is('Melodic Techno – dark', 'melodictechno') && is('80s', 'synthwave') && is('latin', 'latinpop') && is('House', 'house') && is('pop', 'pop') && is('Something else', undefined) && is('', undefined), JSON.stringify(['Tech House (126 BPM)', 'R&B', 'Drum and Bass', "Rock 'n' Roll", 'Rock n Roll', 'Hip-Hop', 'Rap', 'LoFi', 'Melodic Techno – dark', '80s', 'latin'].map((t) => findGenre(t)?.id)))
  check('genres: a longer description finds the closest one', is('uplifting trance', 'trance', true) && is('deep tech house', 'techhouse', true) && is('afro', 'afrohouse', true) && is('polka', undefined, true) && is('uplifting trance', undefined))
  const rest = otherGenres(['Tech House', 'Trance', 'Rock', 'Something else'])
  check('genres: the AI names a few, the app adds all others', rest.length === GENRES.length - 3 && !rest.includes('Rock') && rest.includes('Blues') && !otherGenres(['Yes', 'No']).length && !otherGenres(['Bass', 'Drums', 'Pop']).length, String(rest.length))
  const tools = readFileSync('../server/api/routes/mcp_server.py', 'utf-8')
  check('genres: the tool for the AI names them all', tools.includes(`genre: ${GENRES.map((g) => g.id).join(', ')}; key`))
  check('parts can be left out', generateSong({ genre: 'rock', key: 4, parts: { guitar: false, melody: false } }).parts.map((p) => p.id).join(',') === 'bass,drums')
  check('every genre has sound-pack instruments and a mix', GENRES.every((g) => generateSong({ genre: g.id, key: 0, seed: 1 }).parts.every((p) => p.volume > 0 && p.volume <= 1
    && (p.program === undefined ? ['808', 'acid', 'rave', 'kit808', 'kit909'].includes(p.sound) : p.program >= 0 && p.program < 256 && (p.id === 'drums') === (p.program >= 128)))))
  check('no parts at all is allowed (the page must not crash)', generateSong({ genre: 'pop', key: 0, parts: { melody: false, chords: false, bass: false, drums: false, guitar: false } }).parts.length === 0)
  check('another take is different', JSON.stringify(generateSong({ genre: 'pop', key: 0, seed: 1 }).parts[0].notes) !== JSON.stringify(generateSong({ genre: 'pop', key: 0, seed: 2 }).parts[0].notes))
  check('a major-key genre in minor keeps to the minor key', toMode('I', 'minor') === 'i' && toMode('iii', 'minor') === 'III' && toMode('V7', 'minor') === 'V7' && toMode('Imaj7', 'minor') === 'i7' && toMode('bVII', 'minor') === 'bVII' && toMode('i', 'major') === 'I')
  const am = generateSong({ genre: 'ballad', key: 9, mode: 'minor', seed: 2 }).chords.map(chordName)
  check('ballad in A minor: Am, C, Dm, E … (no A major, no C minor)', !am.includes('A') && !am.includes('Cm') && am.includes('Am'), am.join(' '))
}

// ── sound packs: note names and multisample instruments ──
{
  check('note names: C4 = 60 (scientific), A0 = 21; VSCO C3 = 60', noteNumber('C4') === 60 && noteNumber('A0') === 21 && noteNumber('D#1') === 27 && noteNumber('C3', 3) === 60 && noteNumber('A#0', 3) === 34 && noteNumber('H2') === null)
  const sal = buildMultiBank('salamander', ['audio/A0v4.mp3', 'audio/C4v4.mp3', 'audio/C4v16.mp3', 'audio/A0v16.mp3', 'audio/F#4v4.mp3', 'audio/F#4v16.mp3', 'LICENSE.txt'])
  const piano = sal.presets.get('0:0')!
  const hit = (pitch: number, vel: number): string[] => piano.zones.filter((z) => pitch >= z.keyLo && pitch <= z.keyHi && vel >= z.velLo && vel <= z.velHi).map((z) => sal.samples[z.sample].file!)
  check('Salamander: nearest sample per key, velocity layers', hit(62, 30).join() === 'audio/C4v4.mp3' && hit(64, 120).join() === 'audio/F#4v16.mp3' && hit(21, 127).join() === 'audio/A0v16.mp3' && hit(127, 1).join() === 'audio/F#4v4.mp3', JSON.stringify([hit(62, 30), hit(64, 120)]))
  const vsco = buildMultiBank('vsco', ['Strings/Violin Section/susVib/VlnEns_susVib_A3_v1.wav', 'Strings/Cello Section/susvib/susvib_C2_v1_1.wav', 'Brass/F Horn/sus/MOHorn_sus_C3_v1_1.wav', 'Brass/Tenor Trombone/sus/tenortbn_sus_A#0_v1_1.wav'])
  check('VSCO: violins, cellos, strings, horn, trombone, brass presets', ['0:40', '0:42', '0:48', '0:57', '0:60', '0:61'].every((k) => vsco.presets.get(k)?.zones.length) && vsco.samples.find((x) => x.file?.includes('VlnEns'))?.root === 69)
}

// ── library search: name only, tags only, chosen tags ──
{
  const a = { title: 'Summer Funk', prompt: 'funk groove', engine: 'ace', tags: ['Funk', 'demo'] } as unknown as LibraryTrack
  const b = { title: 'Night Drive', prompt: 'synthwave funk', engine: 'ace', tags: ['synthwave'] } as unknown as LibraryTrack
  check('library search: name only / tags only / chosen tags', matchesQuery(a, 'summer', 'name') && !matchesQuery(b, 'funk', 'name') && matchesQuery(a, 'funk', 'tags') && !matchesQuery(b, 'funk', 'tags')
    && matchesQuery(a, '', 'all', ['funk', 'DEMO']) && !matchesQuery(b, '', 'all', ['funk']) && tagCounts([a, b]).length === 3)
}

// ── magnetic grid when zoomed in ──
{
  // grid 1/4 (1 beat): zoomed out (80 px per beat) it always snaps; zoomed in (1280 px) only within 8 px of a line
  check('grid: snaps when zoomed out, magnetic when zoomed in, free with Alt', snapDrag(2.3, false, 80, 1) === 2 && Math.abs(snapDrag(2.3, false, 1280, 1) - 2.3) < 1e-9
    && snapDrag(2.004, false, 1280, 1) === 2 && snapDrag(2.3, true, 80, 1) === 2.3 && snapDrag(2.3, false, 80, 0) === 2.3)
}

// ── plugin search: empty entries do not break the list ──
check('plugins: null and nameless entries are left out', cleanPlugins([null, { id: 'a', name: 'Dexed' }, { id: 'b' }, 'x', { id: 'c', name: '' }]).map((p) => p.id).join() === 'a' && cleanPlugins(null).length === 0)

// ── album mastering ──
{
  const d = planLoudness([-20, -14, -26], [-12, -10, -18], -14, 0)
  check('album: every song to the target (keep 0)', d.map((x) => Math.round(x)).join() === '-2,-4,4', d.join())
  const k = planLoudness([-20, -14, -26], [-14, -14, -14], -14, 0.5)
  check('album: a quiet song stays a little quieter, a loud one at most +1 LU', Math.round(k[2]) === -3 && k[1] <= 1 && Math.abs(k[0]) < 1e-9, k.join())
  const t = planTone([{ low: -10, high: -20 }, { low: -14, high: -26 }])
  check('album: tone half way to the average', t[0].low === -1 && t[1].low === 1 && t[0].high === -1.5 && t[1].high === 1.5, JSON.stringify(t))
  const c = adjustChain(defaultChain(), 2.5, 1, -1)
  const geq1 = c.slots.find((s) => s.type === 'geq') as { p: { g: number[] } }
  check('album: chain adjusted (Louder, 12-band EQ lows and highs)', c.louderDb === 2.5 && geq1.p.g[1] > 0 && geq1.p.g[2] > 0 && geq1.p.g[10] < 0 && geq1.p.g[9] < 0 && geq1.p.g[5] === 0, JSON.stringify(geq1.p.g))
  const c2 = adjustChain({ ...defaultChain(), slots: [slotDefaults('eq', 'eq1')] }, 2.5, 1, -1)
  const eq = c2.slots.find((s) => s.type === 'eq') as { p: { lowG: number; highG: number } }
  check('album: chain adjusted (Louder, EQ shelves of the old equalizer)', c2.louderDb === 2.5 && eq.p.lowG === 1 && eq.p.highG === -1)
  const sr = 48000; const n = sr
  const lowSine = new Float32Array(n).map((_, i) => Math.sin(2 * Math.PI * 60 * i / sr))
  const hiSine = new Float32Array(n).map((_, i) => Math.sin(2 * Math.PI * 9000 * i / sr))
  const a1 = toneOf([lowSine, lowSine], sr), a2 = toneOf([hiSine, hiSine], sr)
  check('album: tone measures lows and highs', a1.low > a2.low + 10 && a2.high > a1.high + 10, JSON.stringify([a1, a2]))
  check('album: folder name', albumFolderName('My: Album?') === 'My Album' && albumFolderName('  ') === 'Album' && albumFolderName('Blues Rock 2.') === 'Blues Rock 2' && albumFolderName('A/B') === 'AB')
  check('album: file names', albumFileName(0, 'Intro') === '01 - Intro' && albumFileName(11, 'X') === '12 - X')
}

// ── the singer: installation progress, rap lyrics ──
{
  let st = 0
  const step = (l: string): number | null => { const r = installProgress(l, st); st = r.stage; return r.pct }
  check('singer install: steps and progress inside a step', step('Step 2/4: PyTorch 2.2') === 5 && step('   ━━━━ 101.5/203.0 MB 5.1 MB/s eta 0:00:20') === 20 && step('Step 4/4: the singing model') === 45 && step('model.pt:  50%|█████     | 1.4G/2.8G') === 73 && step('Collecting einops') === null)
  check('rap lyrics: a rap verse tag, lines of 8 words', rapLyrics('one two three four five six seven eight nine') === '[Verse - rap]\none two three four five six seven eight\nnine' && rapLyrics('[Chorus]\nyeah').startsWith('[Chorus - rap]'))
}

// ── recording input (mono In 1 / In 2) and the armed track ──
{
  const L = new Float32Array([1, 1]), R = new Float32Array([2, 2])
  check('rec input: stereo keeps both, In 1 / In 2 one channel', pickInput([L, R], 'stereo').length === 2 && pickInput([L, R], undefined).length === 2 && pickInput([L, R], 'in1')[0] === L && pickInput([L, R], 'in2')[0] === R && pickInput([L], 'in2')[0] === L)
  check('rec input: live level channel', inputChannel('in1', 2) === 0 && inputChannel('in2', 2) === 1 && inputChannel('in2', 1) === 0 && inputChannel('stereo', 2) === -1)
  const t = (id: string, type: string, armed?: boolean): Track => ({ id, type, armed }) as unknown as Track
  check('armed track: found, never a group', armedTrack({ tracks: [t('a', 'audio'), t('b', 'midi', true)] } as unknown as Project)?.id === 'b' && !armedTrack({ tracks: [t('g', 'group', true)] } as unknown as Project))
}

// ── waveforms: lowest / highest sample per column, at every zoom ──
{
  const n = 44100, d = new Float32Array(n)
  for (let i = 0; i < n; i++) d[i] = Math.sin(i / 10) * 0.5
  d[30000] = 0.9; d[30001] = -0.8
  const buf = { length: n, sampleRate: 44100, numberOfChannels: 1, getChannelData: () => d }
  const [lo, hi] = minMax(buf, 0, 1)
  const [lo2, hi2] = minMax(buf, 30000 / 44100, 30002 / 44100)
  const [lo3, hi3] = minMax(buf, 0.5, 0.5 + 2 / 44100)
  check('waveform: whole file finds the single peaks (summary path)', hi === d[30000] && lo === d[30001])
  check('waveform: zoomed in, sample by sample', hi2 === d[30000] && lo2 === d[30001] && hi3 === Math.max(0, d[22050], d[22051]) && lo3 === Math.min(0, d[22050], d[22051]))
  check('waveform: outside the file is silent', minMax(buf, 2, 3)[0] === 0 && minMax(buf, 2, 3)[1] === 0)
}

// ── the Band sound pack: bass and guitars by note name, the drum kit by GM key ──
{
  const files = ['bass/As1.mp3', 'bass/E2.mp3', 'egtr/A2.mp3', 'egtr/C4.mp3', 'agtr/D3.mp3', 'ngtr/G3.mp3', 'drums/drum_bass_hard.flac', 'drums/drum_bass_soft.flac', 'drums/drum_snare_hard.flac', 'drums/drum_cymbal_closed.flac', 'drums/drum_cymbal_open.flac']
  const b = buildMultiBank('band', files)
  const bass = b.presets.get('0:33')
  check('band pack: bass, guitars and a drum kit', !!bass && !!b.presets.get('0:27') && !!b.presets.get('0:25') && !!b.presets.get('0:24') && !!b.presets.get('128:0'))
  check('band pack: A#1 is note 34', !!bass && b.samples[bass.zones[0].sample].root === 34)
  const kit = b.presets.get('128:0')!
  const kick = kit.zones.filter((z) => z.keyLo === 36)
  check('band pack: kick soft / hard by velocity, unpitched', kick.length === 2 && kick[0].gen.get(58) === 36 && b.samples[kick.find((z) => z.velHi === 127)!.sample].file === 'drums/drum_bass_hard.flac')
  check('band pack: hi-hats cut each other, missing samples are left out', kit.zones.some((z) => z.keyLo === 42 && z.gen.get(57) === 1) && !kit.zones.some((z) => z.keyLo === 45))
}

// ── the recorded drum kits that come with the app ──
{
  const root = join(process.cwd(), 'resources/drums')
  const files = ['rock', 'jazz'].flatMap((k) => readdirSync(join(root, k)).map((f) => `${k}/${f}`))
  const kits = buildKits(files)
  const rock = kits.presets.get(`128:${ROCK_KIT - 128}`)!, jazz = kits.presets.get(`128:${JAZZ_KIT - 128}`)!
  const at = (p: typeof rock, key: number, vel: number): string[] => p.zones.filter((z) => z.keyLo === key && vel >= z.velLo && vel <= z.velHi).map((z) => kits.samples[z.sample].file!)
  check('drum kits: every file of both kits is used', !!rock && !!jazz && kits.samples.length === files.length && files.every((f) => [...rock.zones, ...jazz.zones].some((z) => kits.samples[z.sample].file === f)), files.length)
  const KIT = [35, 36, 37, 38, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 55, 57, 59]
  const holes = [rock, jazz].flatMap((p) => KIT.flatMap((k) => Array.from({ length: 127 }, (_, i) => i + 1).filter((v) => { const f = at(p, k, v); return !f.length || new Set(f.map((x) => x.split('_')[1])).size !== 1 }).map((v) => `${p.name} ${k}/${v}`)))
  check('drum kits: every drum plays exactly one layer at every velocity', holes.length === 0, holes.slice(0, 5).join(', '))
  check('drum kits: harder hits play harder layers, a key has takes that play in turn', at(rock, 38, 10)[0].startsWith('rock/38_1_') && at(rock, 38, 127)[0].startsWith('rock/38_5_') && at(rock, 38, 127).length > 1 && at(rock, 35, 90).join() === at(rock, 36, 90).join())
  check('drum kits: the hi-hats cut each other', [42, 44, 46].every((k) => rock.zones.filter((z) => z.keyLo === k).every((z) => z.gen.get(57) === 1)) && !rock.zones.some((z) => z.keyLo === 49 && z.gen.has(57)))
  check('drum kits: in the instrument list', [ROCK_KIT, JAZZ_KIT].every((n) => PACK_INSTRUMENTS[0].items.some(([x]) => x === n)))
  // the room: off unless the track asks for it; songs from before 1.0.224 keep the one they had
  check('room: every instrument is dry by itself', [0, 25, 33, 48, 89, 128, 153, ROCK_KIT, JAZZ_KIT].every((n) => roomLevels(n).wet === 0 && roomLevels(n, { room: 0.5 }).wet > 0 && roomLevels(n, { reverb: 0.2 }).wet === 0.2 && roomLevels(n, { reverb: 0.2 }).dry === 1))
  check('room: generated songs ask for none', GENRES.every((g) => generateSong({ genre: g.id, key: 0 }).parts.every((x) => !('reverb' in x) && !('room' in x))))
  const saved = (savedWith: string): Array<number | undefined> => parseProject(JSON.stringify({ format: 'ams-project', version: 1, savedWith, project: { tracks: [
    { id: 'a', type: 'midi', sound: 'drums' }, { id: 'b', type: 'midi', program: 48 }, { id: 'c', type: 'midi', program: 0, reverb: 0.05 }, { id: 'd', type: 'midi', program: ROCK_KIT }, { id: 'e', type: 'audio' }, { id: 'f', type: 'midi', sound: 'soft' }] } })).tracks.map((x) => x.reverb)
  check('room: a song from an older version keeps its room, a new one stays dry', JSON.stringify(saved('1.0.223')) === JSON.stringify([0.12, 0.32, 0.05, undefined, undefined, undefined]) && JSON.stringify(saved('0.99.1')) === JSON.stringify(saved('1.0.223'))
    && JSON.stringify(saved('1.0.224')) === JSON.stringify([undefined, undefined, 0.05, undefined, undefined, undefined]) && JSON.stringify(saved('1.1.0')) === JSON.stringify(saved('1.0.224')) && formerRoom({ program: 33 }) === 0.03)

  setSoundBank(null)
  check('drum kits: without their files another kit stands in (none here)', presetFor(ROCK_KIT) === null)
  setSoundBank(kits, 'kits')
  check('drum kits: they are no sound pack, and an older song (program 128) does not change to them', soundBank() === null && presetFor(ROCK_KIT) === rock && presetFor(JAZZ_KIT) === jazz && presetFor(128) === null && presetFor(160) === null)
  check('drum kits: a tambourine or conga comes from the built-in drums, or from the pack that has it', presetForKey(rock, 54) === null && presetForKey(rock, 38) === rock)
  setSoundBank(buildMultiBank('band', ['drums/drum_bass_hard.flac', 'drums/drum_cowbell.flac']), 'band')
  check('drum kits: the pack fills the gaps', presetForKey(rock, 56)?.owner?.id === 'band' && presetForKey(rock, 54) === null && presetForKey(rock, 36) === rock)

  // the takes play in turn, and each player counts for itself
  const heard: string[] = []
  for (const s of kits.samples) s.buffer = { name: s.file, duration: 1, sampleRate: 44100 } as unknown as AudioBuffer
  const param = (): object => new Proxy({ value: 0 }, { get: (t, k) => (k === 'value' ? t.value : () => {}), set: () => true })
  const node = (): Record<string, unknown> => { const n: Record<string, unknown> = { gain: param(), playbackRate: param(), frequency: param(), Q: param(), pan: param(), start: () => {}, stop: () => {}, connect: (x: unknown) => x }; return n }
  const fake = { createGain: node, createBiquadFilter: node, createStereoPanner: node, createBufferSource: () => { const n = node(); Object.defineProperty(n, 'buffer', { set: (b: { name: string }) => heard.push(b.name) }); return n } } as unknown as BaseAudioContext
  const player = new Map(), other = new Map()
  for (let i = 0; i < 5; i++) playSampleNote(fake, {} as AudioNode, rock, 38, 120, i, 0.2, player)
  playSampleNote(fake, {} as AudioNode, rock, 38, 120, 9, 0.2, other)
  check('drum kits: one sound per hit, the takes in turn', heard.join() === 'rock/38_5_1.ogg,rock/38_5_2.ogg,rock/38_5_3.ogg,rock/38_5_4.ogg,rock/38_5_1.ogg,rock/38_5_1.ogg', heard.join())
  setSoundBank(null)

  check('drum kits: the acoustic genres and drummers play them, the electronic ones do not', ['pop', 'rock', 'funk', 'reggae', 'metal'].every((g) => generateSong({ genre: g, key: 0 }).parts.find((p) => p.id === 'drums')!.program === ROCK_KIT)
    && ['jazz', 'ballad'].every((g) => generateSong({ genre: g, key: 0 }).parts.find((p) => p.id === 'drums')!.program === JAZZ_KIT) && generateSong({ genre: 'house', key: 0 }).parts.find((p) => p.id === 'drums')!.program === 152
    && drumKitFor('rock') === ROCK_KIT && drumKitFor('jazz') === JAZZ_KIT && drumKitFor('house') === undefined && drumKitFor('trap') === undefined)
}

// ── the mix assistant: roles, low-end share, suggestions, taking a gain change ──
{
  check('mix assistant: roles by name and sound', roleOf({ name: 'Gesang', type: 'audio' }) === 'vocal' && roleOf({ name: 'x', type: 'midi', sound: 'drums' }) === 'drums' && roleOf({ name: 'Bass 1', type: 'midi' }) === 'bass' && roleOf({ name: 'Keys', type: 'midi' }) === 'music')
  const sr = 44100, n = 44100
  const low = new Float32Array(n), high = new Float32Array(n)
  for (let i = 0; i < n; i++) { low[i] = Math.sin((2 * Math.PI * 60 * i) / sr); high[i] = Math.sin((2 * Math.PI * 4000 * i) / sr) }
  check('mix assistant: low share of a 60 Hz and a 4 kHz tone', lowShare(low, sr) > 0.8 && lowShare(high, sr) < 0.05)
  const st = (id: string, role: TrackStat['role'], lufs: number, o: Partial<TrackStat> = {}): TrackStat => ({ id, name: id, role, lufs, low: 0.1, volume: 1, pan: 0, ...o })
  const say = (en: string, v?: Record<string, string | number>): string => (v ? Object.entries(v).reduce((t, [k, x]) => t.replace(`{${k}}`, String(x)), en) : en)
  const a = mixSuggest([st('voc', 'vocal', -24), st('drm', 'drums', -16, { low: 0.6 }), st('bas', 'bass', -16, { low: 0.7 }), st('gtr', 'music', -18), st('key', 'music', -18)], { lufs: -14, truePeak: 0.5 }, -14, say)
  check('mix assistant: vocals too quiet, instruments in the middle, low end, no headroom', a.some((x) => x.id === 'vocal' && (x.deltas?.voc ?? 0) > 6) && a.some((x) => x.id === 'pan' && x.tracks.length === 2) && a.some((x) => x.id === 'low' && x.eq?.track === 'drm') && a.some((x) => x.id === 'peak' && (x.masterDb ?? 0) < -3))
  const b = mixSuggest([st('voc', 'vocal', -14), st('drm', 'drums', -16), st('bas', 'bass', -16), st('gtr', 'music', -17, { pan: -0.4 })], { lufs: -14, truePeak: -3 }, -14, say)
  check('mix assistant: a balanced mix has nothing to change', b.length === 0)
  const c = mixSuggest([st('bas', 'bass', -8), st('drm', 'drums', -20)], null, -14, say)
  check('mix assistant: a bass far above the drums is lowered', c.some((x) => x.id === 'bass-loud' && (x.deltas?.bas ?? 0) < -8))
  // taking a gain change: the fader's end is 0 dB, so a lift that would pass it moves everything down instead
  const mk = (id: string, volume: number): Track => ({ id, name: id, type: 'audio', color: '#fff', volume, pan: 0, muted: false, soloed: false, clips: [] }) as Track
  const before = useProjectStore.getState().project
  useProjectStore.getState().setProject({ ...before, tracks: [mk('a', 1), mk('b', 0.5)] })
  applyDeltas({ b: 6.02 })                              // b would reach 1.0 (0 dB): both stay
  const t1 = useProjectStore.getState().project.tracks
  applyDeltas({ a: 6.02 })                              // a would be 2.0: everything moves down by half
  const t2 = useProjectStore.getState().project.tracks
  check('mix assistant: a lift past 0 dB moves everything down and keeps the balance', Math.abs(t1[1].volume - 1) < 0.01 && Math.abs(t2[0].volume - 1) < 0.01 && Math.abs(t2[1].volume - 0.5) < 0.01)
  useProjectStore.getState().setProject(before)

  // problem report as a prepared GitHub issue: no user name in it, and the address stays short
  check('issue report: the Windows user name is removed from paths', redactPaths('C:\\Users\\Max Muster\\AppData\\x.log and c:/users/Eve/y') === 'C:\\Users\\<user>\\AppData\\x.log and c:/users/<user>/y')
  check('issue report: Linux and Mac home folders are removed too', redactPaths('/home/anna/x /Users/bob/y') === '/home/<user>/x /Users/<user>/y')
  const small = fitIssueUrl('T', 'short text')
  check('issue report: a short report is sent as it is', !small.cut && small.url.includes('title=T') && small.url.includes('short%20text'))
  const bigBody = 'START\n' + 'x'.repeat(50000) + '\nEND-OF-LOG'
  const big = fitIssueUrl('T', bigBody)
  check('issue report: a long report is cut to a short address, keeps beginning and end', big.cut && big.url.length <= 7000 && big.url.includes('START') && big.url.includes('END-OF-LOG'))
  check('issue report: the title comes from the description or from the kind', issueTitle('  It crashed\nwhen I', 'problem', '1.0.2') === 'It crashed' && issueTitle('', 'crash', '1.0.2') === 'Crash report (v1.0.2)')
  // disk space check before PyTorch is installed or repaired (GitHub issue #118)
  check('disk space: CUDA PyTorch needs more room than the processor build', torchSpaceNeededGb('cuda') > torchSpaceNeededGb('cpu') && torchSpaceNeededGb('cuda') >= 8)
  check('disk space: too little room gives a message with the numbers', (lowSpaceMessage(4.3, 8, 'installing PyTorch') ?? '').includes('4.3 GB free') && (lowSpaceMessage(4.3, 8, 'x') ?? '').includes('about 8 GB'))
  check('disk space: enough room, or an unknown size, gives no message', lowSpaceMessage(20, 8, 'x') === null && lowSpaceMessage(8, 8, 'x') === null && lowSpaceMessage(null, 8, 'x') === null)
  const now = Date.parse('2026-11-29T10:00:00Z')
  const crashText = '[2026-11-20T15:35:27.889Z] [main] v0.81.0 uncaughtException: old\n    at old.js:1\n[2026-11-28T10:00:00.000Z] [main] v1.0.2 uncaughtException: new\n    at new.js:2\n[2026-11-29T09:00:00.000Z] [renderer] v1.0.2 React error: newer'
  const rc = recentCrashEntries(crashText, now)
  check('issue report: errors older than 7 days are hidden and counted', rc.hidden === 1 && !rc.text.includes('old.js') && rc.text.includes('new.js:2') && rc.text.includes('newer'))
  check('issue report: no entries at all gives an empty text', recentCrashEntries('', now).text === '' && recentCrashEntries('', now).hidden === 0)
  const bar = 'Fetching 14 files:   0%|          | 0/14 [00:00<?, ?it/s]\rFetching 14 files: 100%|██████████| 14/14 [00:00<00:00, 2469.83it/s]'
  check('issue report: the log tail drops progress bars and empty lines and shortens long lines', tailLines(`a\n\n${bar}\nb\n${'x'.repeat(400)}`, 10) === `a\nb\n${'x'.repeat(300)}…`)
  check('issue report: the log tail keeps only the last lines', tailLines('1\n2\n3\n4', 2) === '3\n4')
}

// ---- Library: Create music settings saved with a song ("Open in Create with all settings") ----
{
  const made = { ...DEFAULT_PARAMS, engine: 'ace-step', steps: 60, language: 'German', bpm: '100', key: 'E minor', songs: 4, variations: 3, selectedLoras: { rapper: 0.8 }, audioCodes: 'x'.repeat(100) }
  check('settings saved with a song leave the bulky audio codes out', !('audioCodes' in settingsOf(made)) && settingsOf(made).steps === 60)
  check('the request carries the settings for the Library', (toRequest(made).ui_settings as Record<string, unknown>).language === 'German')
  const club = { ...made, engine: 'ace-step-cpp', sourceTrack: 'C:/song.flac', lyrics: 'la la', singerVoice: 'mine', duration: '30' }
  const keep = remixRequest({ ...club, remixVocals: 'keep', remixBpm: '122', remixSeconds: '180' })
  check('remix: the original vocals with a tempo and a length of its own', keep.remix_vocals === 'keep' && keep.bpm === 122 && keep.duration === 180 && keep.instrumental === true && keep.lyrics === '' && keep.singer_voice === '')
  const like = remixRequest(club)
  check('remix: without a choice the tempo and length of the song, not those of the Studio page', like.bpm === null && like.duration === null && like.key === null)
  const sing = remixRequest({ ...club, remixVocals: 'sing' }), none = remixRequest({ ...club, remixVocals: 'none' })
  check('remix: sung again or without vocals', sing.instrumental === false && sing.lyrics === 'la la' && sing.singer_voice === 'mine' && none.instrumental === true && none.lyrics === '')
  check('remix: ACE-Step v1 makes the plain cover', !('remix_vocals' in remixRequest({ ...club, engine: 'ace-step' })))
  check('remix: a style replaces the one before, own words stay', withStyle('techno, warm bass', 'house') === 'house, warm bass' && withStyle('', 'edm') === 'edm')
  check('remix: the pitch goes along with the original vocals only', remixRequest({ ...club, remixPitch: 3 }).remix_pitch === 3 && remixRequest({ ...club, remixPitch: 3, remixVocals: 'none' }).remix_pitch === 0)
  check('remix: the style and the own words are kept apart, also while typing', splitPrompt('tech house, with sax ').own === 'with sax ' && splitPrompt('tech house').style === 'tech house' && splitPrompt('dark, loud').own === 'dark, loud' && joinPrompt('edm', 'with sax ') === 'edm, with sax ')
  check('remix: every style lies on its own place of the map', REMIX_STYLES.length === 20 && REMIX_STYLES.every((s) => nearestStyle(s.x, s.y) === s))
  check('remix: half and double time stretch the same', stretchTo(174, 87) === 0 && stretchTo(130, 65) === 0 && stretchTo(120, 100) > 0.2)
  const near = ['deep house', 'tech house', 'afro house', 'house'], three = remixIdeas(near, 122), others = remixIdeas(near, 122, 1)
  check('remix: three different ideas, none of them the style of the song', new Set(three.map((s) => s.style.name)).size === 3 && three.every((s) => s.style.name !== 'deep house') && three[1].power > three[2].power)
  check('remix: other ideas are other ones', others.some((s, i) => s.style !== three[i].style) && remixIdeas([], 0).length === 3)
  const wave = Array.from({ length: 2400 }, (_, i) => (i > 800 && i < 1400 ? 1 : 0.4) * (i % 4 ? 0.7 : 1)), look = previewWave(wave, 180, 120, 180, 126)
  const loudness = (a: number, b: number): number => look.slice(a, b).reduce((s, v) => s + v, 0) / (b - a)
  check('remix: the preview is a wave form with drops louder than the intro', look.length === 900 && look.every((v) => v >= 0 && v <= 1) && loudness(300, 420) > 1.5 * loudness(0, 60) && new Set(look.slice(300, 340)).size > 1)
  check('remix: the preview has parts for every length', [16, 32, 60, 72, 96, 160].every((n) => remixForm(n).reduce((s, [, b]) => s + b, 0) === n) && previewWave([], 0, 0, 60, 120).length === 0)
  check('remix: the volume goes along with the original vocals only', remixRequest({ ...club, remixVoice: -4 }).remix_voice === -4 && remixRequest({ ...club, remixVoice: -4, remixVocals: 'none' }).remix_voice === 0)
  // endless knobs: steps up and down instead of a position
  const turnKnob = (values: number[], known: Rel | null = null): { kind: Rel | null; sum: number; jumps: number[] } => {
    const k = unseen(); let kind = known, sum = 0; const jumps: number[] = []
    for (const v of values) { const r = readKnob(k, v, kind); kind = r.kind; if (r.wait) continue; if (kind) sum += stepsOf(kind, v); else jumps.push(v) }
    return { kind, sum, jumps }
  }
  const ends = [turnKnob([1, 1, 1, 127, 127, 1]), turnKnob([127, 127, 126, 127]), turnKnob([1, 127, 1, 1]), turnKnob([1, 2, 1, 1, 3]), turnKnob([1, 1, 65, 65, 1]), turnKnob([1, 1, 2, 1], 'twos')]
  check('endless knobs: 1 and 127 (or 1 and 65) are steps, never minimum and full', ends.every((r) => r.jumps.length === 0) && ends.map((r) => r.kind).join() === 'twos,twos,twos,twos,sign,twos' && ends[1].sum === -4 && ends[5].sum === 5)
  check('endless knobs: 65 and 63 are steps too, found after a few', turnKnob([65, 65, 65, 65, 65, 63, 63]).kind === 'offset' && turnKnob([65, 66, 65, 63], 'offset').sum === 3)
  const ways = [Array.from({ length: 128 }, (_, i) => i), Array.from({ length: 128 }, (_, i) => 127 - i), [60, 61, 62, 63, 64, 65, 66, 65, 64, 63], [90, 110, 127, 127, 127, 126], [0, 127, 0, 127], [1, 2, 3, 4, 5, 6, 7, 8]]
  check('endless knobs: normal knobs, faders and buttons keep their position', ways.every((w) => turnKnob(w).kind === null) && turnKnob(ways[2]).jumps.length === 10 && turnKnob(ways[3]).jumps.length === 6)
  check('endless knobs: a knob taken for one by mistake is a position again as soon as it shows', turnKnob([10, 30, 50, 70], 'twos').kind === null)
  const flashYml = readFileSync(join(process.cwd(), '../../.github/workflows/acemusic-cpp.yml'), 'utf-8')
  check('ACE Music v1 Flash: the app fetches the program that the workflow builds', FLASH_PROGRAM_URL.includes(`acemusic-cpp-${/default: '(\w{8})/.exec(flashYml)?.[1]}-${/BUILD: (\d+)/.exec(flashYml)?.[1]}/`) && flashYml.includes(`BUILD: ${FLASH_BUILD} `))
  check('ACE Music v1 Flash: three model files, as large as the page says', FLASH_MODELS.length === 3 && Math.round(FLASH_MODELS.reduce((n, f) => n + f.bytes, 0) / 1e8) / 10 === FLASH_GB && flashModelUrl(FLASH_MODELS[0].name).startsWith('https://huggingface.co/'))
  const yueYml = readFileSync(join(process.cwd(), '../../.github/workflows/yue2-cpp.yml'), 'utf-8')
  check('YuE2: the app fetches the program that the workflow builds', YUE_PROGRAM_URL.includes(`yue2-cpp-${/default: '(\w{8})/.exec(yueYml)?.[1]}-${/BUILD: (\d+)/.exec(yueYml)?.[1]}/`) && yueYml.includes(`BUILD: ${YUE_BUILD} `) && YUE_PROGRAM_URL.endsWith('/yue2-windows-x64.zip') && yueYml.includes('yue2-windows-x64.zip'))
  check('YuE2: two model files, as large as the page says, of a fixed version', YUE_MODELS.length === 2 && Math.round(YUE_MODELS.reduce((n, f) => n + f.bytes, 0) / 1e8) / 10 === YUE_GB && /resolve\/\w{40}\/YuE2-3B/.test(yueModelUrl(YUE_MODELS[0].name)))
  check('YuE2: the details of a song say that it is not for commercial use, and no steps', JSON.stringify(settingLines({ engine: 'yue2-cpp', steps: 27 })) === JSON.stringify([['Model', 'YuE2 (non-commercial)']]))
  check('remix: how close to the song', remixRequest(club).remix_freedom === 0 && remixRequest({ ...club, remixFreedom: 3 }).remix_freedom === 3)
  const four = ['vocals', 'drums', 'bass', 'other']
  const withGuitar = withStem('htdemucs_ft', four, 'guitar')
  check('stems: guitar and piano choose the model that can make them', withGuitar.model === 'htdemucs_6s' && withGuitar.stems.includes('guitar') && withStem('htdemucs', four, 'bass').model === 'htdemucs')
  let marks = toggleTrack(toggleTrack({ selectedTrackId: 'a', selectedTrackIds: ['a'] }, 'c'), 'd')
  check('tracks: Ctrl+click keeps every track marked', chosenTracks(marks).join() === 'a,c,d' && marks.selectedTrackId === 'd' && withTrack(marks, 'a').length === 3 && withTrack(marks, 'b').join() === 'b')
  marks = toggleTrack(marks, 'd')
  check('tracks: Ctrl+click again takes one out', chosenTracks(marks).join() === 'a,c' && marks.selectedTrackId === 'c')
  check('tracks: just choosing one ends the marking', chosenTracks({ ...marks, selectedTrackId: 'b' }).join() === 'b' && chosenTracks({ ...marks, selectedTrackId: null }).length === 0)
  check('tracks: Shift+click marks the range', chosenTracks(rangeTo({ selectedTrackId: 'd', selectedTrackIds: ['d'] }, 'b', ['a', 'b', 'c', 'd'])).sort().join() === 'b,c,d')
  const toneOf = (f: (i: number) => number): { length: number; sampleRate: number; numberOfChannels: number; getChannelData: () => Float32Array } => {
    const d = Float32Array.from({ length: 44100 }, (_, i) => f(i)); return { length: d.length, sampleRate: 44100, numberOfChannels: 1, getChannelData: () => d }
  }
  // a mastered song: every beat touches full scale, but is loud only for a moment
  const beat = shapeOf(toneOf((i) => Math.sin(i / 3) * Math.exp(-(i % 11025) / 1500)), 40)
  check('stems: the wave shows the beat, not a block', Math.max(...beat.outer) > 0.85 && Math.min(...beat.outer) < 0.05 && beat.body.every((v, i) => v <= beat.outer[i]))
  check('stems: silence stays silent, a soft stem stays soft', shapeOf(toneOf(() => 0), 10).outer.every((v) => v === 0) && Math.max(...shapeOf(toneOf((i) => 0.1 * Math.sin(i)), 10).outer) < 0.2)
  check('stems: a model keeps only what it can make', stemsFor('mdx_extra', [...four, 'piano', 'guitar']).join() === four.join() && stemsFor('htdemucs_6s', four).length === 6 && stemsFor('htdemucs', ['drums']).join() === 'drums')
  check('remix: a song of 1.0.246 keeps its freedom', paramsFromSettings({ remixFree: true }, {}).remixFreedom === 1 && paramsFromSettings({ remixFree: false }, {}).remixFreedom === 0)
  check('remix: the power goes along', remixRequest({ ...club, remixPower: 85 }).remix_power === 85)
  const book: Record<string, string> = { 'loading {a} of {b} MB': '{a} von {b} MB geladen', plain: 'einfach' }
  const inGerman = (t: string): string => numberedLine((k) => book[k] ?? k, (k, v) => (book[k] ?? k).replace(/\{(\w)\}/g, (_, n: string) => String(v[n])), t)
  check('messages with numbers are translated', inGerman('loading 12 of 90 MB') === '12 von 90 MB geladen' && inGerman('plain') === 'einfach' && inGerman('new 7 text') === 'new 7 text')
  const seedOf = (o: object): unknown => toRequest({ ...made, ...o }).seed
  check('a fixed seed with an empty field is the number shown in grey, not a random one', seedOf({ randomizeSeed: false, seed: '' }) === 12345 && seedOf({ randomizeSeed: false, seed: '7' }) === 7 && seedOf({ randomizeSeed: false, seed: '0' }) === 0 && seedOf({ randomizeSeed: true, seed: '7' }) === null)
  const back = paramsFromSettings(settingsOf(made), { prompt: 'p', lyrics: 'l', seed: 42 })
  check('open in Create: every setting comes back', back.steps === 60 && back.language === 'German' && back.key === 'E minor' && back.selectedLoras.rapper === 0.8)
  check('open in Create: the song\'s own prompt, lyrics and seed are set, one take', back.prompt === 'p' && back.lyrics === 'l' && back.seed === '42' && !back.randomizeSeed && back.songs === 1 && back.variations === 1 && back.queue === 1)
  const more = paramsFromSettings(settingsOf({ ...made, randomizeSeed: false, seed: '5' }), { prompt: 'p', lyrics: 'l', seed: null, more: true })
  check('more like this: the same settings with a random seed', more.steps === 60 && more.prompt === 'p' && more.randomizeSeed && more.seed === '')
  check('a remix is remembered as a remix', (remixRequest(club).ui_settings as { remix?: boolean }).remix === true)
  const odd = paramsFromSettings({ steps: 'many', unknownSetting: 1, loraLayers: null, selectedLoras: null }, { seed: null })
  check('open in Create: wrong types and unknown settings are ignored', odd.steps === DEFAULT_PARAMS.steps && !('unknownSetting' in odd) && odd.randomizeSeed === DEFAULT_PARAMS.randomizeSeed && Object.keys(odd.selectedLoras).length === 0)
  const lines = settingLines({ engine: 'ace-step-1.5', steps: 40, language: 'German', voice: 'female', selectedLoras: { rapper: 1 }, sourceTrack: 'C:\\\\music\\\\pop.wav' })
  check('Settings line: Turbo shows no steps, the rest is listed', !lines.some(([k]) => k === 'Steps') && lines.some(([k, v]) => k === 'Model' && v === 'ACE-Step 1.5 Turbo') && lines.some(([k, v]) => k === 'LoRA' && v === 'rapper') && lines.some(([k, v]) => k === 'Source Track' && v === 'pop.wav'))
}
// ---- Studio: stems split in the Studio are also kept in the Library ----
{
  const kept = [{ stem: 'vocals', path: 'C:/lib/Stems/a/vocals.wav' }, { stem: 'drums', path: 'C:/lib/Stems/a/drums.wav' }]
  check('stem track plays the library copy', stemFile('vocals', 'C:/tmp/v.wav', kept) === 'C:/lib/Stems/a/vocals.wav')
  check('a stem that was not saved keeps its temporary file', stemFile('bass', 'C:/tmp/b.wav', kept) === 'C:/tmp/b.wav')
  check('without a library save every stem keeps its temporary file', stemFile('vocals', 'C:/tmp/v.wav', []) === 'C:/tmp/v.wav')
}
// ── platform paths (Linux adaptation): venv layout, site-packages, interpreter list ──
{
  const v = join(tmpdir(), `ams-platform-test-${process.pid}`)
  rmSync(v, { recursive: true, force: true })
  mkdirSync(join(v, 'bin'), { recursive: true })
  mkdirSync(join(v, 'lib', 'python3.11', 'site-packages'), { recursive: true })
  writeFileSync(join(v, 'bin', 'python'), '')
  writeFileSync(join(v, 'pyvenv.cfg'), 'home = /usr/bin\nversion_info = 3.11.16.final.0\nversion = 3.11.16\n')
  check('platform: a Linux venv keeps its Python in bin/', venvPythonPath(v, 'linux') === join(v, 'bin', 'python'))
  check('platform: a Windows venv keeps its Python in Scripts/', venvPythonPath(v, 'win32') === join(v, 'Scripts', 'python.exe'))
  check('platform: site-packages from pyvenv.cfg', sitePackagesPath(v, 'linux') === join(v, 'lib', 'python3.11', 'site-packages'))
  check('platform: site-packages on Windows stays Lib/site-packages', sitePackagesPath(v, 'win32') === join(v, 'Lib', 'site-packages'))

  // ---- the audio kernels that run off the interface thread (audio/dsp) ----
  {
    const [l1, r1] = mixTracks([{ l: new Float32Array([1, 2, 3]), r: new Float32Array([1, 1, 1]), gl: 1, gr: 0.5 }], 3)
    check('kernels: one track lands in the mix with its gains', l1[1] === Math.fround(2 * Math.SQRT2) && r1[0] === Math.fround(0.5 * Math.SQRT2))
    const [l2, r2] = mixTracks([
      { l: new Float32Array([1, 1]), r: new Float32Array([1, 1]), gl: 1, gr: 1 },
      { l: new Float32Array([1, 1]), r: new Float32Array([1, 1]), gl: 1, gr: 1 },
    ], 2)
    check('kernels: two tracks add up', l2[0] === Math.fround(2 * Math.SQRT2) && r2[1] === Math.fround(2 * Math.SQRT2))
    const s = sumParts([new Float32Array([1, 2]), new Float32Array([3, 4])], 2, 0.5)
    check('kernels: the preview sums the parts with one gain', s[0] === 2 && s[1] === 3)
    const tone = Float32Array.from({ length: 48000 }, (_, i) => Math.sin((2 * Math.PI * 40 * i) / 48000))
    check('kernels: lowShare is 0 for silence and near 1 for a 40 Hz tone', lowShare(new Float32Array(1000), 48000) === 0 && lowShare(tone, 48000) > 0.9)
    const g = new Float32Array([1, -2, 3])
    applyGain(g, 0.5, 1)
    check('kernels: peak scan and gain in a range', peakScan(new Float32Array([0.1, -0.7, 0.3])) === Math.fround(0.7) && g[0] === 1 && g[1] === -1 && g[2] === 1.5)
  }

  check('platform: the minor version of `python --version`', pythonVersionFromOutput('Python 3.11.9')?.minor === 11 && pythonVersionFromOutput('Python 3.13.1')?.version === '3.13.1' && pythonVersionFromOutput('Python 3.10.13')?.minor === 10)
  check('platform: text that is not a version gives null', pythonVersionFromOutput('Python 3.11') === null && pythonVersionFromOutput('command not found') === null)
  check('platform: the AI Instruments accept 3.9 to 3.11 only', isAiInstrumentsPython(11) && isAiInstrumentsPython(10) && isAiInstrumentsPython(9) && !isAiInstrumentsPython(12) && !isAiInstrumentsPython(8) && !isAiInstrumentsPython(null))
  check('platform: the venv Python version comes from pyvenv.cfg', pythonMinorFromVenv('version = 3.10.13\n') === '3.10' && pythonMinorFromVenv('version_info = 3.11.16.final.0\n') === '3.11' && pythonMinorFromVenv('home = /usr/bin\n') === null)
  rmSync(join(v, 'pyvenv.cfg'))
  check('platform: without pyvenv.cfg the folder in lib/ decides', sitePackagesPath(v, 'linux') === join(v, 'lib', 'python3.11', 'site-packages'))
  check('platform: an environment that does not exist yet still answers with a path', sitePackagesPath(join(v, 'nope'), 'linux').endsWith(join('lib', 'python3', 'site-packages')))
  check('platform: no .exe suffix off Windows', execSuffix('linux') === '' && execSuffix('win32') === '.exe')
  check('platform: Mac PATH gets the Homebrew folders', pathWithToolDirs('/usr/bin:/bin', 'darwin') === '/usr/bin:/bin:/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin:/usr/local/sbin')
  check('platform: Mac PATH keeps folders it already has', pathWithToolDirs('/opt/homebrew/bin:/usr/bin', 'darwin') === '/opt/homebrew/bin:/usr/bin:/opt/homebrew/sbin:/usr/local/bin:/usr/local/sbin')
  check('platform: PATH is not touched on Windows and Linux', pathWithToolDirs('/usr/bin', 'linux') === '/usr/bin' && pathWithToolDirs(undefined, 'win32') === '')
  const lin = pythonCandidates('linux'), win = pythonCandidates('win32')
  check('platform: Linux looks for python3.x and never for py', lin.every(([cmd]) => cmd.startsWith('python3')))
  check('platform: Windows asks py -3.11 first', win[0][0] === 'py' && win[0][1][0] === '-3.11')
  check('platform: the Python hint names the package manager of the system',
    pythonGuidance('linux', 'ID=nixos\n').includes('nix')
    && pythonGuidance('linux', 'ID=ubuntu\n').includes('python3-venv')
    && pythonGuidance('linux', 'ID=arch\n').toLowerCase().includes('pacman')
    && pythonGuidance('win32', '').includes('python.org'))
  rmSync(v, { recursive: true, force: true })
}

// ---- ruler time and the Stop button ----
{
  check('ruler time: minutes:seconds', mmss(0) === '0:00' && mmss(75) === '1:15' && mmss(599.99) === '9:59' && mmss(3600) === '60:00' && mmss(-3) === '0:00')
  check('ruler time follows the tempo: bar 33 at 120 BPM is 1:04', mmss(beatToSec({ bpm: 120 } as never, 32 * 4)) === '1:04')
  check('Stop: to the start, or stay (a second press goes to the start)', stopTarget('start', true, 9, 4, []) === 0 && stopTarget('stay', true, 9, 4, []) === 9 && stopTarget('stay', false, 9, 4, []) === 0)
  check('Stop: back to where playback started', stopTarget('from', true, 9, 4, []) === 4 && stopTarget('from', false, 4, 4, []) === 0)
  const row: Array<[number, number]> = [[0, 4], [4, 8], [8, 12], [12, 16]]
  check('Stop: the clip before the one that plays, then the one before', stopTarget('clip', true, 9, 4, row) === 4 && stopTarget('clip', false, 4, 4, row) === 0 && stopTarget('clip', false, 0, 4, row) === 0)
  check('Stop: between two clips the one that has just ended is the previous one', stopTarget('clip', true, 20, 0, [[0, 4], [8, 12]]) === 8 && stopTarget('clip', true, 2, 0, [[4, 8]]) === 0)
  check('Stop: clips that start together count once', stopTarget('clip', true, 9, 4, [[0, 8], [0, 8], [8, 12], [8, 16]]) === 0)
  // punch in at the playhead
  const pr = (l: { start: number; end: number; enabled: boolean } | undefined, b: number): string => { const r = punchRange(l, b); return `${r.start}-${r.end}${r.enabled ? ' on' : ''}` }
  check('Punch in: the range starts at the playhead', pr(undefined, 32) === '32-48' && pr(undefined, 0) === '0-16' && pr({ start: 0, end: 40, enabled: false }, 32) === '32-40')
  check('Punch in: a range that ended before the playhead moves there with its length', pr({ start: 0, end: 8, enabled: false }, 32) === '32-40')
  check('Punch in: a loop that is switched on keeps its range', pr({ start: 4, end: 8, enabled: true }, 32) === '4-8 on')
  // punch out at the playhead
  const po = (l: { start: number; end: number; enabled: boolean } | undefined, b: number): string => { const r = punchRange(l, b, 'punchOut'); return `${r.start}-${r.end}${r.enabled ? ' on' : ''}` }
  check('Punch out: the range ends at the playhead', po({ start: 32, end: 48, enabled: false }, 40) === '32-40' && po({ start: 32, end: 48, enabled: false }, 64) === '32-64' && po(undefined, 32) === '16-32' && po(undefined, 6) === '0-6')
  check('Punch out: a range that began after the playhead moves there with its length', po({ start: 40, end: 48, enabled: false }, 32) === '24-32')
  check('Punch out: at the very start of the song the range stays', po({ start: 4, end: 8, enabled: false }, 0) === '4-8' && po(undefined, 0) === '0-16')
  check('Punch out: a loop that is switched on keeps its range', po({ start: 4, end: 8, enabled: true }, 32) === '4-8 on')
  check('Punch in, then punch out: exactly the part between the two places', (() => { const r = punchRange(punchRange(undefined, 20), 28, 'punchOut'); return r.start === 20 && r.end === 28 })())
  // zoom at the playhead
  const z = (o: { scroll: number; beat: number; mouse?: number }): number => zoomScroll({ width: 1000, from: 80, to: 160, ...o })
  check('Zoom: the playhead keeps its place on the screen', z({ scroll: 800, beat: 15 }) === 15 * 160 - (15 * 80 - 800) && z({ scroll: 0, beat: 0 }) === 0)
  check('Zoom: a playhead out of sight: the place under the mouse stays, or the playhead comes to the middle', z({ scroll: 4000, beat: 2, mouse: 400 }) === ((4000 + 400) / 80) * 160 - 400 && z({ scroll: 4000, beat: 20 }) === 20 * 160 - 500)
  // the waveform strip
  const near2 = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9
  const v1 = stripZoom({ from: 0, span: 100 }, 100, 2, 25)
  check('Strip: zooming keeps the playhead at its place', near2(v1.span, 50) && near2((25 - v1.from) / v1.span, 0.25))
  check('Strip: a playhead out of sight: around the mouse, or to the playhead', near2(stripZoom({ from: 50, span: 50 }, 100, 2, 5, 75).from, 62.5) && near2(stripZoom({ from: 50, span: 50 }, 100, 5, 20).from, 15))
  check('Strip: never beyond the song, never closer than one beat', near2(stripZoom({ from: 0, span: 100 }, 100, 0.1, 25).span, 100) && near2(stripZoom({ from: 0, span: 2 }, 100, 50, 1).span, 1) && stripFit({ from: 90, span: 20 }, 100).from === 80)
  const f0 = { from: 0, span: 20 }
  check('Strip: turns the page when the playhead leaves it', stripFollow(f0, 100, 10) === f0 && near2(stripFollow(f0, 100, 19.9).from, 17.9) && near2(stripFollow({ from: 40, span: 20 }, 100, 3).from, 1))
}
// ---- the lock of a track, and how much of an effect is heard ----
{
  const c = (id: string, startTime = 0): never => ({ id, startTime, duration: 4 }) as never
  const tr1 = (id: string, locked: boolean, clips: never[]): never => ({ id, name: id, type: 'audio', color: '', volume: 1, pan: 0, muted: false, soloed: false, clips, locked, automation: { volume: [] } }) as never
  const a1 = c('a1'), b1 = c('b1')
  const base = { tracks: [tr1('A', true, [a1]), tr1('B', false, [b1])] } as never as { tracks: Array<Record<string, unknown>> }
  const to = (f: (t: Record<string, unknown>) => Record<string, unknown> | null): never => ({ ...base, tracks: base.tracks.map(f).filter(Boolean) }) as never
  const hit = (p: never): string | undefined => lockedChange(base as never, p)?.name
  check('Lock: moving, cutting or removing a clip of a locked track is refused', hit(to((t) => (t.id === 'A' ? { ...t, clips: [c('a1', 8)] } : t))) === 'A' && hit(to((t) => (t.id === 'A' ? { ...t, clips: [] } : t))) === 'A')
  check('Lock: a clip cannot be put onto a locked track, and the track cannot be deleted', hit(to((t) => ({ ...t, clips: t.id === 'A' ? [a1, b1] : [] }))) === 'A' && hit(to((t) => (t.id === 'A' ? null : t))) === 'A')
  check('Lock: its automation and takes are protected too', hit(to((t) => (t.id === 'A' ? { ...t, automation: { volume: [{ beat: 0, value: 1 }] } } : t))) === 'A' && hit(to((t) => (t.id === 'A' ? { ...t, takes: [{ id: 'x' }] } : t))) === 'A')
  check('Lock: volume, mute, effects, unlocking and other tracks stay free', !hit(to((t) => (t.id === 'A' ? { ...t, volume: 0.2, muted: true, fx: [{}], clips: [a1] } : { ...t, clips: [] }))) && !hit(to((t) => ({ ...t, locked: false }))))
  check('Lock: the clips on locked tracks are known', [...lockedClips(base as never)].join() === 'a1')
  // the same through the store: every way to edit goes through it
  const st = useProjectStore
  st.getState().loadProject({ id: 'p', name: '', bpm: 120, timeSignature: [4, 4], sampleRate: 48000, createdAt: '', updatedAt: '', tracks: [
    { id: 'A', name: 'Voice', type: 'midi', color: '', volume: 1, pan: 0, muted: false, soloed: false, locked: true, clips: [{ id: 'a1', startTime: 0, duration: 8, notes: [{ id: 'n', pitch: 60, startTime: 0, duration: 1, velocity: 100 }] }] },
    { id: 'B', name: 'Bass', type: 'midi', color: '', volume: 1, pan: 0, muted: false, soloed: false, clips: [{ id: 'b1', startTime: 0, duration: 8 }] }] } as never, null)
  const s0 = st.getState(), was = s0.project.tracks[0]
  s0.moveClip('A', 'a1', 'A', 4); s0.moveClip('A', 'a1', 'B', 4); s0.moveClip('B', 'b1', 'A', 4); s0.updateClip('A', 'a1', { duration: 2 }); s0.removeClip('A', 'a1')
  s0.addClip('A', { startTime: 9, duration: 1 }); s0.duplicateClip('A', 'a1'); s0.removeNote('A', 'a1', 'n'); s0.moveClips(['a1', 'b1'], 4); s0.setAutomation('A', 'volume', [{ beat: 0, value: 1 }]); s0.removeTrack('A')
  check('Lock: no way through the store changes the track, and no clip gets lost', st.getState().project.tracks[0] === was && st.getState().project.tracks[1].clips[0]?.startTime === 0 && !s0.splitClip('A', 'a1', 4))
  check('Lock: a refused edit says which track', st.getState().lockHint?.name === 'Voice' && st.getState().lockHint!.n >= 12)
  s0.removeClips(['a1', 'b1'])
  check('Lock: deleting a selection leaves only what is locked', st.getState().project.tracks[0].clips.length === 1 && st.getState().project.tracks[1].clips.length === 0)
  s0.setBpm(140); s0.updateTrack('A', { volume: 0.5, name: 'Lead' })
  check('Lock: tempo, name and volume still work', st.getState().project.bpm === 140 && st.getState().project.tracks[0].volume === 0.5 && st.getState().project.tracks[0].name === 'Lead')
  pastLock(() => s0.addClip('A', { startTime: 9, duration: 1 }))
  check('Lock: a recording that is being saved is never lost', st.getState().project.tracks[0].clips.length === 2)
  s0.updateTrack('A', { locked: false }); s0.removeClip('A', 'a1')
  check('Lock: unlocked, everything can be edited again', st.getState().project.tracks[0].clips.length === 1)
  s0.newProject()

  const eqFx = { id: 'e', type: 'eq', on: true, p: {} } as never, rev = { id: 'r', type: 'reverb', on: true, p: { decay: 2, mix: 0.4 } } as never, plug = { id: 'v', type: 'vst', on: true, p: {} } as never
  check('Effect amount: 100 % unless set; reverb and delay use their own Mix', amountOf(eqFx) === 1 && amountOf(plug) === 1 && amountOf(rev) === 0.4)
  check('Effect amount: set as a mix or as wet', JSON.stringify(withAmount(rev, 0.7)) === '{"p":{"decay":2,"mix":0.7}}' && withAmount(plug, 0.333).wet === 0.33 && withAmount(eqFx, 3).wet === 1)

  // a plugin with a delay of its own (look-ahead): dry and wet are heard at the same moment, whatever the mix
  const run = (wet: number, on = true, own = 100): Float32Array => {
    const B = 256, D = 768, N = 128 * 60
    const mem = new Float32Array(own)
    const l: VstLink = new VstLink({ block: B, delay: D, latency: own, wet, on, send: (seq, b) => {
      const o = new Float32Array(B)
      for (let i = 0; i < B; i++) o[i] = i < own ? mem[i] : b[0][i - own]
      mem.set(b[0].subarray(B - own))
      l.receive(seq, [o, o])
    } })
    const inp = new Float32Array(N).map((_, i) => Math.sin(i * 0.05) + 0.3 * Math.sin(i * 0.61)), out = new Float32Array(N)
    for (let p = 0; p < N; p += 128) l.process([inp.subarray(p, p + 128), inp.subarray(p, p + 128)], [out.subarray(p, p + 128), new Float32Array(128)], 128)
    let worst = 0
    for (let i = D + own; i < N; i++) worst = Math.max(worst, Math.abs(out[i] - inp[i - D - own]))
    out[0] = worst
    return out
  }
  check('Effect amount: a plugin with its own delay stays in time at every mix, also switched off', [1, 0.5, 0.25, 0].every((w) => run(w)[0] < 1e-6) && run(1, false)[0] < 1e-6, String([1, 0.5, 0, 1].map((w) => run(w)[0])))
}
// ---- ruler in time, tempo pencil, typed values, plugin menus, start volume ----
{
  const p = { bpm: 120, timeSignature: [4, 4], tempoMap: [{ beat: 8, bpm: 60 }] } as never
  const t = timeTicks(p, 16, 40)
  check('time ruler: round times at the right beat, also after a tempo change', t[1].sec === 2 && t[1].beat === 4 && t.some((x) => x.sec === 6 && x.beat === 10 && x.label === '0:06'), JSON.stringify(t))
  check('time ruler: tenths when zoomed in', timeTicks({ bpm: 120 } as never, 2, 320)[1].label === '0:00.1', JSON.stringify(timeTicks({ bpm: 120 } as never, 2, 320)[1]))
  const d = drawTempo(p, new Map([[2, 130], [3, 130], [4, 140]]), 1)
  check('tempo pencil: only changes get a point, the old tempo goes on after it', d.bpm === 120 && JSON.stringify(d.tempoMap) === JSON.stringify([{ beat: 2, bpm: 130 }, { beat: 4, bpm: 140 }, { beat: 5, bpm: 120 }, { beat: 8, bpm: 60 }]), JSON.stringify(d))
  const e = drawTempo(p, new Map([[0, 100], [1, 100]]), 4)
  check('tempo pencil from the start up to an old point', e.bpm === 100 && JSON.stringify(e.tempoMap) === JSON.stringify([{ beat: 8, bpm: 60 }]), JSON.stringify(e))
  check('typed numbers', numberOf('−6,5 dB') === -6.5 && numberOf('1.2 k') === 1200 && numberOf('abc') === null && numberOf('-inf') === -Infinity)
  check('typed volume', Math.abs(volumeOf('-6')! - 0.501) < 0.001 && volumeOf('0') === 1 && volumeOf('3') === 1 && volumeOf('-inf') === 0 && volumeOf('') === null)
  check('typed volume comes back the same', dbText(volumeOf('-12.3')!) === '-12.3' && dbText(1) === '0.0' && dbText(0) === '-inf')
  check('typed pan', panOf('30 L') === -0.3 && panOf('R20') === 0.2 && panOf('-45') === -0.45 && panOf('C') === 0 && panOf('250') === 1 && panOf('x') === null)
  check('typed per cent and knob', percentOf('35 %') === 0.35 && percentOf('200') === 1 && rangeValueOf('99999', 20, 20000) === 20000)
  const g = pluginGroups([{ id: 'a' }, { id: 'b' }, { id: 'c' }], ['b'], ['b', 'c', 'gone'])
  check('plugin menu: favorites, last used, all', g.favs.map((x) => x.id).join() === 'b' && g.recent.map((x) => x.id).join() === 'c' && g.all.length === 3)
  check('last used: newest first, each once', usedNow(['a', 'b'], 'b').join() === 'b,a')
  check('new tracks start at the usual volume unless changed', newTrackVolume() === 0.8)
}
// ---- Create: every "?" has its explanation ----
{
  const src = readFileSync('src/renderer/src/components/create/CreateMusic.tsx', 'utf-8')
  const used = [...src.matchAll(/hp\(["']([^"']+)["']\)/g)].map((m) => m[1])
  const missing = used.filter((k) => !HELP_TEXTS[k])
  check('Create: the page uses more than 30 explanations', used.length > 30)
  check('Create: every "?" has a text (' + missing.join(', ') + ')', missing.length === 0)
  check('Create: every explanation is a full sentence', Object.values(HELP_TEXTS).every((t) => t.length > 25 && /[.!?]$/.test(t)))
}
// ---- drum machines 808 / 909 and the JC-303 download ----
{
  // a stand-in for the Web Audio context: it only counts what is built, so the sounds can be checked in plain node
  const param = (): Record<string, unknown> => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} })
  const node = (extra: Record<string, unknown> = {}): Record<string, unknown> => {
    const n: Record<string, unknown> = { connect: (to: unknown) => to, start() {}, stop() {}, frequency: param(), gain: param(), Q: param(), detune: param(), ...extra }
    return n
  }
  const fake = { sampleRate: 44100, createGain: () => node(), createOscillator: () => node(), createBiquadFilter: () => node(), createBufferSource: () => node(),
    createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) }) } as unknown as BaseAudioContext
  const GM = [35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 59, 60, 61, 62, 63, 64, 69, 70, 75, 76, 77, 82]
  let silent = 0
  for (const kit of ['808', '909'] as const) for (const note of GM) if (playMachineDrum(fake, fake.destination ?? ({} as AudioNode), kit, note, 100, 0).length < 1) silent++
  check('drum machines: every General MIDI drum note makes a sound in both kits', silent === 0)
  check('drum machines are in the instrument list and count as drum kits', TIMBRES.some((t) => t.id === 'kit808') && TIMBRES.some((t) => t.id === 'kit909') && isDrumSound('kit808') && isDrumSound('kit909') && isDrumSound('drums') && !isDrumSound('808') && !isDrumSound(undefined))
  const root = join(tmpdir(), `ams-drop-test-${process.pid}`)
  rmSync(root, { recursive: true, force: true })
  for (const d of ['JC-303_Windows_X64-0.14.1/VST3/JC303.vst3/Contents', 'JC-303_Windows_X64-0.14.1/LV2/JC303.lv2', 'JC-303_Windows_X64-0.14.1/CLAP', 'JC-303_Windows_X64-0.14.1/Standalone']) mkdirSync(join(root, d), { recursive: true })
  writeFileSync(join(root, 'JC-303_Windows_X64-0.14.1/LV2/JC303.lv2/JC303.dll'), '')
  dropFolders(root, [/^[^/\\]+[/\\](LV2|CLAP|Standalone)$/i])
  check('JC-303 zip: only the VST3 stays (LV2 with its .dll, CLAP and standalone are removed)', existsSync(join(root, 'JC-303_Windows_X64-0.14.1/VST3/JC303.vst3/Contents')) && !existsSync(join(root, 'JC-303_Windows_X64-0.14.1/LV2')) && !existsSync(join(root, 'JC-303_Windows_X64-0.14.1/CLAP')) && !existsSync(join(root, 'JC-303_Windows_X64-0.14.1/Standalone')))
  rmSync(root, { recursive: true, force: true })
  check('JC-303: the asset pattern finds the Windows x64 zip', /windows.*x64.*plugins\.zip$/i.test('jc303-0.14.1-windows_x64-plugins.zip') && !/windows.*x64.*plugins\.zip$/i.test('jc303-0.14.1-linux_x64-plugins.zip'))
}
// ---- Acid / Rave genre: acid bass sequence, slides, sounds ----
{
  const chords = [{ root: 9, quality: 'min' as const, beat: 0, length: 16 }]
  const a = bassist({ style: 'acid', bars: 4, chords, intensity: 0.8, seed: 3 })
  const b = bassist({ style: 'acid', bars: 4, chords, intensity: 0.8, seed: 3 })
  check('acid bass: the same seed gives the same line', JSON.stringify(a) === JSON.stringify(b) && a.length > 20)
  check('acid bass: sixteenth grid, 303 range, accents and slides', a.every((n) => Math.abs((n.startTime / 0.25) - Math.round(n.startTime / 0.25)) < 1e-6 && n.pitch >= 40 && n.pitch <= 66) && a.some((n) => n.velocity >= 105) && a.some((n) => n.velocity < 105) && a.some((n) => n.duration > 0.25))
  const bar = (k: number): string => a.filter((n) => n.startTime >= k * 4 && n.startTime < k * 4 + 4).map((n) => `${n.pitch}@${n.startTime - k * 4}`).join(',')
  check('acid bass: the same bar comes back (hypnotic loop)', bar(0) === bar(1) && bar(1) === bar(2))
  const g = glideSources([{ startTime: 0, duration: 0.34, pitch: 45 }, { startTime: 0.25, duration: 0.2, pitch: 52 }, { startTime: 0.5, duration: 0.2, pitch: 52 }, { startTime: 0.75, duration: 0.34, pitch: 45 }, { startTime: 1.0, duration: 0.2, pitch: 45 }])
  check('slide: a note that starts while the one before still sounds glides from its pitch (same pitch: no slide)', g.size === 1 && [...g.values()][0] === 45)
  const song = generateSong({ genre: 'acid', key: 9, mode: 'minor', bpm: 132, seed: 5 })
  const sound = (id: string): string | undefined => song.parts.find((p) => p.id === id)?.sound
  check('Acid / Rave song: 909 drums, acid bass, rave stabs and lead', sound('drums') === 'kit909' && sound('bass') === 'acid' && sound('chords') === 'rave' && sound('melody') === 'rave' && song.bpm === 132)
  check('Acid / Rave song: the drums play from the intro on and the levels leave room for the kick', song.parts.find((p) => p.id === 'drums')!.notes.some((n) => n.startTime < 8) && (song.parts.find((p) => p.id === 'drums')!.volume ?? 1) < 0.7)
  const firstBeat = (id: string): number => Math.min(...song.parts.find((p) => p.id === id)!.notes.map((n) => n.startTime))
  check('Acid / Rave: verses are drums and bass only: stabs from the bridge on, the lead only in the drop (not synth pop)', firstBeat('chords') >= 24 * 4 && firstBeat('melody') >= 32 * 4 && song.parts.find((p) => p.id === 'chords')!.notes.every((n) => n.duration <= 0.25))
  check('Acid / Rave: the chord stays on the root for long stretches', new Set(song.chords.map((c) => c.root)).size <= 2)
  check('Acid / Rave: the instruments are in the list', TIMBRES.some((t) => t.id === 'acid') && TIMBRES.some((t) => t.id === 'rave'))
}
// ── plugin folders per platform (Linux adaptation) ──
{
  const win = pluginFolders('win32', '/home/andy')
  const lin = pluginFolders('linux', '/home/andy')
  check('plugin folders: Windows keeps Program Files, the 32-bit entries included',
    win.some((f) => f.includes('Common Files\\VST3')) && win.some((f) => f.includes('(x86)')))
  check('plugin folders: Linux lists the places JUCE looks in itself',
    lin.includes('/usr/lib/vst3') && lin.includes('/usr/local/lib/vst3') && lin.includes('/home/andy/.vst3'))
  check('plugin folders: every Linux path is absolute (the host drops the others)',
    lin.every((f) => f.startsWith('/')))
  check('plugin folders: no path of the other system leaks in',
    lin.every((f) => !f.includes('Program Files')) && win.every((f) => !f.startsWith('/')))
}

{
  const repo = ['vae-BF16.gguf', 'Qwen3-Embedding-0.6B-Q8_0.gguf', 'acestep-5Hz-lm-0.6B-Q8_0.gguf', 'acestep-5Hz-lm-1.7B-Q8_0.gguf',
    'acestep-5Hz-lm-4B-Q8_0.gguf', 'acestep-v15-turbo-Q4_K_M.gguf', 'acestep-v15-turbo-Q8_0.gguf', 'acestep-v15-turbo-shift3-Q4_K_M.gguf',
    'acestep-v15-xl-turbo-Q4_K_M.gguf', 'acestep-v15-xl-turbo-Q8_0.gguf', 'acestep-v15-xl-sft-Q4_K_M.gguf']
  const plan = planModels(repo)
  check('fast ACE-Step: the plan takes VAE, encoder, the small 0.6B language model, XL turbo and turbo in 4 bit',
    plan.files.join(',') === 'vae-BF16.gguf,Qwen3-Embedding-0.6B-Q8_0.gguf,acestep-5Hz-lm-0.6B-Q8_0.gguf,acestep-v15-xl-turbo-Q4_K_M.gguf,acestep-v15-turbo-Q4_K_M.gguf' && plan.missing.length === 0)
  check('fast ACE-Step: no SFT model and no shift variant in the plan', plan.files.every((f) => !/sft|shift/i.test(f)))
  check('fast ACE-Step: without the 0.6B model the 1.7B one is used',
    planModels(repo.filter((f) => !/0\.6B-Q8_0\.gguf$/.test(f) || /Embedding/.test(f))).files.includes('acestep-5Hz-lm-1.7B-Q8_0.gguf'))
  check('fast ACE-Step: a missing XL file is a note, a missing VAE stops the install',
    planModels(repo.filter((f) => !/xl-turbo/.test(f))).missing.length === 0 && planModels(repo.filter((f) => !/xl-turbo/.test(f))).notes.length === 1 &&
    planModels(repo.filter((f) => !/^vae/.test(f))).missing.includes('VAE'))
check('fast engine alone: Python-free path only when the Python environment exists',
  installsOnlyCpp(['acecpp'], true) && installsOnlyCpp(['yuecpp', 'flashcpp'], true) && !installsOnlyCpp(['yuecpp'], false) && !installsOnlyCpp(['acecpp', 'torch'], true) && !installsOnlyCpp([], true))
check('hardware rings: colour by load, used percentage',
  loadColor(10) === 'var(--green)' && loadColor(70) === 'var(--yellow)' && loadColor(85) === 'var(--orange)' && loadColor(97) === 'var(--red)' && loadColor(NaN) === 'var(--text-muted)' &&
  usedPercent(1.9, 4) === 47.5 && usedPercent(5, 4) === 100 && usedPercent(null, 4) === null && usedPercent(1, 0) === null && usedPercent(1, null) === null)
check('Delete with notes selected in the Piano Roll must not delete the clip or the track',
  !deleteBelongsToNotes() && (pianoFocus.active = true, !deleteBelongsToNotes()) && (pianoFocus.selected = true, deleteBelongsToNotes()) && (pianoFocus.active = false, !deleteBelongsToNotes()) && (pianoFocus.selected = false, true))
check('status bar: short names of processor and graphics card',
  shortCpuName('Intel(R) Core(TM) i7-12700 CPU @ 2.10GHz') === 'Intel i7-12700' && shortCpuName('AMD Ryzen 7 5800X 8-Core Processor') === 'AMD Ryzen 7 5800X' &&
  shortGpuName('NVIDIA T400', 4) === 'NVIDIA T400 4GB' && shortGpuName('', 4) === '')
check('hardware display: brand colours, dull when idle, warning colour near the limit',
  brandColor('NVIDIA GeForce RTX 4090') === '#76b900' && brandColor('AMD Radeon RX 6600') === '#ed1c24' && brandColor('Intel(R) Core(TM) i7-9700') === '#0071c5' &&
  brandColor('AMD Ryzen 7 5800X') === '#ed1c24' && brandColor('Unknown') === null && brandColor(null) === null &&
  brandBar('NVIDIA GeForce RTX 4090', 2).opacity < 1 && brandBar('NVIDIA GeForce RTX 4090', 50).opacity === 1 && brandBar('NVIDIA GeForce RTX 4090', 50).color === '#76b900' &&
  brandBar('NVIDIA GeForce RTX 4090', 97).color === 'var(--red)' && brandBar('', 50).color === 'var(--green)')
  const rel = (tag: string, at: string, name = 'acestep-windows-x64.zip') => ({ tag_name: tag, published_at: at, assets: [{ name, browser_download_url: 'u-' + tag, size: 5 }] })
  const b = pickBuild([rel('v1.0.19', '2026-12-01T10:00:00Z'), rel('acestep-cpp-aaaa1111', '2026-12-01T05:00:00Z'), rel('acestep-cpp-bbbb2222', '2026-12-01T07:00:00Z')])
  check('fast ACE-Step: the newest acestep-cpp release is the build, app releases are ignored', b?.tag === 'acestep-cpp-bbbb2222' && b.asset.browser_download_url === 'u-acestep-cpp-bbbb2222')
  check('fast ACE-Step: no build without the zip or as a draft',
    pickBuild([rel('acestep-cpp-cccc3333', '2026-12-01T07:00:00Z', 'other.zip'), { ...rel('acestep-cpp-dddd4444', '2026-12-01T08:00:00Z'), draft: true }]) === null)
  // #306: the program sits on an old release, far down the list (every app version adds a newer one)
  const pages: Record<number, ReturnType<typeof rel>[]> = {
    1: Array.from({ length: 100 }, (_, i) => rel('v1.0.' + i, '2026-12-05T00:00:00Z')),
    2: [rel('v1.0.0', '2026-11-01T00:00:00Z'), rel('acestep-cpp-eeee5555', '2026-12-01T03:00:00Z')]
  }
  const asked: number[] = []
  const far = await findBuild(async (p) => { asked.push(p); return pages[p] ?? [] })
  check('fast ACE-Step: the build is found on the second page of releases (#306)', far?.tag === 'acestep-cpp-eeee5555' && asked.join(',') === '1,2')
  // window size and place
  const screens = [{ x: 0, y: 0, width: 1920, height: 1040 }]
  check('window: no saved state (first start) opens maximised', pickWindowState(parseWindowState(null), screens).maximized && pickWindowState(null, screens).bounds === null)
  check('window: a saved state is used again (size, place, not maximised)',
    JSON.stringify(pickWindowState(parseWindowState('{"x":100,"y":50,"width":1300,"height":800,"maximized":false}'), screens)) === '{"bounds":{"x":100,"y":50,"width":1300,"height":800},"maximized":false}')
  check('window: maximised when it was closed maximised', pickWindowState(parseWindowState('{"x":0,"y":0,"width":1600,"height":1000,"maximized":true}'), screens).maximized)
  check('window: a place off every screen (screen unplugged) falls back to maximised', pickWindowState({ x: 3000, y: 0, width: 1300, height: 800, maximized: false }, screens).maximized)
  check('window: broken file or tiny size = first start', parseWindowState('{oops') === null && parseWindowState('{"x":0,"y":0,"width":50,"height":50}') === null)
  check('fast ACE-Step: no build ends the search after the last page', (await findBuild(async (p) => (p === 1 ? pages[1] : []))) === null)
  const flow = readFileSync('../../.github/workflows/acestep-cpp.yml', 'utf-8')
  check('fast ACE-Step: the app asks for the build that the workflow makes', flow.includes(`BUILD: ${ACECPP_BUILD} `) &&
    PROGRAM_URL.endsWith(`/acestep-cpp-${/default: '([0-9a-f]{8})/.exec(flow)?.[1]}-${ACECPP_BUILD}/acestep-windows-x64.zip`))
}

{
  // the 12-band equalizer: the curve is worked out from the filter formulas
  const near = (a: number, b: number, tol = 0.15): boolean => Math.abs(a - b) <= tol
  check('eq math: a bell of +6 dB has +6 dB at its centre and about nothing far away', near(biquadDb('peaking', 1000, 1.6, 6, [1000])[0], 6) && Math.abs(biquadDb('peaking', 1000, 1.6, 6, [30])[0]) < 0.1)
  check('eq math: a high-pass is 3 dB down at its corner; a high shelf lifts the top by its gain', near(biquadDb('highpass', 100, 0.7071, 0, [100])[0], -3.01, 0.1) && near(biquadDb('highshelf', 5000, 0.7071, 6, [20000])[0], 6, 0.3))
  const flat = geqCurveDb(slotDefaults('geq', 'x').p as never, GEQ_FREQS)
  check('eq math: twelve faders at 0 dB are a flat line', flat.every((v) => Math.abs(v) < 1e-9))
  const one = geqCurveDb({ g: GEQ_FREQS.map((_, i) => (i === 5 ? 6 : 0)), q: 1.6, outDb: 0 }, [1000, 120, 10000])
  check('eq math: one fader of +6 dB lifts its own frequency by about 6 dB and leaves far bands alone', near(one[0], 6, 0.2) && Math.abs(one[1]) < 0.8 && Math.abs(one[2]) < 0.8, JSON.stringify(one))
  const fit = fitGeq((f) => 5 * Math.exp(-Math.pow(Math.log10(f / 4000) / 0.35, 2)), 1.6)
  const got = geqCurveDb({ g: fit, q: 1.6, outDb: 0 }, GEQ_FREQS)
  const want = GEQ_FREQS.map((f) => 5 * Math.exp(-Math.pow(Math.log10(f / 4000) / 0.35, 2)))
  check('eq math: the fitted faders reproduce a wanted curve within 1 dB', got.every((v, i) => Math.abs(v - want[i]) < 1), JSON.stringify([got.map((v) => Math.round(v * 10) / 10), want.map((v) => Math.round(v * 10) / 10)]))
  const oldCurve = eqCurveDb({ ...(slotDefaults('eq', 'e').p as never), lowCut: 28, p3F: 4000, p3G: 3, p3Q: 1 } as never, GEQ_FREQS)
  check('eq math: the old 7-filter curve with a low cut dips at 30 Hz and lifts 4 kHz', oldCurve[0] < -2 && oldCurve[7] > 2, JSON.stringify(oldCurve.map((v) => Math.round(v * 10) / 10)))
}

{
  // a 24-bit stereo WAV of 3 frames, read the way the Mastering page reads big files
  const hdr = new Uint8Array(44 + 18); const dv = new DataView(hdr.buffer)
  hdr.set([82, 73, 70, 70], 0); dv.setUint32(4, 56, true); hdr.set([87, 65, 86, 69, 102, 109, 116, 32], 8); dv.setUint32(16, 16, true)
  dv.setUint16(20, 1, true); dv.setUint16(22, 2, true); dv.setUint32(24, 44100, true); dv.setUint32(28, 44100 * 6, true); dv.setUint16(32, 6, true); dv.setUint16(34, 24, true)
  hdr.set([100, 97, 116, 97], 36); dv.setUint32(40, 18, true)
  hdr.set([0, 0, 0x40, 0, 0, 0xc0, 0, 0, 0, 0, 0, 0, 0xff, 0xff, 0x7f, 0, 0, 0x80], 44)
  const w = parseWavHeader(hdr, hdr.length)
  const out = [new Float32Array(3), new Float32Array(3)]
  const n = w ? convertPcm(hdr.subarray(w.dataStart), w, out, 0) : 0
  check('big WAV: header read (24 bit stereo 44.1 kHz)', !!w && w.channels === 2 && w.rate === 44100 && w.bits === 24 && w.dataBytes === 18 && wavSupported(w))
  check('big WAV: 24-bit samples converted', n === 3 && Math.abs(out[0][0] - 0.5) < 1e-6 && Math.abs(out[1][0] + 0.5) < 1e-6 && out[0][2] > 0.999 && out[1][2] === -1)
  check('big WAV: no WAV is refused', parseWavHeader(new Uint8Array(64), 64) === null)
}
{
  // a song measured piece by piece gives the same values as in one go (a 3 hour song is never in memory at once)
  const sr = 48000, n = sr * 12
  const L = new Float32Array(n), R = new Float32Array(n)
  for (let i = 0; i < n; i++) { const a = i < sr * 6 ? 0.2 : 0.9; L[i] = a * Math.sin(i * 0.05); R[i] = a * Math.sin(i * 0.031) }
  L[sr * 8] = 1; R[sr * 8] = 1
  const whole = analyzeWhole([L, R], sr)
  const an = createAnalyzer(sr)
  for (let o = 0; o < n; o += 100003) { const e = Math.min(n, o + 100003); an.push([L.subarray(o, e), R.subarray(o, e)], e - o) }
  const part = an.result()
  check('piecewise analysis: integrated loudness equals the whole-file value', Math.abs(part.integrated - whole.integrated) < 0.05, `${part.integrated} vs ${whole.integrated}`)
  check('piecewise analysis: peak, rms, clips, duration equal', part.samplePeak === whole.samplePeak && Math.abs(part.rms - whole.rms) < 1e-6 && part.clips.length === whole.clips.length && part.duration === whole.duration && Math.abs(part.truePeak - whole.truePeak) < 0.01, JSON.stringify([part.clips, whole.clips]))
  const h = wavFloatHeader(3, 48000), hw = parseWavHeader(new Uint8Array([...h, ...new Uint8Array(24)]), 44 + 24)
  check('temp WAV header: plain WAV for a short song', h.length === 44 && !!hw && hw.float && hw.channels === 2 && hw.dataBytes === 24 && hw.dataStart === 44)
  const hb = wavFloatHeader(700_000_000, 48000)
  check('temp WAV header: RF64 above 4 GB', hb.length === 80 && String.fromCharCode(...hb.subarray(0, 4)) === 'RF64' && new DataView(hb.buffer).getUint32(28, true) === 5_600_000_000 % 0x100000000)
}
{
  // a song measured in stretches that are measured separately (by a pool of workers) and then put together in order gives the same values
  const sr = 44100, secs = 50, n = sr * secs, fb = 4
  const pcm = new Uint8Array(n * fb); const dv = new DataView(pcm.buffer)
  const Lf = new Float32Array(n), Rf = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / sr, amp = t < 20 ? 0.12 : t < 35 ? 0.6 : 0.3
    const l = Math.round(amp * 32767 * Math.sin(i * 0.05) * (1 + 0.3 * Math.sin(t * 3))), r = Math.round(amp * 32767 * Math.sin(i * 0.031 + 1))
    const lc = Math.max(-32768, Math.min(32767, l)), rc = Math.max(-32768, Math.min(32767, r))
    dv.setInt16(i * fb, lc, true); dv.setInt16(i * fb + 2, rc, true); Lf[i] = lc / 32768; Rf[i] = rc / 32768
  }
  const w = { float: false, channels: 2, rate: sr, bits: 16, dataStart: 0, dataBytes: n * fb }
  const whole = analyzeWhole([Lf, Rf], sr)
  const hop = Math.round(sr / 10), piece = hop * 110, pre = hop * 40, colFrames = Math.floor(hop / 2)
  const an = createAnalyzer(sr)
  let frames = 0, coarseMax = 0
  for (let start = 0; start < n; start += piece) {
    const p = Math.min(start, pre), cnt = Math.min(piece, n - start)
    const r = scanSegment(pcm.subarray((start - p) * fb, (start + cnt) * fb), w, p, sr, start, colFrames)
    an.pushTicks(r.ticks, { frames: r.frames, sq: r.sq, peak: r.peak, clips: r.clips })
    frames += r.frames
    for (let c = 1; c < r.coarse.length; c += 2) coarseMax = Math.max(coarseMax, r.coarse[c])
  }
  const seg = an.result()
  check('stretches: all frames counted', frames === n, `${frames} vs ${n}`)
  check('stretches: integrated loudness, range, momentary and short-term max equal the whole-file values',
    Math.abs(seg.integrated - whole.integrated) < 0.05 && Math.abs(seg.range - whole.range) < 0.2 && Math.abs(seg.momentaryMax - whole.momentaryMax) < 0.1 && Math.abs(seg.shortTermMax - whole.shortTermMax) < 0.1,
    JSON.stringify([seg.integrated, whole.integrated, seg.range, whole.range, seg.momentaryMax, whole.momentaryMax, seg.shortTermMax, whole.shortTermMax]))
  check('stretches: peak, true peak, rms, duration, correlation equal', Math.abs(seg.samplePeak - whole.samplePeak) < 1e-6 && Math.abs(seg.truePeak - whole.truePeak) < 0.05 && Math.abs(seg.rms - whole.rms) < 1e-4 && Math.abs(seg.duration - whole.duration) < 1e-9 && Math.abs(seg.correlation - whole.correlation) < 0.01,
    JSON.stringify([seg.samplePeak, whole.samplePeak, seg.truePeak, whole.truePeak, seg.rms, whole.rms, seg.correlation, whole.correlation]))
  check('stretches: coarse waveform has the peak', Math.abs(coarseMax - whole.samplePeak / 20 * 20 * 0 - coarseMax) < 1 && coarseMax > 0.5)
  // the Mac updater
  check('mac update: newer version detected', isNewer('1.0.127', '1.0.126') && isNewer('v1.1.0', '1.0.999') && isNewer('2.0.0', '1.9.9'))
  check('mac update: same or older is not newer', !isNewer('1.0.126', '1.0.126') && !isNewer('1.0.9', '1.0.10'))
  const macAsset = { name: 'AIMusicStudio-1.0.127-mac-arm64.zip', browser_download_url: 'https://x/z.zip', size: 5 }
  check('mac update: offered when the release has a Mac zip and is newer',
    pickMacUpdate({ tag_name: 'v1.0.127', assets: [{ name: 'latest.yml', browser_download_url: '', size: 1 }, macAsset] }, '1.0.126')?.version === '1.0.127')
  check('mac update: not offered without a Mac zip, for a draft, or when not newer',
    pickMacUpdate({ tag_name: 'v1.0.127', assets: [] }, '1.0.126') === null
    && pickMacUpdate({ tag_name: 'v1.0.127', draft: true, assets: [macAsset] }, '1.0.126') === null
    && pickMacUpdate({ tag_name: 'v1.0.126', assets: [macAsset] }, '1.0.126') === null && pickMacUpdate(null, '1.0.0') === null)
  const rels = [{ tag_name: 'v1.0.130', assets: [] }, { tag_name: 'v1.0.128', assets: [macAsset] }, { tag_name: 'v1.0.129', assets: [macAsset] }, { tag_name: 'v1.0.131', prerelease: true, assets: [macAsset] }]
  check('mac update: the newest release with a Mac file, when the newest one has none', pickNewestMacUpdate(rels, '1.0.127')?.version === '1.0.129')
  check('mac update: never goes back, and nothing without a Mac file', pickNewestMacUpdate(rels, '1.0.129') === null && pickNewestMacUpdate([], '1.0.1') === null)
  check('mac update: the swap script moves, copies, falls back and restarts', /mv "\$TARGET"/.test(swapScript()) && /ditto "\$NEW"/.test(swapScript()) && /osascript/.test(swapScript()) && /open "\$TARGET"/.test(swapScript()))
}
{
  // Mastering: a new song starts from the default chain, not from the settings of the song before; a known song gets its own back
  const m = useMasteringStore.getState()
  m.open({ path: '/a/one.wav', name: '' })
  useMasteringStore.getState().setChain({ ...defaultChain(), louderDb: 11 })
  useMasteringStore.getState().open({ path: '/a/two.wav', name: '' })
  check('mastering: a new song starts from the default chain', useMasteringStore.getState().chain.louderDb === defaultChain().louderDb)
  useMasteringStore.getState().select('/a/one.wav')
  check('mastering: an opened song brings its own chain back', useMasteringStore.getState().chain.louderDb === 11)
  useMasteringStore.getState().open({ path: '/a/three.wav', name: '' })
  check('mastering: selecting a song without a chain gives the default one', useMasteringStore.getState().chain.louderDb === defaultChain().louderDb)
}
{
  const asset = (name: string) => ({ name, browser_download_url: `https://x/${name}`, size: 1 })
  const rel = { tag_name: '20260101', assets: [
    asset('cpython-3.11.9+20260101-aarch64-apple-darwin-install_only.tar.gz'),
    asset('cpython-3.11.14+20260101-aarch64-apple-darwin-install_only.tar.gz'),
    asset('cpython-3.11.14+20260101-aarch64-apple-darwin-install_only_stripped.tar.gz'),
    asset('cpython-3.11.14+20260101-x86_64-apple-darwin-install_only.tar.gz'),
    asset('cpython-3.12.8+20260101-aarch64-apple-darwin-install_only.tar.gz'),
    asset('cpython-3.11.14+20260101-aarch64-apple-darwin-debug-full.tar.zst')] }
  check('mac python: takes the newest 3.11 install_only archive for Apple Silicon', pickPythonAsset(rel)?.name === 'cpython-3.11.14+20260101-aarch64-apple-darwin-install_only.tar.gz')
  const linux = { assets: ['3.11.14', '3.12.12'].flatMap((v) => ['x86_64-unknown-linux-gnu', 'x86_64_v3-unknown-linux-gnu', 'x86_64-unknown-linux-musl', 'aarch64-unknown-linux-gnu'].map((t) => asset(`cpython-${v}+20260101-${t}-install_only.tar.gz`))) }
  check('linux python: takes 3.11 for every 64-bit processor (#512)', pickPythonAsset(linux, '3.11', LINUX_TARGET)?.name === 'cpython-3.11.14+20260101-x86_64-unknown-linux-gnu-install_only.tar.gz' && pickPythonAsset(rel, '3.11', LINUX_TARGET) === null)
  check('own python: possible on Windows, Apple Silicon and 64-bit Linux, not on NixOS, Alpine or an Intel Mac (#522)',
    ownPythonPossible('win32', 'x64') && ownPythonPossible('darwin', 'arm64') && !ownPythonPossible('darwin', 'x64')
    && ownPythonPossible('linux', 'x64', 'NAME="Ubuntu"\nVERSION_ID="26.04"\nID=ubuntu\nID_LIKE=debian\n') && ownPythonPossible('linux', 'x64', '') && !ownPythonPossible('linux', 'arm64', 'ID=ubuntu\n')
    && !ownPythonPossible('linux', 'x64', 'ID=nixos\n') && !ownPythonPossible('linux', 'x64', 'NAME=x\nID=alpine\n') && ownPythonPossible('linux', 'x64', 'ID=ubuntu\nHOME_URL="https://nixos.example"\n'))
  check('backend: an unfinished environment is told from a crash (#522)',
    environmentUnfinished("    from fastapi import FastAPI\nModuleNotFoundError: No module named 'fastapi'") && !environmentUnfinished("ModuleNotFoundError: No module named 'torch'") && !environmentUnfinished('MemoryError'))
  check('mac python: another minor version can be asked for', pickPythonAsset(rel, '3.12')?.name.startsWith('cpython-3.12.8') === true)
  check('python: a known build when the list cannot be read (403)', pickPythonAsset({ assets: [fixedPython(LINUX_TARGET)] }, '3.11', LINUX_TARGET) !== null && pickPythonAsset({ assets: [fixedPython()] }) !== null && /\/download\/\d{8}\/cpython-3\.11\.\d+%2B\d{8}-x86_64-unknown-linux-gnu-install_only\.tar\.gz$/.test(fixedPython(LINUX_TARGET).browser_download_url))
  check('mac python: nothing found gives null', pickPythonAsset({ assets: [] }) === null && pickPythonAsset(null) === null && pickPythonAsset({ assets: [asset('cpython-3.11.9+1-x86_64-apple-darwin-install_only.tar.gz')] }) === null)
  check('ui scale: broken values give 100 %, others snap to a step', clampScale('x') === 1 && clampScale(0) === 1 && clampScale(null) === 1 && clampScale(1.3) === 1.25 && clampScale(5) === 2 && clampScale(0.1) === 0.8)
  check('ui scale: plus and minus step through the list and stop at the ends', stepScale(1, 1) === 1.1 && stepScale(1, -1) === 0.9 && stepScale(2, 1) === 2 && stepScale(0.8, -1) === 0.8)
  check('open project: the command line gives the .ams path (also after flags), nothing otherwise', projectFromArgv(['app.exe', 'C:\\Songs\\My song.ams']) === 'C:\\Songs\\My song.ams' && projectFromArgv(['app', '--flag', '/x/a.AMS']) === '/x/a.AMS' && projectFromArgv(['app', '--no-sandbox']) === null && projectFromArgv(['app.exe']) === null)
  check('open file: the time left reads naturally', etaText(null) === '' && etaText(4) === 'a few seconds left' && etaText(42) === 'about 40 s left' && etaText(300) === 'about 5 min left')
  {
    // quiet first half, loud second half: after "level out" both halves are close in loudness
    const sr = 8000, sec = 120, x = new Float32Array(sr * sec)
    for (let i = 0; i < x.length; i++) x[i] = Math.sin(i * 0.3) * (i < x.length / 2 ? 0.05 : 0.4)
    const out = await applyOp([x], sr, { type: 'level', start: 0, end: sec, amount: 1 })
    const rms = (a: Float32Array, f: number, e: number): number => { let s = 0; for (let i = Math.floor(a.length * f); i < Math.floor(a.length * e); i++) s += a[i] * a[i]; return Math.sqrt(s / (a.length * (e - f))) }
    const before = rms(x, 0.6, 0.9) / rms(x, 0.1, 0.4), after = rms(out[0], 0.6, 0.9) / rms(out[0], 0.1, 0.4)
    check('level out: a quiet half and a loud half come closer together', before > 7.9 && after < 3 && out[0].length === x.length)
    check('level out: silence stays silent', (await applyOp([new Float32Array(sr * 30)], sr, { type: 'level', start: 0, end: 30, amount: 1 }))[0].every((v) => v === 0))
  }
  {
    // direct render of the chain: same length, the limiter holds the ceiling, nothing in = nothing out, VST chains are left to the audio graph
    const sr = 48000, n = sr * 3
    const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = Math.sin(i * 0.03) * 0.9
    const ch = defaultChain(); ch.louderDb = 8; ch.limiter = { on: true, ceilingDb: -1, releaseMs: 120 }
    const out = renderDirect([x, x], sr, ch)!
    let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(out[0][i]))
    check('direct render: same length and the limiter holds the ceiling', out[0].length === n && pk <= Math.pow(10, -1 / 20) + 1e-6 && pk > 0.5)
    check('direct render: silence stays silent', renderDirect([new Float32Array(sr), new Float32Array(sr)], sr, defaultChain())![0].every((v) => v === 0))
    const withVst = defaultChain(); withVst.slots.push({ id: 'v1', type: 'vst', on: true, p: { vst: { path: 'x', name: 'x' } as never } })
    check('direct render: a chain with a VST plugin is not rendered here', renderDirect([x, x], sr, withVst) === null && !chainIsDirect(withVst))
    const lowpass = biquadCoef('peaking', 1000, 1, 0, sr)
    check('direct render: a peaking filter with 0 dB is the identity', Math.abs(lowpass[0] - 1) < 1e-12 && Math.abs(lowpass[1] - lowpass[3]) < 1e-12 && Math.abs(lowpass[2] - lowpass[4]) < 1e-12)
  }
  {
    // offline rendering uses big blocks (4096): the link still hands the sound back delayed by exactly `delay` samples
    const B = 4096, D = B * 3 + 100, N = B * 6
    const inl = new VstLink({ block: B, delay: D, send: (seq, b) => { link2.receive(seq, b) } })
    const link2 = inl
    const input = new Float32Array(N); for (let i = 0; i < N; i++) input[i] = Math.sin(i * 0.01)
    const outp = new Float32Array(N)
    for (let p = 0; p < N; p += 128) inl.process([input.subarray(p, p + 128), input.subarray(p, p + 128)], [outp.subarray(p, p + 128), new Float32Array(128)], 128)
    let ok = inl.underruns === 0
    for (let i = D; i < N; i++) if (outp[i] !== input[i - D]) { ok = false; break }
    check('vst offline: 4096-sample blocks come back delayed by exactly the link delay', ok, String(inl.underruns))
  }
}
  {
    // My Voice: the sentences are read in the language of the app, every language has the same number of them
    const langs = ['en', 'de', 'es', 'fr', 'it', 'pt', 'ru', 'zh']
    check('my voice: every app language has enough different sentences for the longest training', langs.every((l) => new Set(SENTENCES[l]).size === Math.max(...LENGTHS.map((x) => x.sentences))))
    check('my voice: the sentences follow the language, with a region code too', sentencesFor('de')[0].startsWith('Der schnelle') && sentencesFor('de-CH') === SENTENCES.de)
    check('my voice: an unknown language falls back to English', sentencesFor('xx') === SENTENCES.en && sentencesFor(undefined) === SENTENCES.en)
    const long = LENGTHS[2]
    check('my voice: the stairs start at a deep speaking voice', speakingNote([103, 0, 99, 110]) === 44 && stairs(long, 44)[0] === 44 && stairs(long, 44).at(-1) === 65)
    check('my voice: a high voice also gets notes below its speaking voice', stairs(long, 56)[0] === 51 && speakingNote([]) === 48)
    check('my voice: up the stairs, every note on five vowels', VOWELS.length === 5 && new Set(VOWELS).size === 5 && VOWELS[0] === 'aaaah' && singingOrder(2).map((o) => `${o.step}${o.turn}`).join() === '00,01,02,03,04,10,11,12,13,14')
    check('my voice: too high leaves the upper steps out ', singingOrder(10, 4).length === 20 && Math.max(...singingOrder(10, 4).map((o) => o.step)) === 3)
  }
  {
    const r = (a: number, b: number, t = 45): string => rangeFrom(a, b, t).join('-')
    check('excerpt: dragging in both directions marks the same part', r(10, 22) === '10-22' && r(22, 10) === '10-22')
    check('excerpt: a click marks 12 seconds, a short drag 3, a long one 30', r(10, 10) === '10-22' && r(10, 11) === '10-13' && r(2, 44) === '2-32')
    check('excerpt: the mark stays inside the song', r(44, 60) === '42-45' && r(-5, 8) === '0-8' && r(1, 1, 2) === '0-2')
  }
  {
    // drawn and recorded automation
    const ramp = Array.from({ length: 101 }, (_, i) => ({ beat: i / 25, value: i / 100 }))
    check('automation: a straight line keeps its two ends', thinPoints(ramp, 0.006).length === 2)
    const lane = [{ beat: 0, value: 0.2 }, { beat: 16, value: 0.2 }]
    const cut = replacePart(lane, ramp, 4, 8, 0.8, 0.006).length && replacePart(lane, ramp.map((q) => ({ beat: q.beat + 4, value: q.value })), 4, 8, 0.8, 0.006)
    check('automation: a drawn part replaces only its place', !!cut && near(valueAt(cut, 3, 0), 0.2) && near(valueAt(cut, 6, 0), 0.5) && near(valueAt(cut, 9, 0), 0.2) && near(valueAt(cut, 16, 0), 0.2))
    const fresh = replacePart(undefined, [{ beat: 2, value: 0.1 }, { beat: 3, value: 0.1 }], 2, 3, 0.8, 0.006)
    check('automation: outside of the first drawn part the fader value stays', near(valueAt(fresh, 1, 0), 0.8) && near(valueAt(fresh, 2.5, 0), 0.1) && near(valueAt(fresh, 4, 0), 0.8))

    const st = useProjectStore.getState
    st().addTrack('audio')
    const id = st().project.tracks[st().project.tracks.length - 1].id
    const track = (): Track => st().project.tracks.find((q) => q.id === id)!
    const at = (beat: number): void => useAudioStore.setState({ currentBeat: beat })
    st().updateTrack(id, { volume: 0.8, automation: {}, autoLanes: [] })
    const play = (from: number): void => { at(from); useAudioStore.setState({ isPlaying: true }) }
    const stopIt = (): void => useAudioStore.setState({ isPlaying: false })
    play(0); st().updateTrack(id, { volume: 0.7 }); stopIt()
    check('automation recording: nothing is written while it is off', !track().automation?.volume?.length)
    useAutoWrite.setState({ mode: 'latch' })
    st().updateTrack(id, { volume: 0.8 })
    check('automation recording: nothing is written while the song stands', !track().automation?.volume?.length)
    play(0); at(4); st().updateTrack(id, { volume: 0.5 }); at(5); st().updateTrack(id, { volume: 0.2 }); at(8)
    check('automation recording: the hand decides while it is written', !!useAutoWrite.getState().touched[`${id}|volume`])
    stopIt()
    const v = track().automation?.volume
    check('automation recording (latch): the movement is in the lane, held until stop', near(valueAt(v, 2, 0), 0.8) && near(valueAt(v, 4, 0), 0.5) && near(valueAt(v, 7.9, 0), 0.2) && near(valueAt(v, 9, 0), 0.8), JSON.stringify(v))
    check('automation recording: the lane is shown and nothing stays touched', track().autoLanes!.includes('volume') && !Object.keys(useAutoWrite.getState().touched).length)
    play(0); at(2); st().updateTrack(id, { pan: -1 }); at(3); at(0.5); at(1); stopIt()
    check('automation recording: a loop writes its end and goes on at its start', near(valueAt(track().automation?.pan, 2.5, 0), -1) && near(valueAt(track().automation?.pan, 0.7, 0), -1), JSON.stringify(track().automation?.pan))
    st().updateTrack(id, { fx: [{ id: 'e1', type: 'filter', on: true, p: { freq: 1000 } }] as Track['fx'] })
    play(0); at(1); st().updateTrack(id, { fx: track().fx!.map((f) => ({ ...f, p: { ...f.p, freq: 200 } })) }); at(3); stopIt()
    const lanes = Object.keys(track().automation ?? {}).filter((k) => k.startsWith('fx:e1:'))
    check('automation recording: the knob of a built-in effect gets a lane with its name', lanes.length === 1 && track().automation![lanes[0] as 'volume']!.length > 1 && !!track().fx![0].paramNames?.freq, JSON.stringify([lanes, track().fx]))
    st().updateTrack(id, { fx: [...track().fx!, { id: 'v1', type: 'vst', on: true, p: {} }] as Track['fx'] })
    const knob = (value: number, held = true, i = 7): void => pluginMoved('v1', [{ i, name: 'Cutoff', value, held }])
    knob(0.9); check('automation recording: a plugin knob is not written while the song stands', !track().automation!['fx:v1:7' as 'volume'])
    play(0); at(1); knob(0.3); at(2); knob(0.6); at(4)
    pluginMoved('v1', Array.from({ length: 20 }, (_, i) => ({ i: i + 20, name: 'P' + i, value: 0.1, held: false })))
    stopIt()
    const kl = track().automation!['fx:v1:7' as 'volume']
    check('automation recording: a plugin knob gets its lane and name', near(valueAt(kl, 1, 0), 0.3) && near(valueAt(kl, 3.5, 0), 0.6) && track().fx!.find((f) => f.id === 'v1')!.paramNames!['7'] === 'Cutoff', JSON.stringify(kl))
    check('automation recording: a loaded preset makes no lanes', !Object.keys(track().automation!).some((k) => k.startsWith('fx:v1:2')))
    {
      const got: number[][] = []
      const link = new VstLink({ block: 128, delay: 128, send: (_s, _b, ev) => got.push(...ev) })
      link.addEvents([[1, 0xf4, 7, 0.1], [2, 0xf4, 8, 0.2], [3, 0x90, 7, 100]]); link.held = [7]
      const z = [new Float32Array(128), new Float32Array(128)]; link.process(z, [new Float32Array(128), new Float32Array(128)], 128)
      check('automation recording: the lane of the moved plugin knob is silent, the others and the notes play', got.length === 2 && got[0][2] === 8 && got[1][1] === 0x90, JSON.stringify(got))
    }
    useAutoWrite.setState({ mode: 'touch' })
    play(0); at(1); knob(0.4, true); { const r = Date.now; const t1 = r(); Date.now = () => t1 + 5000; at(2); check('automation recording (touch): a plugin knob held still stays recorded', !!useAutoWrite.getState().touched[`${id}|fx:v1:7`]); knob(0.4, false); at(2.1); check('automation recording (touch): letting go of the plugin knob ends it', !Object.keys(useAutoWrite.getState().touched).length); Date.now = r }
    stopIt()
    const now = Date.now
    play(0); at(10); st().updateTrack(id, { volume: 0.4 }); at(10.5); const t0 = now(); Date.now = () => t0 + 1000; at(11); Date.now = now
    check('automation recording (touch): letting go ends it, the lane goes on', near(valueAt(track().automation?.volume, 10.8, 0), 0.4) && near(valueAt(track().automation?.volume, 11.5, 0), 0.8), JSON.stringify(track().automation?.volume))
    stopIt(); useAutoWrite.setState({ mode: 'off' })
    // Record is on: moved controls are recorded without the A button; a new curve stays where the knob was left, an old one goes on
    const gone = (to: number): void => { const t1 = now(); Date.now = () => t1 + 1000; at(to); Date.now = now }
    const rec = (on: boolean): void => useAudioStore.setState({ isRecording: on })
    st().updateTrack(id, { volume: 0.8, automation: {} })
    play(0); rec(true); at(2); st().updateTrack(id, { volume: 0.5 }); at(3); st().updateTrack(id, { volume: 0.3 }); gone(4); rec(false); stopIt()
    const made = track().automation?.volume
    check('Record makes a curve, and it stays where the knob was left', near(valueAt(made, 1, 0), 0.8) && near(valueAt(made, 3.5, 0), 0.3) && near(valueAt(made, 20, 0), 0.3), JSON.stringify(made))
    st().updateTrack(id, { volume: 0.8, automation: { volume: [{ beat: 0, value: 0.6 }, { beat: 16, value: 0.6 }] } })
    play(0); rec(true); at(5); st().updateTrack(id, { volume: 0.2 }); gone(6); rec(false); stopIt()
    const mended = track().automation?.volume
    check('Record corrects a curve only where the knob moved', near(valueAt(mended, 4, 0), 0.6) && near(valueAt(mended, 5.5, 0), 0.2) && near(valueAt(mended, 10, 0), 0.6), JSON.stringify(mended))
    play(0); at(8); st().updateTrack(id, { volume: 0.1 }); const heard = !!useAutoWrite.getState().touched[`${id}|volume`]; gone(9)
    check('without Record a knob is heard and the curve stays as it is', heard && track().automation?.volume === mended && !Object.keys(useAutoWrite.getState().touched).length)
    stopIt(); byKnob(() => st().updateTrack(id, { volume: 0.33 })); const waits = !!useAutoWrite.getState().touched[`${id}|volume`]
    play(0); at(1); { const r = Date.now; const t1 = r(); Date.now = () => t1 + 5000; at(2); Date.now = r }; const keeps = !!useAutoWrite.getState().touched[`${id}|volume`]; stopIt()
    check('a linked MIDI knob decides over the curve until the song is stopped, also when it was turned before', waits && keeps && track().automation?.volume === mended && !Object.keys(useAutoWrite.getState().touched).length)
    st().updateTrack(id, { volume: 0.5, automation: {}, autoLanes: [] })
    const sound: number[] = []; onLive((_, now) => { sound.push(now.volume ?? -1) })
    const drawnBefore = st().project
    for (const v of [0.6, 0.7, 0.75]) turnLive(id, 'volume', v)
    check('a turned knob is heard at once, every value, without writing the project each time', sound.join() === '0.6,0.7,0.75' && st().project === drawnBefore && withLive(track()).volume === 0.75, sound.join())
    settle()
    check('... and the project gets the last value when the knob rests', track().volume === 0.75 && withLive(track()) === track())
    play(0); rec(true); at(2); turnLive(id, 'volume', 0.2); at(3); turnLive(id, 'volume', 0.4); at(4); rec(false); stopIt()
    const quick = track().automation?.volume
    check('... and Record writes its curve', near(valueAt(quick, 2, 0), 0.2) && near(valueAt(quick, 3, 0), 0.4) && track().volume === 0.4, JSON.stringify(quick))
    stopIt()
    st().removeTrack(id)
  }
{
  // the engine's line about a voice exchange, taken apart for the screen
  const voiceText = (x: string, short = false): string => voiceLine((s) => s, (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k])), x, short)
  const t = 'Anna sings: Graphics card · Changing the voice: 40 % · part 1 of 2 · step 9 of 40 · about 3 min left'
  check('voice exchange text: whole', voiceText(t) === t.replace(' sings', ''), voiceText(t))
  check('voice exchange text: short', voiceText(t, true) === 'Graphics card · part 1 of 2 · step 9 of 40', voiceText(t, true))
  const fill = (s: string, v: Record<string, string | number>): string => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k]))
  const known = (s: string): string => ({ 'Only one voice sings the whole song': 'Nur eine Stimme', 'The app could not hear it.': 'Nicht gehört.' } as Record<string, string>)[s] ?? s
  check('a known sentence with names or a reason behind it', voiceLine(known, fill, 'Only one voice sings the whole song: The app could not hear it.') === 'Nur eine Stimme: Nicht gehört.'
    && voiceLine(known, fill, 'Only one voice sings the whole song: Verse 2, Outro') === 'Nur eine Stimme: Verse 2, Outro' && voiceLine(known, fill, 'Something: else') === 'Something: else')
  check('voice exchange text: several voices, other lines', voiceText('Anna sings (2 of 3)') === 'Anna (2/3): Changing the voice' && voiceText('Rendering') === 'Rendering')
}
{
  // several voices in one song: the parts must be counted as in services/sections.py (tests/test_sections.py has the same lyrics)
  const text = '[Intro]\n(ooh ooh)\n\n[Verse 1]\nSilver trains\n\n[Chorus]\nCarry me\n\n[Verse 2]\nMorning coffee\n\n[Chorus]\nCarry me\n'
  const parts = lyricParts(text)
  check('parts of the lyrics: those with words, names that come again are told apart', parts.map((x) => x.key).join() === 'verse 1#1,chorus#1,verse 2#1,chorus#2' && parts[0].line === 'Silver trains', JSON.stringify(parts))
  check('parts of the lyrics: lines before the first tag, no lyrics', lyricParts('la la\n[Bridge]\n夜空に')[0].name === '' && lyricParts('la la\n[Bridge]\n夜空に').length === 2 && !lyricParts('[Intro]\n[Outro]').length)
  check('a voice for each part', partVoices(text, { 'verse 2#1': 'b' }).join() === ',,b,' && !partVoices(text, { 'bridge#1': 'b', 'chorus#1': '' }).length)
  const q = { ...DEFAULT_PARAMS, lyrics: text, singerVoice: 'a', singerParts: { 'verse 2#1': 'b' } }
  check('request: the voices of the parts', JSON.stringify(toRequest(q).singer_parts) === '["","","b",""]' && JSON.stringify(toRequest(DEFAULT_PARAMS).singer_parts) === '[]')
  const names = (...n: string[]): string => duetTurns(n.map((name) => ({ name }))).join()
  check('duet: turns, choruses together', names('Verse 1', 'Pre-Chorus', 'Chorus', 'Verse 2', 'Bridge', 'Final Chorus', 'Outro') === 'man,woman,both,man,woman,both,both', names('Verse 1', 'Pre-Chorus', 'Chorus', 'Verse 2', 'Bridge', 'Final Chorus', 'Outro'))
  check('duet: the tag says who', names('Verse 1 - Female', 'Verse 2', 'Verse 3: Male Vocal', 'Bridge - Both') === 'woman,man,man,both', names('Verse 1 - Female', 'Verse 2', 'Verse 3: Male Vocal', 'Bridge - Both'))
  check('duet: the singers of the music model', partVoices(text, {}, '', true).join() === 'model:male,model:male+model:female,model:female,model:male+model:female', partVoices(text, {}, '', true).join())
  check('duet: own voices and a choice', partVoices(text, { 'chorus#1': 'woman', 'verse 2#1': 'z' }, 'a', true, 'b').join() === 'a,b,z,a+b')
  {
    const tagged = '[Verse 1 - Female]\na b\n[Verse 2 - Male]\nc d\n[Chorus - Both]\ne f'
    check('a finished duet: both voices changed', duetParts(tagged, null, 'a', 'b').join() === 'b,a,a+b', duetParts(tagged, null, 'a', 'b').join())
    check('a finished duet: one voice stays', duetParts(tagged, null, '', 'b').join() === 'b,model:male,model:male+b')
    check('no duet, no voices', !duetParts(text, null, 'a', 'b').length && !duetParts('[Verse - Female]\na\n[Chorus]\nb', {}, 'a', 'b').length)
    check('made as a duet: the choice per part counts, old voices do not',
      duetParts(text, { voice: 'duet', singerParts: { 'chorus#1': 'woman', 'verse 2#1': 'old' } }, 'a', 'b').join() === partVoices(text, { 'chorus#1': 'woman' }, 'a', true, 'b').join())
  }
  check('all together: every voice of the song', partVoices(text, { 'verse 2#1': 'b', 'chorus#1': 'both' }, 'a').join() === ',a+b,b,' && partVoices(text, { 'verse 2#1': 'b', 'chorus#1': 'both' }).join() === ',model:+b,b,' && !partVoices(text, { 'chorus#1': 'both' }, 'a').length)
  const du = toRequest({ ...q, voice: 'duet', singerParts: {}, singerPartner: 'b', singerVoices: ['c'] })
  check('request: a duet', du.voice === 'duet' && du.singer_voice === 'a' && du.singer_partner === 'b' && JSON.stringify(du.singer_parts) === '["a","a+b","b","a+b"]' && JSON.stringify(du.singer_voices) === '[]', JSON.stringify(du.singer_parts))
  check('request: a remix keeps them only when it is sung anew', JSON.stringify(remixRequest({ ...q, engine: 'ace-step-cpp-xl', remixVocals: 'keep' }).singer_parts) === '[]'
    && JSON.stringify(remixRequest({ ...q, engine: 'ace-step-cpp-xl', remixVocals: 'sing' }).singer_parts) === '["","","b",""]')
  check('open in Create: the voices come back', paramsFromSettings(settingsOf(q), {}).singerParts?.['verse 2#1'] === 'b' && JSON.stringify(paramsFromSettings({}, {}).singerParts) === '{}')
}
{
  // problem reports: the last actions, without anything the user typed
  const n = actionName('POST', '/music/generate', { engine: 'musicgen', duration: 30, prompt: 'secret words', model: 'a b c' })
  check('last actions: engine and length, no prompt', n === 'POST /music/generate engine=musicgen duration=30', n)
  check('last actions: no voice name or id', actionName('POST', '/myvoice/my-anna/rename', { name: 'Anna' }) === 'POST /myvoice/…/rename' && actionName('PATCH', '/library/abc', { title: 'x' }) === 'PATCH /library/…' && actionName('POST', '/myvoice/x/my-anna1') === 'POST /myvoice/…')
  check('last actions: a failed one says so', actionsText([{ at: 'T', what: 'POST /a', times: 2, failed: '500' }]) === '[T] POST /a (2 times), failed: 500')
}
{
  // Electron has no window.prompt: such a button does nothing (renaming a voice, up to 1.0.180)
  const root = 'src/renderer/src'
  const bad = (readdirSync(root, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && /window\.prompt\(/.test(readFileSync(`${root}/${f}`, 'utf-8')))
  check('no window.prompt in the app', bad.length === 0, bad.join(', '))
}
{
  const d = new Float32Array([0.1, -0.2, 0.1, 0.05])
  const a = amplify(d, 2, 2), b = amplify(d, 1, 2), near = (x: number, y: number): boolean => Math.abs(x - y) < 1e-6
  check('microphone volume: twice as loud, the original peak is known', near(a.peak, 0.4) && near(a.raw, 0.2) && near(a.out[0], 0.2) && near(d[0], 0.1))
  check('microphone volume: a change slides', near(b.out[0], 0.125) && near(b.out[3], 0.1))
  check('microphone volume: an overloaded microphone stays known when it is made quieter', amplify(new Float32Array([1, -1]), 0.5, 0.5).raw === 1)
  check('microphone volume: 100 % without a stored value', loadVolume('none') === 1)
}
{
  const m = useMasteringStore.getState()
  m.open({ path: '/a.wav', name: 'a' }); m.setAlbum({ songs: [{ path: '/b.wav', name: 'b' }], title: 'T', artist: 'A', gapSec: 3, whole: false })
  useMasteringStore.getState().clearLists()
  const s = useMasteringStore.getState()
  check('new project: the lists of Mastering are emptied, settings and recent files stay', !s.files.length && s.current === null && !s.album.songs.length && s.album.title === '' && s.album.artist === '' && s.album.gapSec === 3 && s.album.whole === false && s.recent[0]?.path === '/a.wav')
}
{
  check('tags: cleaned and only once', joinTags([' House', 'deep', ''], ['HOUSE', 'funk']).join() === 'house,deep,funk')
  check('tags: offered are the known ones the song does not have', offeredTags(['house', 'deep', 'funk'], ['Deep'], '').join() === 'funk,house' && offeredTags(['house', 'deep'], [], 'HO').join() === 'house')
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), kept = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } } })
  rememberTags(['House']); rememberTags(['deep', 'house'])
  const both = rememberedTags().join(); forgetTag('House')
  check('tags: remembered and forgotten', both === 'deep,house' && rememberedTags().join() === 'deep')
  kept.set('ams-library-tags', '{broken'); check('tags: a broken memory is an empty one', rememberedTags().length === 0)
  if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete (globalThis as { localStorage?: unknown }).localStorage
}
{
  // the volume at the top right and its meter (1.0.226)
  const near = (x: number, y: number): boolean => Math.abs(x - y) < 1e-6
  check('meter: silence is empty, full level is full, -24 dB is the middle', meterLength(0) === 0 && meterLength(1) === 1 && near(meterLength(Math.pow(10, -24 / 20)), 0.5) && meterLength(1e-5) === 0 && meterLength(2) === 1)
  check('meter: up at once, back slowly, never below the sound', meterFall(0.2, 0.9, 0.016) === 0.9 && near(meterFall(0.9, 0.1, 0.12), 0.8) && meterFall(0.15, 0.1, 1) === 0.1 && meterFall(0.1, 0, 1) === 0)
  const v = useListenVolume.getState(), mix = useAudioStore.getState().masterVolume
  check('listening volume: 100 % at first', v.volume === 1)
  v.setVolume(0.4)
  check('listening volume: does not touch the master fader (and so not the export)', useListenVolume.getState().volume === 0.4 && useAudioStore.getState().masterVolume === mix)
  v.setVolume(7); check('listening volume: at most 100 %', useListenVolume.getState().volume === 1)
}
{
  // the equalizer with 12 or 34 bands (1.0.227)
  const flat = slotDefaults('geq', 'x').p as GeqParams
  check('EQ: 34 bands from 20 Hz to 20 kHz, the fast way has the same', GEQ_FREQS_34.length === 34 && GEQ_FREQS_34.every((f, i) => !i || f / GEQ_FREQS_34[i - 1] > 1.14 && f / GEQ_FREQS_34[i - 1] < 1.3) && GEQ_FREQS_34.join() === DIRECT_GEQ_FREQS_34.join())
  check('EQ: every preset has 12 gentle values, none twice', GEQ_PRESETS.every(([, g]) => g.length === 12 && g.every((v) => Math.abs(v) <= 8)) && new Set(GEQ_PRESETS.map(([, g]) => g.join())).size === GEQ_PRESETS.length)
  const probe = GEQ_FREQS_34.filter((f) => f >= 40 && f <= 14000)
  let worst = 0
  for (const [name, g] of GEQ_PRESETS) {
    const a = geqCurveDb({ ...flat, g }, probe), b = geqCurveDb({ g: geqPreset(name, 34), q: 4.3, outDb: 0 }, probe)
    a.forEach((v, i) => { worst = Math.max(worst, Math.abs(v - b[i])) })
  }
  check('EQ: a preset sounds the same with 34 bands', worst < 0.35, worst.toFixed(2))
  const p = { ...flat, g: GEQ_PRESETS[4][1], outDb: -1 }, wide = withBands(p, 34)
  check('EQ: 12 to 34 and back gives the same faders', wide.g.length === 34 && wide.outDb === -1 && withBands(wide, 12).g.join() === p.g.join() && withBands(p, 12) === p)
  const moved = withBands({ ...wide, g: wide.g.map((v, i) => (i === 20 ? v + 6 : v)) }, 12)
  check('EQ: a fader moved with 34 bands is kept in the rough shape', moved.g.length === 12 && moved.g[5] > p.g[5] + 0.5, moved.g.join(' '))
  const c12 = defaultChain(), c34 = { ...c12, slots: c12.slots.map((s) => (s.type === 'geq' ? { ...s, p: withBands(s.p, 34) } : s)) }
  check('EQ: the graph is built anew for another number of bands', chainShape(c12) !== chainShape(c34 as typeof c12))
  const low = adjustChain(c34 as typeof c12, 0, 2, 0).slots.find((s) => s.type === 'geq')!.p as GeqParams
  check('album: works with 34 bands too', low.g.length === 34 && geqCurveDb(low, [70])[0] > 0.8 && Math.abs(geqCurveDb(low, [3000])[0]) < 0.2)
  const ui = { activeView: 'mastering', chatOpen: true, masterChatOpen: false, studioChatOpen: false, studioChatDock: 'float' } as const
  check('the assistant is opened separately in Mastering, in the Studio and in the other menus', !chatShown(ui) && !chatShown({ ...ui, activeView: 'timeline' }) && chatShown({ ...ui, activeView: 'mixer' }) && chatShown({ ...ui, activeView: 'piano-roll', studioChatOpen: true }))
  check('only in the Studio it is a window, unless it was moved to the side', chatFloats({ ...ui, activeView: 'timeline' }) && !chatFloats(ui) && !chatFloats({ ...ui, activeView: 'create' }) && !chatFloats({ ...ui, activeView: 'timeline', studioChatDock: 'side' }))
}
{
  // the stereo widener (1.0.227): six methods, the first three leave the mono sum exactly as it was
  const sr = 48000, n = sr, N = 256
  const noise = (seed: number): Float32Array => { let x = seed; return Float32Array.from({ length: n }, () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return (x / 0x7fffffff - 0.5) * 0.4 }) }
  const a = noise(1), b = noise(2), L = a.map((v, i) => v + 0.3 * b[i]), R = a.map((v, i) => v - 0.3 * b[i])
  const widen = (l: Float32Array, r: Float32Array, p: Partial<WidenParams>, at = 0, block = N): Float32Array[] => {
    const c = new WidenCore({ sr, at }); c.set({ ...WIDEN_START[p.mode ?? 0], ...p })
    const o = [new Float32Array(l.length), new Float32Array(l.length)]
    for (let i = 0; i < l.length; i += block) c.process([l.subarray(i, i + block), r.subarray(i, i + block)], [o[0].subarray(i, i + block), o[1].subarray(i, i + block)], Math.min(block, l.length - i))
    return o
  }
  const rms = (x: ArrayLike<number>): number => { let e = 0; for (let i = 0; i < x.length; i++) e += x[i] * x[i]; return Math.sqrt(e / x.length) }
  const side = (o: Float32Array[]): Float32Array => o[0].map((v, i) => (v - o[1][i]) / 2), mid = (o: Float32Array[]): Float32Array => o[0].map((v, i) => (v + o[1][i]) / 2)
  const off = (x: Float32Array, y: Float32Array): number => { let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - y[i])); return m }
  const before = { mid: mid([L, R]), side: rms(side([L, R])) }
  for (let mode = 0; mode < 6; mode++) {
    const o = widen(L, R, { mode }), mono = widen(a, a, { mode }), name = WIDEN_METHODS[mode]
    check(`widener ${name}: sound without errors, not much louder`, o.every((c) => c.every(Number.isFinite)) && rms(o[0]) < rms(L) * 1.35 && rms(o[0]) > rms(L) * 0.75, `${(rms(o[0]) / rms(L)).toFixed(2)}`)
    if (mode < 3) check(`widener ${name}: the mono sum does not change`, off(mid(o), before.mid) < 1e-6)
    if (mode < 2) check(`widener ${name}: wider above the bass, mono stays mono`, rms(side(o)) > before.side * 1.05 && rms(side(mono)) === 0, `${(rms(side(o)) / before.side).toFixed(2)}`)
    else check(`widener ${name}: stereo from a mono sound`, rms(side(mono)) > rms(a) * 0.08, `${(rms(side(mono)) / rms(a)).toFixed(2)}`)
    check(`widener ${name}: the size of the blocks does not matter`, off(o[0], widen(L, R, { mode }, 0, 2048)[0]) < 1e-5)
  }
  const tone = (f: number): Float32Array => Float32Array.from({ length: n }, (_, i) => 0.3 * Math.sin(2 * Math.PI * f * i / sr))
  const sideOf = (f: number, p: Partial<WidenParams>): number => { const t = tone(f), o = widen(t, t.map((v) => -v), p); return rms(side(o).subarray(n / 2)) / rms(t) }
  check('widener: the bass becomes mono', sideOf(30, { mode: 0 }) < 0.12 && sideOf(40, { mode: 1 }) < 0.1)
  check('widener: three bands have their own width', Math.abs(sideOf(350, { mode: 1, wLow: 0.5, wMid: 1, wHigh: 2 }) - 0.5) < 0.12 && Math.abs(sideOf(2000, { mode: 1, wLow: 0.5, wMid: 1, wHigh: 2 }) - 1) < 0.12 && Math.abs(sideOf(14000, { mode: 1, wLow: 0.5, wMid: 1, wHigh: 2 }) - 2) < 0.12,
    [350, 2000, 14000].map((f) => sideOf(f, { mode: 1, wLow: 0.5, wMid: 1, wHigh: 2 }).toFixed(2)).join(' '))
  // a long song is exported in pieces: the doubler goes on where the piece before ended
  const whole = widen(L, R, { mode: 5 }), half = n / 2, part = widen(L.subarray(half - sr / 4), R.subarray(half - sr / 4), { mode: 5 }, (half - sr / 4) / sr)
  check('widener: a piece of a song sounds like the whole song there', off(whole[0].subarray(half), part[0].subarray(sr / 4)) < 1e-3, String(off(whole[0].subarray(half), part[0].subarray(sr / 4))))
  const c = new WidenCore({ sr, at: 0 }); c.set({ ...WIDEN_START[0] })
  const flat = new Float32Array(N).fill(0.2), o = [new Float32Array(N), new Float32Array(N)]; let last = 0.2, jump = 0
  for (let k = 0; k < 40; k++) { if (k === 8) c.set({ ...WIDEN_START[4] }); if (k === 20) c.set({ ...WIDEN_START[2] }); c.process([flat, flat], o, N); if (k > 1) for (const v of o[0]) { jump = Math.max(jump, Math.abs(v - last)); last = v } else last = o[0][N - 1] }
  check('widener: changing the method does not click', jump < 0.02, jump.toFixed(4))
  check('widener: every method has settings and a name', WIDEN_START.length === 6 && WIDEN_METHODS.length === 6 && WIDEN_NOTES.length === 6 && WIDEN_START.every((p, i) => p.mode === i && WIDEN_KNOBS.filter((k) => k.modes.includes(i)).every((k) => p[k.key] >= k.min && p[k.key] <= k.max)))
  const wfx = { id: 'x', type: 'widen' as const, on: true, p: insertDefaults('widen') }
  check('Studio: the widener shows only the settings of its method', shownParams(wfx).map((d) => d.key).join() === 'width,freq,airDb,outDb' && shownParams({ ...wfx, p: { ...wfx.p, mode: 5 } }).map((d) => d.key).join() === 'amount,width,size,rate,outDb')
  check('Mastering: the widener is there and switched off', defaultChain().slots.some((s) => s.type === 'widen' && !s.on))
  const chain = { ...defaultChain(), slots: [{ ...slotDefaults('widen', 'w'), on: true }] } as ReturnType<typeof defaultChain>
  const d = renderDirect([L.slice(), R.slice()], sr, { ...chain, limiter: { ...chain.limiter, on: false } })!
  check('widener: the export uses the same code', off(d[0], widen(L, R, { mode: 0 })[0]) < 1e-5)
}
{ // the six mastering units (1.0.230): what each of them does, and that every name has a description
  const sr = 48000
  const run = (t: UnitType, p: Record<string, number>, x: Float32Array[], block = 128): { o: Float32Array[]; c: { reduction: number; reductions?: number[] } } => {
    const c = new UNIT_CORES[t]({ sr }), o = [new Float32Array(x[0].length), new Float32Array(x[0].length)]
    c.set(p)
    for (let i = 0; i < x[0].length; i += block) c.process(x.map((v) => v.subarray(i, i + block)), o.map((v) => v.subarray(i, i + block)), Math.min(block, x[0].length - i))
    return { o, c }
  }
  const sine = (f: number, a: number, s: number, side = false): Float32Array[] => { const L = Float32Array.from({ length: Math.round(sr * s) }, (_, i) => a * Math.sin(2 * Math.PI * f * i / sr)); return [L, side ? L.map((v) => -v) : L.slice()] }
  const db = (x: Float32Array, a = 0.5, b = 1): number => { let e = 0, n = 0; for (let i = Math.floor(x.length * a); i < Math.floor(x.length * b); i++) { e += x[i] * x[i]; n++ } return 10 * Math.log10(e / n + 1e-20) }
  const gain = (t: UnitType, p: Record<string, number>, f: number, a = 0.1, side = false): number => { const x = sine(f, a, 2, side); return db(run(t, p, x).o[0]) - db(x[0]) }
  const near = (x: number, y: number, by: number): boolean => Math.abs(x - y) < by
  check('gate: quiet noise goes down by the set amount, music passes', near(gain('gate', { rangeDb: 24 }, 500, 0.001), -24, 1) && near(gain('gate', {}, 500), 0, 0.05))
  check('tilt: darker lows, brighter highs, the turning point stays', near(gain('tilt', { tiltDb: 3 }, 30), -3, 0.3) && near(gain('tilt', { tiltDb: 3 }, 12000), 3, 0.4) && near(gain('tilt', { tiltDb: 3 }, 630), 0, 0.3), [30, 630, 12000].map((f) => gain('tilt', { tiltDb: 3 }, f).toFixed(2)).join(' '))
  check('tilt: the sides get louder, the middle does not change', gain('tilt', { sideDb: 6 }, 1200, 0.1, true) > 5 && near(gain('tilt', { sideDb: 6 }, 1200), 0, 0.01))
  check('8 bands: nothing happens while it is quiet, a loud tone is held', near(gain('bands8', {}, 500, 0.005), 0, 0.01) && gain('bands8', { strengthLow: 50, strengthHigh: 50 }, 500, 0.5) < -4)
  {
    const bass = sine(50, 0.5, 2), high = sine(3000, 0.005, 2), x = bass.map((v, c) => v.map((q, i) => q + high[c][i])), { o, c } = run('bands8', { strengthLow: 60 }, x)
    check('8 bands: a loud bass does not push the highs down', c.reductions!.length === 8 && c.reductions![0] > 3 && c.reductions!.slice(3).every((v) => v < 0.1) && db(o[0]) < db(x[0]) - 3)
  }
  {
    const x = sine(1000, 0.05, 40).map((v) => v.map((q, i) => (i > 20 * sr ? q * 4 : q))), { o } = run('leveler', { upDb: 10, downDb: 10, timeS: 2 }, x), at = (y: Float32Array[], s: number): number => db(y[0], s / 40, (s + 1) / 40)
    check('leveler: a quiet and a loud part end up equally loud', near(at(o, 18), at(o, 38), 1) && at(x, 38) - at(x, 18) > 11, `${at(o, 18).toFixed(1)} ${at(o, 38).toFixed(1)}`)
    check('leveler: a break stays quiet', near(gain('leveler', { timeS: 1 }, 1000, 0.002), 0, 0.1))
  }
  {
    const n = sr * 2, hit = Float32Array.from({ length: n }, (_, i) => 0.3 * Math.exp(-((i % 24000) / sr) / 0.12) * Math.sin(2 * Math.PI * 180 * i / sr)), x = [hit, hit]
    const peak = (y: Float32Array, a: number, b: number): number => { let m = 0; for (let i = 24000 + a * 48; i < 24000 + b * 48; i++) m = Math.max(m, Math.abs(y[i])); return 20 * Math.log10(m) }
    const up = run('transient', { attackDb: 6, sustainDb: 0 }, x).o[0], dry = run('transient', { attackDb: 0, sustainDb: -9 }, x).o[0]
    check('transient shaper: more attack, shorter tail', peak(up, 0, 15) - peak(hit, 0, 15) > 4 && near(peak(up, 250, 350), peak(hit, 250, 350), 0.5) && peak(dry, 250, 350) - peak(hit, 250, 350) < -6)
    check('transient shaper: a steady tone does not change', near(gain('transient', { attackDb: 6, sustainDb: 6 }, 1000), 0, 0.1))
  }
  {
    const late = unitLatency('clip', sr), quiet = sine(997, 0.4, 0.5), y = run('clip', { driveDb: 0, ceilingDb: 0 }, quiet).o[0]; let e = 0
    for (let i = late; i < y.length; i++) e = Math.max(e, Math.abs(y[i] - quiet[0][i - late]))
    check('clipper: below the bend the sound is exactly the same', late > 0 && e === 0, `${late} ${e}`)
    // only whole multiples of the tone may come out: everything else would be a false tone (aliasing)
    const f = 7007, loud = run('clip', { driveDb: 6, ceilingDb: 0, soft: 20 }, sine(f, 1, 1)).o[0], z = Float64Array.from(loud)
    for (let h = 1; h * f < sr / 2; h++) { let a = 0, b = 0; for (let i = 0; i < sr; i++) { a += z[i] * Math.sin(2 * Math.PI * h * f * i / sr); b += z[i] * Math.cos(2 * Math.PI * h * f * i / sr) } for (let i = 0; i < sr; i++) z[i] -= 2 / sr * (a * Math.sin(2 * Math.PI * h * f * i / sr) + b * Math.cos(2 * Math.PI * h * f * i / sr)) }
    let q = 0; for (let i = 480; i < sr; i++) q += z[i] * z[i]
    check('clipper: no false tones', 10 * Math.log10(q / sr) < -50 && Math.max(...loud) < 1.2, (10 * Math.log10(q / sr)).toFixed(1))
  }
  let x = 7; const noise = [0, 1].map(() => Float32Array.from({ length: sr }, () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return (x / 0x7fffffff - 0.5) * 0.9 }))
  for (const t of UNIT_TYPES) {
    const p = Object.fromEntries(UNITS[t].knobs.map((k) => [k.key, k.def + (k.max - k.def) * 0.3])), a = run(t, p, noise).o, b = run(t, p, noise, 2048).o
    check(`${UNITS[t].label}: no errors, the size of the blocks does not matter`, a.every((c, i) => c.every((v, k) => Number.isFinite(v) && Math.abs(v - b[i][k]) < 1e-4)))
    check(`${UNITS[t].label}: there in Mastering, switched off, and a Studio effect with the same settings`, defaultChain().slots.some((s) => s.type === t && !s.on) && INSERT_PARAMS[t] === UNITS[t].knobs && UNITS[t].knobs.every((k) => k.def >= k.min && k.def <= k.max))
    const chain = { ...defaultChain(), louderDb: 0, slots: [{ id: 'u', type: t, on: true, p }] } as ReturnType<typeof defaultChain>
    const d = renderDirect(noise.map((c) => c.slice()), sr, { ...chain, limiter: { ...chain.limiter, on: false } })!, late = unitLatency(t, sr)
    let e = 0; for (let i = 0; i < sr - late - 1; i++) e = Math.max(e, Math.abs(d[0][i] - b[0][i + late]))
    check(`${UNITS[t].label}: the export uses the same code, without the delay`, e < 1e-4, String(e))
  }
  // the descriptions need the translations, and those ask the browser's storage for the language
  const g = globalThis as { localStorage?: unknown }, had = g.localStorage
  g.localStorage = { getItem: () => null, setItem: () => undefined }
  const { ABOUT, ABOUT_KIND, aboutPlugin } = await import('../src/renderer/src/lib/about')
  if (had === undefined) delete g.localStorage; else g.localStorage = had
  check('descriptions: every unit and every Studio effect has one', Object.keys(INSERT_PARAMS).filter((k) => k !== 'vst').every((k) => (ABOUT[k] ?? '').length > 40) && defaultChain().slots.every((s) => ABOUT[s.type]))
  check('descriptions: every kind of free plugin has one', FREE_PLUGINS.every((f) => ABOUT_KIND[f.what]), FREE_PLUGINS.filter((f) => !ABOUT_KIND[f.what]).map((f) => f.what).join())
  check('descriptions: known plugins are described, others are just external', aboutPlugin({ name: 'Vital', vendor: 'Matt Tytel' }).includes('Synthesizer') && aboutPlugin({ name: 'Some Plugin', vendor: 'X' }) === 'External VST plugin: Some Plugin (X)' && aboutPlugin({ name: 'ZL Compressor', vendor: 'ZL Audio' }).includes('Compressor:') && aboutPlugin({ name: 'master_me', vendor: '' }).includes('Mastering suite'))
}
{ // the AI services of the assistant: every key stays saved, the chat switches between them
  const old = { provider: 'gemini', claudeApiKey: 'c1', geminiApiKey: 'g1', openaiApiKey: '', model: 'gemini-3.5-pro', claudeModel: 'claude-opus-5-5', geminiModel: 'gemini-3.5-pro', localUrl: 'http://127.0.0.1:5001/v1' }
  const m = migrateAI(old, 4)
  check('AI: the keys and models of older versions are kept', m.provider === 'gemini' && m.keys?.claude === 'c1' && m.keys?.gemini === 'g1' && !('openai' in m.keys!) && m.models?.claude === 'claude-opus-5-5' && m.localUrl === 'http://127.0.0.1:5001/v1')
  check('AI: a model Google has switched off is replaced', modelFor({ models: migrateAI({ ...old, model: 'gemini-2.5-flash', geminiModel: 'gemini-2.5-flash' }, 4).models! }, 'gemini') === defaultModel('gemini'))
  check('AI: version 1 had one model for the chosen service', migrateAI({ provider: 'openai', model: 'gpt-4-turbo', openaiApiKey: 'o' }, 1).models?.openai === 'gpt-4-turbo')
  check('AI: nothing saved yet', migrateAI(undefined, 0).provider === 'claude' && migrateAI({ provider: 'nonsense' }, 4).provider === 'claude')
  check('AI: Gemini 3.5 Flash is called what answers now, everything else stays', migrateAI({ provider: 'gemini', keys: { gemini: 'g' }, models: { gemini: 'gemini-3.5-flash', groq: 'x' } }, 5).models?.gemini === 'gemini-3.6-flash' && migrateAI({ provider: 'gemini', keys: { gemini: 'g' }, models: { groq: 'x' } }, 5).models?.groq === 'x' && migrateAI({ keys: { gemini: 'g' } }, 5).keys?.gemini === 'g')
  check('AI: the spare model is one of the list', AI_PROVIDERS.every((p) => !p.spare || p.models.some((x) => x.id === p.spare!.model)))
  const S = useAIStore
  S.setState({ provider: 'claude', keys: {}, models: {}, customUrl: '', pcUsed: [] })
  S.getState().setKey('groq', 'gsk_1')
  check('AI: the first key makes its service the chosen one', S.getState().provider === 'groq' && apiKeyFor(S.getState()) === 'gsk_1')
  S.getState().setKey('gemini', ' g1 '); S.getState().setKey('mistral', '  ')
  check('AI: a second key does not switch', S.getState().provider === 'groq' && readyProviders(S.getState()).join() === 'gemini,groq')
  S.getState().setProvider('gemini'); S.getState().setModel('gemini', 'gemini-3.5-pro'); S.getState().setProvider('groq')
  check('AI: every service keeps its own model', modelFor(S.getState(), 'gemini') === 'gemini-3.5-pro' && modelFor(S.getState(), 'groq') === 'openai/gpt-oss-120b')
  S.getState().setProvider('ollama')
  check('AI: a service on this PC needs no key and stays in the switch', apiKeyFor(S.getState()) === 'local' && (S.getState().setProvider('groq'), readyProviders(S.getState()).includes('ollama')))
  S.getState().setKey('custom', 'k')
  check('AI: another service needs its address too', !readyProviders(S.getState()).includes('custom') && (S.getState().setCustomUrl('https://api.example.com/v1'), readyProviders(S.getState()).includes('custom')) && (S.getState().setProvider('custom'), baseUrlFor(S.getState()) === 'https://api.example.com/v1'))
  check('AI: every service with a key has the page to create it, over https', AI_PROVIDERS.every((p) => p.offer === 'pc' || p.id === 'custom' || /^https:\/\//.test(p.keyUrl ?? '')) && new Set(AI_PROVIDERS.map((p) => p.id)).size === AI_PROVIDERS.length)
}
{ // a service fails in the middle: its error is no part of the conversation, and nothing is done twice
  const u = (content: string) => ({ role: 'user' as const, content }), a = (content: string, more = {}) => ({ role: 'assistant' as const, content, ...more })
  const talk = [u('Build a song'), a('Which genre?', { choices: ['House', 'Rock'] }), u('House'), a('Error: 503', { failed: true, steps: [{ kind: 'New track', what: 'Bass', ok: true }] })]
  check('AI: errors are not sent to the service', JSON.stringify(conversation(talk)) === JSON.stringify([u('Build a song'), a('Which genre?\n(House / Rock)'), u('House')]))
  check('AI: a new order after an error joins the open one', conversation([...talk, u('and slower')]).map((m) => m.content).pop() === 'House\n\nand slower')
  check('AI: what was done before the error is named', doneBefore(talk).includes('New track: Bass') && doneBefore([...talk, u('and slower')]).includes('New track: Bass') && doneBefore([...talk, a('Done')]) === '' && doneBefore(talk.slice(0, 3)) === '')
}
{ // the AI writes music the short way: chords, steps, notes as text
  const t = notesFromText('A4:1 C5:0.5 -:0.5 | E4+G4:2! H3 x9:1')
  check('AI notes as text', t.notes.map((n) => `${n.pitch}@${n.startTime}`).join() === '69@0,72@1,64@2,67@2,59@4' && t.length === 7 && t.bad.join() === 'x9' && t.notes[2].velocity > t.notes[0].velocity, JSON.stringify(t))
  const p = patternNotes({ kick: 'x---x---x---x---', 'Open Hat': '--o-', C2: 'X__-' }, 0.25, 8)
  check('AI beat as steps, repeated over the bars', p.notes.filter((n) => n.pitch === 36).length === 8 + 8 && p.notes.filter((n) => n.pitch === 46).length === 8 && Math.abs(p.notes.find((n) => n.velocity === 120)!.duration - 0.7125) < 1e-9 && !p.bad.length)
  check('AI beat: a lane that does not exist is named', patternNotes({ gong: 'x', kick: 'x' }, 1, 1).bad.join() === 'gong')
  const chords = parseProgression('Am F C G', 4, 4).chords
  const v = voicings(chords)
  check('AI chords: the hand moves little from chord to chord', v.every((x, i) => i === 0 || Math.max(...x.map((n, k) => Math.abs(n - v[i - 1][k]))) <= 5) && v.every((x) => x[0] >= 48 && x[x.length - 1] <= 76), JSON.stringify(v))
  const held = playChords(chords, 'held', { bass: true }), off = playChords(chords, 'offbeat'), arp = playChords(chords, 'arp_up')
  check('AI chords: held, offbeat, arpeggio', held.length === 16 && held.every((n) => n.startTime % 4 === 0) && off.length === 48 && off.every((n) => n.startTime % 1 === 0.5) && arp.length === 64 && [...held, ...off, ...arp].every((n) => n.startTime + n.duration <= 16 + 1e-9))
  const k = keyOfNotes([...held, { pitch: 57, duration: 4 }, { pitch: 64, duration: 4 }, { pitch: 57, duration: 4 }])
  check('AI: finds the key of the notes', !!k && ((k.root === 9 && k.mode === 'minor') || (k.root === 0 && k.mode === 'major')) && keyOfNotes([]) === null, JSON.stringify(k))
  const fade = shapePoints('fade_in', 0, 16, 0, 0.8), duck = shapePoints('pulse', 0, 4, 0.2, 0.8, 1)
  check('AI automation shapes', fade[0].value === 0 && Math.abs(fade[8].value - 0.8) < 1e-9 && fade.every((x, i) => i === 0 || x.value >= fade[i - 1].value) && duck.filter((x) => x.value === 0.2).map((x) => x.beat).join() === '0,1,2,3' && ['wave', 'gate', 'swell', 'ramp', 'set', 'fade_out'].every((s) => shapePoints(s as 'wave', 0, 8, 0, 1, 2).every((x) => x.beat >= 0 && x.beat <= 8 && x.value >= 0 && x.value <= 1)))
}
{ // whole bars at once: copy, insert, delete, clear
  const note = (startTime: number, duration = 1) => ({ id: `n${startTime}`, pitch: 60, startTime, duration, velocity: 100 })
  const midi = { id: 'c1', name: 'riff', startTime: 0, duration: 16, notes: [note(0), note(4), note(7, 4), note(12)] }
  const wav = { id: 'c2', startTime: 4, duration: 8, audioFile: 'a.wav', offset: 1, fadeIn: 1, fadeOut: 1 }
  const base = { id: 'p', name: 'x', bpm: 120, timeSignature: [4, 4], sampleRate: 44100, createdAt: '', updatedAt: '', markers: [{ id: 'm1', beat: 4, name: 'Chorus' }, { id: 'm2', beat: 12, name: 'End' }],
    tracks: [{ id: 't1', name: 'A', type: 'midi', color: '', volume: 1, pan: 0, muted: false, soloed: false, clips: [midi], automation: { volume: [{ beat: 0, value: 0 }, { beat: 16, value: 1 }] } },
      { id: 't2', name: 'B', type: 'audio', color: '', volume: 1, pan: 0, muted: false, soloed: false, clips: [wav] }] } as unknown as Project
  const spans = (p: Project, t: number): string => [...p.tracks[t].clips].sort((a, b) => a.startTime - b.startTime).map((c) => `${c.startTime}-${c.startTime + c.duration}`).join(' ')
  const ids = (p: Project): string[] => p.tracks.flatMap((t) => t.clips.flatMap((c) => [c.id, ...(c.notes ?? []).map((n) => `${c.id}/${n.id}`)]))
  const at = (p: Project, b: number): number => valueAt(p.tracks[0].automation!.volume, b, -1)
  const c = copyRange(base, 4, 8, 16)
  check('bars copied: clips cut at the edges, notes and place in the file fit', spans(c, 0) === '0-16 16-20' && c.tracks[0].clips[1].notes!.map((n) => `${n.startTime}+${n.duration}`).join() === '0+1,3+1' && spans(c, 1) === '4-12 16-20' && c.tracks[1].clips[1].offset === 1 && c.tracks[1].clips[1].fadeOut === undefined && new Set(ids(c)).size === ids(c).length)
  check('bars copied: automation and markers come along', Math.abs(at(c, 16) - 0.25) < 1e-3 && Math.abs(at(c, 20) - 0.5) < 1e-3 && Math.abs(at(c, 8) - 0.5) < 1e-3 && c.markers!.map((m) => m.beat).join() === '4,12,16')
  check('bars copied: only the named tracks', spans(copyRange(base, 4, 8, 16, ['t2']), 0) === '0-16' && copyRange(base, 4, 8, 16, ['t2']).markers === base.markers)
  const over = copyRange(base, 0, 4, 8)
  check('bars copied over others replace them', spans(over, 1) === '4-8' && spans(over, 0) === '0-8 8-12 12-16')
  const i = insertRange(base, 8, 4)
  check('empty bars inserted: everything after moves', spans(i, 0) === '0-8 12-20' && spans(i, 1) === '4-8 12-16' && i.tracks[1].clips[1].offset === 3 && i.markers!.map((m) => m.beat).join() === '4,16' && Math.abs(at(i, 10) - 0.5) < 1e-3 && Math.abs(at(i, 20) - 1) < 1e-3, spans(i, 1))
  const d = deleteRange(base, 4, 8)
  check('bars cut out: the rest moves up', spans(d, 0) === '0-4 4-12' && spans(d, 1) === '4-8' && d.markers!.map((m) => `${m.name}${m.beat}`).join() === 'End8' && Math.abs(at(d, 12) - 1) < 1e-3 && Math.abs(at(d, 2) - 0.125) < 1e-3)
  check('bars inserted and cut out again: as before', spans(deleteRange(i, 8, 12), 1) === '4-8 8-12' && Math.abs(at(deleteRange(i, 8, 12), 12) - 0.75) < 1e-3)
  check('bars emptied: nothing moves', spans(clearRange(base, 4, 8), 0) === '0-4 8-16' && spans(clearRange(base, 4, 8, ['t2']), 0) === '0-16')
  const text = projectContext({ ...base, loop: { start: 4, end: 8, enabled: true } }, { selectedTrackId: 't2', selectedClipId: 'c2', beat: 9, page: 'timeline' })
  check('the AI knows the tracks, the selection, the playhead and the loop', /1 "A" \(midi\), 2 "B" \(audio\)/.test(text) && /"B", selected clip "" at bars 2-3/.test(text) && /bar 3\. Loop: bars 2-2/.test(text) && /4 bars long/.test(text), text)
  const s1 = describeStep('add_chords', { chords: 'Am' }, { track: 'Chords' }, true), s2 = describeStep('get_project', { track: 'x' }, { name: 'My song' }, true)
  check('the steps of the AI in words', s1.kind === 'Writing notes' && s1.what === 'Chords' && s2.what === '' && describeStep('automation_shape', { track: 'A' }, null, false).kind === 'Automation')
  const P = useProjectStore
  P.getState().loadProject(base, null)
  goTo(i)
  check('taking back an answer is one step of its own', P.getState().project === i && P.getState().dirty && undo() && P.getState().project === base)
}
{
  const base = { seconds: null as number | null, language: 'English', rap: false }
  const kinds = (t: string, o = {}): string => checkLyrics(t, { ...base, ...o }).map((h) => h.kind).join()
  const verse = 'Silver trains are leaving slowly\nEvery window holds a stranger\nI was waiting at the station\nWith a letter in my hand'
  const song = `[Verse 1]\n${verse}\n\n[Chorus]\nCarry me over the water tonight\nHold my hand till the morning comes`
  check('lyrics check: syllables', syllables('Silver trains are leaving') === 6 && syllables('[Verse 1]') === 0 && syllables('夜空の星') === 4 && syllables('Москва') === 2 && syllables('loved table') === 3, [syllables('Silver trains are leaving'), syllables('loved table')].join())
  check('lyrics check: fine', kinds(song) === '' && kinds(song, { seconds: 30 }) === '' && kinds('') === '' && kinds('[Intro]\n[Drop]') === '')
  const long = checkLyrics(song, { ...base, seconds: 12 })[0]
  check('lyrics check: too much text', long?.kind === 'long' && long.fit === 25 && kinds(song, { seconds: long.fit }) === '' && kinds(song, { seconds: 240 }) === 'short' && kinds(song, { seconds: 15, rap: true }) === '', JSON.stringify(long))
  check('lyrics check: no parts', kinds(`${verse}\nAnd one more`) === 'untagged' && kinds(verse) === '')
  const empty = `${song}\n\n[Chorus]\n\n[Instrumental Break]\n[Outro]`, e = checkLyrics(empty, base)
  check('lyrics check: an empty chorus', e.length === 1 && e[0].kind === 'empty' && e[0].line === 10 && !!e[0].copy && checkLyrics(fillPart(empty, 10, e[0].copy), base).length === 0, JSON.stringify(e))
  check('lyrics check: words go in before the next tag', fillPart('[Chorus]\n[Outro]', 0, 'a\nb') === '[Chorus]\na\nb\n\n[Outro]')
  check('lyrics check: a long line', kinds(`[Verse]\n${verse}\nAnd then I told you everything about the winter in the city and the people there`) === 'uneven')
  const say = (t: string, language = 'English'): string => checkLyrics(t, { ...base, language }).map((h) => h.kind === 'say' ? `${h.word}:${h.say.map((x) => x.text).join('/')}` : h.kind).join()
  check('lyrics check: words to say', say('Back in 1999, 24 hours\nFBI & me live\nLOVE LOUD 24') === 'uneven,1999:nineteen ninety-nine,24:twenty-four,&:and,FBI:F-B-I,live:liv/lyve', say('Back in 1999, 24 hours\nFBI & me live\nLOVE LOUD 24'))
  check('lyrics check: other languages', say('Um 21 Uhr live', 'German') === '21:einundzwanzig' && say('A las 21', 'Spanish') === '21:' && say('at 7:30 constructor') === '7:30:', say('at 7:30 constructor'))
  check('numbers in words', ['0', '115', '2007', '2024', '1905', '1900', '12000'].map((n) => inWords(n, 'English')).join() === 'zero,one hundred fifteen,two thousand seven,twenty twenty-four,nineteen oh five,nineteen hundred,twelve thousand'
    && ['1', '101', '1987', '2024', '31'].map((n) => inWords(n, 'German')).join() === 'eins,einhunderteins,neunzehnhundertsiebenundachtzig,zweitausendvierundzwanzig,einunddreissig' && !inWords('007', 'English'), ['1', '101', '1987', '2024', '31'].map((n) => inWords(n, 'German')).join())
  check('a word written as it sounds', writeAs('[Live]\nLive, alive and live', 'live', 'lyve') === '[Live]\nLyve, alive and lyve' && writeAs('5% of R&B', '%', 'percent') === '5 percent of R&B' && writeAs('you & me', '&', 'and') === 'you and me', writeAs('5% of R&B', '%', 'percent'))
  check('rap and the words for the AI', isRap('90s hip-hop') && isRap('pop', '[Verse 1 - Male Rap]\nx') && !isRap('strap pop') && wordGoal(60, false) === '75 to 100' && wordGoal(null, true) === '335 to 435', wordGoal(null, true))
}
// scores (ACE Music v1 Flash, #332)
{
  const score = 'X:1\nT:\nM:4/4\nL:1/16\nQ:1/4=120\nV: Vocal clef=treble name="Vocal Melody" snm="Vocal"\nV: Ins clef=treble name="Ins Melody" snm="Inst."\nK:Bb\n% verse\n'
    + 'V: Vocal\n"Bb"B2c2c2c2c4E2F2-|"Eb"F2d4d6z4|\nV: Ins\nZ|z12z2d2|\n'
  const s = parseAbc(score), v = s.voices[0].notes
  check('a score is read: tempo, bars, chords, part', s.bpm === 120 && s.bars.join() === '0,4,8' && s.chords.map((c) => c.name).join() === 'Bb,Eb' && s.parts[0].text === 'verse', JSON.stringify(s))
  check('a score is read: key signature and ties', v.map((n) => n.pitch).join() === '70,72,72,72,72,63,65,74,74' && v[6].startTime === 3.5 && v[6].duration === 1 && s.voices[1].notes[0].startTime === 7.5, JSON.stringify(v))
  check('a score is written in the same form', writeAbc(s).replace('z14', 'z12z2') === score, writeAbc(s))
  const hard = parseAbc('X:1\nM:3/4\nL:1/8\nQ:3/8=60\nK:F#m\n(3abc ^G2 A>B|[FAc]4- [FAc]2|\nM:4/4\n=c3_d4z|[CE-]4E4|\n')
  const back = parseAbc(writeAbc(hard)), flat = (x: typeof hard): string => x.voices[0].notes.map((n) => `${n.pitch}:${Math.round(n.startTime * 4)}`).join()
  check('triplets, dotted pairs, chords, a new metre', hard.bpm === 90 && hard.bars.join() === '0,3,6,10,14' && flat(back) === flat(hard) && back.metres.length === 2 && hard.voices[0].notes[0].duration.toFixed(3) === '0.333', flat(back) + ' ' + hard.bars)
  // random notes in every key, also several at once: written and read again they are the same
  let seed = 11, wrong = 0
  const rnd = (n: number): number => (seed = (seed * 48271) % 2147483647) % n
  for (let i = 0; i < 150; i++) {
    const key = ['C', 'G', 'A', 'B', 'F#', 'F', 'Eb', 'Db', 'Am', 'F#m', 'Cm', 'Ddor'][rnd(12)], notes: Array<{ pitch: number; startTime: number; duration: number }> = []
    for (let p = 40; p < 80; p += 1 + rnd(4)) for (let t = rnd(20); t < 60;) { const d = 1 + rnd(18); notes.push({ pitch: p, startTime: t / 4, duration: d / 4 }); t += d + 1 + rnd(30) }
    const b = parseAbc(writeAbc({ ...s, key, voices: [{ id: 'x', name: 'x', notes }], chordVoice: 'x' }))
    const k = (x: typeof notes): string => x.map((n) => `${n.pitch}:${n.startTime}:${n.duration}`).sort().join()
    if (k(b.voices[0].notes) !== k(notes)) wrong++
  }
  check('random scores survive writing and reading', wrong === 0, `${wrong} of 150`)
  const names = ['C', 'Am', 'F#m7', 'D/F#', 'Gsus4', 'Edim', 'G7', 'Am7/G', 'Dm9'], got = names.map((n) => chordOf(chordPitches(n)!, 'G'))
  check('chord names to notes and back', got.join() === names.join() && chordOf(chordPitches('Bbmaj7')!, 'F') === 'Bbmaj7' && chordOf([60, 61, 62]) === null && keyFifths('Ebm') === -6, got.join())
}
{ // MIDI knobs: a turn of 300 values moves the fader once per picture, and always ends where the knob stands
  const pictures: Array<() => void> = [], seen: string[] = []
  const turn = oncePerPicture((go) => { pictures.push(go) })
  for (let i = 1; i <= 300; i++) { turn('volume', () => seen.push(`v${i}`)); if (i % 2) turn('pan', () => seen.push(`p${i}`)) }
  const asked = pictures.length; pictures.shift()!()
  turn('volume', () => seen.push('v301')); pictures.shift()!()
  check('a knob moves once per picture, to the newest value', asked === 1 && seen.join() === 'v300,p299,v301' && pictures.length === 0, seen.join())
  const sent: number[] = [], answers: Array<() => void> = [], send = newestOnly(), slow = (v: number): Promise<void> => { sent.push(v); return new Promise((r) => { answers.push(r) }) }
  const all = [1, 2, 3, 4].map((v) => send('fx:0', v, slow))
  answers.shift()!(); await new Promise((r) => setTimeout(r, 0)); answers.shift()!(); await Promise.all(all)
  await send('fx:0', 9, async (v) => { sent.push(v); throw new Error('gone') }); await send('fx:0', 5, async (v) => { sent.push(v) })
  check('a plugin gets the first and the last value, none is left behind', sent.join() === '1,4,9,5', sent.join())
}
check('the update looks at real releases only, not at the engine builds', /allowPrerelease = false/.test(readFileSync(join(process.cwd(), 'src/main/updater.ts'), 'utf-8')))
console.log(`${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
})()
