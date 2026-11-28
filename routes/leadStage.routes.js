const router = require("express").Router();
const ctrl = require("../controllers/leadStage.controller");

router.get("/lead-stages",           ctrl.getLeadStages);
router.post("/lead-stages",          ctrl.createLeadStage);
router.patch("/lead-stages/:id",     ctrl.updateLeadStage);
router.post("/lead-stages/reorder",  ctrl.reorderLeadStages);
router.delete("/lead-stages/:id",    ctrl.deleteLeadStage);

module.exports = router;
