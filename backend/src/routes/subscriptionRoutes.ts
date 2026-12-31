import express from "express";
import { authMiddleware } from "../middlewares/authMiddleware";
import { createCustomerPortal, createSubscriptionCheckout, getMySubscription } from "../controllers/subscriptionController";

const router = express.Router();
router.use(authMiddleware);
router.get("/me", getMySubscription);
router.post("/checkout", createSubscriptionCheckout);
router.post("/portal", createCustomerPortal);

export default router;
