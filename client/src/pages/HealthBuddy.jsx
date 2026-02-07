import React, { useEffect, useRef, useState } from 'react';
import { TalkingHead } from "@met4citizen/talkinghead";
import io from 'socket.io-client';
import { useNavigate } from 'react-router-dom';
import { X, Send, Mic, MicOff, MessageSquare, Video, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';

const HealthBuddy = () => {
    const navigate = useNavigate();
    const avatarContainerRef = useRef(null);
    const isInitialized = useRef(false);

    // Modes: 'chat' | 'live'
    const [mode, setMode] = useState('chat');

    // Conversation State
    // 'idle' | 'listening' | 'processing' | 'speaking'
    const [conversationState, setConversationState] = useState('idle');

    // Core State
    const [head, setHead] = useState(null);
    const [socket, setSocket] = useState(null);
    const [messages, setMessages] = useState([]);
    const [suggestions, setSuggestions] = useState([]);
    const [inputText, setInputText] = useState("");

    // Voice State
    const [transcript, setTranscript] = useState("");
    const recognitionRef = useRef(null);
    const silenceTimerRef = useRef(null);

    // 1. Socket Connection
    useEffect(() => {
        const newSocket = io(import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000');
        setSocket(newSocket);
        return () => newSocket.close();
    }, []);

    // 2. Initialize Avatar
    useEffect(() => {
        const initAvatar = async () => {
            if (isInitialized.current || !avatarContainerRef.current) return;

            try {
                isInitialized.current = true;
                avatarContainerRef.current.innerHTML = '';
                const newHead = new TalkingHead(avatarContainerRef.current, {
                    cameraView: "upper",
                    cameraDistance: 2.0,
                    lipsyncRoot: "/lipsync/",
                    lipsyncModules: ["lipsync-en.mjs"],
                    lipsyncLang: "en"
                });

                await newHead.showAvatar({
                    url: "https://models.readyplayer.me/6943e2398f9c70cbc9b4c9bb.glb?morphTargets=ARKit",
                    body: "M",
                    avatarMood: "neutral"
                });

                setHead(newHead);
                console.log("✅ Avatar Loaded");
            } catch (error) {
                console.error("Avatar Failed:", error);
                isInitialized.current = false;
            }
        };

        setTimeout(initAvatar, 500);
    }, []);

    // 3. Socket Listeners (AI Logic)
    useEffect(() => {
        if (!socket) return;

        socket.on('chat_response', (data) => {
            console.log("💬 AI Response:", data.text);

            // Add message to UI
            setMessages(prev => [...prev, { role: 'ai', text: data.text }]);

            // If in Live Mode, Speak it
            if (mode === 'live') {
                speakResponse(data.text);
            } else {
                setConversationState('idle');
            }
        });

        socket.on('suggestions', (data) => {
            setSuggestions(data.items || []);
        });

        // Handle fallback/error from server
        socket.on('error', (err) => {
            console.error("Socket Error:", err);
            toast.error("Connection error");
            setConversationState('idle');
        });

        return () => {
            socket.off('chat_response');
            socket.off('suggestions');
            socket.off('error');
        };
    }, [socket, mode]);

    // Auto-Greeting: Speak immediately on mount
    useEffect(() => {
        // Wait for voices to load
        const greetUser = () => {
            const voices = window.speechSynthesis.getVoices();
            if (voices.length === 0) {
                // Retry if voices not ready
                setTimeout(greetUser, 200);
                return;
            }

            const greetingText = "Hi, I'm Health Buddy. You can talk to me about pain, health problems, or daily wellness. How can I help you today?";

            // Add to messages
            setMessages([{ role: 'ai', text: greetingText }]);

            // Speak the greeting
            setTimeout(() => {
                speakResponse(greetingText);
            }, 500);
        };

        // Wait a bit for avatar to load, then greet
        const timer = setTimeout(greetUser, 1000);
        return () => clearTimeout(timer);
    }, []); // Only run once on mount

    // 4. Speech Recognition Logic (The Fix)
    const startListening = () => {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            toast.error("Browser does not support voice recognition");
            return;
        }

        if (recognitionRef.current) {
            try { recognitionRef.current.stop(); } catch (e) { }
        }

        const recognition = new SpeechRecognition();
        recognition.continuous = true; // Keep listening until WE stop it
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        let finalTranscript = "";

        recognition.onstart = () => {
            console.log("🟢 Listening Started");
            setConversationState('listening');
            setTranscript("");
        };

        recognition.onresult = (event) => {
            let interim = "";

            // Build current transcript
            for (let i = event.resultIndex; i < event.results.length; ++i) {
                if (event.results[i].isFinal) {
                    finalTranscript += event.results[i][0].transcript + " ";
                } else {
                    interim += event.results[i][0].transcript;
                }
            }

            const currentFullText = (finalTranscript + interim).trim();
            setTranscript(currentFullText);

            // Debounce Silence Detection
            if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);

            if (currentFullText.length > 0) {
                silenceTimerRef.current = setTimeout(() => {
                    console.log("🟠 Silence detected, sending:", currentFullText);
                    recognition.stop(); // Stop listening
                    handleSendMessage(currentFullText); // Send message
                }, 2000); // Wait 2 seconds of silence before sending
            }
        };

        recognition.onerror = (event) => {
            console.warn("Recognition error:", event.error);
            if (event.error === 'no-speech') {
                // Just ignore silence errors, keep state unless user manually stops
                return;
            }
            // For other errors, reset
            // setConversationState('idle');
        };

        recognition.onend = () => {
            console.log("🔴 Listening Stopped");
            // If we didn't send yet (meaning loop ended without silence trigger)
            // We usually just let the state handle it. 
            // If state is still 'listening', it means we stopped not because of send.
            if (conversationState === 'listening' && transcript.length === 0) {
                setConversationState('idle'); // User cancelled or nothing heard
            }
        };

        recognitionRef.current = recognition;
        recognition.start();
    };

    const stopListening = () => {
        if (recognitionRef.current) {
            recognitionRef.current.stop();
        }
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        setConversationState('idle');
    };

    // 5. Speech Synthesis (The Voice)
    const speakResponse = (text) => {
        console.log("🔊 SPEAKING:", text.substring(0, 40));
        setConversationState('speaking');

        // Cancel any existing speech
        window.speechSynthesis.cancel();

        // CRITICAL: Resume first (Chrome fix)
        window.speechSynthesis.resume();

        const utterance = new SpeechSynthesisUtterance(text);

        // Select Voice
        const voices = window.speechSynthesis.getVoices();
        const preferredVoice = voices.find(v => v.lang.startsWith("en-US") && !v.name.includes("Premium")) ||
            voices.find(v => v.lang.startsWith("en-US")) ||
            voices.find(v => v.lang.startsWith("en")) ||
            voices[0];

        if (preferredVoice) {
            utterance.voice = preferredVoice;
            console.log("🔊 Using voice:", preferredVoice.name);
        }

        utterance.rate = 1.0;
        utterance.volume = 1.0;

        utterance.onstart = () => {
            console.log("🎉 Speech STARTED");
        };

        utterance.onend = () => {
            console.log("✅ Speaking Finished");
            // Auto-resume listening for continuous conversation
            if (mode === 'live') {
                setTimeout(() => startListening(), 500);
            } else {
                setConversationState('idle');
            }
        };

        utterance.onerror = (e) => {
            console.error("❌ Speech error:", e.error);
            setConversationState('idle');
        };

        // Use browser TTS directly
        window.speechSynthesis.speak(utterance);
    };

    // 6. Action Handlers
    const handleSendMessage = (text) => {
        if (!text.trim() || !socket) return;

        setConversationState('processing');
        setMessages(prev => [...prev, { role: 'user', text: text }]);
        setTranscript(""); // Clear live transcript

        socket.emit('user_message', { message: text });
    };

    const toggleMode = () => {
        stopListening();
        window.speechSynthesis.cancel();
        setMode(prev => prev === 'chat' ? 'live' : 'chat');
        setConversationState('idle');
    };

    const handleMicToggle = () => {
        if (conversationState === 'listening') {
            stopListening();
        } else {
            startListening();
        }
    };

    // Helper: Scroll to bottom
    const messagesEndRef = useRef(null);
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, transcript]);


    return (
        <div className="flex flex-col h-screen bg-slate-900 text-white relative overflow-hidden">

            {/* AVATAR LAYER */}
            <div
                ref={avatarContainerRef}
                className={`absolute inset-0 bg-[#0f172a] transition-opacity duration-500 ${mode === 'live' ? 'opacity-100 z-10' : 'opacity-0 -z-10'}`}
            />

            {/* HEADER */}
            <div className="absolute top-0 w-full p-4 flex justify-between z-50 bg-gradient-to-b from-gray-900 via-gray-900/80 to-transparent pointer-events-none">
                <div className="flex items-center gap-2 pointer-events-auto">
                    <span className="font-bold text-lg">Health Buddy</span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${mode === 'live' ? 'bg-red-500/20 text-red-400 border border-red-500/50' : 'bg-blue-500/20 text-blue-400 border border-blue-500/50'}`}>
                        {mode === 'live' ? 'LIVE' : 'CHAT'}
                    </span>
                </div>
                <div className='flex gap-2 pointer-events-auto'>
                    <button
                        onClick={toggleMode}
                        className={`flex items-center gap-2 px-4 py-2 rounded-full transition-all backdrop-blur-md border ${mode === 'live' ? 'bg-blue-600 border-blue-400 text-white' : 'bg-white/10 border-white/20 hover:bg-white/20'}`}
                    >
                        {mode === 'live' ? <MessageSquare size={18} /> : <Video size={18} />}
                        <span>{mode === 'live' ? 'Switch to Chat' : 'Start Live Call'}</span>
                    </button>
                    <button onClick={() => navigate('/patient/dashboard')} className="p-2 bg-white/10 hover:bg-white/20 rounded-full transition-colors">
                        <X className="w-6 h-6" />
                    </button>
                </div>
            </div>

            {/* SUGGESTIONS PANEL (Top-Left) */}
            {suggestions.length > 0 && (
                <div className="absolute top-20 left-4 max-w-sm z-30 animate-in slide-in-from-left-10">
                    <div className="bg-gradient-to-br from-blue-600/90 to-blue-700/90 backdrop-blur-xl border border-blue-400/30 p-6 rounded-2xl shadow-2xl">
                        <h3 className="text-white font-bold text-lg mb-3 flex items-center gap-2">
                            <span className="text-2xl">💡</span>
                            Suggestions
                        </h3>
                        <ul className="space-y-2 text-white/90">
                            {suggestions.map((suggestion, idx) => (
                                <li key={idx} className="flex items-start gap-2 text-sm">
                                    <span className="text-blue-200 mt-0.5">•</span>
                                    <span>{suggestion}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            )}

            {/* CHAT MODE UI */}
            {mode === 'chat' && (
                <div className="flex flex-col h-full pt-20 pb-4 px-4 max-w-4xl mx-auto w-full z-20">
                    <div className="flex-1 overflow-y-auto space-y-4 mb-4 pr-2 scrollbar-thin scrollbar-thumb-white/20 px-20">
                        {messages.length === 0 && (
                            <div className="h-full flex flex-col items-center justify-center text-white/30 space-y-4">
                                <MessageSquare size={48} />
                                <p>Start a conversation with your Health Buddy.</p>
                            </div>
                        )}
                        {messages.map((m, i) => (
                            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                                <div className={`p-4 rounded-2xl max-w-[80%] text-base shadow-md ${m.role === 'user' ? 'bg-blue-600 text-white rounded-br-none' : 'bg-slate-800 border border-slate-700 rounded-bl-none'}`}>
                                    {m.text}
                                </div>
                            </div>
                        ))}
                        <div ref={messagesEndRef} />
                    </div>
                    {/* Input */}
                    <div className="flex gap-3 bg-slate-800 p-2 rounded-full border border-slate-700 shadow-lg">
                        <input
                            className="flex-1 bg-transparent border-none text-white px-4 focus:ring-0 placeholder:text-slate-500"
                            placeholder="Type a message..."
                            value={inputText}
                            onChange={e => setInputText(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && handleSendMessage(inputText) && setInputText("")}
                        />
                        <button
                            onClick={() => { handleSendMessage(inputText); setInputText(""); }}
                            className="bg-blue-600 hover:bg-blue-500 p-3 rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            disabled={!inputText.trim()}
                        >
                            <Send size={20} />
                        </button>
                    </div>
                </div>
            )}

            {/* LIVE MODE UI */}
            {mode === 'live' && (
                <div className="absolute inset-0 z-40 flex flex-col items-center justify-end pb-12 pointer-events-none">

                    {/* Transcript Overlay */}
                    {(transcript || conversationState === 'processing') && (
                        <div className="mb-8 max-w-2xl text-center pointer-events-auto animate-in fade-in slide-in-from-bottom-4">
                            <div className="bg-black/60 backdrop-blur-md px-6 py-4 rounded-2xl border border-white/10 text-xl font-medium text-white shadow-xl">
                                {conversationState === 'processing' ? (
                                    <span className="flex items-center gap-2 text-blue-300">
                                        <Loader2 className="animate-spin" size={20} /> Processing...
                                    </span>
                                ) : (
                                    `"${transcript}"`
                                )}
                            </div>
                        </div>
                    )}

                    {/* AI Last Reply Bubble */}
                    {messages.length > 0 && messages[messages.length - 1].role === 'ai' && conversationState !== 'speaking' && (
                        <div className="absolute top-24 right-8 max-w-sm pointer-events-auto animate-in slide-in-from-right-10">
                            <div className="bg-white/10 backdrop-blur-xl border border-white/20 p-6 rounded-3xl rounded-tr-none shadow-2xl">
                                <p className="text-white text-lg font-medium">
                                    {messages[messages.length - 1].text}
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Interaction Button */}
                    <div className="pointer-events-auto flex flex-col items-center gap-6">
                        <button
                            onClick={handleMicToggle}
                            className={`w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 shadow-2xl hover:scale-105 active:scale-95
                                ${conversationState === 'listening' ? 'bg-red-500 shadow-red-500/50 animate-pulse' :
                                    conversationState === 'processing' ? 'bg-yellow-500 shadow-yellow-500/50' :
                                        conversationState === 'speaking' ? 'bg-green-500 shadow-green-500/50' :
                                            'bg-blue-600 shadow-blue-500/50'}`}
                        >
                            {conversationState === 'listening' ? <Mic size={32} /> :
                                conversationState === 'processing' ? <Loader2 className="animate-spin" size={32} /> :
                                    conversationState === 'speaking' ? <span className="animate-pulse">🔊</span> :
                                        <MicOff size={32} />}
                        </button>

                        <p className="text-white/60 text-sm font-medium tracking-wider uppercase bg-black/30 px-4 py-1 rounded-full backdrop-blur-sm">
                            {conversationState === 'listening' ? "Listening... (Speak now)" :
                                conversationState === 'processing' ? "Thinking..." :
                                    conversationState === 'speaking' ? "Speaking..." :
                                        "Tap to Start"}
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
};

export default HealthBuddy;