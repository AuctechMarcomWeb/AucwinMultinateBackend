const router = require("express").Router();
const ctrl = require("../controllers/platform.controller");

router.use(ctrl.requireOwner);

router.get("/companies",       ctrl.getCompanies);
router.post("/companies",      ctrl.createCompany);
router.patch("/companies/:id", ctrl.updateCompany);

module.exports = router;
