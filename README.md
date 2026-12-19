# DiaAssist AI

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Python](https://img.shields.io/badge/Python-3-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-API-009688?logo=fastapi&logoColor=white)
![Google Gemini](https://img.shields.io/badge/Google_Gemini-AI-8E75B2?logo=googlegemini&logoColor=white)

DiaAssist AI is a patient portal for diabetes risk assessment, medical report extraction, and DiaBot, an AI assistant for questions about glucose readings and related health topics.

## Features

- Assess diabetes risk using glucose, HbA1c, BMI, age, family history, and activity level.
- Upload PDF, JPG, JPEG, or PNG lab reports to extract available clinical values with Gemini.
- Chat with DiaBot, powered by Google Gemini.
- Review past assessments. History is saved in this browser's `localStorage` on this device and is not synced between browsers or devices.
- Uploaded report metadata is saved in this browser, but selected file contents are not stored in `localStorage`.

## Tech stack

- **Frontend:** React, Vite, and `react-markdown`
- **Backend:** Python, FastAPI, Pydantic, and Uvicorn
- **AI:** Google Gemini through the `google-genai` SDK

## Architecture

The React frontend runs at `http://localhost:5173` and sends assessment, report-extraction, and chat requests to the FastAPI backend at `http://localhost:8000`. The backend handles risk scoring and sends chat and uploaded report content to the Google Gemini API for AI responses and extraction.

## Screenshots

| Dashboard | Lab report extraction |
| --- | --- |
| ![DiaAssist dashboard](screenshots/dashboard.png) | ![Lab report extraction](screenshots/repots.png) |
| DiaBot assistant (view 1) | DiaBot assistant (view 2) |
| ![DiaBot assistant view 1](screenshots/Diabot1.png) | ![DiaBot assistant view 2](screenshots/Diabot2.png) |

## Project structure

```text
.
├── backend/
│   ├── .env.example         # Example local Gemini API key setting
│   ├── main.py              # FastAPI endpoints for assessment, reports, and chat
│   └── requirements.txt     # Backend Python dependencies
├── public/                  # Static public assets
├── screenshots/             # Project screenshots
├── src/
│   ├── assets/              # Frontend image and bundled assets
│   ├── App.jsx              # Patient portal UI and application logic
│   ├── App.css
│   ├── index.css
│   └── main.jsx             # Frontend entry point
├── index.html
├── package.json             # Frontend scripts and dependencies
└── vite.config.js
```

## Local setup

You'll need Node.js with npm and Python installed.

### Backend

In PowerShell, from the project root:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Open `backend/.env` and replace the placeholder with your Google Gemini API key. Keep the environment active and run the backend from the `backend` directory:

```powershell
python -m uvicorn main:app --port 8000
```

The API will be available at `http://localhost:8000`.

### Frontend

In a second terminal, from the project root:

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`). Keep both the backend and frontend running while using the app.

## Security & Privacy

Keep API credentials in the local `backend/.env` file. This file is excluded via `.gitignore` and should not be committed or shared. Assessment history is stored client-side in the browser's `localStorage` and is not sent to or synced through a history service. Avoid using shared devices for sensitive health information.

## Medical Disclaimer

DiaAssist AI is an educational tool, not a medical device or a substitute for professional medical advice, diagnosis, or treatment. Risk estimates and extracted report values may be incomplete or inaccurate. Consult a qualified healthcare professional about health decisions.
