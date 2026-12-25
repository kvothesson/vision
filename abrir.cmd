@echo off
cd /d "%~dp0"
start "" http://127.0.0.1:5531/
python -m http.server 5531 --bind 127.0.0.1
