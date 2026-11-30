# Wavis AI - Clarity in Every Class

Voice-first AI teaching companion. Teacher speaks, Wavis shows the right visual instantly.

## What it does
Teacher teaches normally in Tamil or English. Wavis listens to full sentences, understands the story, and shows the right visual on the projector - animation for a process, diagram for a system, chart for numbers, real photo for real objects. Assistant Wav helps by voice: explain, zoom, focus, step-by-step, compare, change format, end class with summary.

## Key Features
- Continuous story-following visuals for any topic
- Wav voice assistant with live text reaction: You said / Wav Doing / Wav Done
- Focus Mode, Step-by-Step, Real Photo Compare, Class Summary PDF
- Projector shows visuals only, clean. Laptop shows all controls.
- 100% free, no API key, no login

## How to Run (Docker)
docker compose up --build
Open http://localhost:3000

## How to Run (Local)
npm install
npm run dev

## Tech Used
React + Vite + Tailwind, Web Speech API, Wikipedia API, Pollinations.ai, Chart.js

## No Secret Keys Needed
Wavis uses only free public APIs. It starts without a .env file. See .env.example for placeholders.
