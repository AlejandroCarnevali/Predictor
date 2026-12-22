# Utilidades de diseño para las piezas de Instagram de Predictor Cripto.
from __future__ import annotations

import os

from PIL import Image, ImageDraw, ImageFilter, ImageFont

FUENTES = r"C:\Windows\Fonts"
AQUI = os.path.dirname(os.path.abspath(__file__))

# Paleta de la marca (la misma del panel).
FONDO = "#070b14"
PANEL = "#0d1524"
PANEL2 = "#111c30"
BORDE = "#1c2a44"
BORDE_SUAVE = "#16223a"
TEXTO = "#e6edf7"
TENUE = "#93a6c2"
TENUE2 = "#64748b"
CIAN = "#22d3ee"
VIOLETA = "#a78bfa"
VERDE = "#10b981"
ROJO = "#f43f5e"
ORO = "#e3b95a"

NEGRITA = "segoeuib.ttf"
SEMINEGRITA = "seguisb.ttf"
REGULAR = "segoeui.ttf"
NUMEROS = "bahnschrift.ttf"


def fuente(nombre: str, tam: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(os.path.join(FUENTES, nombre), tam)


def rgb(hexcolor: str, alfa: int = 255):
    h = str(hexcolor).lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), alfa)


def fondo(w: int, h: int, color1: str = CIAN, color2: str = VIOLETA, intensidad: float = 1.0) -> Image.Image:
    img = Image.new("RGBA", (w, h), rgb(FONDO))
    capa = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    d.ellipse((-int(w * 0.30), -int(h * 0.24), int(w * 0.55), int(h * 0.50)), fill=rgb(color1, int(64 * intensidad)))
    d.ellipse((w - int(w * 0.48), h - int(h * 0.52), w + int(w * 0.22), h + int(h * 0.18)), fill=rgb(color2, int(54 * intensidad)))
    capa = capa.filter(ImageFilter.GaussianBlur(150))
    img.alpha_composite(capa)
    puntos = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    pd = ImageDraw.Draw(puntos)
    for y in range(40, h, 46):
        for x in range(40, w, 46):
            pd.ellipse((x - 1, y - 1, x + 1, y + 1), fill=(255, 255, 255, 13))
    img.alpha_composite(puntos)
    return img


def rect(img, caja, r, fill=None, outline=None, width=1):
    # En RGBA, Pillow escribe el alfa tal cual; para colores semitransparentes hay
    # que dibujar en una capa y componerla, o el alfa se pierde al guardar en RGB.
    if (fill is not None and len(fill) == 4 and fill[3] < 255) or (
        outline is not None and len(outline) == 4 and outline[3] < 255
    ):
        capa = Image.new("RGBA", img.size, (0, 0, 0, 0))
        ImageDraw.Draw(capa).rounded_rectangle(caja, radius=r, fill=fill, outline=outline, width=width)
        img.alpha_composite(capa)
    else:
        ImageDraw.Draw(img).rounded_rectangle(caja, radius=r, fill=fill, outline=outline, width=width)


def texto(img, xy, s, font, fill, anchor="la"):
    ImageDraw.Draw(img).text(xy, s, font=font, fill=fill, anchor=anchor)


def ancho(img, s, font) -> float:
    return ImageDraw.Draw(img).textlength(s, font=font)


def envolver(img, s, font, max_w: int):
    palabras = str(s).split()
    lineas, actual = [], ""
    for p in palabras:
        prueba = (actual + " " + p).strip()
        if ancho(img, prueba, font) <= max_w or not actual:
            actual = prueba
        else:
            lineas.append(actual)
            actual = p
    if actual:
        lineas.append(actual)
    return lineas


def parrafo(img, x: int, y: int, s: str, font, fill, max_w: int, interlinea: int | None = None):
    if interlinea is None:
        interlinea = int(font.size * 1.35)
    lineas = envolver(img, s, font, max_w)
    d = ImageDraw.Draw(img)
    for i, linea in enumerate(lineas):
        d.text((x, y + i * interlinea), linea, font=font, fill=fill)
    return y + len(lineas) * interlinea


