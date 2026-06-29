import { Request, Response } from 'express';
import { userService } from './user.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { sendSuccess } from '../../shared/utils/response';

export const userController = {
  getMe: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, req.user, 'Profile retrieved');
  }),

  updateMe: asyncHandler(async (req: Request, res: Response) => {
    const user = await userService.updateProfile(req.user!.id, req.body);
    sendSuccess(res, user, 'Profile updated');
  }),

  updateAvatar: asyncHandler(async (req: Request, res: Response) => {
    const file = req.file!;
    const user = await userService.updateAvatar(req.user!.id, file);
    sendSuccess(res, user, 'Avatar updated');
  }),

  registerFcmToken: asyncHandler(async (req: Request, res: Response) => {
    await userService.registerFcmToken(req.user!.id, req.body.token);
    sendSuccess(res, null, 'FCM token registered');
  }),
};
