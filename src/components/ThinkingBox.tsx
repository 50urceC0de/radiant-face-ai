import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Globe, Search, FileText, CheckCircle2, Loader2, ExternalLink, ArrowRight } from 'lucide-react';

interface SearchStep {
  id: string;
  type: 'searching' | 'visiting' | 'reading' | 'done';
  label: string;
  url?: string;
  status: 'active' | 'complete' | 'pending';
}

interface ThinkingBoxProps {
  isActive: boolean;
  query?: string;
}

const FAKE_SITES = [
  { name: 'Google Search', url: 'google.com/search', icon: '🔍' },
  { name: 'Wikipedia', url: 'en.wikipedia.org', icon: '📚' },
  { name: 'Stack Overflow', url: 'stackoverflow.com', icon: '💻' },
  { name: 'MDN Web Docs', url: 'developer.mozilla.org', icon: '📖' },
  { name: 'GitHub', url: 'github.com', icon: '🐙' },
  { name: 'Medium', url: 'medium.com', icon: '📝' },
  { name: 'Dev.to', url: 'dev.to', icon: '👩‍💻' },
  { name: 'Reddit', url: 'reddit.com', icon: '🟠' },
];

const getRandomSites = (count: number) => {
  const shuffled = [...FAKE_SITES].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
};

