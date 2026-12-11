const TURNOS = [
  { key: 'LA PREVIA',  path: 'Previa' },
  { key: 'PRIMERA',    path: 'Primera' },
  { key: 'MATUTINA',   path: 'Matutina' },
  { key: 'VESPERTINA', path: 'Vespertina' },
  { key: 'NOCTURNA',   path: 'Nocturna' }
];

const ALIAS_LOTERIAS = {
  'PROVINCIA':  ['PROVINCIA', 'BUENOS AIRES'],
  'CIUDAD':     ['CIUDAD', 'NACIONAL'],
  'SANTA FE':   ['SANTA FE'],
  'CORDOBA':    ['CORDOBA'],
  'ENTRE RIOS': ['ENTRE RIOS'],
  'MONTEVIDEO': ['ORO URUGUAY', 'MONTEVIDEO', 'URUGUAY']
};

const MAPA_TURNO_TEXTO = {
  'PREVIA':     'LA PREVIA',
  'LA PREVIA':  'LA PREVIA',
  'PRIMERA':    'PRIMERA',
  'MATUTINA':   'MATUTINA',
  'VESPERTINA': 'VESPERTINA',
  'NOCTURNA':   'NOCTURNA'
};

function normalizarTexto(str) {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function detectarLoterias(texto) {
  const encontradas = new Set();
  for (const [loteria, aliases] of Object.entries(ALIAS_LOTERIAS)) {
    if (aliases.some((alias) => texto.includes(alias))) {
      encontradas.add(loteria);
    }
  }
  return Array.from(encontradas);
}

function formatearNumero(loteria, raw) {
  let num = raw;
  if (loteria !== 'MONTEVIDEO' && num.length === 3) {
    num = '0' + num;
  }
  return num;
}

async function obtenerTurno(turnoObj) {
  const url = `https://quinielanacional1.com.ar/${turnoObj.path}`;
  const resp = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'es-AR,es;q=0.9'
    }
  });

  if (!resp.ok) return {};

  const html = await resp.text();
  const extraidos = {};

  // 1) Analiza cada <table> de forma estrictamente aislada
  const regexTablas = /<table\b[^>]*>([\s\S]*?)<\/table>/gi;
  let tableMatch;

  while ((tableMatch = regexTablas.exec(html)) !== null) {
    const tableHtml = tableMatch[1];

    const firstRowMatch = tableHtml.match(/<(?:caption|thead|tr)\b[^>]*>([\s\S]*?)<\/(?:caption|thead|tr)>/i);
    let headerText = firstRowMatch
      ? normalizarTexto(firstRowMatch[1].replace(/<[^>]+>/g, ' '))
      : '';
    let loteriasEnHeader = detectarLoterias(headerText);

    if (loteriasEnHeader.length === 0) {
      const prevChunk = html.slice(Math.max(0, tableMatch.index - 140), tableMatch.index);
      headerText = normalizarTexto(prevChunk.replace(/<[^>]+>/g, ' '));
      loteriasEnHeader = detectarLoterias(headerText);
    }

    // Solo acepta tablas que pertenezcan inequívocamente a UNA sola jurisdicción
    if (loteriasEnHeader.length !== 1) continue;
    const loteria = loteriasEnHeader[0];

    const textoTabla = normalizarTexto(tableHtml.replace(/<[^>]+>/g, ' '))
      .replace(/\b([0-9]{1,2})(MO|DO|RO|TO|VO|NO|ER|MA|DA|RA|TA|VA|NA)\b/g, '$1');

    // Exige premios de 3 o 4 dígitos (ignora horarios como 12:00 o 15:00)
    const regexPremios = /\b(0?[1-9]|1[0-9]|20)\s+(\d{3,4})\b/g;
    let m;
    const nums = [];
    let cabeza = null;

    while ((m = regexPremios.exec(textoTabla)) !== null) {
      const pos = parseInt(m[1], 10) - 1;
      const num = formatearNumero(loteria, m[2]);
      if (num !== '2026' && num !== '2027' && pos >= 0 && pos < 20) {
        nums.push(num);
        if (pos === 0) cabeza = num;
      }
    }

    if (nums.length >= 8 && new Set(nums).size >= 4 && cabeza && cabeza !== '0000') {
      extraidos[`${turnoObj.key}_${loteria}`] = cabeza;
    }
  }

  // 2) Respaldo con la frase descriptiva principal de la página
  const textoPlano = normalizarTexto(html.replace(/<[^>]+>/g, ' '));
  const regexFrase = /\b(\d{3,4})\s*:\s*[^.]{5,140}?\bPRIMER PREMIO DE LA QUINIELA\s+(CIUDAD|NACIONAL|BUENOS AIRES|PROVINCIA|CORDOBA|SANTA FE|ENTRE RIOS)\s*,?\s*TURNO\s+(PREVIA|PRIMERA|MATUTINA|VESPERTINA|NOCTURNA)\b/g;
  let matchFrase;

  while ((matchFrase = regexFrase.exec(textoPlano)) !== null) {
    const loteriasFrase = detectarLoterias(matchFrase[2]);
    const sorteoFrase = MAPA_TURNO_TEXTO[matchFrase[3]];
    if (loteriasFrase.length === 1 && sorteoFrase) {
      const num = formatearNumero(loteriasFrase[0], matchFrase[1]);
      if (num !== '0000' && !extraidos[`${sorteoFrase}_${loteriasFrase[0]}`]) {
        extraidos[`${sorteoFrase}_${loteriasFrase[0]}`] = num;
      }
    }
  }

  return extraidos;
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const listas = await Promise.all(
      TURNOS.map((t) => obtenerTurno(t).catch(() => ({})))
    );

    const resultados = Object.assign({}, ...listas);
    return res.status(200).json({ ok: true, resultados });
  } catch (err) {
    return res.status(500).json({ ok: false, resultados: {} });
  }
};