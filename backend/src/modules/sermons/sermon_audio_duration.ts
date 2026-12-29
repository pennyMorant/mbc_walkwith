/**
 * How long a sermon's audio plays, read from the file. 0 when the file does
 * not say: it still plays, but its progress has no end to reach.
 */
export async function audioDurationSeconds(buffer: Buffer, mimeType: string) {
  let reason: unknown = "the file does not say";
  try {
    // Imported here and not at the top: in the packed program a part of the
    // library never starts otherwise, and every length would read as 0.
    const { parseBuffer } = await import("music-metadata");
    const { format } = await parseBuffer(
      buffer,
      { mimeType, size: buffer.length },
      { duration: true, skipCovers: true }
    );
    if (format.duration) {
      return Math.max(0, Math.round(format.duration));
    }
  } catch (error) {
    reason = error;
  }
  console.warn(`The length of a sermon's audio (${mimeType}) is unknown:`, reason);
  return 0;
}
