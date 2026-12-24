import {start} from "./scene/host.js";

export async function openScene(surface,update) {
  surface.hidden = false;
  try {
    const close = await start({update});
    surface.dataset.opens = String(Number(surface.dataset.opens ?? 0) + 1);
    return {close,paint:rows=>close.setRows(rows)};
  } catch (error) {
    surface.hidden = true;
    throw error;
  }
}
