import type { Lang } from './types';

const EN = {
  appName: 'INTERVIEW SCOPE',
  tagline: 'Behavioural observation terminal',
  navBriefing: 'Briefing', navScan: 'Scan', navObserve: 'Observation', navPoly: 'Polygraph', navDossier: 'Dossier',
  sound: 'SOUND', on: 'ON', off: 'OFF',
  newCase: 'NEW CASE',
  video: 'Interview video',
  dropHint: 'Drop an mp4, webm or mov file here, or click to choose',
  howTitle: 'How it works', tipsTitle: 'For a good result',
  howSteps: ['Pick a video and press Begin. Everything is processed in this browser.', 'The scan measures face, hands, voice and speech frame by frame.', 'The first calm 20–30 s become the person’s own baseline.', 'Strong deviations from that baseline become key moments, a polygraph chart and a dossier with a verdict.'] as string[],
  tips: ['Face visible and lit, looking roughly at the camera', 'One person in frame, clear speech, no music', '1–5 minutes is ideal; the first run downloads ~300 MB of models'] as string[],
  ctlMesh: 'MESH', exportFailed: 'Export failed',
  recNote: 'The replay is recorded in real time, so it takes as long as the video plus the pauses. Keep this tab open and visible until it finishes.',
  shortNote: 'Short footage after calibration: the score was pulled toward the middle (certainty {p}%). Over 2 minutes of video gives a firmer verdict.',
  checking: 'Checking the video…', badVideo: 'Chrome cannot play this file. Export it as MP4 (H.264) and try again.', tooLong: 'Over 15 minutes: analysis will be slow and fewer frames per second are checked.', tooShort: 'Under 15 seconds: too short to measure a calm baseline; results will be weak.', estTime: 'EST. ANALYSIS',
  topic: 'Interview topic',
  topicPh: 'e.g. Career history, community memories',
  codename: 'Subject codename',
  regen: 'NEW',
  speechLang: 'Speech language',
  langEn: 'English', langRu: 'Russian', langHy: 'Armenian', langAuto: 'Auto-detect',
  moments: 'Key moments',
  start: 'BEGIN ANALYSIS',
  localOnly: 'Processing stays in this browser. No faces are identified, searched or stored.',
  textSource: 'Observation texts',
  srcTemplates: 'templates (src/cues.ts)',
  srcClaude: 'Claude API (key from .env)',
  stages: {
    audio: 'Audio extraction', transcript: 'Speech transcription', face: 'Facial mesh', body: 'Hands & pose',
    voice: 'Voice analysis', baseline: 'Baseline calibration', events: 'Event search',
  } as Record<string, string>,
  scanning: 'SCANNING', eventLog: 'EVENT LOG', telemetry: 'TELEMETRY',
  framesLabel: 'frames', faceLock: 'face lock', words: 'words',
  freeze: 'FREEZE FRAME', crop: 'CROP',
  closeUp: 'CLOSE-UP', of: 'OF', observation: 'OBSERVATION', possibleMeaning: 'POSSIBLE MEANING',
  disclaimerLine: 'Verdict is based on deviations from baseline, not proof.',
  resumes: 'Interview resumes in', paused: 'Paused',
  monitoring: 'MONITORING', nextEvent: 'Next event', noEvents: 'No events above threshold.',
  deviation: 'deviation from baseline',
  sensors: { pitch: 'VOICE PITCH', blink: 'BLINKS / MIN', gaze: 'GAZE OFFSET', tension: 'FACE TENSION' } as Record<string, string>,
  audioLevel: 'AUDIO LEVEL',
  keys: 'SPACE pause · ← → events · M mesh · H HUD',
  answerAt: 'Answer at',
  lanes: { loudness: 'LOUDNESS', pitch: 'PITCH', brows: 'BROWS', blinks: 'BLINKS', gaze: 'GAZE', hands: 'HANDS', pauses: 'PAUSES' } as Record<string, string>,
  polyHint: 'Wheel: zoom · drag: pan · click a marker to open the moment',
  baselineLbl: 'baseline',
  classified: 'CLASSIFIED // ANALYSIS ONLY',
  dossier: 'DOSSIER', subject: 'Subject', topicLbl: 'Topic', duration: 'Duration', analysed: 'Analysed',
  baselineWin: 'Baseline window', channels: 'CHANNELS', channel: 'Channel', norm: 'Baseline', peak: 'Peak', at: 'at',
  eventsTitle: 'KEY MOMENTS', frequent: 'MOST FREQUENT SIGNALS',
  finalLine: 'Based on how often and how strongly the subject deviated from their baseline. Not proof.',
  verdictTitle: 'VERDICT', verdictIndex: 'Stress index',
  verdict: { lying: 'LYING', unclear: 'UNCLEAR', truthful: 'NOT LYING' } as Record<string, string>,
  exportPng: 'PNG REPORT', exportPdf: 'PDF REPORT', exportJson: 'JSON DATA', exportWebm: 'WEBM REPLAY',
  recording: 'Recording replay', cancel: 'CANCEL',
  chan: {
    loudness: 'Loudness', pitch: 'Voice pitch', jitter: 'Jitter', speech_rate: 'Speech rate', pauses: 'Pauses (longest)',
    blink_rate: 'Blink rate', brow_inner: 'Inner brow raise', gaze: 'Gaze offset', head_turn: 'Head turn', hand_face: 'Hand-to-face touches',
  } as Record<string, string>,
  noKey: 'no key', claudeOn: 'Claude texts', claudeWait: 'Claude is writing observations…',
  errorTitle: 'ANALYSIS ERROR', retry: 'BACK TO BRIEFING', retrySame: 'RETRY THIS VIDEO', abort: 'ABORT SCAN', overall: 'OVERALL', elapsed: 'elapsed', eta: 'left ≈', firstRun: 'First run downloads the models (~300 MB). Later runs start faster.',
  needVideo: 'Load a video first.',
  noFace: 'No face found in this video. Face cues are skipped; voice and speech still work.',
};

