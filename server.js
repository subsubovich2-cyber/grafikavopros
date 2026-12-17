const express = require('express');
const fs = require('fs');

const app = express();
app.use(express.json());
app.use(express.static('public'));

const questions = JSON.parse(fs.readFileSync('questions.json', 'utf8'));

// Словарь синонимов для инженерной графики и начертательной геометрии
const SYNONYM_GROUPS = [
  ['натуральн', 'нв', 'истинн', 'реальн', 'действительн', 'искажен'],
  ['перпендикуляр', 'ортогональн', '90', 'прям', 'прямым'],
  ['параллельн', 'паралельн', 'одинаков', 'уровн'],
  ['пересека', 'пересечен', 'общ', 'встреча'],
  ['скрещива', 'разн'],
  ['плоскост', 'гран', 'поверхност'],
  ['прям', 'отрез', 'лини', 'ось', 'оси'],
  ['точк', 'вершин', 'центр'],
  ['проецир', 'проекц', 'изображ', 'вид', 'эпюр'],
  ['секущ', 'рассечен', 'разрез', 'сечен'],
  ['заштрихов', 'штрихов', 'штрих'],
  ['контур', 'очертан', 'границ'],
  ['невидим', 'скрыт', 'внутрен'],
  ['видим', 'наружн', 'внешн'],
  ['масштаб', 'уменьшен', 'увеличен', '11'],
  ['формат', 'а4', 'а3', 'а2', 'а1', 'а0', 'листа', 'лист'],
  ['размер', 'габарит', 'отклонен', 'допуск'],
  ['резьб', 'метрическ', 'шаг', 'профил', '60'],
  ['крепеж', 'болт', 'винт', 'шпил', 'гайк', 'шайб'],
  ['шероховат', 'неровност', 'микронеровност', 'ra', 'rz'],
  ['эскиз', 'рук', 'глаз', 'пропорц'],
  ['чертеж', 'рабоч', 'инструмент', 'линейк', 'сапр'],
  ['сборочн', 'сборк', 'позиц', 'спецификац'],
  ['детал', 'издел', 'комплекс', 'комплект'],
  ['вращен', 'образующ', 'цилиндр', 'конус', 'сфер', 'шар'],
  ['изометр', 'аксонометр', '120', 'овал', 'эллипс'],
  ['треугольник', 'гипотенуз', 'катет', 'разност'],
  ['конкурирующ', 'видимост', 'ближе', 'выше'],
  ['развертк', 'раскатк', 'совмещен']
];

const STOP_WORDS = new Set([
  'это', 'как', 'так', 'для', 'или', 'при', 'его', 'она', 'они', 'все', 'всё',
  'что', 'если', 'тогда', 'только', 'когда', 'где', 'чем', 'без', 'над', 'под',
  'про', 'через', 'между', 'после', 'перед', 'также', 'более', 'менее', 'очень',
  'один', 'одна', 'одно', 'одной', 'одном', 'двух', 'двумя', 'трех', 'трем',
  'который', 'которая', 'которое', 'которые', 'является', 'являются', 'называется',
  'такой', 'такая', 'такое', 'такие', 'этом', 'этой', 'этого', 'быть', 'может'
]);

function normalizeWord(word) {
  let w = word.toLowerCase().replace(/ё/g, 'е').replace(/[^а-яa-z0-9]/g, '');
  if (w.length <= 3) return w;
  return w.replace(/(ями|ами|ого|ему|ыми|ими|ое|ее|ие|ые|ой|ей|ий|ый|ая|яя|ую|юю|ом|ем|им|ым|ах|ях|ов|ев|ей|ия|ие|ию|ии|у|ю|а|я|о|е|ы|и|ь)$/, '');
}

function getSynonymGroupIndex(stem) {
  for (let i = 0; i < SYNONYM_GROUPS.length; i++) {
    for (const root of SYNONYM_GROUPS[i]) {
      if (stem.startsWith(root) || root.startsWith(stem)) {
        return i;
      }
    }
  }
  return -1;
}

function extractConcepts(text) {
  const tokens = text.split(/[\s,.;:()«»"!?—–\-/°×]+/);
  const concepts = new Map();

  for (const raw of tokens) {
    const clean = raw.toLowerCase().replace(/ё/g, 'е').replace(/[^а-яa-z0-9]/g, '');
    if (clean.length < 2 || STOP_WORDS.has(clean)) continue;
    // Пропускаем одиночные буквы, кроме важных обозначений (а, б, h, d, x, y, z)
    if (clean.length === 2 && !['нв', 'сб', 'во', 'ту', 'а4', 'а3', 'а2', 'а1', 'а0', 'ra', 'rz', 'п1', 'п2', 'п3', '90', '60', '45', '10'].includes(clean)) {
      continue;
    }

    const stem = normalizeWord(clean);
    if (stem.length < 2) continue;

    const groupIdx = getSynonymGroupIndex(stem);
    const key = groupIdx !== -1 ? `syn_${groupIdx}` : `stem_${stem.slice(0, 6)}`;

    if (!concepts.has(key)) {
      concepts.set(key, raw.replace(/[.,;:()«»"!?]+/g, ''));
    }
  }
  return concepts;
}

app.get('/api/questions', (req, res) => {
  res.json(questions);
});

app.post('/api/check', (req, res) => {
  const { reference, userAnswer } = req.body;

  if (!userAnswer || userAnswer.trim().length < 10) {
    return res.json({
      passed: false,
      feedback: 'НЕ ЗАЧТЕНО. Ответ слишком короткий — раскройте суть вопроса своими словами.'
    });
  }

  const refConcepts = extractConcepts(reference);
  const userConcepts = extractConcepts(userAnswer);

  let matchedCount = 0;
  const missingWords = [];

  for (const [key, originalWord] of refConcepts.entries()) {
    let found = userConcepts.has(key);

    if (!found && key.startsWith('stem_')) {
      const refPrefix = key.slice(5, 9);
      if (refPrefix.length >= 4) {
        for (const uKey of userConcepts.keys()) {
          if (uKey.startsWith('stem_') && uKey.slice(5).startsWith(refPrefix)) {
            found = true;
            break;
          }
        }
      }
    }

    if (found) {
      matchedCount++;
    } else {
      missingWords.push(originalWord);
    }
  }

  const score = refConcepts.size > 0 ? matchedCount / refConcepts.size : 0;
  const percent = Math.round(score * 100);

  if (score >= 0.42) {
    const tip = missingWords.length > 0
      ? `\n\nДля полного ответа на зачете можно также добавить: ${missingWords.slice(0, 5).join(', ')}.`
      : '\n\nОтлично, затронуты все ключевые понятия из конспекта.';
    return res.json({
      passed: true,
      feedback: `ЗАЧТЕНО. Основной смысл передан верно (охват ключевых понятий: ${percent}%).${tip}`
    });
  } else {
    return res.json({
      passed: false,
      feedback: `НЕ ЗАЧТЕНО. Ответ неполный или упущены ключевые признаки (охват понятий: ${percent}%).\n\nЧего не хватает в ответе: ${missingWords.slice(0, 7).join(', ')}.`
    });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('Сервер успешно запущен на порту ' + PORT);
});
