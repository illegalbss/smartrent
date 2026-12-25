const { Router } = require("express");
const { body } = require("express-validator");
const { requireAuth, requireStaff, blockWhenViewOnly } = require("../middleware/auth");
const { listRooms, createRoom, updateRoom, deleteRoom } = require("../controllers/roomController");

const router = Router();
const staffRead = requireStaff();
// Landlord only; changes are refused while the account is view-only (unpaid).
const landlordOnly = [requireAuth("landlord"), blockWhenViewOnly];

router.get("/properties/:propertyId/rooms", staffRead, listRooms);

router.post(
  "/properties/:propertyId/rooms",
  landlordOnly,
  [
    body("roomNumber").trim().notEmpty().withMessage("Room number is required."),
    body("rentAmount").isFloat({ gt: 0 }).withMessage("Rent amount must be a positive number."),
    body("status").optional().isIn(["VACANT", "OCCUPIED"]).withMessage("Invalid room status."),
    body("rentFrequency").optional().isIn(["MONTHLY", "QUARTERLY", "YEARLY"]).withMessage("Invalid rent frequency."),
  ],
  createRoom
);

router.put(
  "/rooms/:roomId",
  landlordOnly,
  [
    body("roomNumber").optional().trim().notEmpty().withMessage("Room number cannot be empty."),
    body("rentAmount").optional().isFloat({ gt: 0 }).withMessage("Rent amount must be a positive number."),
    body("status").optional().isIn(["VACANT", "OCCUPIED"]).withMessage("Invalid room status."),
    body("rentFrequency").optional().isIn(["MONTHLY", "QUARTERLY", "YEARLY"]).withMessage("Invalid rent frequency."),
  ],
  updateRoom
);

router.delete("/rooms/:roomId", landlordOnly, deleteRoom);

module.exports = router;
