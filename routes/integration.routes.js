const router = require("express").Router();
const ctrl = require("../controllers/integration.controller");

router.use(ctrl.requireSuperMiddleware);

router.get("/",           ctrl.getIntegrations);
router.post("/",          ctrl.createIntegration);
router.patch("/:id",      ctrl.updateIntegration);
router.delete("/:id",     ctrl.deleteIntegration);
router.get("/:id/events", ctrl.getIntegrationEvents);

module.exports = router;
