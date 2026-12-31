import express from "express";
const router = express.Router();
router.all("*splat", (_req, res) => res.status(410).json({ ok: false, error: "Stripe billing has been retired. Use Paddle subscriptions." }));
export default router;
