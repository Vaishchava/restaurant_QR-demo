import type { Language, OrderStatus, ServingVessel } from "@/types/database";

export interface UiCopy {
  languageLabel: string;
  tableBadge: string;
  searchPlaceholder: string;
  clearSearch: string;
  allCategories: string;
  vegOnly: string;
  nonVeg: string;
  veg: string;
  samplePhoto: string;
  soldOut: string;
  noDishesFound: string;
  noDishesHint: string;
  vesselPlate: string;
  vesselBowl: string;
  vesselGlass: string;
  servesLabelMap: Record<string, string>;
  menuCountLabel: string;
  tabMenu: string;
  tabOrders: string;
  addBtn: string;
  viewCart: string;
  cartTitle: string;
  cartEmpty: string;
  itemNoteLabel: string;
  itemNotePlaceholder: string;
  quickNotes: string[];
  subtotalLabel: string;
  priceNote: string;
  placeOrderBtn: string;
  placingOrderBtn: string;
  closeCart: string;
  removeItem: string;
  increaseQty: string;
  decreaseQty: string;
  orderSuccessTitle: string;
  orderSuccessFirst: string;
  orderSuccessAddon: string;
  orderDuplicateNote: string;
  ordersEmptyTitle: string;
  ordersEmptyBody: string;
  browseMenuBtn: string;
  orderNumberPrefix: string;
  firstOrderBadge: string;
  addonBadge: string;
  etaWaiting: string;
  etaReady: string;
  etaServed: string;
  statusLabels: Record<OrderStatus, string>;
  totalLabel: string;
  refreshOrders: string;
  orderMoreBtn: string;
  liveConnected: string;
  offlineBanner: string;
  reconnectingBanner: string;
  offlineOrderBlocked: string;
  sessionClosedBanner: string;
  refreshPageBtn: string;
  soldOutErrorPrefix: string;
  invalidTitle: string;
  invalidBody: string;
  invalidHint: string;
  backHome: string;
  footerDemoNote: string;
  loadingSession: string;
  sessionError: string;
  retryBtn: string;
}

export const LANGUAGE_OPTIONS: { code: Language; label: string; short: string }[] = [
  { code: "en", label: "English", short: "EN" },
  { code: "mr", label: "मराठी", short: "मराठी" },
  { code: "hi", label: "हिन्दी", short: "हिन्दी" },
];

