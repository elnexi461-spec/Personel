import { Router, type IRouter } from "express";
import healthRouter from "./health";
import visionRouter from "./vision";
import pushLeadsRouter from "./push-leads";

const router: IRouter = Router();

router.use(healthRouter);
router.use(visionRouter);
router.use(pushLeadsRouter);

export default router;
