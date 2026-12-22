@echo off
rem Abre el panel del bot automatico desde la carpeta de Predictor Cripto.
rem El motor vive en la carpeta vecina predictor-automatico.
setlocal
cd /d "%~dp0..\predictor-automatico"

where python >nul 2>nul
if errorlevel 1 (
    echo No se encontro Python en el PATH.
    echo Instale Python 3.11 o superior desde https://www.python.org/downloads/
    pause
    exit /b 1
)

python -m predictor_automatico panel --abrir
pause
