const router = require("express").Router();
const ctrl = require("../controllers/followup.controller");

router.get("/",      ctrl.getFollowUps);
router.get("/:id",   ctrl.getFollowUpById);
router.post("/",     ctrl.createFollowUp);
router.patch("/:id", ctrl.updateFollowUp);
router.delete("/:id",ctrl.deleteFollowUp);

module.exports = router;
