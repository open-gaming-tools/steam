// A press nobody made: what the client shows anew may be told of a button that was used in what
// stood there before. The first press of that button is used up while it is too early for anybody
// to have answered what they see, and the next one counts.
import { RECORDED_CODES } from "./button-codes";
import { memberOf } from "./client-reads";

/** What the client tells of a button pressed or held. */
export const PRESS = "vgp_onbuttondown";

/** A field of what an event tells. */
export const detailOf = (event: Event, name: string): unknown =>
  memberOf(memberOf(event, "detail"), name);

// How long after something shows a press is too early to answer it.
const EARLY = 150;

/** Whether something shown at that time, in milliseconds, is too new for a press to answer it. */
export const isEarly = (shownAt: number, now: number): boolean =>
  now >= shownAt && now - shownAt < EARLY;

/** Hears a press from wherever it is told; answers whether it was used up. */
export type StrayPress = (event: Event) => boolean;

/**
 * Uses up the first press of a button, with what it repeats while held, if `isStray` answers so.
 * Another button pressed before it, but for A, which moves nothing, tells somebody is there, and
 * it goes through.
 */
export function strayPressOf(button: unknown, isStray: (event: Event) => boolean): StrayPress {
  let isOver = false;
  let isHeld = false;
  const isOther = (pressed: unknown) => pressed !== button && pressed !== RECORDED_CODES.OK;
  const isUsedUp = (event: Event, isNew: boolean): boolean => {
    if (!isNew) return isHeld;
    isHeld = !isOver && isStray(event);
    isOver ||= isHeld;
    return isHeld;
  };
  return (event) => {
    const isNew = detailOf(event, "is_repeat") === false;
    const code = detailOf(event, "button");
    isOver ||= isNew && isOther(code);
    if (code !== button || !isUsedUp(event, isNew)) return false;
    event.preventDefault();
    event.stopImmediatePropagation();
    return true;
  };
}

/** Hears the presses in a document before anything in it; answers the remover. */
export function hearingPresses(page: Document, heard: (event: Event) => void): () => void {
  page.addEventListener(PRESS, heard, true);
  return () => page.removeEventListener(PRESS, heard, true);
}

/** Uses up the stray A of a page shown now in a document; answers the remover. */
export function usingUpPageStray(page: Document, clock: () => number): () => void {
  const shownAt = clock();
  return hearingPresses(
    page,
    strayPressOf(RECORDED_CODES.OK, () => isEarly(shownAt, clock())),
  );
}
