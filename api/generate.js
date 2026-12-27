async function translate(text) {
  if (!/[\u0600-\u06FF]/.test(text)) return text;
  const parts = text.match(/[\s\S]{1,220}(\s|$)|[\s\S]{1,220}/g);
  const out = [];
  for (const part of parts) {
    const r = await fetch('https://api.mymemory.translated.net/get?langpair=ar|en&q=' + encodeURIComponent(part.trim()), { signal: AbortSignal.timeout(8000) });
    const d = await r.json();
    if (Number(d.responseStatus) !== 200) throw new Error('translation failed');
    out.push(d.responseData.translatedText);
  }
  return out.join(' ');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ message: 'Method not allowed' });
  const { prompt, aspectRatio = '1:1' } = req.body || {};
  if (typeof prompt !== 'string' || prompt.trim().length < 3 || prompt.length > 1200)
    return res.status(400).json({ message: 'اكتبي وصفًا للصورة من 3 إلى 1200 حرف.' });

  let english;
  try {
    english = await translate(prompt.trim());
  } catch {
    return res.status(502).json({ message: 'تعذرت ترجمة الوصف الآن. حاولي بعد قليل أو اكتبيه بالإنجليزية.' });
  }

  const dims = { '1:1': [768, 768], '16:9': [768, 432], '9:16': [432, 768], '4:3': [768, 576] };
  const [width, height] = dims[aspectRatio] || dims['1:1'];
  const seed = Math.floor(Math.random() * 1000000);
  const imageUrl = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(english) +
    '?width=' + width + '&height=' + height + '&seed=' + seed + '&nologo=true';
  return res.status(200).json({ imageUrl, provider: 'Pollinations Classic' });
}
