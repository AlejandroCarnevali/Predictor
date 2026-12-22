# Genera los 3 carruseles de Instagram (1080 x 1350, 4:5) de Predictor Cripto.
from __future__ import annotations

import os

from PIL import Image, ImageDraw, ImageFilter

import diseno as D

W, H = 1080, 1350
ASSETS = os.path.join(D.AQUI, "assets")
SALIDA = os.path.join(D.AQUI, "..", "carruseles")

CARRUSELES = [
    {
        "id": 1,
        "slug": "botsito",
        "titulo": "Botsito: así lee el mercado",
        "acento": D.CIAN,
        "acento2": D.VIOLETA,
        "slides": [
            {"tipo": "portada", "kicker": "ASISTENTE CON IA",
             "titulo": ["Botsito lee el mercado.", "Tú *decides*."],
             "cuerpo": "El asistente de Predictor Cripto que explica qué ve y por qué. Sin claves y con datos en vivo.",
             "imagen": "panel-vista.png"},
            {"tipo": "contenido", "kicker": "1 · TRES MARCOS",
             "titulo": ["El marco del bot", "y *dos superiores*."],
             "cuerpo": "Lo que pasa en 4 h pesa más que un rebote de 15 min. Botsito los lee juntos y los pondera.",
             "imagen": "grafico.png"},
            {"tipo": "contenido", "kicker": "2 · CINCO COMPONENTES",
             "titulo": ["Tendencia, estructura,", "MACD, RSI y *estrategias*."],
             "cuerpo": "Suma lo que ve en cada marco. Cada punto tiene su peso y su motivo: nada de cajas negras.",
             "imagen": "analisis.png"},
            {"tipo": "contenido", "kicker": "3 · NÚMEROS CLAROS",
             "titulo": ["Fuerza, entrada,", "stop y *objetivo*."],
             "cuerpo": "Niveles calculados con la volatilidad y tu TP/SL. La fuerza va de 0 a 100; la confianza también se explica.",
             "imagen": "botsito-chat.png"},
            {"tipo": "cita", "kicker": "4 · SIN VENTAJA",
             "titulo": ["Si no hay ventaja,", "te dice *esperar*."],
             "cuerpo": "No fuerza operaciones. Un «esperar» también es una respuesta."},
            {"tipo": "contenido", "kicker": "5 · CADA 5 MINUTOS",
             "titulo": ["Sus *10 mejores*", "oportunidades."],
             "cuerpo": "Recorre los 20 pares, los ordena por fuerza y muestra señales de compra o de venta con el panel abierto.",
             "imagen": "senales-top5.png"},
            {"tipo": "cierre", "kicker": "PREDICTOR CRIPTO",
             "titulo": ["Botsito lee el mercado.", "Tú *decides*."],
             "cuerpo": "14 días gratis · datos públicos de Binance.",
             "pills": ["Sin claves", "Datos en vivo", "No es asesoría financiera"]},
        ],
    },
    {
        "id": 2,
        "slug": "panel-con-reglas",
        "titulo": "Tu panel con reglas",
        "acento": D.VERDE,
        "acento2": D.CIAN,
        "slides": [
            {"tipo": "portada", "kicker": "PREDICTOR CRIPTO",
             "titulo": ["Un panel,", "no una *bola de cristal*."],
             "cuerpo": "Gráfico profesional, cuatro estrategias, backtest y avisos para operar con reglas.",
             "imagen": "landing.png"},
            {"tipo": "contenido", "kicker": "GRÁFICO PROFESIONAL",
             "titulo": ["Velas, indicadores", "y *dibujos*."],
             "cuerpo": "5 tipos de gráfico, 12 marcos, osciladores, medición, zoom y alertas. Temas claro y oscuro.",
             "imagen": "grafico.png"},
            {"tipo": "contenido", "kicker": "CUATRO ESTRATEGIAS",
             "titulo": ["Cuatro estrategias,", "parámetros *a la vista*."],
             "cuerpo": "Bandas de Bollinger + RSI, cruce de EMA, momentum y BB + RSI de doble filtro.",
             "imagen": "panel-vista.png"},
            {"tipo": "contenido", "kicker": "BACKTEST",
             "titulo": ["Prueba la idea", "antes de *arriesgar*."],
             "cuerpo": "1000 velas, comisiones y deslizamiento. El pasado no garantiza el futuro.",
             "imagen": "backtest.png"},
            {"tipo": "contenido", "kicker": "ALERTAS",
             "titulo": ["Avisos de precio", "y *RSI*."],
             "cuerpo": "Avisan dentro del panel, con precio o RSI y cruce arriba o abajo. Las noticias del día también están ahí.",
             "imagen": "alertas-form.png"},
            {"tipo": "contenido", "kicker": "ASISTENTE",
             "titulo": ["Botsito te lo", "*explica*."],
             "cuerpo": "Lee tres marcos, responde en vivo y te dice qué ve con niveles. Pregúntale lo que quieras.",
             "imagen": "botsito-chat.png"},
            {"tipo": "cierre", "kicker": "PREDICTOR CRIPTO",
             "titulo": ["Tu próxima operación", "empieza con una *regla*."],
             "cuerpo": "14 días gratis · datos públicos de Binance.",
             "pills": ["Sin claves", "Datos en vivo", "Tú decides"]},
        ],
    },
    {
        "id": 3,
        "slug": "lo-que-no-hace",
        "titulo": "3 cosas que este panel no hace",
        "acento": D.ORO,
        "acento2": D.CIAN,
        "slides": [
            {"tipo": "portada", "kicker": "TRANSPARENCIA",
             "titulo": ["3 cosas que este", "panel *no hace*."],
             "cuerpo": "Y por qué eso importa cuando se trata de tu dinero.",
             "imagen": "panel-vista.png"},
            {"tipo": "contenido", "kicker": "1 · TUS CLAVES",
             "titulo": ["No te pide claves", "de *exchange*."],
             "cuerpo": "El panel lee datos públicos de Binance. El bot automático es opcional y sus claves se quedan en tu equipo.",
             "imagen": "grafico.png"},
            {"tipo": "contenido", "kicker": "2 · TUS ÓRDENES",
             "titulo": ["No envía órdenes", "*por su cuenta*."],
             "cuerpo": "El panel analiza y te avisa; tú decides. El bot solo actúa cuando lo enciendes, con tres candados para operar en real.",
             "imagen": "alertas-form.png"},
            {"tipo": "contenido", "kicker": "3 · TUS EXPECTATIVAS",
             "titulo": ["No te promete", "ganar dinero."],
             "cuerpo": "Backtest y señales no garantizan resultados. No es asesoría financiera. Opera con dinero que puedas perder.",
             "imagen": "backtest.png"},
            {"tipo": "contenido", "kicker": "LO QUE SÍ HACE",
             "titulo": ["Te explica", "*por qué*."],
             "cuerpo": "Motor de análisis con motivos, Botsito que responde en vivo y niveles con relación riesgo/beneficio.",
             "imagen": "analisis.png"},
            {"tipo": "contenido", "kicker": "Y ADEMÁS",
             "titulo": ["Top 10 cada", "*5 minutos*."],
             "cuerpo": "Botsito recorre los 20 pares, los ordena por fuerza y te muestra señales de compra o de venta, con el panel abierto.",
             "imagen": "senales-top5.png"},
            {"tipo": "cierre", "kicker": "PREDICTOR CRIPTO",
             "titulo": ["Reglas claras,", "*decisiones tuyas*."],
             "cuerpo": "14 días gratis · datos públicos de Binance.",
             "pills": ["Sin claves", "Datos en vivo", "Tú decides"]},
        ],
    },
]


