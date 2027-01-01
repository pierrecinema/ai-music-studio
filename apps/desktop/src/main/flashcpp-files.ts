// Which files ACE Music v1 Flash needs (flashcpp.ts). No Electron here: this is tested.
import { BUILD_REPO } from './acecpp-files'

/** the program: count up together with BUILD in acemusic-cpp.yml */
export const FLASH_BUILD = '1'
export const FLASH_PROGRAM_URL = `https://github.com/${BUILD_REPO}/releases/download/acemusic-cpp-53bc029d-${FLASH_BUILD}/acemusic-windows-x64.zip`
const REPO = 'Serveurperso/ACE-Music-V1-Flash-GGUF'
export const FLASH_MODELS = [
  { name: 'ACE-Music-V1-Flash-lm-Q5_K_M.gguf', bytes: 1451769184 },
  { name: 'ACE-Music-V1-Flash-dit-Q5_K_M.gguf', bytes: 2213216672 },
  { name: 'ACE-Music-V1-Flash-decoder-F32.gguf', bytes: 724339840 }
]
export const FLASH_GB = 4.4
export const flashModelUrl = (name: string): string => `https://huggingface.co/${REPO}/resolve/main/${name}`
