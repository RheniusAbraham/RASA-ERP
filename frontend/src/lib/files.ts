export const OPEN_FILE_EVENT = "rasa:open-file";

export type OpenFileDetail = { url: string; name?: string };

/** Opens a file stored by the backend (e.g. an uploaded proof) in the viewer window inside the software. */
export function openFile(url: string, name?: string) {
  window.dispatchEvent(new CustomEvent<OpenFileDetail>(OPEN_FILE_EVENT, { detail: { url, name } }));
}
