@echo off
rem Instala/atualiza a extensao em %LOCALAPPDATA%\OutlookEmailArchiver e abre as instrucoes.
rem Parametros opcionais sao repassados ao script, ex.: instalar.cmd -Language en
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\instalar.ps1" %*
if errorlevel 1 pause
