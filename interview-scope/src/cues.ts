// Observation templates. Every cue has 3–4 phrasings per field and language.
// Wording is always cautious: "may indicate", "is often associated with", "possibly emphasis".
// These texts never claim anything about truthfulness.
import type { Lang, Zone } from './types';

type Variants = Record<Lang, string[]>;

export interface CueDef {
  id: string;
  zone: Zone;
  /** callout label drawn on the freeze frame */
  callout: string;
  /** caption at the bottom of the frame */
  zoneLabel: Record<Lang, string>;
  /** unit of the big number */
  unit: string;
  /** caption below the big number */
  metricLabel: Record<Lang, string>;
  /** decimals for the big number */
  digits: number;
  title: Variants;
  description: Variants;
  meaning: Variants;
}

const c = (d: CueDef) => d;

export const CUES: Record<string, CueDef> = {
  brow_inner: c({
    id: 'brow_inner', zone: 'brows', callout: 'BROW RAISE', unit: 'σ', digits: 1,
    zoneLabel: { en: 'Brow contours', ru: 'Контуры бровей' },
    metricLabel: { en: 'inner brow raise vs. baseline', ru: 'подъём внутренней части бровей от нормы' },
    title: {
      en: ['Raised eyebrows', 'Inner brows lifted', 'Brow lift', 'Brows drawn up'],
      ru: ['Поднятые брови', 'Подъём внутренних углов бровей', 'Брови вверх', 'Брови приподняты'],
    },
    description: {
      en: ['The inner ends of both brows rise well above this person’s usual position.', 'A clear lift of the inner brows, stronger than in the calm opening minutes.', 'The brows pull upward and together for a moment.'],
      ru: ['Внутренние концы бровей поднимаются заметно выше обычного для этого человека положения.', 'Чёткий подъём внутренних частей бровей, сильнее, чем в спокойном начале.', 'Брови на мгновение тянутся вверх и к центру.'],
    },
    meaning: {
      en: ['May indicate concern, effort to recall, or emphasis on a word.', 'Often associated with uncertainty, sadness or a request for understanding.', 'Possibly emphasis or a reaction to the question.'],
      ru: ['Может означать озабоченность, попытку вспомнить или акцент на слове.', 'Часто связано с неуверенностью, грустью или желанием, чтобы поняли.', 'Возможно, акцент или реакция на вопрос.'],
    },
  }),
  brow_outer: c({
    id: 'brow_outer', zone: 'brows', callout: 'BROW ARCH', unit: 'σ', digits: 1,
    zoneLabel: { en: 'Brow contours', ru: 'Контуры бровей' },
    metricLabel: { en: 'outer brow raise vs. baseline', ru: 'подъём внешней части бровей от нормы' },
    title: {
      en: ['Arched brows', 'Outer brows raised', 'Brows up and out'],
      ru: ['Брови дугой', 'Внешние углы бровей вверх', 'Брови вверх и в стороны'],
    },
    description: {
      en: ['The outer parts of the brows lift and the eyes open wider.', 'Brows arch higher than in this person’s calm baseline.', 'A short upward arch of both brows.'],
      ru: ['Внешние части бровей поднимаются, глаза открываются шире.', 'Брови выгибаются выше, чем в спокойной норме этого человека.', 'Короткий подъём бровей дугой.'],
    },
    meaning: {
      en: ['Often associated with surprise, interest or emphasis.', 'May indicate attention to a new point.', 'Possibly emphasis while making a statement.'],
      ru: ['Часто связано с удивлением, интересом или акцентом.', 'Может означать внимание к новой мысли.', 'Возможно, акцент во время утверждения.'],
    },
  }),
  forehead: c({
    id: 'forehead', zone: 'forehead', callout: 'CREASES', unit: 'σ', digits: 1,
    zoneLabel: { en: 'Forehead contours', ru: 'Контуры лба' },
    metricLabel: { en: 'forehead tension vs. baseline', ru: 'напряжение лба от нормы' },
    title: {
      en: ['Forehead creases', 'Lined forehead', 'Forehead tension', 'Brow furrow'],
      ru: ['Складки на лбу', 'Морщины на лбу', 'Напряжение лба', 'Нахмуренный лоб'],
    },
    description: {
      en: ['Horizontal lines appear across the forehead as the brows move.', 'The forehead muscles tighten more than in the opening minutes.', 'Brow movement pulls the forehead skin into creases.'],
      ru: ['Когда двигаются брови, на лбу появляются горизонтальные линии.', 'Мышцы лба напрягаются сильнее, чем в начале интервью.', 'Движение бровей собирает кожу лба в складки.'],
    },
    meaning: {
      en: ['May indicate concentration or mental effort.', 'Often associated with worry, doubt or careful thinking.', 'Possibly emphasis on what is being said.'],
      ru: ['Может означать сосредоточенность или умственное усилие.', 'Часто связано с беспокойством, сомнением или обдумыванием.', 'Возможно, акцент на сказанном.'],
    },
  }),
  blink_rate: c({
    id: 'blink_rate', zone: 'eyes', callout: 'BLINK RATE', unit: 'blinks/min', digits: 0,
    zoneLabel: { en: 'Eye contours', ru: 'Контуры глаз' },
    metricLabel: { en: 'blink rate in a 10 s window', ru: 'частота морганий за 10 с' },
    title: {
      en: ['Rapid blinking', 'Blink rate up', 'Frequent blinks'],
      ru: ['Частое моргание', 'Моргания участились', 'Много морганий'],
    },
    description: {
      en: ['Blinks come noticeably faster than in the calm baseline.', 'The blink rate climbs well above this person’s usual pace.', 'Eyes close and open more often over these seconds.'],
      ru: ['Моргания идут заметно чаще, чем в спокойной норме.', 'Частота морганий поднимается выше обычной для этого человека.', 'В эти секунды глаза закрываются заметно чаще.'],
    },
    meaning: {
      en: ['Often associated with cognitive load or stress.', 'May indicate dry eyes, bright light or tiredness.', 'Possibly heightened arousal or concentration.'],
      ru: ['Часто связано с умственной нагрузкой или стрессом.', 'Может означать сухость глаз, яркий свет или усталость.', 'Возможно, повышенное возбуждение или сосредоточенность.'],
    },
  }),
  blink_burst: c({
    id: 'blink_burst', zone: 'eyes', callout: 'BLINK BURST', unit: 'blinks', digits: 0,
    zoneLabel: { en: 'Eye contours', ru: 'Контуры глаз' },
    metricLabel: { en: 'blinks in under 2 s', ru: 'морганий меньше чем за 2 с' },
    title: {
      en: ['Blink cluster', 'Burst of blinks', 'Blink series'],
      ru: ['Серия морганий', 'Вспышка морганий', 'Моргания подряд'],
    },
    description: {
      en: ['Several blinks follow each other in quick succession.', 'A tight cluster of blinks within two seconds.', 'The eyes flutter shut several times in a row.'],
      ru: ['Несколько морганий идут одно за другим.', 'Плотная серия морганий за две секунды.', 'Глаза несколько раз подряд быстро закрываются.'],
    },
    meaning: {
      en: ['May indicate a moment of processing or a shift in thought.', 'Often associated with tension or effort.', 'Possibly a physical reaction, such as irritation of the eyes.'],
      ru: ['Может означать момент обдумывания или смену мысли.', 'Часто связано с напряжением или усилием.', 'Возможно, физическая реакция, например раздражение глаз.'],
    },
  }),
  lip_press: c({
    id: 'lip_press', zone: 'mouth', callout: 'LIP PRESS', unit: 'σ', digits: 1,
    zoneLabel: { en: 'Mouth contours', ru: 'Контуры рта' },
    metricLabel: { en: 'lip compression vs. baseline', ru: 'сжатие губ от нормы' },
    title: {
      en: ['Pressed lips', 'Lip compression', 'Lips pressed together', 'Tight lips'],
      ru: ['Сжатые губы', 'Сжатие губ', 'Губы плотно сомкнуты', 'Поджатые губы'],
    },
    description: {
      en: ['The lips press together and thin out.', 'Lips tighten into a firm line, more than in the baseline.', 'A short, firm press of the lips.'],
      ru: ['Губы сжимаются и становятся тоньше.', 'Губы смыкаются в плотную линию, сильнее, чем в норме.', 'Короткое плотное сжатие губ.'],
    },
    meaning: {
      en: ['Often associated with holding back a reaction or thinking.', 'May indicate tension, disagreement or determination.', 'Possibly a pause to choose words.'],
      ru: ['Часто связано со сдерживанием реакции или обдумыванием.', 'Может означать напряжение, несогласие или решимость.', 'Возможно, пауза, чтобы подобрать слова.'],
    },
  }),
  lip_bite: c({
    id: 'lip_bite', zone: 'mouth', callout: 'LIP ROLL', unit: 'σ', digits: 1,
    zoneLabel: { en: 'Mouth contours', ru: 'Контуры рта' },
    metricLabel: { en: 'lip roll / bite vs. baseline', ru: 'закусывание губ от нормы' },
    title: {
      en: ['Lip bite', 'Lips rolled in', 'Lip tuck'],
      ru: ['Закусывание губ', 'Губы втянуты', 'Губа закушена'],
    },
    description: {
      en: ['The lips roll inward, partly hidden from view.', 'One lip tucks in behind the teeth for a moment.', 'The mouth pulls the lips inward.'],
      ru: ['Губы втягиваются внутрь и частично скрываются.', 'Губа на мгновение заходит за зубы.', 'Рот втягивает губы внутрь.'],
    },
    meaning: {
      en: ['May indicate restraint, hesitation or self-soothing.', 'Often associated with nervousness or deep thought.', 'Possibly a habit during pauses.'],
      ru: ['Может означать сдержанность, колебание или самоуспокоение.', 'Часто связано с волнением или глубоким раздумьем.', 'Возможно, привычка во время пауз.'],
    },
  }),
  smile_asym: c({
    id: 'smile_asym', zone: 'mouth', callout: 'ASYM SMILE', unit: '%', digits: 0,
    zoneLabel: { en: 'Mouth corners', ru: 'Уголки рта' },
    metricLabel: { en: 'left/right smile difference', ru: 'разница левого и правого уголка' },
    title: {
      en: ['One-sided smile', 'Asymmetric smile', 'Half smile'],
      ru: ['Односторонняя улыбка', 'Асимметричная улыбка', 'Полуулыбка'],
    },
    description: {
      en: ['One corner of the mouth rises clearly more than the other.', 'The smile is lopsided compared with this person’s usual smile.', 'A brief smile that pulls mostly to one side.'],
      ru: ['Один уголок рта поднимается заметно выше другого.', 'Улыбка перекошена по сравнению с обычной улыбкой человека.', 'Короткая улыбка, которая тянется в основном в одну сторону.'],
    },
    meaning: {
      en: ['Often associated with irony, doubt or mixed feelings.', 'May indicate politeness rather than amusement.', 'Possibly just the natural shape of this person’s smile.'],
      ru: ['Часто связано с иронией, сомнением или смешанными чувствами.', 'Может означать вежливость, а не веселье.', 'Возможно, это просто естественная форма улыбки человека.'],
    },
  }),
  jaw: c({
    id: 'jaw', zone: 'jaw', callout: 'JAW SET', unit: 'σ', digits: 1,
    zoneLabel: { en: 'Jaw line', ru: 'Линия челюсти' },
    metricLabel: { en: 'jaw tension estimate vs. baseline', ru: 'оценка напряжения челюсти от нормы' },
    title: {
      en: ['Jaw tension', 'Set jaw', 'Tight jaw'],
      ru: ['Напряжение челюсти', 'Сжатая челюсть', 'Челюсть напряжена'],
    },
    description: {
      en: ['The lower face tightens; the jaw and chin look set.', 'Chin and mouth muscles firm up more than in the baseline.', 'The jaw holds still with a pushed-up chin.'],
      ru: ['Нижняя часть лица напрягается, челюсть и подбородок застывают.', 'Мышцы подбородка и рта твердеют сильнее, чем в норме.', 'Челюсть неподвижна, подбородок поджат.'],
    },
    meaning: {
      en: ['May indicate determination, irritation or effort.', 'Often associated with suppressed tension.', 'Possibly concentration on a difficult point.'],
      ru: ['Может означать решимость, раздражение или усилие.', 'Часто связано со сдерживаемым напряжением.', 'Возможно, сосредоточенность на трудном моменте.'],
    },
  }),
  micro: c({
    id: 'micro', zone: 'mouth', callout: 'MICRO FLASH', unit: 's', digits: 2,
    zoneLabel: { en: 'Full face mesh', ru: 'Сетка всего лица' },
    metricLabel: { en: 'duration of the flash', ru: 'длительность вспышки' },
    title: {
      en: ['Micro-expression', 'Brief expression flash', 'Fleeting expression'],
      ru: ['Микровыражение', 'Короткая вспышка мимики', 'Мимолётное выражение'],
    },
    description: {
      en: ['An expression appears and disappears in under half a second.', 'A fast flicker of facial muscles, then back to neutral.', 'A very short change in expression between words.'],
      ru: ['Выражение появляется и исчезает меньше чем за полсекунды.', 'Быстрое движение мышц лица и возврат к нейтральному.', 'Очень короткая смена выражения между словами.'],
    },
    meaning: {
      en: ['May indicate a quick emotional reaction that was not held.', 'Often associated with a passing thought or feeling.', 'Possibly a speech movement or a tracking artefact.'],
      ru: ['Может означать быструю эмоциональную реакцию, которая не задержалась.', 'Часто связано с мимолётной мыслью или чувством.', 'Возможно, движение речи или погрешность трекинга.'],
    },
  }),
  gaze_shift: c({
    id: 'gaze_shift', zone: 'eyes', callout: 'GAZE SHIFT', unit: '%', digits: 0,
    zoneLabel: { en: 'Iris tracking', ru: 'Трекинг радужки' },
    metricLabel: { en: 'iris offset, % of eye width', ru: 'смещение радужки, % ширины глаза' },
    title: {
      en: ['Gaze shift', 'Looking away', 'Eyes averted', 'Glance aside'],
      ru: ['Отвод взгляда', 'Взгляд в сторону', 'Глаза отведены', 'Взгляд мимо'],
    },
    description: {
      en: ['The irises move away from the usual line of sight.', 'Eyes turn aside, further than in the calm baseline.', 'The gaze drifts off for a moment and returns.'],
      ru: ['Радужки уходят от обычной линии взгляда.', 'Глаза отводятся дальше, чем в спокойной норме.', 'Взгляд на мгновение уходит и возвращается.'],
    },
    meaning: {
      en: ['Often associated with recalling or building a thought.', 'May indicate discomfort or a break in contact.', 'Possibly the person is looking at something off camera.'],
      ru: ['Часто связано с воспоминанием или построением мысли.', 'Может означать неловкость или паузу в контакте.', 'Возможно, человек смотрит на что-то за кадром.'],
    },
  }),
  head_turn: c({
    id: 'head_turn', zone: 'head', callout: 'HEAD TURN', unit: '°', digits: 0,
    zoneLabel: { en: 'Head axis', ru: 'Ось головы' },
    metricLabel: { en: 'turn away from baseline axis', ru: 'поворот от обычной оси' },
    title: {
      en: ['Head turn', 'Head turned aside', 'Turning away'],
      ru: ['Поворот головы', 'Голова в сторону', 'Отворот головы'],
    },
    description: {
      en: ['The head rotates sideways from its usual axis.', 'A turn of the head larger than in the baseline.', 'The face swings away from the camera line.'],
      ru: ['Голова поворачивается в сторону от обычной оси.', 'Поворот головы больше, чем в норме.', 'Лицо уходит с линии камеры.'],
    },
    meaning: {
      en: ['May indicate thinking, distraction or a reaction.', 'Often associated with addressing someone else in the room.', 'Possibly a moment of distancing from the topic.'],
      ru: ['Может означать раздумье, отвлечение или реакцию.', 'Часто связано с обращением к кому-то другому в комнате.', 'Возможно, момент дистанции от темы.'],
    },
  }),
  head_tilt: c({
    id: 'head_tilt', zone: 'head', callout: 'HEAD TILT', unit: '°', digits: 0,
    zoneLabel: { en: 'Head axis', ru: 'Ось головы' },
    metricLabel: { en: 'tilt from baseline axis', ru: 'наклон от обычной оси' },
    title: {
      en: ['Head tilt', 'Tilted head', 'Head leaning'],
      ru: ['Наклон головы', 'Голова наклонена', 'Голова набок'],
    },
    description: {
      en: ['The head tips noticeably to one side or forward.', 'A tilt of the head beyond this person’s usual range.', 'The head leans for a moment, then returns.'],
      ru: ['Голова заметно наклоняется вбок или вперёд.', 'Наклон головы больше обычного для этого человека.', 'Голова на мгновение наклоняется и возвращается.'],
    },
    meaning: {
      en: ['Often associated with listening, curiosity or softening a statement.', 'May indicate uncertainty or reflection.', 'Possibly a change of posture.'],
      ru: ['Часто связано со слушанием, любопытством или смягчением фразы.', 'Может означать неуверенность или раздумье.', 'Возможно, просто смена позы.'],
    },
  }),
  nod: c({
    id: 'nod', zone: 'head', callout: 'NOD', unit: 'cycles', digits: 0,
    zoneLabel: { en: 'Head axis', ru: 'Ось головы' },
    metricLabel: { en: 'vertical head cycles', ru: 'вертикальных движений головы' },
    title: { en: ['Head nod', 'Nodding', 'Vertical head motion'], ru: ['Кивок', 'Кивание', 'Вертикальное движение головы'] },
    description: {
      en: ['The head moves up and down in a short rhythm.', 'A series of nods, more pronounced than usual.', 'Repeated vertical head movement while speaking.'],
      ru: ['Голова двигается вверх-вниз в коротком ритме.', 'Серия кивков, заметнее обычного.', 'Повторное движение головы вверх-вниз во время речи.'],
    },
    meaning: {
      en: ['Often associated with agreement or emphasis.', 'May indicate keeping rhythm with speech.', 'Possibly encouragement or acknowledgement.'],
      ru: ['Часто связано с согласием или акцентом.', 'Может означать ритм речи.', 'Возможно, поддержка или подтверждение.'],
    },
  }),
  shake: c({
    id: 'shake', zone: 'head', callout: 'HEAD SHAKE', unit: 'cycles', digits: 0,
    zoneLabel: { en: 'Head axis', ru: 'Ось головы' },
    metricLabel: { en: 'horizontal head cycles', ru: 'горизонтальных движений головы' },
    title: { en: ['Head shake', 'Side-to-side motion', 'Shaking head'], ru: ['Покачивание головой', 'Движение из стороны в сторону', 'Голова качается'] },
    description: {
      en: ['The head swings left and right a few times.', 'A short side-to-side shake of the head.', 'Repeated horizontal head movement.'],
      ru: ['Голова несколько раз поворачивается влево и вправо.', 'Короткое покачивание головой из стороны в сторону.', 'Повторное горизонтальное движение головы.'],
    },
    meaning: {
      en: ['Often associated with disagreement or disbelief.', 'May indicate emphasis on a negative word.', 'Possibly a habitual gesture while thinking.'],
      ru: ['Часто связано с несогласием или удивлением.', 'Может означать акцент на отрицании.', 'Возможно, привычный жест во время раздумья.'],
    },
  }),
  touch_face: c({
    id: 'touch_face', zone: 'hands', callout: 'HAND TO FACE', unit: 's', digits: 1,
    zoneLabel: { en: 'Hand tracking', ru: 'Трекинг рук' },
    metricLabel: { en: 'contact duration', ru: 'длительность касания' },
    title: { en: ['Hand to face', 'Face touch', 'Touching the cheek'], ru: ['Рука у лица', 'Касание лица', 'Рука на щеке'] },
    description: {
      en: ['A hand rises and touches the face.', 'Fingers make contact with the cheek or temple.', 'The hand rests on the face for a moment.'],
      ru: ['Рука поднимается и касается лица.', 'Пальцы касаются щеки или виска.', 'Рука на мгновение задерживается у лица.'],
    },
    meaning: {
      en: ['Often associated with self-soothing or thinking.', 'May indicate discomfort or tiredness.', 'Possibly a simple itch or a habit.'],
      ru: ['Часто связано с самоуспокоением или раздумьем.', 'Может означать неловкость или усталость.', 'Возможно, просто зуд или привычка.'],
    },
  }),
  touch_nose: c({
    id: 'touch_nose', zone: 'hands', callout: 'HAND TO NOSE', unit: 's', digits: 1,
    zoneLabel: { en: 'Hand tracking', ru: 'Трекинг рук' },
    metricLabel: { en: 'contact duration', ru: 'длительность касания' },
    title: { en: ['Nose touch', 'Hand to nose', 'Fingers at the nose'], ru: ['Касание носа', 'Рука к носу', 'Пальцы у носа'] },
    description: {
      en: ['Fingers come up to the nose.', 'A brief touch or rub of the nose.', 'The hand moves to the centre of the face, near the nose.'],
      ru: ['Пальцы поднимаются к носу.', 'Короткое касание или потирание носа.', 'Рука движется к центру лица, к носу.'],
    },
    meaning: {
      en: ['Often associated with self-soothing under pressure.', 'May indicate an itch or allergy.', 'Possibly a habitual gesture while choosing words.'],
      ru: ['Часто связано с самоуспокоением при напряжении.', 'Может означать зуд или аллергию.', 'Возможно, привычный жест при подборе слов.'],
    },
  }),
  touch_mouth: c({
    id: 'touch_mouth', zone: 'hands', callout: 'HAND TO MOUTH', unit: 's', digits: 1,
    zoneLabel: { en: 'Hand tracking', ru: 'Трекинг рук' },
    metricLabel: { en: 'contact duration', ru: 'длительность касания' },
    title: { en: ['Hand to mouth', 'Mouth covered', 'Fingers at the lips'], ru: ['Рука у рта', 'Рот прикрыт', 'Пальцы у губ'] },
    description: {
      en: ['A hand covers or touches the mouth.', 'Fingers rest near the lips while speaking or listening.', 'The hand comes up in front of the mouth.'],
      ru: ['Рука прикрывает рот или касается его.', 'Пальцы у губ во время речи или слушания.', 'Рука поднимается к губам.'],
    },
    meaning: {
      en: ['Often associated with reflection or holding back words.', 'May indicate surprise or embarrassment.', 'Possibly a cough, a yawn or a habit.'],
      ru: ['Часто связано с раздумьем или сдерживанием слов.', 'Может означать удивление или смущение.', 'Возможно, кашель, зевок или привычка.'],
    },
  }),
  touch_neck: c({
    id: 'touch_neck', zone: 'hands', callout: 'HAND TO NECK', unit: 's', digits: 1,
    zoneLabel: { en: 'Hand tracking', ru: 'Трекинг рук' },
    metricLabel: { en: 'contact duration', ru: 'длительность касания' },
    title: { en: ['Neck touch', 'Hand to neck', 'Touching the throat'], ru: ['Касание шеи', 'Рука к шее', 'Рука у горла'] },
    description: {
      en: ['A hand moves to the neck or collar.', 'Fingers touch the side or front of the neck.', 'A short touch at the throat area.'],
      ru: ['Рука движется к шее или воротнику.', 'Пальцы касаются боковой или передней части шеи.', 'Короткое касание в области горла.'],
    },
    meaning: {
      en: ['Often associated with self-soothing or unease.', 'May indicate warmth or a tight collar.', 'Possibly a habitual gesture.'],
      ru: ['Часто связано с самоуспокоением или беспокойством.', 'Может означать, что жарко или тесный воротник.', 'Возможно, привычный жест.'],
    },
  }),
  shrug: c({
    id: 'shrug', zone: 'body', callout: 'SHRUG', unit: 'σ', digits: 1,
    zoneLabel: { en: 'Shoulder line', ru: 'Линия плеч' },
    metricLabel: { en: 'shoulder rise vs. baseline', ru: 'подъём плеч от нормы' },
    title: { en: ['Shoulder shrug', 'Shrug', 'Shoulders raised'], ru: ['Пожимание плечами', 'Плечи вверх', 'Плечи приподняты'] },
    description: {
      en: ['Both shoulders lift toward the ears and drop.', 'A short rise of the shoulders.', 'The shoulder line moves up from its usual height.'],
      ru: ['Оба плеча поднимаются к ушам и опускаются.', 'Короткий подъём плеч.', 'Линия плеч поднимается выше обычного.'],
    },
    meaning: {
      en: ['Often associated with uncertainty or "I don’t know".', 'May indicate indifference or resignation.', 'Possibly emphasis or a change of posture.'],
      ru: ['Часто связано с неуверенностью или «не знаю».', 'Может означать безразличие или смирение.', 'Возможно, акцент или смена позы.'],
    },
  }),
  arms_crossed: c({
    id: 'arms_crossed', zone: 'body', callout: 'ARMS CROSSED', unit: 's', digits: 1,
    zoneLabel: { en: 'Pose skeleton', ru: 'Скелет позы' },
    metricLabel: { en: 'time with arms crossed', ru: 'время со скрещёнными руками' },
    title: { en: ['Arms crossed', 'Folded arms', 'Closed arm position'], ru: ['Скрещённые руки', 'Руки сложены', 'Закрытая поза рук'] },
    description: {
      en: ['The arms fold across the chest.', 'Wrists cross over the body midline.', 'The person holds the arms crossed for a while.'],
      ru: ['Руки складываются на груди.', 'Запястья пересекают среднюю линию тела.', 'Человек какое-то время держит руки скрещёнными.'],
    },
    meaning: {
      en: ['Often associated with comfort, cold or a resting posture.', 'May indicate reserve or self-protection.', 'Possibly simply a comfortable way to sit.'],
      ru: ['Часто связано с удобством, холодом или позой отдыха.', 'Может означать сдержанность или самозащиту.', 'Возможно, просто удобная поза.'],
    },
  }),
  freeze: c({
    id: 'freeze', zone: 'body', callout: 'STILLNESS', unit: 's', digits: 1,
    zoneLabel: { en: 'Motion field', ru: 'Поле движения' },
    metricLabel: { en: 'time with almost no motion', ru: 'время почти без движения' },
    title: { en: ['Body freeze', 'Sudden stillness', 'Movement stops'], ru: ['Замирание', 'Внезапная неподвижность', 'Движение остановилось'] },
    description: {
      en: ['Head and body movement drop far below the usual level.', 'The person becomes unusually still for a few seconds.', 'Almost no motion compared with the baseline.'],
      ru: ['Движения головы и тела падают намного ниже обычного.', 'Человек на несколько секунд становится необычно неподвижным.', 'Почти нет движения по сравнению с нормой.'],
    },
    meaning: {
      en: ['Often associated with focused attention or careful listening.', 'May indicate tension or holding back.', 'Possibly the person is concentrating on wording.'],
      ru: ['Часто связано с сосредоточенным вниманием или внимательным слушанием.', 'Может означать напряжение или сдержанность.', 'Возможно, человек сосредоточен на формулировке.'],
    },
  }),
  fidget: c({
    id: 'fidget', zone: 'body', callout: 'FIDGETING', unit: 'σ', digits: 1,
    zoneLabel: { en: 'Motion field', ru: 'Поле движения' },
    metricLabel: { en: 'body motion vs. baseline', ru: 'движение тела от нормы' },
    title: { en: ['Fidgeting', 'Restless movement', 'Shifting'], ru: ['Ёрзание', 'Беспокойные движения', 'Смена положения'] },
    description: {
      en: ['Hands and body move more than in the calm baseline.', 'A burst of small, restless movements.', 'The person shifts position several times.'],
      ru: ['Руки и тело двигаются больше, чем в спокойной норме.', 'Вспышка мелких беспокойных движений.', 'Человек несколько раз меняет положение.'],
    },
    meaning: {
      en: ['Often associated with restlessness or discomfort.', 'May indicate impatience or energy.', 'Possibly a physical need to change position.'],
      ru: ['Часто связано с беспокойством или неудобством.', 'Может означать нетерпение или прилив энергии.', 'Возможно, физическая потребность сменить позу.'],
    },
  }),
  loudness: c({
    id: 'loudness', zone: 'voice', callout: 'VOLUME', unit: 'dBFS', digits: 0,
    zoneLabel: { en: 'Voice envelope', ru: 'Огибающая голоса' },
    metricLabel: { en: 'peak loudness', ru: 'пиковая громкость' },
    title: { en: ['Voice gets louder', 'Volume spike', 'Raised voice'], ru: ['Голос громче', 'Скачок громкости', 'Повышенный голос'] },
    description: {
      en: ['The voice rises clearly above its usual loudness.', 'A jump in volume compared with the baseline.', 'Words in this stretch are louder than usual.'],
      ru: ['Голос заметно поднимается над обычной громкостью.', 'Скачок громкости по сравнению с нормой.', 'Слова в этом отрезке громче обычного.'],
    },
    meaning: {
      en: ['Often associated with emphasis or strong feeling.', 'May indicate excitement or insistence.', 'Possibly a change in distance to the microphone.'],
      ru: ['Часто связано с акцентом или сильным чувством.', 'Может означать воодушевление или настойчивость.', 'Возможно, изменилось расстояние до микрофона.'],
    },
  }),
  pitch_peak: c({
    id: 'pitch_peak', zone: 'voice', callout: 'PITCH PEAK', unit: 'Hz', digits: 0,
    zoneLabel: { en: 'Voice pitch', ru: 'Высота голоса' },
    metricLabel: { en: 'peak pitch', ru: 'пиковая высота голоса' },
    title: { en: ['Pitch spike', 'Voice goes up', 'Higher pitch'], ru: ['Пик высоты голоса', 'Голос выше', 'Повышение тона'] },
    description: {
      en: ['The voice pitch jumps well above this person’s usual range.', 'A sharp rise in pitch on these words.', 'The pitch climbs higher than in the calm baseline.'],
      ru: ['Высота голоса подскакивает выше обычного диапазона человека.', 'Резкий подъём тона на этих словах.', 'Тон поднимается выше, чем в спокойной норме.'],
    },
    meaning: {
      en: ['Often associated with arousal, excitement or stress.', 'May indicate emphasis or a question.', 'Possibly an emotional moment in the story.'],
      ru: ['Часто связано с возбуждением, воодушевлением или стрессом.', 'Может означать акцент или вопросительную интонацию.', 'Возможно, эмоциональный момент рассказа.'],
    },
  }),
  jitter: c({
    id: 'jitter', zone: 'voice', callout: 'VOICE TREMOR', unit: '%', digits: 1,
    zoneLabel: { en: 'Voice pitch', ru: 'Высота голоса' },
    metricLabel: { en: 'pitch jitter', ru: 'дрожание высоты (jitter)' },
    title: { en: ['Voice tremor', 'Unsteady voice', 'Pitch jitter'], ru: ['Дрожание голоса', 'Неровный голос', 'Джиттер тона'] },
    description: {
      en: ['Cycle-to-cycle pitch becomes less steady than usual.', 'The voice wavers slightly on these words.', 'Pitch stability drops compared with the baseline.'],
      ru: ['Высота голоса от периода к периоду становится менее ровной.', 'Голос слегка дрожит на этих словах.', 'Устойчивость тона ниже, чем в норме.'],
    },
    meaning: {
      en: ['Often associated with emotion or tension in the voice.', 'May indicate a tired or dry throat.', 'Possibly background noise affecting the measurement.'],
      ru: ['Часто связано с эмоцией или напряжением в голосе.', 'Может означать усталость или сухость в горле.', 'Возможно, на измерение повлиял фоновый шум.'],
    },
  }),
  speech_rate: c({
    id: 'speech_rate', zone: 'speech', callout: 'TEMPO', unit: 'words/s', digits: 1,
    zoneLabel: { en: 'Speech tempo', ru: 'Темп речи' },
    metricLabel: { en: 'speech rate in a 3 s window', ru: 'темп речи за 3 с' },
    title: { en: ['Speech speeds up', 'Faster tempo', 'Rapid speech'], ru: ['Речь ускоряется', 'Темп выше', 'Быстрая речь'] },
    description: {
      en: ['Words come faster than in this person’s baseline.', 'The tempo of speech rises in this stretch.', 'A quick run of words.'],
      ru: ['Слова идут быстрее, чем в норме этого человека.', 'Темп речи на этом отрезке растёт.', 'Быстрая серия слов.'],
    },
    meaning: {
      en: ['Often associated with excitement or a well-practised point.', 'May indicate wanting to finish a topic quickly.', 'Possibly enthusiasm.'],
      ru: ['Часто связано с воодушевлением или хорошо знакомой темой.', 'Может означать желание быстрее закончить тему.', 'Возможно, увлечённость.'],
    },
  }),
  pause: c({
    id: 'pause', zone: 'speech', callout: 'PAUSE', unit: 's', digits: 1,
    zoneLabel: { en: 'Speech gap', ru: 'Пауза в речи' },
    metricLabel: { en: 'pause length', ru: 'длительность паузы' },
    title: { en: ['Long pause', 'Hesitation', 'Silence mid-answer'], ru: ['Долгая пауза', 'Заминка', 'Тишина посреди ответа'] },
    description: {
      en: ['Speech stops for longer than this person usually pauses.', 'A gap of silence inside the answer.', 'The person stops talking before continuing.'],
      ru: ['Речь прерывается дольше, чем обычно у этого человека.', 'Промежуток тишины внутри ответа.', 'Человек замолкает, прежде чем продолжить.'],
    },
    meaning: {
      en: ['Often associated with searching for words or recalling.', 'May indicate careful thought before a statement.', 'Possibly a breath or a natural break.'],
      ru: ['Часто связано с поиском слов или воспоминанием.', 'Может означать обдумывание перед фразой.', 'Возможно, вдох или естественная пауза.'],
    },
  }),
  latency: c({
    id: 'latency', zone: 'speech', callout: 'RESPONSE DELAY', unit: 's', digits: 1,
    zoneLabel: { en: 'Response gap', ru: 'Задержка ответа' },
    metricLabel: { en: 'delay after the question', ru: 'задержка после вопроса' },
    title: { en: ['Delayed answer', 'Response latency', 'Slow start'], ru: ['Задержка ответа', 'Ответ не сразу', 'Медленный старт'] },
    description: {
      en: ['The answer starts later than usual after the question ends.', 'A noticeable gap between the question and the first word.', 'Silence before the reply begins.'],
      ru: ['Ответ начинается позже обычного после конца вопроса.', 'Заметный промежуток между вопросом и первым словом.', 'Тишина перед началом ответа.'],
    },
    meaning: {
      en: ['Often associated with thinking through a complex question.', 'May indicate surprise at the question.', 'Possibly a pause to hear the full question.'],
      ru: ['Часто связано с обдумыванием сложного вопроса.', 'Может означать удивление вопросом.', 'Возможно, пауза, чтобы дослушать вопрос.'],
    },
  }),
  filler: c({
    id: 'filler', zone: 'speech', callout: 'FILLERS', unit: 'fillers', digits: 0,
    zoneLabel: { en: 'Speech stream', ru: 'Поток речи' },
    metricLabel: { en: 'filler words in 5 s', ru: 'слов-паразитов за 5 с' },
    title: { en: ['Filler words', 'Verbal fillers', 'Hesitation sounds'], ru: ['Слова-паразиты', 'Заполнители речи', 'Звуки заминки'] },
    description: {
      en: ['Several fillers such as “um” or “like” cluster together.', 'A run of hesitation words within a few seconds.', 'Filler words appear more often than usual.'],
      ru: ['Несколько слов-паразитов вроде «ну» или «э» идут подряд.', 'Серия слов-заминок за несколько секунд.', 'Слова-паразиты появляются чаще обычного.'],
    },
    meaning: {
      en: ['Often associated with planning the next words.', 'May indicate uncertainty about wording.', 'Possibly a normal speaking habit.'],
      ru: ['Часто связано с планированием следующих слов.', 'Может означать неуверенность в формулировке.', 'Возможно, обычная речевая привычка.'],
    },
  }),
  hedge: c({
    id: 'hedge', zone: 'speech', callout: 'HEDGING', unit: 'phrases', digits: 0,
    zoneLabel: { en: 'Speech stream', ru: 'Поток речи' },
    metricLabel: { en: 'softening phrases in 5 s', ru: 'смягчающих фраз за 5 с' },
    title: { en: ['Softening phrases', 'Hedged wording', 'Qualifiers'], ru: ['Смягчающие фразы', 'Осторожные формулировки', 'Оговорки'] },
    description: {
      en: ['Phrases like “honestly” or “I think” soften the statement.', 'The answer is wrapped in qualifiers.', 'Several softening words appear close together.'],
      ru: ['Фразы вроде «кажется» или «я думаю» смягчают утверждение.', 'Ответ обёрнут в оговорки.', 'Несколько смягчающих слов рядом.'],
    },
    meaning: {
      en: ['Often associated with politeness or caution.', 'May indicate uncertainty about the point.', 'Possibly a personal speaking style.'],
      ru: ['Часто связано с вежливостью или осторожностью.', 'Может означать неуверенность в утверждении.', 'Возможно, личный стиль речи.'],
    },
  }),
  repeat: c({
    id: 'repeat', zone: 'speech', callout: 'REPETITION', unit: 'repeats', digits: 0,
    zoneLabel: { en: 'Speech stream', ru: 'Поток речи' },
    metricLabel: { en: 'repeated words', ru: 'повторов слов' },
    title: { en: ['Word repetition', 'Repeated words', 'Restart'], ru: ['Повтор слов', 'Слова повторяются', 'Перезапуск фразы'] },
    description: {
      en: ['The same word or phrase is said twice in a row.', 'The sentence restarts with a repeated word.', 'A short loop of repeated words.'],
      ru: ['Одно и то же слово или фраза звучит дважды подряд.', 'Фраза начинается заново с повтором.', 'Короткая петля из повторяющихся слов.'],
    },
    meaning: {
      en: ['Often associated with buying time to think.', 'May indicate emphasis.', 'Possibly a normal disfluency in spontaneous speech.'],
      ru: ['Часто связано с попыткой выиграть время на обдумывание.', 'Может означать акцент.', 'Возможно, обычная запинка в живой речи.'],
    },
  }),
  self_correct: c({
    id: 'self_correct', zone: 'speech', callout: 'SELF-CORRECTION', unit: 'fixes', digits: 0,
    zoneLabel: { en: 'Speech stream', ru: 'Поток речи' },
    metricLabel: { en: 'self-corrections', ru: 'самоисправлений' },
    title: { en: ['Self-correction', 'Rephrasing', 'Correcting a word'], ru: ['Самоисправление', 'Переформулировка', 'Исправление слова'] },
    description: {
      en: ['The person stops and corrects what they just said.', 'A phrase like “I mean” introduces a new wording.', 'The sentence is revised mid-way.'],
      ru: ['Человек останавливается и исправляет только что сказанное.', 'Фраза вроде «то есть» вводит новую формулировку.', 'Предложение меняется на ходу.'],
    },
    meaning: {
      en: ['Often associated with precision or searching for the right word.', 'May indicate a change of mind.', 'Possibly a normal repair in spontaneous speech.'],
      ru: ['Часто связано со стремлением к точности или поиском нужного слова.', 'Может означать, что человек передумал.', 'Возможно, обычная поправка в живой речи.'],
    },
  }),
};

/** Deterministic pick of a variant so the same event keeps the same wording. */
export function pick(list: string[], seed: number): string {
  return list[Math.abs(Math.floor(seed)) % list.length];
}

export function cueText(cueId: string, lang: Lang, seed: number) {
  const d = CUES[cueId];
  return {
    title: pick(d.title[lang], seed),
    description: pick(d.description[lang], seed + 1),
    meaning: pick(d.meaning[lang], seed + 2),
  };
}

/** Words that must never appear in generated conclusions. */
const FORBIDDEN = /\b(lie|lies|lied|lying|liar|truth\w*|decei\w*|decept\w*|honest\w*|dishonest\w*|polygraph)\b|(^|[^а-яё])(лж|ложь)|правд|обман|честн|детектор/iu;

export function isSafeText(s: string): boolean {
  return !FORBIDDEN.test(s);
}
