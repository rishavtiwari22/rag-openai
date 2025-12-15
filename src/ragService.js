import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";
import { MemoryVectorStore } from "langchain/vectorstores/memory";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import { RetrievalQAChain } from "langchain/chains";
import { PromptTemplate } from "@langchain/core/prompts";

/**
 * RAG Service with ChatGPT Embeddings and Q&A functionality
 * Handles document processing, vector storage, and question answering
 */
export class RAGService {
  constructor(apiKey, options = {}) {
    if (!apiKey) {
      throw new Error('OpenAI API key is required');
    }

    // Initialize ChatGPT model
    this.llm = new ChatOpenAI({
      modelName: options.chatModel || "gpt-4o-mini",
      temperature: options.temperature || 0.1,
      apiKey: apiKey,
      maxTokens: options.maxTokens || 1000,
      configuration: {
        dangerouslyAllowBrowser: true
      },
    });

    // Initialize OpenAI Embeddings with optimized settings for speed
    this.embeddings = new OpenAIEmbeddings({
      modelName: options.embeddingModel || "text-embedding-3-small", // Faster model
      apiKey: apiKey,
      batchSize: 100, // Process more embeddings per request
      stripNewLines: true, // Reduce token count
      timeout: 30000, // 30 second timeout
      configuration: {
        dangerouslyAllowBrowser: true
      },
    });

    // Text splitter optimized for better retrieval
    this.textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: options.chunkSize || 1000, // Larger chunks for better context
      chunkOverlap: options.chunkOverlap || 200, // More overlap for continuity
      separators: options.separators || ["\n\n", "\n", ". ", "! ", "? ", ", ", " "],
    });

    // Vector store and QA chain
    this.vectorStore = null;
    this.qaChain = null;
    this.documents = [];
    this.isReady = false;
  }

  /**
   * Process documents with optional fast mode
   */
  async processDocuments(documents, onProgress = null, fastMode = false) {
    try {
      console.log(`🔄 Processing ${documents.length} documents${fastMode ? ' (fast mode)' : ''}...`);
      
      if (!documents || documents.length === 0) {
        throw new Error('No documents provided');
      }

      // Store original documents
      this.documents = documents;
      
      // Fast mode: Skip some processing for immediate results
      if (fastMode) {
        onProgress?.({ step: 'fast_init', progress: 50, message: 'Quick setup for immediate Q&A...' });
        
        // Use better chunk settings even in fast mode
        const fastSplitter = new RecursiveCharacterTextSplitter({
          chunkSize: 1000,
          chunkOverlap: 200,
          separators: ["\n\n", "\n", ". ", "! ", "? ", ", ", " "]
        });
        
        // Process ALL documents, not just first 5
        const splitDocs = await fastSplitter.splitDocuments(documents);
        onProgress?.({ step: 'fast_embedding', progress: 75, message: 'Creating fast embeddings...' });
        
        this.vectorStore = await MemoryVectorStore.fromDocuments(
          splitDocs,
          this.embeddings
        );
      } else {
        // Report progress
        onProgress?.({ step: 'splitting', progress: 10, message: 'Splitting documents into chunks...' });

        // Split documents into smaller chunks for better retrieval
        const splitDocs = await this.splitDocumentsWithProgress(documents, onProgress);
        console.log(`✂️ Split into ${splitDocs.length} chunks`);
        
        onProgress?.({ step: 'embedding', progress: 50, message: 'Creating embeddings (optimized for speed)...' });

        // Add a small delay to prevent UI freezing
        await new Promise(resolve => setTimeout(resolve, 50));

        // Create vector store with embeddings in parallel batches
        this.vectorStore = await this.createVectorStoreWithProgress(splitDocs, onProgress);
        console.log(`🎯 Created vector store with ${splitDocs.length} embeddings`);
      }

      onProgress?.({ step: 'qa_chain', progress: 90, message: 'Setting up Q&A system...' });

      // Create QA chain with custom prompt
      this.qaChain = RetrievalQAChain.fromLLM(
        this.llm,
        this.vectorStore.asRetriever({
          k: 6, // Retrieve more chunks for better context
          searchType: "similarity",
        }),
        {
          prompt: this.createQAPrompt(),
          returnSourceDocuments: true,
        }
      );

      this.isReady = true;
      onProgress?.({ step: 'complete', progress: 100, message: 'RAG service ready!' });
      console.log('✅ RAG service ready for questions!');

      return {
        success: true,
        documentsProcessed: documents.length,
        chunksCreated: fastMode ? 'Fast mode - limited chunks' : 'Full processing',
        message: `Documents processed successfully${fastMode ? ' (fast mode)' : ''}`
      };

    } catch (error) {
      console.error('❌ Error processing documents:', error);
      throw new Error(`Failed to process documents: ${error.message}`);
    }
  }

  /**
   * Split documents with progress tracking
   */
  async splitDocumentsWithProgress(documents, onProgress) {
    const splitDocs = [];
    
    for (let i = 0; i < documents.length; i++) {
      const doc = documents[i];
      
      // Update progress
      const progress = 10 + (i / documents.length) * 30; // 10-40% range
      onProgress?.({ 
        step: 'splitting', 
        progress, 
        message: `Splitting document ${i + 1}/${documents.length}...` 
      });
      
      // Split this document
      const splits = await this.textSplitter.splitDocuments([doc]);
      splitDocs.push(...splits);
      
      // Small delay to prevent blocking
      if (i % 5 === 0) {
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    }
    
    return splitDocs;
  }

  /**
   * Create vector store with optimized parallel processing
   */
  async createVectorStoreWithProgress(splitDocs, onProgress) {
    // Larger batches for much faster processing
    const batchSize = 20; // Increased batch size
    const batches = [];
    
    // Split into batches
    for (let i = 0; i < splitDocs.length; i += batchSize) {
      batches.push(splitDocs.slice(i, i + batchSize));
    }
    
    let vectorStore = null;
    
    // Process multiple batches in parallel for speed
    const maxConcurrent = 3; // Process 3 batches simultaneously
    
    for (let i = 0; i < batches.length; i += maxConcurrent) {
      const currentBatches = batches.slice(i, i + maxConcurrent);
      const progress = 50 + ((i / batches.length) * 35); // 50-85% range
      
      onProgress?.({
        step: 'embedding',
        progress,
        message: `Fast embedding creation: batch ${i + 1}-${Math.min(i + maxConcurrent, batches.length)}/${batches.length}...`
      });
      
      try {
        // Process multiple batches in parallel
        const batchPromises = currentBatches.map(async (batch, batchIndex) => {
          const actualIndex = i + batchIndex;
          
          if (actualIndex === 0) {
            // Create initial vector store
            return await MemoryVectorStore.fromDocuments(
              batch,
              this.embeddings
            );
          } else {
            // Return documents for later addition
            return { documents: batch, isAdditional: true };
          }
        });
        
        const results = await Promise.all(batchPromises);
        
        // Handle results
        for (const result of results) {
          if (result.isAdditional) {
            if (vectorStore) {
              await vectorStore.addDocuments(result.documents);
            }
          } else {
            vectorStore = result;
          }
        }
        
        // Minimal delay to keep UI responsive
        await new Promise(resolve => setTimeout(resolve, 50));
        
      } catch (error) {
        console.error(`Error processing parallel batches starting at ${i + 1}:`, error);
        throw new Error(`Failed to create embeddings: ${error.message}`);
      }
    }
    
    return vectorStore;
  }

  /**
   * Create custom prompt template for Q&A
   */
  createQAPrompt() {
    return PromptTemplate.fromTemplate(`You are a knowledgeable AI assistant helping users understand documents. Answer questions based on the provided context.

Context from documents:
{context}

Question: {question}

Instructions:
- Answer the question using information from the context above
- Be thorough and specific in your answers
- If the exact answer isn't in the context, provide relevant information that's available
- If you truly cannot answer from the context, explain what information would be needed
- Use natural language and be conversational
- Break down complex information into clear explanations

Answer:`);
  }

  /**
   * Ask a question and get AI-powered answer
   */
  async askQuestion(question) {
    if (!this.isReady) {
      throw new Error('RAG service not ready. Please process documents first.');
    }

    if (!question || question.trim().length === 0) {
      throw new Error('Question cannot be empty');
    }

    try {
      console.log(`🤔 Processing question: "${question}"`);
      
      const startTime = Date.now();
      
      // Get answer from QA chain
      const response = await this.qaChain.call({
        query: question,
      });

      const endTime = Date.now();
      const processingTime = endTime - startTime;

      // Format source documents
      const sources = response.sourceDocuments?.map((doc, index) => ({
        id: index + 1,
        content: doc.pageContent,
        metadata: doc.metadata,
        preview: doc.pageContent.substring(0, 200) + '...'
      })) || [];

      console.log(`✅ Answer generated in ${processingTime}ms`);

      return {
        success: true,
        question: question,
        answer: response.text,
        sources: sources,
        processingTime: processingTime,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      console.error('❌ Error answering question:', error);
      throw new Error(`Failed to answer question: ${error.message}`);
    }
  }

  /**
   * Search for similar documents/chunks
   */
  async searchSimilar(query, k = 4) {
    if (!this.vectorStore) {
      throw new Error('Vector store not initialized');
    }

    try {
      const results = await this.vectorStore.similaritySearch(query, k);
      
      return {
        success: true,
        query: query,
        results: results.map((doc, index) => ({
          id: index + 1,
          content: doc.pageContent,
          metadata: doc.metadata,
          relevanceScore: doc.score || 'N/A'
        }))
      };
    } catch (error) {
      console.error('❌ Error searching similar documents:', error);
      throw new Error(`Search failed: ${error.message}`);
    }
  }

  /**
   * Get conversation history and stats
   */
  getStats() {
    return {
      isReady: this.isReady,
      documentsCount: this.documents.length,
      vectorStoreSize: this.vectorStore ? 'Ready' : 'Not initialized',
      chatModel: this.llm.modelName,
      embeddingModel: this.embeddings.modelName,
    };
  }

  /**
   * Clear all data and reset service
   */
  reset() {
    this.vectorStore = null;
    this.qaChain = null;
    this.documents = [];
    this.isReady = false;
    console.log('🧹 RAG service reset');
  }

  /**
   * Generate a summary of all documents
   */
  async generateSummary() {
    if (!this.isReady) {
      throw new Error('RAG service not ready');
    }

    try {
      const summaryQuestion = "Please provide a comprehensive summary of all the documents, including the main topics, key points, and important information.";
      return await this.askQuestion(summaryQuestion);
    } catch (error) {
      console.error('❌ Error generating summary:', error);
      throw new Error(`Failed to generate summary: ${error.message}`);
    }
  }

  /**
   * Suggest questions based on document content
   */
  async suggestQuestions() {
    if (!this.isReady) {
      return [];
    }

    try {
      const suggestionQuestion = "Based on the content of these documents, suggest 5 good questions that someone might want to ask. Just list the questions, one per line.";
      const response = await this.askQuestion(suggestionQuestion);
      
      if (response.success) {
        // Parse questions from response
        const questions = response.answer
          .split('\n')
          .filter(line => line.trim().length > 0)
          .map(line => line.replace(/^\d+\.?\s*/, '').trim())
          .filter(q => q.length > 0 && q.includes('?'))
          .slice(0, 5);
        
        return questions;
      }
      
      return [];
    } catch (error) {
      console.error('❌ Error suggesting questions:', error);
      return [];
    }
  }
}

/**
 * Utility function to create RAG service
 */
export function createRAGService(options = {}) {
  const apiKey = options.apiKey;
  
  if (!apiKey) {
    throw new Error(
      'OpenAI API key is required. Please provide your API key.'
    );
  }

  return new RAGService(apiKey, {
    chatModel: "gpt-4o-mini",
    embeddingModel: "text-embedding-3-small", // Faster, smaller model
    temperature: 0.1,
    chunkSize: 1000,     // Larger chunks for better context
    chunkOverlap: 200,   // More overlap for continuity
    maxTokens: 1000,
    ...options
  });
}

// Export default
export default RAGService;