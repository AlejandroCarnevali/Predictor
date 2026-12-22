# Prepara las imágenes de los reels y carruseles a partir de las capturas reales.
from __future__ import annotations

import os

from PIL import Image

from diseno import (
    AQUI, BORDE, CIAN, NEGRITA, NUMEROS, ORO, PANEL2, REGULAR, ROJO,
    SEMINEGRITA, TENUE, TENUE2, TEXTO, VERDE, VIOLETA,
    barra, chip, envolver, fuente, fondo, logo, parrafo, rect, rgb, texto, triangulo,
)

CAPTURAS = os.path.join(AQUI, "capturas")
ASSETS = os.path.join(AQUI, "assets")
os.makedirs(ASSETS, exist_ok=True)


def abrir(nombre: str) -> Image.Image:
    return Image.open(os.path.join(CAPTURAS, nombre)).convert("RGB")


def guardar(img: Image.Image, nombre: str, ancho_max: int | None = None):
    if ancho_max and img.width > ancho_max:
        alto = int(img.height * ancho_max / img.width)
        img = img.resize((ancho_max, alto), Image.LANCZOS)
    ruta = os.path.join(ASSETS, nombre)
    img.save(ruta, "PNG", optimize=True)
    print(nombre, img.size, round(os.path.getsize(ruta) / 1024), "KB")


