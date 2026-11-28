const router = require("express").Router();
const { requireAuth } = require("../middleware/auth");
const ctrl = require("../controllers/auth.controller");

router.post("/login",         ctrl.login);
router.get("/me",             requireAuth, ctrl.getMe);
router.post("/impersonate",   requireAuth, ctrl.impersonate);
router.post("/password",      requireAuth, ctrl.changePassword);
router.post("/forgot",        ctrl.forgotPassword);
router.post("/reset",         ctrl.resetPassword);
router.post("/push-token",    requireAuth, ctrl.addPushToken);
router.delete("/push-token",  requireAuth, ctrl.removePushToken);

module.exports = router;
