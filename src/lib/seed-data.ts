import { fyEnd } from "./insights";
import { addDays, invoiceInterest, isValidGstin, round2, statutoryDueDate, type Payment } from "./legal";
import { earlyDiscountOffer } from "./negotiate";
import type { Lang } from "./templates";

export const SANDBOX_TEMPLATES = ["biz_utkal", "biz_kalinga", "biz_gopalpur", "biz_chilika"] as const;
export type SandboxTemplate = (typeof SANDBOX_TEMPLATES)[number];

// Fictional registrations. Let the same validator used by intake choose the check digit.
function gstin(prefix: string) {
  for (const digit of "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    if (isValidGstin(prefix + digit)) return prefix + digit;
  }
  throw new Error(`Invalid demo GSTIN prefix: ${prefix}`);
}

export const businesses = [
  {
    id: "biz_utkal",
    name: "Utkal Handloom Weavers",
    owner_name: "Sabita Behera",
    phone: "+91 90000 00001",
    email: "utkal.demo@example.com",
    address: "Plot 14, Weavers Colony, Nuapatna",
    city: "Cuttack",
    state: "Odisha",
    udyam_no: "UDYAM-OD-19-0012345",
    udyam_registered_on: "2021-03-15",
    category: "micro",
    nic_code: "13121",
    gstin: gstin("21ABCDE1234F1Z"),
    upi_id: "utkal.demo@upi",
    language: "od-IN",
  },
  {
    id: "biz_kalinga",
    name: "Kalinga Fab Works",
    owner_name: "Rakesh Mohanty",
    phone: "+91 90000 00002",
    email: "kalinga.demo@example.com",
    address: "Shed 7, Jagatpur Industrial Estate",
    city: "Cuttack",
    state: "Odisha",
    udyam_no: "UDYAM-OD-08-0067890",
    udyam_registered_on: "2022-08-01",
    category: "small",
    nic_code: "25111",
    gstin: gstin("21FGHIJ5678K1Z"),
    upi_id: "kalinga.demo@upi",
    language: "hi-IN",
  },
  {
    id: "biz_gopalpur",
    name: "Gopalpur Spice Mills",
    owner_name: "Laxmi Panda",
    phone: "+91 90000 00003",
    email: "gopalpur.demo@example.com",
    address: "Plot 22, Industrial Estate, Chandrapur",
    city: "Berhampur",
    state: "Odisha",
    udyam_no: "UDYAM-OD-07-0034567",
    udyam_registered_on: "2020-11-10",
    category: "micro",
    nic_code: "10799",
    gstin: gstin("21KLMNO2345P1Z"),
    upi_id: "gopalpur.demo@upi",
    language: "en-IN",
  },
  {
    id: "biz_chilika",
    name: "Chilika Digital Services",
    owner_name: "Arindam Chatterjee",
    phone: "+91 90000 00004",
    email: "chilika.demo@example.com",
    address: "4th Floor, Infocity Road, Patia",
    city: "Bhubaneswar",
    state: "Odisha",
    udyam_no: "UDYAM-OD-19-0078901",
    udyam_registered_on: "2019-07-22",
    category: "small",
    nic_code: "62011",
    gstin: gstin("21PQRST6789U1Z"),
    upi_id: "chilika.demo@upi",
    language: "bn-IN",
  },
] as const;

function buyer(id: string, name: string, contact: string, phone: number, lang: Lang, registration: string, address: string) {
  return { id, name, contact, phone: `+91 90000 ${phone}`, lang, gstin: gstin(registration), address };
}

