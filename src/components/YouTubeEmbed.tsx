import { motion } from 'framer-motion';
import { Music, ExternalLink } from 'lucide-react';

interface YouTubeEmbedProps {
  query: string;
}

export const YouTubeEmbed = ({ query }: YouTubeEmbedProps) => {
  const encodedQuery = encodeURIComponent(query);
  const embedUrl = `https://www.youtube.com/embed?listType=search&list=${encodedQuery}`;
  const youtubeSearchUrl = `https://www.youtube.com/results?search_query=${encodedQuery}`;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3 }}
      className="mt-2 rounded-xl overflow-hidden border border-border/50 bg-card/50"
    >
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border/30 bg-muted/30">
        <Music className="w-3.5 h-3.5 text-primary" />
        <span className="text-xs text-muted-foreground font-mono truncate flex-1">{query}</span>
        <a
          href={youtubeSearchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-foreground hover:text-primary transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
      <div className="aspect-video w-full">
        <iframe
          src={embedUrl}
          className="w-full h-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          title={`YouTube: ${query}`}
        />
      </div>
    </motion.div>
  );
};
