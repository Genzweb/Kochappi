import { useEffect } from 'react';

interface SpatialNavigationOptions {
  enabled: boolean;
  onBack?: () => void;
  scopeSelector?: string;
}

function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  return (el as HTMLElement).isContentEditable;
}

function isElementVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  const style = window.getComputedStyle(el);
  return style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0;
}

/**
 * 10-foot Smart TV / D-pad spatial navigation hook.
 * Moves focus geometrically across all `[data-focusable="true"]` elements using Arrow keys,
 * and invokes `onBack` on Escape / Backspace when not focused inside a text input.
 */
export function useSpatialNavigation({
  enabled,
  onBack,
  scopeSelector,
}: SpatialNavigationOptions): void {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;

      if (event.key === 'Escape' || (event.key === 'Backspace' && !isEditableElement(active))) {
        if (onBack) {
          event.preventDefault();
          onBack();
        }
        return;
      }

      if (
        event.key !== 'ArrowUp' &&
        event.key !== 'ArrowDown' &&
        event.key !== 'ArrowLeft' &&
        event.key !== 'ArrowRight'
      ) {
        return;
      }

      // Allow cursor movement inside text inputs unless pressing Up/Down to escape input
      if (isEditableElement(active)) {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          return;
        }
      }

      const root: Document | Element =
        (scopeSelector ? document.querySelector(scopeSelector) : null) ?? document;
      const candidates = Array.from(
        root.querySelectorAll<HTMLElement>('[data-focusable="true"]:not([disabled])')
      ).filter(isElementVisible);

      if (candidates.length === 0) return;

      event.preventDefault();

      // If nothing focusable is active yet, focus the first candidate inside scope
      if (!active || !candidates.includes(active)) {
        candidates[0].focus({ preventScroll: true });
        candidates[0].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        return;
      }

      const currentRect = active.getBoundingClientRect();
      const cx = currentRect.left + currentRect.width / 2;
      const cy = currentRect.top + currentRect.height / 2;

      let bestCandidate: HTMLElement | null = null;
      let bestScore = Number.POSITIVE_INFINITY;

      for (const candidate of candidates) {
        if (candidate === active) continue;
        const rect = candidate.getBoundingClientRect();
        const tx = rect.left + rect.width / 2;
        const ty = rect.top + rect.height / 2;
        const dx = tx - cx;
        const dy = ty - cy;

        let primary = 0;
        let secondary = 0;

        if (event.key === 'ArrowRight') {
          if (dx <= 6) continue;
          primary = dx;
          secondary = Math.abs(dy);
        } else if (event.key === 'ArrowLeft') {
          if (dx >= -6) continue;
          primary = -dx;
          secondary = Math.abs(dy);
        } else if (event.key === 'ArrowDown') {
          if (dy <= 6) continue;
          primary = dy;
          secondary = Math.abs(dx);
        } else if (event.key === 'ArrowUp') {
          if (dy >= -6) continue;
          primary = -dy;
          secondary = Math.abs(dx);
        }

        // Strongly favor alignment along the navigation axis for predictable TV rail movement
        const score = primary + secondary * 2.6;
        if (score < bestScore) {
          bestScore = score;
          bestCandidate = candidate;
        }
      }

      if (bestCandidate) {
        bestCandidate.focus({ preventScroll: true });
        bestCandidate.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, onBack, scopeSelector]);
}