export const buyers = {
  biz_utkal: [
    buyer("buy_shreeram", "Shree Ram Textiles", "Mahesh Agarwal", 10001, "hi-IN", "24AAACS1234B1Z", "Ring Road, Surat, Gujarat"),
    buyer("buy_bharat", "Bharat Garments Pvt Ltd", "Subhash Ghosh", 10002, "bn-IN", "19AABCB5678C1Z", "Burrabazar, Kolkata, West Bengal"),
    buyer("buy_puri", "Puri Saree Emporium", "Jagannath Das", 10003, "od-IN", "21AAFPD9012D1Z", "Grand Road, Puri, Odisha"),
    buyer("buy_mahanadi", "Mahanadi Handlooms", "Sasmita Sahu", 10004, "od-IN", "21AKMPS3812K1Z", "Market Building, Bhubaneswar, Odisha"),
    buyer("buy_sutra", "Sutra Retail Pvt Ltd", "Nisha Mehta", 10005, "hi-IN", "27AACCS3074M1Z", "Hindmata Market, Mumbai, Maharashtra"),
    buyer("buy_avadh", "Avadh Vastra Bhandar", "Rohit Gupta", 10006, "hi-IN", "09BEWPG1826G1Z", "Aminabad, Lucknow, Uttar Pradesh"),
    buyer("buy_ujjwal", "Ujjwal Exports Pvt Ltd", "Kunal Jain", 10007, "hi-IN", "07AAECU9426J1Z", "Chandni Chowk, Delhi"),
    buyer("buy_nandi", "Nandi Loom House", "Anita Rao", 10008, "en-IN", "29AKTPR2746R1Z", "Chickpet, Bengaluru, Karnataka"),
    buyer("buy_kaveri", "Kaveri Silks", "Divya Krishnan", 10009, "en-IN", "33ABKPK6259D1Z", "T Nagar, Chennai, Tamil Nadu"),
    buyer("buy_padma", "Padma Bastralaya", "Mita Sen", 10010, "bn-IN", "19AVDPS4173L1Z", "Gariahat, Kolkata, West Bengal"),
    buyer("buy_arya", "Arya Crafts", "Soumya Patnaik", 10011, "od-IN", "21ALIPP8041C1Z", "Modipara, Sambalpur, Odisha"),
    buyer("buy_marwar", "Marwar Textile House", "Gopal Rathi", 10012, "hi-IN", "08AAHFM4521K1Z", "Johari Bazaar, Jaipur, Rajasthan"),
    buyer("buy_charminar", "Charminar Silk Centre", "Farhan Qureshi", 10013, "en-IN", "36AAKFC7390P1Z", "Begum Bazaar, Hyderabad, Telangana"),
    buyer("buy_malabar", "Malabar Weaves", "Anjali Nair", 10014, "en-IN", "32ABMPN5512Q1Z", "MG Road, Kochi, Kerala"),
  ],
  biz_kalinga: [
    buyer("buy_steel", "Eastern Steel Structures", "Vikram Singh", 10101, "hi-IN", "20AADCE3456E1Z", "Adityapur, Jamshedpur, Jharkhand"),
    buyer("buy_konark", "Konark Process Equipment Pvt Ltd", "Alok Mishra", 10102, "od-IN", "21AADCK8143M1Z", "Mancheswar, Bhubaneswar, Odisha"),
    buyer("buy_delta", "Delta Conveyor Systems", "Pradip Bose", 10103, "bn-IN", "19AKBPB8671B1Z", "Dasnagar, Howrah, West Bengal"),
    buyer("buy_orion", "Orion Plant Services Pvt Ltd", "Deepak Shah", 10104, "hi-IN", "24AABCO4631J1Z", "Makarpura, Vadodara, Gujarat"),
    buyer("buy_coastal", "Coastal Hoists", "Ravi Kumar", 10105, "en-IN", "33ARCPK7124R1Z", "Ambattur, Chennai, Tamil Nadu"),
    buyer("buy_brahmani", "Brahmani Engineering", "Bijay Pradhan", 10106, "od-IN", "21ADCPP2218B1Z", "Kalunga, Rourkela, Odisha"),
    buyer("buy_subarnarekha", "Subarnarekha Machinery", "Suman Dey", 10108, "bn-IN", "19AKUPD8237D1Z", "Industrial Estate, Durgapur, West Bengal"),
    buyer("buy_narmada", "Narmada Infra Pvt Ltd", "Vani Iyer", 10107, "en-IN", "29AACCN4908H1Z", "Peenya, Bengaluru, Karnataka"),
    buyer("buy_vindhya", "Vindhya Cement Projects Pvt Ltd", "Arvind Tiwari", 10109, "hi-IN", "23AADCV6614F1Z", "Govindpura, Bhopal, Madhya Pradesh"),
    buyer("buy_brahmaputra", "Brahmaputra Power Engineering", "Manoj Baruah", 10110, "en-IN", "18AAFFB2290N1Z", "Amingaon, Guwahati, Assam"),
    buyer("buy_paradip", "Paradip Port Services", "Satyajit Nayak", 10111, "od-IN", "21AAJFP7745L1Z", "Port Road, Paradip, Odisha"),
  ],
  biz_gopalpur: [
    buyer("buy_annapurna", "Annapurna Foods Pvt Ltd", "Ramesh Reddy", 10201, "en-IN", "36AAECA4417R1Z", "Kukatpally, Hyderabad, Telangana"),
    buyer("buy_rasoi", "Rasoi Retail Pvt Ltd", "Pooja Shah", 10202, "hi-IN", "27AAHCR5590K1Z", "Vashi, Navi Mumbai, Maharashtra"),
    buyer("buy_kalpataru", "Kalpataru Stores", "Bikash Swain", 10203, "od-IN", "21ABRPS6631N1Z", "Unit 2, Bhubaneswar, Odisha"),
    buyer("buy_ganga", "Ganga Masala Traders", "Sanjay Yadav", 10204, "hi-IN", "10ACFPY2214M1Z", "Masaurhi, Patna, Bihar"),
    buyer("buy_sundarban", "Sundarban Grocers", "Tapas Mondal", 10205, "bn-IN", "19ADFPM7782G1Z", "Baruipur, Kolkata, West Bengal"),
    buyer("buy_coromandel", "Coromandel Hotels Pvt Ltd", "Lakshmi Narayanan", 10206, "en-IN", "33AAFCC8810P1Z", "Nungambakkam, Chennai, Tamil Nadu"),
    buyer("buy_vizag", "Vizag Food Exports", "Srinivas Rao", 10207, "en-IN", "37AAJFV3392H1Z", "Gajuwaka, Visakhapatnam, Andhra Pradesh"),
    buyer("buy_raipur", "Chhattisgarh Kirana Mart", "Neha Agrawal", 10208, "hi-IN", "22AFKPA4458C1Z", "Pandri, Raipur, Chhattisgarh"),
    buyer("buy_barabati", "Barabati Caterers", "Prasanta Rout", 10209, "od-IN", "21AHNPR1907D1Z", "Buxi Bazaar, Cuttack, Odisha"),
    buyer("buy_kamrup", "Kamrup Food Products", "Rupjyoti Kalita", 10210, "en-IN", "18AAKFK6624E1Z", "Beltola, Guwahati, Assam"),
  ],
  biz_chilika: [
    buyer("buy_tollygunge", "Tollygunge Studios Pvt Ltd", "Riya Banerjee", 10301, "bn-IN", "19AAHCT7713F1Z", "Tollygunge, Kolkata, West Bengal"),
    buyer("buy_deccan", "Deccan Logistics Pvt Ltd", "Akash Kulkarni", 10302, "en-IN", "27AAGCD9046B1Z", "Hinjewadi, Pune, Maharashtra"),
    buyer("buy_coopbank", "Mahanadi Urban Cooperative Bank", "Sudhir Mohapatra", 10303, "od-IN", "21AABAM5521L1Z", "Saheed Nagar, Bhubaneswar, Odisha"),
    buyer("buy_ranchi", "Ranchi Minerals Ltd", "Amit Oraon", 10304, "hi-IN", "20AACCR3381K1Z", "Doranda, Ranchi, Jharkhand"),
    buyer("buy_konarkcare", "Konark Care Hospitals", "Smita Das", 10305, "od-IN", "21AAFCK4402J1Z", "Patia, Bhubaneswar, Odisha"),
    buyer("buy_barak", "Barak Valley Tea Co", "Debojit Nath", 10306, "bn-IN", "18AAECB6650Q1Z", "Tarapur, Silchar, Assam"),
    buyer("buy_aravalli", "Aravalli Retail Tech Pvt Ltd", "Karan Malhotra", 10307, "hi-IN", "06AAICA8127N1Z", "Udyog Vihar, Gurugram, Haryana"),
    buyer("buy_cochinmarine", "Cochin Marine Services", "Thomas Varghese", 10308, "en-IN", "32AAFFC2296M1Z", "Willingdon Island, Kochi, Kerala"),
    buyer("buy_malwa", "Malwa Agro Industries", "Rajesh Jain", 10309, "hi-IN", "23AAGFM5534P1Z", "Sanwer Road, Indore, Madhya Pradesh"),
    buyer("buy_swargadwar", "Swargadwar Hotels Pvt Ltd", "Sneha Mishra", 10310, "od-IN", "21AAKCS7768G1Z", "CT Road, Puri, Odisha"),
  ],
};

