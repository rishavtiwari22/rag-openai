import { useState, useRef, useEffect } from "react";
import { 
  BrowserPdfLoader,
  BrowserMultiMethodLoader,
  createBrowserPdfLoader
} from "./browserPdfLoaders";
import { createRAGService } from "./ragService";
import QAChat from "./QAChat";
import ApiKeyManager from "./ApiKeyManager";

// PDF Loading Method Configurations
const LOADING_METHODS = {
  auto: {
    label: "🚀 Auto (Recommended)",
    description: "Automatically tries the best method for your PDF - optimized for speed",
    create: () => new BrowserMultiMethodLoader({ splitPages: true })
  },
  pageByPage: {
    label: "📄 Page by Page",
    description: "Extracts text from each page separately - fastest option",
    create: () => new BrowserPdfLoader({ splitPages: true })
  },
  smartChunks: {
    label: "✂️ Smart Chunks",
    description: "Intelligently breaks text into chunks - balanced speed and quality",
    create: () => new BrowserPdfLoader({ splitPages: false, chunkSize: 600 })
  },
  langchain: {
    label: "🔗 LangChain Compatible",
    description: "Uses LangChain-style interface - good compatibility",
    create: (file) => createBrowserPdfLoader(file, { splitPages: true })
  }
};

export default function Rag() {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedMethod, setSelectedMethod] = useState('auto');
  const [processingTime, setProcessingTime] = useState(null);
  const [fileName, setFileName] = useState('');
  const [ragService, setRagService] = useState(null);
  const [ragReady, setRagReady] = useState(false);
  const [ragLoading, setRagLoading] = useState(false);
  const [ragProgress, setRagProgress] = useState({ step: '', progress: 0, message: '' });
  const [fastMode, setFastMode] = useState(true); // Default to fast mode
  const [userApiKey, setUserApiKey] = useState(null); // Store user's API key
  const [showApiModal, setShowApiModal] = useState(false); // Control API key modal
  const fileInputRef = useRef(null);

  // Load saved documents from localStorage on mount
  useEffect(() => {
    const loadSavedDocuments = async () => {
      try {
        const savedData = localStorage.getItem('rag_documents');
        if (savedData) {
          const { documents, fileName: savedFileName, timestamp, method } = JSON.parse(savedData);
          
          console.log(`📂 Found saved documents: ${savedFileName} (saved ${new Date(timestamp).toLocaleString()})`);
          
          setDocs(documents);
          setFileName(savedFileName);
          setSelectedMethod(method || 'auto');
          setProcessingTime(null);
          
          // Auto-initialize RAG service if API key is available
          if (userApiKey && documents.length > 0) {
            console.log('🔄 Auto-initializing RAG service with saved documents...');
            setTimeout(() => {
              initializeRAGService(documents);
            }, 500);
          }
        }
      } catch (error) {
        console.error('❌ Error loading saved documents:', error);
        // Clear corrupted data
        localStorage.removeItem('rag_documents');
      }
    };

    loadSavedDocuments();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userApiKey]); // Re-run when API key changes

  // Save documents to localStorage whenever they change
  const saveDocumentsToLocalStorage = (documents, fileName, method) => {
    try {
      const dataToSave = {
        documents,
        fileName,
        method,
        timestamp: Date.now(),
      };
      
      // Check size before saving (localStorage has ~5-10MB limit)
      const dataSize = new Blob([JSON.stringify(dataToSave)]).size;
      const sizeMB = (dataSize / (1024 * 1024)).toFixed(2);
      
      if (dataSize > 5 * 1024 * 1024) { // 5MB limit
        console.warn(`⚠️ Document too large to save (${sizeMB}MB). Skipping localStorage save.`);
        return false;
      }
      
      localStorage.setItem('rag_documents', JSON.stringify(dataToSave));
      console.log(`💾 Saved documents to localStorage (${sizeMB}MB)`);
      return true;
    } catch (error) {
      if (error.name === 'QuotaExceededError') {
        console.error('❌ localStorage quota exceeded. Document too large to save.');
      } else {
        console.error('❌ Error saving documents:', error);
      }
      return false;
    }
  };

  // Clear saved documents from localStorage
  const clearSavedDocuments = () => {
    localStorage.removeItem('rag_documents');
    console.log('🗑️ Cleared saved documents from localStorage');
  };

  const handleFileUpload = async (file) => {
    if (!file || file.type !== 'application/pdf') {
      setError('Please select a valid PDF file');
      return;
    }

    // Check file size to warn about potential performance issues
    const fileSizeMB = file.size / (1024 * 1024);
    if (fileSizeMB > 20) {
      const proceed = window.confirm(
        `This PDF is ${fileSizeMB.toFixed(1)}MB. Large files may take several minutes to process and could cause the browser to slow down. Do you want to continue?`
      );
      if (!proceed) return;
    }

    setLoading(true);
    setError(null);
    setDocs([]);
    setFileName(file.name);
    setProcessingTime(null);
    setRagService(null);
    setRagReady(false);

    const startTime = performance.now();

    try {
      const methodConfig = LOADING_METHODS[selectedMethod];
      let documents;

      if (selectedMethod === 'langchain') {
        const loader = methodConfig.create(file);
        documents = await loader.load();
      } else {
        const loader = methodConfig.create();
        documents = await loader.loadFromFile(file);
      }

      const endTime = performance.now();
      setProcessingTime(Math.round(endTime - startTime));
      setDocs(documents);
      
      console.log(`✅ Successfully loaded ${documents.length} documents in ${Math.round(endTime - startTime)}ms`);
      
      // Check total content size before initializing RAG
      const totalContentLength = documents.reduce((sum, doc) => sum + doc.pageContent.length, 0);
      if (totalContentLength > 100000) { // ~100KB of text
        console.log(`⚠️ Large document detected (${(totalContentLength/1000).toFixed(1)}KB). Processing may take time.`);
      }
      
      // Save documents to localStorage
      saveDocumentsToLocalStorage(documents, file.name, selectedMethod);

      // Initialize RAG service for Q&A with a small delay to prevent UI blocking
      setTimeout(() => {
        initializeRAGService(documents);
      }, 100);
      
    } catch (err) {
      console.error('❌ Error loading PDF:', err);
      setError(`Failed to load PDF: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const initializeRAGService = async (documents) => {
    try {
      setRagLoading(true);
      setRagProgress({ step: 'init', progress: 0, message: 'Initializing AI service...' });
      console.log('🚀 Initializing RAG service...');
      
      // Check if API key is available from user input
      if (!userApiKey) {
        throw new Error('Please enter your OpenAI API key first.');
      }
      
      const service = createRAGService({
        chatModel: "gpt-4o-mini",
        embeddingModel: fastMode ? "text-embedding-3-small" : "text-embedding-3-large",
        temperature: 0.1,
        apiKey: userApiKey
      });
      
      // Process documents with progress tracking and fast mode option
      await service.processDocuments(documents, (progress) => {
        setRagProgress(progress);
      }, fastMode);
      
      setRagService(service);
      setRagReady(true);
      
      console.log('✅ RAG service ready for Q&A!');
    } catch (err) {
      console.error('❌ Error initializing RAG service:', err);
      let errorMessage = 'Failed to initialize Q&A system.';
      
      if (err.message.includes('API key')) {
        errorMessage = 'OpenAI API key not configured. Please check your .env file and restart the application.';
      } else if (err.message.includes('quota') || err.message.includes('billing')) {
        errorMessage = 'OpenAI API quota exceeded. Please check your billing and usage limits.';
      } else if (err.message.includes('network') || err.message.includes('fetch')) {
        errorMessage = 'Network error. Please check your internet connection and try again.';
      }
      
      setError(`${errorMessage} Details: ${err.message}`);
    } finally {
      setRagLoading(false);
      setRagProgress({ step: '', progress: 0, message: '' });
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) handleFileUpload(file);
  };

  const clearResults = () => {
    setDocs([]);
    setError(null);
    setFileName('');
    setProcessingTime(null);
    setRagService(null);
    setRagReady(false);
    setRagProgress({ step: '', progress: 0, message: '' });
    clearSavedDocuments();
    // Keep fast mode setting
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '20px', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      {/* API Key Button - Top Left */}
      <button
        onClick={() => setShowApiModal(true)}
        style={{
          position: 'fixed',
          top: '20px',
          left: '20px',
          padding: '12px 20px',
          backgroundColor: userApiKey ? '#4caf50' : '#ff9800',
          color: 'white',
          border: 'none',
          borderRadius: '8px',
          cursor: 'pointer',
          fontSize: '14px',
          fontWeight: '600',
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
          zIndex: 100,
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          transition: 'all 0.3s ease'
        }}
        onMouseOver={(e) => e.currentTarget.style.transform = 'scale(1.05)'}
        onMouseOut={(e) => e.currentTarget.style.transform = 'scale(1)'}
      >
        🔑 {userApiKey ? 'API Key Connected' : 'Add API Key'}
      </button>

      {/* API Key Modal */}
      <ApiKeyManager 
        onApiKeyChange={setUserApiKey} 
        showModal={showApiModal}
        setShowModal={setShowApiModal}
      />

      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: '30px' }}>
        <h1 style={{ color: '#1976d2', margin: '0 0 10px 0' }}>📄 PDF RAG System</h1>
        <p style={{ color: '#666', margin: '0', fontSize: '16px' }}>Extract text from PDF documents and ask questions using AI</p>
      </div>

      {/* Method Selection Card */}
      <div style={{ 
        backgroundColor: 'white',
        border: '1px solid #e0e0e0',
        borderRadius: '12px',
        padding: '24px',
        marginBottom: '20px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
      }}>
        <h3 style={{ margin: '0 0 16px 0', color: '#333' }}>⚙️ Loading Method</h3>
        <div style={{ display: 'grid', gap: '12px' }}>
          {Object.entries(LOADING_METHODS).map(([key, config]) => (
            <label key={key} style={{
              display: 'flex',
              alignItems: 'center',
              padding: '12px',
              border: '2px solid',
              borderColor: selectedMethod === key ? '#1976d2' : '#e0e0e0',
              borderRadius: '8px',
              cursor: 'pointer',
              backgroundColor: selectedMethod === key ? '#f3f8ff' : 'white',
              transition: 'all 0.2s'
            }}>
              <input
                type="radio"
                name="method"
                value={key}
                checked={selectedMethod === key}
                onChange={(e) => setSelectedMethod(e.target.value)}
                style={{ marginRight: '12px' }}
              />
              <div>
                <div style={{ fontWeight: '600', color: '#333' }}>{config.label}</div>
                <div style={{ fontSize: '14px', color: '#666', marginTop: '4px' }}>{config.description}</div>
              </div>
            </label>
          ))}
        </div>
      </div>

      {/* Fast Mode Toggle */}
      <div style={{ 
        backgroundColor: 'white',
        border: '1px solid #e0e0e0',
        borderRadius: '12px',
        padding: '20px',
        marginBottom: '20px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ margin: '0 0 8px 0', color: '#333' }}>⚡ Processing Speed</h3>
            <p style={{ margin: '0', color: '#666', fontSize: '14px' }}>
              {fastMode ? 'Fast Mode: Quick processing with smaller embeddings (recommended)' : 'Full Mode: Complete processing with high-quality embeddings'}
            </p>
          </div>
          <label style={{
            display: 'flex',
            alignItems: 'center',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: '500'
          }}>
            <input
              type="checkbox"
              checked={fastMode}
              onChange={(e) => setFastMode(e.target.checked)}
              style={{ marginRight: '8px' }}
            />
            ⚡ Fast Mode
          </label>
        </div>
        
        <div style={{
          marginTop: '12px',
          padding: '12px',
          backgroundColor: fastMode ? '#e8f5e8' : '#fff3e0',
          borderRadius: '6px',
          fontSize: '12px',
          color: '#666'
        }}>
          {fastMode ? (
            <>
              🚀 <strong>Fast Mode Benefits:</strong> 3-5x faster processing, lower costs, good for most documents
            </>
          ) : (
            <>
              🎯 <strong>Full Mode Benefits:</strong> Highest accuracy, better for complex documents, more detailed analysis
            </>
          )}
        </div>
      </div>

      {/* File Upload Card */}
      <div style={{ 
        backgroundColor: 'white',
        border: '1px solid #e0e0e0',
        borderRadius: '12px',
        padding: '24px',
        marginBottom: '20px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
      }}>
        <h3 style={{ margin: '0 0 16px 0', color: '#333' }}>📁 Upload PDF</h3>
        <div style={{
          border: '2px dashed #ccc',
          borderRadius: '8px',
          padding: '40px 20px',
          textAlign: 'center',
          backgroundColor: '#fafafa',
          transition: 'border-color 0.2s'
        }}>
          <input 
            ref={fileInputRef}
            type="file" 
            accept="application/pdf" 
            onChange={handleFileChange}
            disabled={loading}
            style={{ display: 'none' }}
            id="pdf-upload"
          />
          <label 
            htmlFor="pdf-upload" 
            style={{
              display: 'inline-block',
              padding: '12px 24px',
              backgroundColor: loading ? '#ccc' : '#1976d2',
              color: 'white',
              borderRadius: '6px',
              cursor: loading ? 'not-allowed' : 'pointer',
              fontWeight: '500',
              transition: 'background-color 0.2s'
            }}
          >
            {loading ? '🔄 Processing...' : '📤 Choose PDF File'}
          </label>
          <div style={{ marginTop: '12px', fontSize: '14px', color: '#666' }}>
            {fileName ? `Selected: ${fileName}` : 'No file selected'}
          </div>
        </div>
        
        {docs.length > 0 && (
          <button
            onClick={clearResults}
            style={{
              marginTop: '12px',
              padding: '8px 16px',
              backgroundColor: '#666',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '14px'
            }}
          >
            🗑️ Clear Results
          </button>
        )}
      </div>

      {/* Loading State */}
      {loading && (
        <div style={{ 
          backgroundColor: '#e3f2fd',
          border: '1px solid #2196f3',
          borderRadius: '12px',
          padding: '20px',
          marginBottom: '20px',
          textAlign: 'center'
        }}>
          <div style={{ fontSize: '18px', marginBottom: '8px' }}>🔄 Processing PDF...</div>
          <div style={{ color: '#666' }}>Using {LOADING_METHODS[selectedMethod].label}</div>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div style={{ 
          backgroundColor: '#ffebee',
          border: '1px solid #f44336',
          borderRadius: '12px',
          padding: '20px',
          marginBottom: '20px',
          color: '#d32f2f'
        }}>
          <div style={{ fontSize: '18px', marginBottom: '8px' }}>❌ Error</div>
          <div>{error}</div>
        </div>
      )}

      {/* Success Results */}
      {docs.length > 0 && (
        <div style={{ 
          backgroundColor: 'white',
          border: '1px solid #4caf50',
          borderRadius: '12px',
          padding: '24px',
          marginBottom: '20px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div>
              <h3 style={{ margin: 0, color: '#2e7d32' }}>✅ PDF Loaded Successfully</h3>
              <div style={{ fontSize: '14px', color: '#666', marginTop: '4px' }}>
                📄 {fileName}
                {localStorage.getItem('rag_documents') && (
                  <span style={{ 
                    marginLeft: '12px',
                    backgroundColor: '#e3f2fd',
                    color: '#1976d2',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    fontSize: '12px'
                  }}>
                    💾 Saved locally
                  </span>
                )}
              </div>
            </div>
            {processingTime && (
              <span style={{ 
                backgroundColor: '#e8f5e8',
                color: '#2e7d32',
                padding: '4px 8px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: '500'
              }}>
                {processingTime}ms
              </span>
            )}
          </div>
          
          {/* Stats Grid */}
          <div style={{ 
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '16px',
            marginBottom: '20px'
          }}>
            <div style={{ backgroundColor: '#f5f5f5', padding: '12px', borderRadius: '8px' }}>
              <div style={{ fontSize: '12px', color: '#666', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Documents</div>
              <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#333' }}>{docs.length}</div>
            </div>
            <div style={{ backgroundColor: '#f5f5f5', padding: '12px', borderRadius: '8px' }}>
              <div style={{ fontSize: '12px', color: '#666', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Loader Used</div>
              <div style={{ fontSize: '16px', fontWeight: '500', color: '#333' }}>{docs[0]?.metadata?.loader || 'Unknown'}</div>
            </div>
            {docs[0]?.metadata?.totalPages && (
              <div style={{ backgroundColor: '#f5f5f5', padding: '12px', borderRadius: '8px' }}>
                <div style={{ fontSize: '12px', color: '#666', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Pages</div>
                <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#333' }}>{docs[0].metadata.totalPages}</div>
              </div>
            )}
          </div>

          {/* Document Preview */}
          <div style={{ 
            border: '1px solid #e0e0e0',
            borderRadius: '8px',
            overflow: 'hidden'
          }}>
            <div style={{ 
              backgroundColor: '#f5f5f5',
              padding: '12px 16px',
              borderBottom: '1px solid #e0e0e0',
              fontWeight: '600',
              color: '#333'
            }}>
              📖 Content Preview
            </div>
            <div style={{ 
              padding: '16px',
              maxHeight: '300px',
              overflow: 'auto',
              backgroundColor: 'white'
            }}>
              <pre style={{ 
                fontFamily: 'system-ui, -apple-system, sans-serif',
                fontSize: '14px',
                lineHeight: '1.5',
                margin: 0,
                whiteSpace: 'pre-wrap',
                color: '#333'
              }}>
                {docs[0]?.pageContent?.slice(0, 1000)}{docs[0]?.pageContent?.length > 1000 ? '...' : ''}
              </pre>
            </div>
          </div>

          {/* Additional Documents */}
          {docs.length > 1 && (
            <details style={{ marginTop: '16px' }}>
              <summary style={{ 
                cursor: 'pointer',
                padding: '12px',
                backgroundColor: '#f5f5f5',
                border: '1px solid #e0e0e0',
                borderRadius: '8px',
                fontWeight: '600',
                color: '#333'
              }}>
                📋 View All {docs.length} Documents
              </summary>
              <div style={{ marginTop: '12px' }}>
                {docs.slice(1).map((doc, index) => (
                  <div key={index + 1} style={{ 
                    marginBottom: '12px',
                    border: '1px solid #e0e0e0',
                    borderRadius: '8px',
                    overflow: 'hidden'
                  }}>
                    <div style={{ 
                      backgroundColor: '#f8f9fa',
                      padding: '8px 12px',
                      borderBottom: '1px solid #e0e0e0',
                      fontSize: '14px',
                      fontWeight: '500'
                    }}>
                      Document {index + 2}
                    </div>
                    <div style={{ padding: '12px' }}>
                      <div style={{ 
                        maxHeight: '150px',
                        overflow: 'auto',
                        fontSize: '14px',
                        color: '#333',
                        lineHeight: '1.4'
                      }}>
                        {doc.pageContent.slice(0, 300)}...
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      {/* Q&A Chat Section */}
      {docs.length > 0 && (
        <div style={{ 
          backgroundColor: 'white',
          border: '1px solid #e0e0e0',
          borderRadius: '12px',
          padding: '24px',
          marginBottom: '20px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
        }}>
          <div style={{ marginBottom: '16px' }}>
            <h3 style={{ margin: '0 0 8px 0', color: '#333' }}>💬 AI Q&A Assistant</h3>
            <p style={{ margin: '0', color: '#666', fontSize: '14px' }}>
              Ask questions about your document and get AI-powered answers
              {!ragReady && ' (initializing...)'}
            </p>
          </div>
          
          {ragLoading && (
            <div style={{
              padding: '20px',
              backgroundColor: '#f0f8ff',
              border: '1px solid #b3d9ff',
              borderRadius: '8px',
              marginBottom: '16px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', marginBottom: '12px' }}>
                <div style={{
                  width: '20px',
                  height: '20px',
                  border: '2px solid #e0e0e0',
                  borderTop: '2px solid #1976d2',
                  borderRadius: '50%',
                  animation: 'spin 1s linear infinite',
                  marginRight: '10px'
                }} />
                <div>
                  <div style={{ fontWeight: '600', color: '#1976d2' }}>
                    🚀 Setting up AI Assistant...
                  </div>
                  <div style={{ fontSize: '14px', color: '#666', marginTop: '4px' }}>
                    {ragProgress.message || 'Preparing Q&A system...'}
                  </div>
                </div>
              </div>
              
              {/* Progress Bar */}
              <div style={{
                width: '100%',
                height: '8px',
                backgroundColor: '#e0e0e0',
                borderRadius: '4px',
                overflow: 'hidden'
              }}>
                <div style={{
                  width: `${ragProgress.progress || 0}%`,
                  height: '100%',
                  backgroundColor: '#1976d2',
                  transition: 'width 0.3s ease',
                  borderRadius: '4px'
                }} />
              </div>
              
              <div style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center',
                marginTop: '8px',
                fontSize: '12px',
                color: '#666'
              }}>
                <span>{ragProgress.step ? `Step: ${ragProgress.step}` : 'Initializing...'}</span>
                <span>{Math.round(ragProgress.progress || 0)}%</span>
              </div>
              
              <div style={{ 
                marginTop: '12px',
                padding: '8px',
                backgroundColor: 'rgba(25, 118, 210, 0.1)',
                borderRadius: '4px',
                fontSize: '12px',
                color: '#1976d2'
              }}>
                💡 <strong>Speed Tips:</strong> {fastMode ? 'Fast mode reduces processing time by 70%!' : 'Full mode provides highest accuracy.'} 
                Large files may take {fastMode ? '30-60 seconds' : '1-3 minutes'} to process.
              </div>
            </div>
          )}
          
          <QAChat 
            ragService={ragService}
            isReady={ragReady}
            onError={(error) => setError(error.message)}
          />
        </div>
      )}

      {/* Usage Instructions */}
      {!docs.length && !loading && !error && (
        <div style={{ 
          backgroundColor: 'white',
          border: '1px solid #e0e0e0',
          borderRadius: '12px',
          padding: '24px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
        }}>
          <h3 style={{ margin: '0 0 16px 0', color: '#333' }}>📚 How to Use</h3>
          <div style={{ color: '#666', lineHeight: '1.6' }}>
            <ol style={{ paddingLeft: '20px' }}>
              <li>Choose a PDF loading method that suits your needs</li>
              <li>Click "Choose PDF File" to select your document</li>
              <li>Wait for the text extraction to complete</li>
              <li>Review the extracted content and use it in your RAG pipeline</li>
            </ol>
            
            <div style={{ marginTop: '20px' }}>
              <h4 style={{ margin: '0 0 12px 0', color: '#333' }}>💡 Integration Example</h4>
              <div style={{ 
                backgroundColor: '#f5f5f5',
                padding: '16px',
                borderRadius: '8px',
                fontFamily: 'Monaco, Consolas, monospace',
                fontSize: '13px',
                color: '#333',
                overflow: 'auto'
              }}>
{`// Use the extracted documents in your RAG pipeline
const documents = /* documents from this component */;

// Example: Create embeddings and vector store
const vectorStore = await MemoryVectorStore.fromDocuments(
  documents, 
  new OpenAIEmbeddings()
);

// Example: Set up retrieval chain
const retriever = vectorStore.asRetriever();
const chain = RetrievalQAChain.fromLLM(llm, retriever);`}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Add CSS animation for loading spinner
const style = document.createElement('style');
style.textContent = `
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
`;
if (!document.head.querySelector('style[data-spinner]')) {
  style.setAttribute('data-spinner', 'true');
  document.head.appendChild(style);
}