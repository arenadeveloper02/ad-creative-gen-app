import { layoutCopyNote, logoZoneNote } from '@/lib/ad-zones';
import type { Layout } from '@/lib/platforms';

export interface ImagePromptInput {
  description: string;
  sceneNote: string;
  goal: string;
  brandName: string;
  product: string;
  platform: string;
  format: string;
  audience: string;
  tone: string;
  visualStyle: string;
  avoid: string;
  c1: string;
  c2: string;
  c3: string;
  layout: Layout;
  hasLogo: boolean;
  hasReferences: boolean;
  fontNames?: string[];
  variant: number;
}

const STYLE_NOTES: Record<string, string> = {
  'Clean / minimal': 'clean minimal composition, generous negative space, soft studio light, one clear subject',
  'Product shot': 'hero product photograph, sharp focus on the product, premium studio lighting, subtle reflections',
  'Lifestyle photo': 'candid lifestyle photograph of real people using the product, natural light, authentic setting',
  'Gradient / abstract': 'abstract gradient backdrop with smooth flowing shapes, depth and glow, no people',
  Illustration: 'flat vector illustration, bold simple shapes, consistent line weight, friendly characters',
  'Bold typography': 'graphic poster composition with strong geometric blocks and high contrast, space reserved for large type',
};

const TONE_NOTES: Record<string, string> = {
  Professional: 'confident, polished, corporate-friendly mood',
  Bold: 'high-energy, dramatic contrast, striking angles',
  Friendly: 'warm, approachable, smiling, soft colours',
  Playful: 'fun, bright, dynamic, a touch of humour',
  Premium: 'luxurious, refined, dark tones with metallic accents',
  Urgent: 'punchy, time-sensitive feel, strong focal point',
};

const VARIANT_NOTES = [
  'close framing, eye-level camera',
  'same scene and people as a campaign twin, slightly wider framing, same eye-level camera, same professional lighting',
  'same campaign world, three-quarter view, same lighting family and colour grade as the lead shot',
  'same campaign world, modest tighter crop, same lighting family and colour grade as the lead shot',
];

/** The brief, platform, brand and layout turned into one precise image prompt. */
export function buildImagePrompt(input: ImagePromptInput): string {
  const product = input.product || input.brandName || 'the product';
  const lines: string[] = [];
  lines.push(`Professional B2B advertising photograph for ${product}${input.brandName ? ` by ${input.brandName}` : ''}. Credible, polished, and made for a business buyer.`);
  if (input.description) lines.push(`What the user wants: ${input.description}. Follow this for the offer and for the picture: people, setting, background, and lighting.`);
  if (input.sceneNote) lines.push(`Scene the user asked for: ${input.sceneNote}. This controls the setting, background, and lighting.`);
  lines.push(`Campaign goal: ${input.goal}. Platform: ${input.platform}, ${input.format} placement.`);
  if (input.audience) lines.push(`Audience: ${input.audience}. Show working professionals, not a consumer lifestyle.`);
  lines.push(`Visual style: ${STYLE_NOTES[input.visualStyle] ?? input.visualStyle}.`);
  lines.push(`Mood: ${TONE_NOTES[input.tone] ?? input.tone}.`);
  // Brand hexes are for tiny accents only. Listing them made Version B wash the
  // whole background in a brand tint — keep the grade photographic for every version.
  if (input.variant >= 1) {
    lines.push(
      'Do not use brand palette as a background wash, colour grade, gel, haze, or overlay. Background, walls, sky, floors, and ambient light must stay natural photographic colour — same white balance as a real commercial photo. Brand colours may appear only on tiny product UI chips or small props, never as a scene tint.',
    );
  } else {
    lines.push(
      `Brand colours ${input.c1}, ${input.c2}, and ${input.c3} are accents only — product UI, small clothing details, or graphic shapes. Keep skin, faces, clothes, cars, and the room in natural photographic colour. Do not wash, grade, or overlay the whole frame in purple, magenta, pink, violet, or any single brand tint.`,
    );
  }
  lines.push('Colour grade must look like a real commercial photo: neutral white balance, clean daylight or soft office light, no neon haze, no colour gel, no duotone, no heavy Instagram filter, no brand-coloured atmosphere.');
  lines.push(`Composition: ${layoutCopyNote(input.layout)}. ${VARIANT_NOTES[input.variant % VARIANT_NOTES.length]}.`);
  if (input.variant >= 1) {
    lines.push(
      'This is another version in the same campaign as Version A. Match Version A quality: sharp focus, natural colours, same people, product, setting, and lighting family. Change only camera distance or angle slightly. Never introduce unusual colour casts or a brand-tinted background.',
    );
  }
  if (input.hasReferences) lines.push('Match the look, palette and art direction of the attached reference creatives the user chose for this ad.');
  if (input.hasLogo) {
    // Logo is composited by the app; the model must leave that corner empty so text and mark never collide.
    lines.push(`Leave ${logoZoneNote(input.layout)} empty and quiet — the brand logo is composited later and must not appear in this photograph.`);
  }
  if (input.fontNames && input.fontNames.length > 0) {
    lines.push(`Brand type feel should echo these font names (do not render letters): ${input.fontNames.join(', ')}.`);
  }
  lines.push('Keep the reserved text area free of logos, signage, screens with lettering, faces, and busy detail so overlaid text stays readable.');
  lines.push('Photorealistic, high detail, commercial quality, correct anatomy and product proportions.');
  lines.push('Do not render any words, letters, captions, watermarks, logos or UI; text and the brand mark are added separately.');
  if (input.avoid) lines.push(`Avoid: ${input.avoid}.`);
  return lines.join('\n').slice(0, 4000);
}
