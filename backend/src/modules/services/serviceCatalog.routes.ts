import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { USER_ROLES } from '@tankerseva/shared-constants';
import { authenticate, requireRoles } from '../../middlewares/auth.js';
import { ServiceCategoryModel } from '../../models/ServiceCategory.model.js';
import { ServiceBookingModel } from '../../models/ServiceBooking.model.js';

export const DEFAULT_SERVICE_CATEGORIES = [
  {
    slug: 'water-tanker',
    name: 'Water Tanker',
    description: 'Instant, scheduled, and corporate bulk water tanker delivery',
    icon: 'water-outline',
    color: '#0878C9',
    bg: '#E0F2FE',
    displayOrder: 1,
    isActive: true,
    subcategories: [
      {
        slug: 'instant-water-tanker',
        title: 'Instant Water Tanker',
        description: '3000L, 6000L & 10000L fast delivery',
        startingPriceMinor: 80000,
        durationLabel: '30-60 mins',
        bookingMode: 'INSTANT' as const,
        routeHint: '/booking/new?type=INSTANT',
        isActive: true,
      },
      {
        slug: 'scheduled-tanker',
        title: 'Scheduled Tanker',
        description: 'Book for a preferred date & time slot',
        startingPriceMinor: 80000,
        durationLabel: 'Scheduled slot',
        bookingMode: 'SCHEDULED' as const,
        routeHint: '/booking/new?type=SCHEDULED',
        isActive: true,
      },
      {
        slug: 'corporate-society-bulk',
        title: 'Corporate & Society Bulk',
        description: 'Daily, weekly & monthly supply contracts',
        startingPriceMinor: 150000,
        durationLabel: 'Contract / Recurring',
        bookingMode: 'ENQUIRY' as const,
        routeHint: '/b2b',
        isActive: true,
      },
    ],
  },
  {
    slug: 'tank-cleaning',
    name: 'Tank Cleaning',
    description: 'Mechanized 6-stage water tank cleaning and disinfection',
    icon: 'sparkles-outline',
    color: '#009F9A',
    bg: '#D8F5F0',
    displayOrder: 2,
    isActive: false,
    subcategories: [
      {
        slug: 'home-tank-cleaning',
        title: 'Home Overhead / Underground',
        description: 'Mechanized 6-stage disinfection & sludge removal',
        startingPriceMinor: 59900,
        durationLabel: '60-90 mins',
        bookingMode: 'SCHEDULED' as const,
        routeHint: '/b2b',
        isActive: true,
      },
      {
        slug: 'society-tank-cleaning',
        title: 'Society & Apartment Tanks',
        description: 'RCC & Sump deep cleaning with hygiene report',
        startingPriceMinor: 249900,
        durationLabel: '2-4 hours',
        bookingMode: 'ENQUIRY' as const,
        routeHint: '/b2b',
        isActive: true,
      },
      {
        slug: 'commercial-tank-cleaning',
        title: 'Hospital & Hotel Tanks',
        description: 'Certified commercial tank sanitization & AMC',
        startingPriceMinor: 399900,
        durationLabel: 'Custom schedule',
        bookingMode: 'ENQUIRY' as const,
        routeHint: '/b2b',
        isActive: true,
      },
    ],
  },
  {
    slug: 'ro-service',
    name: 'RO Service & AMC',
    description: 'RO installation, repair, filter replacement & annual maintenance',
    icon: 'funnel-outline',
    color: '#2563EB',
    bg: '#EEF2FF',
    displayOrder: 3,
    isActive: false,
    subcategories: [
      {
        slug: 'ro-general-service',
        title: 'RO General Service & Filter Change',
        description: 'Sediment, carbon & membrane replacement',
        startingPriceMinor: 49900,
        durationLabel: '45 mins',
        bookingMode: 'SCHEDULED' as const,
        routeHint: '/b2b',
        isActive: true,
      },
      {
        slug: 'ro-installation-repair',
        title: 'New RO Installation / Repair',
        description: 'Domestic & commercial RO setup & leakage fix',
        startingPriceMinor: 39900,
        durationLabel: '60 mins',
        bookingMode: 'SCHEDULED' as const,
        routeHint: '/b2b',
        isActive: true,
      },
      {
        slug: 'ro-amc-plan',
        title: 'RO Annual Maintenance (AMC)',
        description: 'Scheduled preventive servicing plans',
        startingPriceMinor: 199900,
        durationLabel: '12 months',
        bookingMode: 'AMC' as const,
        routeHint: '/subscriptions',
        isActive: true,
      },
    ],
  },
  {
    slug: 'pump-plumbing',
    name: 'Pump & Plumbing',
    description: 'Water motor, booster pump & emergency plumbing repairs',
    icon: 'construct-outline',
    color: '#D97706',
    bg: '#FEF3C7',
    displayOrder: 4,
    isActive: false,
    subcategories: [
      {
        slug: 'motor-pump-repair',
        title: 'Water Motor & Pump Repair',
        description: 'Submersible, booster & pressure pump service',
        startingPriceMinor: 34900,
        durationLabel: '45-90 mins',
        bookingMode: 'SCHEDULED' as const,
        routeHint: '/b2b',
        isActive: true,
      },
      {
        slug: 'pipeline-leakage',
        title: 'Pipeline & Tank Leakage',
        description: 'Emergency plumbing & tank connection repair',
        startingPriceMinor: 29900,
        durationLabel: '30-60 mins',
        bookingMode: 'INSTANT' as const,
        routeHint: '/b2b',
        isActive: true,
      },
    ],
  },
  {
    slug: 'cook-cleaning',
    name: 'Cook & Cleaning',
    description: 'Verified cooks, deep home cleaning & commercial housekeeping',
    icon: 'restaurant-outline',
    color: '#7C3AED',
    bg: '#F3E8FF',
    displayOrder: 5,
    isActive: false,
    subcategories: [
      {
        slug: 'home-hostel-cook',
        title: 'Home & Hostel Cook',
        description: 'Daily, part-time & trial meal cooks',
        startingPriceMinor: 49900,
        durationLabel: 'Daily / Monthly',
        bookingMode: 'SCHEDULED' as const,
        routeHint: '/b2b',
        isActive: true,
      },
      {
        slug: 'deep-home-cleaning',
        title: 'Deep Kitchen & Home Cleaning',
        description: 'Bathroom, kitchen, move-in & office cleaning',
        startingPriceMinor: 79900,
        durationLabel: '2-4 hours',
        bookingMode: 'SCHEDULED' as const,
        routeHint: '/b2b',
        isActive: true,
      },
    ],
  },
];

