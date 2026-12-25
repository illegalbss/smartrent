const { Router } = require("express");
const multer = require("multer");
const { body } = require("express-validator");
const { requireStaff } = require("../middleware/auth");
const {
  registerTenant,
  listTenants,
  getTenant,
  updateTenant,
  issueLoginLink,
  bulkLoginLinks,
  offboardTenant,
  deleteTenant,
  uploadPhoto,
  getPhoto,
  TENANT_ID_TYPES,
} = require("../controllers/tenantController");

// Identity details for the Tenant File: optional, bounded in length.
const identityRules = [
  body("idType").optional({ nullable: true, checkFalsy: true }).isIn(TENANT_ID_TYPES).withMessage("Choose an ID type from the list."),
  body("idNumber").optional({ nullable: true }).isString().isLength({ max: 40 }).withMessage("ID number is too long."),
  body("homeAddress").optional({ nullable: true }).isString().isLength({ max: 300 }).withMessage("Home address is too long."),
  body("stateOfOrigin").optional({ nullable: true }).isString().isLength({ max: 60 }).withMessage("State of origin is too long."),
];

const router = Router();
const staff = requireStaff();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

router.get("/tenants", staff, listTenants);
router.get("/tenants/:tenantId", staff, getTenant);
router.post("/tenants/login-links", staff, bulkLoginLinks);

router.post(
  "/tenants",
  staff,
  [
    body("name").trim().notEmpty().withMessage("Tenant name is required."),
    body("email").optional({ nullable: true, checkFalsy: true }).isEmail().withMessage("Enter a valid email, or leave it blank."),
    body("roomId").optional().isString(),
    body("dateCommencement").optional({ checkFalsy: true }).isISO8601().withMessage("Invalid commencement date."),
    body("dateExpiration").optional({ checkFalsy: true }).isISO8601().withMessage("Invalid expiration date."),
    body("dateRenewal").optional({ checkFalsy: true }).isISO8601().withMessage("Invalid renewal date."),
    body("accountStartDate").optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage("Invalid 'charge rent from' date."),
    body("openingBalance").optional({ nullable: true, checkFalsy: true }).isFloat({ min: 0 }).withMessage("Balance brought forward must be zero or more."),
    ...identityRules,
  ],
  registerTenant
);

router.put(
  "/tenants/:tenantId",
  staff,
  [
    body("name").optional().trim().notEmpty().withMessage("Tenant name cannot be empty."),
    body("email").optional({ nullable: true, checkFalsy: true }).isEmail().withMessage("Enter a valid email, or leave it blank."),
    body("roomId").optional({ nullable: true }).isString(),
    body("dateCommencement").optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage("Invalid commencement date."),
    body("dateExpiration").optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage("Invalid expiration date."),
    body("dateRenewal").optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage("Invalid renewal date."),
    body("accountStartDate").optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage("Invalid 'charge rent from' date."),
    body("openingBalance").optional({ nullable: true, checkFalsy: true }).isFloat({ min: 0 }).withMessage("Balance brought forward must be zero or more."),
    ...identityRules,
  ],
  updateTenant
);

router.post("/tenants/:tenantId/login-link", staff, issueLoginLink);
router.post("/tenants/:tenantId/offboard", staff, offboardTenant);
router.delete("/tenants/:tenantId", staff, deleteTenant);

router.post("/tenants/:tenantId/photo", staff, upload.single("file"), uploadPhoto);
router.get("/tenants/:tenantId/photo", staff, getPhoto);

module.exports = router;
