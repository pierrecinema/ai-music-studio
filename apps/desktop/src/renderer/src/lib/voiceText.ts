import { tr, trf } from '../i18n/tr'
import { voiceLine } from './voiceLine'

/** voiceLine() in the language chosen in Settings */
export const voiceText = (text: string, short = false): string => voiceLine(tr, trf, text, short)
