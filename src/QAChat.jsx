import { useState, useRef, useEffect } from 'react';

export default function QAChat({ ragService, isReady, onError }) {
    const [messages, setMessages] = useState([]);
    const [currentQuestion, setCurrentQuestion] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [suggestedQuestions, setSuggestedQuestions] = useState([]);
    const [showSources, setShowSources] = useState({});
    const messagesEndRef = useRef(null);
    const inputRef = useRef(null);

    // Auto-scroll to bottom when new messages arrive
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    // Load suggested questions when service becomes ready
    useEffect(() => {
        if (isReady && ragService && suggestedQuestions.length === 0) {
            loadSuggestedQuestions();
        }
    }, [isReady, ragService]);

    const loadSuggestedQuestions = async () => {
        try {
            const questions = await ragService.suggestQuestions();
            setSuggestedQuestions(questions);
        } catch (error) {
            console.error('Failed to load suggested questions:', error);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        await askQuestion(currentQuestion);
    };

    const askQuestion = async (question) => {
        if (!question.trim() || !ragService || !isReady) return;

        const userMessage = {
            id: Date.now(),
            type: 'user',
            content: question,
            timestamp: new Date()
        };

        setMessages(prev => [...prev, userMessage]);
        setCurrentQuestion('');
        setIsLoading(true);

        try {
            const response = await ragService.askQuestion(question);

            const aiMessage = {
                id: Date.now() + 1,
                type: 'ai',
                content: response.answer,
                sources: response.sources,
                processingTime: response.processingTime,
                timestamp: new Date()
            };

            setMessages(prev => [...prev, aiMessage]);
        } catch (error) {
            console.error('Error asking question:', error);

            const errorMessage = {
                id: Date.now() + 1,
                type: 'error',
                content: `Sorry, I encountered an error: ${error.message}`,
                timestamp: new Date()
            };

            setMessages(prev => [...prev, errorMessage]);
            onError?.(error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSuggestedQuestion = (question) => {
        setCurrentQuestion(question);
        inputRef.current?.focus();
    };

    const toggleSources = (messageId) => {
        setShowSources(prev => ({
            ...prev,
            [messageId]: !prev[messageId]
        }));
    };

    const clearChat = () => {
        setMessages([]);
        setShowSources({});
    };

    const generateSummary = async () => {
        if (!ragService || !isReady) return;

        const summaryQuestion = "Please provide a comprehensive summary of the document(s).";
        await askQuestion(summaryQuestion);
    };

    if (!isReady) {
        return (
            <div style={{
                padding: '40px 20px',
                textAlign: 'center',
                backgroundColor: '#f8f9fa',
                border: '2px dashed #dee2e6',
                borderRadius: '12px',
                color: '#6c757d'
            }}>
                <div style={{ fontSize: '48px', marginBottom: '16px' }}>📄</div>
                <h3 style={{ margin: '0 0 8px 0', color: '#495057' }}>Upload a PDF First</h3>
                <p style={{ margin: '0' }}>Load a PDF document to start asking questions</p>
            </div>
        );
    }

    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            height: '600px',
            backgroundColor: 'white',
            border: '1px solid #e0e0e0',
            borderRadius: '12px',
            overflow: 'hidden',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
        }}>
            {/* Header */}
            <div style={{
                padding: '16px 20px',
                backgroundColor: '#1976d2',
                color: 'white',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
            }}>
                <div>
                    <h3 style={{ margin: '0', fontSize: '18px' }}>💬 AI Q&A Assistant</h3>
                    <p style={{ margin: '4px 0 0 0', fontSize: '14px', opacity: 0.9 }}>
                        Ask questions about your document
                    </p>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                        onClick={generateSummary}
                        disabled={isLoading}
                        style={{
                            padding: '6px 12px',
                            backgroundColor: 'rgba(255,255,255,0.2)',
                            color: 'white',
                            border: '1px solid rgba(255,255,255,0.3)',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontSize: '12px'
                        }}
                    >
                        📄 Summary
                    </button>
                    <button
                        onClick={clearChat}
                        disabled={isLoading}
                        style={{
                            padding: '6px 12px',
                            backgroundColor: 'rgba(255,255,255,0.2)',
                            color: 'white',
                            border: '1px solid rgba(255,255,255,0.3)',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontSize: '12px'
                        }}
                    >
                        🧹 Clear
                    </button>
                </div>
            </div>

            {/* Suggested Questions */}
            {messages.length === 0 && suggestedQuestions.length > 0 && (
                <div style={{
                    padding: '16px 20px',
                    backgroundColor: '#f8f9fa',
                    borderBottom: '1px solid #e0e0e0'
                }}>
                    <div style={{ fontSize: '14px', fontWeight: '600', marginBottom: '12px', color: '#495057' }}>
                        💡 Suggested Questions:
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {suggestedQuestions.slice(0, 3).map((question, index) => (
                            <button
                                key={index}
                                onClick={() => handleSuggestedQuestion(question)}
                                style={{
                                    padding: '8px 12px',
                                    backgroundColor: 'white',
                                    border: '1px solid #dee2e6',
                                    borderRadius: '6px',
                                    cursor: 'pointer',
                                    fontSize: '13px',
                                    textAlign: 'left',
                                    transition: 'all 0.2s'
                                }}
                                onMouseOver={(e) => e.target.style.backgroundColor = '#e3f2fd'}
                                onMouseOut={(e) => e.target.style.backgroundColor = 'white'}
                            >
                                {question}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Messages */}
            <div style={{
                flex: 1,
                overflowY: 'auto',
                padding: '16px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px'
            }}>
                {messages.length === 0 ? (
                    <div style={{
                        textAlign: 'center',
                        color: '#6c757d',
                        fontStyle: 'italic',
                        marginTop: '40px'
                    }}>
                        Start a conversation by asking a question about your document...
                    </div>
                ) : (
                    messages.map((message) => (
                        <div key={message.id} style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: message.type === 'user' ? 'flex-end' : 'flex-start'
                        }}>
                            <div style={{
                                maxWidth: '80%',
                                padding: '12px 16px',
                                borderRadius: '12px',
                                backgroundColor: message.type === 'user' ? '#1976d2' :
                                    message.type === 'error' ? '#f44336' : '#f5f5f5',
                                color: message.type === 'user' || message.type === 'error' ? 'white' : '#333',
                                wordWrap: 'break-word'
                            }}>
                                <div style={{ whiteSpace: 'pre-wrap', lineHeight: '1.4' }}>
                                    {message.content}
                                </div>

                                {/* Processing time for AI messages */}
                                {message.type === 'ai' && message.processingTime && (
                                    <div style={{
                                        fontSize: '11px',
                                        opacity: 0.7,
                                        marginTop: '8px'
                                    }}>
                                        ⚡ {message.processingTime}ms
                                    </div>
                                )}

                                {/* Sources for AI messages */}
                                {message.type === 'ai' && message.sources && message.sources.length > 0 && (
                                    <div style={{ marginTop: '12px' }}>
                                        <button
                                            onClick={() => toggleSources(message.id)}
                                            style={{
                                                fontSize: '12px',
                                                padding: '4px 8px',
                                                backgroundColor: 'rgba(0,0,0,0.1)',
                                                border: 'none',
                                                borderRadius: '4px',
                                                cursor: 'pointer',
                                                color: 'inherit'
                                            }}
                                        >
                                            📚 {message.sources.length} source{message.sources.length > 1 ? 's' : ''}
                                            {showSources[message.id] ? ' ▼' : ' ▶'}
                                        </button>

                                        {showSources[message.id] && (
                                            <div style={{
                                                marginTop: '8px',
                                                fontSize: '11px',
                                                backgroundColor: 'rgba(0,0,0,0.05)',
                                                padding: '8px',
                                                borderRadius: '6px'
                                            }}>
                                                {message.sources.map((source, index) => (
                                                    <div key={index} style={{
                                                        marginBottom: index < message.sources.length - 1 ? '8px' : '0',
                                                        paddingBottom: index < message.sources.length - 1 ? '8px' : '0',
                                                        borderBottom: index < message.sources.length - 1 ? '1px solid rgba(0,0,0,0.1)' : 'none'
                                                    }}>
                                                        <div style={{ fontWeight: '600', marginBottom: '4px' }}>
                                                            Source {source.id}:
                                                        </div>
                                                        <div>{source.preview}</div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            <div style={{
                                fontSize: '11px',
                                color: '#999',
                                marginTop: '4px'
                            }}>
                                {message.timestamp.toLocaleTimeString()}
                            </div>
                        </div>
                    ))
                )}

                {/* Loading indicator */}
                {isLoading && (
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        color: '#666'
                    }}>
                        <div style={{
                            width: '20px',
                            height: '20px',
                            border: '2px solid #e0e0e0',
                            borderTop: '2px solid #1976d2',
                            borderRadius: '50%',
                            animation: 'spin 1s linear infinite'
                        }} />
                        <span>AI is thinking...</span>
                    </div>
                )}

                <div ref={messagesEndRef} />
            </div>

            {/* Input Form */}
            <form onSubmit={handleSubmit} style={{
                padding: '16px 20px',
                borderTop: '1px solid #e0e0e0',
                backgroundColor: '#f8f9fa'
            }}>
                <div style={{ display: 'flex', gap: '12px' }}>
                    <input
                        ref={inputRef}
                        type="text"
                        value={currentQuestion}
                        onChange={(e) => setCurrentQuestion(e.target.value)}
                        placeholder="Ask a question about your document..."
                        disabled={isLoading}
                        style={{
                            flex: 1,
                            padding: '10px 14px',
                            border: '1px solid #ddd',
                            borderRadius: '6px',
                            fontSize: '14px',
                            outline: 'none'
                        }}
                        onFocus={(e) => e.target.style.borderColor = '#1976d2'}
                        onBlur={(e) => e.target.style.borderColor = '#ddd'}
                    />
                    <button
                        type="submit"
                        disabled={isLoading || !currentQuestion.trim()}
                        style={{
                            padding: '10px 20px',
                            backgroundColor: '#1976d2',
                            color: 'white',
                            border: 'none',
                            borderRadius: '6px',
                            cursor: isLoading || !currentQuestion.trim() ? 'not-allowed' : 'pointer',
                            fontSize: '14px',
                            fontWeight: '500',
                            opacity: isLoading || !currentQuestion.trim() ? 0.6 : 1
                        }}
                    >
                        {isLoading ? '...' : '📤 Send'}
                    </button>
                </div>
            </form>

            {/* CSS for loading animation */}
            <style>{`
                @keyframes spin {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
                }
            `}</style>

        </div>
    );
}