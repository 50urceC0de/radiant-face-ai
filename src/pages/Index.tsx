import { useState, useCallback, useEffect, useRef } from 'react';
import { AvatarScene } from '../components/AvatarScene';
import { ChatPanel, ChatMessage } from '../components/ChatPanel';
import { VideoPreview } from '../components/VideoPreview';
import { useSpeech } from '../hooks/useSpeech';
import { useGestureDetection } from '../hooks/useGestureDetection';
import { useCamera } from '../hooks/useCamera';
import { useSwipeView } from '../hooks/useSwipeView';
import { supabase } from '@/integrations/supabase/client';
import { Bot, MessageSquare, User } from 'lucide-react';
import { detectExpression, type Expression } from '@/lib/sentimentDetector';
import { detectAnimation, IDLE_ANIMATION, NO_ANIMATION } from '@/lib/animationDetector';
import { toast } from 'sonner';

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;
const IDLE_TIMEOUT_MS = 15_000; // 15 seconds of silence → idle animation

const Index = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const { speak, stop, isSpeaking, mouthOpenness } = useSpeech();
  const { lastGesture, isAnalyzing, analyzeFrame } = useGestureDetection();
  const camera = useCamera();
  const { activeView, setActiveView, onTouchStart, onTouchEnd, isMobile } = useSwipeView();
  const [expression, setExpression] = useState<Expression>('neutral');
  const [autoAnimation, setAutoAnimation] = useState<string>('none');
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastActivityRef = useRef(Date.now());

  // Reset idle timer on any activity
  const resetIdleTimer = useCallback(() => {
    lastActivityRef.current = Date.now();
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      // Go to idle state
      setExpression('neutral');
      setAutoAnimation(IDLE_ANIMATION.url);
    }, IDLE_TIMEOUT_MS);
  }, []);

  // Start idle timer on mount
  useEffect(() => {
    resetIdleTimer();
    return () => { if (idleTimerRef.current) clearTimeout(idleTimerRef.current); };
  }, [resetIdleTimer]);

  // Apply gesture-detected animation
  useEffect(() => {
    if (lastGesture && lastGesture.animationUrl !== 'none') {
      setAutoAnimation(lastGesture.animationUrl);
      resetIdleTimer();
    }
  }, [lastGesture, resetIdleTimer]);

  // Periodically capture frames for gesture detection
  useEffect(() => {
    if (!camera.isActive) return;
    const interval = setInterval(() => {
      const frame = camera.captureFrame();
      if (frame) analyzeFrame(frame);
    }, 5000);
    return () => clearInterval(interval);
  }, [camera.isActive, camera.captureFrame, analyzeFrame]);

  useEffect(() => {
    const initConversation = async () => {
      // Try to load the most recent conversation with its messages
      const { data: existingConv } = await supabase
        .from('conversations')
        .select('id')
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (existingConv) {
        setConversationId(existingConv.id);
        // Load existing messages
        const { data: existingMessages } = await supabase
          .from('chat_messages')
          .select('*')
          .eq('conversation_id', existingConv.id)
          .order('created_at', { ascending: true });

        if (existingMessages && existingMessages.length > 0) {
          const loaded: ChatMessage[] = existingMessages.map(m => ({
            id: m.id,
            role: m.role as 'user' | 'avatar',
            content: m.content,
            timestamp: new Date(m.created_at),
          }));
          setMessages(loaded);
        }
      } else {
        const { data } = await supabase
          .from('conversations')
          .insert({})
          .select('id')
          .single();
        if (data) setConversationId(data.id);
      }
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
    resetIdleTimer();

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMsg]);
    saveMessage('user', text);
    setIsLoading(true);

    // Detect animation from user message immediately
    const userAnim = detectAnimation(text);
    if (userAnim.url !== 'none') {
      setAutoAnimation(userAnim.url);
    }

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
          if (jsonStr === '[DONE]') { streamDone = true; break; }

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

      // Process complete response
      if (assistantContent) {
        saveMessage('avatar', assistantContent);
        resetIdleTimer();

        // Detect expression
        const detectedExpression = detectExpression(assistantContent);
        setExpression(detectedExpression);

        // Detect animation from combined context (user msg + AI response)
        const combinedText = text + ' ' + assistantContent;
        const anim = detectAnimation(combinedText);
        setAutoAnimation(anim.url);

        // Speak the response
        speak(assistantContent);

        // Return to neutral after speech duration
        const duration = assistantContent.length * 80 + 2000;
        setTimeout(() => {
          setExpression('neutral');
          // Don't reset animation here — idle timer handles that
        }, duration);
      }
    } catch (e) {
      console.error('AI chat error:', e);
      toast.error(e instanceof Error ? e.message : 'Failed to get AI response');
      setExpression('concerned');
      setTimeout(() => setExpression('neutral'), 3000);
    } finally {
      setIsLoading(false);
    }
  }, [messages, speak, saveMessage, resetIdleTimer]);

  return (
    <div
      className="h-screen w-screen flex flex-col md:flex-row overflow-hidden bg-background"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* Avatar Section */}
      <div className={`flex-1 relative flex flex-col transition-all duration-300 ${isMobile ? (activeView === 'avatar' ? 'h-screen' : 'h-0 overflow-hidden') : 'min-h-0'}`}>
        <div className="absolute top-0 left-0 right-0 z-10 px-4 md:px-6 py-3 md:py-4 flex items-center justify-between">
          <div className="flex items-center gap-2 md:gap-3">
            <div className="w-8 h-8 md:w-9 md:h-9 rounded-xl bg-primary/10 flex items-center justify-center glow-primary">
              <Bot className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h1 className="text-sm md:text-base font-semibold text-foreground text-glow">ARIA</h1>
              <p className="text-[9px] md:text-[10px] text-muted-foreground font-mono uppercase tracking-wider">
                {isSpeaking ? 'Speaking...' : isLoading ? 'Thinking...' : 'Online'}
              </p>
            </div>
          </div>
        </div>

        <VideoPreview isActive={camera.isActive} onStop={camera.stopCamera} stream={camera.stream} error={camera.error} />

        <div className="flex-1">
          <AvatarScene
            isSpeaking={isSpeaking}
            mouthOpenness={mouthOpenness}
            expression={expression}
            autoAnimationUrl={autoAnimation}
          />
        </div>

        <div className="absolute bottom-0 left-0 right-0 h-20 md:h-32 bg-gradient-to-t from-background to-transparent pointer-events-none" />
      </div>

      {/* Chat Panel */}
      <div className={`border-t md:border-t-0 md:border-l border-border/50 bg-card/30 backdrop-blur-sm flex flex-col transition-all duration-300 ${isMobile ? (activeView === 'chat' ? 'h-screen' : 'h-0 overflow-hidden') : 'md:w-[380px]'}`}>
        <ChatPanel
          messages={messages}
          onSendMessage={handleSendMessage}
          isSpeaking={isSpeaking}
          onStopSpeaking={stop}
          isLoading={isLoading}
          isCameraActive={camera.isActive}
          onToggleCamera={() => camera.isActive ? camera.stopCamera() : camera.startCamera()}
        />
      </div>

      {/* Mobile view toggle tabs */}
      {isMobile && (
        <div className="fixed bottom-0 left-0 right-0 z-50 flex border-t border-border/50 bg-card/90 backdrop-blur-md">
          <button
            onClick={() => setActiveView('avatar')}
            className={`flex-1 flex items-center justify-center gap-2 py-3 text-xs font-medium transition-colors ${activeView === 'avatar' ? 'text-primary bg-primary/10' : 'text-muted-foreground'}`}
          >
            <User className="w-4 h-4" />
            Avatar
          </button>
          <button
            onClick={() => setActiveView('chat')}
            className={`flex-1 flex items-center justify-center gap-2 py-3 text-xs font-medium transition-colors ${activeView === 'chat' ? 'text-primary bg-primary/10' : 'text-muted-foreground'}`}
          >
            <MessageSquare className="w-4 h-4" />
            Chat
          </button>
        </div>
      )}
    </div>
  );
};

export default Index;
