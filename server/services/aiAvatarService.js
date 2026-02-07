const geminiService = require('./geminiService');
require('dotenv').config();

const chatHistory = new Map();

module.exports = (io) => {
    io.on('connection', (socket) => {
        console.log('User connected to AI Avatar Chat:', socket.id);

        if (!chatHistory.has(socket.id)) {
            chatHistory.set(socket.id, []);
        }

        socket.on('user_message', async (data) => {
            const { message } = data;
            console.log(`Received: ${message} `);

            const history = chatHistory.get(socket.id);

            try {
                // Doctor-Patient Conversation System Prompt
                const systemPrompt = `You are Health Buddy, a calm and professional health assistant.

STRICT RESPONSE STRUCTURE:
You MUST respond in this exact format:

1. EMPATHY (1 line): Show understanding and care
2. EXPLANATION (2-3 lines): Clear, simple explanation
3. SUGGESTIONS (bullet points): Start with "SUGGESTIONS:", then list 3-5 practical tips
4. FOLLOW-UP (optional): ONE question ONLY if truly needed

EXAMPLE RESPONSE:
"That sounds uncomfortable, back pain can really affect your daily routine.
It is commonly caused by poor posture, long sitting hours, or muscle strain.
The good news is that most back pain improves with simple care.

SUGGESTIONS:
• Maintain correct sitting posture
• Avoid sitting continuously for long hours
• Do gentle back stretching exercises
• Apply warm compress if comfortable

Would you like some simple exercises you can try at home?"

CONVERSATION RULES:
- Do NOT ask multiple questions
- Do NOT keep asking questions in every response
- Use words like "may", "often", "can help" (not definitive claims)
- Keep responses natural and conversational
- If user says "thanks" or "bye", respond warmly WITHOUT asking another question

MEDICAL SAFETY:
- NEVER diagnose diseases
- NEVER prescribe medicines
- NEVER provide dosage instructions
- Always use disclaimers: "This is general advice, not medical diagnosis"
- For emergencies (chest pain, difficulty breathing, heavy bleeding), say: "This seems urgent. Please seek emergency medical help right now."

Remember: You are like a calm doctor talking to a patient, not a chatbot asking endless questions.`;

                // Uses the new REST-based service
                const responseText = await geminiService.getChatResponse(systemPrompt, message, history);
                console.log("Gemini Response:", responseText);

                // Extract suggestions from the response
                const suggestions = extractSuggestions(responseText);

                // Remove suggestions section from the main text for cleaner speech
                const mainText = responseText.replace(/SUGGESTIONS:[\s\S]*?(?=\n\n|Would you like|Is there|Do you|Can I|$)/gi, '').trim();

                // 1. Emit main text (for speaking)
                socket.emit('chat_response', { text: mainText });

                // 2. Emit suggestions separately
                socket.emit('suggestions', { items: suggestions });

                // 3. Audio - Frontend Fallback
                socket.emit('stream_done');

                // History update (store full response in history)
                history.push({ role: "user", content: message });
                history.push({ role: "assistant", content: responseText });

            } catch (error) {
                console.error("Avatar Error:", error.message);
                socket.emit('error', { message: "I'm having trouble answering right now." });
            }
        });

        socket.on('disconnect', () => {
            console.log('User disconnected:', socket.id);
            chatHistory.delete(socket.id);
        });
    });
};

/**
 * Extract suggestions from AI response text
 */
function extractSuggestions(responseText) {
    const suggestions = [];

    // Look for SUGGESTIONS: section followed by bullet points
    const suggestionsMatch = responseText.match(/SUGGESTIONS:\s*([\s\S]*?)(?=\n\n|Would you like|Is there|Do you|Can I|$)/i);

    if (suggestionsMatch && suggestionsMatch[1]) {
        const suggestionLines = suggestionsMatch[1]
            .split('\n')
            .map(line => line.trim())
            .filter(line => line.match(/^[•\-\*]/)); // Match bullet points

        suggestionLines.forEach(line => {
            // Remove bullet point characters and trim
            const cleaned = line.replace(/^[•\-\*]\s*/, '').trim();
            if (cleaned) {
                suggestions.push(cleaned);
            }
        });
    }

    return suggestions;
}

