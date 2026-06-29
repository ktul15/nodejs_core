import { Request, Response } from 'express';
import { authService } from './auth.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { sendSuccess } from '../../shared/utils/response';

export const authController = {
  register: asyncHandler(async (req: Request, res: Response) => {
    await authService.register(req.body);
    // Identical response whether or not the email already exists (no enumeration).
    sendSuccess(
      res,
      null,
      'If the email address is valid, a verification link has been sent.',
      202
    );
  }),

  login: asyncHandler(async (req: Request, res: Response) => {
    const { email, password } = req.body;
    const result = await authService.login(email, password);
    sendSuccess(res, result, 'Login successful');
  }),

  refresh: asyncHandler(async (req: Request, res: Response) => {
    const { refreshToken } = req.body;
    const result = await authService.refreshTokens(refreshToken);
    sendSuccess(res, result, 'Tokens refreshed');
  }),

  logout: asyncHandler(async (req: Request, res: Response) => {
    const { refreshToken } = req.body;
    await authService.logout(req.user!.id, refreshToken);
    sendSuccess(res, null, 'Logged out successfully');
  }),

  logoutAll: asyncHandler(async (req: Request, res: Response) => {
    await authService.logoutAll(req.user!.id);
    sendSuccess(res, null, 'Logged out from all devices');
  }),

  verifyEmail: asyncHandler(async (req: Request, res: Response) => {
    const token = req.params.token as string;
    await authService.verifyEmail(token);
    sendSuccess(res, null, 'Email verified successfully');
  }),

  forgotPassword: asyncHandler(async (req: Request, res: Response) => {
    await authService.forgotPassword(req.body.email);
    sendSuccess(res, null, 'If that email exists, a reset link has been sent');
  }),

  resetPassword: asyncHandler(async (req: Request, res: Response) => {
    const { token, password } = req.body;
    await authService.resetPassword(token, password);
    sendSuccess(res, null, 'Password reset successful');
  }),
};
