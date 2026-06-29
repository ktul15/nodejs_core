import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../../config/env';
import { AppError } from '../../shared/errors/AppError';
import { UploadOptions } from './storage.types';

let s3Client: S3Client | null = null;

const getClient = (): S3Client => {
  if (!s3Client) {
    if (!env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY || !env.AWS_S3_BUCKET) {
      throw new AppError('Storage service not configured', 500, 'SERVICE_UNAVAILABLE');
    }
    s3Client = new S3Client({
      region: env.AWS_REGION || 'us-east-1',
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      },
    });
  }
  return s3Client;
};

export const storageService = {
  async uploadFile({ key, body, contentType }: UploadOptions): Promise<string> {
    const client = getClient();
    await client.send(
      new PutObjectCommand({
        Bucket: env.AWS_S3_BUCKET!,
        Key: key,
        Body: body,
        ContentType: contentType,
      })
    );
    return `https://${env.AWS_S3_BUCKET}.s3.${env.AWS_REGION}.amazonaws.com/${key}`;
  },

  async deleteFile(key: string): Promise<void> {
    const client = getClient();
    await client.send(new DeleteObjectCommand({ Bucket: env.AWS_S3_BUCKET!, Key: key }));
  },

  async getPresignedUrl(key: string, expiresInSeconds = 3600): Promise<string> {
    const client = getClient();
    const command = new GetObjectCommand({ Bucket: env.AWS_S3_BUCKET!, Key: key });
    return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
  },

  async getPresignedUploadUrl(
    key: string,
    contentType: string,
    expiresInSeconds = 300
  ): Promise<string> {
    const client = getClient();
    const command = new PutObjectCommand({
      Bucket: env.AWS_S3_BUCKET!,
      Key: key,
      ContentType: contentType,
    });
    return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
  },
};
