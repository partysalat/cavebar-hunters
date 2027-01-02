// PROTOTYPE - throwaway (JK-37). Draws the pictures of the people next to the page: a Guest takes 10 to 40 ms, and the page must not wait for that.
import { drawing } from './cast.ts';

onmessage = (e: MessageEvent<Parameters<typeof drawing>>) => {
  const [key, make] = drawing(...e.data), p = make();
  postMessage({ key, p }, { transfer: [p.color.buffer, p.normal.buffer] });
};
