require('dotenv').config();
const express = require('express');
const fs = require('fs');
const OpenAI = require('openai');

const app = express();
app.use(express.json());
app.use(express.static('public'));

const questions = JSON.parse(fs.readFileSync('questions.json', 'utf8'));

const openai = new OpenAI({
  apiKey: process.env.API_KEY,
  baseURL: process.env.BASE_URL
});

app.get('/api/questions', (req, res) => {
  res.json(questions);
});

app.post('/api/check', async (req, res) => {
  const { question, reference, userAnswer } = req.body;

  if (!userAnswer || userAnswer.trim().length < 5) {
    return res.json({
      passed: false,
      feedback: 'НЕ ЗАЧТЕНО. Ответ слишком короткий, раскройте суть вопроса.'
    });
  }

  try {
    const prompt = `Ты строгий, но справедливый преподаватель вуза по дисциплине «Инженерная и машинная графика».
Оцени ответ студента на экзаменационный вопрос. Студент может отвечать своими словами — главное, чтобы был передан верный технический смысл.

Вопрос: "${question}"
Эталонный конспект: "${reference}"
Ответ студента: "${userAnswer}"

Правила ответа:
1. Если смысл верный (пусть своими словами), начни ответ ровно со слова: ЗАЧТЕНО. Далее кратко похвали или уточни мелкую деталь.
2. Если смысл неверный, перепутаны понятия или ответ слишком поверхностный, начни ровно со слова: НЕ ЗАЧТЕНО. Далее по пунктам укажи на конкретные ошибки и напиши, чего не хватает.`;

    const completion = await openai.chat.completions.create({
      model: process.env.MODEL_NAME,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2
    });

    const aiResponse = completion.choices[0].message.content.trim();
    const isPassed = aiResponse.toUpperCase().startsWith('ЗАЧТЕНО');

    res.json({ passed: isPassed, feedback: aiResponse });
  } catch (error) {
    console.error('Ошибка ИИ:', error.message);
    res.status(500).json({
      passed: false,
      feedback: 'Ошибка связи с ИИ: ' + error.message
    });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('Сайт успешно запущен! Откройте в браузере: http://localhost:' + PORT);
});
