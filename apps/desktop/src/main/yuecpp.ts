// YuE2 for remixes (Settings → AI Engines), run by yue2.cpp on graphics cards of any make: the program of this project's workflow
// yue2-cpp.yml and the model files from Hugging Face (cpp-model.ts). The model is for non-commercial use only (CC BY-NC 4.0): a paid version
// of the app leaves it out. Server part: services/yue2_cpp.py
import { cppEngine } from './cpp-model'
import { YUE_BUILD, YUE_GB, YUE_MODELS, YUE_NOTICE, YUE_PROGRAM_URL, yueModelUrl } from './yuecpp-files'

export const yue = cppEngine({
  name: 'YuE2', program: 'yue2.cpp', folder: 'yue2-cpp', exe: 'yue-server', build: YUE_BUILD, programUrl: YUE_PROGRAM_URL,
  files: YUE_MODELS, fileUrl: yueModelUrl, gb: YUE_GB, notice: YUE_NOTICE, done: 'YuE2 is installed. Choose it as the model in Create → Remix.'
})
