import { Router } from "express";
import {
  getContracts,
  getContract,
  sendContract,
  cancelContract,
  checkContractStatus,
  moveToCoreCase,
} from "../controllers/contract.controller.js";
import { apiResponse } from "../utils/apiResponse.js";

const router = Router();

// Only allow contract routes for Stanstead Immigration workspace
router.use((req, res, next) => {
  const wsId = req.headers["x-workspace-id"] || "";
  if (wsId.toLowerCase() !== "stanstead") {
    return res
      .status(403)
      .json(
        new apiResponse(
          403,
          null,
          "Contract feature is not available for this workspace",
        ),
      );
  }
  next();
});

// All routes below require auth (mounted after requireAuth middleware)
router.get("/", getContracts);
router.get("/:id", getContract);
router.post("/send", sendContract);
router.patch("/:id/cancel", cancelContract);
router.get("/lead/:lead_id/status", checkContractStatus);
router.post("/lead/:lead_id/move-to-corecase", moveToCoreCase);

export default router;
