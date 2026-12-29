async function translate(text) {
  if (!/[\u0600-\u06FF]/.test(text)) return text;
  const chunks = text.match(/[\s\S]{1,220}(?:\s|$)|[\s\S]{1,220}/g) || [text];
  const translated = [];
  for (const chunk of chunks) {
    const url = 'https://api.mymemory.translated.net/get?langpair=ar|en&q=' + encodeURIComponent(chunk.trim());
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('translation service unavailable');
    const data = await response.json();
    if (Number(data.responseStatus) !== 200 || !data.responseData?.translatedText) {
      throw new Error('translation failed');
    }
    translated.push(data.responseData.translatedText);
  }
  return translated.join(' ');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ message: 'طريقة الطلب غير مدعومة.' });
  }

  const { prompt, aspectRatio = '1:1', quality = 'قياسي' } = req.body || {};
  if (typeof prompt !== 'string' || prompt.trim().length < 3 || prompt.length > 1200) {
    return res.status(400).json({ message: 'اكتبي وصفًا للصورة من 3 إلى 1200 حرف.' });
  }

  const dimensions = {
    '1:1': [768, 768],
    '16:9': [768, 432],
    '9:16': [432, 768],
    '4:3': [768, 576]
  };
  const [baseWidth, baseHeight] = dimensions[aspectRatio] || dimensions['1:1'];
  const scale = quality === 'عالية' ? 1.5 : 1;
  const width = Math.round(baseWidth * scale);
  const height = Math.round(baseHeight * scale);

  try {
    const english = await translate(prompt.trim());
    const seed = Math.floor(Math.random() * 1000000);
    const imageUrl = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(english) +
      '?width=' + width + '&height=' + height + '&seed=' + seed + '&nologo=true';
    return res.status(200).json({
      imageUrl,
      provider: 'Pollinations Classic',
      dimensions: { width, height },
      quality: quality === 'عالية' ? 'عالية' : 'قياسية'
    });
  } catch {
    return res.status(502).json({
      message: 'تعذّر تجهيز الوصف أو الاتصال بمحرك الصور الآن. حاولي مرة أخرى بعد قليل.'
    });
  }
}