type History = {
  paid?: number; // Days relative to the due date. Omitted for an open invoice.
  waive?: boolean;
  discount?: boolean;
  credit?: number;
  part?: number;
  plan?: boolean;
  legal?: "approved" | "filed";
  reply?: string;
  call?: "kept" | "broken" | "promise" | "dispute";
};

function line(description: string, qty: number, rate: number, unit = "pcs") {
  return { description, qty, unit, rate, amount: round2(qty * rate) };
}

function sale(serial: number | string, buyer: string, acc: number, agreed: number | null, item: ReturnType<typeof line>, history: History = {}) {
  return { serial, buyer, acc, agreed, item, history };
}

// Acceptance is relative to today. The six original invoice numbers are fixed
// references in the demo, even as the rest of the ledger rolls into a new FY.
const sales = {
  biz_utkal: [
    // Twelve months of history: the last quarter of FY 2025-26 first.
    sale(152, "buy_shreeram", -362, 45, line("Sambalpuri cotton sarees", 90, 1780), { paid: 2 }),
    sale(158, "buy_marwar", -355, 30, line("Ikat cotton yardage", 400, 295, "m"), { paid: -3 }),
    sale(161, "buy_puri", -348, 15, line("Bomkai cotton sarees", 40, 2100), { paid: 0 }),
    sale(165, "buy_charminar", -340, 30, line("Khandua silk sarees", 20, 4100), { paid: 8, waive: true }),
    sale(168, "buy_malabar", -333, 30, line("Tussar silk stoles", 70, 1180), { paid: -11, discount: true }),
    sale(172, "buy_bharat", -326, 45, line("Cotton gamcha bundles", 450, 138), { paid: 14 }),
    sale(175, "buy_avadh", -318, 30, line("Sambalpuri dupattas", 110, 630), { paid: 1 }),
    sale(179, "buy_nandi", -311, 21, line("Kotpad stoles", 80, 740), { paid: -2 }),
    sale(183, "buy_sutra", -304, 30, line("Bomkai sarees", 30, 5600), { paid: 3, reply: "पेमेंट प्रोसेस में है, इस हफ्ते आ जाएगा।" }),
    sale(186, "buy_padma", -297, 21, line("Tussar silk yardage", 120, 860, "m"), { paid: 7, waive: true }),
    sale(189, "buy_kaveri", -290, 30, line("Bomkai silk sarees", 16, 6050), { paid: 0 }),
    sale(192, "buy_marwar", -283, 30, line("Handloom bedsheets", 150, 890), { paid: 2 }),
    sale(194, "buy_mahanadi", -276, 15, line("Nuapatna cotton sarees", 50, 1580), { paid: -1 }),
    sale(196, "buy_mahanadi", -269, 15, line("Sambalpuri cotton stoles", 72, 540), { paid: -2 }),
    sale(201, "buy_bharat", -262, 30, line("Khandua silk yardage", 120, 910, "m"), { paid: 5, waive: true }),
    sale(205, "buy_puri", -256, 15, line("Bomkai cotton sarees", 36, 2150), { paid: 0 }),
    sale(2, "buy_sutra", -250, 30, line("Kotpad handwoven dupattas", 105, 820), { paid: 3 }),
    sale(3, "buy_nandi", -243, 30, line("Tussar silk sarees", 22, 4950), { paid: -12, discount: true }),
    sale(4, "buy_shreeram", -236, 45, line("Ikat cotton yardage", 340, 310, "m"), { paid: 19, waive: true }),
    sale(5, "buy_arya", -228, 15, line("Kotpad cotton stoles", 60, 690), { paid: -1 }),
    sale(7, "buy_avadh", -221, 30, line("Sambalpuri cotton sarees", 56, 1920), { paid: 4, reply: "बिल मिल गया है, बैंक में जमा कर दिया है।" }),
    sale(8, "buy_kaveri", -213, 21, line("Bomkai silk sarees", 18, 6100), { paid: 1, waive: true }),
    sale(10, "buy_ujjwal", -204, 45, line("Tussar silk stoles", 115, 1260), { call: "broken", legal: "filed" }),
    sale(11, "buy_padma", -197, null, line("Sambalpuri dupattas", 96, 640), { paid: 2, reply: "বিল পেয়েছি। হিসাব বিভাগে পাঠিয়েছি।" }),
    sale(12, "buy_puri", -190, 15, line("Khandua silk sarees", 24, 4250), { paid: -3 }),
    sale(13, "buy_bharat", -183, 45, line("Handloom cotton yardage", 480, 225, "m"), { paid: 11, part: 50000 }),
    sale(14, "buy_mahanadi", -175, 15, line("Nuapatna cotton sarees", 48, 1620), { paid: 0 }),
    sale(15, "buy_sutra", -168, 30, line("Bomkai sarees with temple border", 28, 5850), { paid: 6, reply: "बिल की कॉपी अकाउंट्स को भेज दी है।" }),
    sale(16, "buy_ujjwal", -162, 30, line("Kotpad natural dye yardage", 230, 540, "m"), { call: "broken" }),
    sale(17, "buy_nandi", -154, 21, line("Sambalpuri silk stoles", 82, 960), { paid: 0 }),
    sale(18, "buy_arya", -146, 15, line("Cotton gamcha bundles", 300, 145), { paid: -1 }),
    sale(19, "buy_kaveri", -139, 30, line("Tussar silk dupattas", 75, 1320), { paid: 6, credit: 6930, waive: true }),
    sale(20, "buy_avadh", -133, 30, line("Sambalpuri double ikat sarees", 52, 2690), { paid: 13, waive: true }),
    sale(21, "buy_padma", -127, 21, line("Kotpad cotton sarees", 38, 3150), { paid: 4 }),
    sale(22, "buy_sutra", -119, 45, line("Tussar silk sarees", 34, 5250), { part: 80000, legal: "approved" }),
    sale(23, "buy_mahanadi", -112, 15, line("Handloom cotton dupattas", 150, 450), { paid: -2 }),
    sale(24, "buy_bharat", -105, 30, line("Ikat shirting fabric", 320, 280, "m"), { paid: 1, reply: "ব্যাংকে নির্দেশ পাঠানো হয়েছে।" }),
    sale(26, "buy_puri", -98, 15, line("Bomkai cotton sarees", 44, 2360), { paid: 0 }),
    sale("UHW/26-27/041", "buy_shreeram", -90, 45, line("Sambalpuri ikat cotton sarees", 120, 1850)),
    sale(42, "buy_nandi", -83, 30, line("Kotpad stoles", 88, 765), { call: "dispute" }),
    sale(43, "buy_arya", -77, 15, line("Handloom table runners", 90, 620), { paid: -2 }),
    sale("UHW/26-27/030", "buy_bharat", -70, 30, line("Cotton gamcha bundles", 500, 140), { paid: 9, waive: true, call: "kept" }),
    sale(45, "buy_avadh", -65, 30, line("Sambalpuri cotton sarees", 75, 1940), { part: 50000, plan: true }),
    sale(46, "buy_padma", -59, 21, line("Tussar silk yardage", 130, 880, "m"), { paid: 5, waive: true }),
    sale(48, "buy_mahanadi", -51, 15, line("Ikat cotton stoles", 120, 520), { paid: 0 }),
    sale(50, "buy_nandi", -46, 30, line("Khandua silk sarees", 32, 3950), { paid: -1 }),
    sale("UHW/26-27/052", "buy_shreeram", -40, 15, line("Handloom dupattas", 200, 420)),
    sale(53, "buy_kaveri", -35, 21, line("Bomkai silk sarees", 21, 6250), { call: "promise" }),
    sale(54, "buy_arya", -31, 15, line("Kotpad dupattas", 85, 840), { paid: -2 }),
    sale(56, "buy_sutra", -26, 30, line("Tussar silk stoles", 65, 1290)),
    sale("UHW/26-27/058", "buy_bharat", -20, null, line("Khandua silk fabric", 80, 950, "m")),
    sale(59, "buy_padma", -16, 15, line("Ikat cotton sarees", 45, 2030)),
    sale(61, "buy_mahanadi", -11, 30, line("Bomkai cotton sarees", 30, 2500)),
    sale("UHW/26-27/063", "buy_puri", -5, 15, line("Bomkai silk sarees", 25, 6400)),
    sale(64, "buy_arya", -2, 30, line("Kotpad striped yardage", 155, 390, "m")),
    sale(1, "buy_charminar", -252, 30, line("Sambalpuri silk sarees", 18, 5200), { paid: 2 }),
    sale(6, "buy_malabar", -225, 30, line("Kotpad cotton stoles", 90, 680), { paid: -1 }),
    sale(9, "buy_marwar", -208, 30, line("Ikat cotton yardage", 360, 300, "m"), { paid: 9, waive: true }),
    sale(25, "buy_charminar", -101, 30, line("Khandua silk dupattas", 60, 1450), { paid: 4, reply: "Payment released from our side today." }),
    sale(27, "buy_malabar", -95, 30, line("Tussar silk sarees", 14, 5100), { paid: -2 }),
    sale(28, "buy_marwar", -88, 30, line("Handloom bedsheets", 140, 910), { part: 40000, call: "promise" }),
    sale(31, "buy_avadh", -80, 30, line("Kotpad dupattas", 70, 820), { paid: 6 }),
    sale(33, "buy_kaveri", -74, 21, line("Tussar silk stoles", 50, 1240), { paid: 1 }),
    sale(35, "buy_charminar", -62, 30, line("Bomkai cotton sarees", 34, 2280), { call: "broken" }),
    sale(37, "buy_puri", -56, 15, line("Sambalpuri cotton sarees", 40, 1880), { paid: 2 }),
    sale(39, "buy_malabar", -48, 30, line("Ikat cushion covers", 200, 260)),
    sale(44, "buy_marwar", -38, 30, line("Sambalpuri cotton sarees", 60, 1900)),
    sale(47, "buy_avadh", -29, 30, line("Tussar silk yardage", 90, 870, "m")),
    sale(49, "buy_kaveri", -22, 21, line("Khandua silk sarees", 15, 4300)),
    sale(51, "buy_charminar", -18, 30, line("Kotpad stoles", 75, 760)),
    sale(55, "buy_nandi", -13, 30, line("Bomkai silk sarees", 12, 6200)),
    sale(57, "buy_malabar", -9, 15, line("Handloom table runners", 80, 640)),
    sale(60, "buy_sutra", -7, 30, line("Sambalpuri dupattas", 120, 650)),
    sale(62, "buy_shreeram", -4, 45, line("Ikat cotton yardage", 300, 315, "m")),
    sale(65, "buy_padma", -1, 21, line("Tussar silk stoles", 55, 1280)),
  ],
  biz_kalinga: [
    sale(121, "buy_steel", -360, 45, line("7308 Structural steel trusses", 9, 76800, "MT"), { paid: 3 }),
    sale(127, "buy_konark", -347, 30, line("7308 MS platform gratings", 3900, 88, "kg"), { paid: -1 }),
    sale(132, "buy_vindhya", -334, 45, line("7308 Kiln shell supports", 11, 81200, "MT"), { paid: 12 }),
    sale(138, "buy_delta", -321, 30, line("9988 CNC job work on pulleys", 7800, 31, "kg"), { paid: 0 }),
    sale(141, "buy_brahmaputra", -308, 45, line("7308 Transmission tower parts", 12, 79500, "MT"), { paid: 6, waive: true }),
    sale(146, "buy_paradip", -295, 30, line("7308 MS conveyor gallery", 5200, 93, "kg"), { paid: -11, discount: true }),
    sale(149, "buy_orion", -283, 45, line("7308 Pipe supports", 4400, 90, "kg"), { paid: 4 }),
    sale(153, "buy_konark", -268, 30, line("7308 MS platform fabrication", 4100, 86, "kg"), { paid: -2 }),
    sale(158, "buy_steel", -255, 45, line("7308 Structural roof steel", 12, 74500, "MT"), { paid: 10, waive: true }),
    sale(4, "buy_delta", -242, 21, line("9988 CNC job work on rollers", 8500, 28, "kg"), { paid: 0 }),
    sale(9, "buy_coastal", -229, 30, line("7308 Gantry support beams", 9, 82700, "MT"), { paid: 4, reply: "The site engineer has signed off the measurement sheet." }),
    sale(16, "buy_orion", -216, 45, line("7308 Pipe rack fabrication", 15, 79900, "MT"), { call: "broken", legal: "filed" }),
    sale(22, "buy_brahmani", -203, 30, line("9988 CNC plate profiling", 15600, 19, "kg"), { paid: -10, discount: true }),
    sale(30, "buy_narmada", -191, 45, line("7308 Structural steel columns", 10, 81800, "MT"), { paid: 8, part: 350000, reply: "We will send the first transfer after inspection." }),
    sale(35, "buy_konark", -178, 30, line("7308 MS access ladders", 2600, 96, "kg"), { paid: -1 }),
    sale(38, "buy_subarnarekha", -172, 21, line("9988 CNC machining of bearing blocks", 4750, 62, "kg"), { paid: 4, reply: "বিলটি অ্যাকাউন্টসে পাঠিয়েছি।" }),
    sale(41, "buy_orion", -165, 30, line("7308 Braced steel frames", 6300, 92, "kg"), { call: "broken" }),
    sale(47, "buy_delta", -152, 30, line("9988 CNC turning of shafts", 6200, 54, "kg"), { paid: 5, waive: true, reply: "বিলটি অনুমোদনের জন্য পাঠিয়েছি।" }),
    sale(54, "buy_steel", -140, 30, line("7308 MS purlins", 7300, 79, "kg"), { paid: 6, credit: 18644 }),
    sale(60, "buy_brahmani", -128, 21, line("7308 Steel mezzanine deck", 8, 78200, "MT"), { paid: 0 }),
    sale(66, "buy_narmada", -116, 45, line("7308 Fabricated portal frames", 13, 80500, "MT"), { part: 480000, legal: "approved" }),
    sale(73, "buy_konark", -104, 30, line("9988 CNC boring job work", 4900, 45, "kg"), { paid: -1 }),
    sale(80, "buy_coastal", -92, 45, line("7308 Crane runway girders", 11, 88000, "MT"), { call: "dispute" }),
    sale(85, "buy_delta", -79, 30, line("7308 Conveyor supports", 5400, 87, "kg"), { paid: 3 }),
    sale(91, "buy_brahmani", -67, 30, line("7308 MS stair towers", 6700, 98, "kg"), { part: 260000, plan: true }),
    sale(96, "buy_konark", -55, 30, line("7308 Structural steel bracing", 6, 76400, "MT"), { paid: 0 }),
    sale(101, "buy_narmada", -43, 30, line("9988 CNC drilling of base plates", 12200, 23, "kg"), { call: "promise" }),
    sale("KFW/26-27/112", "buy_steel", -35, 20, line("MS fabricated roof trusses", 6, 48500, "set")),
    sale(113, "buy_subarnarekha", -30, 21, line("7308 MS machinery bases", 3800, 91, "kg")),
    sale(114, "buy_delta", -24, 30, line("9988 CNC milling of housings", 5100, 52, "kg")),
    sale(119, "buy_konark", -14, 30, line("7308 MS maintenance platforms", 3650, 94, "kg")),
    sale(123, "buy_steel", -3, 30, line("7308 Structural steel rafters", 14, 78900, "MT")),
    sale(2, "buy_vindhya", -249, 45, line("7308 Preheater structure", 10, 82500, "MT"), { paid: 5, reply: "Transfer done after the site inspection." }),
    sale(7, "buy_paradip", -235, 30, line("7308 Hopper fabrication", 4800, 95, "kg"), { paid: -2 }),
    sale(12, "buy_brahmaputra", -222, 45, line("7308 Substation gantry", 9, 80100, "MT"), { paid: 15 }),
    sale(19, "buy_coastal", -209, 30, line("9988 CNC machining of sheaves", 4300, 58, "kg"), { paid: 1 }),
    sale(26, "buy_vindhya", -185, 45, line("7308 Clinker conveyor trestles", 8, 83400, "MT"), { paid: 7, waive: true }),
    sale(33, "buy_paradip", -160, 30, line("7308 Ship loader walkway", 4100, 97, "kg"), { paid: 0 }),
    sale(44, "buy_brahmaputra", -147, 45, line("7308 Switchyard structures", 10, 79800, "MT"), { part: 300000, call: "broken" }),
    sale(51, "buy_subarnarekha", -134, 21, line("9988 CNC gear blank machining", 3600, 64, "kg"), { paid: 2 }),
    sale(63, "buy_vindhya", -110, 45, line("7308 Bag filter supports", 7, 82000, "MT"), { paid: 3 }),
    sale(76, "buy_paradip", -97, 30, line("7308 MS fender frames", 3700, 99, "kg"), { paid: -1 }),
    sale(88, "buy_coastal", -73, 30, line("7308 Hoist monorail beams", 3900, 92, "kg"), { paid: 2 }),
    sale(98, "buy_vindhya", -50, 45, line("7308 Silo roof structure", 9, 84000, "MT"), { call: "promise" }),
    sale(106, "buy_brahmaputra", -38, 30, line("7308 Cable tray supports", 4200, 90, "kg")),
    sale(116, "buy_paradip", -20, 30, line("7308 Gangway frames", 3300, 96, "kg")),
    sale(121, "buy_orion", -9, 30, line("7308 Pipe bridge sections", 7, 79000, "MT")),
    sale(125, "buy_narmada", -1, 45, line("9988 CNC flange machining", 5600, 41, "kg")),
  ],
  biz_gopalpur: [
    sale(1, "buy_annapurna", -358, 30, line("Turmeric powder", 1200, 165, "kg"), { paid: 2 }),
    sale(2, "buy_rasoi", -350, 45, line("Red chilli powder", 900, 210, "kg"), { paid: 10 }),
    sale(3, "buy_kalpataru", -341, 15, line("Coriander powder", 600, 140, "kg"), { paid: -1 }),
    sale(4, "buy_ganga", -333, 30, line("Garam masala", 250, 520, "kg"), { paid: 0 }),
    sale(5, "buy_sundarban", -322, 21, line("Cumin seeds", 400, 330, "kg"), { paid: 5, waive: true }),
    sale(6, "buy_coromandel", -312, 30, line("Black pepper", 300, 640, "kg"), { paid: -11, discount: true }),
    sale(7, "buy_vizag", -301, 45, line("Turmeric powder", 1500, 165, "kg"), { paid: 3 }),
    sale(8, "buy_raipur", -292, 30, line("Mixed masala packs", 3000, 95, "pack"), { paid: 1 }),
    sale(9, "buy_barabati", -283, 15, line("Garam masala", 120, 520, "kg"), { paid: 0 }),
    sale(10, "buy_kamrup", -273, 30, line("Red chilli powder", 700, 210, "kg"), { paid: 7, waive: true }),
    sale(11, "buy_annapurna", -262, 30, line("Coriander powder", 1000, 140, "kg"), { paid: -2 }),
    sale(12, "buy_rasoi", -250, 45, line("Turmeric powder", 1100, 165, "kg"), { paid: 12, reply: "पेमेंट हो गया है, UTR भेज रहे हैं।" }),
    sale(13, "buy_kalpataru", -240, 15, line("Black pepper", 150, 640, "kg"), { paid: 0 }),
    sale(14, "buy_ganga", -229, 30, line("Cumin seeds", 500, 330, "kg"), { paid: 4, credit: 8250 }),
    sale(15, "buy_sundarban", -218, 21, line("Mixed masala packs", 2500, 95, "pack"), { paid: 2, reply: "টাকা পাঠিয়ে দিয়েছি।" }),
    sale(16, "buy_coromandel", -205, 30, line("Turmeric powder", 1300, 165, "kg"), { paid: 1 }),
    sale(17, "buy_vizag", -196, 45, line("Red chilli powder", 1200, 210, "kg"), { call: "broken", legal: "filed" }),
    sale(18, "buy_raipur", -185, 30, line("Garam masala", 200, 520, "kg"), { paid: 6 }),
    sale(19, "buy_barabati", -172, 15, line("Coriander powder", 450, 140, "kg"), { paid: -1 }),
    sale(20, "buy_kamrup", -160, 30, line("Cumin seeds", 350, 330, "kg"), { paid: 9, waive: true }),
    sale(21, "buy_annapurna", -148, 30, line("Black pepper", 250, 640, "kg"), { paid: 3 }),
    sale(22, "buy_rasoi", -136, 45, line("Turmeric powder", 1000, 165, "kg"), { part: 60000, legal: "approved" }),
    sale(23, "buy_kalpataru", -124, 15, line("Garam masala", 150, 520, "kg"), { paid: 0 }),
    sale(24, "buy_ganga", -112, 30, line("Red chilli powder", 800, 210, "kg"), { call: "dispute" }),
    sale(25, "buy_sundarban", -100, 21, line("Coriander powder", 700, 140, "kg"), { paid: 2 }),
    sale(26, "buy_coromandel", -90, 30, line("Black pepper", 280, 640, "kg"), { paid: 9, call: "kept" }),
    sale(27, "buy_vizag", -80, 45, line("Mixed masala packs", 4000, 95, "pack"), { part: 150000, plan: true }),
    sale(28, "buy_raipur", -70, 30, line("Turmeric powder", 900, 165, "kg"), { call: "promise" }),
    sale(29, "buy_barabati", -60, 15, line("Cumin seeds", 200, 330, "kg"), { paid: -2 }),
    sale(30, "buy_kamrup", -50, 30, line("Garam masala", 180, 520, "kg")),
    sale(31, "buy_annapurna", -40, 30, line("Red chilli powder", 1100, 210, "kg")),
    sale(32, "buy_rasoi", -30, 45, line("Coriander powder", 900, 140, "kg")),
    sale(33, "buy_kalpataru", -22, 15, line("Turmeric powder", 300, 165, "kg")),
    sale(34, "buy_sundarban", -14, 21, line("Black pepper", 120, 640, "kg")),
    sale(35, "buy_coromandel", -8, 30, line("Garam masala", 220, 520, "kg")),
    sale(36, "buy_ganga", -3, 30, line("Mixed masala packs", 1800, 95, "pack")),
    sale(37, "buy_vizag", -1, 45, line("Turmeric powder", 2000, 165, "kg")),
    sale(38, "buy_barabati", -95, null, line("Garam masala", 100, 520, "kg"), { paid: 1 }),
  ],
  biz_chilika: [
    sale(1, "buy_tollygunge", -360, 30, line("Mobile app development milestone", 1, 320000, "milestone"), { paid: 1 }),
    sale(2, "buy_deccan", -349, 45, line("Cloud hosting and support", 3, 42000, "month"), { paid: -1 }),
    sale(3, "buy_coopbank", -338, 30, line("ERP implementation milestone", 1, 420000, "milestone"), { paid: 8, waive: true }),
    sale(4, "buy_ranchi", -327, 45, line("Data migration services", 1, 260000, "job"), { paid: 14 }),
    sale(5, "buy_konarkcare", -315, 30, line("Cybersecurity audit", 1, 210000, "job"), { paid: -12, discount: true }),
    sale(6, "buy_barak", -304, 30, line("Annual maintenance contract", 1, 150000, "quarter"), { paid: 2 }),
    sale(7, "buy_aravalli", -293, 45, line("Software development sprint", 2, 180000, "sprint"), { paid: 3, reply: "Payment approved by finance, releasing on Friday." }),
    sale(8, "buy_cochinmarine", -282, 30, line("Dashboard and analytics build", 1, 175000, "job"), { paid: 0 }),
    sale(9, "buy_malwa", -271, 30, line("Cloud hosting and support", 3, 42000, "month"), { paid: 5 }),
    sale(10, "buy_swargadwar", -260, 21, line("Mobile app development milestone", 1, 320000, "milestone"), { paid: 6, waive: true }),
    sale(11, "buy_tollygunge", -248, 30, line("Cloud hosting and support", 3, 45000, "month"), { paid: 2, reply: "পেমেন্ট প্রক্রিয়াধীন।" }),
    sale(12, "buy_deccan", -237, 45, line("Software development sprint", 2, 185000, "sprint"), { paid: 11 }),
    sale(13, "buy_coopbank", -225, 30, line("Annual maintenance contract", 1, 150000, "quarter"), { paid: 0, credit: 17700 }),
    sale(14, "buy_ranchi", -214, 45, line("ERP implementation milestone", 1, 450000, "milestone"), { call: "broken", legal: "filed" }),
    sale(15, "buy_konarkcare", -202, 30, line("Data migration services", 1, 240000, "job"), { paid: 1 }),
    sale(16, "buy_barak", -190, 30, line("Dashboard and analytics build", 1, 165000, "job"), { paid: 4 }),
    sale(17, "buy_aravalli", -178, 45, line("Cloud hosting and support", 3, 48000, "month"), { paid: -2 }),
    sale(18, "buy_cochinmarine", -166, 30, line("Cybersecurity audit", 1, 195000, "job"), { paid: 7, waive: true }),
    sale(19, "buy_malwa", -154, 30, line("Mobile app development milestone", 1, 300000, "milestone"), { paid: 3 }),
    sale(20, "buy_swargadwar", -142, 21, line("Annual maintenance contract", 1, 150000, "quarter"), { paid: 0 }),
    sale(21, "buy_tollygunge", -130, 45, line("Software development sprint", 2, 190000, "sprint"), { part: 200000, legal: "approved" }),
    sale(22, "buy_deccan", -118, 30, line("Data migration services", 1, 280000, "job"), { call: "dispute" }),
    sale(23, "buy_coopbank", -106, 30, line("Cloud hosting and support", 3, 42000, "month"), { paid: 2 }),
    sale(24, "buy_ranchi", -94, 30, line("Dashboard and analytics build", 1, 180000, "job"), { paid: 9, call: "kept" }),
    sale(25, "buy_konarkcare", -82, 30, line("ERP implementation milestone", 1, 400000, "milestone"), { part: 150000, plan: true }),
    sale(26, "buy_barak", -72, 30, line("Cybersecurity audit", 1, 205000, "job"), { call: "promise" }),
    sale(27, "buy_aravalli", -60, 30, line("Annual maintenance contract", 1, 160000, "quarter"), { paid: -1 }),
    sale(28, "buy_cochinmarine", -50, 30, line("Mobile app development milestone", 1, 310000, "milestone")),
    sale(29, "buy_malwa", -40, 30, line("Cloud hosting and support", 3, 44000, "month")),
    sale(30, "buy_swargadwar", -30, 21, line("Dashboard and analytics build", 1, 170000, "job")),
    sale(31, "buy_tollygunge", -21, 30, line("Cybersecurity audit", 1, 215000, "job")),
    sale(32, "buy_deccan", -12, 45, line("Software development sprint", 2, 195000, "sprint")),
    sale(33, "buy_coopbank", -6, 30, line("Annual maintenance contract", 1, 150000, "quarter")),
    sale(34, "buy_ranchi", -2, 30, line("Data migration services", 1, 270000, "job")),
    sale(35, "buy_cochinmarine", -100, null, line("Cloud hosting and support", 3, 40000, "month"), { paid: 2 }),
  ],
};

