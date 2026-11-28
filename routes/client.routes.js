const router = require("express").Router();
const ctrl = require("../controllers/client.controller");

router.get("/",              ctrl.getClients);
router.get("/:id",           ctrl.getClientById);
router.post("/",             ctrl.createClient);
router.patch("/:id",         ctrl.updateClient);
router.delete("/:id",        ctrl.deleteClient);
router.post("/:id/log-call", ctrl.logCall);

module.exports = router;
