import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Cloud,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  HardDrive,
  LogOut,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  browseDriveFiles,
  deleteDriveFile,
  downloadDriveSave,
  DriveAuthExpiredError,
  DriveFileItem,
  exportFieldReportToDrive,
  listGameSaves,
  saveGameToDrive,
} from '../lib/googleDrive';
import { clearAccessToken, getAccessToken } from '../lib/googleAuth';
import { AIMSavePayload, GameHUDState } from '../types/game';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleDriveModalProps {
  hud: GameHUDState | null;
  user: User | null;
  needsAuth: boolean;
  isLoggingIn: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onRequireAuth: () => void;
  onExportSave: () => AIMSavePayload | null;
  onExportFieldReport: () => string | null;
  onLoadSave: (save: AIMSavePayload) => void;
  onClose: () => void;
}

type ConfirmActionState =
  | {
      kind: 'overwrite';
      file: DriveFileItem;
    }
  | {
      kind: 'delete';
      file: DriveFileItem;
    }
  | {
      kind: 'load';
      file: DriveFileItem;
    };

function formatFileSize(sizeStr?: string): string {
  if (!sizeStr) return '—';
  const bytes = Number(sizeStr);
  if (!Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getSafeExternalUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export const GoogleDriveModal: React.FC<GoogleDriveModalProps> = ({
  hud,
  user,
  needsAuth,
  isLoggingIn,
  onSignIn,
  onSignOut,
  onRequireAuth,
  onExportSave,
  onExportFieldReport,
  onLoadSave,
  onClose,
}) => {
  const [tab, setTab] = useState<'saves' | 'browser'>('saves');
  const [saves, setSaves] = useState<DriveFileItem[]>([]);
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [saveTitle, setSaveTitle] = useState(() =>
    hud?.started ? `AIM_Day${hud.dayCount}_${hud.regionName.replace(/\s+/g, '_')}` : 'AIM_Desert_Save'
  );
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; tone: 'info' | 'error' } | null>(
    null
  );
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(null);

  const handleDriveError = useCallback(
    (err: unknown) => {
      if (err instanceof DriveAuthExpiredError) {
        clearAccessToken();
        onRequireAuth();
        setStatusMessage({ text: err.message, tone: 'error' });
        return;
      }
      const msg = err instanceof Error ? err.message : 'Google Drive operation failed.';
      setStatusMessage({ text: msg, tone: 'error' });
    },
    [onRequireAuth]
  );

  const loadSavesAndFiles = useCallback(
    async (queryOverride?: string) => {
      const token = getAccessToken();
      if (!token) {
        onRequireAuth();
        return;
      }
      setBusy(true);
      try {
        const [saveList, fileList] = await Promise.all([
          listGameSaves(token),
          browseDriveFiles(token, queryOverride ?? searchQuery),
        ]);
        setSaves(saveList);
        setDriveFiles(fileList);
      } catch (err) {
        handleDriveError(err);
      } finally {
        setBusy(false);
      }
    },
    [handleDriveError, onRequireAuth, searchQuery]
  );

  useEffect(() => {
    if (!needsAuth && getAccessToken()) {
      void loadSavesAndFiles();
    }
  }, [needsAuth, loadSavesAndFiles]);

  const handleCreateNewSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) {
      onRequireAuth();
      return;
    }
    const payload = onExportSave();
    if (!payload) return;

    const normalizedName = (saveTitle.trim() || `AIM_Day${payload.dayCount}`).replace(/\.json$/i, '');
    const matchingExisting = saves.find(
      (f) => f.name.replace(/\.json$/i, '').toLowerCase() === normalizedName.toLowerCase()
    );
    if (matchingExisting) {
      setConfirmAction({ kind: 'overwrite', file: matchingExisting });
      return;
    }

    setBusy(true);
    setStatusMessage(null);
    try {
      const created = await saveGameToDrive(token, normalizedName, payload);
      setStatusMessage({
        text: `Saved "${created.name}" to your Google Drive folder "AIM Desert Saves".`,
        tone: 'info',
      });
      await loadSavesAndFiles();
    } catch (err) {
      handleDriveError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleExportReport = async () => {
    const token = getAccessToken();
    if (!token) {
      onRequireAuth();
      return;
    }
    const reportText = onExportFieldReport();
    if (!reportText) return;

    setBusy(true);
    setStatusMessage(null);
    try {
      const dayLabel = hud?.dayCount ?? 1;
      const created = await exportFieldReportToDrive(
        token,
        `AIM_Field_Report_Day${dayLabel}_${Date.now().toString().slice(-4)}.txt`,
        reportText
      );
      setStatusMessage({
        text: `Exported "${created.name}" to "AIM Desert Saves" on Google Drive.`,
        tone: 'info',
      });
      await loadSavesAndFiles();
    } catch (err) {
      handleDriveError(err);
    } finally {
      setBusy(false);
    }
  };

  const executeConfirmedAction = async () => {
    if (!confirmAction) return;
    const action = confirmAction;
    setConfirmAction(null);

    const token = getAccessToken();
    if (!token) {
      onRequireAuth();
      return;
    }

    setBusy(true);
    setStatusMessage(null);
    try {
      if (action.kind === 'overwrite') {
        const payload = onExportSave();
        if (!payload) return;
        const updated = await saveGameToDrive(token, action.file.name, payload, action.file.id);
        setStatusMessage({
          text: `Updated "${updated.name}" in Google Drive.`,
          tone: 'info',
        });
        await loadSavesAndFiles();
      } else if (action.kind === 'delete') {
        await deleteDriveFile(token, action.file.id);
        setStatusMessage({
          text: `Deleted "${action.file.name}" from Google Drive.`,
          tone: 'info',
        });
        await loadSavesAndFiles();
      } else if (action.kind === 'load') {
        const payload = await downloadDriveSave(token, action.file.id);
        onLoadSave(payload);
        onClose();
      }
    } catch (err) {
      handleDriveError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleLoadClick = async (file: DriveFileItem) => {
    if (hud?.started) {
      setConfirmAction({ kind: 'load', file });
      return;
    }
    const token = getAccessToken();
    if (!token) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setStatusMessage(null);
    try {
      const payload = await downloadDriveSave(token, file.id);
      onLoadSave(payload);
      onClose();
    } catch (err) {
      handleDriveError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadSavesAndFiles(searchQuery);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4">
      <div className="relative flex max-h-[88vh] w-full max-w-4xl flex-col rounded-xl border border-white/15 bg-stone-950 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-400/30 bg-sky-500/15">
              <HardDrive className="h-4 w-4 text-sky-300" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold tracking-wider text-stone-100">
                GOOGLE DRIVE · CLOUD SAVES
              </h2>
              <p className="text-xs text-stone-400">
                Back up expeditions, export field logs, and browse your Google Drive files
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!needsAuth && user && (
              <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-stone-900 px-3 py-1.5 text-xs">
                <span className="max-w-44 truncate text-stone-200">
                  {user.displayName || user.email || 'Google Account'}
                </span>
                <button
                  type="button"
                  onClick={() => void loadSavesAndFiles()}
                  disabled={busy}
                  title="Refresh Google Drive files"
                  className="rounded p-1 text-stone-400 transition-colors hover:bg-stone-800 hover:text-stone-100"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  title="Sign out"
                  className="flex items-center gap-1 rounded px-1.5 py-0.5 text-stone-400 transition-colors hover:bg-stone-800 hover:text-red-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/10 p-2 text-stone-400 transition-colors hover:bg-stone-800 hover:text-stone-100"
              title="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Auth Gate or Main Drive Workspace */}
        {needsAuth ? (
          <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-400/30 bg-sky-500/10">
              <Cloud className="h-7 w-7 text-sky-300" />
            </div>
            <h3 className="font-display text-lg font-bold text-stone-100">
              Connect Google Drive for Cloud Saves
            </h3>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-stone-400">
              Sign in with Google to save and load your AIM desert expeditions directly in your Google Drive folder (&quot;AIM Desert Saves&quot;), export survivor field reports, and browse your Drive files.
            </p>
            <div className="mt-6">
              <GoogleSignInButton
                onClick={() => void onSignIn()}
                disabled={isLoggingIn}
                label={isLoggingIn ? 'Signing in...' : 'Sign in with Google'}
              />
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Tabs & Status Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-6 py-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTab('saves')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    tab === 'saves'
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-stone-900 text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  <Save className="h-3.5 w-3.5" />
                  Cloud Saves ({saves.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('browser')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    tab === 'browser'
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-stone-900 text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  Browse Drive Files ({driveFiles.length})
                </button>
              </div>

              {statusMessage && (
                <div
                  className={`rounded border px-3 py-1 text-xs ${
                    statusMessage.tone === 'error'
                      ? 'border-red-500/40 bg-red-950/60 text-red-200'
                      : 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
                  }`}
                >
                  {statusMessage.text}
                </div>
              )}
            </div>

            {tab === 'saves' ? (
              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                {/* Save Current Expedition Controls */}
                <div className="rounded-lg border border-white/10 bg-stone-900/80 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                        Save Current Expedition to Google Drive
                      </h3>
                      <p className="text-xs text-stone-400">
                        {hud?.started
                          ? `Day ${hud.dayCount} · ${hud.regionName} · Bag ${hud.handBag.length}/${hud.maxHandBag} · Sites ${
                              hud.landmarks.filter((l) => l.discovered).length
                            }/${hud.landmarks.length}`
                          : 'Enter the desert first to save current world progress, or load an existing cloud save below.'}
                      </p>
                    </div>
                    {hud?.started && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleExportReport()}
                        className="flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-500/25 disabled:opacity-50"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Export Field Report (.txt)
                      </button>
                    )}
                  </div>

                  {hud?.started && (
                    <form onSubmit={handleCreateNewSave} className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={saveTitle}
                        onChange={(e) => setSaveTitle(e.target.value)}
                        placeholder="Save name (e.g. Day_2_Red_Rock)"
                        maxLength={64}
                        className="min-w-56 flex-1 rounded-lg border border-white/15 bg-stone-950 px-3 py-2 text-xs text-stone-100 outline-none focus:border-amber-400"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Save to Drive
                      </button>
                    </form>
                  )}
                </div>

                {/* Cloud Save Slots List */}
                <div>
                  <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-stone-400">
                    Saved Expeditions in Google Drive
                  </h3>
                  {saves.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-white/15 bg-stone-900/40 p-6 text-center text-xs text-stone-400">
                      {busy
                        ? 'Loading saves from Google Drive...'
                        : 'No AIM cloud saves found in your Google Drive yet.'}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {saves.map((file) => {
                        const safeLink = getSafeExternalUrl(file.webViewLink);
                        return (
                          <div
                            key={file.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-stone-900/80 px-4 py-3 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-semibold text-stone-100">{file.name}</div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-stone-400">
                                {file.appProperties?.dayCount && (
                                  <span className="text-amber-300">
                                    Day {file.appProperties.dayCount}
                                  </span>
                                )}
                                {file.appProperties?.regionName && (
                                  <span>{file.appProperties.regionName}</span>
                                )}
                                <span>Updated {formatDate(file.modifiedTime)}</span>
                                <span className="font-mono-num">{formatFileSize(file.size)}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleLoadClick(file)}
                                className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-stone-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Load
                              </button>
                              {hud?.started && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setConfirmAction({ kind: 'overwrite', file })}
                                  className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-stone-800 px-3 py-1.5 font-medium text-stone-200 transition-colors hover:bg-stone-700 disabled:opacity-50"
                                >
                                  <Upload className="h-3.5 w-3.5 text-amber-300" />
                                  Overwrite
                                </button>
                              )}
                              {safeLink && (
                                <a
                                  href={safeLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-lg border border-white/10 bg-stone-950 p-1.5 text-stone-400 transition-colors hover:text-stone-100"
                                  title="View in Google Drive"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              )}
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmAction({ kind: 'delete', file })}
                                className="rounded-lg border border-red-500/30 bg-red-950/40 p-1.5 text-red-300 transition-colors hover:bg-red-900/60 disabled:opacity-50"
                                title="Delete from Google Drive"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex-1 space-y-4 overflow-y-auto p-6">
                <form onSubmit={handleSearchSubmit} className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-stone-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search your Google Drive files by name..."
                      className="w-full rounded-lg border border-white/15 bg-stone-900 py-2 pl-9 pr-3 text-xs text-stone-100 outline-none focus:border-amber-400"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
                  >
                    Search
                  </button>
                </form>

                {driveFiles.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-white/15 bg-stone-900/40 p-6 text-center text-xs text-stone-400">
                    {busy ? 'Loading Google Drive files...' : 'No matching files found.'}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {driveFiles.map((file) => {
                      const safeLink = getSafeExternalUrl(file.webViewLink);
                      const isJsonSave =
                        file.appProperties?.aimGameSave === 'true' ||
                        file.name.toLowerCase().endsWith('.json');
                      return (
                        <div
                          key={file.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-stone-900/70 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium text-stone-100">{file.name}</div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-stone-400">
                              <span>{file.mimeType.replace('application/vnd.google-apps.', 'Google ')}</span>
                              <span>· {formatDate(file.modifiedTime)}</span>
                              <span className="font-mono-num">{formatFileSize(file.size)}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {isJsonSave && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleLoadClick(file)}
                                className="flex items-center gap-1 rounded bg-emerald-500/20 px-2.5 py-1 font-medium text-emerald-300 transition-colors hover:bg-emerald-500/30"
                              >
                                <Download className="h-3 w-3" />
                                Load Save
                              </button>
                            )}
                            {safeLink && (
                              <a
                                href={safeLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded border border-white/10 bg-stone-950 p-1.5 text-stone-400 transition-colors hover:text-stone-100"
                                title="Open in Google Drive"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmAction({ kind: 'delete', file })}
                              className="rounded border border-red-500/30 bg-red-950/40 p-1.5 text-red-300 transition-colors hover:bg-red-900/60"
                              title="Delete file from Google Drive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Mandatory Explicit Confirmation Dialog for Mutating / Destructive Drive Actions */}
        {confirmAction && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-black/80 p-4">
            <div className="w-full max-w-md rounded-xl border border-amber-400/35 bg-stone-950 p-6 shadow-2xl">
              <div className="mb-3 flex items-center gap-2.5 text-amber-400">
                <AlertTriangle className="h-5 w-5 shrink-0" />
                <h4 className="font-display text-base font-bold text-stone-100">
                  {confirmAction.kind === 'delete'
                    ? 'Delete File from Google Drive?'
                    : confirmAction.kind === 'overwrite'
                    ? 'Overwrite Cloud Save on Google Drive?'
                    : 'Load Cloud Save from Google Drive?'}
                </h4>
              </div>

              <p className="text-xs leading-relaxed text-stone-300">
                {confirmAction.kind === 'delete' ? (
                  <>
                    Are you sure you want to permanently delete{' '}
                    <span className="font-semibold text-stone-100">
                      &quot;{confirmAction.file.name}&quot;
                    </span>{' '}
                    from your Google Drive? This action cannot be undone.
                  </>
                ) : confirmAction.kind === 'overwrite' ? (
                  <>
                    This will overwrite the existing file{' '}
                    <span className="font-semibold text-stone-100">
                      &quot;{confirmAction.file.name}&quot;
                    </span>{' '}
                    in your Google Drive with your current desert expedition progress.
                  </>
                ) : (
                  <>
                    Loading{' '}
                    <span className="font-semibold text-stone-100">
                      &quot;{confirmAction.file.name}&quot;
                    </span>{' '}
                    will replace your current in-game desert progress. Any unsaved changes will be lost.
                  </>
                )}
              </p>

              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="rounded-lg border border-white/15 bg-stone-900 px-4 py-2 text-xs font-medium text-stone-200 transition-colors hover:bg-stone-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void executeConfirmedAction()}
                  className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                    confirmAction.kind === 'delete'
                      ? 'bg-red-500 text-white hover:bg-red-400'
                      : 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                  }`}
                >
                  {confirmAction.kind === 'delete'
                    ? 'Confirm Delete'
                    : confirmAction.kind === 'overwrite'
                    ? 'Confirm Overwrite'
                    : 'Confirm Load'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
