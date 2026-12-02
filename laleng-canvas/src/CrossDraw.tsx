import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  FileImage,
  FileJson,
  Film,
  FolderOpen,
  Braces,
  Eraser,
  LockKeyhole,
  Pencil,
  Plus,
  Shapes,
  X,
} from "lucide-react";
import {
  Tldraw,
  parseTldrawJsonFile,
  serializeTldrawJsonBlob,
  react,
  useEditor,
  useValue,
} from "tldraw";
import { getStrokeDocument, installStrokeRecording } from "./stroke-data";
import { exportDrawingGif, GifExportError } from "./gif-export";
import type {
  Editor,
  TLEventInfo,
  TLStoreSnapshot,
  TLUiOverrides,
} from "tldraw";

type Board = { id: string; name: string; createdAt: string };
type Workspace = { boards: Board[]; activeId: string };
// Retain the original storage keys so existing drawings stay available.
const WORKSPACE_KEY = "laleng-workspace-v1";
const defaultNames: Record<string, string> = {
  สมุดวาดของฉัน: "My drawing",
  สมุดวาดไม่มีชื่อ: "Untitled drawing",
  แผนผังความคิด: "Mind map",
  สำเนาแผนผังความคิด: "Mind map copy",
  สตอรีบอร์ด: "Storyboard",
  กระดานไอเดีย: "Idea board",
};

function makeBoard(name: string): Board {
  return { id: crypto.randomUUID(), name, createdAt: new Date().toISOString() };
}

function readWorkspace(): Workspace {
  try {
    const saved = JSON.parse(localStorage.getItem(WORKSPACE_KEY) || "null");
    if (saved && Array.isArray(saved.boards)) {
      const boards: Board[] = saved.boards
        .filter(
          (b: Board) =>
            b &&
            typeof b.id === "string" &&
            typeof b.name === "string" &&
            typeof b.createdAt === "string",
        )
        .map((b: Board) => ({
          ...b,
          name:
            defaultNames[b.name] ||
            b.name.replace(/^สมุดวาด (\d+)$/, "Drawing $1"),
        }));
      if (boards.length)
        return {
          boards,
          activeId: boards.some((b) => b.id === saved.activeId)
            ? saved.activeId
            : boards[0].id,
        };
    }
  } catch {
    /* A fresh workspace remains usable if metadata is unavailable. */
  }
  const board = makeBoard("My drawing");
  return { boards: [board], activeId: board.id };
}

const toolItems = [
  { id: "draw", label: "Draw", shortcut: "D", icon: Pencil },
  { id: "eraser", label: "Eraser", shortcut: "E", icon: Eraser },
] as const;

const uiOverrides: TLUiOverrides = {
  tools(_editor, tools) {
    return { draw: tools.draw, eraser: tools.eraser };
  },
  actions(_editor, actions) {
    return Object.fromEntries(
      Object.entries(actions).filter(([id]) => id !== "insert-media"),
    );
  },
};

function DrawingToolbar() {
  const editor = useEditor();
  const currentTool = useValue(
    "active drawing tool",
    () => editor.getCurrentToolId(),
    [editor],
  );
  return (
    <div className="drawing-toolbar" role="toolbar" aria-label="Drawing tools">
      {toolItems.map(({ id, label, shortcut, icon: Icon }) => (
        <button
          key={id}
          type="button"
          className={`tool-button ${currentTool === id ? "selected" : ""}`}
          aria-label={label}
          aria-pressed={currentTool === id}
          title={`${label} (${shortcut})`}
          onClick={() => {
            editor.setCurrentTool(id);
            editor.focus();
          }}
        >
          <Icon size={19} strokeWidth={1.8} />
          <span>{label}</span>
          <kbd>{shortcut}</kbd>
        </button>
      ))}
    </div>
  );
}

function Brand() {
  return (
    <div className="brand" aria-label="CrossDraw">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 40 40">
          <path d="M11 11l18 18M29 11L11 29" />
          <circle cx="20" cy="20" r="3.3" />
        </svg>
      </span>
      <span className="brand-name">
        CrossDraw<span className="brand-dot">.</span>
      </span>
    </div>
  );
}