def imagen(nombre: str) -> Image.Image:
    return Image.open(os.path.join(ASSETS, nombre)).convert("RGBA")


def cabecera(img, indice, total):
    D.logo(img, 60, 48, 62)
    D.texto(img, (138, 54), "PREDICTOR CRIPTO", D.fuente(D.SEMINEGRITA, 17), D.rgb(D.TEXTO))
    D.texto(img, (138, 82), "ANÁLISIS CON REGLAS", D.fuente(D.SEMINEGRITA, 11), D.rgb(D.TENUE2))
    D.texto(img, (1020, 58), "%02d / %02d" % (indice, total), D.fuente(D.SEMINEGRITA, 16), D.rgb(D.TENUE2), anchor="ra")
    D.rect(img, (64, 132, 1016, 133), 1, fill=D.rgb("#1c2a44"))


def pie(img, acento, indice, total, final=False):
    D.texto(img, (64, 1274), "Predictor Cripto · @AlejandroCarnevaliCriptoTrading", D.fuente(D.REGULAR, 14), D.rgb(D.TENUE2))
    D.texto(img, (1016, 1274), "Escríbeme por Telegram" if final else "Desliza →",
            D.fuente(D.SEMINEGRITA, 14), D.rgb(acento), anchor="ra")
    d = ImageDraw.Draw(img)
    sep = 18
    x0 = W / 2 - (total - 1) * sep / 2
    for k in range(total):
        color = acento if k == indice - 1 else "#2b3c58"
        d.ellipse((x0 + k * sep - 4, 1310 - 4, x0 + k * sep + 4, 1310 + 4), fill=D.rgb(color))


