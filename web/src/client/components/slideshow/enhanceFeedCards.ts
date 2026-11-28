import { editShow, findSavedShow, getSavedShows, playShow } from '../../slideshow/bridge';
import type { SavedShow } from '../../slideshow/types';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgIcon(kind: 'play' | 'stack'): SVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'asyv-i');
  svg.setAttribute('width', '1em');
  svg.setAttribute('height', '1em');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const paths = kind === 'play'
    ? ['m6 3 14 9-14 9V3Z']
    : ['M2 3h20', 'M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3', 'm7 21 5-5 5 5'];
  for (const data of paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', data);
    svg.appendChild(path);
  }
  return svg;
}

/** Read a post id from React data attributes or the original onclick markup. */
function cardPostId(card: Element): number {
  const fromData = card.getAttribute('data-post-id')
    || card.getAttribute('data-id')
    || card.getAttribute('data-postid')
    || card.getAttribute('data-show-id');
  if (fromData && /^\d+$/.test(fromData.trim())) return Number(fromData.trim());
  const child = card.querySelector<HTMLElement>('[data-post-id], [data-id], [data-postid]')
    || card.closest<HTMLElement>('[data-post-id], [data-id], [data-postid], [data-show-id]');
  if (child) {
    const nested = child.getAttribute('data-post-id') || child.getAttribute('data-id')
      || child.getAttribute('data-postid') || child.getAttribute('data-show-id');
    if (nested && /^\d+$/.test(nested.trim())) return Number(nested.trim());
  }
  const onclick = card.getAttribute('onclick') || '';
  const legacy = /Modal\(\s*(\d+)/.exec(onclick) || /[{",\s]id["']?\s*:\s*["']?(\d+)/.exec(onclick);
  return legacy ? Number(legacy[1]) : 0;
}

function normalizedUrl(value: string): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw, document.baseURI);
    return `${url.pathname}${url.search}`.replace(/\/$/, '');
  } catch {
    return raw.replace(/[?#].*$/, '').replace(/^https?:\/\/[^/]+/i, '');
  }
}

/* React cards keep their post id in props rather than in the DOM. The saved
   show's cover and title are rendered on the card, so they identify it too. */
function cardShow(card: Element, byId: Map<number, SavedShow>, shows: SavedShow[]): SavedShow | undefined {
  const id = cardPostId(card);
  const byIdShow = id ? byId.get(id) : undefined;
  if (byIdShow) return byIdShow;

  const media = card.querySelector<HTMLImageElement | HTMLVideoElement>('.photo-img, .yt-preview-video, img, video');
  const cover = media ? normalizedUrl(media.getAttribute('src') || media.currentSrc) : '';
  if (cover) {
    const match = shows.find((show) => show.photos.some((photo) => normalizedUrl(photo.url) === cover));
    if (match) return match;
  }

  const title = (card.querySelector('.yt-video-title, .photo-details h4')?.textContent || '').trim();
  if (title) {
    return shows.find((show) => show.title.trim() === title);
  }
  return undefined;
}

function addBadge(frame: Element, count: number): void {
  if (frame.querySelector('.asyvsslx-badge')) return;
  const badge = document.createElement('span');
  badge.className = 'asyvsslx-badge';
  badge.appendChild(svgIcon('stack'));
  badge.appendChild(document.createTextNode(` SLIDESHOW ${count}`));
  frame.appendChild(badge);
}

function addChip(
  frame: Element,
  text: string,
  title: string,
  extraClass: string,
  action: () => void,
): void {
  if (frame.querySelector(`.${extraClass || 'asyvsslx-chip'}`)) return;
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = `asyvsslx-chip${extraClass ? ` ${extraClass}` : ''}`;
  chip.title = title;
  chip.appendChild(svgIcon(extraClass ? 'stack' : 'play'));
  chip.appendChild(document.createTextNode(` ${text}`));
  chip.addEventListener('click', (event) => {
    event.stopPropagation();
    event.preventDefault();
    action();
  });
  frame.appendChild(chip);
}

/**
 * Adds the legacy SLIDESHOW badge and Play/Edit chips to a rendered feed.
 * Safe to call repeatedly and safe to call before any shows have loaded.
 * Returns the number of cards touched in this pass.
 */
export function enhanceFeedCards(root?: ParentNode | null): number {
  if (typeof document === 'undefined') return 0;
  const scope = root || document;
  const shows = getSavedShows();
  if (!shows.length) return 0;
  const byId = new Map(shows.map((show) => [show.id, show]));
  let enhanced = 0;

  const photoCards = scope.querySelectorAll<HTMLElement>('#mainContentArea .photo-exhibition-card');
  const photoList = photoCards.length ? photoCards : scope.querySelectorAll<HTMLElement>('.photo-exhibition-card');
  photoList.forEach((card) => {
    if (card.dataset.asyvsslxDone === '1') return;
    const show = cardShow(card, byId, shows);
    if (!show) return;
    const frame = card.querySelector<HTMLElement>('.photo-frame');
    if (!frame) return;
    card.dataset.asyvsslxDone = '1';
    enhanced += 1;
    addBadge(frame, show.photos.length);
    addChip(
      frame,
      'Play',
      `Play this saved slideshow (${show.photos.length} photos)`,
      '',
      () => playShow(show.id),
    );
  });

  const videoCards = scope.querySelectorAll<HTMLElement>('#mainContentArea .yt-video-card');
  const videoList = videoCards.length ? videoCards : scope.querySelectorAll<HTMLElement>('.yt-video-card');
  videoList.forEach((card) => {
    const show = cardShow(card, byId, shows);
    if (!show || !findSavedShow(show.id)) return;
    // Only exported shows (long videos) get the Edit chip; image cards above
    // already own a Play chip.
    const frame = card.querySelector<HTMLElement>('.yt-thumb-container');
    if (!frame) return;
    if (card.dataset.asyvsslxDoneVideo === '1') return;
    card.dataset.asyvsslxDoneVideo = '1';
    enhanced += 1;
    addChip(
      frame,
      'Edit show',
      `Open this exported show in the Slideshow Studio and edit it again (${show.photos.length} photos)`,
      'asyvsslx-chip-video',
      () => editShow(show.id),
    );
  });

  return enhanced;
}