export const ThinkingBox = ({ isActive, query }: ThinkingBoxProps) => {
  const [steps, setSteps] = useState<SearchStep[]>([]);
  const [currentUrl, setCurrentUrl] = useState('');
  const [progress, setProgress] = useState(0);
  const [typingText, setTypingText] = useState('');
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sitesRef = useRef(getRandomSites(3));

  useEffect(() => {
    if (!isActive) {
      setSteps([]);
      setCurrentUrl('');
      setProgress(0);
      setTypingText('');
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }

    sitesRef.current = getRandomSites(3);
    const sites = sitesRef.current;
    const searchQuery = query || 'Searching for information...';

    // Step sequence with timings
    const sequence: { step: SearchStep; delay: number; url?: string; typing?: string }[] = [
      {
        step: { id: '1', type: 'searching', label: `Searching: "${searchQuery.slice(0, 40)}${searchQuery.length > 40 ? '...' : ''}"`, status: 'active' },
        delay: 0,
        url: `google.com/search?q=${encodeURIComponent(searchQuery.slice(0, 30))}`,
        typing: searchQuery.slice(0, 40),
      },
      {
        step: { id: '1', type: 'searching', label: `Searching: "${searchQuery.slice(0, 40)}${searchQuery.length > 40 ? '...' : ''}"`, status: 'complete' },
        delay: 1200,
      },
      {
        step: { id: '2', type: 'visiting', label: `Opening ${sites[0].name}`, url: sites[0].url, status: 'active' },
        delay: 1600,
        url: sites[0].url,
      },
      {
        step: { id: '2', type: 'reading', label: `Reading ${sites[0].name}...`, url: sites[0].url, status: 'active' },
        delay: 2800,
      },
      {
        step: { id: '2', type: 'reading', label: `Read ${sites[0].name}`, url: sites[0].url, status: 'complete' },
        delay: 4000,
      },
      {
        step: { id: '3', type: 'visiting', label: `Opening ${sites[1].name}`, url: sites[1].url, status: 'active' },
        delay: 4400,
        url: sites[1].url,
      },
      {
        step: { id: '3', type: 'reading', label: `Reading ${sites[1].name}...`, url: sites[1].url, status: 'active' },
        delay: 5400,
      },
      {
        step: { id: '3', type: 'reading', label: `Read ${sites[1].name}`, url: sites[1].url, status: 'complete' },
        delay: 6800,
      },
      {
        step: { id: '4', type: 'visiting', label: `Checking ${sites[2].name}`, url: sites[2].url, status: 'active' },
        delay: 7200,
        url: sites[2].url,
      },
      {
        step: { id: '4', type: 'reading', label: `Read ${sites[2].name}`, url: sites[2].url, status: 'complete' },
        delay: 8600,
      },
      {
        step: { id: '5', type: 'done', label: 'Composing response...', status: 'active' },
        delay: 9200,
        url: '',
      },
    ];

    const timers: ReturnType<typeof setTimeout>[] = [];

    sequence.forEach(({ step, delay, url, typing }) => {
      timers.push(setTimeout(() => {
        setSteps(prev => {
          const existing = prev.findIndex(s => s.id === step.id);
          if (existing >= 0) {
            return prev.map((s, i) => i === existing ? step : s);
          }
          return [...prev, step];
        });
        if (url !== undefined) setCurrentUrl(url);
        if (typing) setTypingText(typing);
      }, delay));
    });

    // Progress bar animation
    let prog = 0;
    intervalRef.current = setInterval(() => {
      prog += Math.random() * 8 + 2;
      if (prog > 95) prog = 95;
      setProgress(prog);
    }, 500);

    return () => {
      timers.forEach(clearTimeout);
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isActive, query]);

  if (!isActive) return null;

  const getStepIcon = (step: SearchStep) => {
    if (step.status === 'complete') return <CheckCircle2 className="w-3 h-3 text-green-400" />;
    switch (step.type) {
      case 'searching': return <Search className="w-3 h-3 text-primary animate-pulse" />;
      case 'visiting': return <Globe className="w-3 h-3 text-primary animate-spin" />;
      case 'reading': return <FileText className="w-3 h-3 text-accent animate-pulse" />;
      case 'done': return <Loader2 className="w-3 h-3 text-primary animate-spin" />;
      default: return <Loader2 className="w-3 h-3 text-muted-foreground" />;
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 8, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -8, scale: 0.96 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        className="mx-4 mb-2"
      >
        <div className="glass rounded-xl overflow-hidden">
          {/* Browser-like top bar */}
          <div className="flex items-center gap-2 px-3 py-2 border-b border-border/30 bg-muted/30">
            <div className="flex items-center gap-1">
              <div className="w-2 h-2 rounded-full bg-destructive/60" />
              <div className="w-2 h-2 rounded-full bg-yellow-500/60" />
              <div className="w-2 h-2 rounded-full bg-green-500/60" />
            </div>

            {/* URL bar */}
            <div className="flex-1 flex items-center gap-1.5 bg-background/60 rounded-md px-2 py-1 text-[10px] font-mono text-muted-foreground overflow-hidden">
              <Globe className="w-2.5 h-2.5 flex-shrink-0 text-primary/60" />
              <motion.span
                key={currentUrl}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                className="truncate"
              >
                {currentUrl || 'searching...'}
              </motion.span>
            </div>

            <div className="flex items-center gap-1 text-muted-foreground/40">
              <ExternalLink className="w-2.5 h-2.5" />
            </div>
          </div>

          {/* Search steps */}
          <div className="px-3 py-2 space-y-1.5 max-h-40 overflow-y-auto">
            <AnimatePresence>
              {steps.map((step) => (
                <motion.div
                  key={step.id + step.status}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.25 }}
                  className="flex items-center gap-2"
                >
                  {getStepIcon(step)}
                  <span className={`text-[11px] ${
                    step.status === 'complete'
                      ? 'text-muted-foreground/60 line-through'
                      : 'text-foreground/80'
                  }`}>
                    {step.label}
                  </span>
                  {step.url && step.status === 'active' && (
                    <ArrowRight className="w-2.5 h-2.5 text-primary/40 animate-pulse ml-auto" />
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {/* Progress bar */}
          <div className="h-0.5 bg-muted/30">
            <motion.div
              className="h-full bg-gradient-to-r from-primary via-accent to-primary"
              style={{ width: `${progress}%` }}
              transition={{ duration: 0.3 }}
            />
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};
