const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
  {
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Client",
      required: true,
    },
    bookingNumber: {
      type: String,
      required: true,
      unique: true,
    },
    functionDetails: {
      event: String,
      service: String,
      serviceType: [String],
      serviceCategory: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "ServiceCategory",
      },
      startDate: {
        type: Date,
        required: false,
      },
      endDate: {
        type: Date,
        required: false,
      },
      date: {
        type: Date,
        required: true,
      },
      time: {
        start: String,
        end: String,
      },
      venue: {
        name: String,
        address: String,
        city: String,
        state: String,
        pincode: String,
      },
    },

    functionDetailsList: [
      {
        event: String,
        service: String,
        serviceType: [String],
        serviceCategory: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "ServiceCategory",
        },
        startDate: {
          type: Date,
          required: false,
        },
        endDate: {
          type: Date,
          required: false,
        },
        date: {
          type: Date,
          required: true,
        },
        time: {
          start: String,
          end: String,
        },
        venue: {
          name: String,
          address: String,
          city: String,
          state: String,
          pincode: String,
        },

        assignedStaff: [
          {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Staff",
          },
        ],
        // Paying amount for each in-house staff member on this service
        // (mirrors outsourceStaff[].rentingAmount for outside professionals)
        staffPayments: [
          {
            staff: {
              type: mongoose.Schema.Types.ObjectId,
              ref: "Staff",
            },
            name: String,
            amount: {
              type: Number,
              default: 0,
              min: 0,
            },
          },
        ],

        inventorySelection: [
          {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Inventory",
          },
        ],

        outsourceStaff: [
          {
            personId: {
              type: mongoose.Schema.Types.ObjectId,
              ref: "Client",
            },
            name: String,
            phone: String,
            rentingAmount: {
              type: Number,
              default: 0,
            },
          },
        ],

        outsourceEquipment: [
          {
            sku: String,
            modelNo: String,
            name: String,
            brand: String,
            qty: {
              type: Number,
              default: 1,
            },
            rentingAmount: {
              type: Number,
              default: 0,
            },
            rentingFromPersonId: {
              type: mongoose.Schema.Types.ObjectId,
              ref: "Client",
            },
            rentingFromPersonName: String,
            rentingFromPersonPhone: String,
            email: String,
            phone: String,
            address: String,
          },
        ],
      },
    ],
    services: [
      {
        service: {
          type: String,
          required: true,
        },

        serviceType: {
          type: [String],
          default: [],
        },
        serviceCategory: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "ServiceCategory",
        },
        description: String,
        quantity: {
          type: Number,
          default: 1,
        },
        rate: {
          type: Number,
          required: true,
        },
        amount: {
          type: Number,
          required: true,
        },
      },
    ],
    serviceNeeded: {
      type: String,
      required: true,
    },

    bookingBranch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
    },
    pricing: {
      subtotal: {
        type: Number,
        required: true,
      },
      applyGST: {
        type: Boolean,
        default: false,
      },
      gstAmount: {
        type: Number,
        default: 0,
      },
      gstRate: {
        type: Number,
        default: 0,
      },
      gstIncluded: {
        type: Boolean,
        default: false,
      },
      discountAmount: {
        type: Number,
        default: 0,
      },
      manualTotal: {
        type: Boolean,
        default: false,
      },
      totalAmount: {
        type: Number,
        required: true,
      },
      totalReceived: {
        type: Number,
        default: 0,
        comment: "Total amount received from all payments for this booking",
      },
      advanceAmount: {
        type: Number,
        default: 0,
        comment: "Overpayment/excess amount credited as advance credit",
      },
      remainingAmount: {
        type: Number,
        required: true,
      },
    },
    staffAssignment: [
      {
        staff: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Staff",
        },
        role: String,
        assignedDate: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    equipmentAssignment: [
      {
        equipment: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Inventory",
        },
        quantity: {
          type: Number,
          default: 1,
        },
        assignedDate: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    staffPayments: [
      {
        staff: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Staff",
        },
        amount: {
          type: Number,
          default: 0,
        },
        date: {
          type: Date,
          default: Date.now,
        },
        note: String,
      },
    ],
    travelDetails: {
      method: {
        type: String,
        enum: ["bus", "train", "bike", "car", "other"],
        default: "bike",
      },
      budget: {
        type: Number,
        default: 0,
      },
      givenCash: {
        type: Number,
        default: 0,
      },
      remainingCash: {
        type: Number,
        default: 0,
      },
      travelNotes: String,
    },
    status: {
      type: String,
      enum: [
        "enquiry",
        "pending",
        "confirmed",
        "in_progress",
        "completed",
        "cancelled",
      ],
      default: "enquiry",
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "partial", "completed"],
      default: "pending",
    },

    invoice: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Invoice",
    },
    quotation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Quotation",
    },
    notes: String,
    event: String,
    videoOutput: String,
    photoOutput: String,
    rawOutput: String,
    audioOutput: String,
    videoOutputEnabled: {
      type: Boolean,
      default: false,
    },
    photoOutputEnabled: {
      type: Boolean,
      default: false,
    },
    rawOutputEnabled: {
      type: Boolean,
      default: false,
    },
    audioOutputEnabled: {
      type: Boolean,
      default: false,
    },
    photoSelection: {
      isCompleted: {
        type: Boolean,
        default: false,
      },
      totalPages: {
        type: Number,
        default: 50,
      },
      reminderSent: Date,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  },
);

bookingSchema.index({ company: 1, branch: 1 });
bookingSchema.index({ client: 1 });
bookingSchema.index({ bookingNumber: 1 });
bookingSchema.index({ "functionDetails.date": 1 });
bookingSchema.index({ status: 1 });

bookingSchema.index({ "functionDetailsList.date": 1 });

bookingSchema.index({ "services.service": 1 });

bookingSchema.index({ branch: 1, "functionDetails.date": -1 });
bookingSchema.index({ client: 1, "functionDetails.date": -1 });

module.exports = mongoose.model("Booking", bookingSchema);
