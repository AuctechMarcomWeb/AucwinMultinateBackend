const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/webhook.controller");

// Facebook Lead Ads
router.get("/meta",           ctrl.verifyFacebook);
router.post("/meta",          ...ctrl.receiveFacebook);

// Website form
router.options("/website-lead", ctrl.websiteCors);
router.post("/website-lead",    ...ctrl.receiveWebsiteLead);

module.exports = router;
