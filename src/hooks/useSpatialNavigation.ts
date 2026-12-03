import { useEffect } from 'react';

interface SpatialNavigationOptions {
  enabled: boolean;
  onBack?: () => void;
  scopeSelector?: string;
  autoFocusKey?: string;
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
 * Android TV & 10-foot Smart TV spatial D-pad navigation engine.
 * - Supports Arrow keys, DPAD_CENTER ('Select'), Back / GoBack / BrowserBack / Escape
 * - Smoothly glides horizontal rails and centers vertical rows like Netflix TV
 * - Auto-focuses primary CTA when modals/views open in TV mode
 */
export function useSpatialNavigation({
  enabled,
  onBack,
  scopeSelector,
  autoFocusKey,
}: SpatialNavigationOptions): void {
  // Auto-focus primary action inside newly opened modal/drawer if user is navigating with keyboard/remote
  useEffect(() => {
    if (!enabled || !scopeSelector) return;
    const timer = window.setTimeout(() => {
      const root = document.querySelector(scopeSelector);
      if (!root) return;
      const target =
        root.querySelector<HTMLElement>('[data-auto-focus="true"]:not([disabled])') ??
        root.querySelector<HTMLElement>('[data-focusable="true"]:not([disabled])');
      if (target && isElementVisible(target)) {
        target.focus({ preventScroll: true });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [enabled, scopeSelector, autoFocusKey]);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;

      // Android TV Back button aliases
      if (
        event.key === 'Escape' ||
        event.key === 'GoBack' ||
        event.key === 'BrowserBack' ||
        (event.key === 'Backspace' && !isEditableElement(active))
      ) {
        if (onBack) {
          event.preventDefault();
          onBack();
        }
        return;
      }

      // Android TV DPAD_CENTER ('Select') triggers click cleanly
      if (event.key === 'Select' && active && active.getAttribute('data-focusable') === 'true') {
        event.preventDefault();
        active.click();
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

      if (!active || !candidates.includes(active)) {
        const preferred =
          candidates.find((c) => c.getAttribute('data-auto-focus') === 'true') ?? candidates[0];
        preferred.focus({ preventScroll: true });
        preferred.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
        return;
      }

      const currentRect = active.getBoundingClientRect();
      const cx = currentRect.left + currentRect.width / 2;
      const cy = currentRect.top + currentRect.height / 2;
      const currentRail = active.closest<HTMLElement>('[data-rail-id]')?.dataset.railId;

      let bestCandidate: HTMLElement | null = null;
      let bestScore = Number.POSITIVE_INFINITY;

      for (const candidate of candidates) {
        if (candidate === active) continue;
        const rect = candidate.getBoundingClientRect();
        const tx = rect.left + rect.width / 2;
        const ty = rect.top + rect.height / 2;
        const dx = tx - cx;
        const dy = ty - cy;
        const candidateRail = candidate.closest<HTMLElement>('[data-rail-id]')?.dataset.railId;

        let primary = 0;
        let secondary = 0;

        if (event.key === 'ArrowRight') {
          if (dx <= 6) continue;
          // Strongly stay inside the same horizontal Netflix rail when moving Left/Right
          if (currentRail && candidateRail && currentRail !== candidateRail) continue;
          primary = dx;
          secondary = Math.abs(dy);
        } else if (event.key === 'ArrowLeft') {
          if (dx >= -6) continue;
          if (currentRail && candidateRail && currentRail !== candidateRail) continue;
          primary = -dx;
          secondary = Math.abs(dy);
        } else if (event.key === 'ArrowDown') {
          if (dy <= 6) continue;
          if (currentRail && candidateRail === currentRail) continue;
          primary = dy;
          secondary = Math.abs(dx);
        } else if (event.key === 'ArrowUp') {
          if (dy >= -6) continue;
          if (currentRail && candidateRail === currentRail) continue;
          primary = -dy;
          secondary = Math.abs(dx);
        }

        const crossWeight =
          event.key === 'ArrowLeft' || event.key === 'ArrowRight' ? 3.2 : 1.6;
        const score = primary + secondary * crossWeight;
        if (score < bestScore) {
          bestScore = score;
          bestCandidate = candidate;
        }
      }

      if (bestCandidate) {
        bestCandidate.focus({ preventScroll: true });
        bestCandidate.scrollIntoView({
          behavior: 'smooth',
          block: event.key === 'ArrowUp' || event.key === 'ArrowDown' ? 'center' : 'nearest',
          inline: 'center',
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, onBack, scopeSelector]);
}
