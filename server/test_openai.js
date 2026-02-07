require('dotenv').config();
const OpenAI = require('openai');

const testOpenAI = async () => {
    console.log("Testing OpenAI Key...");
    console.log("Key prefix:", process.env.OPENAI_API_KEY ? process.env.OPENAI_API_KEY.substring(0, 10) : "No key found");

    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

    try {
        const completion = await openai.chat.completions.create({
            model: 'gpt-4o-mini',
            messages: [{ role: 'user', content: 'Hello, are you working?' }],
            max_tokens: 10
        });
        console.log("Success:", completion.choices[0].message.content);
    } catch (error) {
        console.error("Error:", error);
    }
};

testOpenAI();
