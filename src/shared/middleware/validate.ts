import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { ValidationError } from '../errors/AppError';

export const validate = (schema: z.ZodTypeAny) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const message = result.error.issues
        .map(e => `${e.path.join('.')}: ${e.message}`)
        .join(', ');
      return next(new ValidationError(message));
    }
    req.body = result.data;
    next();
  };
};
