// Short song lines to sing for the training, written for this app: low and calm first, then higher and stronger.
export const PHRASES: Record<string, string[]> = {
  en: ['Quiet is the night, and I am walking home', 'Every light is low, and the river moves so slow', 'Tell me where you are, I will find you in the dark',
    'Oh, I hear the music playing in the rain', 'We are dancing in the street till the morning comes', 'Hold me now, never let me go',
    'I am free, I am flying over the sea', 'Shine on me, shine on me tonight'],
  de: ['Leise ist die Nacht, und ich gehe nach Haus', 'Alle Lichter sind klein, und der Fluss zieht vorbei', 'Sag mir, wo du bist, ich finde dich im Dunkeln',
    'Oh, ich höre die Musik im Regen', 'Wir tanzen auf der Straße, bis der Morgen kommt', 'Halt mich fest, lass mich nie mehr los',
    'Ich bin frei, ich fliege über das Meer', 'Schein für mich, schein für mich heut Nacht'],
  es: ['Calla la noche y yo camino a casa', 'La luz es suave y el río va despacio', 'Dime dónde estás, te encuentro en la oscuridad',
    'Oh, oigo la música bajo la lluvia', 'Bailamos en la calle hasta la mañana', 'Abrázame, no me dejes ir',
    'Soy libre, vuelo sobre el mar', 'Brilla para mí, brilla esta noche'],
  fr: ['La nuit est calme et je rentre chez moi', 'Les lumières sont basses, la rivière passe', 'Dis-moi où tu es, je te trouve dans le noir',
    'Oh, j’entends la musique sous la pluie', 'On danse dans la rue jusqu’au matin', 'Serre-moi fort, ne me laisse jamais',
    'Je suis libre, je vole sur la mer', 'Brille pour moi, brille cette nuit'],
  it: ['La notte è calma e io torno a casa', 'La luce è bassa e il fiume va piano', 'Dimmi dove sei, ti trovo nel buio',
    'Oh, sento la musica nella pioggia', 'Balliamo per la strada fino al mattino', 'Stringimi forte, non lasciarmi mai',
    'Io sono qui e volo sopra il mare', 'Brilla per me, brilla stanotte'],
  pt: ['A noite é calma e eu volto para casa', 'A luz é baixa e o rio vai devagar', 'Diz onde você está, eu te encontro no escuro',
    'Oh, eu ouço a música na chuva', 'Dançamos na rua até de manhã', 'Me abraça forte, não me deixe ir',
    'Eu sou livre e voo sobre o mar', 'Brilha para mim, brilha esta noite'],
  ru: ['Тихая ночь, и я иду домой', 'Гаснут огни, и река течёт', 'Скажи мне, где ты, я найду тебя в темноте',
    'О, я слышу музыку под дождём', 'Мы танцуем на улице до утра', 'Обними меня, не отпускай',
    'Я лечу, я лечу над морем', 'Свети мне, свети этой ночью'],
  zh: ['夜晚很安静，我慢慢走回家', '灯光很温柔，河水轻轻流', '告诉我你在哪里，我会找到你', '哦，我听见雨中的音乐',
    '我们在街上跳舞，一直到天亮', '抱紧我，永远不要放手', '我自由了，我飞过大海', '为我闪亮吧，在今夜闪亮'],
}
export const phrasesFor = (lang: string | undefined): string[] => PHRASES[(lang ?? 'en').toLowerCase().split('-')[0]] ?? PHRASES.en
export const PHRASES_LEAST = 3                    // as many the server wants at least

// An idea of a melody for each line: semitones above the lowest note of the line, and the length of each note in seconds.
const TUNES: Array<Array<[number, number]>> = [
  [[0, .4], [0, .4], [2, .4], [4, .8], [2, .4], [0, .8]],
  [[4, .4], [4, .4], [2, .4], [0, .8], [2, .4], [4, .9]],
  [[0, .4], [4, .4], [5, .4], [7, .8], [5, .4], [4, .9]],
  [[7, .9], [5, .4], [4, .4], [5, .4], [2, .4], [0, .9]],
  [[0, .3], [2, .3], [4, .3], [4, .6], [7, .6], [5, .4], [4, .9]],
  [[7, .6], [9, .6], [7, .9], [5, .4], [4, .4], [2, .9]],
  [[0, .5], [4, .5], [7, .9], [9, .5], [7, .5], [4, .9]],
  [[7, .6], [9, .5], [12, .9], [9, .5], [7, .5], [7, 1]],
]
const UP = [2, 2, 3, 4, 5, 5, 7, 7]               // how far above the speaking voice (MIDI) a line starts

/** the melody idea of line `i` for a voice that speaks at `speaking` (MIDI): [note, seconds] */
export const tuneFor = (i: number, speaking: number): Array<[number, number]> => {
  const down = speaking >= 53 ? 3 : 0             // a high voice does not have as much room above
  return TUNES[i % TUNES.length].map(([n, s]) => [speaking + UP[i % UP.length] - down + n, s])
}
