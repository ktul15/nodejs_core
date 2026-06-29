import { Request, Response } from 'express';
import { storageService } from './storage.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { sendSuccess } from '../../shared/utils/response';
import { AppError } from '../../shared/errors/AppError';

export const storageController = {
  upload: asyncHandler(async (req: Request, res: Response) => {
    const file = req.file!;
    const key = `uploads/${Date.now()}-${file.originalname}`;
    const url = await storageService.uploadFile({
      key,
      body: file.buffer,
      contentType: file.mimetype,
    });
    sendSuccess(res, { url, key }, 'File uploaded');
  }),

  getPresignedUrl: asyncHandler(async (req: Request, res: Response) => {
    const key = req.query.key as string;
    if (!key) throw new AppError('Key is required', 400, 'VALIDATION_ERROR');
    const url = await storageService.getPresignedUrl(key);
    sendSuccess(res, { url });
  }),

  getPresignedUploadUrl: asyncHandler(async (req: Request, res: Response) => {
    const { key, contentType } = req.body as { key: string; contentType: string };
    const url = await storageService.getPresignedUploadUrl(key, contentType);
    sendSuccess(res, { url, key });
  }),

  deleteFile: asyncHandler(async (req: Request, res: Response) => {
    await storageService.deleteFile(req.params.key as string);
    sendSuccess(res, null, 'File deleted');
  }),
};
