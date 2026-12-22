# Reempaqueta los MP4 fragmentados de Chrome (MediaRecorder) como MP4 estándar.
#
# Chrome graba MP4 fragmentado con mvhd/mdhd de duración cero. Chrome y algunos
# reproductores lo toleran, pero otros (Instagram, reproductores de escritorio)
# leen solo el primer fragmento y cortan el reel a ~3 segundos. Este script copia
# los mismos cuadros y audio, sin recodificar, y arma un MP4 con stbl, duración
# correcta y moov antes del mdat.
#
# Uso:
#   python arreglar-mp4.py archivo.mp4 [más archivos]
#   python arreglar-mp4.py --salida=destino.mp4 origen.mp4
from __future__ import annotations

import os
import struct
import sys
from pathlib import Path


def caja(tipo: str, contenido: bytes) -> bytes:
    return struct.pack(">I4s", len(contenido) + 8, tipo.encode("latin1")) + contenido


def cajas(data: bytes, inicio: int, fin: int):
    i = inicio
    while i + 8 <= fin:
        tam = int.from_bytes(data[i:i + 4], "big")
        tipo = data[i + 4:i + 8].decode("latin1")
        cab = 8
        if tam == 1:
            tam = int.from_bytes(data[i + 8:i + 16], "big")
            cab = 16
        elif tam == 0:
            tam = fin - i
        if tam < cab or i + tam > fin:
            break
        yield i, tam, tipo, cab
        i += tam


def hijo(data: bytes, inicio: int, fin: int, tipo: str):
    for i, tam, t, cab in cajas(data, inicio, fin):
        if t == tipo:
            return i, tam, cab
    return None


def cajas_hijas(data: bytes, inicio: int, fin: int, tipo: str):
    return [(i, tam, cab) for i, tam, t, cab in cajas(data, inicio, fin) if t == tipo]


def u32(b: bytes, off: int = 0) -> int:
    return int.from_bytes(b[off:off + 4], "big")


def u64(b: bytes, off: int = 0) -> int:
    return int.from_bytes(b[off:off + 8], "big")


def poner_u32(b: bytearray, off: int, valor: int) -> None:
    b[off:off + 4] = int(valor).to_bytes(4, "big")


def poner_u64(b: bytearray, off: int, valor: int) -> None:
    b[off:off + 8] = int(valor).to_bytes(8, "big")


def analizar_inicio(data: bytes):
    top = list(cajas(data, 0, len(data)))
    ftyp = next((x for x in top if x[2] == "ftyp"), None)
    moov = next((x for x in top if x[2] == "moov"), None)
    if ftyp is None or moov is None:
        raise ValueError("El archivo no tiene ftyp/moov")
    ftyp_bytes = data[ftyp[0]:ftyp[0] + ftyp[1]]
    mi, ms, mh = moov[0], moov[1], moov[3]

    mvhd = hijo(data, mi + mh, mi + ms, "mvhd")
    if mvhd is None:
        raise ValueError("El MP4 no tiene mvhd")
    mvhd_c = bytearray(data[mvhd[0] + mvhd[2]:mvhd[0] + mvhd[1]])
    mv_ver = mvhd_c[0]
    movie_ts = u32(mvhd_c, 20 if mv_ver == 1 else 12)

    tracks = []
    for ti, ts, th in cajas_hijas(data, mi + mh, mi + ms, "trak"):
        tkhd = hijo(data, ti + th, ti + ts, "tkhd")
        mdia = hijo(data, ti + th, ti + ts, "mdia")
        if tkhd is None or mdia is None:
            raise ValueError("Trak incompleto")
        tkhd_c = bytearray(data[tkhd[0] + tkhd[2]:tkhd[0] + tkhd[1]])
        mdhd = hijo(data, mdia[0] + mdia[2], mdia[0] + mdia[1], "mdhd")
        hdlr = hijo(data, mdia[0] + mdia[2], mdia[0] + mdia[1], "hdlr")
        minf = hijo(data, mdia[0] + mdia[2], mdia[0] + mdia[1], "minf")
        if mdhd is None or hdlr is None or minf is None:
            raise ValueError("Mdia incompleto")
        mdhd_c = bytearray(data[mdhd[0] + mdhd[2]:mdhd[0] + mdhd[1]])
        if tkhd_c[0] == 1:
            track_id = u32(tkhd_c, 20)
        else:
            track_id = u32(tkhd_c, 12)
        if mdhd_c[0] == 1:
            track_ts = u32(mdhd_c, 20)
        else:
            track_ts = u32(mdhd_c, 12)
        hdlr_bytes = data[hdlr[0]:hdlr[0] + hdlr[1]]
        hdlr_tipo = data[hdlr[0] + hdlr[2] + 8:hdlr[0] + hdlr[2] + 12].decode("latin1")
        stbl = hijo(data, minf[0] + minf[2], minf[0] + minf[1], "stbl")
        if stbl is None:
            raise ValueError("Minf sin stbl")
        stsd = hijo(data, stbl[0] + stbl[2], stbl[0] + stbl[1], "stsd")
        if stsd is None:
            raise ValueError("Stbl sin stsd")
        # Conserva vmhd/smhd/dinf y cualquier caja previa al stbl.
        previas = []
        for bi, bt, typ, bh in cajas(data, minf[0] + minf[2], minf[0] + minf[1]):
            if typ == "stbl":
                continue
            previas.append(data[bi:bi + bt])
        tracks.append({
            "id": track_id,
            "timescale": track_ts,
            "tipo": hdlr_tipo,
            "tkhd": tkhd_c,
            "mdhd": mdhd_c,
            "hdlr": hdlr_bytes,
            "previas": previas,
            "stsd": data[stsd[0]:stsd[0] + stsd[1]],
            "samples": [],
            "duration": 0,
        })
    por_id = {t["id"]: t for t in tracks}
    return ftyp_bytes, mvhd_c, movie_ts, tracks, por_id, mi


