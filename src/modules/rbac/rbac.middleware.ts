import { Request, Response, NextFunction } from 'express';
import { ForbiddenError } from '../../shared/errors/AppError';
import { Role, Permission, ROLE_PERMISSIONS } from './roles.config';

export const requireRole = (...roles: Role[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ForbiddenError('Insufficient role'));
    }
    next();
  };
};

export const requirePermission = (...permissions: Permission[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) return next(new ForbiddenError());
    const userPermissions = ROLE_PERMISSIONS[req.user.role];
    const hasAll = permissions.every(p => userPermissions.includes(p));
    if (!hasAll) return next(new ForbiddenError('Missing required permissions'));
    next();
  };
};
