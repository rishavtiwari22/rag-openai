import { useState, useEffect } from 'react';
import './ApiKeyManager.css';

/**
 * Component for managing OpenAI API key
 * Stores key in localStorage for persistence
 */
export default function ApiKeyManager({ onApiKeyChange, showModal, setShowModal }) {
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [tempKey, setTempKey] = useState('');

  useEffect(() => {
    // Load API key from localStorage on mount
    const savedKey = localStorage.getItem('openai_api_key');
    if (savedKey) {
      setApiKey(savedKey);
      onApiKeyChange?.(savedKey);
      setShowModal(false); // Close modal if key exists
    } else {
      setIsEditing(true); // Show input if no key exists
      setShowModal(true); // Open modal if no key
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveKey = () => {
    if (!tempKey.trim()) {
      alert('Please enter a valid API key');
      return;
    }

    if (!tempKey.startsWith('sk-')) {
      alert('OpenAI API keys should start with "sk-"');
      return;
    }

    // Save to localStorage
    localStorage.setItem('openai_api_key', tempKey);
    setApiKey(tempKey);
    setIsEditing(false);
    setShowModal(false); // Close modal after saving
    onApiKeyChange?.(tempKey);
    console.log('✅ API key saved successfully');
  };

  const handleClearKey = () => {
    if (confirm('Are you sure you want to remove your API key? You will need to enter it again.')) {
      localStorage.removeItem('openai_api_key');
      setApiKey('');
      setTempKey('');
      setIsEditing(true);
      onApiKeyChange?.(null);
      console.log('🗑️ API key cleared');
    }
  };

  const handleEditKey = () => {
    setTempKey(apiKey);
    setIsEditing(true);
    setShowModal(true); // Open modal when editing
  };

  const handleCancel = () => {
    setTempKey('');
    setIsEditing(false);
    if (apiKey) {
      setShowModal(false); // Close modal if key exists
    }
  };

  const maskApiKey = (key) => {
    if (!key) return '';
    if (key.length <= 10) return '***';
    return key.substring(0, 7) + '***' + key.substring(key.length - 4);
  };

  if (!showModal) {
    return null; // Don't render anything if modal is closed
  }

  return (
    <>
      {/* Modal Overlay */}
      <div 
        className="modal-overlay"
        onClick={() => {
          if (apiKey) {
            setShowModal(false);
          }
        }}
      >
        {/* Modal Content */}
        <div 
          className="modal-content"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="api-key-manager">
            <div className="api-key-header">
              <h3>🔑 OpenAI API Key Required</h3>
              {apiKey && !isEditing && (
                <span className="api-key-status">✅ Connected</span>
              )}
            </div>

            {isEditing ? (
              <div className="api-key-input-container">
                <div className="api-key-description">
                  <p>Enter your OpenAI API key to use the RAG system.</p>
                  <p className="api-key-note">
                    ⚠️ Your key is stored locally in your browser and never sent to any server except OpenAI.
                  </p>
                  <p className="api-key-link">
                    Get your API key from:{' '}
                    <a href="https://platform.openai.com/account/api-keys" target="_blank" rel="noopener noreferrer">
                      OpenAI Dashboard
                    </a>
                  </p>
                </div>

                <div className="api-key-input-group">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={tempKey}
                    onChange={(e) => setTempKey(e.target.value)}
                    placeholder="sk-proj-xxxxxxxxxxxxxxxxxxxxxxxx"
                    className="api-key-input"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey(!showKey)}
                    className="toggle-visibility-btn"
                    title={showKey ? 'Hide key' : 'Show key'}
                  >
                    {showKey ? '👁️' : '👁️‍🗨️'}
                  </button>
                </div>

                <div className="api-key-actions">
                  <button onClick={handleSaveKey} className="save-key-btn">
                    💾 Save Key
                  </button>
                  {apiKey && (
                    <button onClick={handleCancel} className="cancel-btn">
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="api-key-display">
                <div className="api-key-value">
                  <span className="key-icon">🔐</span>
                  <code>{maskApiKey(apiKey)}</code>
                </div>
                <div className="api-key-actions">
                  <button onClick={handleEditKey} className="edit-key-btn">
                    ✏️ Edit
                  </button>
                  <button onClick={handleClearKey} className="clear-key-btn">
                    🗑️ Clear
                  </button>
                </div>
              </div>
            )}

            <div className="api-key-info">
              <details>
                <summary>ℹ️ Why do I need an API key?</summary>
                <div className="info-content">
                  <p>This application uses OpenAI's API to:</p>
                  <ul>
                    <li>Create embeddings from your PDF documents</li>
                    <li>Answer questions about your documents using GPT-4</li>
                  </ul>
                  <p><strong>Privacy:</strong> Your API key is stored only in your browser's localStorage. It's never sent to any server except OpenAI's API directly.</p>
                  <p><strong>Cost:</strong> You'll be charged based on OpenAI's pricing for embeddings and chat completions.</p>
                </div>
              </details>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
