# Genera la pista de cada reel a partir de la música ambiental propia (musica-base.wav).
# La pista se recorta a la duración exacta del video, con fundido de entrada y salida.
from __future__ import annotations

import json
import os
import wave

import numpy as np

BASE = os.path.dirname(os.path.abspath(__file__))
FUENTE = os.path.join(BASE, "audio", "musica-base.wav")


def leer_wav(ruta):
    with wave.open(ruta, "rb") as w:
        canales = w.getnchannels()
        ancho = w.getsampwidth()
        freq = w.getframerate()
        frames = w.readframes(w.getnframes())
    if canales != 1 or ancho != 2:
        raise SystemExit("La música base debe ser PCM mono de 16 bits")
    return freq, np.frombuffer(frames, dtype=np.int16).astype(np.float64) / 32768.0


def main():
    os.makedirs(os.path.join(BASE, "audio"), exist_ok=True)
    freq, audio = leer_wav(FUENTE)
    datos = json.load(open(os.path.join(BASE, "reels.json"), encoding="utf-8"))

    for reel in datos["reels"]:
        total = sum(float(e["dur"]) for e in reel["escenas"])
        offset = float(reel.get("audioOffset") or 0)
        inicio = int(round(offset * freq))
        n = int(round(total * freq))
        if inicio + n > len(audio):
            raise SystemExit("La música no alcanza para el reel " + str(reel["id"]))
        tramo = audio[inicio:inicio + n].copy()

        pico = max(1e-9, float(np.max(np.abs(tramo))))
        tramo *= 0.62 / pico

        t = np.arange(n) / freq
        fade_in = np.clip(t / 0.65, 0, 1)
        fade_out = np.clip((total - t) / 1.25, 0, 1)
        tramo *= np.minimum(fade_in, fade_out)

        pcm = (np.clip(tramo, -1, 1) * 32767.0).astype(np.int16)
        ruta = os.path.join(BASE, "audio", "reel-%02d.wav" % reel["id"])
        with wave.open(ruta, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(freq)
            w.writeframes(pcm.tobytes())
        print("reel-%02d  %.2fs  %s" % (reel["id"], total, ruta))


if __name__ == "__main__":
    main()
