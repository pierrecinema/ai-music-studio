// The sentences read for My Voice, in the language of the app. Short, easy to read aloud, with many different sounds
// and a few questions and exclamations so that the voice is heard in different moods. Other languages fall back to English.

export const SENTENCES: Record<string, string[]> = {
  en: [
    'The quick brown fox jumps over the lazy dog.',
    'Tonight I will sing my new song in the studio.',
    'A song is like a letter to the future.',
    'In summer we drive to the sea and play music out loud.',
    'Can you still hear me when it gets very quiet?',
    'One, two, three, four, five, six, seven, eight.',
    'Wow, that was louder than I thought!',
    'Please read this slowly, and then once more with a smile.',
  ],
  de: [
    'Der schnelle braune Fuchs springt über den faulen Hund.',
    'Heute Abend singe ich meinen neuen Song im Studio.',
    'Ein Lied ist wie ein Brief an die Zukunft.',
    'Im Sommer fahren wir ans Meer und hören laut Musik.',
    'Kannst du mich hören, auch wenn es ganz leise wird?',
    'Eins, zwei, drei, vier, fünf, sechs, sieben, acht.',
    'Wow, das war viel lauter, als ich dachte!',
    'Bitte lies das langsam vor, und dann noch einmal mit einem Lächeln.',
  ],
  es: [
    'El veloz zorro marrón salta sobre el perro perezoso.',
    'Esta noche cantaré mi nueva canción en el estudio.',
    'Una canción es como una carta al futuro.',
    'En verano vamos al mar y ponemos la música bien alta.',
    '¿Todavía me oyes cuando todo se queda muy callado?',
    'Uno, dos, tres, cuatro, cinco, seis, siete, ocho.',
    '¡Vaya, eso sonó mucho más fuerte de lo que pensaba!',
    'Por favor, lee esto despacio y luego otra vez con una sonrisa.',
  ],
  fr: [
    'Le rapide renard brun saute par-dessus le chien paresseux.',
    'Ce soir, je chanterai ma nouvelle chanson au studio.',
    'Une chanson est comme une lettre adressée au futur.',
    "En été, nous allons à la mer et nous écoutons la musique à fond.",
    "Tu m'entends encore quand tout devient très silencieux ?",
    'Un, deux, trois, quatre, cinq, six, sept, huit.',
    "Oh là là, c'était bien plus fort que je ne pensais !",
    "Lis ceci lentement, puis encore une fois avec un sourire.",
  ],
  it: [
    'La rapida volpe marrone salta sopra il cane pigro.',
    'Stasera canterò la mia nuova canzone in studio.',
    'Una canzone è come una lettera al futuro.',
    "In estate andiamo al mare e ascoltiamo la musica a tutto volume.",
    'Mi senti ancora quando tutto diventa molto silenzioso?',
    'Uno, due, tre, quattro, cinque, sei, sette, otto.',
    'Wow, era molto più forte di quanto pensassi!',
    'Per favore, leggi questo lentamente e poi ancora una volta con un sorriso.',
  ],
  pt: [
    'A rápida raposa marrom pula sobre o cão preguiçoso.',
    'Hoje à noite vou cantar a minha nova música no estúdio.',
    'Uma canção é como uma carta para o futuro.',
    'No verão vamos para o mar e ouvimos música bem alto.',
    'Você ainda me ouve quando tudo fica muito quieto?',
    'Um, dois, três, quatro, cinco, seis, sete, oito.',
    'Uau, isso foi muito mais alto do que eu pensava!',
    'Por favor, leia isto devagar e depois mais uma vez com um sorriso.',
  ],
  ru: [
    'Быстрая коричневая лиса перепрыгивает через ленивую собаку.',
    'Сегодня вечером я спою свою новую песню в студии.',
    'Песня — это как письмо в будущее.',
    'Летом мы едем к морю и слушаем музыку погромче.',
    'Ты меня ещё слышишь, когда становится совсем тихо?',
    'Раз, два, три, четыре, пять, шесть, семь, восемь.',
    'Ого, это было намного громче, чем я думал!',
    'Пожалуйста, прочитай это медленно, а потом ещё раз с улыбкой.',
  ],
  zh: [
    '敏捷的棕色狐狸跳过了那只懒狗。',
    '今天晚上我要在录音室里唱我的新歌。',
    '一首歌就像写给未来的一封信。',
    '夏天我们去海边，把音乐开得很大声。',
    '当四周变得很安静时，你还能听到我吗？',
    '一、二、三、四、五、六、七、八。',
    '哇，这比我想的要响多了！',
    '请慢慢地读一遍，然后微笑着再读一遍。',
  ],
}

/** the sentences for a language code like "de" or "de-CH" (English if there is no list for it) */
export function sentencesFor(lang: string | undefined): string[] {
  const code = (lang ?? 'en').toLowerCase().split('-')[0]
  return SENTENCES[code] ?? SENTENCES.en
}

/** what is sung in the optional step (a few notes, no words needed) */
export const SING_HINT: Record<string, string> = {
  en: 'Sing "ah" slowly: a low note, a middle note, a high note, and back down. About 20 seconds. It does not matter if the notes are right: just sing.',
  de: 'Singe „aah“ langsam: ein tiefer Ton, ein mittlerer, ein hoher, und wieder nach unten. Etwa 20 Sekunden. Es ist egal, ob die Töne stimmen: einfach singen.',
  es: 'Canta «aah» despacio: una nota grave, una media, una aguda y otra vez hacia abajo. Unos 20 segundos. No importa si las notas son correctas.',
  fr: 'Chante « aah » lentement : une note grave, une moyenne, une aiguë, puis redescends. Environ 20 secondes. Peu importe si les notes sont justes.',
  it: 'Canta «aah» lentamente: una nota bassa, una media, una alta e poi di nuovo giù. Circa 20 secondi. Non importa se le note sono giuste.',
  pt: 'Cante «aah» devagar: uma nota grave, uma média, uma aguda e depois desça de novo. Cerca de 20 segundos. Não importa se as notas estão certas.',
  ru: 'Пропой «а-а-а» медленно: низкая нота, средняя, высокая и обратно вниз. Около 20 секунд. Неважно, правильные ли ноты.',
  zh: '慢慢地唱“啊”：一个低音、一个中音、一个高音，再唱回低音。大约20秒。音准不重要。',
}
export const singHintFor = (lang: string | undefined): string => SING_HINT[(lang ?? 'en').toLowerCase().split('-')[0]] ?? SING_HINT.en
