const fetch = require('node-fetch');
require('dotenv').config();

const API_KEY = process.env.GEMINI_API_KEY;

async function listModels() {
    // Try v1beta as it usually has the most models
    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${API_KEY}`;
    console.log(`Checking models...`);

    try {
        const response = await fetch(url);
        const data = await response.json();

        if (data.models) {
            console.log("AVAILABLE MODELS:");
            // Just print names to ensure it fits in output
            console.log(data.models.map(m => m.name).join('\n'));
        } else {
            console.log("ERROR:", JSON.stringify(data));
        }
    } catch (err) {
        console.error("Net Error:", err.message);
    }
}

listModels();
