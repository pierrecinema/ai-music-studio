// The volume a new track starts with (Settings → Audio → New tracks). Kept on this computer.
export const START_VOLUME = 0.8                 // −1.9 dB, as it always was
const KEY = 'ams-track-volume'

export function newTrackVolume(): number {
  try {
    const raw = localStorage.getItem(KEY)
    const v = raw === null ? NaN : Number(raw)
    return Number.isFinite(v) && v >= 0 && v <= 1 ? v : START_VOLUME
  } catch { return START_VOLUME }
}

export function setNewTrackVolume(v: number): void {
  try { localStorage.setItem(KEY, String(v)) } catch { /* no storage */ }
}
