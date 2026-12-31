/**
 * Production art lookup. tools/import_art.py puts images into public/assets; tools/build-asset-manifest.mjs lists them
 * in art.generated.json, which is built into the game so it always matches the code. Anything missing falls back to
 * the placeholder drawings.
 */
import list from './art.generated.json';

/** [file, content hash, width, height, where the feet sit across a character image when they are off-centre (0..1)] */
type Entry = [string, string, number, number, number?];
const art = list as unknown as Record<string, Entry>;

/** Horizontal position of the feet in a character image, as a fraction of its width. */
export function footX(key: string): number {
  return art[key]?.[4] ?? 0.5;
}

export function hasArt(key: string): boolean {
  return Object.hasOwn(art, key);
}

/** The hash in the address changes only when the picture does, so a phone can keep every picture for good. */
export function artUrl(key: string): string | null {
  const a = hasArt(key) ? art[key]! : null;
  return a ? `${import.meta.env.BASE_URL}assets/${a[0]}?v=${a[1]}` : null;
}

/** Pixel size of an image, known before it has been downloaded. */
export function artSize(key: string): { width: number; height: number } | null {
  const a = hasArt(key) ? art[key]! : null;
  return a ? { width: a[2], height: a[3] } : null;
}

/** The address of every picture in this version of the game. */
export function allArtUrls(): string[] {
  return Object.keys(art).map((k) => artUrl(k)!);
}

export type Pose = 'idle' | 'walk' | 'walk2' | 'sit' | 'sleep' | 'happy';

/**
 * Texture key for a character pose. A Decorated resident uses its Decorated art for
 * every pose that has it (idle, walk, sit, sleep); happy falls back to Decorated idle.
 * Anything missing falls back to the original-form pose, then to idle.
 */
export function charKey(id: string, pose: Pose, decorated: boolean, costume: string | null = null): string | null {
  // A worn costume has its own pose set: char_<id>_costume_<name>_<pose> (costume id mopey_umbrella -> umbrella), falling back pose by pose.
  if (costume) {
    const base = `char_${id}_costume_${costumeArtName(id, costume)}_`;
    const tryPose = pose === 'happy' ? 'idle' : pose;
    if (hasArt(base + tryPose)) return base + tryPose;
    if (pose === 'walk2' && hasArt(base + 'walk')) return base + 'walk';
    if ((pose === 'walk' || pose === 'walk2') && hasArt(base + 'idle')) return base + 'idle';
  }
  // walk2 is the opposite-foot step frame; without it the walk cycle uses walk only.
  if (pose === 'walk2') {
    if (decorated && hasArt(`char_${id}_decorated_walk2`)) return `char_${id}_decorated_walk2`;
    if (!decorated && hasArt(`char_${id}_walk2`)) return `char_${id}_walk2`;
    return charKey(id, 'walk', decorated);
  }
  if (decorated) {
    const decoPose = pose === 'happy' ? 'idle' : pose;
    if (hasArt(`char_${id}_decorated_${decoPose}`)) return `char_${id}_decorated_${decoPose}`;
    if ((pose === 'idle' || pose === 'walk') && hasArt(`char_${id}_decorated_idle`)) return `char_${id}_decorated_idle`;
  }
  if (hasArt(`char_${id}_${pose}`)) return `char_${id}_${pose}`;
  if (hasArt(`char_${id}_idle`)) return `char_${id}_idle`;
  return null;
}

/** File-name part of a costume: the costume id without the resident prefix. */
export function costumeArtName(residentId: string, costumeId: string): string {
  return costumeId.startsWith(residentId + '_') ? costumeId.slice(residentId.length + 1) : costumeId;
}
