import React, { useState, useEffect, useRef } from 'react';
import { MessageCircle, Send, X, Minimize2, Maximize2, Trash2, RefreshCw } from 'lucide-react';
import { InvertaIcon } from './inverta-logo';

const AIChatbot = ({ user, onClose }) => {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState(null);
  const [isMinimized, setIsMinimized] = useState(false);
  const messagesEndRef = useRef(null);

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Initialize conversation
  useEffect(() => {
    initializeConversation();
  }, []);

  const initializeConversation = async () => {
    try {
      const response = await fetch('/api/chatbot/conversation', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          context: {
            role: user.isAdmin ? 'admin' : user.role,
            permissions: user.permissions,
            currentPage: window.location.pathname
          }
        })
      });

      const data = await response.json();
      if (data.success) {
        setConversationId(data.data.conversationId);
        
        // Add welcome message
        setMessages([{
          role: 'assistant',
          content: `Hi ${user.merchantName}! I'm your AI accounting assistant. I have access to your financial data and can help you with:

• Analyzing transactions and expenses
• Generating financial reports
• Tax calculations and deductions
• Inventory queries
• Invoice and bill management
• Business insights and recommendations

What would you like to know?`,
          timestamp: new Date()
        }]);
      }
    } catch (error) {
      console.error('Failed to initialize conversation:', error);
    }
  };

  const handleSend = async () => {
    if (!input.trim() || loading) return;

    const userMessage = {
      role: 'user',
      content: input,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setLoading(true);

    try {
      const response = await fetch('/api/chatbot/message', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          conversationId,
          message: input,
          context: {
            currentPage: window.location.pathname,
            recentActivity: getRecentActivity()
          }
        })
      });

      const data = await response.json();
      
      if (data.success) {
        const assistantMessage = {
          role: 'assistant',
          content: data.data.response,
          metadata: data.data.metadata,
          timestamp: new Date()
        };
        
        setMessages(prev => [...prev, assistantMessage]);
      } else {
        throw new Error(data.error || 'Failed to get response');
      }
    } catch (error) {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: 'I apologize, but I encountered an error processing your request. Please try again.',
        timestamp: new Date(),
        error: true
      }]);
    } finally {
      setLoading(false);
    }
  };

  const getRecentActivity = () => {
    // Get recent user activity context
    return {
      page: window.location.pathname,
      timestamp: new Date().toISOString()
    };
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const clearConversation = async () => {
    if (!confirm('Clear conversation history?')) return;

    setMessages([]);
    await initializeConversation();
  };

  const quickQuestions = [
    "What were my total expenses last month?",
    "Show me my top 5 clients by revenue",
    "What are my outstanding invoices?",
    "Calculate my quarterly tax estimate",
    "What's my current profit margin?"
  ];

  if (isMinimized) {
    return (
      <div className="fixed bottom-4 right-4 z-50">
        <button
          onClick={() => setIsMinimized(false)}
          className="bg-blue-600 text-white rounded-full p-4 shadow-lg hover:bg-blue-700 transition flex items-center gap-2"
        >
          <MessageCircle size={24} />
          <span className="font-medium">AI Assistant</span>
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 w-96 h-[600px] bg-white rounded-2xl shadow-2xl flex flex-col z-50 border border-gray-200">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white p-4 rounded-t-2xl flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center">
            <InvertaIcon size={24} />
          </div>
          <div>
            <h3 className="font-semibold">Inverta AI Assistant</h3>
            <p className="text-xs text-blue-100">Powered by Claude</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={clearConversation}
            className="p-1.5 hover:bg-white/20 rounded-lg transition"
            title="Clear conversation"
          >
            <Trash2 size={18} />
          </button>
          <button
            onClick={() => setIsMinimized(true)}
            className="p-1.5 hover:bg-white/20 rounded-lg transition"
            title="Minimize"
          >
            <Minimize2 size={18} />
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 hover:bg-white/20 rounded-lg transition"
              title="Close"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 && (
          <div className="text-center py-12">
            <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <MessageCircle size={32} className="text-blue-600" />
            </div>
            <p className="text-gray-600 mb-4">Start a conversation with your AI assistant</p>
            <div className="space-y-2">
              <p className="text-sm font-medium text-gray-700">Try asking:</p>
              {quickQuestions.slice(0, 3).map((q, i) => (
                <button
                  key={i}
                  onClick={() => setInput(q)}
                  className="block w-full text-left text-sm text-blue-600 hover:text-blue-700 hover:bg-blue-50 p-2 rounded-lg transition"
                >
                  "{q}"
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message, index) => (
          <div
            key={index}
            className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                message.role === 'user'
                  ? 'bg-blue-600 text-white'
                  : message.error
                  ? 'bg-red-50 text-red-800 border border-red-200'
                  : 'bg-gray-100 text-gray-800'
              }`}
            >
              <p className="text-sm whitespace-pre-wrap">{message.content}</p>
              
              {/* Show data visualization if available */}
              {message.metadata?.data && (
                <div className="mt-3 p-3 bg-white/50 rounded-lg">
                  <pre className="text-xs overflow-x-auto">
                    {JSON.stringify(message.metadata.data, null, 2)}
                  </pre>
                </div>
              )}
              
              <p className="text-xs opacity-70 mt-2">
                {new Date(message.timestamp).toLocaleTimeString()}
              </p>
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-gray-100 rounded-2xl px-4 py-3">
              <div className="flex gap-2">
                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></div>
                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></div>
                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick Questions (when no messages) */}
      {messages.length === 1 && (
        <div className="px-4 py-2 border-t border-gray-200 bg-gray-50">
          <p className="text-xs font-medium text-gray-600 mb-2">Quick questions:</p>
          <div className="flex flex-wrap gap-2">
            {quickQuestions.slice(0, 3).map((q, i) => (
              <button
                key={i}
                onClick={() => setInput(q)}
                className="text-xs bg-white border border-gray-300 text-gray-700 px-3 py-1.5 rounded-full hover:bg-gray-100 transition"
              >
                {q.substring(0, 30)}...
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input */}
      <div className="p-4 border-t border-gray-200">
        <div className="flex gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Ask me anything about your finances..."
            className="flex-1 px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            rows="2"
            disabled={loading}
          />
          <button
            onClick={handleSend}
            disabled={loading || !input.trim()}
            className="bg-blue-600 text-white p-3 rounded-xl hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send size={20} />
          </button>
        </div>
        <p className="text-xs text-gray-500 mt-2">
          💡 I can query your data, generate reports, and provide insights based on your permissions
        </p>
      </div>
    </div>
  );
};

// Chatbot toggle button for global access
export const ChatbotButton = ({ user }) => {
  const [showChatbot, setShowChatbot] = useState(false);

  return (
    <>
      {!showChatbot && (
        <button
          onClick={() => setShowChatbot(true)}
          className="fixed bottom-4 right-4 bg-blue-600 text-white rounded-full p-4 shadow-lg hover:bg-blue-700 transition z-40 flex items-center gap-2"
        >
          <MessageCircle size={24} />
          <span className="font-medium">AI Assistant</span>
        </button>
      )}
      
      {showChatbot && (
        <AIChatbot 
          user={user} 
          onClose={() => setShowChatbot(false)} 
        />
      )}
    </>
  );
};

export default AIChatbot;
