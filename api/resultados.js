const MAPA_LOTERIAS = {
  'CIUDAD':        'CIUDAD',
  'NACIONAL':      'CIUDAD',
  'PROVINCIA':     'PROVINCIA',
  'PROV BS AS':    'PROVINCIA',
  'PROV. BS. AS.': 'PROVINCIA',
  'BUENOS AIRES':  'PROVINCIA',
  'SANTA FE':      'SANTA FE',
  'CORDOBA':       'CORDOBA',
  'ENTRE RIOS':    'ENTRE RIOS'
};

const MAPA_TURNOS = {
  'PREVIA':     'LA PREVIA',
  'LA PREVIA':  'LA PREVIA',
  'PRIMERA':    'PRIMERA',
  'LA PRIMERA': 'PRIMERA',
  'MATUTINA':   'MATUTINA',
  'VESPERTINA': 'VESPERTINA',
  'NOCTURNA':   'NOCTURNA'
};

const LISTA_TURNOS = [
  { key: 'LA PREVIA',  path: 'Quiniela-Previa.aspx',     desdeMin: 10 * 60 + 10 },
  { key: 'PRIMERA',    path: 'Quiniela-Primera.aspx',    desdeMin: 11 * 60 + 55 },
  { key: 'MATUTINA',   path: 'Quiniela-Matutina.aspx',   desdeMin: 14 * 60 + 55 },
  { key: 'VESPERTINA', path: 'Quiniela-Vespertina.aspx', desdeMin: 17 * 60 + 55 },
  { key: 'NOCTURNA',   path: 'Quiniela-Nocturna.aspx',   desdeMin: 20 * 60 + 55 }
];

const ORDEN_TURNOS = ['LA PREVIA', 'PRIMERA', 'MATUTINA', 'VESPERTINA', 'NOCTURNA'];

function limpiarHtmlATexto(html) {
  return (html || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function formatearNumero(raw) {
  return raw.length === 3 ? '0' + raw : raw;
}

async function fetchHtml(url) {
  const resp = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'es-AR,es;q=0.9',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache'
    }
  });
  if (!resp.ok) return null;

  const buffer = await resp.arrayBuffer();
  let html = new TextDecoder('utf-8').decode(buffer);
  if (html.includes('\uFFFD')) {
    html = new TextDecoder('iso-8859-1').decode(buffer);
  }
  return html;
}

async function leerJugandoOnlineHome() {
  const html = await fetchHtml('https://www.jugandoonline.com.ar/');
  if (!html) return {};

  let texto = limpiarHtmlATexto(html);

  const idxHoy = texto.indexOf('RESULTADOS DE LAS QUINIELAS');
  if (idxHoy !== -1) {
    texto = texto.slice(idxHoy);
  }
  const idxAyer = texto.indexOf('RESULTADOS DE LAS QUINIELAS DE AYER');
  if (idxAyer !== -1) {
    texto = texto.slice(0, idxAyer);
  }

  const resultados = {};
  const regexBloque = /\b(CIUDAD|NACIONAL|PROVINCIA|BUENOS AIRES|SANTA FE|CORDOBA|ENTRE RIOS)\s+(?:LA\s+)?PREVIA\s+(-{2,4}|\d{3,4})\s+(?:LA\s+)?PRIMERA\s+(-{2,4}|\d{3,4})\s+MATUTINA\s+(-{2,4}|\d{3,4})\s+VESPERTINA\s+(-{2,4}|\d{3,4})\s+NOCTURNA\s+(-{2,4}|\d{3,4})\b/g;

  let match;
  while ((match = regexBloque.exec(texto)) !== null) {
    const loteria = MAPA_LOTERIAS[match[1]];
    if (!loteria) continue;

    ORDEN_TURNOS.forEach((turno, idx) => {
      const valor = match[idx + 2];
      if (/^\d{3,4}$/.test(valor)) {
        const num = formatearNumero(valor);
        if (num !== '0000') {
          resultados[`${turno}_${loteria}`] = num;
        }
      }
    });
  }

  return resultados;
}

async function leerPaginaTurnoJugando(turnoClave, pathAspx) {
  const html = await fetchHtml(`https://www.jugandoonline.com.ar/${pathAspx}`);
  if (!html) return {};

  const texto = limpiarHtmlATexto(html);
  const resultados = {};
  const regexBloque = /\b(CIUDAD|NACIONAL|PROV\.?\s*BS\.?\s*AS\.?|PROVINCIA|BUENOS AIRES|SANTA FE|CORDOBA|ENTRE RIOS)\s+(?:LA\s+)?(?:PREVIA|PRIMERA|MATUTIN[OA]|VESPERTIN[OA]|NOCTURN[OA])\s+\d{1,2}:\d{2}\s*HS\.?\s+1\.?\s+(\d{3,4})\b/g;

  let match;
  while ((match = regexBloque.exec(texto)) !== null) {
    const rawLoteria = match[1].replace(/\./g, '').replace(/\s+/g, ' ').trim();
    const loteria = MAPA_LOTERIAS[rawLoteria];
    if (!loteria) continue;

    const num = formatearNumero(match[2]);
    if (num !== '0000') {
      resultados[`${turnoClave}_${loteria}`] = num;
    }
  }

  return resultados;
}

async function leerQuinielaNacionalPortada() {
  const html = await fetchHtml('https://quinielanacional1.com.ar/');
  if (!html) return {};

  const texto = limpiarHtmlATexto(html);
  const resultados = {};
  const regexFrase = /\b(\d{3,4})\s*:\s*[^.]{5,140}?\bPRIMER PREMIO DE LA QUINIELA\s+(CIUDAD|NACIONAL|BUENOS AIRES|PROVINCIA|CORDOBA|SANTA FE|ENTRE RIOS)\s*,?\s*TURNO\s+(PREVIA|PRIMERA|MATUTINA|VESPERTINA|NOCTURNA)\b/g;

  let match;
  while ((match = regexFrase.exec(texto)) !== null) {
    const loteria = MAPA_LOTERIAS[match[2]];
    const turno = MAPA_TURNOS[match[3]];
    if (!loteria || !turno) continue;

    const num = formatearNumero(match[1]);
    if (num !== '0000') {
      resultados[`${turno}_${loteria}`] = num;
    }
  }

  return resultados;
}

function obtenerTurnosDelDiaArgentina() {
  const ahoraAr = new Date(Date.now() - 3 * 60 * 60 * 1000);
  const min = ahoraAr.getUTCHours() * 60 + ahoraAr.getUTCMinutes();

  if (min < 10 * 60 + 10) {
    return [LISTA_TURNOS[4]]; // Antes de las 10:10 consulta la Nocturna de la noche anterior
  }

  return LISTA_TURNOS.filter((t) => min >= t.desdeMin);
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const turnosActivos = obtenerTurnosDelDiaArgentina();

    const [deHome, deNacional, ...deTurnos] = await Promise.all([
      leerJugandoOnlineHome().catch(() => ({})),
      leerQuinielaNacionalPortada().catch(() => ({})),
      ...turnosActivos.map((t) => leerPaginaTurnoJugando(t.key, t.path).catch(() => ({})))
    ]);

    const resultados = Object.assign({}, deNacional, ...deTurnos, deHome);
    return res.status(200).json({ ok: true, resultados });
  } catch (err) {
    return res.status(500).json({ ok: false, resultados: {} });
  }
};