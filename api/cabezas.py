from http.server import BaseHTTPRequestHandler
import json
import re
import unicodedata
import urllib.request
from datetime import datetime, timezone, timedelta
from bs4 import BeautifulSoup

URL_FUENTE = "https://dejugadas.com/cabezas"

MAPA_LOTERIAS = {
    "CIUDAD": "CIUDAD",
    "NACIONAL": "CIUDAD",
    "LA NACIONAL": "CIUDAD",
    "PROVINCIA": "PROVINCIA",
    "BUENOS AIRES": "PROVINCIA",
    "CORDOBA": "CORDOBA",
    "SANTA FE": "SANTA FE",
    "ENTRE RIOS": "ENTRE RIOS",
    "MONTEVIDEO": "MONTEVIDEO",
    "URUGUAY": "MONTEVIDEO",
    "URUGUAYA": "MONTEVIDEO",
    "QUINIELA URUGUAYA": "MONTEVIDEO",
}

MAPA_SORTEOS = {
    "PREVIA": "LA PREVIA",
    "LA PREVIA": "LA PREVIA",
    "PRIMERA": "PRIMERA",
    "LA PRIMERA": "PRIMERA",
    "MATUTINO": "MATUTINA",
    "MATUTINA": "MATUTINA",
    "VESPERTINO": "VESPERTINA",
    "VESPERTINA": "VESPERTINA",
    "NOCTURNO": "NOCTURNA",
    "NOCTURNA": "NOCTURNA",
}

FRASES_FIN = {
    "QUINI 6",
    "TELEKINO",
    "LOTO PLUS",
    "BRINCO",
    "TODOS LOS DERECHOS",
    "TERMINOS Y CONDICIONES",
}


def normalizar(texto: str) -> str:
    sin_tildes = "".join(
        c for c in unicodedata.normalize("NFD", texto)
        if unicodedata.category(c) != "Mn"
    )
    return re.sub(r"\s+", " ", sin_tildes).strip().upper()


def obtener_cabezas():
    req = urllib.request.Request(
        URL_FUENTE,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/131.0.0.0 Safari/537.36"
            ),
            "Accept-Language": "es-AR,es;q=0.9",
        },
    )

    with urllib.request.urlopen(req, timeout=10) as resp:
        html = resp.read().decode("utf-8", errors="ignore")

    soup = BeautifulSoup(html, "html.parser")
    tokens = [t.strip() for t in soup.stripped_strings if t.strip()]

    fecha_pagina = None
    resultados = {}
    loteria_actual = None
    sorteo_pendiente = None
    sorteos_vistos = set()

    for token in tokens:
        if not fecha_pagina and re.fullmatch(r"\d{2}/\d{2}/\d{4}", token):
            fecha_pagina = token
            continue

        norm = normalizar(token)

        if any(frase in norm for frase in FRASES_FIN):
            loteria_actual = None
            sorteo_pendiente = None
            continue

        if norm in MAPA_LOTERIAS:
            loteria_actual = MAPA_LOTERIAS[norm]
            sorteo_pendiente = None
            sorteos_vistos = set()
            continue

        if not loteria_actual:
            continue

        if norm in MAPA_SORTEOS:
            sorteo_nombre = MAPA_SORTEOS[norm]
            if sorteo_nombre not in sorteos_vistos:
                sorteo_pendiente = sorteo_nombre
                sorteos_vistos.add(sorteo_nombre)
            else:
                sorteo_pendiente = None
            continue

        if sorteo_pendiente:
            if re.fullmatch(r"\d{4}", token):
                resultados[f"{sorteo_pendiente}_{loteria_actual}"] = token
                sorteo_pendiente = None
            elif token.startswith("-"):
                sorteo_pendiente = None

    tz_ar = timezone(timedelta(hours=-3))
    hoy_ar = datetime.now(tz_ar).strftime("%d/%m/%Y")

    return {
        "ok": True,
        "fecha_fuente": fecha_pagina or hoy_ar,
        "fecha_hoy": hoy_ar,
        "es_hoy": (fecha_pagina == hoy_ar) if fecha_pagina else True,
        "resultados": resultados,
    }


class handler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        try:
            payload = obtener_cabezas()
            status = 200
        except Exception as exc:
            payload = {"ok": False, "error": str(exc), "resultados": {}}
            status = 502

        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.end_headers()
        self.wfile.write(body)