def ajustar_titulo(img, lineas, max_w, max_size=68, min_size=40):
    for size in range(max_size, min_size - 1, -2):
        f = D.fuente(D.NEGRITA, size)
        if all(D.ancho(img, l.replace("*", ""), f) <= max_w for l in lineas):
            return f
    return D.fuente(D.NEGRITA, min_size)


def pegar_contenida(base, origen, x, y, max_w, max_h, radio=24, borde=D.BORDE):
    ratio = min(max_w / origen.width, max_h / origen.height)
    w = max(1, int(origen.width * ratio))
    h = max(1, int(origen.height * ratio))
    copia = origen.resize((w, h), Image.LANCZOS)
    px = x + (max_w - w) // 2
    py = y + (max_h - h) // 2
    capa = Image.new("RGBA", base.size, (0, 0, 0, 0))
    ImageDraw.Draw(capa).rounded_rectangle((px, py + 14, px + w, py + h + 14), radius=radio, fill=(0, 0, 0, 150))
    base.alpha_composite(capa.filter(ImageFilter.GaussianBlur(24)))
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w, h), radius=radio, fill=255)
    base.paste(copia, (px, py), mask)
    D.rect(base, (px, py, px + w, py + h), radio, outline=D.rgb(borde), width=2)
    return px, py, w, h


def pills_centradas(img, y, textos, font, color, max_w=900, gap=12):
    filas, fila, usado = [], [], 0
    for s in textos:
        w = int(D.ancho(img, s, font)) + 36
        if fila and usado + gap + w > max_w:
            filas.append(fila)
            fila, usado = [], 0
        usado += (gap if fila else 0) + w
        fila.append((s, w))
    if fila:
        filas.append(fila)
    yy = y
    for fila in filas:
        total = sum(w for _, w in fila) + gap * (len(fila) - 1)
        x = (W - total) // 2
        for s, w in fila:
            D.chip(img, x, yy, s, font, color, fondo=20, borde=90, pad_x=18, pad_y=10)
            x += w + gap
        yy += font.size + 20 + 12
    return yy