export const UI_COPY: Record<Language, UiCopy> = {
  en: {
    languageLabel: "Language",
    tableBadge: "Table",
    searchPlaceholder: "Search dishes...",
    clearSearch: "Clear",
    allCategories: "All",
    vegOnly: "Veg only",
    nonVeg: "Non-Veg",
    veg: "Veg",
    samplePhoto: "Sample photo",
    soldOut: "Sold out",
    noDishesFound: "No matching dishes found",
    noDishesHint: "Try clearing the search or choosing another category.",
    vesselPlate: "Plate",
    vesselBowl: "Bowl",
    vesselGlass: "Glass",
    servesLabelMap: {
      "Serves 1": "Serves 1",
      "Serves 1–2": "Serves 1–2",
      "Serves 2": "Serves 2",
    },
    menuCountLabel: "dishes",
    tabMenu: "Menu",
    tabOrders: "Orders",
    addBtn: "Add",
    viewCart: "View Cart",
    cartTitle: "Your Cart",
    cartEmpty: "Your cart is empty.",
    itemNoteLabel: "Kitchen note (optional)",
    itemNotePlaceholder: "e.g. Less spicy, Jain / no onion",
    quickNotes: ["Less spicy", "No onion/garlic", "Extra chutney"],
    subtotalLabel: "Estimated subtotal",
    priceNote: "Final prices are always confirmed from the restaurant menu on our server.",
    placeOrderBtn: "Place Order",
    placingOrderBtn: "Placing order...",
    closeCart: "Close",
    removeItem: "Remove",
    increaseQty: "Increase quantity",
    decreaseQty: "Decrease quantity",
    orderSuccessTitle: "Order sent to kitchen!",
    orderSuccessFirst: "Waiting for waiter approval. We'll update this screen live.",
    orderSuccessAddon: "Add-on accepted straight away!",
    orderDuplicateNote: "This order was already received — no duplicate created.",
    ordersEmptyTitle: "No orders yet",
    ordersEmptyBody: "Add dishes from the menu to place your table order.",
    browseMenuBtn: "Browse Menu",
    orderNumberPrefix: "Order #",
    firstOrderBadge: "First order",
    addonBadge: "Add-on",
    etaWaiting: "Ready in about 15 minutes",
    etaReady: "Your order is ready!",
    etaServed: "Served — enjoy your meal!",
    statusLabels: {
      awaiting_approval: "Waiting for approval",
      accepted: "Accepted",
      preparing: "Preparing",
      ready: "Ready",
      served: "Served",
      cancelled: "Cancelled",
    },
    totalLabel: "Total",
    refreshOrders: "Refresh",
    orderMoreBtn: "Add more dishes",
    liveConnected: "Live updates on",
    offlineBanner: "You are offline. Your cart is saved on this phone.",
    reconnectingBanner: "Connection dropped. Reconnecting — orders will reload automatically.",
    offlineOrderBlocked: "Reconnect to place your order. Your cart is safely saved.",
    sessionClosedBanner: "This table bill has been closed. Refresh to start a new table order.",
    refreshPageBtn: "Start Fresh",
    soldOutErrorPrefix: "Sold out — please remove:",
    invalidTitle: "Table QR not recognized",
    invalidBody: "This QR link does not match an active table.",
    invalidHint: "Please scan the QR code placed on your dining table again, or ask a staff member for help.",
    backHome: "Go to demo home",
    footerDemoNote: "Smart QR Restaurant Demo · No real payments processed.",
    loadingSession: "Connecting your table...",
    sessionError: "Could not connect your table right now.",
    retryBtn: "Retry",
  },
  mr: {
    languageLabel: "भाषा",
    tableBadge: "टेबल",
    searchPlaceholder: "पदार्थ शोधा...",
    clearSearch: "साफ करा",
    allCategories: "सर्व",
    vegOnly: "फक्त शाकाहारी",
    nonVeg: "मांसाहारी",
    veg: "शाकाहारी",
    samplePhoto: "नमुना फोटो",
    soldOut: "संपले",
    noDishesFound: "जुळणारे पदार्थ सापडले नाहीत",
    noDishesHint: "शोध साफ करा किंवा दुसरा विभाग निवडा.",
    vesselPlate: "प्लेट",
    vesselBowl: "बाऊल",
    vesselGlass: "ग्लास",
    servesLabelMap: {
      "Serves 1": "1 व्यक्तीसाठी",
      "Serves 1–2": "1–2 व्यक्तींसाठी",
      "Serves 2": "2 व्यक्तींसाठी",
    },
    menuCountLabel: "पदार्थ",
    tabMenu: "मेनू",
    tabOrders: "ऑर्डर",
    addBtn: "जोडा",
    viewCart: "कार्ट पहा",
    cartTitle: "तुमचे कार्ट",
    cartEmpty: "तुमचे कार्ट रिकामे आहे.",
    itemNoteLabel: "किचन सूचना (ऐच्छिक)",
    itemNotePlaceholder: "उदा. कमी तिखट, जैन / कांदा नाही",
    quickNotes: ["कमी तिखट", "कांदा-लसूण नाही", "जास्त चटणी"],
    subtotalLabel: "अंदाजित एकूण",
    priceNote: "अंतिम किंमत नेहमी सर्व्हरवरील मेनूमधून तपासली जाते.",
    placeOrderBtn: "ऑर्डर द्या",
    placingOrderBtn: "ऑर्डर पाठवत आहे...",
    closeCart: "बंद करा",
    removeItem: "काढा",
    increaseQty: "संख्या वाढवा",
    decreaseQty: "संख्या कमी करा",
    orderSuccessTitle: "ऑर्डर किचनमध्ये पाठवली!",
    orderSuccessFirst: "वेटरच्या मंजुरीची प्रतीक्षा आहे. येथे लाईव्ह अपडेट दिसेल.",
    orderSuccessAddon: "अतिरिक्त ऑर्डर लगेच स्वीकारली!",
    orderDuplicateNote: "ही ऑर्डर आधीच मिळाली आहे — दुप्पट ऑर्डर झालेली नाही.",
    ordersEmptyTitle: "अजून कोणतीही ऑर्डर नाही",
    ordersEmptyBody: "ऑर्डर देण्यासाठी मेनूमधून पदार्थ निवडा.",
    browseMenuBtn: "मेनू पहा",
    orderNumberPrefix: "ऑर्डर #",
    firstOrderBadge: "पहिली ऑर्डर",
    addonBadge: "अतिरिक्त",
    etaWaiting: "सुमारे 15 मिनिटांत तयार",
    etaReady: "तुमची ऑर्डर तयार आहे!",
    etaServed: "वाढले आहे — जेवणाचा आस्वाद घ्या!",
    statusLabels: {
      awaiting_approval: "मंजुरीची प्रतीक्षा",
      accepted: "स्वीकारले",
      preparing: "तयार होत आहे",
      ready: "तयार आहे",
      served: "वाढले",
      cancelled: "रद्द केले",
    },
    totalLabel: "एकूण",
    refreshOrders: "रिफ्रेश",
    orderMoreBtn: "आणखी पदार्थ जोडा",
    liveConnected: "लाईव्ह अपडेट सुरू",
    offlineBanner: "इंटरनेट बंद आहे. तुमचे कार्ट या फोनवर सुरक्षित जतन आहे.",
    reconnectingBanner: "कनेक्शन तुटले आहे. पुन्हा जोडल्यावर ऑर्डर आपोआप लोड होतील.",
    offlineOrderBlocked: "ऑर्डर देण्यासाठी पुन्हा इंटरनेट जोडा. कार्ट सुरक्षित आहे.",
    sessionClosedBanner: "या टेबलचे बिल पूर्ण झाले आहे. नवीन ऑर्डरसाठी रिफ्रेश करा.",
    refreshPageBtn: "नवीन सुरू करा",
    soldOutErrorPrefix: "संपले आहे — कृपया काढा:",
    invalidTitle: "टेबल QR ओळखला गेला नाही",
    invalidBody: "ही QR लिंक कोणत्याही सक्रिय टेबलशी जुळत नाही.",
    invalidHint: "कृपया तुमच्या टेबलवरील QR कोड पुन्हा स्कॅन करा किंवा स्टाफची मदत घ्या.",
    backHome: "डेमो मुख्य पानावर जा",
    footerDemoNote: "स्मार्ट QR रेस्टॉरंट डेमो · येथे कोणतेही खरे पेमेंट नाही.",
    loadingSession: "टेबल जोडत आहे...",
    sessionError: "सध्या टेबल जोडता आले नाही.",
    retryBtn: "पुन्हा प्रयत्न करा",
  },
  hi: {
    languageLabel: "भाषा",
    tableBadge: "टेबल",
    searchPlaceholder: "डिश खोजें...",
    clearSearch: "हटाएं",
    allCategories: "सभी",
    vegOnly: "सिर्फ वेज",
    nonVeg: "नॉन-वेज",
    veg: "वेज",
    samplePhoto: "नमूना फ़ोटो",
    soldOut: "खत्म हो गया",
    noDishesFound: "कोई मिलती-जुलती डिश नहीं मिली",
    noDishesHint: "खोज हटाएं या दूसरी कैटेगरी चुनें।",
    vesselPlate: "प्लेट",
    vesselBowl: "बाउल",
    vesselGlass: "ग्लास",
    servesLabelMap: {
      "Serves 1": "1 व्यक्ति के लिए",
      "Serves 1–2": "1–2 लोगों के लिए",
      "Serves 2": "2 लोगों के लिए",
    },
    menuCountLabel: "डिश",
    tabMenu: "मेनू",
    tabOrders: "ऑर्डर",
    addBtn: "जोड़ें",
    viewCart: "कार्ट देखें",
    cartTitle: "आपका कार्ट",
    cartEmpty: "आपका कार्ट खाली है।",
    itemNoteLabel: "किचन नोट (वैकल्पिक)",
    itemNotePlaceholder: "जैसे कम तीखा, जैन / बिना प्याज़",
    quickNotes: ["कम तीखा", "बिना प्याज़-लहसुन", "एक्स्ट्रा चटनी"],
    subtotalLabel: "अनुमानित कुल",
    priceNote: "अंतिम कीमत हमेशा सर्वर पर मेनू से जांची जाती है।",
    placeOrderBtn: "ऑर्डर करें",
    placingOrderBtn: "ऑर्डर भेज रहे हैं...",
    closeCart: "बंद करें",
    removeItem: "हटाएं",
    increaseQty: "मात्रा बढ़ाएं",
    decreaseQty: "मात्रा घटाएं",
    orderSuccessTitle: "ऑर्डर किचन को भेज दिया गया!",
    orderSuccessFirst: "वेटर की मंज़ूरी का इंतज़ार है। यहाँ लाइव अपडेट मिलेगा।",
    orderSuccessAddon: "एक्स्ट्रा ऑर्डर तुरंत स्वीकार हो गया!",
    orderDuplicateNote: "यह ऑर्डर पहले ही मिल चुका है — डुप्लिकेट नहीं बना।",
    ordersEmptyTitle: "अभी कोई ऑर्डर नहीं है",
    ordersEmptyBody: "ऑर्डर करने के लिए मेनू से डिश जोड़ें।",
    browseMenuBtn: "मेनू देखें",
    orderNumberPrefix: "ऑर्डर #",
    firstOrderBadge: "पहला ऑर्डर",
    addonBadge: "ऐड-ऑन",
    etaWaiting: "लगभग 15 मिनट में तैयार",
    etaReady: "आपका ऑर्डर तैयार है!",
    etaServed: "परोसा गया — भोजन का आनंद लें!",
    statusLabels: {
      awaiting_approval: "मंज़ूरी का इंतज़ार",
      accepted: "स्वीकार हुआ",
      preparing: "बन रहा है",
      ready: "तैयार है",
      served: "परोसा गया",
      cancelled: "रद्द हुआ",
    },
    totalLabel: "कुल",
    refreshOrders: "रिफ्रेश",
    orderMoreBtn: "और डिश जोड़ें",
    liveConnected: "लाइव अपडेट चालू",
    offlineBanner: "इंटरनेट बंद है। आपका कार्ट इस फ़ोन में सेव है।",
    reconnectingBanner: "कनेक्शन टूट गया है। दोबारा जुड़ते ही ऑर्डर रीलोड होंगे।",
    offlineOrderBlocked: "ऑर्डर करने के लिए दोबारा कनेक्ट करें। कार्ट सेव है।",
    sessionClosedBanner: "इस टेबल का बिल बंद हो चुका है। नए ऑर्डर के लिए रिफ्रेश करें।",
    refreshPageBtn: "नया शुरू करें",
    soldOutErrorPrefix: "खत्म हो गया — कृपया हटाएं:",
    invalidTitle: "टेबल QR पहचाना नहीं गया",
    invalidBody: "यह QR लिंक किसी सक्रिय टेबल से मेल नहीं खाता।",
    invalidHint: "कृपया अपनी टेबल पर लगा QR कोड फिर से स्कैन करें या स्टाफ से मदद लें।",
    backHome: "डेमो होम पर जाएं",
    footerDemoNote: "स्मार्ट QR रेस्टॉरंट डेमो · यहाँ कोई असली पेमेंट नहीं है।",
    loadingSession: "टेबल जोड़ा जा रहा है...",
    sessionError: "अभी टेबल कनेक्ट नहीं हो सका।",
    retryBtn: "फिर से कोशिश करें",
  },
};

