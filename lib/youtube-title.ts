const MAX_YT_TITLE = 100;

/**
 * Builds a YouTube title (<= 100 chars) from an optional explicit title or caption.
 * Preserves complete `#hashtags` and crops text at word boundaries without cutting `#` tags.
 */
export function buildYouTubeTitle(caption: string, explicitTitle?: string): string {
  const custom = explicitTitle?.trim();
  if (custom) {
    return cropAtWordBoundary(custom, MAX_YT_TITLE);
  }

  const normalized = caption.replace(/\s+/g, " ").trim();
  if (!normalized) return "Untitled Video";
  if (normalized.length <= MAX_YT_TITLE) return normalized;

  const tokens = normalized.split(" ");
  const hashtags = tokens.filter((t) => t.startsWith("#") && t.length > 1);
  const words = tokens.filter((t) => !(t.startsWith("#") && t.length > 1));

  if (hashtags.length === 0) {
    return cropAtWordBoundary(normalized, MAX_YT_TITLE);
  }

  // Keep as many complete hashtags as fit while leaving room for caption context (if words exist)
  const minWordsBudget = words.length > 0 ? Math.min(35, words[0].length + 1) : 0;
  const maxHashtagBudget = MAX_YT_TITLE - minWordsBudget;

  const keptHashtags: string[] = [];
  let hashtagLen = 0;
  for (const tag of hashtags) {
    const addLen = keptHashtags.length === 0 ? tag.length : tag.length + 1;
    if (hashtagLen + addLen <= maxHashtagBudget) {
      keptHashtags.push(tag);
      hashtagLen += addLen;
    }
  }

  const hashtagStr = keptHashtags.join(" ");
  if (words.length === 0) {
    return hashtagStr || hashtags[0].slice(0, MAX_YT_TITLE);
  }

  const wordBudget = hashtagStr ? MAX_YT_TITLE - hashtagStr.length - 1 : MAX_YT_TITLE;
  const wordStr = cropAtWordBoundary(words.join(" "), wordBudget);

  if (!wordStr) return hashtagStr || cropAtWordBoundary(normalized, MAX_YT_TITLE);
  return hashtagStr ? `${wordStr} ${hashtagStr}` : wordStr;
}

function cropAtWordBoundary(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (maxLen <= 0) return "";
  if (clean.length <= maxLen) return clean;

  const words = clean.split(" ");
  let out = "";
  for (const w of words) {
    const next = out ? `${out} ${w}` : w;
    if (next.length > maxLen) break;
    out = next;
  }
  return out || clean.slice(0, maxLen);
}
