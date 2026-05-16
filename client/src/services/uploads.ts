import { apiJson } from '../lib/api';

export type PresignedUploadResponse = {
  uploadUrl: string;
  fileUrl: string;
};

export async function getPresignedUploadUrl(body: {
  folder: 'tickets' | 'tenancies' | 'properties' | 'avatars';
  filename: string;
  contentType: string;
}): Promise<PresignedUploadResponse> {
  return apiJson<PresignedUploadResponse>('/uploads/presigned-url', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function putFileToPresignedUrl(uploadUrl: string, file: File, contentType: string): Promise<void> {
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': contentType || 'application/octet-stream' },
  });
  if (!res.ok) {
    throw new Error(`Upload failed (${res.status})`);
  }
}

/** Upload a single file to the `tenancies` storage folder (same as tenancy documents). */
export async function uploadFileToTenanciesFolder(file: File): Promise<{ fileUrl: string }> {
  const contentType = file.type || 'application/octet-stream';
  const safeName = file.name.replace(/[^\w.-]+/g, '_') || 'upload';
  const filename = `${Date.now()}-${safeName}`;
  const { uploadUrl, fileUrl } = await getPresignedUploadUrl({
    folder: 'tenancies',
    filename,
    contentType,
  });
  await putFileToPresignedUrl(uploadUrl, file, contentType);
  return { fileUrl };
}

/** Upload a single file to the `tickets` storage folder (ticket attachments). */
export async function uploadFileToTicketsFolder(file: File): Promise<{ fileUrl: string }> {
  const contentType = file.type || 'application/octet-stream';
  const safeName = file.name.replace(/[^\w.-]+/g, '_') || 'upload';
  const filename = `${Date.now()}-${safeName}`;
  const { uploadUrl, fileUrl } = await getPresignedUploadUrl({
    folder: 'tickets',
    filename,
    contentType,
  });
  await putFileToPresignedUrl(uploadUrl, file, contentType);
  return { fileUrl };
}

/** Room listing photos (public marketplace). */
export async function uploadFileToPropertiesFolder(file: File): Promise<{ fileUrl: string }> {
  const contentType = file.type || 'application/octet-stream';
  const safeName = file.name.replace(/[^\w.-]+/g, '_') || 'upload';
  const filename = `${Date.now()}-${safeName}`;
  const { uploadUrl, fileUrl } = await getPresignedUploadUrl({
    folder: 'properties',
    filename,
    contentType,
  });
  await putFileToPresignedUrl(uploadUrl, file, contentType);
  return { fileUrl };
}
