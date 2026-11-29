import { Request, Response, NextFunction } from "express";
import { ordersService } from "./orders.service";
import { sendSuccess } from "../../utils/apiResponse";

// Order pages carry the access token: never cache them anywhere
function noStore(res: Response): void {
  res.setHeader("Cache-Control", "no-store");
}

export async function createOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { order, replayed } = await ordersService.createGuestOrder(req.body);
    noStore(res);
    sendSuccess(res, order, replayed ? 200 : 201);
  } catch (err) {
    next(err);
  }
}

export async function getOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const order = await ordersService.getOrderByNumberAndToken(String(req.params.orderNumber), String(req.query.token));
    noStore(res);
    sendSuccess(res, order, 200);
  } catch (err) {
    next(err);
  }
}

export async function submitUtr(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const order = await ordersService.submitCustomerUtr(
      String(req.params.orderNumber),
      String(req.query.token),
      String(req.body.utr)
    );
    noStore(res);
    sendSuccess(res, order, 200);
  } catch (err) {
    next(err);
  }
}

export async function previewCheckout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const preview = await ordersService.previewCheckout(req.body.items, req.body.destinationPincode);
    noStore(res);
    sendSuccess(res, preview, 200);
  } catch (err) {
    next(err);
  }
}
