import { useState, useCallback, useEffect, useRef } from 'react';
import { AvatarScene } from '../components/AvatarScene';
import { ChatPanel, ChatMessage, avatarResponses } from '../components/ChatPanel';
import { useSpeech } from '../hooks/useSpeech';
import { supabase } from '@/integrations/supabase/client';
import { Bot } from 'lucide-react';
import { detectExpression, type Expression } from '@/lib/sentimentDetector';

const Index = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const { speak, stop, isSpeaking, mouthOpenness } = useSpeech();
  const [expression, setExpression] = useState<Expression>('neutral');

  // Create or load conversation
  useEffect(() => {
    const initConversation = async () => {
      const { data, error } = await supabase
        .from('conversations')
        .insert({})
        .select('id')
        .single();
      if (data) setConversationId(data.id);
    };
    initConversation();
  }, []);

  const saveMessage = useCallback(async (role: 'user' | 'avatar', content: string) => {
    if (!conversationId) return;
    await supabase.from('chat_messages').insert({
      conversation_id: conversationId,
      role,
      content,
    });
  }, [conversationId]);

  const handleSendMessage = useCallback((text: string) => {
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMsg]);
    saveMessage('user', text);

    // Simulate avatar response
    setTimeout(() => {
      const response = avatarResponses[Math.floor(Math.random() * avatarResponses.length)];
      const detectedExpression = detectExpression(response);
      setExpression(detectedExpression);
      const avatarMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'avatar',
        content: response,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, avatarMsg]);
      saveMessage('avatar', response);
      speak(response);

      // Return to neutral after speaking finishes (estimate ~100ms per char)
      setTimeout(() => setExpression('neutral'), response.length * 100 + 1000);
    }, 800);
  }, [speak, saveMessage]);

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-background">
      {/* Avatar Section */}
      <div className="flex-1 relative flex flex-col">
        {/* Top bar */}
        <div className="absolute top-0 left-0 right-0 z-10 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center glow-primary">
              <Bot className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-foreground text-glow">ARIA</h1>
              <p className="text-[10px] text-muted-foreground font-mono uppercase tracking-wider">
                {isSpeaking ? 'Speaking...' : 'Online'}
              </p>
            </div>
          </div>
        </div>

        {/* 3D Scene */}
        <div className="flex-1">
          <AvatarScene isSpeaking={isSpeaking} mouthOpenness={mouthOpenness} expression={expression} />
        </div>

        {/* Bottom gradient */}
        <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-background to-transparent pointer-events-none" />
      </div>

      {/* Chat Panel */}
      <div className="w-[380px] border-l border-border/50 bg-card/30 backdrop-blur-sm flex flex-col">
        <ChatPanel
          messages={messages}
          onSendMessage={handleSendMessage}
          isSpeaking={isSpeaking}
          onStopSpeaking={stop}
        />
      </div>
    </div>
  );
};

export default Index;
