@echo off
chcp 65001 >nul
title MQS Operacoes
cd /d "%~dp0"
where node >nul 2>nul || (echo Falta instalar o Node.js: https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm install
if not exist dist call npm run construir
start "" http://localhost:8751
node servidor/servidor.ts --real --rede
pause
