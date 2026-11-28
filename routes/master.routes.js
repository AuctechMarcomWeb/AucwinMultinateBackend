const router = require("express").Router();
const ctrl = require("../controllers/master.controller");

router.get("/masters",          ctrl.getMasters);
router.post("/masters",         ctrl.createMaster);
router.patch("/masters/:id",    ctrl.updateMaster);
router.post("/masters/reorder", ctrl.reorderMasters);
router.delete("/masters/:id",   ctrl.deleteMaster);

module.exports = router;
