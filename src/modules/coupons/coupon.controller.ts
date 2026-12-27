import { Request, Response, NextFunction } from 'express';
import { couponService } from './coupon.service';
export const couponController = {
  validate: async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json({
        success: true,
        data: await couponService.validate(
          req.user!.id,
          req.body.code,
          Number(req.body.cartTotal),
        ),
      });
    } catch (e) {
      next(e);
    }
  },
};