def cuerpo_centrado(img, y, texto, font, fill, max_w=900, interlinea=None):
    if interlinea is None:
        interlinea = int(font.size * 1.35)
    lineas = D.envolver(img, texto, font, max_w)
    for i, linea in enumerate(lineas):
        D.texto(img, (W // 2, y + i * interlinea), linea, font, fill, anchor="ma")
    return y + len(lineas) * interlinea


def arriba_kicker(img, y, kicker, acento, centrado=False):
    if centrado:
        D.texto(img, (W // 2, y), str(kicker).upper(), D.fuente(D.SEMINEGRITA, 19), D.rgb(acento), anchor="ma")
        return y + 42
    D.rect(img, (64, y + 8, 92, y + 11), 2, fill=D.rgb(acento))
    D.texto(img, (104, y), str(kicker).upper(), D.fuente(D.SEMINEGRITA, 19), D.rgb(acento))
    return y + 42


def dibujar(slide, indice, total, carrusel):
    acento = carrusel["acento"]
    img = D.fondo(W, H, acento, carrusel["acento2"], 0.9)
    cabecera(img, indice, total)
    tipo = slide["tipo"]

    if tipo == "cierre":
        D.logo(img, (W - 116) // 2, 220, 116)
        arriba_kicker(img, 372, slide["kicker"], acento, centrado=True)
        f_tit = ajustar_titulo(img, slide["titulo"], 900, 62, 40)
        y = D.titulo(img, W // 2, 430, slide["titulo"], f_tit, D.rgb(D.TEXTO), D.rgb(acento), centrado=True)
        y = cuerpo_centrado(img, y + 22, slide["cuerpo"], D.fuente(D.REGULAR, 26), D.rgb(D.TENUE))
        y = pills_centradas(img, y + 20, slide.get("pills", []), D.fuente(D.SEMINEGRITA, 18), acento)
        # CTA
        f_cta = D.fuente(D.NEGRITA, 32)
        w = int(D.ancho(img, "Escríbeme por Telegram", f_cta)) + 96
        x = (W - w) // 2
        y = max(y + 26, 860)
        D.rect(img, (x, y, x + w, y + 92), 46, fill=D.rgb(acento))
        D.texto(img, (W // 2, y + 46), "Escríbeme por Telegram", f_cta, D.rgb("#04121a"), anchor="mm")
        D.texto(img, (W // 2, y + 130), "@AlejandroCarnevaliCriptoTrading", D.fuente(D.SEMINEGRITA, 26), D.rgb(D.TEXTO), anchor="ma")
        D.texto(img, (W // 2, y + 190), "t.me/AlejandroCarnevaliCriptoTrading", D.fuente(D.REGULAR, 20), D.rgb(acento), anchor="ma")
        D.texto(img, (W // 2, 1190), "No es asesoría financiera. El trading conlleva riesgo.", D.fuente(D.REGULAR, 16), D.rgb(D.TENUE2), anchor="ma")
        pie(img, acento, indice, total, final=True)
        return img

    if tipo == "cita":
        y = arriba_kicker(img, 210, slide["kicker"], acento, centrado=True)
        D.rect(img, (80, 320, 1000, 1010), 44, fill=D.rgb(D.PANEL, 220), outline=D.rgb(acento, 80), width=2)
        f_tit = ajustar_titulo(img, slide["titulo"], 760, 64, 40)
        # altura aproximada del bloque para centrarlo en el panel
        alto = len(slide["titulo"]) * int(f_tit.size * 1.1)
        y = 500 - alto // 2
        y = D.titulo(img, W // 2, y, slide["titulo"], f_tit, D.rgb(D.TEXTO), D.rgb(acento), centrado=True)
        cuerpo_centrado(img, y + 28, slide["cuerpo"], D.fuente(D.REGULAR, 27), D.rgb(D.TENUE), 720)
        pie(img, acento, indice, total)
        return img

    if tipo == "dividido":
        f_tit = ajustar_titulo(img, slide["titulo"], 440, 50, 34)
        y = arriba_kicker(img, 176, slide["kicker"], acento)
        y = D.titulo(img, 64, y + 4, slide["titulo"], f_tit, D.rgb(D.TEXTO), D.rgb(acento))
        D.parrafo(img, 64, y + 18, slide["cuerpo"], D.fuente(D.REGULAR, 23), D.rgb(D.TENUE), 440)
        pegar_contenida(img, imagen(slide["imagen"]), 540, 250, 476, 900)
        pie(img, acento, indice, total)
        return img

    # portada / contenido
    y = arriba_kicker(img, 176, slide["kicker"], acento)
    f_tit = ajustar_titulo(img, slide["titulo"], 952, 68, 40)
    y = D.titulo(img, 64, y + 4, slide["titulo"], f_tit, D.rgb(D.TEXTO), D.rgb(acento))
    y = D.parrafo(img, 64, y + 16, slide["cuerpo"], D.fuente(D.REGULAR, 26), D.rgb(D.TENUE), 952)
    if slide.get("imagen"):
        pegar_contenida(img, imagen(slide["imagen"]), 64, y + 34, 952, 1240 - (y + 34))
    pie(img, acento, indice, total)
    return img


def hoja_contacto(carrusel, archivos, ruta):
    acento = carrusel["acento"]
    columnas, filas = 3, 3
    ancho_celda, alto_celda = 340, 425
    hueco = 16
    margen = (W - (columnas * ancho_celda + (columnas - 1) * hueco)) // 2
    img = D.fondo(W, H, carrusel["acento"], carrusel["acento2"], 0.5)
    y0 = margen
    for k, archivo in enumerate(archivos):
        col = k % columnas
        fila = k // columnas
        slide = Image.open(archivo).convert("RGBA").resize((ancho_celda, alto_celda), Image.LANCZOS)
        x = margen + col * (ancho_celda + hueco)
        y = y0 + fila * (alto_celda + hueco)
        mask = Image.new("L", (ancho_celda, alto_celda), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, ancho_celda, alto_celda), radius=18, fill=255)
        img.paste(slide, (x, y), mask)
        D.rect(img, (x, y, x + ancho_celda, y + alto_celda), 18, outline=D.rgb(acento), width=1)
    # celdas libres: marca
    for k in range(len(archivos), columnas * filas):
        col = k % columnas
        fila = k // columnas
        x = margen + col * (ancho_celda + hueco)
        y = y0 + fila * (alto_celda + hueco)
        D.rect(img, (x, y, x + ancho_celda, y + alto_celda), 18, fill=D.rgb(D.PANEL, 180), outline=D.rgb(D.BORDE), width=1)
        D.logo(img, x + ancho_celda // 2 - 34, y + 130, 68)
        D.texto(img, (x + ancho_celda // 2, y + 230), "Predictor Cripto", D.fuente(D.SEMINEGRITA, 18), D.rgb(D.TEXTO), anchor="ma")
        D.texto(img, (x + ancho_celda // 2, y + 262), "@AlejandroCarnevaliCriptoTrading", D.fuente(D.REGULAR, 12), D.rgb(D.TENUE2), anchor="ma")
    img.convert("RGB").save(ruta, "PNG", optimize=True)


def main():
    os.makedirs(SALIDA, exist_ok=True)
    for carrusel in CARRUSELES:
        carpeta = os.path.join(SALIDA, "carrusel-%02d-%s" % (carrusel["id"], carrusel["slug"]))
        os.makedirs(carpeta, exist_ok=True)
        archivos = []
        total = len(carrusel["slides"])
        for i, slide in enumerate(carrusel["slides"], 1):
            img = dibujar(slide, i, total, carrusel)
            ruta = os.path.join(carpeta, "%02d.png" % i)
            img.convert("RGB").save(ruta, "PNG", optimize=True)
            archivos.append(ruta)
            print("carrusel", carrusel["id"], "slide", i, os.path.basename(ruta), img.size, round(os.path.getsize(ruta) / 1024), "KB")
        hoja_contacto(carrusel, archivos, os.path.join(SALIDA, "contacto-%02d.png" % carrusel["id"]))
        print("contacto", carrusel["id"], "ok")


if __name__ == "__main__":
    main()
