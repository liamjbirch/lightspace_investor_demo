import { Router, Request, Response } from 'express';

const router = Router();

// Simple mock products endpoint for local testing
router.get('/mock-products', (req: Request, res: Response) => {
  const sample = [
    { product_id: 'SKU-100', title: 'Mock Widget A', pricing: { price: '49.99', list: '69.99' }, meta: { category_name: 'Hardware', desc: 'Mock product A' } },
    { product_id: 'SKU-101', title: 'Mock Widget B', pricing: { price: '129.99', list: '159.99' }, meta: { category_name: 'Electronics', desc: 'Mock product B' } },
  ];
  res.json({ products: sample });
});

export default router;
