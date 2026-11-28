/**
 * FELIX brand asset configuration — Stage 3.5D-2.
 *
 * LOGO: the official horizontal lockup (fox mark + FELIX wordmark) ships as
 * `felix-logo-black.png`. It is a complete single asset and must be rendered as
 * a whole — never split into mark-only or wordmark-only pieces, never placed on
 * a white card, and never re-drawn.
 *
 * HERO: the Home hero uses a CSS-built pearl sculpture stage (BrandVisual), not
 * an image. `hero-fox.png` is intentionally kept in this folder but is no longer
 * referenced by any render path.
 */

import felixLogoBlack from './felix-logo-black.png';

/** Complete horizontal lockup: black fox outline + FELIX wordmark. */
export const LOGO_IMAGE_SRC: string = felixLogoBlack;

/** Intrinsic ratio of the lockup asset (2010 x 730). */
export const LOGO_IMAGE_RATIO = 2010 / 730;

export const BRAND = {
  name: 'FELIX',
  tagline: 'PerpDEX',
  accent: '#2b62ff',
} as const;