def leer_fragmentos(data: bytes, por_id):
    for moof_i, moof_t, moof_h in ((i, t, h) for i, t, typ, h in cajas(data, 0, len(data)) if typ == "moof"):
        for traf_i, traf_t, traf_h in cajas_hijas(data, moof_i + moof_h, moof_i + moof_t, "traf"):
            track_id = None
            base = None
            dur_def = size_def = flags_def = None
            tfdt = 0
            for bi, bt, typ, bh in cajas(data, traf_i + traf_h, traf_i + traf_t):
                c = data[bi + bh:bi + bt]
                if typ == "tfhd":
                    flags = u32(c) & 0xFFFFFF
                    track_id = u32(c, 4)
                    off = 8
                    if flags & 0x1:
                        base = u64(c, off); off += 8
                    if flags & 0x2:
                        off += 4
                    if flags & 0x8:
                        dur_def = u32(c, off); off += 4
                    if flags & 0x10:
                        size_def = u32(c, off); off += 4
                    if flags & 0x20:
                        flags_def = u32(c, off); off += 4
                    if base is None and flags & 0x20000:
                        base = moof_i
                elif typ == "tfdt":
                    tfdt = u64(c, 4) if c[0] == 1 else u32(c, 4)
                elif typ == "trun":
                    tflags = u32(c) & 0xFFFFFF
                    count = u32(c, 4)
                    off = 8
                    data_offset = None
                    first_flags = None
                    if tflags & 0x1:
                        data_offset = u32(c, off); off += 4
                    if tflags & 0x4:
                        first_flags = u32(c, off); off += 4
                    if base is None or data_offset is None:
                        raise ValueError("Fragmento sin base u offsets")
                    pos = base + data_offset
                    track = por_id.get(track_id)
                    if track is None:
                        raise ValueError("Track de fragmento desconocido: %r" % (track_id,))
                    for k in range(count):
                        dur = dur_def
                        size = size_def
                        sflags = flags_def
                        if tflags & 0x100:
                            dur = u32(c, off); off += 4
                        if tflags & 0x200:
                            size = u32(c, off); off += 4
                        if tflags & 0x400:
                            sflags = u32(c, off); off += 4
                        if tflags & 0x800:
                            off += 4
                        if k == 0 and first_flags is not None:
                            sflags = first_flags
                        if dur is None or size is None:
                            raise ValueError("Muestra sin duración o tamaño")
                        track["samples"].append({
                            "duration": dur,
                            "size": size,
                            "flags": sflags or 0,
                            "offset": pos,
                            "tfdt": tfdt,
                        })
                        pos += size


def stts_de(muestras):
    entradas = []
    for s in muestras:
        if entradas and entradas[-1][1] == s["duration"]:
            entradas[-1][0] += 1
        else:
            entradas.append([1, s["duration"]])
    payload = bytearray(struct.pack(">II", 0, len(entradas)))
    for n, d in entradas:
        payload += struct.pack(">II", n, d)
    return caja("stts", bytes(payload))


def stsc_de(muestras):
    if not muestras:
        return caja("stsc", struct.pack(">II", 0, 0))
    return caja("stsc", struct.pack(">IIIII", 0, 1, 1, len(muestras), 1))


def stsz_de(muestras):
    payload = bytearray(struct.pack(">III", 0, 0, len(muestras)))
    for s in muestras:
        payload += struct.pack(">I", s["size"])
    return caja("stsz", bytes(payload))


def stco_de(offset):
    return caja("stco", struct.pack(">II", 0, 1) + struct.pack(">I", offset))


