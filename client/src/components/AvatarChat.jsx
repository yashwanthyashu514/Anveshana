import { useState, useRef, useEffect } from 'react';
import { TalkingHead } from "talkinghead";
import io from 'socket.io-client';

const AvatarChat = () => {
    const avatarContainerRef = useRef(null);
    const [head, setHead] = useState(null);
    const [socket, setSocket] = useState(null);
    const [messages, setMessages] = useState([]);
    const [inputText, setInputText] = useState("");
    const [isThinking, setIsThinking] = useState(false);

    // Debug State
    const [debugLogs, setDebugLogs] = useState([]);
    const [hasInteracted, setHasInteracted] = useState(false);

    const log = (msg) => {
        console.log(msg);
        setDebugLogs(prev => [msg, ...prev].slice(0, 5));
    };

    // Voice Management with Ref
    const [voiceStatus, setVoiceStatus] = useState("Loading voices...");
    const selectedVoiceRef = useRef(null);
    const voicesLoadedRef = useRef(false);

    // Initialize Socket
    useEffect(() => {
        const newSocket = io(import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000');
        setSocket(newSocket);
        return () => newSocket.close();
    }, []);

    // Initialize Avatar
    useEffect(() => {
        const initAvatar = async () => {
            if (!avatarContainerRef.current || head) return;
            const nodeAvatar = document.getElementById('avatar-container');
            try {
                const newHead = new TalkingHead(nodeAvatar, {
                    ttsEndpoint: "https://eu-texttospeech.googleapis.com/v1beta1/text:synthesize",
                    cameraView: "upper",
                });
                await newHead.showAvatar({
                    url: "https://models.readyplayer.me/64bfa15f0e72c63d7c3934a6.glb?morphTargets=ARKit&textureAtlas=1024",
                    body: "F",
                    avatarMood: "neutral",
                    ttsLang: "en-US",
                    ttsVoice: "en-US-Standard-A",
                    lipsyncLang: 'en'
                });
                setHead(newHead);
            } catch (error) {
                console.error("Failed to load avatar:", error);
            }
        };
        if (!head) initAvatar();
    }, [head]);

    // Load Voices
    useEffect(() => {
        const loadVoices = () => {
            const voices = window.speechSynthesis.getVoices();
            console.log('🔊 Got voices:', voices.length);

            if (voices.length > 0) {
                const enVoice = voices.find(v => v.lang.startsWith('en-US') && !v.name.includes('Premium')) ||
                    voices.find(v => v.lang.startsWith('en-US')) ||
                    voices.find(v => v.lang.startsWith('en')) ||
                    voices[0];

                selectedVoiceRef.current = enVoice;
                voicesLoadedRef.current = true;
                setVoiceStatus(`Ready: ${enVoice?.name || 'default'}`);
                log(`✅ Voice: ${enVoice?.name}`);
                console.log('✅ Selected voice:', enVoice);
            }
        };

        window.speechSynthesis.onvoiceschanged = loadVoices;
        loadVoices();
        setTimeout(loadVoices, 100);

        return () => { window.speechSynthesis.onvoiceschanged = null; };
    }, []);

    // Welcome Message
    useEffect(() => {
        setMessages([{
            role: 'ai',
            text: "Hi! I'm your Health Buddy. I can help you with health conditions, medicines, and daily health tips. What would you like to know today?"
        }]);
    }, []);

    // Unlock Audio - MUST be 100% synchronous with button click
    const unlockAudio = () => {
        console.log('🔓 ============ UNLOCK AUDIO ============');
        log("🔓 Unlocking...");
        setHasInteracted(true);

        // Force get voices
        const voices = window.speechSynthesis.getVoices();
        console.log('🔊 Voices available:', voices.length);

        // Select voice NOW
        if (!selectedVoiceRef.current && voices.length > 0) {
            selectedVoiceRef.current = voices.find(v => v.lang.startsWith('en')) || voices[0];
            console.log('🔊 Emergency voice selection:', selectedVoiceRef.current?.name);
        }

        // Resume immediately
        window.speechSynthesis.resume();

        // Speak DIRECTLY - no empty utterance, no callback
        const confirmText = "Voice enabled!";
        const utt = new SpeechSynthesisUtterance(confirmText);

        if (selectedVoiceRef.current) {
            utt.voice = selectedVoiceRef.current;
            console.log('🔊 Unlock using voice:', selectedVoiceRef.current.name);
        }

        utt.rate = 1.0;
        utt.volume = 1.0;

        utt.onstart = () => {
            console.log('🎉🎉🎉 UNLOCK SPEECH STARTED 🎉🎉🎉');
            log("▶️ UNLOCKED");
        };

        utt.onend = () => {
            console.log('✅ Unlock complete');
        };

        utt.onerror = (e) => {
            console.error('❌ UNLOCK ERROR:', e.error, e);
            log(`❌ ${e.error}`);
        };

        console.log('🔊 Speaking unlock confirmation DIRECTLY...');
        window.speechSynthesis.speak(utt);

        // Check immediately
        setTimeout(() => {
            console.log('📊 Unlock status:', {
                speaking: window.speechSynthesis.speaking,
                pending: window.speechSynthesis.pending
            });
        }, 50);
    };

    // SPEAK FUNCTION - 100% Synchronous, Zero Delays
    const speakNow = (text, retry = 0) => {
        if (!text?.trim()) {
            console.warn('⚠️ Empty text');
            return;
        }

        console.log(`🔊 ========== SPEAK (retry ${retry}) ==========`);
        console.log(`   Text: "${text.substring(0, 60)}..."`);
        log(`🔊 ${text.substring(0, 20)}...`);

        // Get voices again (Chrome sometimes needs this)
        const voices = window.speechSynthesis.getVoices();
        if (!selectedVoiceRef.current && voices.length > 0) {
            selectedVoiceRef.current = voices.find(v => v.lang.startsWith('en')) || voices[0];
            console.log('🔊 Late voice selection:', selectedVoiceRef.current?.name);
        }

        // CRITICAL: Resume FIRST
        window.speechSynthesis.resume();
        // Cancel previous
        window.speechSynthesis.cancel();

        // Create utterance IMMEDIATELY - NO setTimeout!
        const utt = new SpeechSynthesisUtterance(text);

        // Set voice
        if (selectedVoiceRef.current) {
            utt.voice = selectedVoiceRef.current;
            console.log('   Voice:', selectedVoiceRef.current.name);
            console.log('   Lang:', selectedVoiceRef.current.lang);
        } else {
            console.error('   ❌ NO VOICE SELECTED!');
        }

        utt.lang = 'en-US';
        utt.rate = 1.0;
        utt.pitch = 1.0;
        utt.volume = 1.0;

        utt.onstart = () => {
            console.log('🎉🎉🎉 SPEECH STARTED 🎉🎉🎉');
            console.log('   Text:', text.substring(0, 40));
            log("▶️ PLAYING");
        };

        utt.onend = () => {
            console.log('✅ Speech ended');
            log("✅ Done");
        };

        utt.onerror = (e) => {
            console.error('❌ SPEECH ERROR:', e.error, e);
            log(`❌ ${e.error}`);
        };

        console.log('🔊 Calling speak()...');
        window.speechSynthesis.speak(utt);
        console.log('   Speaking:', window.speechSynthesis.speaking);
        console.log('   Pending:', window.speechSynthesis.pending);

        // Verify - if not started, retry ONCE
        setTimeout(() => {
            const speaking = window.speechSynthesis.speaking;
            const pending = window.speechSynthesis.pending;
            console.log(`📊 Status check: speaking=${speaking}, pending=${pending}`);

            if (!speaking && !pending && retry < 1) {
                console.error('❌❌❌ SPEECH DID NOT START! RETRYING...');
                log("⚠️ RETRY");
                speakNow(text, retry + 1);
            } else if (speaking || pending) {
                console.log('✅ Speech verified: RUNNING');
            }
        }, 200);
    };

    // Socket Listener
    useEffect(() => {
        if (!socket) return;

        socket.on('chat_response', (data) => {
            console.log('📥 Response:', data.text.substring(0, 40));
            log(`📥 ${data.text.substring(0, 15)}...`);

            setMessages(prev => [...prev, { role: 'ai', text: data.text }]);
            setIsThinking(false);

            if (hasInteracted) {
                speakNow(data.text);
            }
        });

        socket.on('stream_done', () => setIsThinking(false));

        return () => {
            socket.off('chat_response');
            socket.off('stream_done');
        };
    }, [socket, hasInteracted]);

    const handleSend = () => {
        if (!inputText.trim() || !socket) return;
        setMessages(prev => [...prev, { role: 'user', text: inputText }]);
        socket.emit('user_message', { message: inputText });
        setInputText("");
        setIsThinking(true);
    };

    return (
        <div className="flex flex-col h-screen bg-gray-900 text-white relative">

            {/* Enable Voice Overlay */}
            {!hasInteracted && (
                <div className="absolute inset-0 z-50 bg-black/70 flex items-center justify-center backdrop-blur-sm">
                    <div className="bg-gray-800 p-8 rounded-xl shadow-2xl text-center max-w-md">
                        <div className="text-6xl mb-4">🔊</div>
                        <h2 className="text-2xl font-bold mb-3">Enable Voice</h2>
                        <p className="text-gray-300 mb-6">Click to activate audio</p>
                        <button
                            onClick={unlockAudio}
                            className="bg-blue-600 hover:bg-blue-500 text-white text-lg px-8 py-3 rounded-lg font-semibold transition-all transform hover:scale-105"
                        >
                            🎤 Enable Voice
                        </button>
                    </div>
                </div>
            )}

            {/* Debug Console */}
            <div className="absolute top-0 right-0 m-2 z-40 text-[10px] bg-black/60 p-2 rounded text-green-400 font-mono w-52">
                <div className="font-bold">Status: {voiceStatus}</div>
                <div className="border-t border-gray-600 my-1"></div>
                {debugLogs.map((l, i) => <div key={i} className="truncate">{l}</div>)}
            </div>

            {/* Avatar */}
            <div id="avatar-container" ref={avatarContainerRef} className="flex-1 w-full bg-gradient-to-b from-gray-800 to-gray-900 relative">
                {!head && <div className="absolute inset-0 flex items-center justify-center">Loading Avatar...</div>}
            </div>

            {/* Header */}
            <div className="bg-blue-600 text-white p-4 flex justify-between items-center">
                <h3 className="font-semibold">Health Buddy</h3>
                <button
                    onClick={() => speakNow("Testing 1 2 3")}
                    className="px-3 py-1 bg-white text-blue-600 font-bold hover:bg-gray-100 rounded text-sm"
                >
                    Test Audio
                </button>
            </div>

            {/* Chat Area */}
            <div className="h-1/3 bg-gray-800 p-4 border-t border-gray-700 flex flex-col">
                <div className="flex-1 overflow-y-auto mb-4 space-y-2">
                    {messages.map((msg, idx) => (
                        <div key={idx} className={`p-2 rounded max-w-[80%] flex flex-col ${msg.role === 'user' ? 'bg-blue-600 self-end ml-auto' : 'bg-gray-700 self-start'}`}>
                            <div>
                                <strong>{msg.role === 'user' ? 'You' : 'Dr. AI'}:</strong> {msg.text}
                            </div>
                            {msg.role === 'ai' && (
                                <button
                                    onClick={() => speakNow(msg.text)}
                                    className="mt-1 text-xs text-blue-300 hover:text-blue-100 self-start border border-blue-300 rounded px-2 py-1"
                                >
                                    🔊 Speak
                                </button>
                            )}
                        </div>
                    ))}
                    {isThinking && <div className="text-gray-400 italic text-sm">Thinking...</div>}
                </div>

                <div className="flex gap-2">
                    <input
                        type="text"
                        className="flex-1 p-2 rounded bg-gray-700 border border-gray-600 focus:outline-none focus:border-blue-500"
                        placeholder="Ask me anything..."
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                    />
                    <button
                        onClick={handleSend}
                        className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded font-bold transition-colors"
                    >
                        Send
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AvatarChat;
