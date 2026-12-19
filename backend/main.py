from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional
import os
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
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


class LabReportExtraction(BaseModel):
    glucose: Optional[float] = Field(None, description="Fasting glucose normalized to mg/dL")
    post_prandial_glucose: Optional[float] = Field(None, description="Post-prandial glucose normalized to mg/dL")
    hba1c: Optional[float] = Field(None, description="HbA1c as a percentage")
    bmi: Optional[float] = Field(None, description="Body mass index")
    cholesterol: Optional[float] = Field(None, description="Total cholesterol as reported")
    triglycerides: Optional[float] = Field(None, description="Triglycerides as reported")
    creatinine: Optional[float] = Field(None, description="Creatinine as reported")
    blood_pressure: Optional[str] = Field(None, description="Blood pressure, preserving systolic/diastolic values")
    age: Optional[int] = Field(None, description="Age in whole years")


@app.get("/")
def health_check():
    return {"status": "online", "service": "DiaAssist Clinical API"}
from pydantic import BaseModel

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
    patient_data = request.context if request.context else "No report data available yet."

    system_prompt = (
        f"User Health Context: {patient_data}. "
        "CRITICAL INSTRUCTIONS: "
        "1. NEVER introduce yourself. DO NOT say 'Hi', 'Hello', or 'I am DiaBot'. Skip all greetings. "
        "2. Act like ChatGPT: answer in very simple, natural, everyday language. "
        "3. Answer ONLY the exact question the user asks. Do not give extra unprompted advice. "
        "4. Keep your response concise, complete your sentences fully, and do not ramble."
    )
    
    contents = []
    for past_message in request.history:
        contents.append({
            "role": past_message.role,
            "parts": [{"text": past_message.text}]
        })
    contents.append({
        "role": "user",
        "parts": [{"text": request.message}]
    })
    
    try:
        result = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=system_prompt,
                max_output_tokens=1000,
            ),
        )
        return {"response": result.text}
            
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
    max_file_size = 10 * 1024 * 1024
    mime_types = {
        ".pdf": "application/pdf",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
    }

    file_bytes = await file.read(max_file_size + 1)
    if len(file_bytes) > max_file_size:
        raise HTTPException(status_code=413, detail="Report file must be 10 MB or smaller")

    content_type = (file.content_type or "").split(";", 1)[0].strip().lower()
    supported_types = set(mime_types.values())
    mime_type = content_type if content_type in supported_types else mime_types.get(
        os.path.splitext(file.filename or "")[1].lower()
    )
    if mime_type is None:
        raise HTTPException(
            status_code=415,
            detail="Report must be a PDF, JPG, JPEG, or PNG file",
        )

    prompt = (
        "Extract the patient's lab and clinical values from this report. Recognize common "
        "aliases, including Fasting Glucose/FBS/FBG, Postprandial/PPBS, HbA1c/Glycosylated "
        "Hemoglobin, BMI, Cholesterol, Triglycerides, Creatinine, Blood Pressure, and Age. "
        "Return glucose and post-prandial glucose as numeric mg/dL values (convert from "
        "mmol/L when necessary), HbA1c as a numeric percentage, BMI and lab measurements "
        "as numbers, and age as a whole number. Preserve blood pressure as systolic/diastolic "
        "text. Do not infer or guess values: return null for every field not present."
    )

    try:
        result = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=[
                prompt,
                types.Part.from_bytes(data=file_bytes, mime_type=mime_type),
            ],
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=LabReportExtraction,
            ),
        )
        if isinstance(result.parsed, LabReportExtraction):
            extracted_data = result.parsed
        elif isinstance(result.parsed, dict):
            extracted_data = LabReportExtraction(**result.parsed)
        else:
            raise ValueError("Model did not return structured lab data")
    except Exception as exc:
        print(f"Report extraction error: {exc}")
        raise HTTPException(
            status_code=500,
            detail="Unable to extract lab values from report",
        ) from exc

    return {"extracted_data": extracted_data.model_dump()}