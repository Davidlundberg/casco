import { h } from './dom';

/** Oil paintings for the event cards and the end screens. Fetched and decoded at start so none pops in. */
const FOCUS: Record<string, string> = {
  masts: '50% 25%', halifax: '50% 55%', penobscot: '50% 18%', phips: '50% 55%', quake: '50% 55%',
  levy: '50% 25%', winter: '50% 50%', win: '50% 60%', loss: '50% 60%',
};
const ready = new Map<string, HTMLImageElement>();

export function preloadArt() {
  for (const [id, focus] of Object.entries(FOCUS)) {
    const img = new Image();
    img.alt = '';
    img.src = `${import.meta.env.BASE_URL}art/${id}.webp`;
    img.style.objectPosition = focus;
    img.decode().then(() => ready.set(id, img), () => {});
  }
}

/** null while a painting is missing or not yet decoded: the card is then laid out without one */
export function painting(id: string): HTMLElement | null {
  const img = ready.get(id);
  return img ? h('div', { class: 'art' }, img) : null;
}
