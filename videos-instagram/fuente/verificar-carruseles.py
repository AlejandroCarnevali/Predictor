# Verifica los carruseles (tamaño, cantidad y peso) y las portadas de los reels.
from __future__ import annotations

import glob
import os
import sys

from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
CARRUSELES = os.path.join(AQUI, "..", "carruseles")
PORTADAS = os.path.join(AQUI, "..", "portadas")
VIDEOS = os.path.join(AQUI, "..")

errores = []
slides = 0
for carpeta in sorted(glob.glob(os.path.join(CARRUSELES, "carrusel-*"))):
    archivos = sorted(glob.glob(os.path.join(carpeta, "*.png")))
    if len(archivos) != 7:
        errores.append("%s: %d slides (se esperaban 7)" % (os.path.basename(carpeta), len(archivos)))
    for archivo in archivos:
        im = Image.open(archivo)
        if im.size != (1080, 1350):
            errores.append("%s: %dx%d" % (archivo, im.width, im.height))
        if os.path.getsize(archivo) < 50 * 1024:
            errores.append("%s: archivo demasiado pequeño" % archivo)
        slides += 1

for i in (1, 2, 3):
    contacto = os.path.join(CARRUSELES, "contacto-%02d.png" % i)
    if not os.path.exists(contacto):
        errores.append("falta " + contacto)

portadas = 0
for archivo in sorted(glob.glob(os.path.join(PORTADAS, "reel-*.png"))):
    im = Image.open(archivo)
    if im.size != (1080, 1920):
        errores.append("%s: %dx%d" % (archivo, im.width, im.height))
    portadas += 1
if portadas != 3:
    errores.append("portadas: %d (se esperaban 3)" % portadas)

videos = sorted(glob.glob(os.path.join(VIDEOS, "reel-*.mp4")))
if len(videos) != 3:
    errores.append("videos: %d (se esperaban 3)" % len(videos))

for v in videos:
    print("video", os.path.basename(v), round(os.path.getsize(v) / 1024 / 1024, 2), "MB")

if errores:
    print("ERRORES:")
    for e in errores:
        print(" -", e)
    sys.exit(1)

print("OK: %d slides 1080x1350, 3 hojas de contacto, %d portadas 1080x1920, %d reels." % (slides, portadas, len(videos)))
