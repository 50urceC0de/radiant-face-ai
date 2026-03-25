/**
 * Maps conversation context to available animation files.
 * Analyzes both user and AI messages to pick the best animation.
 */

export type AnimationChoice = {
  url: string;
  label: string;
};

const ANIMATIONS = {
  none:       { url: 'none',                                              label: 'Idle' },
  dancing:    { url: '/animation/Dancing.glb',                            label: 'Dancing' },
  dismiss:    { url: '/animation/Dismissing-Gesture.glb',                 label: 'Dismissing' },
  catwalk:    { url: '/animation/Catwalk-Walk-Forward-HighKnees.glb',     label: 'Walking' },
  idleTwist:  { url: '/animation/Catwalk-Idle-To-Twist-R.glb',           label: 'Idle Twist' },
  climbing:   { url: '/animation/Climbing-To-Top.glb',                    label: 'Climbing' },
  block:      { url: '/animation/Body-Block.glb',                         label: 'Blocking' },
  centerBlock:{ url: '/animation/Center-Block.glb',                       label: 'Center Block' },
  rifle:      { url: '/animation/Block-With-Rifle.glb',                   label: 'Rifle Block' },
} as const;

type AnimKey = keyof typeof ANIMATIONS;

/** Keyword → animation mapping (order matters, first match wins per keyword group) */
const KEYWORD_MAP: { patterns: RegExp[]; anim: AnimKey; score: number }[] = [
  // Music / dance / party
  {
    patterns: [
      /\b(danc(e|ing)|music|song|sing(ing)?|party|groove|beat|rhythm|dj|disco|club|rave|celebrate|celebration|festival|concert|playlist|hip\s?hop|rock|pop|jazz|salsa|tango|waltz|ballet|choreograph)/i,
      /🎵|🎶|🎤|🎧|💃|🕺|🎼|🎸|🥁/,
    ],
    anim: 'dancing',
    score: 3,
  },
  // Dismissal / no / disagree / goodbye
  {
    patterns: [
      /\b(no\b|nah|dismiss|disagree|reject|refuse|whatever|bye|goodbye|go away|leave|stop|don'?t|nope|never mind)/i,
      /👋|✋|🙅/,
    ],
    anim: 'dismiss',
    score: 2,
  },
  // Walking / travel / movement
  {
    patterns: [
      /\b(walk(ing)?|stroll|travel(ing)?|journey|move|moving|running|run|jog|exercise|workout|fitness|step|hik(e|ing)|wander|roam|path|road|adventure)/i,
      /🚶|🏃|🧳|✈️|🗺️/,
    ],
    anim: 'catwalk',
    score: 2,
  },
  // Climbing / achievement / success
  {
    patterns: [
      /\b(climb(ing)?|mountain|summit|peak|top|height|achieve|success|goal|accomplish|rise|ascend|progress|level up|upgrade|grow(th)?|milestone|overcome)/i,
      /🧗|⛰️|🏔️|🏆|🎯|📈/,
    ],
    anim: 'climbing',
    score: 2,
  },
  // Defense / protection / fighting
  {
    patterns: [
      /\b(fight(ing)?|defend|protect|block|shield|guard|battle|war|combat|attack|sword|weapon|armor|army|soldier|martial|karate|boxing|punch|kick)/i,
      /⚔️|🛡️|🥊|💪/,
    ],
    anim: 'block',
    score: 2,
  },
  // Shooting / guns / action
  {
    patterns: [
      /\b(shoot(ing)?|gun|rifle|sniper|bullet|aim|target|fire(arm)?|fps|call of duty|counter.?strike|fortnite|pubg|battlefield|tactical|military)/i,
      /🔫|🎯/,
    ],
    anim: 'rifle',
    score: 2,
  },
  // Thinking / pondering (gentle idle twist)
  {
    patterns: [
      /\b(think(ing)?|ponder|consider|wonder|hmm|curious|interesting|perspective|reflect|meditat(e|ion)|contemplate|philosophi)/i,
      /🤔|💭/,
    ],
    anim: 'idleTwist',
    score: 1,
  },
];

/**
 * Detect the best animation based on conversation text.
 * Analyzes the last AI response + user message combined.
 */
export function detectAnimation(text: string): AnimationChoice {
  const scores: Partial<Record<AnimKey, number>> = {};

  for (const { patterns, anim, score } of KEYWORD_MAP) {
    for (const regex of patterns) {
      const matches = text.match(new RegExp(regex, 'gi'));
      if (matches) {
        scores[anim] = (scores[anim] ?? 0) + matches.length * score;
      }
    }
  }

  let bestAnim: AnimKey = 'none';
  let bestScore = 0;
  for (const [anim, score] of Object.entries(scores) as [AnimKey, number][]) {
    if (score > bestScore) {
      bestAnim = anim;
      bestScore = score;
    }
  }

  return ANIMATIONS[bestAnim];
}

/** Idle animation to play when no conversation activity */
export const IDLE_ANIMATION = ANIMATIONS.idleTwist;

/** No animation */
export const NO_ANIMATION = ANIMATIONS.none;
