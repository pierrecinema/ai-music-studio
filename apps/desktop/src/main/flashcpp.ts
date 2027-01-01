// ACE Music v1 Flash (Settings → AI Engines), run by acemusic.cpp on graphics cards of any make: the program of this project's workflow
// acemusic-cpp.yml and three model files from Hugging Face (cpp-model.ts). Server part: services/acemusic_cpp.py
import { cppEngine } from './cpp-model'
import { FLASH_BUILD, FLASH_GB, FLASH_MODELS, FLASH_PROGRAM_URL, flashModelUrl } from './flashcpp-files'

export const flash = cppEngine({
  name: 'ACE Music v1 Flash', program: 'acemusic.cpp', folder: 'acemusic-cpp', exe: 'am-server', build: FLASH_BUILD, programUrl: FLASH_PROGRAM_URL,
  files: FLASH_MODELS, fileUrl: flashModelUrl, gb: FLASH_GB, done: 'ACE Music v1 Flash is installed. Choose it as the model in Create.'
})
