import type { SyntheticEvent } from 'react';

/** Stops copying, cutting or dragging quiz questions and choices out of the page (2026-12-15). */
export function blockCopy(e: SyntheticEvent): void {
  e.preventDefault();
}
