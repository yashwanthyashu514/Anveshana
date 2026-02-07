const fetch = require('node-fetch');
require('dotenv').config();

const API_KEY = process.env.GEMINI_API_KEY;

async function listModels(version) {
    const url = `https://generativelanguage.googleapis.com/${version}/models?key=${API_KEY}`;
    console.log(`\n🔍 Checking ${version} models...`);

    try {
        const response = await fetch(url);
        const data = await response.json();

        if (data.models) {
            console.log(`✅ Found ${data.models.length} models in ${version}:`);
            data.models.forEach(m => {
                if (m.name.includes('gemini')) {
                    console.log(`   - ${m.name} (${m.supportedGenerationMethods.join(', ')})`);
                }
            });
        } else {
            console.log(`❌ No models found or Error:`, JSON.stringify(data));
            if (data.error) {
                console.error(`   Error Code: ${data.error.code}`);
                console.error(`   Message: ${data.error.message}`);
            }
        }
    } catch (err) {
        console.error("❌ Network Error:", err.message);
    }
}

async function run() {
    await listModels('v1');
    await listModels('v1beta');
}

run();
