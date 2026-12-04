// Shared client-side AI helpers used when live backend is waking up or unavailable

export const KNOWN_CITIES = [
  "Mumbai",
  "Pune",
  "Delhi",
  "Jaipur",
  "Bengaluru",
  "Bangalore",
  "Hyderabad",
  "Chennai",
  "Ahmedabad",
  "Surat",
  "Goa",
  "Jalgaon",
  "Nagpur",
  "Nashik",
  "Indore",
  "Kolkata",
  "Lucknow",
  "Udaipur",
  "Chandigarh",
  "Kochi",
  "Coimbatore",
  "Vadodara",
  "Bhopal",
  "Agra",
];

/**
 * Find a stored booking in localStorage by full/partial PNR or Order ID.
 */
export function findLocalBookingByPnr(rawQuery) {
  try {
    const query = String(rawQuery || "").trim().toUpperCase();
    const cleanedCode = query.replace(/^PNR[-\s]?/i, "");
    const stored = JSON.parse(localStorage.getItem("userBookings") || "[]");
    if (!Array.isArray(stored) || stored.length === 0) return null;

    return (
      stored.find((b) => {
        const bPnr = String(b.pnr || "").toUpperCase();
        const bId = String(b._id || "").toUpperCase();
        return (
          (bPnr && (bPnr === query || bPnr.endsWith(cleanedCode))) ||
          (bId && (bId === query || bId.endsWith(cleanedCode)))
        );
      }) || null
    );
  } catch (e) {
    return null;
  }
}

/**
 * Normalize a locally stored order object into the PNR modal display shape.
 */
export function formatLocalBookingForPnrModal(order) {
  if (!order) return null;
  return {
    _id: order._id,
    pnr: order.pnr || `PNR-${String(order._id || "").slice(-6).toUpperCase()}`,
    journey: {
      busName: order.busDetails?.name || "IntrCity SmartBus",
      from: order.busDetails?.from || "Mumbai",
      to: order.busDetails?.to || "Pune",
      departure: order.busDetails?.departure || "21:30",
      arrival: order.busDetails?.arrival || "05:30",
      date: order.ticketSummary?.date || new Date().toISOString().split("T")[0],
    },
    booking: {
      seats: order.ticketSummary?.ticket || "L1",
      totalAmount: order.ticketSummary?.amount || 850,
    },
    passengers: Array.isArray(order.passengers) ? order.passengers : [],
    passenger: order.userDetails || {},
  };
}

/**
 * Parse a natural-language route query into { from, to, date, searchUrl, explanation }.
 */
export function parseNlpRouteFallback(rawQuery) {
  const query = String(rawQuery || "").trim();
  const lower = query.toLowerCase();

  let from = null;
  let to = null;

  const fromToMatch = lower.match(/(?:from\s+)?([a-z\s]+?)\s+(?:to|->|se|tak)\s+([a-z\s]+)/i);
  if (fromToMatch) {
    const part1 = fromToMatch[1].trim();
    const part2 = fromToMatch[2].trim();
    from = KNOWN_CITIES.find((c) => part1.includes(c.toLowerCase())) || null;
    to = KNOWN_CITIES.find((c) => part2.includes(c.toLowerCase())) || null;
  }

  if (!from || !to) {
    const matched = KNOWN_CITIES.filter((c) => lower.includes(c.toLowerCase()));
    if (matched.length >= 2) {
      from = matched[0];
      to = matched[1];
    }
  }

  if (from === "Bangalore") from = "Bengaluru";
  if (to === "Bangalore") to = "Bengaluru";

  if (!from || !to || from === to) return null;

  const targetDate = new Date();
  if (lower.includes("tomorrow") || lower.includes("kal")) {
    targetDate.setDate(targetDate.getDate() + 1);
  }
  const dateStr = targetDate.toISOString().split("T")[0];

  return {
    from,
    to,
    date: dateStr,
    searchUrl: `/selectbus?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&date=${dateStr}`,
    explanation: `Smart routed ${from} ➔ ${to} for ${dateStr}`,
  };
}