def main():
    # Capturas reales, ajustadas al tamaño que usan los renderizadores.
    guardar(abrir("panel-vista.png"), "panel-vista.png", 1600)
    guardar(abrir("grafico.png"), "grafico.png", 1200)
    guardar(abrir("backtest.png"), "backtest.png", 1600)
    guardar(abrir("top10.png"), "top10.png", 1600)
    guardar(abrir("radar.png"), "radar.png", 1600)
    guardar(abrir("alertas.png"), "alertas.png", 764)
    guardar(abrir("botsito.png"), "botsito.png", 764)
    guardar(abrir("prediccion.png"), "prediccion.png", 1200)
    guardar(abrir("landing.png"), "landing.png", 1600)
    guardar(abrir("analisis.png"), "analisis.png", 1600)
    guardar(abrir("noticias.png"), "noticias.png", 1600)

    # --- Tarjeta diseñada: conversación con Botsito (1600 x 1000) -------------
    img = fondo(1600, 1000, CIAN, VIOLETA, 0.85)
    rect(img, (36, 36, 1564, 964), 44, fill=rgb("#0b1322"), outline=rgb(BORDE), width=2)

    logo(img, 84, 72, 68)
    texto(img, (168, 78), "BOTSITO", fuente(NEGRITA, 40), rgb(TEXTO))
    texto(img, (168, 128), "Asistente de Predictor Cripto", fuente(REGULAR, 19), rgb(TENUE))

    f_chip = fuente(SEMINEGRITA, 21)
    w_chip, _ = chip(img, 0, -1000, "VENDER", f_chip, ROJO, fondo=32, borde=120)
    chip(img, 636 - w_chip, 80, "VENDER", f_chip, ROJO, fondo=32, borde=120)

    f_sub = fuente(REGULAR, 20)
    y = parrafo(img, 84, 198, "Lee 15m y confirma con 1h y 4h · fuerza 98/100 · confianza alta", f_sub, rgb(TENUE), 550)
    barra(img, 84, y + 20, 550, 12, 98)
    y = parrafo(img, 84, y + 58, "Botsito ve venta en 15m con fuerza 98/100; 1h baja y 4h baja.", fuente(NEGRITA, 26), rgb(TEXTO), 556)

    f_lab = fuente(SEMINEGRITA, 15)
    f_val = fuente(NEGRITA, 22)
    cajas = [
        ("ENTRADA", ["44.595,15–", "44.643,20"]),
        ("STOP", ["45.049,19"]),
        ("OBJETIVO", ["43.711,10"]),
    ]
    x0 = 84
    for i, (lab, valores) in enumerate(cajas):
        x = x0 + i * 186
        rect(img, (x, 402, x + 174, 518), 18, fill=rgb(PANEL2), outline=rgb(BORDE), width=2)
        texto(img, (x + 16, 416), lab, f_lab, rgb(TENUE2))
        for k, v in enumerate(valores):
            texto(img, (x + 16, 444 + k * 32), v, f_val, rgb(TEXTO))

    f_bullet = fuente(REGULAR, 20)
    yy = 548
    for linea in [
        "Tendencia bajista en 15m: la EMA 20 va bajo la 50 y baja.",
        "Precio en la parte baja del rango de 55 velas.",
    ]:
        triangulo(img, 84, yy + 7, arriba=False, color=ROJO, tam=8)
        texto(img, (100, yy), linea, f_bullet, rgb(TENUE))
        yy += 34
    texto(img, (84, yy + 2), "Volumen bajo: el movimiento puede engañar.", fuente(REGULAR, 18), rgb(TENUE2))
    parrafo(img, 84, yy + 40, "No es asesoría financiera. Botsito lee el mercado; no ejecuta órdenes.", fuente(REGULAR, 16), rgb(TENUE2), 540)

    # Columna derecha: chat.
    rect(img, (676, 70, 678, 930), 1, fill=rgb(BORDE))
    texto(img, (716, 84), "PREGÚNTALE A BOTSITO", fuente(SEMINEGRITA, 18), rgb(TENUE2))

    f_user = fuente(NEGRITA, 24)
    rect(img, (1080, 120, 1512, 214), 24, fill=rgb(CIAN, 22), outline=rgb(CIAN, 80), width=2)
    texto(img, (1108, 138), "¿Compro BTC?", f_user, rgb(TEXTO))
    texto(img, (1108, 178), "16:32", fuente(REGULAR, 14), rgb(TENUE2))

    parrafos = [
        "BTC/USDT · 15m: Botsito ve vender (fuerza 98/100, confianza alta).",
        "Ahora está en 44.645,53 USDT (-4,57 % en 24 h).",
        "Entrada 44.595,15–44.643,20 · stop 45.049,19 · objetivo 43.711,10 (R/B 2.00).",
        "En contra: tendencia bajista en 15m; precio en la parte baja del rango de 55 velas.",
        "Lectura con reglas sobre datos en vivo; no es una orden ni asesoría financiera.",
    ]
    f_bot = fuente(REGULAR, 21)
    inter = 31
    lineas = [envolver(img, p, f_bot, 742) for p in parrafos]
    alto = 30 * 2 + sum(len(l) for l in lineas) * inter + (len(lineas) - 1) * 12
    rect(img, (716, 244, 1512, 244 + alto), 24, fill=rgb(PANEL2), outline=rgb(BORDE), width=2)
    yy = 244 + 30
    for l in lineas:
        for linea in l:
            texto(img, (742, yy), linea, f_bot, rgb(TEXTO))
            yy += inter
        yy += 12
    texto(img, (742, 244 + alto - 34), "16:32", fuente(REGULAR, 14), rgb(TENUE2))

    sug_y = 244 + alto + 26
    f_sug = fuente(REGULAR, 17)
    xs = 716
    for s in ["¿Cómo está el mercado?", "¿Miedo y codicia?", "¿Noticias?"]:
        w, _ = chip(img, xs, sug_y, s, f_sug, TENUE, fondo=16, borde=70)
        xs += w + 12

    # Segundo intercambio breve, para mostrar que responde de todo el mercado.
    y2 = sug_y + 58
    rect(img, (1180, y2, 1512, y2 + 64), 22, fill=rgb(CIAN, 22), outline=rgb(CIAN, 80), width=2)
    texto(img, (1206, y2 + 16), "¿Miedo y codicia?", fuente(NEGRITA, 20), rgb(TEXTO))
    rect(img, (716, y2 + 76, 1512, y2 + 164), 22, fill=rgb(PANEL2), outline=rgb(BORDE), width=2)
    texto(img, (742, y2 + 92), "Miedo y codicia: 12/100 (miedo extremo).", fuente(REGULAR, 19), rgb(TEXTO))
    texto(img, (742, y2 + 122), "Es un termómetro del ánimo, no una señal.", fuente(REGULAR, 19), rgb(TEXTO))
    texto(img, (716, y2 + 182), "Ejemplo de una lectura con datos en vivo de Binance.", fuente(REGULAR, 16), rgb(TENUE2))
    chip(img, 84, 812, "Datos públicos de Binance", fuente(SEMINEGRITA, 17), CIAN, fondo=16, borde=70)
    chip(img, 84, 862, "Sin claves", fuente(SEMINEGRITA, 17), VERDE, fondo=16, borde=70)
    ruta = os.path.join(ASSETS, "botsito-chat.png")
    img.convert("RGB").save(ruta, "PNG", optimize=True)
    print("botsito-chat.png", img.size, round(os.path.getsize(ruta) / 1024), "KB")

    # --- Tarjeta diseñada: señales del top 10 (1600 x 1000) --------------------
    img = fondo(1600, 1000, CIAN, VERDE, 0.8)
    rect(img, (36, 36, 1564, 964), 44, fill=rgb("#0b1322"), outline=rgb(BORDE), width=2)
    logo(img, 64, 54, 54)
    texto(img, (132, 58), "TOP 10 OPORTUNIDADES", fuente(NEGRITA, 34), rgb(TEXTO))
    texto(img, (132, 104), "Botsito revisa los 20 pares y ordena los diez con más fuerza.", fuente(REGULAR, 19), rgb(TENUE))
    f_c = fuente(SEMINEGRITA, 20)
    wc, _ = chip(img, 0, -1000, "CADA 5 MIN", f_c, ORO, fondo=26, borde=110)
    chip(img, 1512 - wc, 62, "CADA 5 MIN", f_c, ORO, fondo=26, borde=110)
    texto(img, (64, 158), "Ejemplo de escaneo · marco 15m · 10 con señal clara", fuente(REGULAR, 17), rgb(TENUE2))

    columnas = [
        (88, "la", "#"),
        (140, "la", "PAR"),
        (430, "la", "SEÑAL"),
        (640, "la", "FUERZA"),
        (1110, "ra", "PRECIO"),
        (1280, "ra", "24 H"),
        (1340, "la", "TENDENCIA"),
    ]
    f_th = fuente(SEMINEGRITA, 14)
    for x, anc, tit in columnas:
        texto(img, (x, 212), tit, f_th, rgb(TENUE2), anchor=anc)
    rect(img, (64, 246, 1536, 248), 1, fill=rgb(BORDE))

    filas = [
        ("BTC/USDT", 86, "44.584,48", "-4,80 %", "bajista"),
        ("NEAR/USDT", 86, "2,16", "-8,45 %", "bajista"),
        ("SHIB/USDT", 86, "0,00000308", "-4,64 %", "bajista"),
        ("XLM/USDT", 78, "0,1108", "-6,02 %", "lateral"),
        ("BCH/USDT", 77, "173,30", "-6,12 %", "lateral"),
    ]
    f_num = fuente(NEGRITA, 20)
    f_cel = fuente(REGULAR, 19)
    y = 278
    for i, (par, fuerza, precio, cambio, tendencia) in enumerate(filas):
        texto(img, (88, y + 34), str(i + 1), fuente(REGULAR, 19), rgb(TENUE2))
        rect(img, (140, y + 14, 306, y + 70), 12, fill=rgb(PANEL2), outline=rgb(BORDE), width=2)
        texto(img, (160, y + 30), par, fuente(SEMINEGRITA, 20), rgb(TEXTO))
        chip(img, 430, y + 18, "VENDER", fuente(SEMINEGRITA, 18), ROJO, fondo=30, borde=110, pad_x=18, pad_y=10)
        barra(img, 640, y + 34, 180, 10, fuerza)
        texto(img, (836, y + 28), str(fuerza), fuente(NUMEROS, 22), rgb(TEXTO))
        texto(img, (1110, y + 28), precio, f_num, rgb(TEXTO), anchor="ra")
        texto(img, (1280, y + 28), cambio, f_num, rgb(ROJO), anchor="ra")
        texto(img, (1340, y + 30), tendencia, f_cel, rgb(TENUE))
        rect(img, (64, y + 92, 1536, y + 93), 1, fill=rgb("#16223a"))
        y += 104

    texto(img, (64, 850), "«Comprar» y «Vender» son análisis, no órdenes.", fuente(REGULAR, 18), rgb(TENUE))
    texto(img, (64, 886), "No es asesoría financiera.", fuente(REGULAR, 18), rgb(TENUE))

    ruta = os.path.join(ASSETS, "senales-top5.png")
    img.convert("RGB").save(ruta, "PNG", optimize=True)
    print("senales-top5.png", img.size, round(os.path.getsize(ruta) / 1024), "KB")


if __name__ == "__main__":
    main()
