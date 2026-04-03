import { useState, useRef, useEffect } from 'react';
import { Send, Mic, MicOff, Volume2, VolumeX, Camera, CameraOff } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import { ThinkingBox } from './ThinkingBox';
import { YouTubeEmbed } from './YouTubeEmbed';

export interface ChatMessage {
  id: string;
  role: 'user' | 'avatar';
  content: string;
  timestamp: Date;
}

interface ChatPanelProps {
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  isSpeaking: boolean;
  onStopSpeaking: () => void;
  isLoading?: boolean;
  isCameraActive?: boolean;
  onToggleCamera?: () => void;
}

const avatarResponses = [
  "That's an interesting thought. Let me think about that for a moment.",
  "I appreciate you sharing that with me. Here's what I think...",
  "Great question! From my perspective, I'd say that's worth exploring further.",
  "I understand what you mean. It reminds me of something fascinating.",
  "That's a wonderful point. I find it compelling how you've framed it.",
  "Let me offer a different angle on that. Have you considered the broader implications?",
  "I'm glad you brought that up. It's a topic I find particularly engaging.",
  "Interesting! I'd love to dive deeper into that with you.",
];

export const ChatPanel = ({ messages, onSendMessage, isSpeaking, onStopSpeaking, isLoading, isCameraActive, onToggleCamera }: ChatPanelProps) => {
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const { isListening, transcript, finalTranscript, clearFinalTranscript, startListening, stopListening } = useSpeechRecognition();

  // Show live transcript in input while listening
  useEffect(() => {
    if (isListening && transcript) {
      setInput(transcript);
    }
  }, [isListening, transcript]);

  // Only send when finalTranscript is set (after 5s silence)
  useEffect(() => {
    if (finalTranscript) {
      onSendMessage(finalTranscript);
      setInput('');
      clearFinalTranscript();
    }
  }, [finalTranscript, onSendMessage, clearFinalTranscript]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = () => {
    const text = input.trim();
    if (!text) return;
    onSendMessage(text);
    setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const YOUTUBE_TAG_REGEX = /\[YOUTUBE:(.+?)\]/g;

  const renderMessageContent = (content: string) => {
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    const regex = new RegExp(YOUTUBE_TAG_REGEX);

    while ((match = regex.exec(content)) !== null) {
      if (match.index > lastIndex) {
        parts.push(<span key={lastIndex}>{content.slice(lastIndex, match.index)}</span>);
      }
      parts.push(<YouTubeEmbed key={match.index} query={match[1].trim()} />);
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < content.length) {
      parts.push(<span key={lastIndex}>{content.slice(lastIndex)}</span>);
    }

    return parts.length > 0 ? parts : content;
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-5 py-4 border-b border-border/50">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Conversation</h2>
            <p className="text-xs text-muted-foreground font-mono mt-0.5">
              {messages.length} messages
            </p>
          </div>
          {isSpeaking && (
            <button
              onClick={onStopSpeaking}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-destructive/10 text-destructive text-xs hover:bg-destructive/20 transition-colors"
            >
              <VolumeX className="w-3 h-3" />
              Stop
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-3">
              <Volume2 className="w-5 h-5 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground">
              Start a conversation with the avatar
            </p>
            <p className="text-xs text-muted-foreground/60 mt-1">
              Type a message and the avatar will respond
            </p>
          </div>
        )}

        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-primary text-primary-foreground rounded-br-md'
                    : 'glass text-foreground rounded-bl-md'
                }`}
              >
                {renderMessageContent(msg.content)}
                <div className={`text-[10px] mt-1.5 ${
                  msg.role === 'user' ? 'text-primary-foreground/60' : 'text-muted-foreground/60'
                } font-mono`}>
                  {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Thinking box - shows animated search simulation */}
      <ThinkingBox
        isActive={!!isLoading}
        query={messages.filter(m => m.role === 'user').pop()?.content}
      />

      {/* Input */}
      <div className="px-4 py-3 border-t border-border/50">
        <div className="flex items-center gap-2 glass rounded-2xl px-3 py-1.5">
          <button
            onClick={isListening ? stopListening : startListening}
            disabled={isLoading}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
              isListening
                ? 'bg-destructive text-destructive-foreground animate-pulse'
                : 'hover:bg-accent text-muted-foreground hover:text-foreground'
            } disabled:opacity-30`}
          >
            {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>
          {onToggleCamera && (
            <button
              onClick={onToggleCamera}
              disabled={isLoading}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                isCameraActive
                  ? 'bg-primary/20 text-primary'
                  : 'hover:bg-accent text-muted-foreground hover:text-foreground'
              } disabled:opacity-30`}
            >
              {isCameraActive ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
            </button>
          )}
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={isListening ? 'Listening...' : 'Type a message...'}
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/50 outline-none py-1.5"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || isLoading}
            className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground disabled:opacity-30 hover:opacity-90 transition-opacity"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export { avatarResponses };
