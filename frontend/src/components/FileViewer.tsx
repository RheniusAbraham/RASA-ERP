"use client";

import { useEffect, useRef, useState } from "react";
import { Download, X } from "lucide-react";
import { fileHref } from "@/lib/api";
import { OPEN_FILE_EVENT, type OpenFileDetail } from "@/lib/files";

type Loaded = { src: string; image: boolean };

/**
 * Shows an uploaded proof (PDF or image) in a window inside the software, so nobody is sent to another tab.
 * Mounted once in the layout; `openFile()` from lib/files.ts asks it to open.
 */
export default function FileViewer() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState<OpenFileDetail | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const onOpen = (e: Event) => {
      setLoaded(null);
      setFailed(false);
      setFile((e as CustomEvent<OpenFileDetail>).detail);
    };
    window.addEventListener(OPEN_FILE_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_FILE_EVENT, onOpen);
  }, []);

  // Open the window and fetch the file as a blob, so the type is known and the browser never navigates away
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!file || !dialog) return;
    if (!dialog.open) dialog.showModal();
    let objectUrl = "";
    let cancelled = false;
    fetch(fileHref(file.url))
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error("not found"))))
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setLoaded({ src: objectUrl, image: blob.type.startsWith("image/") });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  const close = () => {
    dialogRef.current?.close();
    setFile(null);
    setLoaded(null);
  };

  return (
    <dialog
      ref={dialogRef}
      className="dialog file-viewer"
      onClose={() => {
        setFile(null);
        setLoaded(null);
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) close();
      }}
    >
      <div className="dialog-body">
        <div className="dialog-header">
          <h2 className="dialog-title">{file?.name ?? "Document"}</h2>
          <div className="file-viewer-actions">
            {loaded && (
              <a className="header-icon" href={loaded.src} download={file?.name ?? "document"} aria-label="Download" title="Download">
                <Download size={16} strokeWidth={1.75} />
              </a>
            )}
            <button type="button" className="header-icon dialog-close" aria-label="Close" onClick={close}>
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>
        <div className="file-viewer-stage">
          {failed && <p className="breakdown-hint">This file could not be opened.</p>}
          {!failed && !loaded && <p className="breakdown-hint">Opening…</p>}
          {loaded &&
            (loaded.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={loaded.src} alt={file?.name ?? "Document"} className="file-viewer-image" />
            ) : (
              <iframe src={loaded.src} title={file?.name ?? "Document"} className="file-viewer-frame" />
            ))}
        </div>
      </div>
    </dialog>
  );
}
