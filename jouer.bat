@echo off
rem Lance le serveur local du jeu puis ouvre le navigateur par défaut.
rem Fermer cette fenetre arrete le serveur.
cd /d "%~dp0"
start "" http://localhost:8741
where python >nul 2>nul
if %errorlevel%==0 (
  python serveur.py
) else (
  py serveur.py
)
rem En cas d'erreur (port deja utilise, python absent...), laisser la
rem fenetre ouverte pour que le message soit lisible.
pause
