import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import './App.css';

const STORAGE_KEYS = {
  history: 'diaassist-assessment-history',
  reports: 'diaassist-uploaded-reports',
};

const DEFAULT_REPORTS = [
  { id: 1, name: 'HbA1c_Lab_Report_Jan2026.pdf', size: '1.2 MB', date: '2026-01-14', status: 'Parsed & Verified' },
  { id: 2, name: 'Fasting_Blood_Sugar_Dec2025.pdf', size: '850 KB', date: '2025-12-22', status: 'Parsed & Verified' },
];

const readStoredValue = (key, fallback) => {
  try {
    const storedValue = window.localStorage.getItem(key);
    return storedValue === null ? fallback : JSON.parse(storedValue);
  } catch (error) {
    console.error(`Unable to load DiaAssist data from localStorage (${key}).`, error);
    return fallback;
  }
};

const saveStoredValue = (key, value) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`Unable to save DiaAssist data to localStorage (${key}).`, error);
  }
};

export default function App() {
  // Authentication State
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authEmail, setAuthEmail] = useState('patient@diaassist.care');
  const [authPassword, setAuthPassword] = useState('diabetes123');

  // Active Dashboard Tab
  const [activeTab, setActiveTab] = useState('screen'); // 'screen', 'reports', 'history', 'ai-bot'

  // Biometrics State
  const [biometrics, setBiometrics] = useState({
    height: '172',
    weight: '78',
    bmi: '26.4',
    fastingGlucose: '',
    postPrandialGlucose: '',
    hba1c: '',
    bloodPressure: '',
    age: '',
    familyHistory: 'yes',
    activityLevel: 'moderate',
    medicationType: 'none',
    medicationDose: '',
  });
  const [glucoseUnit, setGlucoseUnit] = useState('mg/dL');

  // Uploaded Reports State
  const [uploadedFiles, setUploadedFiles] = useState(() => readStoredValue(STORAGE_KEYS.reports, DEFAULT_REPORTS));
  const [assessmentHistory, setAssessmentHistory] = useState(() => readStoredValue(STORAGE_KEYS.history, []));
  const [isScanningReport, setIsScanningReport] = useState(false);
  const [reportScanComplete, setReportScanComplete] = useState(false);
  const [reportScanError, setReportScanError] = useState('');
  const [autoFilledFields, setAutoFilledFields] = useState({ fastingGlucose: false, hba1c: false });

  // AI Assistant Chat State
  const [chatMessages, setChatMessages] = useState([
    { sender: 'bot', text: 'Hello! I am DiaBot, your personal diabetes management companion. Ask me about your glucose readings, diet choices, or HbA1c interpretations!' }
  ]);
  const [userQuery, setUserQuery] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);

  // Assessment Results
  const [result, setResult] = useState(null);
  const [isAssessing, setIsAssessing] = useState(false);

  useEffect(() => {
    saveStoredValue(STORAGE_KEYS.reports, uploadedFiles);
  }, [uploadedFiles]);

  useEffect(() => {
    if (assessmentHistory.length === 0) {
      try {
        window.localStorage.removeItem(STORAGE_KEYS.history);
      } catch (error) {
        console.error('Unable to clear DiaAssist assessment history from localStorage.', error);
      }
    } else {
      saveStoredValue(STORAGE_KEYS.history, assessmentHistory);
    }
  }, [assessmentHistory]);

  // Auto-calculate BMI when height or weight change
  const handleHeightWeightChange = (h, w) => {
    const heightInMeters = parseFloat(h) / 100;
    const weightInKg = parseFloat(w);
    let calculatedBmi = '';
    if (heightInMeters > 0 && weightInKg > 0) {
      calculatedBmi = (weightInKg / (heightInMeters * heightInMeters)).toFixed(1);
    }
    setBiometrics((prev) => ({
      ...prev,
      height: h,
      weight: w,
      bmi: calculatedBmi || prev.bmi,
    }));
  };

  // Assessment Engine specifically for Prediabetic & Diabetic Patients
  const handleAssessment = async (e) => {
    e.preventDefault();
    if (isAssessing) return;
    setIsAssessing(true);
    const conversionFactor = glucoseUnit === 'mmol/L' ? 18 : 1;
    const fasting = (parseFloat(biometrics.fastingGlucose) || 0) * conversionFactor;
    const pp = (parseFloat(biometrics.postPrandialGlucose) || 0) * conversionFactor;
    const a1c = parseFloat(biometrics.hba1c) || 0;
    const bmiVal = parseFloat(biometrics.bmi) || 0;

    let diagnosis = 'Stable Diabetic Profile';
    let severityColor = '#2563eb';
    let alertBg = '#eff6ff';
    let recommendations = [];

    // Diagnostic Thresholds (ADA Clinical Standards)
    if (a1c >= 6.5 || fasting >= 126 || pp >= 200) {
      diagnosis = 'Type 2 Diabetes Range (Uncontrolled / Elevated)';
      severityColor = '#dc2626';
      alertBg = '#fef2f2';
      recommendations.push('Immediate physician review recommended to evaluate current medication or insulin dosing.');
      recommendations.push('Monitor fasting and post-meal glucose daily.');
    } else if ((a1c >= 5.7 && a1c <= 6.4) || (fasting >= 100 && fasting <= 125) || (pp >= 140 && pp <= 199)) {
      diagnosis = 'Prediabetes Risk Zone (Impaired Glucose Tolerance)';
      severityColor = '#d97706';
      alertBg = '#fffbeb';
      recommendations.push('Intensive lifestyle intervention can halt progression to full Type 2 diabetes.');
      recommendations.push('Adopt a low-glycemic Mediterranean diet and target 150 minutes of weekly aerobic exercise.');
    } else {
      diagnosis = 'Controlled Glycemic Target';
      severityColor = '#16a34a';
      alertBg = '#f0fdf4';
      recommendations.push('Good control. Continue adherence to current diet and prescribed regimen.');
    }

    if (bmiVal >= 28) {
      recommendations.push('Targeting a 5-7% weight reduction significantly improves insulin sensitivity.');
    }
    if (fasting > 0 && fasting < 70) {
      diagnosis = 'Low Fasting Glucose (Hypoglycemia Warning)';
      severityColor = '#b91c1c';
      alertBg = '#fef2f2';
      recommendations = recommendations.filter((recommendation) => !recommendation.startsWith('Good control.'));
      recommendations.push('Treat a current low reading using the 15-15 Rule and contact your clinician to review recurring episodes.');
    }

    const riskFactors = [
      { value: fasting, weight: 35, levels: [100, 126] },
      { value: a1c, weight: 35, levels: [5.7, 6.5] },
      { value: bmiVal, weight: 10, levels: [25, 28] },
    ];
    if (biometrics.postPrandialGlucose !== '') {
      riskFactors.push({ value: pp, weight: 20, levels: [140, 200] });
    }
    const calculatedRiskScore = Math.round(riskFactors.reduce((total, factor) => {
      const factorScore = factor.value >= factor.levels[1] ? 100 : factor.value >= factor.levels[0] ? 50 : 0;
      return total + factorScore * factor.weight;
    }, 0) / riskFactors.reduce((total, factor) => total + factor.weight, 0));
    const riskScore = fasting > 0 && fasting < 70 ? 100 : calculatedRiskScore;
    const localAssessment = {
      diagnosis,
      severityColor,
      alertBg,
      recommendations,
      fasting,
      fastingDisplay: parseFloat(biometrics.fastingGlucose),
      postPrandialDisplay: biometrics.postPrandialGlucose === '' ? null : parseFloat(biometrics.postPrandialGlucose),
      glucoseUnit,
      hypoglycemiaWarning: fasting > 0 && fasting < 70,
      a1c,
      bmi: bmiVal,
      riskScore,
      riskLevel: riskScore >= 65 ? 'High Risk' : riskScore >= 40 ? 'Moderate Risk / Prediabetic' : 'Low Risk',
      medicationType: biometrics.medicationType,
      medicationDose: biometrics.medicationDose,
      timestamp: new Date().toLocaleString(),
      resultSource: 'Local fallback',
    };

    let assessment = localAssessment;
    const bloodPressure = biometrics.bloodPressure.match(/\d+(?:\.\d+)?/);
    const payload = {
      glucose: fasting,
      hba1c: a1c,
      bmi: bmiVal,
      age: parseInt(biometrics.age, 10) || 45,
      blood_pressure: bloodPressure ? Number(bloodPressure[0]) : null,
      family_history: biometrics.familyHistory,
      activity_level: biometrics.activityLevel,
    };
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch('http://127.0.0.1:8000/api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Clinical AI request failed with status ${response.status}.`);
      }

      const prediction = await response.json();
      if (
        typeof prediction.diagnosis !== 'string'
        || typeof prediction.risk_level !== 'string'
        || !Number.isFinite(Number(prediction.score))
        || !Array.isArray(prediction.recommendations)
        || !prediction.recommendations.every((recommendation) => typeof recommendation === 'string')
      ) {
        throw new Error('Clinical AI returned an invalid assessment response.');
      }

      const isHighRisk = prediction.risk_level.toLowerCase().includes('high');
      const isModerateRisk = prediction.risk_level.toLowerCase().includes('moderate');
      assessment = {
        ...localAssessment,
        diagnosis: prediction.diagnosis,
        riskLevel: prediction.risk_level,
        riskScore: Number(prediction.score),
        recommendations: prediction.recommendations,
        severityColor: isHighRisk ? '#dc2626' : isModerateRisk ? '#d97706' : '#16a34a',
        alertBg: isHighRisk ? '#fef2f2' : isModerateRisk ? '#fffbeb' : '#f0fdf4',
        resultSource: 'FastAPI',
      };
    } catch (error) {
      console.warn('Clinical AI backend unavailable; using local assessment.', error);
    } finally {
      window.clearTimeout(timeoutId);
    }

    setResult(assessment);
    setAssessmentHistory((previous) => [{ ...assessment, id: Date.now() }, ...previous]);
    setIsAssessing(false);
  };

  const handleGlucoseUnitChange = (nextUnit) => {
    if (nextUnit === glucoseUnit) return;
    const convert = (value) => {
      if (value === '') return '';
      const numericValue = parseFloat(value);
      if (!Number.isFinite(numericValue)) return '';
      return (nextUnit === 'mmol/L' ? numericValue / 18 : numericValue * 18).toFixed(1);
    };
    setBiometrics((previous) => ({
      ...previous,
      fastingGlucose: convert(previous.fastingGlucose),
      postPrandialGlucose: convert(previous.postPrandialGlucose),
    }));
    setGlucoseUnit(nextUnit);
  };

  // File Upload Handler
  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || isScanningReport) return;

    const input = e.target;
    const newFile = {
      id: Date.now(),
      name: file.name,
      size: `${(file.size / 1024 / 1024).toFixed(2)} MB`,
      date: new Date().toISOString().split('T')[0],
      status: 'Processing report...',
    };
    setUploadedFiles((previous) => [newFile, ...previous]);
    setIsScanningReport(true);
    setReportScanComplete(false);
    setReportScanError('');
    setAutoFilledFields({ fastingGlucose: false, hba1c: false });

    try {
      const formData = new FormData();
      formData.append('file', file);
      const response = await fetch('http://127.0.0.1:8000/api/upload-report', {
        method: 'POST',
        body: formData,
      });
      if (!response.ok) {
        throw new Error(`Report upload failed with status ${response.status}.`);
      }

      const result = await response.json();
      const extractedData = result?.extracted_data;
      if (!extractedData || typeof extractedData !== 'object') {
        throw new Error('The report service returned no extracted data.');
      }

      const glucoseValue = extractedData.glucose ?? extractedData.fasting_glucose ?? extractedData.fastingGlucose;
      const hba1cValue = extractedData.hba1c ?? extractedData.hbA1c;
      const hasGlucose = glucoseValue !== undefined && glucoseValue !== null && glucoseValue !== '';
      const hasHba1c = hba1cValue !== undefined && hba1cValue !== null && hba1cValue !== '';
      const glucoseNumber = Number(glucoseValue);
      const hba1cNumber = Number(hba1cValue);
      const validGlucose = hasGlucose && Number.isFinite(glucoseNumber);
      const validHba1c = hasHba1c && Number.isFinite(hba1cNumber);

      setBiometrics((previous) => ({
        ...previous,
        ...(validGlucose && {
          fastingGlucose: glucoseUnit === 'mmol/L'
            ? (glucoseNumber / 18).toFixed(1)
            : String(glucoseNumber),
        }),
        ...(validHba1c && { hba1c: String(hba1cNumber) }),
      }));
      setAutoFilledFields({ fastingGlucose: validGlucose, hba1c: validHba1c });
      setUploadedFiles((previous) => previous.map((uploadedFile) => (
        uploadedFile.id === newFile.id
          ? { ...uploadedFile, status: 'Lab values extracted' }
          : uploadedFile
      )));
      setReportScanComplete(true);
    } catch (error) {
      console.error('Unable to process uploaded lab report.', error);
      setReportScanError('Unable to extract lab values. Please try another report.');
      setUploadedFiles((previous) => previous.map((uploadedFile) => (
        uploadedFile.id === newFile.id
          ? { ...uploadedFile, status: 'Processing failed' }
          : uploadedFile
      )));
    } finally {
      setIsScanningReport(false);
      input.value = '';
    }
  };

  // AI Assistant Chat Handler
  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!userQuery.trim() || isChatLoading) return;

    const userText = userQuery.trim();
    setChatMessages((prev) => [...prev, { sender: 'user', text: userText }]);
    setUserQuery('');
    setIsChatLoading(true);

    try {
      const currentRiskScore = result?.riskScore ?? 'not assessed';
      const fastingGlucose = parseFloat(biometrics.fastingGlucose);
      const currentGlucose = Number.isFinite(fastingGlucose)
        ? (fastingGlucose * (glucoseUnit === 'mmol/L' ? 18 : 1)).toFixed(1)
        : 'not available';
      const history = chatMessages.map(({ sender, text }) => ({
        role: sender === 'user' ? 'user' : 'model',
        text,
      }));
      const response = await fetch('http://localhost:8000/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          context: `Patient Risk Score: ${currentRiskScore}%. Fasting Glucose: ${currentGlucose} mg/dL.`,
          history,
        }),
      });
      if (!response.ok) {
        throw new Error(`Chat request failed with status ${response.status}.`);
      }
      const data = await response.json();
      if (typeof data.response !== 'string') {
        throw new Error('Chat service returned an invalid response.');
      }
      setChatMessages((prev) => [...prev, { sender: 'bot', text: data.response }]);
    } catch (error) {
      console.error('Unable to get a response from DiaBot.', error);
      setChatMessages((prev) => [...prev, { sender: 'bot', text: 'Unable to get a response right now. Please try again.' }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  // -------------------------------------------------------------
  // VIEW 1: PATIENT LOGIN SCREEN
  // -------------------------------------------------------------
  if (!isAuthenticated) {
    return (
      <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
        <div style={{ background: '#ffffff', borderRadius: '18px', width: '100%', maxWidth: '440px', padding: '36px', boxShadow: '0 20px 40px rgba(0,0,0,0.3)' }}>
          
          <div style={{ textAlign: 'center', marginBottom: '28px' }}>
            <div style={{ display: 'inline-flex', padding: '12px 16px', background: '#eff6ff', borderRadius: '14px', color: '#2563eb', fontWeight: 'bold', fontSize: '24px', marginBottom: '12px' }}>
              ✚ DiaAssist
            </div>
            <h1 style={{ fontSize: '22px', fontWeight: '800', color: '#0f172a', margin: '0 0 6px 0' }}>Patient Portal Login</h1>
            <p style={{ fontSize: '13px', color: '#64748b', margin: 0 }}>
              Specialized Care Platform for Prediabetes & Diabetes Monitoring
            </p>
          </div>

          <div style={{ background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: '10px', padding: '10px 14px', marginBottom: '20px', fontSize: '12px', color: '#b45309', lineHeight: '1.4' }}>
            <strong>Notice:</strong> This clinical portal is strictly dedicated to individuals diagnosed with <em>Prediabetes</em>, <em>Type 1</em>, or <em>Type 2 Diabetes</em>.
          </div>

          <form onSubmit={(e) => { e.preventDefault(); setIsAuthenticated(true); }} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>Patient Email or Health ID</label>
              <input
                type="email"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                required
                style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>Password</label>
              <input
                type="password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                required
                style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box' }}
              />
            </div>

            <button
              type="submit"
              style={{
                background: '#2563eb',
                color: '#ffffff',
                border: 'none',
                padding: '14px',
                borderRadius: '8px',
                fontSize: '15px',
                fontWeight: '700',
                cursor: 'pointer',
                marginTop: '8px',
                boxShadow: '0 4px 12px rgba(37,99,235,0.3)',
              }}
            >
              Sign In to Patient Portal
            </button>
          </form>

          <p style={{ textAlign: 'center', fontSize: '12px', color: '#94a3b8', marginTop: '20px' }}>
            Demo Access: Just click <strong>Sign In</strong> with prefilled credentials.
          </p>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // VIEW 2: LOGGED-IN CLINICAL DASHBOARD
  // -------------------------------------------------------------
  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', color: '#1e293b', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      
      {/* Top Navbar */}
      <header style={{ background: '#ffffff', borderBottom: '1px solid #e2e8f0', padding: '0 28px', height: '65px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'sticky', top: 0, zIndex: 30 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ background: '#2563eb', color: '#fff', padding: '6px 12px', borderRadius: '8px', fontWeight: 'bold' }}>✚</div>
          <div>
            <h2 style={{ fontSize: '17px', fontWeight: '800', margin: 0, color: '#0f172a' }}>DiaAssist Clinical</h2>
            <span style={{ fontSize: '11px', color: '#64748b' }}>Prediabetic & Diabetic Health Management</span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div style={{ display: 'flex', gap: '8px' }}>
          {[
            { id: 'screen', label: 'Biometrics Screener' },
            { id: 'reports', label: 'Uploaded Reports' },
            { id: 'history', label: 'Assessment History' },
            { id: 'ai-bot', label: 'DiaBot AI Assistant' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: '600',
                border: 'none',
                cursor: 'pointer',
                background: activeTab === tab.id ? '#eff6ff' : 'transparent',
                color: activeTab === tab.id ? '#2563eb' : '#64748b',
              }}
            >
              {tab.label}
            </button>
          ))}
          <button
            onClick={() => setIsAuthenticated(false)}
            style={{ marginLeft: '12px', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: '600', background: '#f1f5f9', border: '1px solid #e2e8f0', color: '#ef4444', cursor: 'pointer' }}
          >
            Log Out
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main style={{ maxWidth: '1100px', margin: '30px auto', padding: '0 20px' }}>
        
        {/* Patient Status Alert Ribbon */}
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderLeft: '4px solid #2563eb', borderRadius: '10px', padding: '14px 20px', marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: '#0f172a' }}>Patient: {authEmail}</h4>
            <span style={{ fontSize: '12px', color: '#64748b' }}>Profile Condition: Active Prediabetes / Diabetes Monitoring</span>
          </div>
          <span style={{ background: '#dbeafe', color: '#1e40af', fontSize: '11px', fontWeight: '700', padding: '4px 10px', borderRadius: '20px' }}>
            ADA Guidelines 2026
          </span>
        </div>

        {/* ----------------- TAB 1: BIOMETRICS & RISK DETECTOR ----------------- */}
        {activeTab === 'screen' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '24px' }}>
            
            {/* Form Column */}
            <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '24px', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
              <h3 style={{ margin: '0 0 16px 0', fontSize: '16px', fontWeight: '700', color: '#0f172a' }}>Enter Clinical Biometrics</h3>

              <form onSubmit={handleAssessment} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                
                {/* Height, Weight & Auto BMI */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '12px', background: '#f8fafc', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: '600', color: '#475569' }}>Height (cm)</label>
                    <input
                      type="number"
                      value={biometrics.height}
                      onChange={(e) => handleHeightWeightChange(e.target.value, biometrics.weight)}
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: '600', color: '#475569' }}>Weight (kg)</label>
                    <input
                      type="number"
                      value={biometrics.weight}
                      onChange={(e) => handleHeightWeightChange(biometrics.height, e.target.value)}
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: '600', color: '#475569' }}>Auto BMI</label>
                    <input
                      type="text"
                      readOnly
                      value={biometrics.bmi}
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#e2e8f0', fontWeight: 'bold', fontSize: '13px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label htmlFor="patientAge" style={{ fontSize: '11px', fontWeight: '600', color: '#475569' }}>Age (years)</label>
                    <input
                      id="patientAge"
                      type="number"
                      min="1"
                      max="120"
                      value={biometrics.age}
                      onChange={(e) => setBiometrics({ ...biometrics, age: e.target.value })}
                      placeholder="45 if blank"
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                {/* Blood Glucose Metrics */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '700', color: '#334155' }}>Blood Glucose Units</span>
                  <div role="group" aria-label="Glucose units" style={{ display: 'inline-flex', padding: '3px', gap: '2px', borderRadius: '8px', background: '#f1f5f9' }}>
                    {['mg/dL', 'mmol/L'].map((unit) => (
                      <button
                        key={unit}
                        type="button"
                        aria-pressed={glucoseUnit === unit}
                        onClick={() => handleGlucoseUnitChange(unit)}
                        disabled={isScanningReport}
                        style={{
                          padding: '6px 10px',
                          border: 'none',
                          borderRadius: '6px',
                          background: glucoseUnit === unit ? '#2563eb' : 'transparent',
                          color: glucoseUnit === unit ? '#fff' : '#475569',
                          fontSize: '12px',
                          fontWeight: '700',
                          cursor: isScanningReport ? 'not-allowed' : 'pointer',
                          opacity: isScanningReport ? 0.6 : 1,
                        }}
                      >
                        {unit}
                      </button>
                    ))}
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '4px', flexWrap: 'wrap' }}>
                      <label htmlFor="fastingGlucose" style={{ fontSize: '12px', fontWeight: '600', color: '#334155' }}>Fasting Glucose ({glucoseUnit}) *</label>
                      {autoFilledFields.fastingGlucose && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '2px 7px', borderRadius: '20px', background: '#dcfce7', color: '#15803d', fontSize: '10px', fontWeight: '700' }}>
                          Auto-filled from lab report
                          <button
                            type="button"
                            onClick={() => setAutoFilledFields((previous) => ({ ...previous, fastingGlucose: false }))}
                            style={{ padding: 0, border: 'none', background: 'transparent', color: '#166534', fontSize: '10px', fontWeight: '700', textDecoration: 'underline', cursor: 'pointer' }}
                          >
                            Edit
                          </button>
                        </span>
                      )}
                    </div>
                    <input
                      id="fastingGlucose"
                      type="number"
                      step="any"
                      required
                      readOnly={autoFilledFields.fastingGlucose}
                      placeholder={glucoseUnit === 'mg/dL' ? 'e.g. 115' : 'e.g. 6.4'}
                      value={biometrics.fastingGlucose}
                      onChange={(e) => setBiometrics((previous) => ({ ...previous, fastingGlucose: e.target.value }))}
                      style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', background: autoFilledFields.fastingGlucose ? '#f0fdf4' : '#fff' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                      Post-Prandial / PP Glucose ({glucoseUnit})
                    </label>
                    <input
                      type="number"
                      step="any"
                      placeholder="2 hrs after meals"
                      value={biometrics.postPrandialGlucose}
                      onChange={(e) => setBiometrics({ ...biometrics, postPrandialGlucose: e.target.value })}
                      style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                {/* HbA1c & Blood Pressure */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '4px', flexWrap: 'wrap' }}>
                      <label htmlFor="hba1c" style={{ fontSize: '12px', fontWeight: '600', color: '#334155' }}>HbA1c Level (%) *</label>
                      {autoFilledFields.hba1c && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '2px 7px', borderRadius: '20px', background: '#dcfce7', color: '#15803d', fontSize: '10px', fontWeight: '700' }}>
                          Auto-filled from lab report
                          <button
                            type="button"
                            onClick={() => setAutoFilledFields((previous) => ({ ...previous, hba1c: false }))}
                            style={{ padding: 0, border: 'none', background: 'transparent', color: '#166534', fontSize: '10px', fontWeight: '700', textDecoration: 'underline', cursor: 'pointer' }}
                          >
                            Edit
                          </button>
                        </span>
                      )}
                    </div>
                    <input
                      id="hba1c"
                      type="number"
                      step="0.1"
                      required
                      readOnly={autoFilledFields.hba1c}
                      placeholder="e.g. 6.2 (Prediabetic)"
                      value={biometrics.hba1c}
                      onChange={(e) => setBiometrics((previous) => ({ ...previous, hba1c: e.target.value }))}
                      style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', background: autoFilledFields.hba1c ? '#f0fdf4' : '#fff' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                      Blood Pressure (Systolic/Diastolic)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 125/80"
                      value={biometrics.bloodPressure}
                      onChange={(e) => setBiometrics({ ...biometrics, bloodPressure: e.target.value })}
                      style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <section aria-labelledby="medication-heading" style={{ padding: '14px', borderRadius: '10px', border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                  <h4 id="medication-heading" style={{ margin: '0 0 10px', fontSize: '13px', fontWeight: '700', color: '#334155' }}>Current Diabetes Medications</h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div>
                      <label htmlFor="medicationType" style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>Medication type</label>
                      <select
                        id="medicationType"
                        value={biometrics.medicationType}
                        onChange={(e) => setBiometrics({ ...biometrics, medicationType: e.target.value, medicationDose: e.target.value === 'none' ? '' : biometrics.medicationDose })}
                        style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff' }}
                      >
                        <option value="none">None</option>
                        <option value="metformin">Metformin</option>
                        <option value="sulfonylureas">Sulfonylureas</option>
                        <option value="basal-insulin">Basal Insulin</option>
                        <option value="bolus-insulin">Bolus Insulin</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="medicationDose" style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>Daily dosage (units)</label>
                      <input
                        id="medicationDose"
                        type="number"
                        min="0"
                        step="any"
                        value={biometrics.medicationDose}
                        disabled={biometrics.medicationType === 'none'}
                        onChange={(e) => setBiometrics({ ...biometrics, medicationDose: e.target.value })}
                        placeholder={biometrics.medicationType.includes('insulin') ? 'Insulin units/day' : 'Optional'}
                        style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', background: biometrics.medicationType === 'none' ? '#e2e8f0' : '#fff' }}
                      />
                    </div>
                  </div>
                  <p style={{ margin: '8px 0 0', fontSize: '11px', color: '#64748b' }}>Medication information is for your record only; do not change doses based on this screening.</p>
                </section>

                {/* Patient Context & Genetic Background */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                      Family Diabetes History?
                    </label>
                    <select
                      value={biometrics.familyHistory}
                      onChange={(e) => setBiometrics({ ...biometrics, familyHistory: e.target.value })}
                      style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff' }}
                    >
                      <option value="yes">Yes (Immediate Parent / Sibling)</option>
                      <option value="extended">Extended Relatives</option>
                      <option value="no">No Family History</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                      Physical Activity Frequency
                    </label>
                    <select
                      value={biometrics.activityLevel}
                      onChange={(e) => setBiometrics({ ...biometrics, activityLevel: e.target.value })}
                      style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff' }}
                    >
                      <option value="sedentary">Sedentary (No formal exercise)</option>
                      <option value="moderate">Moderate (3x weekly light cardio)</option>
                      <option value="active">Active (5+ days moderate/vigorous)</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isAssessing}
                  style={{
                    marginTop: '8px',
                    padding: '13px',
                    background: isAssessing ? '#64748b' : '#2563eb',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '14px',
                    fontWeight: '700',
                    cursor: isAssessing ? 'wait' : 'pointer',
                  }}
                >
                  {isAssessing ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span className="assessment-spinner" aria-hidden="true" />
                      Analyzing with Clinical AI...
                    </span>
                  ) : 'Evaluate Glycemic Control'}
                </button>
              </form>
            </div>

            {/* Assessment Result Column */}
            <div>
              {result ? (
                <div style={{ background: '#ffffff', borderRadius: '16px', border: `1px solid ${result.severityColor}40`, padding: '24px', boxShadow: '0 4px 14px rgba(0,0,0,0.04)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', color: '#64748b' }}>Analysis Outcome</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      <span style={{ background: result.alertBg, color: result.severityColor, padding: '4px 10px', borderRadius: '20px', fontSize: '12px', fontWeight: '700' }}>
                        {result.riskLevel}
                      </span>
                      <span style={{ background: '#f1f5f9', color: '#475569', padding: '4px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: '600' }}>
                        {result.resultSource}
                      </span>
                    </div>
                  </div>
                  <h3 style={{ margin: '14px 0 0', fontSize: '16px', color: result.severityColor }}>{result.diagnosis}</h3>

                  <div style={{ margin: '20px 0', padding: '16px', background: result.alertBg, borderRadius: '12px' }}>
                    <div style={{ fontSize: '13px', fontWeight: '700', color: result.severityColor, marginBottom: '6px' }}>Current Biomarker Snapshot:</div>
                    <div style={{ fontSize: '12px', color: '#334155', display: 'flex', justifyContent: 'space-between' }}>
                      <span>Fasting: <strong>{result.fastingDisplay} {result.glucoseUnit}</strong></span>
                      {result.postPrandialDisplay !== null && <span>Post-meal: <strong>{result.postPrandialDisplay} {result.glucoseUnit}</strong></span>}
                      <span>HbA1c: <strong>{result.a1c}%</strong></span>
                      <span>BMI: <strong>{result.bmi}</strong></span>
                    </div>
                  </div>

                  {result.hypoglycemiaWarning && (
                    <div className="hypoglycemia-alert" role="alert">
                      <strong>Severe Hypoglycemia Warning</strong>
                      <span>Your fasting glucose is below 70 mg/dL ({(70 / 18).toFixed(1)} mmol/L). If this reading is current, take 15 g of fast-acting carbohydrate and recheck your glucose in 15 minutes. Repeat if still below 70 mg/dL and seek urgent help for severe symptoms or inability to swallow.</span>
                    </div>
                  )}

                  <section aria-label="Glucose risk score" style={{ margin: '18px 0', padding: '16px', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
                    {(() => {
                      const meterColor = result.riskScore < 40 ? '#16a34a' : result.riskScore <= 65 ? '#d97706' : '#dc2626';
                      return (
                        <>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '8px' }}>
                            <strong style={{ fontSize: '13px', color: '#334155' }}>Glucose risk score</strong>
                            <span style={{ fontSize: '18px', fontWeight: '800', color: meterColor }}>{result.riskScore}%</span>
                          </div>
                          <div
                            role="progressbar"
                            aria-label="Glucose risk score"
                            aria-valuemin="0"
                            aria-valuemax="100"
                            aria-valuenow={result.riskScore}
                            style={{ height: '12px', overflow: 'hidden', borderRadius: '99px', background: '#e2e8f0' }}
                          >
                            <div style={{ width: `${result.riskScore}%`, height: '100%', borderRadius: '99px', background: meterColor, transition: 'width 250ms ease' }} />
                          </div>
                          <p style={{ margin: '8px 0 0', fontSize: '11px', color: '#64748b' }}>A screening estimate based on entered glucose, HbA1c, and BMI values; it is not a diagnosis.</p>
                        </>
                      );
                    })()}
                  </section>

                  <h4 style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a', marginBottom: '8px' }}>Actionable Clinical Recommendations:</h4>
                  <ul style={{ fontSize: '12px', color: '#475569', lineHeight: '1.7', paddingLeft: '18px', margin: 0 }}>
                    {result.recommendations.map((rec, i) => (
                      <li key={i}>{rec}</li>
                    ))}
                  </ul>

                  <button
                    onClick={() => window.print()}
                    style={{ marginTop: '20px', width: '100%', padding: '10px', background: '#fff', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '13px', fontWeight: '600', color: '#334155', cursor: 'pointer' }}
                  >
                    Print Clinical Summary for Doctor Visit
                  </button>
                </div>
              ) : (
                <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px dashed #cbd5e1', padding: '40px 24px', textAlign: 'center', color: '#64748b' }}>
                  <h4 style={{ fontSize: '15px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>No Evaluation Generated</h4>
                  <p style={{ fontSize: '13px', margin: 0 }}>Enter your lab parameters (Fasting Glucose, HbA1c, BMI) and click Evaluate to see the clinical risk classification.</p>
                </div>
              )}
            </div>

          </div>
        )}

        {/* ----------------- TAB 2: UPLOAD PAST MEDICAL REPORTS ----------------- */}
        {activeTab === 'reports' && (
          <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '24px' }}>
            <h3 style={{ margin: '0 0 6px 0', fontSize: '16px', fontWeight: '700', color: '#0f172a' }}>Patient Lab Records Repository</h3>
            <p style={{ fontSize: '13px', color: '#64748b', marginBottom: '20px' }}>Upload your previous blood sugar charts, prescription sheets, or hospital discharge summaries.</p>
            <p style={{ fontSize: '11px', color: '#64748b', margin: '-10px 0 18px' }}>Assessment history and report details are saved in this browser. Selected file contents are not stored; avoid using shared devices for sensitive health information.</p>

            {/* Drag & Drop Upload Zone */}
            <div style={{ border: '2px dashed #93c5fd', borderRadius: '12px', padding: '36px 20px', textAlign: 'center', background: '#eff6ff', marginBottom: '24px' }}>
              <div style={{ fontSize: '28px', marginBottom: '8px' }}>📄</div>
              <p style={{ fontSize: '14px', fontWeight: '600', color: '#1e40af', margin: '0 0 4px 0' }}>Click to select or drag and drop your clinical PDF/image</p>
              <span style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '14px' }}>Supports PDF, JPG, and PNG files up to 10 MB</span>
              <input
                type="file"
                id="reportUpload"
                onChange={handleFileUpload}
                disabled={isScanningReport}
                style={{ display: 'none' }}
              />
              <label
                htmlFor="reportUpload"
                style={{ background: isScanningReport ? '#94a3b8' : '#2563eb', color: '#fff', padding: '9px 18px', borderRadius: '8px', fontSize: '13px', fontWeight: '600', cursor: isScanningReport ? 'not-allowed' : 'pointer' }}
              >
                {isScanningReport ? 'Processing report...' : 'Browse Document'}
              </label>
              {isScanningReport && (
                <p role="status" aria-live="polite" style={{ margin: '14px 0 0', fontSize: '13px', fontWeight: '700', color: '#1d4ed8' }}>
                  Uploading and extracting lab values...
                </p>
              )}
              {reportScanComplete && (
                <div role="status" style={{ marginTop: '14px', fontSize: '12px', color: '#166534' }}>
                  <strong>Lab values extracted! Switch to Biometrics Screener to evaluate.</strong>
                </div>
              )}
              {reportScanError && (
                <p role="alert" style={{ margin: '14px 0 0', fontSize: '12px', color: '#b91c1c' }}>{reportScanError}</p>
              )}
            </div>
            {isScanningReport && (
              <button
                type="button"
                disabled
                style={{ marginTop: '-10px', marginBottom: '20px', padding: '11px 16px', border: 'none', borderRadius: '8px', background: '#94a3b8', color: '#fff', fontSize: '13px', fontWeight: '700', cursor: 'wait' }}
              >
                Scanning lab report...
              </button>
            )}
            {reportScanComplete && (
              <button
                type="button"
                onClick={() => setActiveTab('screen')}
                style={{ marginTop: '-10px', marginBottom: '20px', padding: '11px 16px', border: 'none', borderRadius: '8px', background: '#15803d', color: '#fff', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
              >
                Review &amp; Complete Physical Biometrics
              </button>
            )}

            {/* List of Uploaded Reports */}
            <h4 style={{ fontSize: '14px', fontWeight: '700', color: '#0f172a', marginBottom: '12px' }}>Verified Medical History</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {uploadedFiles.map((file) => (
                <div key={file.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderRadius: '8px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <div>
                    <span style={{ fontSize: '13px', fontWeight: '600', color: '#0f172a', display: 'block' }}>{file.name}</span>
                    <span style={{ fontSize: '11px', color: '#64748b' }}>Uploaded on {file.date} • {file.size}</span>
                  </div>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: '#15803d', background: '#dcfce7', padding: '4px 10px', borderRadius: '20px' }}>
                    {file.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <section aria-labelledby="history-heading" style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <h3 id="history-heading" style={{ margin: '0 0 6px', fontSize: '16px', fontWeight: '700', color: '#0f172a' }}>Assessment History</h3>
              <button
                type="button"
                onClick={() => {
                  setAssessmentHistory([]);
                  try {
                    window.localStorage.removeItem(STORAGE_KEYS.history);
                  } catch (error) {
                    console.error('Unable to clear DiaAssist assessment history from localStorage.', error);
                  }
                }}
                disabled={assessmentHistory.length === 0}
                style={{ padding: '8px 12px', border: '1px solid #fecaca', borderRadius: '8px', background: assessmentHistory.length === 0 ? '#f8fafc' : '#fff', color: assessmentHistory.length === 0 ? '#94a3b8' : '#b91c1c', fontSize: '12px', fontWeight: '700', cursor: assessmentHistory.length === 0 ? 'not-allowed' : 'pointer' }}
              >
                Clear History
              </button>
            </div>
            <p style={{ fontSize: '13px', color: '#64748b', marginBottom: '20px' }}>Your previous assessments are saved in this browser on this device.</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', marginBottom: '20px' }}>
              {[
                { label: 'Total Assessments', value: assessmentHistory.length },
                { label: 'Latest Glucose', value: assessmentHistory.length ? `${assessmentHistory[0].fastingDisplay} ${assessmentHistory[0].glucoseUnit}` : '—' },
                { label: 'Latest Score', value: assessmentHistory.length ? `${assessmentHistory[0].riskScore}%` : '—' },
              ].map((metric) => (
                <div key={metric.label} style={{ padding: '14px 16px', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <span style={{ display: 'block', fontSize: '11px', fontWeight: '600', color: '#64748b' }}>{metric.label}</span>
                  <strong style={{ display: 'block', marginTop: '6px', fontSize: '18px', color: '#0f172a' }}>{metric.value}</strong>
                </div>
              ))}
            </div>
            {assessmentHistory.length === 0 ? (
              <p style={{ fontSize: '13px', color: '#64748b' }}>No assessments saved yet. Complete an evaluation to see it here.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {assessmentHistory.map((assessment) => (
                  <article key={assessment.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', padding: '14px 16px', borderRadius: '8px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                    <div>
                      <strong style={{ display: 'block', fontSize: '13px', color: '#0f172a' }}>{assessment.diagnosis}</strong>
                      <span style={{ fontSize: '11px', color: '#64748b' }}>{assessment.timestamp} · Fasting {assessment.fastingDisplay} {assessment.glucoseUnit} · HbA1c {assessment.a1c}%</span>
                    </div>
                    <span style={{ whiteSpace: 'nowrap', fontSize: '13px', fontWeight: '700', color: assessment.riskScore < 40 ? '#16a34a' : assessment.riskScore <= 65 ? '#d97706' : '#dc2626' }}>Risk {assessment.riskScore}%</span>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ----------------- TAB 3: DIABOT AI ASSISTANT ----------------- */}
        {activeTab === 'ai-bot' && (
          <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '24px', maxWidth: '750px', margin: '0 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', borderBottom: '1px solid #e2e8f0', paddingBottom: '14px', marginBottom: '16px' }}>
              <div style={{ background: '#2563eb', color: '#fff', padding: '8px 12px', borderRadius: '10px', fontWeight: 'bold' }}>AI</div>
              <div>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: '#0f172a' }}>DiaBot Medical AI Assistant</h3>
                <span style={{ fontSize: '12px', color: '#16a34a', fontWeight: '500' }}>● Online | Specialized in Diabetes & Glycemic Diet</span>
              </div>
            </div>

            {/* Chat Box */}
            <div style={{ height: '340px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', padding: '10px 0', marginBottom: '16px' }}>
              {chatMessages.map((msg, i) => (
                <div
                  key={i}
                  className={msg.sender === 'bot' ? 'chat-ai-message' : undefined}
                  style={{
                    alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                    maxWidth: '80%',
                    padding: '12px 16px',
                    borderRadius: '12px',
                    fontSize: '13px',
                    lineHeight: '1.5',
                    background: msg.sender === 'user' ? '#2563eb' : '#f1f5f9',
                    color: msg.sender === 'user' ? '#ffffff' : '#1e293b',
                  }}
                >
                  {msg.sender === 'bot' ? <ReactMarkdown>{msg.text}</ReactMarkdown> : msg.text}
                </div>
              ))}
              {isChatLoading && (
                <div role="status" aria-live="polite" style={{ alignSelf: 'flex-start', color: '#64748b', fontSize: '13px', fontStyle: 'italic' }}>
                  typing...
                </div>
              )}
            </div>

            {/* Message Input */}
            <form onSubmit={handleSendMessage} style={{ display: 'flex', gap: '10px' }}>
              <input
                type="text"
                placeholder="Ask about HbA1c, hypoglycemic episodes, food substitutions..."
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                disabled={isChatLoading}
                style={{ flex: 1, padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
              />
              <button
                type="submit"
                style={{ background: '#2563eb', color: '#fff', border: 'none', padding: '0 20px', borderRadius: '8px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}
              >
                Send
              </button>
            </form>
          </div>
        )}

      </main>
    </div>
  );
}