type Dict = typeof EN;

const RU: Dict = {
  ...EN,
  tagline: 'Терминал поведенческого наблюдения',
  navBriefing: 'Брифинг', navScan: 'Сканирование', navObserve: 'Наблюдение', navPoly: 'Полиграф', navDossier: 'Досье',
  sound: 'ЗВУК', on: 'ВКЛ', off: 'ВЫКЛ',
  newCase: 'НОВОЕ ДЕЛО',
  video: 'Видео интервью',
  dropHint: 'Перетащите файл mp4, webm или mov сюда или нажмите, чтобы выбрать',
  howTitle: 'Как это работает', tipsTitle: 'Чтобы результат был точнее',
  howSteps: ['Выберите видео и нажмите «Начать». Всё обрабатывается в этом браузере.', 'Скан покадрово измеряет лицо, руки, голос и речь.', 'Первые спокойные 20–30 с становятся личной нормой человека.', 'Сильные отклонения от нормы становятся ключевыми моментами, графиком полиграфа и досье с вердиктом.'],
  tips: ['Лицо видно и освещено, взгляд примерно в камеру', 'В кадре один человек, речь чёткая, без музыки', 'Идеально 1–5 минут; первый запуск скачивает ~300 МБ моделей'],
  ctlMesh: 'СЕТКА', exportFailed: 'Экспорт не удался',
  recNote: 'Запись идёт в реальном времени: она длится столько же, сколько видео плюс паузы. Не закрывайте и не сворачивайте эту вкладку до конца.',
  shortNote: 'Мало видео после калибровки: оценка сдвинута к середине (уверенность {p}%). Для более твёрдого вердикта нужно видео длиннее 2 минут.',
  checking: 'Проверяю видео…', badVideo: 'Chrome не может воспроизвести этот файл. Сохраните его как MP4 (H.264) и попробуйте снова.', tooLong: 'Больше 15 минут: анализ будет долгим, и кадров в секунду проверяется меньше.', tooShort: 'Меньше 15 секунд: слишком мало, чтобы измерить спокойную норму; результат будет слабым.', estTime: 'ОЦЕНКА ВРЕМЕНИ',
  topic: 'Тема интервью',
  topicPh: 'например: карьера, воспоминания о районе',
  codename: 'Кодовое имя объекта',
  regen: 'НОВОЕ',
  speechLang: 'Язык речи',
  langEn: 'Английский', langRu: 'Русский', langHy: 'Армянский', langAuto: 'Авто',
  moments: 'Ключевых моментов',
  start: 'НАЧАТЬ АНАЛИЗ',
  localOnly: 'Обработка идёт только в этом браузере. Лица не распознаются, не ищутся и не сохраняются.',
  textSource: 'Тексты наблюдений',
  srcTemplates: 'шаблоны (src/cues.ts)',
  srcClaude: 'Claude API (ключ из .env)',
  stages: {
    audio: 'Извлечение аудио', transcript: 'Расшифровка речи', face: 'Сетка лица', body: 'Руки и поза',
    voice: 'Голос', baseline: 'Калибровка базовой линии', events: 'Поиск событий',
  },
  scanning: 'СКАНИРОВАНИЕ', eventLog: 'ЖУРНАЛ СОБЫТИЙ', telemetry: 'ТЕЛЕМЕТРИЯ',
  framesLabel: 'кадров', faceLock: 'захват лица', words: 'слов',
  freeze: 'СТОП-КАДР', crop: 'КРОП',
  closeUp: 'КРУПНЫЙ ПЛАН', of: 'ИЗ', observation: 'НАБЛЮДЕНИЕ', possibleMeaning: 'ВОЗМОЖНОЕ ЗНАЧЕНИЕ',
  disclaimerLine: 'Вердикт строится по отклонениям от нормы и не является доказательством.',
  resumes: 'Интервью продолжится через', paused: 'Пауза',
  monitoring: 'МОНИТОРИНГ', nextEvent: 'Следующее событие', noEvents: 'Нет событий выше порога.',
  deviation: 'отклонение от нормы',
  sensors: { pitch: 'ВЫСОТА ГОЛОСА', blink: 'МОРГАНИЙ / МИН', gaze: 'СМЕЩЕНИЕ ВЗГЛЯДА', tension: 'НАПРЯЖЕНИЕ ЛИЦА' },
  audioLevel: 'УРОВЕНЬ ЗВУКА',
  keys: 'ПРОБЕЛ пауза · ← → события · M сетка · H HUD',
  answerAt: 'Ответ на',
  lanes: { loudness: 'ГРОМКОСТЬ', pitch: 'ВЫСОТА', brows: 'БРОВИ', blinks: 'МОРГАНИЯ', gaze: 'ВЗГЛЯД', hands: 'РУКИ', pauses: 'ПАУЗЫ' },
  polyHint: 'Колесо: масштаб · перетаскивание: сдвиг · клик по метке открывает момент',
  baselineLbl: 'норма',
  dossier: 'ДОСЬЕ', subject: 'Объект', topicLbl: 'Тема', duration: 'Длительность', analysed: 'Анализ',
  baselineWin: 'Окно нормы', channels: 'КАНАЛЫ', channel: 'Канал', norm: 'Норма', peak: 'Пик', at: 'на',
  eventsTitle: 'КЛЮЧЕВЫЕ МОМЕНТЫ', frequent: 'САМЫЕ ЧАСТЫЕ СИГНАЛЫ',
  finalLine: 'По тому, как часто и сильно объект отклонялся от своей нормы. Не является доказательством.',
  verdictTitle: 'ВЕРДИКТ', verdictIndex: 'Индекс напряжения',
  verdict: { lying: 'ЛЖЁТ', unclear: 'НЕ ЯСНО', truthful: 'НЕ ЛЖЁТ' },
  exportPng: 'ОТЧЁТ PNG', exportPdf: 'ОТЧЁТ PDF', exportJson: 'ДАННЫЕ JSON', exportWebm: 'ЗАПИСЬ WEBM',
  recording: 'Запись просмотра', cancel: 'ОТМЕНА',
  chan: {
    loudness: 'Громкость', pitch: 'Высота голоса', jitter: 'Дрожание (jitter)', speech_rate: 'Темп речи', pauses: 'Паузы (самая длинная)',
    blink_rate: 'Частота морганий', brow_inner: 'Подъём бровей', gaze: 'Смещение взгляда', head_turn: 'Поворот головы', hand_face: 'Касания лица',
  },
  noKey: 'нет ключа', claudeOn: 'тексты Claude', claudeWait: 'Claude пишет наблюдения…',
  errorTitle: 'ОШИБКА АНАЛИЗА', retry: 'НАЗАД К БРИФИНГУ', retrySame: 'ПОВТОРИТЬ С ЭТИМ ВИДЕО', abort: 'ОСТАНОВИТЬ', overall: 'ВСЕГО', elapsed: 'прошло', eta: 'осталось ≈', firstRun: 'Первый запуск скачивает модели (~300 МБ). Дальше старт быстрее.',
  needVideo: 'Сначала загрузите видео.',
  noFace: 'Лицо в видео не найдено. Сигналы лица пропущены, голос и речь анализируются.',
};