export async function seedDefaultServiceCategories(): Promise<number> {
  let upserted = 0;
  for (const cat of DEFAULT_SERVICE_CATEGORIES) {
    await ServiceCategoryModel.updateOne(
      { slug: cat.slug },
      { $setOnInsert: cat },
      { upsert: true }
    );
    upserted += 1;
  }
  return upserted;
}

const subcategorySchema = z.object({
  slug: z.string().min(2),
  title: z.string().min(2),
  description: z.string().default(''),
  startingPriceMinor: z.number().int().min(0).default(0),
  durationLabel: z.string().optional(),
  bookingMode: z.enum(['INSTANT', 'SCHEDULED', 'ENQUIRY', 'AMC']).default('SCHEDULED'),
  routeHint: z.string().optional(),
  isActive: z.boolean().default(true),
});

const categorySchema = z.object({
  slug: z.string().min(2),
  name: z.string().min(2),
  description: z.string().default(''),
  icon: z.string().default('water-outline'),
  color: z.string().default('#0878C9'),
  bg: z.string().default('#E0F2FE'),
  displayOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
  subcategories: z.array(subcategorySchema).default([]),
});

export const serviceCatalogRouter = Router();

serviceCatalogRouter.get('/categories', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const count = await ServiceCategoryModel.countDocuments();
    if (count === 0) {
      await seedDefaultServiceCategories();
    }
    const categories = await ServiceCategoryModel.find({ isActive: true })
      .sort({ displayOrder: 1, name: 1 })
      .lean();
    res.json({ success: true, data: categories });
  } catch (err) {
    next(err);
  }
});

serviceCatalogRouter.get('/categories/:slug', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const category = await ServiceCategoryModel.findOne({ slug: req.params.slug, isActive: true }).lean();
    if (!category) {
      res.status(404).json({ success: false, message: 'Service category not found' });
      return;
    }
    res.json({ success: true, data: category });
  } catch (err) {
    next(err);
  }
});

