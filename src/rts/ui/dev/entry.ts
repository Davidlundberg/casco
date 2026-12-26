/** Dev only (dev-ui.html): the interface alone, before the page shell is switched over. */
import { start } from '../../main';

void start(document.querySelector<HTMLCanvasElement>('#world')!, document.querySelector<HTMLElement>('#ui')!, new URLSearchParams(location.search));
