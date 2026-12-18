@echo off
setlocal
cd /d "%~dp0"
title AltAmino Web
where node >nul 2>nul
if errorlevel 1 goto faltaNode
node -e "const [a,b] = process.versions.node.split('.').map(Number);process.exit(a>22 || (a===22 && b>=12) ? 0 : 1)"
if errorlevel 1 goto faltaNode
node server\local.js --probe
if errorlevel 2 goto erro
if not errorlevel 1 goto abrir
if not exist "node_modules\express\package.json" (
  echo Preparando o AltAmino Web. A primeira instalacao usa a internet.
  call npm ci --no-audit --no-fund
  if errorlevel 1 goto erro
)
if not exist "dist-web\index.html" (
  call npm run build:local
  if errorlevel 1 goto erro
)
echo.
echo Para desligar o site, pressione Ctrl+C nesta janela.
echo.
:abrir
node server\local.js --open
if errorlevel 1 goto erro
exit /b 0

:faltaNode
echo Instale Node.js 22.12 ou superior em https://nodejs.org/ e tente de novo.
pause
exit /b 1

:erro
echo.
echo Nao foi possivel iniciar. Confira a mensagem acima.
pause
exit /b 1