let current: Lang = (localStorage.getItem('is.lang') as Lang) || 'en';
const listeners = new Set<() => void>();

export function lang(): Lang {
  return current;
}
export function setLang(l: Lang) {
  current = l;
  localStorage.setItem('is.lang', l);
  document.documentElement.lang = l;
  listeners.forEach((f) => f());
}
export function onLang(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}
export function t(): Dict {
  return current === 'ru' ? RU : EN;
}

const UNITS_RU: Record<string, string> = {
  'words/s': 'слов/с', 'blinks/min': 'морг./мин', blinks: 'морганий', touches: 'касаний', fillers: 'паразитов',
  phrases: 'фраз', repeats: 'повторов', fixes: 'исправлений', cycles: 'циклов', s: 'с', 'Hz': 'Гц', '/min': '/мин', 'dBFS': 'дБFS',
};
/** unit label in the current UI language */
export function unit(u: string): string {
  return current === 'ru' ? UNITS_RU[u] ?? u : u;
}

export function fmtTime(s: number, ms = false): string {
  if (!Number.isFinite(s)) s = 0;
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  const whole = Math.floor(sec);
  const base = `${String(m).padStart(2, '0')}:${String(whole).padStart(2, '0')}`;
  return ms ? `${base}.${String(Math.floor((sec - whole) * 10))}` : base;
}
