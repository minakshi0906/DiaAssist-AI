from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional
import io
import re

import pdfplumber
import os
from dotenv import load_dotenv
import google.generativeai as genai

load_dotenv()
genai.configure(api_key=os.getenv("GEMINI_API_KEY"))
app = FastAPI(
    title="DiaAssist Clinical AI Backend",
    version="1.0.0",
    description="Inference API for diabetes and prediabetes clinical risk detection"
)

# Enable CORS for the Vite React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class PatientAssessmentRequest(BaseModel):
    glucose: float = Field(..., ge=40, le=500, description="Fasting glucose in mg/dL")
    hba1c: Optional[float] = Field(None, ge=3.0, le=18.0, description="HbA1c percentage")
    bmi: float = Field(..., ge=10.0, le=70.0, description="Body Mass Index")
    age: int = Field(..., ge=1, le=120, description="Patient age in years")
    blood_pressure: Optional[float] = Field(None, ge=40, le=250, description="Diastolic Blood Pressure")
    family_history: Optional[str] = "no"
    activity_level: Optional[str] = "moderate"

@app.get("/")
def health_check():
    return {"status": "online", "service": "DiaAssist Clinical API"}
from pydantic import BaseModel
import json
import urllib.request
import urllib.error


from typing import List, Optional

class ChatHistoryMessage(BaseModel):
    role: str
    text: str

class ChatRequest(BaseModel):
    message: str
    context: Optional[str] = None # Allows the frontend to send patient data later
    history: List[ChatHistoryMessage] = Field(default_factory=list)

@app.post("/api/chat")
def chat_endpoint(request: ChatRequest):
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key={api_key}"
    
    patient_data = request.context if request.context else "No report data available yet."

    system_prompt = (
        f"User Health Context: {patient_data}. "
        "CRITICAL INSTRUCTIONS: "
        "1. NEVER introduce yourself. DO NOT say 'Hi', 'Hello', or 'I am DiaBot'. Skip all greetings. "
        "2. Act like ChatGPT: answer in very simple, natural, everyday language. "
        "3. Answer ONLY the exact question the user asks. Do not give extra unprompted advice. "
        "4. Keep your response concise, complete your sentences fully, and do not ramble."
    )
    
    full_prompt = f"System Instructions: {system_prompt}\n\nUser Message: {request.message}"
    
    contents = []
    for past_message in request.history:
        contents.append({
            "role": past_message.role,
            "parts": [{"text": past_message.text}]
        })
    contents.append({
        "role": "user",
        "parts": [{"text": full_prompt}]
    })

    payload = {
        "contents": contents,
        "generationConfig": {
            "maxOutputTokens": 1000
        }
    }
    
    try:
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=60) as res:
            result = json.loads(res.read().decode("utf-8"))
            reply_text = result["candidates"][0]["content"]["parts"][0]["text"]
            return {"response": reply_text}
            
    except urllib.error.HTTPError as e:
        err_msg = e.read().decode("utf-8")
        print(f"Chat HTTP Error {e.code}: {err_msg}")
        raise HTTPException(status_code=500, detail=err_msg)
    except Exception as e:
        print(f"Chat API Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

    
@app.post("/api/predict")
def predict_diabetes_risk(data: PatientAssessmentRequest):
    score = 15

    # 1. Glycemic Evaluation (ADA Guidelines)
    if data.glucose >= 126:
        score += 45
    elif data.glucose >= 100:
        score += 25

    if data.hba1c:
        if data.hba1c >= 6.5:
            score += 40
        elif data.hba1c >= 5.7:
            score += 20

    # 2. Body Composition
    if data.bmi >= 30:
        score += 20
    elif data.bmi >= 25:
        score += 10

    # 3. Clinical Demographics & Lifestyle
    if data.age >= 45:
        score += 10
    if data.family_history == "yes":
        score += 15
    elif data.family_history == "extended":
        score += 8
    if data.activity_level == "sedentary":
        score += 8

    score = min(max(score, 5), 98)

    if score >= 65:
        diagnosis = "Type 2 Diabetes Clinical Range"
        risk_level = "High Risk"
        recommendations = [
            "Schedule a clinical evaluation with an endocrinologist or primary care physician.",
            "Verify with formal fasting plasma glucose and oral glucose tolerance tests.",
            "Begin daily blood sugar monitoring (fasting and 2-hour postprandial)."
        ]
    elif score >= 40:
        diagnosis = "Prediabetes Risk Zone (Impaired Fasting Glucose)"
        risk_level = "Moderate Risk / Prediabetic"
        recommendations = [
            "Adopt lifestyle interventions: aim for 150 minutes of weekly aerobic exercise.",
            "Focus on a low-glycemic Mediterranean diet rich in whole foods and fiber.",
            "Target a 5-7% body weight reduction to reverse insulin resistance."
        ]
    else:
        diagnosis = "Controlled / Baseline Glycemic Range"
        risk_level = "Low Risk"
        recommendations = [
            "Current parameters are within routine target limits.",
            "Maintain an active lifestyle, adequate sleep, and routine annual health checkups."
        ]

    return {
        "score": score,
        "risk_level": risk_level,
        "diagnosis": diagnosis,
        "recommendations": recommendations,
        "metrics_evaluated": {
            "glucose": data.glucose,
            "hba1c": data.hba1c,
            "bmi": data.bmi,
            "age": data.age
        }
    }

@app.post("/api/upload-report")
async def upload_report(file: UploadFile = File(...)):
    try:
        pdf_bytes = io.BytesIO(await file.read())
        with pdfplumber.open(pdf_bytes) as pdf:
            text = "\n".join(page.extract_text() or "" for page in pdf.pages)

        glucose_match = re.search(
            r"\b(?:fasting\s+glucose|FBS)\b\s*(?:\([^)]*\))?\s*[:=\-]?\s*(\d+(?:\.\d+)?)",
            text,
            re.IGNORECASE,
        )
        hba1c_match = re.search(
            r"\bHbA1c\b\s*(?:\([^)]*\))?\s*[:=\-]?\s*(\d+(?:\.\d+)?)",
            text,
            re.IGNORECASE,
        )
        if not glucose_match or not hba1c_match:
            raise ValueError("Report must contain Fasting Glucose (or FBS) and HbA1c values")

        return {
            "extracted_data": {
                "glucose": float(glucose_match.group(1)),
                "hba1c": float(hba1c_match.group(1)),
            }
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Unable to process report: {exc}") from exc