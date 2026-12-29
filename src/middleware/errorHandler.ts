import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { AppError } from '../shared/errors/AppError';
export function errorHandler(err: any, req: Request, res: Response, next: NextFunction) {
  if (err instanceof AppError)
    return res
      .status(err.statusCode)
      .json({ success: false, error: { code: err.code, message: err.message } });
  if (err.name === 'ValidationError' || err.name === 'CastError')
    return res
      .status(400)
      .json({ success: false, error: { code: 'VALIDATION_ERROR', message: err.message } });
  if (err.type === 'entity.too.large')
    return res
      .status(413)
      .json({ success: false, error: { code: 'TOO_LARGE', message: 'That file is too large' } });
  if (err.code === 11000)
    return res
      .status(409)
      .json({ success: false, error: { code: 'DUPLICATE', message: 'Already exists' } });
  console.error(err);
  return res
    .status(500)
    .json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message:
          (env.NODE_ENV !== 'production' && err.message) || 'Something went wrong. Please try again.' },
    });
}
