/** Load artifact bytes as UTF-8 from inline DB column or R2. */

export async function readArtifactUtf8(
  artifact: { content: string | null; r2_key: string | null },
  bucket: R2Bucket
): Promise<string> {
  if (artifact.r2_key) {
    const obj = await bucket.get(artifact.r2_key);
    if (!obj) throw new Error(`R2 object not found: ${artifact.r2_key}`);
    return obj.text();
  }
  if (artifact.content != null && artifact.content !== '') {
    return artifact.content;
  }
  throw new Error('artifact has no inline content and no r2_key');
}
