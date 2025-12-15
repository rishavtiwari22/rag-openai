# 📄 PDF RAG System with Q&A

A modern, client-side RAG (Retrieval-Augmented Generation) system that lets you upload PDFs and ask questions using AI. All processing happens in your browser with your own OpenAI API key.

## ✨ Features

- 🚀 **Client-Side Processing** - Everything runs in your browser
- 🔒 **Secure** - Your API key stays in browser localStorage (never sent to any server except OpenAI)
- 💬 **AI-Powered Q&A** - Ask questions about your PDFs using GPT-4
- ⚡ **Fast Mode** - Quick processing for immediate results
- 📊 **Smart Chunking** - Intelligent text splitting with overlaps for better context
- 🎯 **Relevant Results** - Vector similarity search finds the most relevant information
- 💾 **Document Persistence** - Documents saved locally, auto-restored on reload
- 🔐 **Persistent API Key** - Enter your key once, it's saved in browser

## 🚀 Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Start Development Server
```bash
npm run dev
```

### 3. Open in Browser
Navigate to `http://localhost:5173`

### 4. Enter Your API Key
- On first visit, you'll see a modal asking for your OpenAI API key
- Get your key from: https://platform.openai.com/api-keys
- The key is stored securely in your browser's localStorage

### 5. Upload a PDF & Ask Questions!
- Choose a PDF file
- Wait for processing to complete
- Start asking questions about your document

## 🔑 API Key Management

### First Time Setup
When you first open the app, you'll see a modal prompting you to enter your OpenAI API key.

### Managing Your Key
- **View Status**: Green "✅ API Key Connected" badge shows when key is set
- **Edit Key**: Click the "🔑 API Key" button in top-left corner
- **Clear Key**: Use the "🗑️ Clear" button in the modal

### Security
- ✅ Key stored only in browser localStorage
- ✅ Never sent to any server except OpenAI's API
- ✅ Not accessible by other websites
- ⚠️ In private/incognito mode, cleared when browser closes

## 💾 Document Persistence

### How It Works
Documents are automatically saved to your browser's localStorage:
- **Auto-Save**: When you upload a PDF, it's saved locally
- **Auto-Restore**: On page reload, documents are restored automatically
- **Smart Replace**: New uploads replace old documents
- **Manual Clear**: Click "🗑️ Clear Results" to remove

### Storage Details
- **Max size**: 5MB per document
- **Location**: Browser localStorage (your device only)
- **Privacy**: Stays on your device, never sent anywhere except OpenAI
- **Persistence**: Until you clear it or browser data is cleared

### Benefits
- ✅ No need to re-upload on page reload
- ✅ Instant restore of previous session
- ✅ Works offline (after initial processing)
- ✅ Multiple browser tabs share same documents

See [DOCUMENT_PERSISTENCE.md](DOCUMENT_PERSISTENCE.md) for detailed information.

## 📖 How It Works

### Document Processing
1. **PDF Upload** → Text extracted from all pages using pdf.js
2. **Smart Chunking** → Text split into 1000-char chunks with 200-char overlap
3. **Embeddings** → Each chunk converted to vector embeddings via OpenAI
4. **Vector Store** → Stored in memory for instant similarity search

### Question Answering
1. **Question** → User asks a question
2. **Search** → System finds top 6 most relevant chunks
3. **Context** → Chunks combined and sent to GPT-4
4. **Answer** → AI generates answer based on context
5. **Sources** → Shows which chunks were used

## ⚙️ Configuration

### PDF Loading Methods
- **🚀 Auto (Recommended)** - Automatically picks best method
- **📄 Page by Page** - Fastest, extracts per page
- **✂️ Smart Chunks** - Balanced speed and quality
- **🔗 LangChain Compatible** - Standard interface

### Processing Modes
- **⚡ Fast Mode** - Enabled by default, quick processing
- **🔄 Full Mode** - Slower but more thorough

### Advanced Settings (in code)
```javascript
// In ragService.js createRAGService()
{
  chatModel: "gpt-4o-mini",        // AI model for answers
  embeddingModel: "text-embedding-3-small", // Embedding model
  temperature: 0.1,                // 0=deterministic, 1=creative
  chunkSize: 1000,                 // Characters per chunk
  chunkOverlap: 200,               // Overlap between chunks
  maxTokens: 1000,                 // Max response length
}
```

