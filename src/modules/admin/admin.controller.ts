import { Request, Response } from 'express';
import { adminService } from './admin.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { sendSuccess } from '../../shared/utils/response';

export const adminController = {
  getDashboard: asyncHandler(async (_req: Request, res: Response) => {
    const stats = await adminService.getDashboardStats();
    sendSuccess(res, stats);
  }),

  getUsers: asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, search } = req.query;
    const result = await adminService.getAllUsers(
      Number(page) || 1,
      Number(limit) || 20,
      search as string | undefined
    );
    sendSuccess(res, result);
  }),

  updateUserRole: asyncHandler(async (req: Request, res: Response) => {
    const user = await adminService.updateUserRole(req.params.id as string, req.body.role);
    sendSuccess(res, user, 'Role updated');
  }),

  toggleUserActive: asyncHandler(async (req: Request, res: Response) => {
    const user = await adminService.toggleUserActive(req.params.id as string);
    sendSuccess(res, user, 'User status toggled');
  }),
};
