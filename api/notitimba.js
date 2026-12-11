module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const urls = [
    'https://www.notitimba.com/lots/',
    'https://www.notitimba.com/lots/vcu/?vcu=5'
  ];

  for (const url of urls) {
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'es-AR,es;q=0.9',
          'Referer': 'https://www.notitimba.com/'
        }
      });

      if (!response.ok) continue;

      const buffer = await response.arrayBuffer();
      let html = new TextDecoder('utf-8').decode(buffer);
      if (html.includes('\uFFFD')) {
        html = new TextDecoder('iso-8859-1').decode(buffer);
      }

      if (!html.includes('ERROR EN NUESTRA BASE DE DATOS')) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.status(200).send(html);
      }
    } catch (e) {
      // Continúa con la siguiente URL
    }
  }

  return res.status(502).send('NOTITIMBA_DB_ERROR');
};