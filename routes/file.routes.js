/** Public file route — served via signed URLs (no requireAuth). */
const router = require("express").Router();
const { serveFile } = require("../controllers/record.controller");

router.get("/:id", serveFile);

module.exports = router;
