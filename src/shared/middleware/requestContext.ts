import { randomUUID } from 'crypto';
import { Request, Response, NextFunction } from 'express';
import type { Logger } from 'winston';
import { logger } from '../../config/logger';

// Every request gets a stable id and a logger pre-tagged with it, so all log
// lines for one request can be correlated (and the id returned to the client).
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      id: string;
      log: Logger;
    }
  }
}

const REQUEST_ID_HEADER = 'x-request-id';

export const requestContext = (req: Request, res: Response, next: NextFunction): void => {
  const inbound = req.headers[REQUEST_ID_HEADER];
  const id = (Array.isArray(inbound) ? inbound[0] : inbound)?.trim() || randomUUID();

  req.id = id;
  req.log = logger.child({ requestId: id });
  res.setHeader('X-Request-Id', id);

  next();
};
