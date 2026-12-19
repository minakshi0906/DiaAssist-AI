# DiaAssist AI

DiaAssist AI is a patient portal for diabetes risk assessment, medical report extraction, and DiaBot, an AI assistant for questions about glucose readings and related health topics.

## Features

- Assess diabetes risk using health and lifestyle information, including glucose, HbA1c, BMI, age, family history, and activity level.
- Upload PDF, JPG, JPEG, or PNG lab reports for extraction of available clinical values.
- Chat with DiaBot, powered by Google Gemini.
- Review past assessments. Assessment history is saved in this browser's `localStorage` on this device; it is not synced between browsers or devices.
- Uploaded report metadata is saved in this browser, but the selected file contents are not stored in `localStorage`.

## Tech stack

- **Frontend:** React, Vite, and `react-markdown`
- **Backend:** Python, FastAPI, and Uvicorn
- **AI and report processing:** `google-genai` and `pdfplumber`

## Project structure

```text
.
├── backend/
│   └── main.py              # FastAPI endpoints for assessment, reports, and chat
├── public/                  # Static public assets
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

### 1. Configure and run the backend

In PowerShell, from the project root:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install fastapi uvicorn python-multipart python-dotenv google-genai pdfplumber
Set-Content -Path .env -Value 'GEMINI_API_KEY=your_gemini_api_key_here'
```

Replace `your_gemini_api_key_here` with your Google Gemini API key. Keep the environment active and start the API from the `backend` directory:

```powershell
python -m uvicorn main:app --port 8000
```

The API will be available at `http://localhost:8000`.

### 2. Install and run the frontend

In a second terminal, from the project root:

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`). Keep both the backend and frontend running while using the app.

## Security and medical disclaimer

Do not commit `backend/.env` or share your API key. The `.env` file is intended for local secrets only. Assessment history and report details saved in `localStorage` remain in the current browser profile; avoid using shared devices for sensitive health information.

DiaAssist AI is an educational tool, not a medical device or a substitute for professional medical advice, diagnosis, or treatment. Risk estimates and extracted report values may be incomplete or inaccurate. Consult a qualified healthcare professional about health decisions.