def stss_de(muestras):
    claves = [i + 1 for i, s in enumerate(muestras) if (s["flags"] & 0x10000) == 0]
    payload = bytearray(struct.pack(">II", 0, len(claves)))
    for n in claves:
        payload += struct.pack(">I", n)
    return caja("stss", bytes(payload))


def construir_moov(ftyp_bytes, mvhd_c, movie_ts, tracks, offsets, duraciones):
    # duraciones: {track_id: duración en movie_ts}
    mvhd = bytearray(mvhd_c)
    dur_movie = max(duraciones.values()) if duraciones else 0
    if mvhd[0] == 1:
        poner_u64(mvhd, 24, dur_movie)
    else:
        poner_u32(mvhd, 16, dur_movie)
    partes = [caja("mvhd", bytes(mvhd))]
    for t in tracks:
        tkhd = bytearray(t["tkhd"])
        if tkhd[0] == 1:
            poner_u64(tkhd, 28, duraciones.get(t["id"], 0))
        else:
            poner_u32(tkhd, 20, duraciones.get(t["id"], 0))
        mdhd = bytearray(t["mdhd"])
        if mdhd[0] == 1:
            poner_u64(mdhd, 24, t["duration"])
        else:
            poner_u32(mdhd, 16, t["duration"])
        stbl = caja("stbl", t["stsd"] + stts_de(t["samples"]) + stsc_de(t["samples"]) +
                    stsz_de(t["samples"]) + stco_de(offsets.get(t["id"], 0)) +
                    (stss_de(t["samples"]) if t["tipo"] == "vide" else b""))
        minf = caja("minf", b"".join(t["previas"]) + stbl)
        mdia = caja("mdia", caja("mdhd", bytes(mdhd)) + t["hdlr"] + minf)
        partes.append(caja("trak", caja("tkhd", bytes(tkhd)) + mdia))
    return caja("moov", b"".join(partes))


def remuxear(entrada: Path, salida: Path) -> dict:
    data = entrada.read_bytes()
    ftyp_bytes, mvhd_c, movie_ts, tracks, por_id, _ = analizar_inicio(data)
    leer_fragmentos(data, por_id)
    if not tracks:
        raise ValueError("No hay pistas de video/audio")
    for t in tracks:
        t["duration"] = sum(s["duration"] for s in t["samples"])
        if not t["samples"]:
            raise ValueError("La pista %s no tiene muestras" % t["id"])
    # Datos por pista, en el mismo orden en que aparecen las pistas.
    datos = {}
    for t in tracks:
        datos[t["id"]] = b"".join(data[s["offset"]:s["offset"] + s["size"]] for s in t["samples"])
    duraciones = {
        t["id"]: int(round(t["duration"] / t["timescale"] * movie_ts))
        for t in tracks
    }
    # moov y offsets dependen uno del otro: se construye con ceros, se mide y se rearma.
    offsets = {t["id"]: 0 for t in tracks}
    moov = construir_moov(ftyp_bytes, mvhd_c, movie_ts, tracks, offsets, duraciones)
    mdat_inicio = len(ftyp_bytes) + len(moov) + 8
    acum = mdat_inicio
    for t in tracks:
        offsets[t["id"]] = acum
        acum += len(datos[t["id"]])
    moov = construir_moov(ftyp_bytes, mvhd_c, movie_ts, tracks, offsets, duraciones)
    mdat = caja("mdat", b"".join(datos[t["id"]] for t in tracks))
    resultado = ftyp_bytes + moov + mdat
    if len(resultado) != len(ftyp_bytes) + len(moov) + len(mdat):
        raise ValueError("Tamaño inconsistente")
    salida.write_bytes(resultado)
    return {
        "bytes": len(resultado),
        "duracion": max(duraciones.values()) / movie_ts,
        "pistas": [
            {"id": t["id"], "tipo": t["tipo"], "muestras": len(t["samples"]),
             "segundos": t["duration"] / t["timescale"],
             "claves": sum(1 for s in t["samples"] if (s["flags"] & 0x10000) == 0) if t["tipo"] == "vide" else None}
            for t in tracks
        ],
    }


def main(argv):
    salida = None
    archivos = []
    for a in argv:
        if a.startswith("--salida="):
            salida = Path(a.split("=", 1)[1])
        else:
            archivos.append(Path(a))
    if not archivos:
        raise SystemExit("Indique uno o más archivos MP4")
    for origen in archivos:
        destino = salida if salida is not None else origen
        if destino == origen:
            tmp = origen.with_name(origen.name + ".remux.tmp")
            info = remuxear(origen, tmp)
            os.replace(tmp, origen)
        else:
            info = remuxear(origen, destino)
        print("%s -> %s | %.3f s | %s" % (origen, destino, info["duracion"], info["pistas"]))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