/**
 * Built-in BlueBot AI engine guaranteeing instant helpful replies even when offline or server-isolated.
 */
export function generateLocalBlueBotReply(rawMessage) {
  const msg = String(rawMessage || "").trim();
  if (!msg) {
    return {
      reply:
        "👋 Hello! I am **BlueBot AI**, your smart Bus Booking & Support Assistant. How can I assist you today?",
      thinking: "Empty prompt received; showed welcome prompt.",
    };
  }

  const lower = msg.toLowerCase();

  // 1. PNR Lookup (from local user bookings)
  const pnrMatch = msg.match(/(?:pnr[-\s]?)?([a-z0-9]{5,24})/i);
  const looksLikePnr =
    lower.includes("pnr") ||
    lower.includes("ticket status") ||
    lower.includes("booking id") ||
    /pnr-[a-z0-9]{4,}/i.test(msg);

  if (looksLikePnr) {
    if (pnrMatch && pnrMatch[1] && !["status", "check", "pnr", "ticket"].includes(pnrMatch[1].toLowerCase())) {
      const localOrder = findLocalBookingByPnr(pnrMatch[0]);
      if (localOrder) {
        const passText = Array.isArray(localOrder.passengers) && localOrder.passengers.length > 0
          ? localOrder.passengers
              .map(
                (p) =>
                  `  • Seat ${p.seat}: **${p.name}** (${
                    String(p.gender).toLowerCase() === "female" ? "🌸 Female" : "🔵 Male"
                  }, Age ${p.age || 25})`
              )
              .join("\n")
          : `  • **${localOrder.userDetails?.name || "Passenger"}**`;

        return {
          reply:
            `📋 **Booking Found for ${localOrder.pnr || pnrMatch[0].toUpperCase()}:**\n\n` +
            `• 🚌 **Bus Operator:** ${localOrder.busDetails?.name || "IntrCity SmartBus"}\n` +
            `• 🛣️ **Route:** ${localOrder.busDetails?.from || "Source"} ➔ ${localOrder.busDetails?.to || "Destination"}\n` +
            `• 📅 **Travel Date:** ${String(localOrder.ticketSummary?.date || "").split("T")[0]}\n` +
            `• 💺 **Seat(s):** ${localOrder.ticketSummary?.ticket || "L1"}\n` +
            `• 👥 **Passenger(s):**\n${passText}\n` +
            `• 💵 **Total Paid:** ₹${localOrder.ticketSummary?.amount || 850}\n` +
            `• 🟢 **Status:** **CONFIRMED** ✅\n\n` +
            `👉 [View or Print Ticket in My Tickets](/myticket)`,
          thinking: `Matched PNR '${pnrMatch[0]}' in active session booking records.`,
        };
      }
    }

    return {
      reply:
        "🎟️ **Check Your PNR & Live Ticket Status:**\n\n" +
        "• Open [My Tickets](/myticket) to view all your confirmed tickets, download PDFs, and copy your PNR.\n" +
        "• Or paste your exact PNR code here (e.g. `PNR-DJ-12345`) to inspect your booking summary!",
      thinking: "Guided user to My Tickets and PNR format verification.",
    };
  }

  // 2. Multi-Passenger Booking (Male + Female)
  if (
    lower.includes("multiple ticket") ||
    lower.includes("multi ticket") ||
    lower.includes("2 ticket") ||
    lower.includes("two ticket") ||
    lower.includes("male and female") ||
    lower.includes("male & female") ||
    lower.includes("multiple seat")
  ) {
    return {
      reply:
        "👥 **Multi-Passenger Booking (Male & Female) Guide:**\n\n" +
        "1. 💺 **Select Multiple Seats:** Click any 2 or more white available seats on the coach map — they turn green (Selected).\n" +
        "2. 📝 **Separate Passenger Cards:** Step 1 creates an individual card for each seat so you can assign **Male** or **Female** separately.\n" +
        "3. 💳 **Unified Checkout & E-Ticket:** All passengers and seat/berth numbers appear cleanly on one PNR & PDF E-Ticket!",
      thinking: "Explained multi-passenger mixed-gender seat selection and checkout.",
    };
  }

  // 3. Pink vs Blue Seats
  if (
    lower.includes("pink") ||
    lower.includes("blue seat") ||
    lower.includes("ladies") ||
    lower.includes("female") ||
    lower.includes("male") ||
    lower.includes("gender")
  ) {
    return {
      reply:
        "💺 **Seat Color & Gender Berth Guide:**\n\n" +
        "• 🌸 **Pink Berth (Ladies):** Booked by a female passenger and protected exclusively for women.\n" +
        "• 🔵 **Blue Berth (Male):** Booked by a male passenger.\n" +
        "• ⚪ **White Berth (Available):** Open for anyone to click and select.\n" +
        "• 🟢 **Green Berth (Selected):** Currently in your booking cart.\n\n" +
        "🔒 Male travelers cannot book seats already marked pink for ladies safety.",
      thinking: "Provided Pink/Blue/White/Green berth legend and safety rule.",
    };
  }

  // 4. Payment Options & Issues
  if (
    lower.includes("payment") ||
    lower.includes("pay") ||
    lower.includes("upi") ||
    lower.includes("card") ||
    lower.includes("razorpay") ||
    lower.includes("netbanking")
  ) {
    return {
      reply:
        "💳 **Supported Payment Methods:**\n\n" +
        "1. 📱 **UPI / QR:** Google Pay, PhonePe, Paytm, BHIM UPI\n" +
        "2. 💳 **Credit / Debit Card:** Visa, MasterCard, RuPay, Maestro\n" +
        "3. 🏛️ **Net Banking:** SBI, HDFC, ICICI, Axis & 50+ banks\n" +
        "4. ⚡ **Razorpay Gateway:** Instant official checkout\n\n" +
        "All payments immediately issue your unique **PNR** and downloadable **PDF E-Ticket**!",
      thinking: "Listed supported payment options and instant E-Ticket issuance.",
    };
  }

  // 5. My Tickets & Print/PDF
  if (
    lower.includes("my ticket") ||
    lower.includes("myticket") ||
    lower.includes("download") ||
    lower.includes("print")
  ) {
    return {
      reply:
        "🎟️ **View, Print & Download Your E-Ticket:**\n\n" +
        "• Open [My Tickets](/myticket) from the top menu.\n" +
        "• Tap **Download Ticket (PDF)** on any booking card to view the GST Tax Invoice & QR Boarding Pass or save a crisp A4 PDF.\n\n" +
        "👉 [Open My Tickets Now](/myticket)",
      thinking: "Provided My Tickets and PDF download directions.",
    };
  }

  // 6. How to Book
  if (lower.includes("how to book") || lower.includes("book ticket") || lower.includes("booking")) {
    return {
      reply:
        "🎫 **How to Book in 3 Quick Steps:**\n\n" +
        "1. 🔍 Enter your **From** & **To** cities and **Date** on the [Home Page](/), then tap **Search Buses**.\n" +
        "2. 💺 Choose a bus and tap **Select Seats** to pick your berths on Lower or Upper Deck.\n" +
        "3. 💳 Fill passenger details, pick UPI/Card/NetBanking/Razorpay, and get your instant **PNR & E-Ticket**!",
      thinking: "Outlined 3-step booking flow.",
    };
  }

  // 7. Cancellation & Refund
  if (lower.includes("cancel") || lower.includes("refund")) {
    return {
      reply:
        "📋 **Cancellation & Refund Policy:**\n\n" +
        "• 🟢 **24+ Hours before departure:** 95%–100% Instant Refund\n" +
        "• 🟡 **12–24 Hours before departure:** 80% Refund\n" +
        "• 🟠 **6–12 Hours before departure:** 50% Refund\n\n" +
        "Tap **Cancel & Refund** on any card inside [My Tickets](/myticket) to preview your exact refund amount before confirming.",
      thinking: "Returned cancellation policy tiers and My Tickets shortcut.",
    };
  }

  // 8. Run Commands / Contact / Demo Login
  if (lower.includes("command") || lower.includes("run") || lower.includes("start")) {
    return {
      reply:
        "💻 **Project Run Commands:**\n\n" +
        "• Full-stack server: `npm start` (serves both API & built client on port `8080`)\n" +
        "• Client dev mode: `npm --prefix code/client start` (port `3000`)",
      thinking: "Returned project start commands.",
    };
  }

  if (lower.includes("contact") || lower.includes("support") || lower.includes("help") || lower.includes("call")) {
    return {
      reply:
        "📞 **24x7 BlueBus Customer Support:**\n\n" +
        "• ☎️ **Helpline:** `1800-258-3287`\n" +
        "• ✉️ **Email:** `support@bluebus.in`\n" +
        "• 💬 Ask me any booking, route, PNR, or seat question right here!",
      thinking: "Provided customer support details.",
    };
  }

  if (lower.includes("demo") || lower.includes("login") || lower.includes("password")) {
    return {
      reply:
        "🔑 **Demo Account Credentials:**\n\n" +
        "• **Email:** `demo@gmail.com`\n" +
        "• **Password:** `password123`\n\n" +
        "Or tap **👤 Raju Rastogi** on the [Sign In Page](/signin) for 1-click sign in!",
      thinking: "Shared demo login credentials and 1-click sign-in info.",
    };
  }

  // 9. Route Search & Cheapest Bus Recommendation
  const parsedRoute = parseNlpRouteFallback(msg);
  if (parsedRoute) {
    const isBudget = lower.includes("cheap") || lower.includes("budget");
    return {
      reply:
        `🤖 **Route Match Found: ${parsedRoute.from} ➔ ${parsedRoute.to}**\n\n` +
        `• 🏆 **Top Rated:** IntrCity SmartBus (Volvo Multi-Axle AC Sleeper) — ₹850 (4.8★)\n` +
        `• 💰 **${isBudget ? "Best Value" : "Lowest Fare"}:** Zingbus Electric Plus (AC Seater) — ₹650 (4.6★)\n` +
        `• 🛏️ **Luxury Choice:** VRL Travels Multi-Axle — ₹1,100 (4.9★)\n\n` +
        `👉 [View All ${parsedRoute.from} to ${parsedRoute.to} Buses](${parsedRoute.searchUrl})`,
      thinking: `Parsed route '${parsedRoute.from} -> ${parsedRoute.to}' and matched scheduled fleet options.`,
    };
  }

  if (lower.includes("cheap")) {
    return {
      reply:
        "💰 **Cheapest Bus Options Starting ₹480 – ₹650:**\n\n" +
        "• **Mumbai ➔ Pune** from ₹650 (`Zingbus Electric Plus`)\n" +
        "• **Delhi ➔ Jaipur** from ₹650 (`Zingbus Electric Plus`)\n\n" +
        "👉 [Search Mumbai to Pune](/selectbus?from=Mumbai&to=Pune) | [Search Delhi to Jaipur](/selectbus?from=Delhi&to=Jaipur)",
      thinking: "Returned budget bus routes.",
    };
  }

  // 10. Default Helpful Menu
  return {
    reply:
      "👋 **Hi! I'm BlueBot AI, ready to help!**\n\n" +
      "Try asking me:\n" +
      "• 🚌 *'Mumbai to Pune'* or *'Delhi to Jaipur'*\n" +
      "• 🌸 *'Pink vs Blue seats'*\n" +
      "• 👥 *'How to book 2 tickets (Male & Female)'*\n" +
      "• 🎟️ *'Check PNR Status'*\n" +
      "• 💳 *'Payment options'*\n" +
      "• 📋 *'Cancellation & refund policy'*\n\n" +
      "👉 [Search Buses on Home Page](/) | [View My Tickets](/myticket)",
    thinking: "Displayed BlueBot AI interactive help menu.",
  };
}
