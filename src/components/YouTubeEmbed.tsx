import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Music, ExternalLink, Loader2, AlertCircle, ChevronDown, ChevronUp, Play } from 'lucide-react';

interface YouTubeEmbedProps {
  query: string;
}

interface VideoResult {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnail: string;
}

const API_KEY = import.meta.env.VITE_YOUTUBE_API_KEY as string | undefined;
const SEARCH_URL = 'https://www.googleapis.com/youtube/v3/search';

export const YouTubeEmbed = ({ query }: YouTubeEmbedProps) => {
  const [results, setResults]         = useState<VideoResult[]>([]);
  const [activeId, setActiveId]       = useState<string | null>(null);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState<string | null>(null);
  const [showResults, setShowResults] = useState(false);

  useEffect(() => {
    if (!query) return;
    let cancelled = false;

    const search = async () => {
      setLoading(true);
      setError(null);
      setResults([]);
      setActiveId(null);

      if (!API_KEY) {
        setError('YouTube API key not configured. Add VITE_YOUTUBE_API_KEY to .env');
        setLoading(false);
        return;
      }

      try {
        const params = new URLSearchParams({
          part: 'snippet',
          q: query,
          type: 'video',
          maxResults: '6',
          key: API_KEY,
        });
        const resp = await fetch(`${SEARCH_URL}?${params}`);
        if (!resp.ok) {
          const data = await resp.json().catch(() => ({}));
          throw new Error(data.error?.message ?? `YouTube API error ${resp.status}`);
        }
        const data = await resp.json();
        if (cancelled) return;

        const items: VideoResult[] = (data.items ?? []).map((item: any) => ({
          videoId:      item.id.videoId,
          title:        item.snippet.title,
          channelTitle: item.snippet.channelTitle,
          thumbnail:    item.snippet.thumbnails?.medium?.url ?? item.snippet.thumbnails?.default?.url,
        }));

        setResults(items);
        if (items.length > 0) setActiveId(items[0].videoId);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Search failed');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    search();
    return () => { cancelled = true; };
  }, [query]);

  const active = results.find(r => r.videoId === activeId);
  const youtubeSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3 }}
      className="mt-2 rounded-xl overflow-hidden border border-border/50 bg-card/50"
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border/30 bg-muted/30">
        <Music className="w-3.5 h-3.5 text-primary shrink-0" />
        <span className="text-xs text-muted-foreground font-mono truncate flex-1">{query}</span>
        {results.length > 1 && (
          <button
            onClick={() => setShowResults(v => !v)}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors shrink-0"
          >
            {results.length} results
            {showResults ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        )}
        <a
          href={youtubeSearchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-foreground hover:text-primary transition-colors shrink-0"
          title="Open in YouTube"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground text-xs">
          <Loader2 className="w-4 h-4 animate-spin" />
          Searching YouTube…
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="flex items-start gap-2 px-4 py-4 text-xs text-destructive">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Embed */}
      {!loading && !error && activeId && (
        <div className="aspect-video w-full">
          <iframe
            key={activeId}
            src={`https://www.youtube.com/embed/${activeId}?autoplay=1&rel=0`}
            className="w-full h-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            title={active?.title ?? query}
          />
        </div>
      )}

      {/* Results list (expandable) */}
      <AnimatePresence>
        {showResults && results.length > 1 && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-border/30"
          >
            <div className="max-h-56 overflow-y-auto divide-y divide-border/20">
              {results.map(r => (
                <button
                  key={r.videoId}
                  onClick={() => { setActiveId(r.videoId); setShowResults(false); }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-primary/5 transition-colors ${
                    r.videoId === activeId ? 'bg-primary/10' : ''
                  }`}
                >
                  <div className="relative shrink-0">
                    <img
                      src={r.thumbnail}
                      alt=""
                      className="w-16 h-9 object-cover rounded"
                    />
                    {r.videoId !== activeId && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/30 rounded">
                        <Play className="w-3.5 h-3.5 text-white fill-white" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-foreground font-medium line-clamp-2 leading-tight">{r.title}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{r.channelTitle}</p>
                  </div>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
