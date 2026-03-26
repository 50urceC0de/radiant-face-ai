import { useState, useCallback, useEffect, useRef } from 'react';
import { AvatarScene } from '../components/AvatarScene';
import { ChatPanel, ChatMessage } from '../components/ChatPanel';
import { VideoPreview } from '../components/VideoPreview';
import { useSpeech } from '../hooks/useSpeech';
import { useGestureDetection } from '../hooks/useGestureDetection';
import { useCamera } from '../hooks/useCamera';
import { useSwipeView } from '../hooks/useSwipeView';
import { supabase } from '@/integrations/supabase/client';
import { Bot, MessageSquare, Maximize2, Minimize2, X, GripHorizontal, Lock } from 'lucide-react';
import { detectExpression, type Expression } from '@/lib/sentimentDetector';
import { detectAnimation, IDLE_ANIMATION, NO_ANIMATION } from '@/lib/animationDetector';
import { toast } from 'sonner';
import { useAuth } from '@/App';

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;
const IDLE_TIMEOUT_MS = 15_000;

type ChatSize = 'half' | 'full' | 'closed';

const Index = () => {
  const { verified, userToken } = useAuth();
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

  // Mobile chat overlay size state
  const [chatSize, setChatSize] = useState<ChatSize>('half');
  const [isChatVisible, setIsChatVisible] = useState(true);

  // Drag-to-resize state
  const dragStartYRef = useRef<number | null>(null);
  const dragStartHeightRef = useRef<number>(50);
  const [dragging, setDragging] = useState(false);
  const [mobileHeight, setMobileHeight] = useState(50); // percentage

  const resetIdleTimer = useCallback(() => {
    lastActivityRef.current = Date.now();
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      setExpression('neutral');
      setAutoAnimation(IDLE_ANIMATION.url);
    }, IDLE_TIMEOUT_MS);
  }, []);

  useEffect(() => {
    resetIdleTimer();
    return () => { if (idleTimerRef.current) clearTimeout(idleTimerRef.current); };
  }, [resetIdleTimer]);

  useEffect(() => {
    if (lastGesture && lastGesture.animationUrl !== 'none') {
      setAutoAnimation(lastGesture.animationUrl);
      resetIdleTimer();
    }
  }, [lastGesture, resetIdleTimer]);

  useEffect(() => {
    if (!camera.isActive) return;
    const interval = setInterval(() => {
      const frame = camera.captureFrame();
      if (frame) analyzeFrame(frame);
    }, 5000);
    return () => clearInterval(interval);
  }, [camera.isActive, camera.captureFrame, analyzeFrame]);

  useEffect(() => {
    if (!verified) return; // Don't load chat until verified
    
    const initConversation = async () => {
      // Scope conversations by userToken if available
      let query = supabase
        .from('conversations')
        .select('id')
        .order('created_at', { ascending: false })
        .limit(1);
      
      if (userToken) {
        query = (query as any).eq('user_token', userToken);
      }

      const { data: existingConv } = await query.single();

      if (existingConv) {
        setConversationId(existingConv.id);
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
        const insertData: any = {};
        if (userToken) insertData.user_token = userToken;
        
        const { data } = await (supabase as any)
          .from('conversations')
          .insert(insertData)
          .select('id')
          .single();
        if (data) setConversationId(data.id);
      }
    };
    initConversation();
  }, [verified, userToken]);

  const saveMessage = useCallback(async (role: 'user' | 'avatar', content: string) => {
    if (!conversationId) return;
    const insertData: any = {
      conversation_id: conversationId,
      role,
      content,
    };
    if (userToken) insertData.user_token = userToken;
    await (supabase as any).from('chat_messages').insert(insertData);
  }, [conversationId, userToken]);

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

    const userAnim = detectAnimation(text);
    if (userAnim.url !== 'none') {
      setAutoAnimation(userAnim.url);
    }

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

      if (assistantContent) {
        saveMessage('avatar', assistantContent);
        resetIdleTimer();

        const detectedExpression = detectExpression(assistantContent);
        setExpression(detectedExpression);

        const combinedText = text + ' ' + assistantContent;
        const anim = detectAnimation(combinedText);
        setAutoAnimation(anim.url);

        speak(assistantContent);

        const duration = assistantContent.length * 80 + 2000;
        setTimeout(() => {
          setExpression('neutral');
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

  // ── Drag-to-resize handlers ──────────────────────────────────────
  const handleDragStart = useCallback((clientY: number) => {
    dragStartYRef.current = clientY;
    dragStartHeightRef.current = mobileHeight;
    setDragging(true);
  }, [mobileHeight]);

  const handleDragMove = useCallback((clientY: number) => {
    if (dragStartYRef.current === null) return;
    const deltaY = dragStartYRef.current - clientY; // drag up = increase height
    const deltaPercent = (deltaY / window.innerHeight) * 100;
    const newHeight = Math.min(95, Math.max(20, dragStartHeightRef.current + deltaPercent));
    setMobileHeight(newHeight);
    // Snap to named sizes for icon display
    if (newHeight >= 90) setChatSize('full');
    else if (newHeight <= 25) setChatSize('closed');
    else setChatSize('half');
  }, []);

  const handleDragEnd = useCallback(() => {
    dragStartYRef.current = null;
    setDragging(false);
    // Snap to nearest breakpoint
    if (mobileHeight >= 75) {
      setMobileHeight(95);
      setChatSize('full');
    } else if (mobileHeight <= 30) {
      setIsChatVisible(false);
      setMobileHeight(50);
      setChatSize('half');
    } else {
      setMobileHeight(50);
      setChatSize('half');
    }
  }, [mobileHeight]);

  // Mouse events for non-touch devices
  useEffect(() => {
    if (!dragging) return;
    const onMouseMove = (e: MouseEvent) => handleDragMove(e.clientY);
    const onMouseUp = () => handleDragEnd();
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [dragging, handleDragMove, handleDragEnd]);

  const toggleChatSize = () => {
    if (chatSize === 'half') {
      setChatSize('full');
      setMobileHeight(95);
    } else {
      setChatSize('half');
      setMobileHeight(50);
    }
  };

  // ── Mobile chat overlay height style ────────────────────────────
  const mobileOverlayStyle = isMobile && isChatVisible
    ? { height: `${mobileHeight}%`, bottom: 0, top: 'auto' }
    : {};

  return (
    <div
      className="h-screen w-screen flex flex-col md:flex-row overflow-hidden bg-background"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* ── Avatar Section ─────────────────────────────────────── */}
      <div className="flex-1 relative flex flex-col min-h-0">
        {/* Header */}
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

          {/* Mobile: chat toggle button - only when verified */}
          {isMobile && verified && (
            <button
              onClick={() => setIsChatVisible(v => !v)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-medium backdrop-blur-sm hover:bg-primary/20 transition-colors"
            >
              {isChatVisible ? <X className="w-3.5 h-3.5" /> : <MessageSquare className="w-3.5 h-3.5" />}
              {isChatVisible ? 'Hide' : 'Chat'}
            </button>
          )}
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

      {/* ── Chat Panel ─────────────────────────────────────────── */}
      {isMobile ? (
        /* Mobile: bottom sheet overlay */
        isChatVisible && (
          <div
            className="absolute left-0 right-0 z-20 flex flex-col rounded-t-2xl border-t border-white/10 bg-background/40 backdrop-blur-xl shadow-2xl"
            style={{
              ...mobileOverlayStyle,
              transition: dragging ? 'none' : 'height 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
            }}
          >
            {/* Drag handle + toolbar */}
            <div
              className="flex-shrink-0 flex flex-col items-center pt-2 pb-1 cursor-row-resize select-none"
              onMouseDown={(e) => handleDragStart(e.clientY)}
              onTouchStart={(e) => { e.stopPropagation(); handleDragStart(e.touches[0].clientY); }}
              onTouchMove={(e) => { e.stopPropagation(); handleDragMove(e.touches[0].clientY); }}
              onTouchEnd={(e) => { e.stopPropagation(); handleDragEnd(); }}
            >
              {/* Visual pill handle */}
              <div className="w-10 h-1 rounded-full bg-border/60 mb-2" />

              {/* Toolbar row */}
              <div className="w-full px-4 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <GripHorizontal className="w-3.5 h-3.5 text-muted-foreground/50" />
                  <span className="text-[10px] text-muted-foreground font-mono uppercase tracking-wider">
                    Chat
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {/* Resize toggle: half ↔ full */}
                  <button
                    onClick={toggleChatSize}
                    className="p-1.5 rounded-lg hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors"
                    title={chatSize === 'full' ? 'Half screen' : 'Full screen'}
                  >
                    {chatSize === 'full'
                      ? <Minimize2 className="w-3.5 h-3.5" />
                      : <Maximize2 className="w-3.5 h-3.5" />
                    }
                  </button>
                  {/* Close */}
                  <button
                    onClick={() => setIsChatVisible(false)}
                    className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                    title="Close chat"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Chat content */}
            <div className="flex-1 overflow-hidden relative">
              {!verified && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm">
                  <Lock className="w-8 h-8 text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground font-medium">Verify your face to chat</p>
                </div>
              )}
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
          </div>
        )
      ) : (
        /* Desktop: side panel (unchanged) */
        <div className="md:w-[380px] border-l border-border/50 bg-card/30 backdrop-blur-sm flex flex-col relative">
          {!verified && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm">
              <Lock className="w-8 h-8 text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground font-medium">Verify your face to chat</p>
            </div>
          )}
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
      )}
    </div>
  );
};

export default Index;