## 📦 Tech Stack

- **Frontend**: React 19 + Vite
- **PDF Processing**: pdf.js (Mozilla)
- **AI**: LangChain + OpenAI (GPT-4-mini)
- **Embeddings**: OpenAI text-embedding-3-small
- **Vector Store**: LangChain MemoryVectorStore
- **Styling**: CSS-in-JS + custom CSS

## 🎯 Best Practices

### For Best Results
- ✅ **Be specific** in your questions
- ✅ **Use document terminology** - match the PDF's language
- ✅ **Check sources** - click on "X sources" to see retrieved chunks
- ✅ **Try rephrasing** if first attempt doesn't work
- ✅ **Enable Fast Mode** for quicker results

### File Size Limits
- ⚠️ Large PDFs (>20MB) may slow down the browser
- 💡 Recommended: Under 10MB for best performance
- 🚀 Fast mode helps with large documents

### Question Tips
- ❌ Avoid: "Tell me about this document"
- ✅ Better: "What are the main findings about X?"
- ❌ Avoid: "Everything about Y"
- ✅ Better: "How does Y work in this context?"

## 💰 Cost Estimate

Using OpenAI API:
- **Embeddings**: ~$0.00002 per 1K tokens
- **Chat (GPT-4-mini)**: ~$0.00015 per 1K tokens
- **Typical cost per PDF**: $0.01 - $0.05
- **Per question**: ~$0.001 - $0.005

## 🐛 Troubleshooting

### "Cannot find this information"
1. Check if info is actually in the document
2. Click "sources" to see what was retrieved
3. Rephrase your question to match document language
4. Try asking about related topics first

### Slow Performance
1. Enable "⚡ Fast Mode"
2. Use smaller PDFs (< 100 pages)
3. Clear browser cache and reload
4. Check network tab for API delays

### API Key Errors
1. Verify key starts with "sk-"
2. Check OpenAI account has credits
3. Ensure key has correct permissions
4. Try re-entering the key

### Browser Crashes
1. Reduce PDF size (< 10MB)
2. Close other tabs to free memory
3. Use Chrome/Edge for best performance
4. Enable Fast Mode for large documents

## 📁 Project Structure

```
rag/
├── src/
│   ├── main.jsx              # App entry point
│   ├── Rag.jsx               # Main component with PDF upload & UI
│   ├── ragService.js         # RAG logic, embeddings, Q&A
│   ├── QAChat.jsx            # Chat interface for Q&A
│   ├── ApiKeyManager.jsx     # API key management modal
│   ├── browserPdfLoaders.js  # PDF parsing utilities
│   ├── ApiKeyManager.css     # Modal styling
│   └── index.css             # Global styles
├── public/                   # Static assets
├── index.html                # HTML entry point
├── vite.config.js            # Vite configuration
├── package.json              # Dependencies
└── README.md                 # This file
```

## 🔧 Development

### Build for Production
```bash
npm run build
```

### Preview Production Build
```bash
npm run preview
```

### Lint Code
```bash
npm run lint
```

## 🚀 Deployment

Since this is a client-side only app, you can deploy to:
- **Vercel**: `vercel deploy`
- **Netlify**: Drag & drop `dist/` folder
- **GitHub Pages**: Push `dist/` to gh-pages branch
- **Any static host**: Upload `dist/` folder

No backend server needed!

## 📝 Notes

- **API Key Storage**: Stored in browser localStorage, not encrypted
- **Memory Usage**: Large PDFs use significant browser memory
- **Browser Compatibility**: Best on Chrome/Edge, works on Firefox/Safari
- **Mobile**: Works but may be slow for large PDFs
- **Privacy**: No data sent to any server except OpenAI

## 📚 Additional Documentation

- `RAG_IMPROVEMENTS.md` - Details on RAG quality improvements

## 🤝 Contributing

Feel free to submit issues and enhancement requests!

## 📄 License

MIT License - feel free to use this in your projects!

---

**Made with ❤️ using React, LangChain, and OpenAI**+ Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
