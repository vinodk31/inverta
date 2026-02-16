-- Migration: 004_ai_chatbot.sql
-- Description: Add AI chatbot with conversation history and context awareness
-- Date: 2024-02-06

BEGIN;

-- ============================================
-- AI CHATBOT TABLES
-- ============================================

-- Chatbot conversations
CREATE TABLE chatbot_conversations (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255),
    context JSONB, -- Store user context (role, permissions, current page)
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Chatbot messages
CREATE TABLE chatbot_messages (
    id SERIAL PRIMARY KEY,
    conversation_id INTEGER REFERENCES chatbot_conversations(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    metadata JSONB, -- Store query results, data references, etc.
    tokens_used INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Chatbot knowledge base (for RAG - Retrieval Augmented Generation)
CREATE TABLE chatbot_knowledge (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    category VARCHAR(100), -- 'client', 'invoice', 'transaction', 'report', etc.
    entity_type VARCHAR(50),
    entity_id INTEGER,
    content TEXT NOT NULL,
    embedding VECTOR(1536), -- For semantic search (requires pgvector extension)
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Chatbot query cache (to avoid redundant DB queries)
CREATE TABLE chatbot_query_cache (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    query_hash VARCHAR(64) NOT NULL,
    query_text TEXT NOT NULL,
    result JSONB NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- INDEXES
-- ============================================

CREATE INDEX idx_chatbot_conversations_user_id ON chatbot_conversations(user_id);
CREATE INDEX idx_chatbot_conversations_active ON chatbot_conversations(is_active);
CREATE INDEX idx_chatbot_messages_conversation_id ON chatbot_messages(conversation_id);
CREATE INDEX idx_chatbot_messages_created_at ON chatbot_messages(created_at);
CREATE INDEX idx_chatbot_knowledge_user_id ON chatbot_knowledge(user_id);
CREATE INDEX idx_chatbot_knowledge_category ON chatbot_knowledge(category);
CREATE INDEX idx_chatbot_knowledge_entity ON chatbot_knowledge(entity_type, entity_id);
CREATE INDEX idx_chatbot_query_cache_hash ON chatbot_query_cache(query_hash);
CREATE INDEX idx_chatbot_query_cache_expires ON chatbot_query_cache(expires_at);

-- ============================================
-- TRIGGERS
-- ============================================

CREATE TRIGGER update_chatbot_conversations_updated_at BEFORE UPDATE ON chatbot_conversations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_chatbot_knowledge_updated_at BEFORE UPDATE ON chatbot_knowledge
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMIT;