def titulo(img, x: int, y: int, lineas, font, color, acento, interlinea: int | None = None, centrado: bool = False) -> int:
    """Dibuja líneas de título; *texto* se pinta con el color de acento."""
    if interlinea is None:
        interlinea = int(font.size * 1.08)
    d = ImageDraw.Draw(img)
    for i, linea in enumerate(lineas):
        partes = str(linea).split("*")
        segmentos = [(p, j % 2 == 1) for j, p in enumerate(partes) if p]
        total = sum(ancho(img, p, font) for p, _ in segmentos)
        cx = (x - total / 2) if centrado else x
        for p, es_acento in segmentos:
            d.text((cx, y + i * interlinea), p, font=font, fill=(acento if es_acento else color))
            cx += ancho(img, p, font)
    return y + len(lineas) * interlinea


def chip(img, x: int, y: int, s: str, font, color: str, fondo: int = 26, borde: int = 105,
         pad_x: int = 18, pad_y: int = 10, radio: int | None = None):
    w = int(ancho(img, s, font)) + pad_x * 2
    h = font.size + pad_y * 2
    r = radio if radio is not None else h // 2
    rect(img, (x, y, x + w, y + h), r, fill=rgb(color, fondo), outline=rgb(color, borde), width=2)
    texto(img, (x + pad_x, y + pad_y - 2), s, font, rgb(color))
    return w, h


def _gradiente(w: int, h: int, c1: tuple, c2: tuple) -> Image.Image:
    img = Image.new("RGBA", (w, h))
    p = img.load()
    for x in range(max(1, w)):
        t = x / max(1, w - 1)
        color = tuple(int(c1[k] * (1 - t) + c2[k] * t) for k in range(3)) + (255,)
        for yy in range(h):
            p[x, yy] = color
    return img


def barra(img, x: int, y: int, w: int, h: int, pct: float, c1: str = CIAN, c2: str = VERDE):
    rect(img, (x, y, x + w, y + h), h // 2, fill=rgb(PANEL2), outline=rgb(BORDE), width=1)
    relleno = int(w * max(0, min(100, pct)) / 100)
    if relleno > 2:
        base = _gradiente(relleno, h, rgb(c1)[:3], rgb(c2)[:3])
        mask = Image.new("L", (relleno, h), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, relleno, h), radius=h // 2, fill=255)
        img.paste(base, (x, y), mask)


def triangulo(img, x: int, y: int, arriba: bool, color: str, tam: int = 8):
    d = ImageDraw.Draw(img)
    if arriba:
        d.polygon([(x, y + tam), (x + tam, y + tam), (x + tam / 2, y)], fill=rgb(color))
    else:
        d.polygon([(x, y), (x + tam, y), (x + tam / 2, y + tam)], fill=rgb(color))


def pegar_imagen(img, origen: Image.Image, xy, ancho_dest: int, alto_dest: int, radio: int = 28,
                 borde: str | None = None, borde_w: int = 2, sombra: bool = True):
    """Pega una imagen cubriendo el rectángulo destino, con esquinas redondeadas."""
    x, y = xy
    if sombra:
        capa = Image.new("RGBA", img.size, (0, 0, 0, 0))
        sd = ImageDraw.Draw(capa)
        sd.rounded_rectangle((x, y + 16, x + ancho_dest, y + alto_dest + 16), radius=radio, fill=(0, 0, 0, 150))
        capa = capa.filter(ImageFilter.GaussianBlur(26))
        img.alpha_composite(capa)
    ratio = max(ancho_dest / origen.width, alto_dest / origen.height)
    nw, nh = int(origen.width * ratio), int(origen.height * ratio)
    copia = origen.resize((nw, nh), Image.LANCZOS)
    left = (nw - ancho_dest) // 2
    top = (nh - alto_dest) // 2
    copia = copia.crop((left, top, left + ancho_dest, top + alto_dest)).convert("RGBA")
    mask = Image.new("L", (ancho_dest, alto_dest), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, ancho_dest, alto_dest), radius=radio, fill=255)
    img.paste(copia, (x, y), mask)
    if borde:
        rect(img, (x, y, x + ancho_dest, y + alto_dest), radio, outline=rgb(borde), width=borde_w)


def logo(img, x: int, y: int, tam: int):
    ruta = os.path.join(AQUI, "assets", "logo.png")
    if os.path.exists(ruta):
        icono = Image.open(ruta).convert("RGBA").resize((tam, tam), Image.LANCZOS)
        img.alpha_composite(icono, (x, y))
    else:
        rect(img, (x, y, x + tam, y + tam), tam // 4, fill=rgb(PANEL2), outline=rgb(CIAN), width=3)
