// geminiService.js - Direct REST API with Robust Failover

const fetch = global.fetch || require('node-fetch');
require('dotenv').config();

const API_KEY = process.env.GEMINI_API_KEY;

// Cache the working model configuration to avoid repeated discovery
let workingModelConfig = null;

// Fallback list (Safety net if discovery fails completely)
const FALLBACK_CANDIDATES = [
    { id: "gemini-1.5-flash", version: "v1beta" },
    { id: "gemini-1.0-pro", version: "v1" },
    { id: "gemini-pro", version: "v1" }
];

function isAvailable() {
    return !!API_KEY;
}

/**
 * AUTO-DISCOVERY: Get list of all usable text generation models
 */
async function getUsableModels() {
    console.log("🔍 Auto-discovering available Gemini models...");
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

        // Sorting Heuristic: Stable & Fast > Preview
        candidates.sort((a, b) => {
            const nameA = a.name.toLowerCase();
            const nameB = b.name.toLowerCase();

            // Helper to score stability
            const getScore = (name) => {
                if (name.includes('1.5-flash') && !name.includes('preview')) return 100; // Best
                if (name.includes('1.5-flash')) return 90;
                if (name.includes('1.5-pro') && !name.includes('preview')) return 80;
                if (name.includes('1.0-pro')) return 70;
                if (name.includes('gemini-pro')) return 60;
                if (name.includes('preview')) return 10; // Low priority (Rate limited)
                return 50;
            };

            return getScore(nameB) - getScore(nameA);
        });

        // Map to consumable format
        return candidates.map(m => ({
            id: m.name.replace('models/', ''),
            version: "v1beta" // Most models work on v1beta
        }));

    } catch (error) {
        console.error("Discovery Error:", error.message);
        return FALLBACK_CANDIDATES;
    }
}

/**
 * Attempt to call a specific model
 */
async function attemptGenerate(modelConfig, promptText) {
    const url = `https://generativelanguage.googleapis.com/${modelConfig.version}/models/${modelConfig.id}:generateContent?key=${API_KEY}`;

    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: [{ parts: [{ text: promptText }] }],
            generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 500
            }
        })
    });

    if (!response.ok) {
        // We throw so the loop catches it and tries the next model
        throw new Error(`${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text || "";
}

/**
 * Main Generation Function with Sequential Failover
 */
async function generateText(promptText) {
    if (!API_KEY) throw new Error("Missing GEMINI_API_KEY");

    // 1. Try Cached Working Model First
    if (workingModelConfig) {
        try {
            return await attemptGenerate(workingModelConfig, promptText);
        } catch (e) {
            console.warn(`⚠️ Cached model ${workingModelConfig.id} failed (${e.message}). Rediscovering...`);
            workingModelConfig = null; // Clear cache and continue to discovery
        }
    }

    // 2. Refresh Candidate List
    const candidates = await getUsableModels();

    // 3. Try each candidate until one works
    let lastError = null;
    for (const config of candidates) {
        try {
            // console.log(`Trying ${config.id}...`);
            const text = await attemptGenerate(config, promptText);

            if (text) {
                console.log(`✅ Success with ${config.id}`);
                workingModelConfig = config; // Cache this reliable model
                return text;
            }
        } catch (e) {
            // 429 = Too Many Requests, 404 = Not Found, 503 = Overloaded
            // const isQuotaEvent = e.message.includes('429');
            // Log warning but continue
            // console.warn(`   Skipping ${config.id}: ${e.message}`);
            lastError = e;
        }
    }

    console.error("❌ All models failed.");
    throw new Error("Service Unavailable: All AI models failed (Check Quota/API Key).");
}

/**
 * Chat Interface
 */
async function getChatResponse(systemPrompt, userMessage, history = []) {
    if (!isAvailable()) return "Service unavailable.";

    try {
        let fullPrompt = `SYSTEM: ${systemPrompt}\n\n`;
        if (history.length) {
            history.forEach(h => {
                fullPrompt += `${h.role === 'assistant' ? 'Model' : 'User'}: ${h.content}\n`;
            });
        }
        fullPrompt += `User: ${userMessage}\nModel:`;

        return await generateText(fullPrompt);

    } catch (error) {
        console.error("Chat Error:", error.message);
        return "I'm having trouble connecting to the AI service.";
    }
}

/**
 * Analysis Interface
 */
async function getJsonAnalysis(systemPrompt, prompt) {
    if (!isAvailable()) return { speech: "Service unavailable.", suggestions: [] };

    try {
        const fullPrompt = `${systemPrompt}\n\nDATA:\n${prompt}\n\nRespond in plain text.`;
        const text = await generateText(fullPrompt);

        return {
            speech: text,
            suggestions: [],
            aiSummary: text,
            aiAnalysis: { notes: text }
        };
    } catch (error) {
        return { speech: "Error analyzing data.", suggestions: [] };
    }
}

module.exports = {
    getChatResponse,
    getJsonAnalysis,
    isAvailable
};
