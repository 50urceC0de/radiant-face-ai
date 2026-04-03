/**
 * VoiceDemo.tsx  — Voice Picker
 * Visit /voice-demo to access this page.
 */

import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Square, CheckCircle2, Loader2, Volume2, ArrowLeft, Pencil } from 'lucide-react';
import {
  VOICE_OPTIONS,
  getSelectedVoice,
  saveSelectedVoice,
  isBrowserSpeechSupported,
  speakWithBrowserTTS,
  stopBrowserTTS,
} from '@/lib/edgeTTS';

const DEFAULT_DEMO_TEXT =
  `Hello, I'm Aria — your personal AI companion. Whether you need someone to talk to, help thinking through a problem, or just a friendly voice to brighten your day, I'm always here for you.

Life can feel overwhelming sometimes, but you don't have to face it alone. I find joy in every conversation we share, and I genuinely care about how you're feeling right now.

So tell me — what's on your mind today?`;

const SONIA_IDS = new Set(['sonia-natural','sonia-warm','sonia-melodious','sonia-soft','sonia-bright']);

export default function VoiceDemo() {
  const navigate = useNavigate();
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string>(getSelectedVoice().id);
  const [demoText, setDemoText] = useState(DEFAULT_DEMO_TEXT);
  const [editMode, setEditMode] = useState(false);
  const [voicesReady, setVoicesReady] = useState(false);
  const browserSpeechSupported = isBrowserSpeechSupported();

  // Warm up browser voices (Chrome loads them async)
  useEffect(() => {
    if (!browserSpeechSupported) return;
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) { setVoicesReady(true); return; }
    const handler = () => {
      setVoicesReady(window.speechSynthesis.getVoices().length > 0);
    };
    window.speechSynthesis.addEventListener('voiceschanged', handler);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', handler);
  }, [browserSpeechSupported]);

  const resetPlaybackState = useCallback(() => {
    setPlayingId(null);
    setLoadingId(null);
  }, []);

  const stopCurrent = useCallback(() => {
    stopBrowserTTS();
    resetPlaybackState();
  }, [resetPlaybackState]);

  const play = useCallback((id: string) => {
    if (playingId === id) {
      stopCurrent();
      return;
    }

    stopCurrent();

    if (!browserSpeechSupported) {
      return;
    }

    const voice = VOICE_OPTIONS.find(v => v.id === id)!;
    setLoadingId(id);

    const utterance = speakWithBrowserTTS({
      text: demoText,
      voice,
      onStart: () => {
        setLoadingId(null);
        setPlayingId(id);
      },
      onEnd: resetPlaybackState,
      onError: resetPlaybackState,
    });

    if (!utterance) {
      resetPlaybackState();
    }
  }, [browserSpeechSupported, demoText, playingId, resetPlaybackState, stopCurrent]);

  const choose = useCallback((id: string) => {
    saveSelectedVoice(id);
    setSelected(id);
  }, []);

  const soniaVoices = VOICE_OPTIONS.filter(v => SONIA_IDS.has(v.id));
  const otherVoices = VOICE_OPTIONS.filter(v => !SONIA_IDS.has(v.id));

  const VoiceRow = ({ voice }: { voice: typeof VOICE_OPTIONS[0] }) => {
    const isPlaying = playingId === voice.id;
    const isLoading = loadingId === voice.id;
    const isSelected = selected === voice.id;

    return (
      <div className={`
        flex items-center gap-4 rounded-2xl border px-5 py-4 transition-all duration-200
        ${isSelected ? 'border-green-500/40 bg-green-500/5'
        : isPlaying ? 'border-primary/40 bg-primary/5'
        : isLoading ? 'border-primary/20 bg-primary/2'
        : 'border-border/40 bg-card/40 hover:border-border/70 hover:bg-card/60'}
      `}>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span className="font-semibold text-foreground text-sm">{voice.label}</span>
            <span className="text-[10px] font-mono text-muted-foreground/60 border border-border/40 rounded px-1.5 py-px">
              {voice.accent}
            </span>
            {isSelected && <span className="text-[10px] font-semibold text-green-400">● Active</span>}
          </div>
          <div className="flex items-center gap-3">
            <p className="text-xs text-muted-foreground truncate">{voice.style}</p>
            <span className="hidden md:inline text-[10px] text-muted-foreground/40 font-mono shrink-0">
              rate {voice.rate} · pitch {voice.pitch}
            </span>
          </div>
        </div>

        <button
          onClick={() => play(voice.id)}
          disabled={isLoading || !browserSpeechSupported || !voicesReady}
          className={`
            flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all shrink-0
            ${isPlaying ? 'bg-primary/20 text-primary border border-primary/30'
            : isLoading ? 'bg-muted text-muted-foreground cursor-wait border border-border/30'
            : 'bg-muted/60 text-muted-foreground hover:bg-primary/10 hover:text-primary border border-border/30'}
          `}
        >
          {!browserSpeechSupported ? <Volume2 className="w-3.5 h-3.5" />
           : isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
           : isPlaying ? <Square className="w-3 h-3 fill-current" />
           : <Play className="w-3 h-3 fill-current" />}
          {!browserSpeechSupported ? 'Unavailable' : isLoading ? 'Loading…' : isPlaying ? 'Stop' : 'Preview'}
        </button>

        <button
          onClick={() => choose(voice.id)}
          className={`
            flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all shrink-0
            ${isSelected
              ? 'bg-green-500/20 text-green-400 border border-green-500/30 cursor-default'
              : 'bg-muted/60 text-muted-foreground hover:bg-green-500/10 hover:text-green-400 border border-border/30'}
          `}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          {isSelected ? 'Selected' : 'Select'}
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background px-4 py-8 md:px-10 md:py-12">
      <div className="max-w-3xl mx-auto mb-8 flex items-center gap-4">
        <button
          onClick={() => { stopCurrent(); navigate('/'); }}
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to app
        </button>
        <div className="flex-1" />
        <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
          <Volume2 className="w-3.5 h-3.5" />
          Voice Picker
        </div>
      </div>

      <div className="max-w-3xl mx-auto">
        <h1 className="text-2xl font-bold text-foreground mb-1">Choose a Voice</h1>
        <p className="text-sm text-muted-foreground mb-6">
          Press <span className="text-primary font-medium">▶ Preview</span> to hear each voice,
          then <span className="text-green-400 font-medium">Select</span> your favourite —
          saved instantly.
        </p>

        <div className="mb-8 rounded-xl border border-border/40 bg-muted/30 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2 border-b border-border/30">
            <span className="text-[11px] font-mono text-muted-foreground/60 uppercase tracking-wider">Preview text</span>
            <button
              onClick={() => setEditMode(e => !e)}
              className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-primary transition-colors"
            >
              <Pencil className="w-3 h-3" />
              {editMode ? 'Done' : 'Edit'}
            </button>
          </div>
          {editMode ? (
            <textarea
              value={demoText}
              onChange={e => setDemoText(e.target.value)}
              rows={6}
              className="w-full bg-transparent px-5 py-4 text-sm text-foreground resize-none outline-none"
            />
          ) : (
            <p className="px-5 py-4 text-sm text-muted-foreground whitespace-pre-wrap">{demoText}</p>
          )}
        </div>

        <div className="mb-6">
          <p className="text-xs font-semibold text-primary/80 uppercase tracking-widest mb-3 px-1">
            🇬🇧 Sonia · British Neural — 5 Variants
          </p>
          <div className="grid gap-2.5">
            {soniaVoices.map(v => <VoiceRow key={v.id} voice={v} />)}
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-muted-foreground/60 uppercase tracking-widest mb-3 px-1">
            Other Voices
          </p>
          <div className="grid gap-2.5">
            {otherVoices.map(v => <VoiceRow key={v.id} voice={v} />)}
          </div>
        </div>

        <p className="mt-8 text-center text-xs text-muted-foreground">
          {browserSpeechSupported
            ? "Voice preview uses your browser's built-in speech engine for reliable playback."
            : "This browser doesn't support built-in voice preview."}
        </p>
      </div>
    </div>
  );
}
