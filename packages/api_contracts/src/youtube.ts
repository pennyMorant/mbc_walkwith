/** The id of a YouTube video a link opens, or null for any other link. */
export function youtubeVideoId(link: string): string | null {
  if (!URL.canParse(link)) return null;
  const url = new URL(link);
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^(www|m)\./, "");
  const [first, second] = url.pathname.split("/").filter(Boolean);
  const id =
    host === "youtu.be"
      ? first
      : host !== "youtube.com"
        ? null
        : first === "watch"
          ? url.searchParams.get("v")
          : first && ["live", "shorts", "embed"].includes(first)
            ? second
            : null;
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

/** Whether a link opens a YouTube channel: its handle, name or id. */
export function isYoutubeChannelLink(link: string): boolean {
  if (!URL.canParse(link)) return false;
  const url = new URL(link);
  const [first, second] = url.pathname.split("/").filter(Boolean);
  return (
    url.protocol === "https:" &&
    url.hostname.replace(/^(www|m)\./, "") === "youtube.com" &&
    (/^@./.test(first ?? "") ||
      (["channel", "c", "user"].includes(first ?? "") && Boolean(second)))
  );
}