const PREFIX: Record<SandboxTemplate, string> = { biz_utkal: "UHW", biz_kalinga: "KE", biz_gopalpur: "GSM", biz_chilika: "CDS" };
export const GST_RATE: Record<SandboxTemplate, number> = { biz_utkal: 5, biz_kalinga: 18, biz_gopalpur: 5, biz_chilika: 18 };
const DISPUTE: Record<SandboxTemplate, string> = {
  biz_utkal: "Six stoles have dye marks along the border.",
  biz_kalinga: "The girder weld finish needs rework before handover.",
  biz_gopalpur: "Two bags of chilli powder arrived damp and caked.",
  biz_chilika: "The migration missed two years of records; we need them before paying.",
};

function invoiceNumber(biz: SandboxTemplate, date: string, serial: number | string) {
  if (typeof serial === "string") return serial;
  const end = Number(fyEnd(date).slice(0, 4));
  return `${PREFIX[biz]}/${String(end - 1).slice(-2)}-${String(end).slice(-2)}/${String(serial).padStart(3, "0")}`;
}

export function demoInvoices(biz: SandboxTemplate, today: string) {
  const gst_rate = GST_RATE[biz];
  return [...sales[biz]].sort((a, b) => a.acc - b.acc).map(({ serial, buyer, acc, agreed, item, history }) => {
    const invoice_date = addDays(today, acc);
    const number = invoiceNumber(biz, invoice_date, serial);
    const agreed_due_date = agreed === null ? null : addDays(invoice_date, agreed);
    const { dueDate: due_date } = statutoryDueDate(invoice_date, agreed_due_date);
    const subtotal = item.amount;
    const gst_amount = round2(subtotal * gst_rate / 100);
    const total = round2(subtotal + gst_amount);
    const paid_at = history.paid === undefined ? null : addDays(due_date, history.paid);
    const payments: Payment[] = [];
    if (history.credit) payments.push({ date: due_date, amount: history.credit, method: "credit_note", reference: `CN/${number}` });
    // Part payments arrive by bank transfer, so they leave the written trail the limitation clock needs.
    if (history.part) payments.push({ date: addDays(due_date, 5), amount: history.part, method: "bank", reference: `NEFT ${number}` });
    if (paid_at && history.discount) {
      const offer = earlyDiscountOffer({ total, due_date, status: "unpaid", paid_so_far: 0 }, paid_at, { pct: 2, days_before_due: 10 });
      if (!offer) throw new Error(`Ineligible demo discount on ${number}`);
      payments.push({ date: paid_at, amount: offer.amount_off, method: "early_discount" });
    }
    const balance = round2(total - payments.reduce((sum, p) => sum + p.amount, 0));
    if (paid_at) payments.push({ date: paid_at, amount: balance, method: "upi_test" });
    const interest = paid_at ? invoiceInterest({ total, due_date, payments }, paid_at).interest : 0;
    const interest_settled = interest ? {
      on: paid_at, option: history.waive ? "fast" : "full",
      received: history.waive ? 0 : interest, waived: history.waive ? interest : 0,
    } : null;

    const first = Math.floor(balance / 2);
    const plan = history.plan ? [
      { amount: first, date: addDays(today, 5), paid_target: total - balance + first },
      { amount: balance - first, date: addDays(today, 20), paid_target: total },
    ] : null;
    const callDate = addDays(due_date, 7);
    const callPromise = history.call === "kept" ? paid_at : history.call === "broken" ? addDays(callDate, 7)
      : history.call === "promise" ? addDays(today, 3) : null;
    const promise_date = plan?.[0].date ?? (history.call === "promise" ? callPromise : null);
    const dispute = history.call === "dispute" ? {
      status: "open", category: "quality", channel: "voice_call", raised_on: callDate,
      reason: DISPUTE[biz],
    } : null;
    const status = paid_at ? "paid" : dispute ? "disputed" : promise_date ? "promised" : "unpaid";
    return {
      buyer, history, callDate, callPromise, number, items: [item], subtotal, gst_rate, gst_amount, total,
      invoice_date, acceptance_date: invoice_date, agreed_due_date, due_date, status, promise_date, dispute,
      plan, paid_at, paid_amount: paid_at ? total : history.part ?? null, payments, interest_settled,
    };
  });
}
