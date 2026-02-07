const fs = require('fs');
const pdf = require('pdf-parse');
const path = require('path');
const geminiService = require('./geminiService');

// Helper to extract text from PDF
async function extractTextFromPDF(filePath) {
    try {
        const dataBuffer = fs.readFileSync(filePath);
        const data = await pdf(dataBuffer);
        return data.text.substring(0, 30000); // Gemini has large context, we can increase limit from 10k
    } catch (error) {
        console.error("PDF Extraction Error:", error.message);
        return "Error extracting text from report.";
    }
}

async function generatePatientSummary(patient, reportFilePath = null) {
    if (!geminiService.isAvailable()) {
        console.log("Skipping AI Summary: Gemini Not Initialized");
        return null; // Fail gracefully
    }

    try {
        console.log(`Generating AI Summary for ${patient.name}...`);

        // 1. Prepare Patient Context
        const cleanArray = (arr) => {
            if (!arr || !Array.isArray(arr)) return [];
            return arr.filter(item => item && item !== "None" && item.trim() !== "");
        };

        const patientContext = {
            name: patient.name,
            age: patient.age,
            gender: patient.gender,
            bloodGroup: patient.bloodGroup,
            allergies: cleanArray(patient.allergies),
            conditions: cleanArray(patient.medicalConditions),
            medications: cleanArray(patient.medications),
            riskLevel: patient.riskLevel,
            emergencyContact: patient.emergencyContact ? "Present" : "Missing"
        };

        const patientJson = JSON.stringify(patientContext, null, 2);

        // 2. Prepare Report Content
        let reportContent = "No recent medical report provided.";
        if (reportFilePath && fs.existsSync(reportFilePath)) {
            const ext = path.extname(reportFilePath).toLowerCase();
            if (ext === '.pdf') {
                reportContent = await extractTextFromPDF(reportFilePath);
            } else {
                reportContent = "[Image Report - Text extraction not supported in summary service]";
            }
        }

        // 3. Construct Prompt
        const systemPrompt = `You are Smart QR Health's clinical assistant AI. You will receive a JSON object containing one patient’s data and possibly the extracted text of their medical report. Your job is to analyze the data and RETURN ONLY ONE JSON OBJECT that EXACTLY MATCHES the schema below. 

OUTPUT SCHEMA (must match exactly):
{
  "aiSummary": "<2-4 sentence patient-friendly summary>",
  "aiRiskLevel": "Low | Medium | High",
  "aiKeyIssues": ["<string>", "..."],
  "aiLifestyleAdvice": ["<string>", "..."],
  "aiAnalysis": {
    "reportType": "<string or 'General Profile'>",
    "parameters": [
      {
        "name": "<string>",
        "value": "<string|number>",
        "unit": "<string>",
        "normalRange": "<string>",
        "status": "LOW | NORMAL | HIGH"
      }
    ],
    "notes": "<string>"
  },
  "aiUpdatedAt": "<ISO8601 timestamp>"
}

RULES:
- If a medical report IS provided, base your analysis primarily on that.
- If NO medical report is provided (or it says "No recent medical report"), you MUST generate the analysis based on the patient's PROFILE (Age, Gender, Conditions, Medications, Allergies). Do NOT return "Unavailable".
- If the patient has no specific conditions/medications/reports, provide general healthy lifestyle advice for their age/gender group.
- aiSummary must be patient-friendly, simple English.
- aiKeyIssues must list abnormal values (status ≠ NORMAL) OR known conditions/allergies.
- aiLifestyleAdvice must be actionable, short, and patient-facing.
- If you cannot confidentally produce specific parameters, return an empty list for "parameters".`;

        const userPrompt = `PATIENT DATA (JSON):
${patientJson}

REPORT CONTENT:
${reportContent}

Now analyze and return ONLY the JSON object in the exact schema above.`;

        // 4. Call Gemini
        const parsedData = await geminiService.getJsonAnalysis(systemPrompt, userPrompt);

        // Ensure timestamp is set
        parsedData.aiUpdatedAt = new Date().toISOString();

        return {
            success: true,
            data: parsedData
        };

    } catch (error) {
        console.error("AI Summary Service Error:", error.message);
        return { success: false, error: error.message };
    }
}

// Helper to determine next retry interval
function getNextRetryDate(retryCount) {
    const now = new Date();
    if (retryCount === 0) return new Date(now.getTime() + 2 * 60000); // 2 mins
    if (retryCount === 1) return new Date(now.getTime() + 5 * 60000); // 5 mins
    return new Date(now.getTime() + 10 * 60000); // 10 mins thereafter
}

// Public wrapper to handle DB updates and Retries
async function processPatientJob(patientId) {
    const Patient = require('../models/Patient');
    const Report = require('../models/Report');

    console.log(`Processing AI Job for Patient: ${patientId}`);

    try {
        const patient = await Patient.findById(patientId);
        if (!patient) return;

        // Fetch latest report
        const latestReport = await Report.findOne({ patient: patientId, reportFileUrl: { $ne: '' } }).sort({ reportDate: -1 });
        let reportFilePath = null;
        if (latestReport && latestReport.reportFileUrl) {
            const fileName = latestReport.reportFileUrl.split('/').pop();
            reportFilePath = path.join(__dirname, '../uploads', fileName);
        }

        // Call Core Generation
        const aiResult = await generatePatientSummary(patient, reportFilePath);

        if (aiResult && aiResult.success && aiResult.data) {
            // SUCCESS
            const data = aiResult.data;

            await Patient.findByIdAndUpdate(patientId, {
                $set: {
                    aiSummary: data.aiSummary,
                    aiRiskLevel: data.aiRiskLevel,
                    aiKeyIssues: data.aiKeyIssues,
                    aiLifestyleAdvice: data.aiLifestyleAdvice,
                    aiAnalysis: data.aiAnalysis,
                    hasAIAnalysis: true,
                    aiUpdatedAt: new Date(),
                    aiLastUpdatedAt: new Date(),
                    aiGenStatus: 'SUCCESS',
                    aiNextRetryAt: null, // Clear retry
                    aiRetryCount: 0
                }
            });
            console.log(`✅ AI Summary Generated & Saved for ${patient.name}`);
        } else {
            throw new Error(aiResult ? aiResult.error : "Unknown AI Error");
        }

    } catch (error) {
        console.error(`❌ AI Processing Failed for ${patientId}:`, error.message);

        // SCHEDULE RETRY
        const Patient = require('../models/Patient'); // Re-require if scope issue
        const p = await Patient.findById(patientId);
        if (p) {
            const currentCount = p.aiRetryCount || 0;
            const nextRetry = getNextRetryDate(currentCount);

            await Patient.findByIdAndUpdate(patientId, {
                $set: {
                    aiGenStatus: 'FAILED',
                    aiRetryCount: currentCount + 1,
                    aiNextRetryAt: nextRetry
                }
            });
            console.log(`🔄 Scheduled Retry #${currentCount + 1} at ${nextRetry.toISOString()}`);
        }
    }
}

module.exports = { generatePatientSummary, processPatientJob };
