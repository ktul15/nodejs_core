export interface UploadOptions {
  key: string;
  body: Buffer;
  contentType: string;
}

export interface StorageService {
  uploadFile(options: UploadOptions): Promise<string>;
  deleteFile(key: string): Promise<void>;
  getPresignedUrl(key: string, expiresInSeconds?: number): Promise<string>;
  getPresignedUploadUrl(key: string, contentType: string, expiresInSeconds?: number): Promise<string>;
}
