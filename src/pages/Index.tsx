import { useState, useCallback, useEffect } from 'react';
import { AvatarScene } from '../components/AvatarScene';
import { ChatPanel, ChatMessage } from '../components/ChatPanel';
import { useSpeech } from '../hooks/useSpeech';
import { supabase } from '@/integrations/supabase/client';
import { Bot } from 'lucide-react';
import { detectExpression, type Expression } from '@/lib/sentimentDetector';
import { toast } from 'sonner';

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;

const Index = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const { speak, stop, isSpeaking, mouthOpenness } = useSpeech();
  const [expression, setExpression] = useState<Expression>('neutral');

  useEffect(() => {
    const initConversation = async () => {
      const { data } = await supabase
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

  const handleSendMessage = useCallback(async (text: string) => {
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMsg]);
    saveMessage('user', text);
    setIsLoading(true);

    // Build message history for AI context
    const aiMessages = [...messages, userMsg].map(m => ({
      role: m.role === 'user' ? 'user' as const : 'assistant' as const,
      content: m.content,
    }));

    let assistantContent = '';
    const assistantId = crypto.randomUUID();

    try {
      const resp = await fetch(CHAT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({ messages: aiMessages }),
      });

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ error: 'AI service unavailable' }));
        throw new Error(err.error || `Error ${resp.status}`);
      }

      if (!resp.body) throw new Error('No response stream');

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let textBuffer = '';
      let streamDone = false;

      // Set thinking expression while streaming starts
      setExpression('thinking');

      while (!streamDone) {
        const { done, value } = await reader.read();
        if (done) break;
        textBuffer += decoder.decode(value, { stream: true });

        let newlineIndex: number;
        while ((newlineIndex = textBuffer.indexOf('\n')) !== -1) {
          let line = textBuffer.slice(0, newlineIndex);
          textBuffer = textBuffer.slice(newlineIndex + 1);

          if (line.endsWith('\r')) line = line.slice(0, -1);
          if (line.startsWith(':') || line.trim() === '') continue;
          if (!line.startsWith('data: ')) continue;

          const jsonStr = line.slice(6).trim();
          if (jsonStr === '[DONE]') {
            streamDone = true;
            break;
          }

          try {
            const parsed = JSON.parse(jsonStr);
            const content = parsed.choices?.[0]?.delta?.content as string | undefined;
            if (content) {
              assistantContent += content;
              setMessages(prev => {
                const last = prev[prev.length - 1];
                if (last?.role === 'avatar' && last.id === assistantId) {
                  return prev.map((m, i) =>
                    i === prev.length - 1 ? { ...m, content: assistantContent } : m
                  );
                }
                return [...prev, {
                  id: assistantId,
                  role: 'avatar' as const,
                  content: assistantContent,
                  timestamp: new Date(),
                }];
              });
            }
          } catch {
            textBuffer = line + '\n' + textBuffer;
            break;
          }
        }
      }

      // Final flush
      if (textBuffer.trim()) {
        for (let raw of textBuffer.split('\n')) {
          if (!raw) continue;
          if (raw.endsWith('\r')) raw = raw.slice(0, -1);
          if (raw.startsWith(':') || raw.trim() === '') continue;
          if (!raw.startsWith('data: ')) continue;
          const jsonStr = raw.slice(6).trim();
          if (jsonStr === '[DONE]') continue;
          try {
            const parsed = JSON.parse(jsonStr);
            const content = parsed.choices?.[0]?.delta?.content as string | undefined;
            if (content) {
              assistantContent += content;
              setMessages(prev =>
                prev.map((m, i) =>
                  i === prev.length - 1 ? { ...m, content: assistantContent } : m
                )
              );
            }
          } catch { /* ignore */ }
        }
      }

      // Save and speak the full response
      if (assistantContent) {
        saveMessage('avatar', assistantContent);
        const detectedExpression = detectExpression(assistantContent);
        setExpression(detectedExpression);
        speak(assistantContent);
        setTimeout(() => setExpression('neutral'), assistantContent.length * 80 + 2000);
      }
    } catch (e) {
      console.error('AI chat error:', e);
      toast.error(e instanceof Error ? e.message : 'Failed to get AI response');
      setExpression('concerned');
      setTimeout(() => setExpression('neutral'), 3000);
    } finally {
      setIsLoading(false);
    }
  }, [messages, speak, saveMessage]);

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-background">
      {/* Avatar Section */}
      <div className="flex-1 relative flex flex-col">
        <div className="absolute top-0 left-0 right-0 z-10 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center glow-primary">
              <Bot className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-foreground text-glow">ARIA</h1>
              <p className="text-[10px] text-muted-foreground font-mono uppercase tracking-wider">
                {isSpeaking ? 'Speaking...' : isLoading ? 'Thinking...' : 'Online'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1">
          <AvatarScene isSpeaking={isSpeaking} mouthOpenness={mouthOpenness} expression={expression} />
        </div>

        <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-background to-transparent pointer-events-none" />
      </div>

      {/* Chat Panel */}
      <div className="w-[380px] border-l border-border/50 bg-card/30 backdrop-blur-sm flex flex-col">
        <ChatPanel
          messages={messages}
          onSendMessage={handleSendMessage}
          isSpeaking={isSpeaking}
          onStopSpeaking={stop}
          isLoading={isLoading}
        />
      </div>
    </div>
  );
};

export default Index;
