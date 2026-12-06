import { Router, type NextFunction, type Request, type Response } from 'express';
import { sendSuccess } from '../../utils/response.js';
import { LocalityModel } from '../localities/locality.model.js';
import { ServiceZoneModel } from '../zones/serviceZone.model.js';
import { CityModel } from './city.model.js';

export const cityRouter = Router();

cityRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const cities = await CityModel.find({ isActive: true, isDeleted: false }).sort({ name: 1 }).lean();
    sendSuccess(
      res,
      cities.map((c) => ({ ...c, id: String(c._id) }))
    );
  } catch (err) {
    next(err);
  }
});

cityRouter.get('/:cityId/zones', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const zones = await ServiceZoneModel.find({
      cityId: req.params.cityId,
      isActive: true,
      isDeleted: false,
    })
      .sort({ name: 1 })
      .lean();
    sendSuccess(
      res,
      zones.map((z) => ({ ...z, id: String(z._id), cityId: String(z.cityId) }))
    );
  } catch (err) {
    next(err);
  }
});

cityRouter.get('/:cityId/localities', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const localities = await LocalityModel.find({
      cityId: req.params.cityId,
      isActive: true,
    })
      .sort({ name: 1 })
      .lean();
    sendSuccess(
      res,
      localities.map((l) => ({
        ...l,
        id: String(l._id),
        cityId: String(l.cityId),
        zoneId: String(l.zoneId),
      }))
    );
  } catch (err) {
    next(err);
  }
});
