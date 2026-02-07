const fetch = require('node-fetch'); // or global.fetch in newer node
require('dotenv').config({ path: './.env' });

const API_KEY = process.env.GEMINI_API_KEY;

async function testModel(modelName, version = 'v1') {
    const url = `https://generativelanguage.googleapis.com/${version}/models/${modelName}:generateContent?key=${API_KEY}`;
    console.log(`Testing ${modelName} on ${version}...`);

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: "Hello" }] }]
            })
        });

        if (response.ok) {
            console.log(`✅ SUCCESS: ${modelName} (${version}) is working!`);
            const data = await response.json();
            // console.log(JSON.stringify(data, null, 2));
            return true;
        } else {
            console.log(`❌ FAILED: ${modelName} (${version}) - ${await response.text()}`);
            return false;
        }
    } catch (error) {
        console.error(`❌ ERROR: ${error.message}`);
        return false;
    }
}

async function runTests() {
    if (!API_KEY) {
        console.error("❌ No GEMINI_API_KEY found in .env");
        return;
    }

    // Test 1: gemini-pro on v1 (Stable)
    const t1 = await testModel('gemini-pro', 'v1');

    // Test 2: gemini-1.5-flash on v1beta (Modern)
    const t2 = await testModel('gemini-1.5-flash', 'v1beta');

    // Test 3: gemini-1.0-pro on v1 (Current failure)
    const t3 = await testModel('gemini-1.0-pro', 'v1');
}

runTests();
