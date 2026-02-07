const fetch = require('node-fetch');
require('dotenv').config();

const API_KEY = process.env.GEMINI_API_KEY;

async function testFlash() {
    // gemini-1.5-flash is usually on v1beta
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${API_KEY}`;
    console.log(`Testing gemini-1.5-flash on v1beta...`);

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: "Hello" }] }]
            })
        });

        if (response.ok) {
            console.log(`✅ SUCCESS: gemini-1.5-flash is working!`);
            const data = await response.json();
            console.log("Response:", data.candidates[0].content.parts[0].text);
            return true;
        } else {
            console.log(`❌ FAILED: ${await response.text()}`);
            return false;
        }
    } catch (error) {
        console.error(`❌ ERROR: ${error.message}`);
        return false;
    }
}

testFlash();
