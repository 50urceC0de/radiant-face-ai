export type Expression = 'neutral' | 'happy' | 'surprised' | 'thinking' | 'concerned';

const patterns: Record<Expression, RegExp[]> = {
  happy: [
    /\b(great|wonderful|love|glad|happy|awesome|fantastic|amazing|excellent|delighted|joy|exciting|fun|beautiful|brilliant|perfect|thank|appreciate)\b/i,
    /[!]{1,}/,
    /😊|😄|🎉|❤️|👍/,
  ],
  surprised: [
    /\b(wow|whoa|incredible|unbelievable|shocking|really|no way|amazing|oh my|seriously|unexpected|remarkable)\b/i,
    /[!?]{2,}/,
    /😮|😲|🤯/,
  ],
  thinking: [
    /\b(think|consider|hmm|perhaps|maybe|interesting|perspective|ponder|wonder|curious|angle|explore|implications|reflect|deeper)\b/i,
    /\.\.\./,
    /🤔|💭/,
  ],
  concerned: [
    /\b(sorry|unfortunately|difficult|hard|sad|worried|concern|problem|issue|trouble|afraid|regret)\b/i,
    /😟|😢|😔/,
  ],
  neutral: [],
};

export function detectExpression(text: string): Expression {
  const scores: Record<Expression, number> = {
    neutral: 0,
    happy: 0,
    surprised: 0,
    thinking: 0,
    concerned: 0,
  };

  for (const [expression, regexes] of Object.entries(patterns) as [Expression, RegExp[]][]) {
    for (const regex of regexes) {
      const matches = text.match(new RegExp(regex, 'gi'));
      if (matches) scores[expression] += matches.length;
    }
  }

  let best: Expression = 'neutral';
  let bestScore = 0;
  for (const [expr, score] of Object.entries(scores) as [Expression, number][]) {
    if (score > bestScore) {
      best = expr;
      bestScore = score;
    }
  }

  return best;
}
