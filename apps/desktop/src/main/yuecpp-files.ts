// Which files YuE2 needs (yuecpp.ts). No Electron here: this is tested.
import { BUILD_REPO } from './acecpp-files'

/** the program: count up together with BUILD in yue2-cpp.yml */
export const YUE_BUILD = '1'
export const YUE_PROGRAM_URL = `https://github.com/${BUILD_REPO}/releases/download/yue2-cpp-6958f1ed-${YUE_BUILD}/yue2-windows-x64.zip`
const REPO = 'Serveurperso/YuE2-GGUF', REVISION = 'e630f2b8f6aedf8254c3186438633c1b5eeaf80a'
export const YUE_MODELS = [
  { name: 'YuE2-3B-Q5_K_M.gguf', bytes: 2622936832 },
  { name: 'YuE2-Vae-F32.gguf', bytes: 530497344 }
]
export const YUE_GB = 3.2
/** stays next to the model files */
export const YUE_NOTICE = `YuE2 (model files from https://huggingface.co/${REPO})\nLicence: Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0), https://creativecommons.org/licenses/by-nc/4.0/\nFor non-commercial use only. The program yue2.cpp is MIT (https://github.com/ServeurpersoCom/yue2.cpp).\n`
export const yueModelUrl = (name: string): string => `https://huggingface.co/${REPO}/resolve/${REVISION}/${name}`
