// Вебхук навыка Алисы -> Groq (gpt-oss). Положить в репозиторий как api/alice.js
// В настройках Vercel добавить переменную GROQ_API_KEY

const SYSTEM =
  'Ты голосовой помощник. Отвечай по-русски, коротко (2-3 предложения), ' +
  'без списков, разметки и эмодзи: ответ будет прочитан вслух.';

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(200).send('ok');

  const { request = {}, session = {}, state = {}, version = '1.0' } = req.body || {};
  const history = state.session?.history || [];
  const question = (request.original_utterance || '').trim();

  const reply = (text, newHistory = history, end = false) =>
    res.status(200).json({
      version,
      response: { text: text.slice(0, 1000), end_session: end },
      session_state: { history: newHistory },
    });

  if (!question || (session.new && !request.command)) {
    return reply('Привет! Задайте вопрос.');
  }
  if (/^(стоп|хватит|выход|пока)$/i.test(request.command || '')) {
    return reply('До свидания!', [], true);
  }

  const messages = [...history, { role: 'user', content: question.slice(0, 300) }];

  try {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'openai/gpt-oss-20b',
        messages: [{ role: 'system', content: SYSTEM }, ...messages],
        reasoning_effort: 'low',
        include_reasoning: false,
        max_completion_tokens: 600,
      }),
      // Алиса ждёт не больше 4,5 секунды вместе с сетью
      signal: AbortSignal.timeout(3300),
    });
    if (!r.ok) {
      console.error('Groq', r.status, await r.text());
      return reply(`Нейросеть вернула ошибку ${r.status}.`);
    }
    const data = await r.json();
    const answer = data.choices?.[0]?.message?.content?.trim();
    if (!answer) return reply('Не получилось ответить. Спросите короче.');

    // Храним два последних обмена репликами
    const saved = [...messages, { role: 'assistant', content: answer.slice(0, 150) }].slice(-4);
    return reply(answer, saved);
  } catch (e) {
    console.error(e);
    return reply('Не успела получить ответ. Повторите вопрос.');
  }
};