export function getVesselLabel(vessel: ServingVessel, lang: Language): string {
  const copy = UI_COPY[lang];
  if (vessel === "bowl") return copy.vesselBowl;
  if (vessel === "glass") return copy.vesselGlass;
  return copy.vesselPlate;
}

export function getLocalizedField(
  item: { name_en: string; name_mr: string; name_hi: string },
  lang: Language
): string {
  if (lang === "mr") return item.name_mr || item.name_en;
  if (lang === "hi") return item.name_hi || item.name_en;
  return item.name_en;
}

export function getLocalizedOrderItemName(
  item: { dish_name_en: string; dish_name_mr: string; dish_name_hi: string },
  lang: Language
): string {
  if (lang === "mr") return item.dish_name_mr || item.dish_name_en;
  if (lang === "hi") return item.dish_name_hi || item.dish_name_en;
  return item.dish_name_en;
}

export function getLocalizedDescription(
  item: { description_en: string; description_mr: string; description_hi: string },
  lang: Language
): string {
  if (lang === "mr") return item.description_mr || item.description_en;
  if (lang === "hi") return item.description_hi || item.description_en;
  return item.description_en;
}

export function getRestaurantName(
  rest: { name: string; name_mr: string; name_hi: string },
  lang: Language
): string {
  if (lang === "mr") return rest.name_mr || rest.name;
  if (lang === "hi") return rest.name_hi || rest.name;
  return rest.name;
}

export function getServesLabel(raw: string, lang: Language): string {
  return UI_COPY[lang].servesLabelMap[raw] ?? raw;
}
