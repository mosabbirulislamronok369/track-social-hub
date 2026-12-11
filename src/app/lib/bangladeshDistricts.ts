/**
 * Bangladesh division and district-headquarters coordinates.
 * Geographic data: Frabbi727/bangladesh-complete-geo-data (districts.csv),
 * CC BY 4.0. Coordinates represent district headquarters, not every village.
 */
export type BangladeshDivision = { id: string; en: string; bn: string };
export type BangladeshDistrict = {
  divisionId: string;
  en: string;
  bn: string;
  latitude: number;
  longitude: number;
};

export const BANGLADESH_DIVISIONS: BangladeshDivision[] = [
  { id: "4", en: "Barishal", bn: "বরিশাল" },
  { id: "1", en: "Chattogram", bn: "চট্টগ্রাম" },
  { id: "6", en: "Dhaka", bn: "ঢাকা" },
  { id: "3", en: "Khulna", bn: "খুলনা" },
  { id: "8", en: "Mymensingh", bn: "ময়মনসিংহ" },
  { id: "2", en: "Rajshahi", bn: "রাজশাহী" },
  { id: "7", en: "Rangpur", bn: "রংপুর" },
  { id: "5", en: "Sylhet", bn: "সিলেট" },
];

export const BANGLADESH_DISTRICTS: BangladeshDistrict[] = [
  // Chattogram Division
  { divisionId: "1", en: "Cumilla", bn: "কুমিল্লা", latitude: 23.4682747, longitude: 91.1788135 },
  { divisionId: "1", en: "Feni", bn: "ফেনী", latitude: 23.023231, longitude: 91.3840844 },
  { divisionId: "1", en: "Brahmanbaria", bn: "ব্রাহ্মণবাড়িয়া", latitude: 23.9570904, longitude: 91.1119286 },
  { divisionId: "1", en: "Rangamati", bn: "রাঙ্গামাটি", latitude: 22.65561018, longitude: 92.17541121 },
  { divisionId: "1", en: "Noakhali", bn: "নোয়াখালী", latitude: 22.869563, longitude: 91.099398 },
  { divisionId: "1", en: "Chandpur", bn: "চাঁদপুর", latitude: 23.2332585, longitude: 90.6712912 },
  { divisionId: "1", en: "Lakshmipur", bn: "লক্ষ্মীপুর", latitude: 22.942477, longitude: 90.841184 },
  { divisionId: "1", en: "Chattogram", bn: "চট্টগ্রাম", latitude: 22.335109, longitude: 91.834073 },
  { divisionId: "1", en: "Coxsbazar", bn: "কক্সবাজার", latitude: 21.44315751, longitude: 91.97381741 },
  { divisionId: "1", en: "Khagrachhari", bn: "খাগড়াছড়ি", latitude: 23.119285, longitude: 91.984663 },
  { divisionId: "1", en: "Bandarban", bn: "বান্দরবান", latitude: 22.1953275, longitude: 92.2183773 },

  // Rajshahi Division
  { divisionId: "2", en: "Sirajganj", bn: "সিরাজগঞ্জ", latitude: 24.4533978, longitude: 89.7006815 },
  { divisionId: "2", en: "Pabna", bn: "পাবনা", latitude: 23.998524, longitude: 89.233645 },
  { divisionId: "2", en: "Bogura", bn: "বগুড়া", latitude: 24.8465228, longitude: 89.377755 },
  { divisionId: "2", en: "Rajshahi", bn: "রাজশাহী", latitude: 24.37230298, longitude: 88.56307623 },
  { divisionId: "2", en: "Natore", bn: "নাটোর", latitude: 24.420556, longitude: 89.000282 },
  { divisionId: "2", en: "Joypurhat", bn: "জয়পুরহাট", latitude: 25.09636876, longitude: 89.0400428 },
  { divisionId: "2", en: "Chapainawabganj", bn: "চাঁপাইনবাবগঞ্জ", latitude: 24.5965034, longitude: 88.2775122 },
  { divisionId: "2", en: "Naogaon", bn: "নওগাঁ", latitude: 24.83256191, longitude: 88.92485205 },

  // Khulna Division
  { divisionId: "3", en: "Jashore", bn: "যশোর", latitude: 23.16643, longitude: 89.2081126 },
  { divisionId: "3", en: "Satkhira", bn: "সাতক্ষীরা", latitude: 22.7180905, longitude: 89.0687033 },
  { divisionId: "3", en: "Meherpur", bn: "মেহেরপুর", latitude: 23.762213, longitude: 88.631821 },
  { divisionId: "3", en: "Narail", bn: "নড়াইল", latitude: 23.172534, longitude: 89.512672 },
  { divisionId: "3", en: "Chuadanga", bn: "চুয়াডাঙ্গা", latitude: 23.6401961, longitude: 88.841841 },
  { divisionId: "3", en: "Kushtia", bn: "কুষ্টিয়া", latitude: 23.901258, longitude: 89.120482 },
  { divisionId: "3", en: "Magura", bn: "মাগুরা", latitude: 23.487337, longitude: 89.419956 },
  { divisionId: "3", en: "Khulna", bn: "খুলনা", latitude: 22.815774, longitude: 89.568679 },
  { divisionId: "3", en: "Bagerhat", bn: "বাগেরহাট", latitude: 22.651568, longitude: 89.785938 },
  { divisionId: "3", en: "Jhenaidah", bn: "ঝিনাইদহ", latitude: 23.5448176, longitude: 89.1539213 },

  // Barishal Division
  { divisionId: "4", en: "Jhalakathi", bn: "ঝালকাঠি", latitude: 22.6422689, longitude: 90.2003932 },
  { divisionId: "4", en: "Patuakhali", bn: "পটুয়াখালী", latitude: 22.3596316, longitude: 90.3298712 },
  { divisionId: "4", en: "Pirojpur", bn: "পিরোজপুর", latitude: 22.5781398, longitude: 89.9983909 },
  { divisionId: "4", en: "Barisal", bn: "বরিশাল", latitude: 22.7004179, longitude: 90.3731568 },
  { divisionId: "4", en: "Bhola", bn: "ভোলা", latitude: 22.685923, longitude: 90.648179 },
  { divisionId: "4", en: "Barguna", bn: "বরগুনা", latitude: 22.159182, longitude: 90.125581 },

  // Sylhet Division
  { divisionId: "5", en: "Sylhet", bn: "সিলেট", latitude: 24.8897956, longitude: 91.8697894 },
  { divisionId: "5", en: "Moulvibazar", bn: "মৌলভীবাজার", latitude: 24.482934, longitude: 91.777417 },
  { divisionId: "5", en: "Habiganj", bn: "হবিগঞ্জ", latitude: 24.374945, longitude: 91.41553 },
  { divisionId: "5", en: "Sunamganj", bn: "সুনামগঞ্জ", latitude: 25.0658042, longitude: 91.3950115 },

  // Dhaka Division
  { divisionId: "6", en: "Narsingdi", bn: "নরসিংদী", latitude: 23.932233, longitude: 90.71541 },
  { divisionId: "6", en: "Gazipur", bn: "গাজীপুর", latitude: 24.0022858, longitude: 90.4264283 },
  { divisionId: "6", en: "Shariatpur", bn: "শরীয়তপুর", latitude: 23.2060195, longitude: 90.3477725 },
  { divisionId: "6", en: "Narayanganj", bn: "নারায়ণগঞ্জ", latitude: 23.63366, longitude: 90.496482 },
  { divisionId: "6", en: "Tangail", bn: "টাঙ্গাইল", latitude: 24.264145, longitude: 89.918029 },
  { divisionId: "6", en: "Kishoreganj", bn: "কিশোরগঞ্জ", latitude: 24.444937, longitude: 90.776575 },
  { divisionId: "6", en: "Manikganj", bn: "মানিকগঞ্জ", latitude: 23.8602262, longitude: 90.0018293 },
  { divisionId: "6", en: "Dhaka", bn: "ঢাকা", latitude: 23.7115253, longitude: 90.4111451 },
  { divisionId: "6", en: "Munshiganj", bn: "মুন্সিগঞ্জ", latitude: 23.5435742, longitude: 90.5354327 },
  { divisionId: "6", en: "Rajbari", bn: "রাজবাড়ী", latitude: 23.7574305, longitude: 89.6444665 },
  { divisionId: "6", en: "Madaripur", bn: "মাদারীপুর", latitude: 23.164102, longitude: 90.1896805 },
  { divisionId: "6", en: "Gopalganj", bn: "গোপালগঞ্জ", latitude: 23.0050857, longitude: 89.8266059 },
  { divisionId: "6", en: "Faridpur", bn: "ফরিদপুর", latitude: 23.6070822, longitude: 89.8429406 },

  // Rangpur Division
  { divisionId: "7", en: "Panchagarh", bn: "পঞ্চগড়", latitude: 26.3411, longitude: 88.5541606 },
  { divisionId: "7", en: "Dinajpur", bn: "দিনাজপুর", latitude: 25.6217061, longitude: 88.6354504 },
  { divisionId: "7", en: "Lalmonirhat", bn: "লালমনিরহাট", latitude: 25.9165451, longitude: 89.4532409 },
  { divisionId: "7", en: "Nilphamari", bn: "নীলফামারী", latitude: 25.931794, longitude: 88.856006 },
  { divisionId: "7", en: "Gaibandha", bn: "গাইবান্ধা", latitude: 25.328751, longitude: 89.528088 },
  { divisionId: "7", en: "Thakurgaon", bn: "ঠাকুরগাঁও", latitude: 26.0336945, longitude: 88.4616834 },
  { divisionId: "7", en: "Rangpur", bn: "রংপুর", latitude: 25.7558096, longitude: 89.244462 },
  { divisionId: "7", en: "Kurigram", bn: "কুড়িগ্রাম", latitude: 25.805445, longitude: 89.636174 },

  // Mymensingh Division
  { divisionId: "8", en: "Sherpur", bn: "শেরপুর", latitude: 25.0204933, longitude: 90.0152966 },
  { divisionId: "8", en: "Mymensingh", bn: "ময়মনসিংহ", latitude: 24.746567, longitude: 90.4072093 },
  { divisionId: "8", en: "Jamalpur", bn: "জামালপুর", latitude: 24.937533, longitude: 89.937775 },
  { divisionId: "8", en: "Netrokona", bn: "নেত্রকোণা", latitude: 24.870955, longitude: 90.727887 },
];
