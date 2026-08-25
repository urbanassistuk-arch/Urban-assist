/**
 * Which optional art actually exists in /public, so components stop probing
 * for files that were never shipped. Before this, every category page without
 * a loop fired a 404 for `<slug>-loop-poster.webp`, and the one banner-variant
 * slot fired two more (`-banner.webp`, `-banner.svg`) on every view — seven
 * failed requests on a single pest-control page load.
 *
 * Regenerate after adding art:
 *   ls apps/customer/public/media/loops/ | sed -n 's/-loop\.mp4$//p'
 *   ls apps/customer/public/images/services/ | sed -n 's/-banner\.webp$//p'
 */

/** Category slugs with a real `<slug>-loop.mp4` + poster in /media/loops.
 *  electrical + plumbing removed 2026-08-23: their encodes were 9.7MB/9.6MB
 *  against §6's ≤2MB rule (ffmpeg unavailable to re-encode). With the slugs
 *  gone those categories render the designed card-art fallback instead of
 *  downloading 19MB of video on mobile. Restore the entries when compliant
 *  encodes land; posters are kept for that day. */
const LOOP_SLUGS = new Set(['cleaning']);

/** Category slugs with dedicated `<slug>-banner` art. None shipped yet. */
const BANNER_SLUGS = new Set<string>([]);

/** Step indexes with `images/steps/step-N.webp` shipped. None yet — until
    then StepArt renders its designed fallback without firing a 404. */
const STEP_ART = new Set<number>([]);

export const hasLoop = (slug: string) => LOOP_SLUGS.has(slug);
export const hasBanner = (slug: string) => BANNER_SLUGS.has(slug);
export const hasStepArt = (index: number) => STEP_ART.has(index);
