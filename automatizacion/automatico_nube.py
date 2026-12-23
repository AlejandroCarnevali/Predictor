#!/usr/bin/env python3
"""Simulación en la nube del Bot automático de Predictor.

Lo ejecuta GitHub Actions cada pocos minutos. No usa claves de Binance ni
órdenes reales: corre los cinco bots configurados en modo papel con los datos
públicos de mercado y publica un JSON que consume el panel de Predictor Cripto.

Uso:
    python automatizacion/automatico_nube.py --motor ../predictor-automatico \
        --estado ../estado-nube
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any, Callable


BASE_MERCADO = "https://data-api.binance.vision"
CLAVES_SENSIBLES = (
    "BINANCE_API_KEY",
    "BINANCE_API_SECRET",
    "PREDICTOR_LIVE",
    "PREDICTOR_SIGNING",
    "PREDICTOR_ED25519_ENCODING",
)


def ahora_iso() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def _validar_seleccion(
    seleccion: Any,
    disponibles: set[str],
    contexto: str,
) -> dict[str, str]:
    if seleccion is None:
        seleccion = {}
    if not isinstance(seleccion, dict):
        raise ValueError(f"{contexto}: seleccion debe ser un objeto bot -> par")
    salida: dict[str, str] = {}
    for bot, par in seleccion.items():
        symbol = str(par).strip().upper()
        if not symbol:
            continue
        if "/" not in symbol:
            raise ValueError(f"{contexto}: el par de {bot!r} debe incluir la barra (BTC/USDT)")
        if disponibles and symbol not in disponibles:
            raise ValueError(f"{contexto}: par no disponible para {bot!r}: {symbol!r}")
        salida[str(bot)] = symbol
    return salida


def cargar_config_pares(ruta: Path | None) -> tuple[dict[str, str], dict[str, dict[str, str]]]:
    """Lee la selección base y las selecciones por usuario de automatico-config."""
    if ruta is None:
        return {}, {}
    if not ruta.exists():
        raise FileNotFoundError(f"No se encontró la selección de pares: {ruta}")
    datos = json.loads(ruta.read_text(encoding="utf-8"))
    if not isinstance(datos, dict):
        raise ValueError("La selección de pares debe ser un objeto JSON")
    disponibles = {
        str(par).strip().upper()
        for par in (datos.get("disponibles") or [])
        if str(par).strip()
    }
    base = _validar_seleccion(datos.get("seleccion") or {}, disponibles, "base")
    usuarios: dict[str, dict[str, str]] = {}
    entradas = datos.get("usuarios") or {}
    if not isinstance(entradas, dict):
        raise ValueError("usuarios debe ser un objeto por identificador")
    for slug, entrada in entradas.items():
        if not re.fullmatch(r"[0-9a-f]{12,64}", str(slug)):
            raise ValueError(f"Identificador de usuario inválido: {slug!r}")
        if isinstance(entrada, dict):
            eleccion = entrada.get("seleccion") or {}
        else:
            eleccion = entrada
        if not isinstance(eleccion, dict):
            raise ValueError(f"usuario {slug}: seleccion debe ser un objeto bot -> par")
        fusion = dict(base)
        fusion.update(eleccion)
        usuarios[str(slug)] = _validar_seleccion(fusion, disponibles, f"usuario {slug}")
    return base, usuarios


def preparar_configs(
    motor: Path,
    destino: Path,
    seleccion: dict[str, str] | None = None,
) -> list[Path]:
    """Copia las configuraciones y aplica el par elegido para cada bot."""
    origen = motor / "config" / "bots"
    if not origen.is_dir():
        raise FileNotFoundError(f"No se encontró {origen}")
    destino.mkdir(parents=True, exist_ok=True)
    rutas: list[Path] = []
    for archivo in sorted(origen.glob("*.json")):
        datos = json.loads(archivo.read_text(encoding="utf-8"))
        exchange = datos.setdefault("exchange", {})
        exchange["testnet"] = False
        exchange["base_url"] = BASE_MERCADO
        nombre = str(datos.get("name") or archivo.stem)
        if seleccion and nombre in seleccion:
            datos.setdefault("market", {})["symbol"] = seleccion[nombre].replace("/", "").upper()
        salida = destino / archivo.name
        salida.write_text(json.dumps(datos, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        rutas.append(salida)
    return rutas


def entorno_simulacion(motor: Path) -> dict[str, str]:
    """Entorno sin claves: aunque el repositorio tenga secretos, esto es papel."""
    env = os.environ.copy()
    for clave in CLAVES_SENSIBLES:
        env.pop(clave, None)
    env["PYTHONUNBUFFERED"] = "1"
    previo = env.get("PYTHONPATH", "")
    env["PYTHONPATH"] = str(motor) + (os.pathsep + previo if previo else "")
    return env


def ejecutar_paso(motor: Path, config: Path, data_dir: Path, env: dict[str, str]) -> dict[str, Any]:
    comando = [
        sys.executable,
        "-m",
        "predictor_automatico",
        "--data-dir",
        str(data_dir),
        "paper",
        "--bot",
        str(config),
        "--once",
    ]
    try:
        resultado = subprocess.run(
            comando,
            cwd=str(motor),
            env=env,
            capture_output=True,
            text=True,
            timeout=240,
        )
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": "El paso de simulación superó 240 segundos."}
    if resultado.returncode != 0:
        detalle = (resultado.stderr or resultado.stdout or "").strip()
        return {"ok": False, "error": detalle[-1200:]}
    return {"ok": True}


def cargar_modulos(motor: Path):
    sys.path.insert(0, str(motor))
    from predictor_automatico import config as motor_config
    from predictor_automatico import panel as motor_panel

    return motor_config, motor_panel


def seguro(fn: Callable[[], Any]) -> tuple[Any, str | None]:
    try:
        return fn(), None
    except Exception as exc:  # noqa: BLE001 - el panel debe seguir vivo
        return None, f"{type(exc).__name__}: {exc}"


def escribir_json(ruta: Path, datos: dict[str, Any]) -> None:
    ruta.parent.mkdir(parents=True, exist_ok=True)
    temporal = ruta.with_suffix(ruta.suffix + ".tmp")
    temporal.write_text(json.dumps(datos, ensure_ascii=False), encoding="utf-8")
    temporal.replace(ruta)


def generar_estado(motor: Path, estado_dir: Path, config_dir: Path) -> dict[str, Any]:
    motor_config, motor_panel = cargar_modulos(motor)
    # Panel y config deben leer las copias con base_url público de mercado.
    motor_config.BOTS_DIR = config_dir
    motor_panel.BOTS_DIR = config_dir

    estado_dir.mkdir(parents=True, exist_ok=True)
    data_dir = estado_dir / "datos"
    data_dir.mkdir(parents=True, exist_ok=True)

    panel = motor_panel.Panel(data_dir=str(data_dir))
    generado = ahora_iso()
    meta_path = estado_dir / "meta.json"
    meta: dict[str, Any] = {}
    if meta_path.is_file():
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            meta = {}
    inicio = str(meta.get("inicio") or generado)
    iteraciones = int(meta.get("iteraciones") or 0) + 1
    meta.update({"inicio": inicio, "ultima": generado, "iteraciones": iteraciones})
    escribir_json(meta_path, meta)

    snapshot: dict[str, Any] = {
        "generado": generado,
        "nube": True,
        "meta": {"inicio": inicio, "ultima": generado, "iteraciones": iteraciones, "modo": "paper"},
        "bots": {"ok": True, "nube": True, "bots": []},
        "resumen": {},
        "cuenta": {},
        "diario": {},
        "botsito": {},
        "backtest": {},
        "errores": [],
    }

    try:
        bots = panel.bots()
        snapshot["bots"]["bots"] = bots
        motor_activo = {
            "bot": "",
            "activo": True,
            "modo": "paper",
            "desde": inicio,
            "iteraciones": iteraciones,
            "errores": 0,
            "ultimo_mensaje": "Simulación programada en GitHub Actions",
            "error": None,
            "detenido_por": "",
        }
        for bot in bots:
            nombre = str(bot.get("nombre") or "")
            if not nombre:
                continue
            motor_bot = dict(motor_activo, bot=nombre)

            resumen, error = seguro(lambda n=nombre: panel.resumen(n, con_mercado=True))
            if resumen is not None:
                resumen["nube"] = True
                entorno = resumen.setdefault("entorno", {})
                entorno.update({"origen": "nube", "datos": "nube", "credenciales": False})
                resumen["motor"] = motor_bot
                snapshot["resumen"][nombre] = resumen
            else:
                snapshot["errores"].append({"bot": nombre, "seccion": "resumen", "error": error})

            for seccion, campo, fn in (
                ("cuenta", "cuenta", lambda n=nombre: panel.cuenta(n)),
                ("diario", "diario", lambda n=nombre: panel.diario(n, limite=40)),
                ("botsito", "lectura", lambda n=nombre: panel.botsito(n)),
                ("backtest", "resultado", lambda n=nombre: panel.backtest(n, limite=1000, inicial=1000)),
            ):
                valor, error = seguro(fn)
                if valor is not None:
                    snapshot[seccion][nombre] = {"ok": True, campo: valor}
                else:
                    snapshot[seccion][nombre] = {"ok": False, "error": error}
                    snapshot["errores"].append({"bot": nombre, "seccion": seccion, "error": error})
    finally:
        panel.supervisor.apagar()

    return snapshot


def simular_conjunto(
    motor: Path,
    seleccion: dict[str, str],
    estado_destino: Path,
    env: dict[str, str],
    etiqueta: str = "base",
) -> dict[str, Any]:
    """Ejecuta los cinco bots con su cartera propia y escribe el estado del conjunto."""
    with tempfile.TemporaryDirectory(prefix="predictor-nube-") as temporal:
        configs = preparar_configs(motor, Path(temporal), seleccion)
        if not configs:
            raise RuntimeError("No hay configuraciones de bots.")
        estado_destino.mkdir(parents=True, exist_ok=True)
        data_dir = estado_destino / "datos"
        data_dir.mkdir(parents=True, exist_ok=True)

        fallos: list[dict[str, str]] = []
        for config in configs:
            nombre = config.stem
            resultado = ejecutar_paso(motor, config, data_dir, env)
            if not resultado.get("ok"):
                fallos.append({"bot": nombre, "error": resultado.get("error")})
                print(f"[nube] {etiqueta}/{nombre}: ERROR {resultado.get('error')}", file=sys.stderr)
            else:
                print(f"[nube] {etiqueta}/{nombre}: paso de simulación completado")

        snapshot = generar_estado(motor, estado_destino, Path(temporal))
        if fallos:
            snapshot["errores"] = (snapshot.get("errores") or []) + [
                {"bot": f["bot"], "seccion": "paso", "error": f["error"]} for f in fallos
            ]
        escribir_json(estado_destino / "automatico.json", snapshot)
        print(
            f"[nube] estado {etiqueta} publicado: {len(snapshot['bots'].get('bots', []))} bots · "
            f"{len(snapshot.get('errores', []))} avisos · {snapshot['generado']}"
        )
        return snapshot


def main() -> int:
    parser = argparse.ArgumentParser(description="Simulación en la nube del Bot automático")
    parser.add_argument("--motor", required=True, help="Carpeta del repositorio Predictor-Automatico")
    parser.add_argument("--estado", required=True, help="Carpeta de estado que se publicará")
    parser.add_argument(
        "--pares",
        default=None,
        help="JSON de la rama automatico-config con la selección base y las selecciones por usuario",
    )
    args = parser.parse_args()

    motor = Path(args.motor).resolve()
    estado_dir = Path(args.estado).resolve()
    env = entorno_simulacion(motor)
    try:
        seleccion_base, usuarios = cargar_config_pares(Path(args.pares)) if args.pares else ({}, {})
    except Exception as exc:  # noqa: BLE001
        print(f"[nube] selección de pares inválida: {exc}", file=sys.stderr)
        return 1

    estado_dir.mkdir(parents=True, exist_ok=True)
    try:
        simular_conjunto(motor, seleccion_base, estado_dir, env, "base")
    except Exception as exc:  # noqa: BLE001
        print(f"[nube] No se pudo generar el estado base: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1

    for slug, seleccion in usuarios.items():
        print(f"[nube] usuario {slug}: inicio")
        try:
            simular_conjunto(
                motor,
                seleccion,
                estado_dir / "usuarios" / slug,
                env,
                f"usuario {slug}",
            )
        except Exception as exc:  # noqa: BLE001
            print(
                f"[nube] usuario {slug}: ERROR {type(exc).__name__}: {exc}",
                file=sys.stderr,
            )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
