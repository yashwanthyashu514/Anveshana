const express = require('express');
const { authMiddleware } = require('../middleware/auth');
const Patient = require('../models/Patient');
const Report = require('../models/Report');
const geminiService = require('../services/geminiService');

const router = express.Router();

/**
 * Smart Fallback System (Kept from original)
 * Generates responses based on patient data when AI service is unavailable.
 */
const getFallbackResponse = (message, patientContext) => {
    const msg = message.toLowerCase();
    const p = patientContext.profile;

    if (msg.includes('allergy') || msg.includes('allergies')) {
        const allergies = p.allergies && p.allergies.length > 0 ? p.allergies.join(', ') : 'no known allergies';
        return `According to your records, you have: ${allergies}.`;
    }

    if (msg.includes('medicine') || msg.includes('medication') || msg.includes('drug') || msg.includes('pill')) {
        const meds = p.medications && p.medications.length > 0 ? p.medications.join(', ') : 'no active medications';
        return `Your current medications are: ${meds}.`;
    }

    if (msg.includes('condition') || msg.includes('disease') || msg.includes('illness') || msg.includes('symptom')) {
        const conditions = p.medicalConditions && p.medicalConditions.length > 0 ? p.medicalConditions.join(', ') : 'no recorded medical conditions';
        return `Your medical records indicate: ${conditions}.`;
    }

    if (msg.includes('blood') || msg.includes('type') || msg.includes('group')) {
        return `Your blood group is ${p.bloodGroup || 'not recorded'}.`;
    }

    if (msg.includes('risk') || msg.includes('health status')) {
        return `Your current health risk assessment is: ${p.riskLevel || 'Unknown'}.`;
    }

    if (msg.includes('age') || msg.includes('old')) {
        return `You are ${p.age} years old.`;
    }

    if (msg.includes('hello') || msg.includes('hi') || msg.includes('hey')) {
        return `Hello ${p.name}! I am your Health Assistant. I can help you with your medical records, allergies, and prescriptions. How can I help today?`;
    }

    // Default Fallback
    return "I'm having trouble connecting to the AI service right now. However, I can still access your medical records. You can ask me about your allergies, medications, blood type, or medical conditions.";
};

// @route   POST /api/ai/chat
// @desc    Patient-specific AI chatbot with Gemini & Fallback
// @access  Protected (PATIENT only)
router.post('/chat', authMiddleware, async (req, res) => {
    try {
        // 1. Security Check
        if (req.userRole !== 'PATIENT') {
            return res.status(403).json({ success: false, message: 'Chatbot is only available for patients' });
        }

        const { message, history = [] } = req.body;

        if (!message || !message.trim()) {
            return res.status(400).json({ success: false, message: 'Message is required' });
        }

        // 2. Fetch Prompt Data
        const patientId = req.userPatientId || req.userId;
        const patient = await Patient.findById(patientId);

        if (!patient) {
            return res.status(404).json({ success: false, message: 'Patient not found' });
        }

        const recentReports = await Report.find({ patient: patientId })
            .sort({ reportDate: -1 })
            .limit(3)
            .select('reportType aiSummary riskLevel reportDate aiCategory');

        // 3. Build Context
        const patientContext = {
            profile: {
                name: patient.fullName,
                age: patient.age,
                gender: patient.gender,
                bloodGroup: patient.bloodGroup,
                allergies: patient.allergies || [],
                medicalConditions: patient.medicalConditions || [],
                medications: patient.medications || [],
                riskLevel: patient.riskLevel
            },
            recentReports: recentReports.map(r => ({
                type: r.reportType || r.aiCategory,
                date: r.reportDate ? r.reportDate.toISOString().split('T')[0] : 'Unknown',
                summary: r.aiSummary || 'No summary',
                risk: r.riskLevel
            }))
        };

        // 4. Try Gemini
        try {
            if (!geminiService.isAvailable()) throw new Error("Gemini API not initialized");

            const systemPrompt = `You are a helpful medical assistant for ${patient.fullName}.
            
STRICT DATA SOURCE:
${JSON.stringify(patientContext, null, 2)}

INSTRUCTIONS:
- Answer ONLY based on the provided data.
- If the answer is not in the data, state that gracefully.
- Do NOT make up info.
- Keep responses short (under 3 sentences) and friendly.
- Disclaimer: "⚠️ This is not a doctor. Consult a professional."`;

            const reply = await geminiService.getChatResponse(systemPrompt, message, history);
            return res.json({ success: true, reply });

        } catch (aiError) {
            console.warn('⚠️ Gemini Failed, switching to Fallback:', aiError.message);

            // 5. Fallback Mode
            const fallbackReply = getFallbackResponse(message, patientContext);
            return res.json({
                success: true,
                reply: fallbackReply,
                meta: { mode: 'fallback' }
            });
        }

    } catch (error) {
        console.error('❌ Critical Chat Error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: error.message
        });
    }
});

module.exports = router;
