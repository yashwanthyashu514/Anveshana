const fetch = global.fetch || require('node-fetch');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const API_KEY = process.env.GEMINI_API_KEY;

// Cache the working model configuration to avoid repeated discovery
let workingModelConfig = null;

// Fallback list (Safety net if discovery fails completely)
const FALLBACK_CANDIDATES = [
    { id: "gemini-1.5-flash", version: "v1beta" },
    { id: "gemini-1.0-pro", version: "v1" },
    { id: "gemini-pro", version: "v1" },
    { id: "gemma-3-1b-it", version: "v1beta" }
];

/**
 * AUTO-DISCOVERY: Get list of all usable models
 */
async function getUsableModels() {
    console.log("🔍 Auto-discovering available Gemini models for report analysis...");
    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${API_KEY}`);
        if (!response.ok) {
            console.warn(`⚠️ Discovery failed (${response.status}). Using hardcoded fallbacks.`);
            return FALLBACK_CANDIDATES;
        }

        const data = await response.json();
        if (!data.models) return FALLBACK_CANDIDATES;

        // Filter: Must support 'generateContent'
        let candidates = data.models.filter(m =>
            m.supportedGenerationMethods &&
            m.supportedGenerationMethods.includes('generateContent')
        );

        // Map to consumable format
        return candidates.map(m => ({
            id: m.name.replace('models/', ''),
            version: "v1beta"
        }));

    } catch (error) {
        console.error("Discovery Error:", error.message);
        return FALLBACK_CANDIDATES;
    }
}

/**
 * Attempt to call a specific model
 */
async function attemptGenerate(modelConfig, base64Data, mimeType) {
    const url = `https://generativelanguage.googleapis.com/${modelConfig.version}/models/${modelConfig.id}:generateContent?key=${API_KEY}`;

    const prompt = `You are a medical report analysis AI. Analyze this medical report and extract the following information in STRICT JSON format:

{
  "reportType": "Type of report (CBC, Lipid Panel, Thyroid, KFT, LFT, Blood Sugar, etc.)",
  "parameters": [
    {
      "name": "Parameter name",
      "value": "numeric or string value",
      "unit": "unit of measurement",
      "normalRange": "normal range",
      "status": "LOW | NORMAL | HIGH"
    }
  ],
  "summary": "A 3-5 sentence patient-friendly summary explaining what the report shows",
  "riskLevel": "Low | Medium | High",
  "lifestyleAdvice": [
    "Specific actionable recommendation 1",
    "Specific actionable recommendation 2",
    "Specific actionable recommendation 3",
    "Specific actionable recommendation 4"
  ]
}

Analyze the report thoroughly and provide detailed, accurate information. Return ONLY valid JSON, no additional text.`;

    const requestBody = {
        contents: [{
            parts: [
                { text: prompt },
                {
                    inline_data: {
                        mime_type: mimeType,
                        data: base64Data
                    }
                }
            ]
        }],
        generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 2048,
            responseMimeType: "application/json"
        }
    };

    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    return await response.json();
}

// Gemini-based Report Analysis with Auto-Discovery
async function analyzeReportWithGemini(filePath, mimeType) {
    if (!API_KEY) {
        console.error('❌ GEMINI_API_KEY not found in environment');
        return getUnavailableData();
    }

    try {
        console.log('🔍 Analyzing report with Gemini...');
        console.log('   File:', path.basename(filePath));
        console.log('   Type:', mimeType);

        // Read file as base64
        const fileBuffer = fs.readFileSync(filePath);
        const base64Data = fileBuffer.toString('base64');

        // Use cached working model, or discover new one
        if (!workingModelConfig) {
            console.log("🔄 No cached model, discovering available models...");
            const candidates = await getUsableModels();
            console.log(`📋 Found ${candidates.length} candidate models`);

            // Try each model until one works
            for (const modelConfig of candidates) {
                try {
                    console.log(`🧪 Trying model: ${modelConfig.id}...`);
                    const data = await attemptGenerate(modelConfig, base64Data, mimeType);

                    // Success! Cache this model and parse response
                    workingModelConfig = modelConfig;
                    console.log(`✅ Success with ${modelConfig.id}`);

                    if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) {
                        console.error('❌ Invalid Gemini response structure');
                        continue;
                    }

                    const textContent = data.candidates[0].content.parts[0].text;
                    console.log('✅ Gemini analysis received:', textContent.substring(0, 100) + '...');

                    const parsedData = JSON.parse(textContent);

                    // Validate required fields
                    if (!parsedData.reportType || !parsedData.summary || !parsedData.riskLevel) {
                        console.error('❌ Missing required fields in AI response');
                        continue;
                    }

                    // Ensure arrays exist
                    parsedData.parameters = parsedData.parameters || [];
                    parsedData.lifestyleAdvice = parsedData.lifestyleAdvice || [];

                    console.log('✅ Report analyzed successfully');
                    console.log('   Type:', parsedData.reportType);
                    console.log('   Risk:', parsedData.riskLevel);
                    console.log('   Parameters:', parsedData.parameters.length);
                    console.log('   Advice:', parsedData.lifestyleAdvice.length);

                    return parsedData;

                } catch (err) {
                    console.log(`❌ Failed with ${modelConfig.id}: ${err.message}`);
                    continue;
                }
            }

            // All models failed
            console.error('❌ All models failed');
            return getUnavailableData();

        } else {
            // Use cached working model
            console.log(`🚀 Using cached model: ${workingModelConfig.id}`);
            try {
                const data = await attemptGenerate(workingModelConfig, base64Data, mimeType);

                if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) {
                    console.error('❌ Invalid Gemini response structure');
                    throw new Error('Invalid response structure');
                }

                const textContent = data.candidates[0].content.parts[0].text;
                const parsedData = JSON.parse(textContent);

                if (!parsedData.reportType || !parsedData.summary || !parsedData.riskLevel) {
                    throw new Error('Missing required fields');
                }

                parsedData.parameters = parsedData.parameters || [];
                parsedData.lifestyleAdvice = parsedData.lifestyleAdvice || [];

                console.log('✅ Report analyzed successfully');
                console.log('   Type:', parsedData.reportType);
                console.log('   Risk:', parsedData.riskLevel);

                return parsedData;

            } catch (err) {
                console.error(`❌ Cached model failed: ${err.message}, clearing cache...`);
                workingModelConfig = null;
                // Retry with discovery
                return analyzeReportWithGemini(filePath, mimeType);
            }
        }

    } catch (error) {
        console.error('❌ Gemini analysis error:', error.message);
        console.error('   Stack:', error.stack);
        return getUnavailableData();
    }
}

function getUnavailableData() {
    return {
        reportType: "Analysis Unavailable",
        parameters: [],
        summary: "AI summary is temporarily unavailable due to a server issue. Please try again later.",
        riskLevel: "Low",
        lifestyleAdvice: []
    };
}

module.exports = { analyzeReportWithGemini };
