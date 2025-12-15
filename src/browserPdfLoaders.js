import * as pdfjsLib from 'pdfjs-dist';

// Configure PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

/**
 * Main PDF loader using browser-native PDF.js
 * Fully compatible with browser environments
 */
export class BrowserPdfLoader {
  constructor(options = {}) {
    this.chunkSize = options.chunkSize || 1000;
    this.chunkOverlap = options.chunkOverlap || 200;
    this.splitPages = options.splitPages !== false; // default true
  }

  async loadFromFile(file) {
    try {
      console.log('📄 Loading PDF with browser-native loader...');
      
      const arrayBuffer = await file.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument(arrayBuffer);
      const pdf = await loadingTask.promise;
      
      if (this.splitPages) {
        return await this.extractPageByPage(pdf, file.name);
      } else {
        return await this.extractAndChunk(pdf, file.name);
      }
    } catch (error) {
      console.error('❌ Browser PDF loader error:', error);
      throw new Error(`Failed to load PDF: ${error.message}`);
    }
  }

  async extractPageByPage(pdf, fileName) {
    const documents = [];
    
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      
      const pageText = textContent.items
        .map(item => item.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      
      if (pageText.length > 0) {
        documents.push({
          pageContent: pageText,
          metadata: {
            source: fileName,
            page: pageNum,
            totalPages: pdf.numPages,
            loader: 'browser-pdfjs-pages'
          }
        });
      }
    }
    
    console.log(`✅ Extracted ${documents.length} pages`);
    return documents;
  }

  async extractAndChunk(pdf, fileName) {
    // Extract all text first
    let fullText = '';
    
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map(item => item.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      fullText += (fullText ? '\n\n' : '') + pageText;
    }
    
    // Create semantic chunks
    const chunks = this.createSmartChunks(fullText);
    
    const documents = chunks.map((chunk, index) => ({
      pageContent: chunk,
      metadata: {
        source: fileName,
        chunk: index,
        totalPages: pdf.numPages,
        loader: 'browser-pdfjs-chunks'
      }
    }));
    
    console.log(`✅ Created ${documents.length} chunks`);
    return documents;
  }

  createSmartChunks(text) {
    // Split by sentences for better semantic chunks
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
    const chunks = [];
    let currentChunk = '';
    
    for (const sentence of sentences) {
      const trimmedSentence = sentence.trim();
      if (!trimmedSentence) continue;
      
      // Check if adding this sentence would exceed chunk size
      if ((currentChunk + '. ' + trimmedSentence).length > this.chunkSize && currentChunk.length > 0) {
        chunks.push(currentChunk.trim());
        
        // Start new chunk with overlap
        const words = currentChunk.split(' ');
        const overlapWords = words.slice(-Math.floor(this.chunkOverlap / 10));
        currentChunk = overlapWords.join(' ') + '. ' + trimmedSentence;
      } else {
        currentChunk += (currentChunk ? '. ' : '') + trimmedSentence;
      }
    }
    
    // Add final chunk
    if (currentChunk.trim().length > 0) {
      chunks.push(currentChunk.trim());
    }
    
    return chunks;
  }
}

/**
 * Multi-method loader with automatic fallback
 */
export class BrowserMultiMethodLoader {
  constructor(options = {}) {
    this.options = options;
  }

  async loadFromFile(file) {
    const methods = [
      { name: 'Page-by-page', loader: new BrowserPdfLoader({ ...this.options, splitPages: true }) },
      { name: 'Smart chunking', loader: new BrowserPdfLoader({ ...this.options, splitPages: false }) }
    ];
    
    for (const method of methods) {
      try {
        console.log(`🔄 Trying ${method.name}...`);
        const result = await method.loader.loadFromFile(file);
        console.log(`✅ Success with ${method.name}`);
        return result;
      } catch (error) {
        console.warn(`❌ ${method.name} failed:`, error.message);
      }
    }
    
    throw new Error('All PDF loading methods failed');
  }
}

/**
 * LangChain-compatible document loader interface
 */
export class BrowserPdfDocumentLoader {
  constructor(file, options = {}) {
    this.file = file;
    this.loader = new BrowserMultiMethodLoader(options);
  }

  async load() {
    return await this.loader.loadFromFile(this.file);
  }

  async loadAndSplit(textSplitter = null) {
    const docs = await this.load();
    
    if (textSplitter) {
      const splitDocs = [];
      for (const doc of docs) {
        const splits = await textSplitter.splitText(doc.pageContent);
        splits.forEach((split, index) => {
          splitDocs.push({
            pageContent: split,
            metadata: {
              ...doc.metadata,
              splitIndex: index
            }
          });
        });
      }
      return splitDocs;
    }
    
    return docs;
  }
}

/**
 * Utility function to create a LangChain-compatible loader
 */
export function createBrowserPdfLoader(file, options = {}) {
  return new BrowserPdfDocumentLoader(file, options);
}

// Export default for easy import
export default {
  BrowserPdfLoader,
  BrowserMultiMethodLoader,
  BrowserPdfDocumentLoader,
  createBrowserPdfLoader
};