function Modal({
  title,
  children,
  onClose,
  className = "",
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const labelId = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${className}`}
      aria-labelledby={labelId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-inner">
        <div className="modal-heading">
          <h2 id={labelId}>{title}</h2>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function CanvasOverlay() {
  const editor = useEditor();
  const empty = useValue(
    "is page empty",
    () => editor.getCurrentPageShapeIds().size === 0,
    [editor],
  );
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const onEvent = (event: TLEventInfo) => {
      if (event.type === "pointer" && event.name === "pointer_down")
        setHidden(true);
    };
    editor.on("event", onEvent);
    return () => {
      editor.off("event", onEvent);
    };
  }, [editor]);
  if (!empty || hidden) return null;
  return (
    <div className="empty-canvas">
      <div className="empty-art" aria-hidden="true">
        <svg viewBox="0 0 260 160">
          <path
            d="M62 106c-2-40 32-64 61-56 25 7 18 45 44 40 21-4 15-35 39-32"
            fill="none"
            stroke="#bdd0b1"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray="4 7"
          />
          <path
            d="M51 124c38 7 83 7 125-1"
            fill="none"
            stroke="#dfdccc"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <g transform="rotate(-30 132 75)">
            <rect
              x="120"
              y="20"
              width="23"
              height="93"
              rx="5"
              fill="#e8d890"
              stroke="#686d48"
              strokeWidth="2"
            />
            <path
              d="M120 101h23l-11 22z"
              fill="#f3e9d4"
              stroke="#686d48"
              strokeWidth="2"
            />
            <path d="M128 116l4 7 4-7" fill="#405849" />
            <path d="M127 36v56m8-56v56" stroke="#c3b565" strokeWidth="2" />
            <path d="M120 32h23" stroke="#686d48" strokeWidth="2" />
          </g>
          <path
            d="M63 46l3-11m-14 7l-8-4M188 105l3 10m8-14l8 1"
            stroke="#94af83"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M198 26l3 7 8 1-6 5 1 8-6-4-7 3 2-8-5-6 8 1z"
            fill="#d9e7c3"
          />
        </svg>
      </div>
      <span className="eyebrow">A LITTLE SPACE. ENDLESS POSSIBILITIES.</span>
      <h1>Every idea starts with a line.</h1>
      <p>
        Sketch something. Think out loud.
        <br />
        Make this space your own.
      </p>
      <button
        type="button"
        className="button primary"
        onClick={() => {
          setHidden(true);
          editor.setCurrentTool("draw");
          editor.focus();
        }}
      >
        <Pencil size={16} />
        Start drawing
        <ArrowRight size={16} />
      </button>
      <div className="empty-hint">Draw a line. Every point is captured.</div>
    </div>
  );
}

function CanvasStats() {
  return (
    <div className="canvas-stats">
      <span className="live-dot" />
      <LockKeyhole size={11} />
      Canvas locked<span className="stat-separator">/</span>
      1:1 pixel coordinates
    </div>
  );
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function StrokeData({ editor, name }: { editor: Editor; name: string }) {
  const data = useValue("stroke data", () => getStrokeDocument(editor, name), [
    editor,
    name,
  ]);
  const json = JSON.stringify(data, null, 2);
  const coords = (point: { x: number; y: number } | null) =>
    point ? `(${point.x}, ${point.y})` : "—";
  return (
    <>
      <p className="modal-description">
        Every pen-down to pen-up is a stroke. Coordinates start at the canvas's
        top-left corner, in CSS pixels.
      </p>
      <div className="data-summary">
        <div>
          <strong>{data.strokeCount}</strong>
          <span>strokes</span>
        </div>
        <div>
          <strong>{data.pointCount}</strong>
          <span>points</span>
        </div>
        <div>
          <strong>
            {Math.round(data.coordinateSystem.canvas.width)} ×{" "}
            {Math.round(data.coordinateSystem.canvas.height)}
          </strong>
          <span>canvas pixels</span>
        </div>
      </div>
      {data.strokeCount ? (
        <div className="stroke-table-wrap">
          <table className="stroke-table">
            <thead>
              <tr>
                <th>Stroke</th>
                <th>Start (x, y)</th>
                <th>End (x, y)</th>
                <th>Points</th>
                <th>Duration</th>
              </tr>
            </thead>
            <tbody>
              {data.strokes.map((stroke) => (
                <tr key={stroke.id}>
                  <td>#{stroke.order}</td>
                  <td>{coords(stroke.start)}</td>
                  <td>{coords(stroke.end)}</td>
                  <td>{stroke.pointCount}</td>
                  <td>
                    {stroke.durationMs === null
                      ? "Unavailable"
                      : `${stroke.durationMs} ms`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="data-empty">
          <Pencil size={23} />
          <p>No strokes yet. Draw something to see its coordinates here.</p>
        </div>
      )}
      {data.ignoredShapeCount > 0 && (
        <p className="data-note">
          {data.ignoredShapeCount} non-stroke{" "}
          {data.ignoredShapeCount === 1 ? "object is" : "objects are"} excluded
          from stroke data.
        </p>
      )}
      {!data.timing.availableForAllStrokes && data.strokeCount > 0 && (
        <p className="data-note">
          Some older strokes have no recorded timing. Their geometry is
          included; timing is marked unavailable.
        </p>
      )}
      <div className="data-format-note">
        <Braces size={17} />
        <p>
          <strong>QuickDraw-style data</strong>
          <br />
          <code>drawing</code>: [x[], y[]], normalized to 0–255.
          <br />
          <code>rawDrawing</code>: original pixel coordinates.
          <br />
          <code>timedDrawing</code>: [x[], y[], t[]] when timing exists for
          every stroke.
        </p>
      </div>
      <details className="json-preview">
        <summary>View JSON</summary>
        <pre tabIndex={0} aria-label="Stroke data JSON">
          {json}
        </pre>
      </details>
      <button
        type="button"
        className="button primary download-data"
        onClick={() => {
          const filename =
            name.trim().replace(/[<>:"/\\|?*\x00-\x1F]/g, "_") || "crossdraw";
          downloadBlob(
            new Blob([json], { type: "application/json" }),
            `${filename}.strokes.json`,
          );
        }}
      >
        <ArrowDownToLine size={16} />
        Download JSON
      </button>
    </>
  );
}

export default function CrossDraw() {
  const [workspace, setWorkspace] = useState(readWorkspace);
  const [modal, setModal] = useState<"drawings" | "export" | "data" | null>(
    null,
  );
  const [toast, setToast] = useState("");
  const [storageError, setStorageError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gifProgress, setGifProgress] = useState<number | null>(null);
  const exportController = useRef<AbortController | null>(null);
  const [ready, setReady] = useState(false);
  const editorRef = useRef<Editor | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const pendingImports = useRef(new Map<string, TLStoreSnapshot>());
  useEffect(() => () => exportController.current?.abort(), []);
  const active =
    workspace.boards.find((b) => b.id === workspace.activeId) ||
    workspace.boards[0];

  useEffect(() => {
    try {
      localStorage.setItem(WORKSPACE_KEY, JSON.stringify(workspace));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [workspace]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    document.title = `${active.name} — CrossDraw`;
  }, [active.name]);

  const selectBoard = (id: string) => {
    if (id !== active.id) {
      editorRef.current = null;
      setReady(false);
    }
    setWorkspace((w) => ({ ...w, activeId: id }));
    setModal(null);
  };

  const addBoard = (name?: string, snapshot?: TLStoreSnapshot) => {
    const board = makeBoard(name || `Drawing ${workspace.boards.length + 1}`);
    if (snapshot) pendingImports.current.set(board.id, snapshot);
    editorRef.current = null;
    setReady(false);
    setWorkspace((w) => ({ boards: [...w.boards, board], activeId: board.id }));
    setModal(null);
  };

  const onMount = useCallback(
    (editor: Editor) => {
      editorRef.current = editor;
      editor.user.updateUserPreferences({ colorScheme: "light", locale: "en" });
      editor.updateInstanceState({ isGridMode: true });
      const imported = pendingImports.current.get(active.id);
      if (imported) {
        editor.loadSnapshot(imported);
        editor.clearHistory();
        pendingImports.current.delete(active.id);
      }
      editor.setCameraOptions({
        isLocked: true,
        wheelBehavior: "none",
        panSpeed: 0,
        zoomSpeed: 0,
        zoomSteps: [1],
      });
      editor.setCamera({ x: 0, y: 0, z: 1 }, { force: true, immediate: true });
      editor.selectNone();
      editor.setCurrentTool("draw");
      const stopRecording = installStrokeRecording(editor);
      const stopCameraLock = react("CrossDraw fixed camera", () => {
        const camera = editor.getCamera();
        if (camera.x !== 0 || camera.y !== 0 || camera.z !== 1)
          editor.setCamera(
            { x: 0, y: 0, z: 1 },
            { force: true, immediate: true },
          );
      });
      setReady(true);
      return () => {
        stopRecording();
        stopCameraLock();
        if (editorRef.current === editor) editorRef.current = null;
      };
    },
    [active.id],
  );

  const exportDrawing = async (format: "png" | "svg" | "gif" | "tldr") => {
    const editor = editorRef.current;
    if (!editor || busy) return;
    const ids = [...editor.getCurrentPageShapeIds()];
    if (format !== "tldr" && !ids.length) {
      setToast("Draw something first, then export your work.");
      return;
    }
    setBusy(true);
    const controller = new AbortController();
    exportController.current = controller;
    if (format === "gif") setGifProgress(0);
    try {
      const filename =
        active.name.trim().replace(/[<>:"/\\|?*\x00-\x1F]/g, "_") ||
        "crossdraw";
      const blob =
        format === "gif"
          ? await exportDrawingGif(editor, {
              signal: controller.signal,
              onProgress: setGifProgress,
            })
          : format === "tldr"
            ? await serializeTldrawJsonBlob(editor)
            : (
                await editor.toImage(ids, {
                  format,
                  background: true,
                  padding: 32,
                  scale: 2,
                })
              ).blob;
      controller.signal.throwIfAborted();
      downloadBlob(blob, `${filename}.${format}`);
      setModal(null);
      setToast("Your download is ready.");
    } catch (error) {
      if (controller.signal.aborted) setToast("GIF export cancelled.");
      else
        setToast(
          error instanceof GifExportError
            ? error.message
            : "Could not export. Please try again or save a .tldr file.",
        );
    } finally {
      setBusy(false);
      setGifProgress(null);
      exportController.current = null;
    }
  };

  const importDrawing = async (file?: File) => {
    const editor = editorRef.current;
    if (!file || !editor) return;
    if (file.size > 50 * 1024 * 1024) {
      setToast("Please choose a file smaller than 50 MB.");
      return;
    }
    try {
      const result = parseTldrawJsonFile({
        json: await file.text(),
        schema: editor.store.schema,
      });
      if (!result.ok) {
        setToast(
          "Could not open this file. Please choose a supported .tldr file.",
        );
        return;
      }
      addBoard(
        file.name.replace(/\.tldr$/i, ""),
        result.value.getStoreSnapshot(),
      );
      setToast("Imported as a new drawing.");
    } catch {
      setToast("Could not read this file. Please check it and try again.");
    }
  };

  const components = useMemo(
    () => ({
      Toolbar: DrawingToolbar,
      MainMenu: null,
      QuickActions: null,
      ActionsMenu: null,
      ContextMenu: null,
      HelpMenu: null,
      KeyboardShortcutsDialog: null,
      RichTextToolbar: null,
      NavigationPanel: null,
      ZoomMenu: null,
      Minimap: null,
      InFrontOfTheCanvas: () => (
        <>
          <CanvasOverlay />
          <CanvasStats />
        </>
      ),
    }),
    [],
  );

  return (
    <div className="app">
      <main className="main">
        <header className="header">
          <div className="header-left">
            <Brand />
            <div className="header-separator brand-separator" />
            <div className="document-meta">
              <span className="document-caption">DRAW · CAPTURE · EXPLORE</span>
              <div className="document-name-row">
                <input
                  className="document-title"
                  aria-label="Drawing name"
                  value={active.name}
                  maxLength={80}
                  onChange={(e) =>
                    setWorkspace((w) => ({
                      ...w,
                      boards: w.boards.map((b) =>
                        b.id === active.id ? { ...b, name: e.target.value } : b,
                      ),
                    }))
                  }
                  onBlur={() => {
                    if (!active.name.trim())
                      setWorkspace((w) => ({
                        ...w,
                        boards: w.boards.map((b) =>
                          b.id === active.id
                            ? { ...b, name: "Untitled drawing" }
                            : b,
                        ),
                      }));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                  title="Click to rename"
                />
                <button
                  type="button"
                  className="icon-button drawings-button"
                  aria-label="Open your drawings"
                  aria-haspopup="dialog"
                  onClick={() => setModal("drawings")}
                >
                  <ChevronDown size={15} />
                </button>
              </div>
            </div>
          </div>
          <div className="header-right">
            <span className="autosave">
              <span className="save-icon">
                <Check size={11} />
              </span>
              Autosave<span className="on-device">on this device</span>
            </span>
            <div className="header-separator" />
            <span
              className="canvas-lock"
              title="Pan and zoom are disabled. One canvas unit equals one CSS pixel."
              aria-label="Canvas locked"
            >
              <LockKeyhole size={14} />
            </span>
            <button
              type="button"
              className="button data-button"
              aria-label="Stroke data"
              disabled={!ready}
              onClick={() => setModal("data")}
            >
              <Braces size={17} />
              <span>Stroke data</span>
            </button>
            <button
              type="button"
              className="button export-button"
              disabled={!ready}
              onClick={() => setModal("export")}
            >
              <ArrowDownToLine size={16} />
              <span>Export</span>
              <ChevronDown size={13} />
            </button>
          </div>
        </header>
        {storageError && (
          <div className="storage-warning" role="alert">
            Browser storage is unavailable. Allow website storage and export a
            .tldr file to keep a backup.
          </div>
        )}
        <div className="canvas-container" aria-label="Drawing canvas">
          <Tldraw
            key={active.id}
            persistenceKey={`laleng-board-${active.id}`}
            licenseKey={import.meta.env.VITE_TLDRAW_LICENSE_KEY || undefined}
            onMount={onMount}
            components={components}
            overrides={uiOverrides}
            options={{
              createTextOnCanvasDoubleClick: false,
              edgeScrollSpeed: 0,
            }}
          />
        </div>
      </main>
      <input
        ref={importRef}
        className="hidden-file"
        type="file"
        accept=".tldr"
        aria-label="Choose a tldraw file"
        onChange={(e) => {
          void importDrawing(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          <button
            type="button"
            className="icon-button"
            aria-label="Dismiss message"
            onClick={() => setToast("")}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {modal === "drawings" && (
        <Modal title="Your drawings" onClose={() => setModal(null)}>
          <p className="modal-description">
            A little space for each of your ideas.
          </p>
          <div className="drawing-actions">
            <button
              type="button"
              className="button primary"
              onClick={() => addBoard()}
            >
              <Plus size={16} />
              New drawing
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={!ready}
              onClick={() => importRef.current?.click()}
            >
              <FolderOpen size={16} />
              Open .tldr
            </button>
          </div>
          <div className="drawing-list" aria-label="Saved drawings">
            {workspace.boards.map((board) => (
              <button
                type="button"
                key={board.id}
                className={`drawing-list-item ${board.id === active.id ? "active" : ""}`}
                onClick={() => selectBoard(board.id)}
                aria-current={board.id === active.id ? "true" : undefined}
              >
                <BookOpen size={17} />
                <span>{board.name || "Untitled drawing"}</span>
                {board.id === active.id && <Check size={16} />}
              </button>
            ))}
          </div>
          <p className="storage-note">
            Stored in this browser. Export .tldr files to back up your work.
          </p>
        </Modal>
      )}

      {modal === "data" && editorRef.current && (
        <Modal
          title="Stroke data"
          className="stroke-data-modal"
          onClose={() => setModal(null)}
        >
          <StrokeData editor={editorRef.current} name={active.name} />
        </Modal>
      )}

      {modal === "export" && (
        <Modal
          title="Take your ideas with you"
          onClose={() => {
            if (gifProgress !== null) exportController.current?.abort();
            if (!busy || gifProgress !== null) setModal(null);
          }}
        >
          <p className="modal-description">
            Export an image, replay your pen strokes as a GIF, or save every
            page in a tldraw file.
          </p>
          <div className="export-options">
            <button
              type="button"
              disabled={busy}
              onClick={() => void exportDrawing("gif")}
            >
              <span className="export-icon sage">
                <Film size={23} />
              </span>
              <span>
                <strong>Animated GIF</strong>
                <small>Replay pen strokes · 512 px · loops</small>
              </span>
              <ArrowDownToLine size={18} />
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void exportDrawing("png")}
            >
              <span className="export-icon peach">
                <FileImage size={23} />
              </span>
              <span>
                <strong>PNG image</strong>
                <small>A crisp image, ready to share</small>
              </span>
              <ArrowDownToLine size={18} />
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void exportDrawing("svg")}
            >
              <span className="export-icon sage">
                <Shapes size={23} />
              </span>
              <span>
                <strong>SVG vector</strong>
                <small>Scale your drawing to any size</small>
              </span>
              <ArrowDownToLine size={18} />
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void exportDrawing("tldr")}
            >
              <span className="export-icon lilac">
                <FileJson size={23} />
              </span>
              <span>
                <strong>tldraw file (.tldr)</strong>
                <small>All pages, ready to edit again</small>
              </span>
              <ArrowDownToLine size={18} />
            </button>
          </div>
          {gifProgress !== null && (
            <div className="gif-progress" role="status" aria-live="polite">
              <div className="gif-progress-label">
                <span>Creating GIF… {gifProgress}%</span>
                <button
                  type="button"
                  onClick={() => exportController.current?.abort()}
                >
                  Cancel
                </button>
              </div>
              <progress
                value={gifProgress}
                max={100}
                aria-label="GIF export progress"
              />
            </div>
          )}
          <p className="export-footnote" aria-live="polite">
            {busy
              ? gifProgress !== null
                ? "This may take a moment. You can cancel at any time."
                : "Preparing your file…"
              : "GIF replays surviving pen strokes on this page, with a white background. Keep a .tldr file as a backup."}
          </p>
        </Modal>
      )}
    </div>
  );
}