const adminOnly = [authenticate, requireRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.CITY_ADMIN)];

serviceCatalogRouter.get('/admin/categories', ...adminOnly, async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const categories = await ServiceCategoryModel.find().sort({ displayOrder: 1, name: 1 }).lean();
    res.json({ success: true, data: categories });
  } catch (err) {
    next(err);
  }
});

serviceCatalogRouter.post('/admin/categories', ...adminOnly, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = categorySchema.parse(req.body);
    const created = await ServiceCategoryModel.create(parsed);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

serviceCatalogRouter.patch('/admin/categories/:id', ...adminOnly, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = categorySchema.partial().parse(req.body);
    const updated = await ServiceCategoryModel.findByIdAndUpdate(
      req.params.id,
      { $set: parsed },
      { new: true }
    );
    if (!updated) {
      res.status(404).json({ success: false, message: 'Service category not found' });
      return;
    }
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

serviceCatalogRouter.delete('/admin/categories/:id', ...adminOnly, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const deleted = await ServiceCategoryModel.findByIdAndDelete(req.params.id);
    if (!deleted) {
      res.status(404).json({ success: false, message: 'Service category not found' });
      return;
    }
    res.json({ success: true, data: { deletedId: req.params.id } });
  } catch (err) {
    next(err);
  }
});

serviceCatalogRouter.post('/admin/seed', ...adminOnly, async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const count = await seedDefaultServiceCategories();
    res.json({ success: true, data: { seeded: count } });
  } catch (err) {
    next(err);
  }
});

const createServiceBookingSchema = z.object({
  categorySlug: z.string().min(2),
  subcategorySlug: z.string().min(2),
  serviceTitle: z.string().min(2),
  address: z.string().min(5),
  contactPhone: z.string().min(8),
  preferredDate: z.string().min(4),
  preferredSlot: z.string().min(2),
  notes: z.string().optional(),
  serviceDetails: z.record(z.unknown()).default({}),
  estimatedPriceMinor: z.number().int().min(0).default(0),
});

serviceCatalogRouter.post(
  '/bookings',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createServiceBookingSchema.parse(req.body);
      const created = await ServiceBookingModel.create({
        ...parsed,
        customerId: (req as { auth?: { userId: string } }).auth!.userId,
      });
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

serviceCatalogRouter.get(
  '/bookings/me',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const bookings = await ServiceBookingModel.find({ customerId: (req as { auth?: { userId: string } }).auth!.userId })
        .sort({ createdAt: -1 })
        .lean();
      res.json({ success: true, data: bookings });
    } catch (err) {
      next(err);
    }
  }
);

serviceCatalogRouter.get(
  '/provider/jobs',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.DRIVER),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const jobs = await ServiceBookingModel.find({
        $or: [{ providerId: (req as { auth?: { userId: string } }).auth!.userId }, { status: 'PENDING' }],
      })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
      res.json({ success: true, data: jobs });
    } catch (err) {
      next(err);
    }
  }
);

serviceCatalogRouter.patch(
  '/provider/jobs/:id/status',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.DRIVER),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { status } = z
        .object({ status: z.enum(['ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']) })
        .parse(req.body);
      const updated = await ServiceBookingModel.findByIdAndUpdate(
        req.params.id,
        { $set: { status, providerId: (req as { auth?: { userId: string } }).auth!.userId } },
        { new: true }
      );
      if (!updated) {
        res.status(404).json({ success: false, message: 'Service booking not found' });
        return;
      }
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

serviceCatalogRouter.get(
  '/admin/bookings',
  ...adminOnly,
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const bookings = await ServiceBookingModel.find()
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();
      res.json({ success: true, data: bookings });
    } catch (err) {
      next(err);
    }
  }
);

serviceCatalogRouter.patch(
  '/admin/bookings/:id',
  ...adminOnly,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = z
        .object({
          status: z
            .enum(['PENDING', 'ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'])
            .optional(),
          providerId: z.string().optional(),
        })
        .parse(req.body);
      const updated = await ServiceBookingModel.findByIdAndUpdate(
        req.params.id,
        { $set: parsed },
        { new: true }
      );
      if (!updated) {
        res.status(404).json({ success: false, message: 'Service booking not found' });
        return;
      }
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);
