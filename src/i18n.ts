export type Lang = 'en' | 'ru';
const en = {
  title: 'Thief Rabbit', sub: "Grab 2 carrots from the fox's garden and find your secret hole!",
  play: 'Play', again: 'Play again', records: 'Best times', back: 'Back', menu: 'Menu', resume: 'Keep playing', paused: 'Paused',
  normal: 'Normal', hard: 'Hard', ages: 'ages 6–9', agesHard: 'ages 10+', loading: 'Loading…',
  help: 'Move: WASD or arrows · Jump: Space · Pull a carrot: hold E · Boost: Shift · Look: drag the mouse',
  helpTouch: 'Left thumb moves, right thumb looks around. Hold 🥕 to pull a carrot.',
  tips: 'Hide in bushes. Look for paw prints and butterflies!',
  escape: 'You got away!', ko: 'The fox is dizzy! You win!', lost: 'The fox shooed you away!', lostSub: 'So close. Try another garden!',
  time: 'Time', name: 'Your name', save: 'Save', newrec: 'New record! Place', empty: 'No records yet. Be the first!',
  pullKey: 'Hold E', pullTouch: 'Hold 🥕', heard: 'She heard that!', spotted: 'She sees you! Run!', lostYou: 'She lost you!', needmore: 'Bring 2 carrots here!',
  full: 'Paws are full! Find the hole!', gotOne: 'One more carrot!', gotTwo: 'Now find the hole!', caught: 'Caught! Run while she laughs!', noboost: 'No boosts left', guard: 'She is ready for you!', bonk: 'Bonk!', fox: 'Fox', install: 'Install', iosHint: 'To install: tap Share, then “Add to Home Screen”.',
};
const ru: typeof en = {
  title: 'Заяц-вор', sub: 'Стащи 2 морковки из огорода лисы и найди свою тайную нору!',
  play: 'Играть', again: 'Ещё раз', records: 'Лучшее время', back: 'Назад', menu: 'Меню', resume: 'Играть дальше', paused: 'Пауза',
  normal: 'Обычно', hard: 'Сложно', ages: '6–9 лет', agesHard: 'от 10 лет', loading: 'Загрузка…',
  help: 'Бег: WASD или стрелки · Прыжок: пробел · Тянуть морковку: держи E (У) · Ускорение: Shift · Осмотреться: тяни мышкой',
  helpTouch: 'Левый палец: бег, правый: осмотреться. Держи 🥕, чтобы вытянуть морковку.',
  tips: 'Прячься в кустах. Ищи следы лапок и бабочек!',
  escape: 'Удалось сбежать!', ko: 'У лисы кружится голова! Победа!', lost: 'Лиса тебя прогнала!', lostSub: 'Почти получилось. Попробуй ещё!',
  time: 'Время', name: 'Твоё имя', save: 'Сохранить', newrec: 'Новый рекорд! Место', empty: 'Рекордов пока нет. Стань первым!',
  pullKey: 'Держи E', pullTouch: 'Держи 🥕', heard: 'Лиса услышала!', spotted: 'Лиса тебя видит! Беги!', lostYou: 'Лиса тебя потеряла!', needmore: 'Принеси сюда 2 морковки!',
  full: 'Лапы заняты! Ищи нору!', gotOne: 'Ещё одну морковку!', gotTwo: 'Теперь ищи нору!', caught: 'Попался! Беги, пока она смеётся!', noboost: 'Ускорений больше нет', guard: 'Она начеку!', bonk: 'Бум!', fox: 'Лиса', install: 'Установить', iosHint: 'Чтобы установить: «Поделиться» → «На экран “Домой”».',
};
export type Key = keyof typeof en;
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
let lang: Lang = (get('thief-rabbit.lang') as Lang) || (navigator.language.startsWith('ru') ? 'ru' : 'en');
export const t = (k: Key) => (lang === 'ru' ? ru : en)[k];
export const getLang = () => lang;
export function setLang(l: Lang) { lang = l; try { localStorage.setItem('thief-rabbit.lang', l); } catch { /* not saved */ } }
