import { Request, Response } from 'express';
import { notificationService } from './notification.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { sendSuccess } from '../../shared/utils/response';

export const notificationController = {
  getMyNotifications: asyncHandler(async (req: Request, res: Response) => {
    const result = await notificationService.getUserNotifications(
      req.user!.id,
      Number(req.query.page) || 1,
      Number(req.query.limit) || 20
    );
    sendSuccess(res, result);
  }),

  markAsRead: asyncHandler(async (req: Request, res: Response) => {
    await notificationService.markAsRead(req.params.id as string, req.user!.id);
    sendSuccess(res, null, 'Notification marked as read');
  }),
};
