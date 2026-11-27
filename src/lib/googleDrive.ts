import { AIMSavePayload } from '../types/game';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const SAVES_FOLDER_NAME = 'AIM Desert Saves';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
  appProperties?: Record<string, string>;
}

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Google Drive session expired. Please sign in again.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function driveFetch(url: string, accessToken: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });

  if (res.status === 401) {
    throw new DriveAuthExpiredError();
  }
  if (!res.ok) {
    let detail = `Google Drive request failed (${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) {
        detail = errJson.error.message;
      }
    } catch {
      // ignore non-json body
    }
    throw new Error(detail);
  }
  return res;
}

export async function ensureSavesFolder(accessToken: string): Promise<string> {
  const q = `name = '${escapeDriveQueryValue(
    SAVES_FOLDER_NAME
  )}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const params = new URLSearchParams({
    q,
    fields: 'files(id, name)',
    pageSize: '5',
    spaces: 'drive',
  });

  const searchRes = await driveFetch(`${DRIVE_API_BASE}/files?${params.toString()}`, accessToken);
  const searchData = (await searchRes.json()) as { files?: DriveFileItem[] };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  const createRes = await driveFetch(`${DRIVE_API_BASE}/files`, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: SAVES_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
      description: 'Cloud save files and expedition logs for AIM Desert Survival',
    }),
  });
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

export async function listGameSaves(accessToken: string): Promise<DriveFileItem[]> {
  const q = `trashed = false and appProperties has { key='aimGameSave' and value='true' }`;
  const params = new URLSearchParams({
    q,
    orderBy: 'modifiedTime desc',
    pageSize: '30',
    fields: 'files(id, name, mimeType, modifiedTime, size, webViewLink, appProperties)',
    spaces: 'drive',
  });

  const res = await driveFetch(`${DRIVE_API_BASE}/files?${params.toString()}`, accessToken);
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files ?? [];
}

export async function browseDriveFiles(
  accessToken: string,
  searchQuery = ''
): Promise<DriveFileItem[]> {
  const trimmed = searchQuery.trim();
  const qParts = ['trashed = false'];
  if (trimmed) {
    qParts.push(`name contains '${escapeDriveQueryValue(trimmed)}'`);
  }
  const params = new URLSearchParams({
    q: qParts.join(' and '),
    orderBy: 'modifiedTime desc',
    pageSize: '30',
    fields: 'files(id, name, mimeType, modifiedTime, size, webViewLink, appProperties)',
    spaces: 'drive',
  });

  const res = await driveFetch(`${DRIVE_API_BASE}/files?${params.toString()}`, accessToken);
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files ?? [];
}

function buildMultipartBody(
  metadata: Record<string, unknown>,
  content: string,
  contentType: string
): { body: string; boundary: string } {
  const boundary = `aim_drive_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const delimiter = `--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;
  const body =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    '\r\n' +
    delimiter +
    `Content-Type: ${contentType}\r\n\r\n` +
    content +
    closeDelimiter;
  return { body, boundary };
}

export async function saveGameToDrive(
  accessToken: string,
  saveTitle: string,
  payload: AIMSavePayload,
  existingFileId?: string
): Promise<DriveFileItem> {
  const sanitizedTitle = saveTitle.trim().replace(/[^\w\s.-]/g, '').slice(0, 64) || 'AIM_Expedition';
  const fileName = sanitizedTitle.toLowerCase().endsWith('.json')
    ? sanitizedTitle
    : `${sanitizedTitle}.json`;

  const metadata: Record<string, unknown> = {
    name: fileName,
    mimeType: 'application/json',
    description: `AIM Desert Survival Save — Day ${payload.dayCount} · ${payload.regionName}`,
    appProperties: {
      aimGameSave: 'true',
      dayCount: String(payload.dayCount),
      regionName: payload.regionName.slice(0, 80),
      health: String(Math.round(payload.player.health)),
      aliensDefeated: String(payload.alienDefeatedCount),
    },
  };

  if (!existingFileId) {
    const folderId = await ensureSavesFolder(accessToken);
    metadata.parents = [folderId];
  }

  const { body, boundary } = buildMultipartBody(
    metadata,
    JSON.stringify(payload, null, 2),
    'application/json'
  );

  const url = existingFileId
    ? `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size,webViewLink,appProperties`
    : `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size,webViewLink,appProperties`;

  const res = await driveFetch(url, accessToken, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  return (await res.json()) as DriveFileItem;
}

export async function exportFieldReportToDrive(
  accessToken: string,
  fileName: string,
  reportText: string
): Promise<DriveFileItem> {
  const folderId = await ensureSavesFolder(accessToken);
  const safeName = fileName.trim().replace(/[^\w\s.-]/g, '').slice(0, 64) || 'AIM_Field_Report.txt';
  const finalName = safeName.toLowerCase().endsWith('.txt') ? safeName : `${safeName}.txt`;

  const metadata = {
    name: finalName,
    mimeType: 'text/plain',
    parents: [folderId],
    description: 'Expedition Field Report exported from AIM Desert Survival',
    appProperties: {
      aimFieldReport: 'true',
    },
  };

  const { body, boundary } = buildMultipartBody(metadata, reportText, 'text/plain; charset=UTF-8');

  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size,webViewLink,appProperties`,
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );
  return (await res.json()) as DriveFileItem;
}

export async function downloadDriveSave(
  accessToken: string,
  fileId: string
): Promise<AIMSavePayload> {
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`,
    accessToken
  );
  const parsed = (await res.json()) as Partial<AIMSavePayload>;
  if (
    !parsed ||
    parsed.version !== 1 ||
    !parsed.player ||
    typeof parsed.player.x !== 'number' ||
    typeof parsed.player.z !== 'number' ||
    !Array.isArray(parsed.vehicles)
  ) {
    throw new Error('Selected file is not a valid AIM save file.');
  }
  return parsed as AIMSavePayload;
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  await driveFetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`, accessToken, {
    method: 'DELETE',
  });
}
