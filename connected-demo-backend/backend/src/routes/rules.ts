import { Router, Request, Response } from 'express';
import { db } from '../services/databaseService';
import { logger } from '../utils/logger';
import { getRequiredUserIdentifier } from '../utils/requestUser';

const router = Router();

const getUserId = (req: Request): string => {
  return getRequiredUserIdentifier(req);
};

// GET /api/rules - Get all business rules for user
router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const rules = await db.getBusinessRules(userId);

    res.json({
      success: true,
      data: rules,
      count: rules.length,
    });
  } catch (error) {
    logger.error('Error fetching business rules', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to fetch business rules',
    });
  }
});

// GET /api/rules/:id - Get single business rule
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    const rule = await db.getBusinessRuleById(userId, id);

    if (!rule) {
      return res.status(404).json({
        success: false,
        error: 'Business rule not found',
      });
    }

    res.json({
      success: true,
      data: rule,
    });
  } catch (error) {
    logger.error('Error fetching business rule', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to fetch business rule',
    });
  }
});

// POST /api/rules - Create new business rule
router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const {
      name,
      description,
      category,
      trigger_type,
      inputs,
      outputs,
      logic,
      enabled,
      priority,
    } = req.body;

    // Validate required fields
    if (!name || !category || !inputs || !outputs || !logic) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: name, category, inputs, outputs, logic',
      });
    }

    // Validate arrays
    if (!Array.isArray(inputs) || !Array.isArray(outputs)) {
      return res.status(400).json({
        success: false,
        error: 'inputs and outputs must be arrays',
      });
    }

    const rule = await db.createBusinessRule(userId, {
      name,
      description: description || '',
      category: trigger_type || category,
      inputs,
      outputs,
      logic,
      enabled: enabled !== false,
      priority: priority || 1,
    });

    res.status(201).json({
      success: true,
      data: rule,
      message: 'Business rule created successfully',
    });
  } catch (error) {
    logger.error('Error creating business rule', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to create business rule',
    });
  }
});

// PUT /api/rules/:id - Update business rule
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    const updates = req.body;

    // Validate arrays if present
    if (updates.inputs && !Array.isArray(updates.inputs)) {
      return res.status(400).json({
        success: false,
        error: 'inputs must be an array',
      });
    }
    if (updates.outputs && !Array.isArray(updates.outputs)) {
      return res.status(400).json({
        success: false,
        error: 'outputs must be an array',
      });
    }

    const rule = await db.updateBusinessRule(userId, id, updates);

    if (!rule) {
      return res.status(404).json({
        success: false,
        error: 'Business rule not found',
      });
    }

    res.json({
      success: true,
      data: rule,
      message: 'Business rule updated successfully',
    });
  } catch (error) {
    logger.error('Error updating business rule', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to update business rule',
    });
  }
});

// DELETE /api/rules/:id - Delete business rule
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;

    const success = await db.deleteBusinessRule(userId, id);

    if (!success) {
      return res.status(404).json({
        success: false,
        error: 'Business rule not found',
      });
    }

    res.json({
      success: true,
      message: 'Business rule deleted successfully',
    });
  } catch (error) {
    logger.error('Error deleting business rule', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to delete business rule',
    });
  }
});

export default router;
