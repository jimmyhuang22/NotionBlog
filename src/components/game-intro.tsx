/** Paragraphs are separated by a blank line; a single line break stays a line break inside its paragraph. */
export function introParagraphs(text: string): string[] {
  return text.split(/\n\s*\n/u).map(part => part.trim()).filter(Boolean);
}

/**
 * The game's story on its art (1丙, 2026-12-07): shown in full over the bottom-left spotlight gradient without a dark
 * box or expand toggle (summaries are kept concise by the owner).
 */
export function GameIntro({ text }: { text: string }) {
  const paragraphs = introParagraphs(text);
  if (!paragraphs.length) return null;
  return (
    <div className="game-intro">
      <div className="game-intro__body">
        {paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      </div>
    </div>
  );
}
