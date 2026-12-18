// Word lists for speech cues (English, Russian, Armenian).

export const FILLERS_1 = new Set([
  'um', 'umm', 'uh', 'uhh', 'erm', 'er', 'ah', 'hmm', 'mm', 'like',
  'ну', 'э', 'ээ', 'эээ', 'эм', 'мм', 'типа', 'короче', 'вот',
  'էէ', 'ըը', 'էհ', 'ասենք', 'ուղղակի',
]);
export const FILLERS_2 = ['i mean', 'you know', 'kind of', 'sort of', 'как бы', 'в общем', 'так сказать', 'это самое'];

export const HEDGES_1 = new Set([
  'honestly', 'frankly', 'basically', 'probably', 'maybe', 'perhaps', 'apparently', 'supposedly', 'literally',
  'кажется', 'наверное', 'возможно', 'вроде', 'пожалуй', 'по-моему', 'видимо', 'откровенно',
  'երևի', 'կարծես', 'հավանաբար', 'գուցե',
]);
export const HEDGES_2 = [
  'to be fair', 'i think', 'i guess', 'i believe', 'i suppose', 'to be honest', 'as far as', 'if i recall', 'more or less',
  'я думаю', 'мне кажется', 'по правде', 'честно говоря', 'если честно', 'я считаю', 'более или менее',
  'կարծում եմ', 'իմ կարծիքով',
];

export const CORRECTIONS_2 = ['no wait', 'i meant', 'or rather', 'let me rephrase', 'то есть', 'вернее', 'точнее', 'в смысле', 'нет подожди', 'այսինքն'];
export const CORRECTIONS_1 = new Set(['rather', 'sorry', 'вернее', 'точнее', 'այսինքն']);

export function norm(word: string): string {
  return word.toLowerCase().replace(/[^\p{L}\p{N}'-]/gu, '').replace(/^-+|-+$/g, '');
}
