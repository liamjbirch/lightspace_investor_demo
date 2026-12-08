import { Router, Request, Response } from 'express';
import { db } from '../services/databaseService';
import { logger } from '../utils/logger';
import { getRequiredUserIdentifier } from '../utils/requestUser';

const router = Router();

const getUserId = (req: Request): string => {
  return getRequiredUserIdentifier(req);
};

router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const tiers = await db.getCustomerTiers(userId);

    res.json({
      success: true,
      data: tiers,
      count: tiers.length,
    });
  } catch (error) {
    logger.error('Error fetching customer tiers', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to fetch customer tiers',
    });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { name, description, discountPercent, active } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({
        success: false,
        error: 'Customer tier name is required',
      });
    }

    const tier = await db.createCustomerTier(userId, {
      name: String(name).trim(),
      description: description || '',
      discountPercent: Number(discountPercent) || 0,
      active: active !== false,
      createdBy: null,
    });

    res.status(201).json({
      success: true,
      data: tier,
      message: 'Customer tier created successfully',
    });
  } catch (error) {
    logger.error('Error creating customer tier', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to create customer tier',
    });
  }
});

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    const { name, description, discountPercent, active } = req.body;

    const tier = await db.updateCustomerTier(userId, id, {
      name: name !== undefined ? String(name).trim() : undefined,
      description,
      discountPercent:
        discountPercent !== undefined ? Number(discountPercent) : undefined,
      active,
    });

    if (!tier) {
      return res.status(404).json({
        success: false,
        error: 'Customer tier not found',
      });
    }

    res.json({
      success: true,
      data: tier,
      message: 'Customer tier updated successfully',
    });
  } catch (error) {
    logger.error('Error updating customer tier', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to update customer tier',
    });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;

    const success = await db.deleteCustomerTier(userId, id);

    if (!success) {
      return res.status(404).json({
        success: false,
        error: 'Customer tier not found',
      });
    }

    res.json({
      success: true,
      message: 'Customer tier deleted successfully',
    });
  } catch (error) {
    logger.error('Error deleting customer tier', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to delete customer tier',
    });
  }
});

export default router;