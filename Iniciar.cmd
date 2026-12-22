@echo off
chcp 65001 >nul
title Conversa em Ingles
cd /d "%~dp0"
if not exist servidor.mjs (
  echo Extraia o arquivo zip antes de abrir: botao direito no zip, Extrair tudo.
  pause
  exit /b
)
where node >nul 2>nul
if errorlevel 1 (
  echo O Node.js nao foi encontrado. Instale em https://nodejs.org e abra de novo.
  pause
  exit /b
)
node servidor.mjs
pause
