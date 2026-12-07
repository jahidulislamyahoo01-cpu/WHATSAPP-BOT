export interface BdThanaEntry {
  name: string;
  bn: string;
  aliases?: string[];
  isDhakaMetro?: boolean;
}

export interface BdDistrictEntry {
  name: string;
  bn: string;
  division: string;
  aliases?: string[];
  thanas: BdThanaEntry[];
}

export interface BdGeoVerificationResult {
  isValid: boolean;
  isFakeOrInvalid: boolean;
  reasonCode:
    | 'verified'
    | 'fake_or_garbage'
    | 'missing_location'
    | 'district_not_found'
    | 'thana_not_found_in_district'
    | 'district_thana_mismatch'
    | 'ambiguous_thana_needs_district';
  detectedDistrict: string | null;
  detectedDistrictBn: string | null;
  detectedThana: string | null;
  detectedThanaBn: string | null;
  isInsideDhakaMetro: boolean;
  normalizedLocationLabel: string | null;
  messageBangla: string;
}

export interface OrderIntegrityResult {
  verified: boolean;
  recommendedStatus: 'confirmed' | 'pending';
  riskLevel: 'clean' | 'suspicious' | 'invalid';
  flags: string[];
  geo: BdGeoVerificationResult;
  summaryBangla: string;
}

const t = (name: string, bn: string, aliases?: string[], isDhakaMetro?: boolean): BdThanaEntry => ({
  name,
  bn,
  ...(aliases && aliases.length ? { aliases } : {}),
  ...(isDhakaMetro ? { isDhakaMetro: true } : {}),
});

export const BANGLADESH_GEO_DATA: BdDistrictEntry[] = [
  // ===================== DHAKA DIVISION =====================
  {
    name: 'Dhaka',
    bn: 'ঢাকা',
    division: 'Dhaka',
    aliases: ['dhaka', 'daca', 'ঢাকা', 'dhaka city', 'ঢাকা শহর', 'dhaka metro'],
    thanas: [
      // Dhaka Metro Thanas & Major Areas
      t('Mirpur', 'মিরপুর', ['mirpur', 'mirpur 1', 'mirpur 2', 'mirpur 6', 'mirpur 10', 'mirpur 11', 'mirpur 12', 'mirpur 14', 'shewrapara', 'kazipara', 'মিরপুর', 'শেওড়াপাড়া', 'কাজিপাড়া'], true),
      t('Pallabi', 'পল্লবী', ['pallabi', 'kalshi', 'পল্লবী', 'কালশী'], true),
      t('Rupnagar', 'রূপনগর', ['rupnagar', 'রূপনগর'], true),
      t('Shah Ali', 'শাহ আলী', ['shah ali', 'shahali', 'শাহ আলী'], true),
      t('Darus Salam', 'দারুস সালাম', ['darus salam', 'gabtoli', 'দারুস সালাম', 'গাবতলী'], true),
      t('Kafrul', 'কাফরুল', ['kafrul', 'ibrahimpur', 'কচুক্ষেত', 'কাফরুল', 'kochukhet'], true),
      t('Cantonment', 'ক্যান্টনমেন্ট', ['cantonment', 'dhaka cantonment', 'ক্যান্টনমেন্ট'], true),
      t('Bhashantek', 'ভাষানটেক', ['bhashantek', 'vasantek', 'ভাষানটেক'], true),
      t('Uttara', 'উত্তরা', ['uttara', 'uttara east', 'uttara west', 'উত্তরা', 'উত্তরা পূর্ব', 'উত্তরা পশ্চিম'], true),
      t('Airport', 'বিমানবন্দর', ['airport', 'bimanbandar', 'বিমানবন্দর', 'এয়ারপোর্ট'], true),
      t('Dakshinkhan', 'দক্ষিণখান', ['dakshinkhan', 'dakkhinkhan', 'দক্ষিণখান'], true),
      t('Uttarkhan', 'উত্তরখান', ['uttarkhan', 'উত্তরখান'], true),
      t('Turag', 'তুরাগ', ['turag', 'diabari', 'তুরাগ', 'দিয়াবাড়ী'], true),
      t('Gulshan', 'গুলশান', ['gulshan', 'gulshan 1', 'gulshan 2', 'baridhara', 'গুলশান', 'বারিধারা'], true),
      t('Banani', 'বনানী', ['banani', 'mohakhali', 'বনানী', 'মহাখালী'], true),
      t('Badda', 'বাড্ডা', ['badda', 'merul badda', 'middle badda', 'north badda', 'বাড্ডা'], true),
      t('Vatara', 'ভাটারা', ['vatara', 'bhatara', 'bashundhara', 'basundhara', 'নদ্দা', 'ভাটারা', 'বসুন্ধরা'], true),
      t('Khilkhet', 'খিলক্ষেত', ['khilkhet', 'nikunja', 'খিলক্ষেত', 'নিকুঞ্জ'], true),
      t('Tejgaon', 'তেজগাঁও', ['tejgaon', 'farmgate', 'karwan bazar', 'তেজগাঁও', 'ফার্মগেট', 'কারওয়ান বাজার'], true),
      t('Tejgaon Industrial Area', 'তেজগাঁও শিল্পাঞ্চল', ['tejgaon industrial', 'তেজগাঁও শিল্পাঞ্চল'], true),
      t('Sher-e-Bangla Nagar', 'শেরেবাংলা নগর', ['sher-e-bangla nagar', 'shere bangla', 'agargaon', 'শেরেবাংলা নগর', 'আগারগাঁও'], true),
      t('Mohammadpur', 'মোহাম্মদপুর', ['mohammadpur', 'shyamoli', 'bosila', 'lalmatia', 'মোহাম্মদপুর', 'শ্যামলী', 'বসিলা', 'লালমাটিয়া'], true),
      t('Adabor', 'আদাবর', ['adabor', 'আদাবর'], true),
      t('Dhanmondi', 'ধানমন্ডি', ['dhanmondi', 'jigatola', 'shankar', 'ধানমন্ডি', 'জিগাতলা'], true),
      t('Kalabagan', 'কলাবাগান', ['kalabagan', 'panthapath', 'কলাবাগান', 'পান্থপথ'], true),
      t('New Market', 'নিউ মার্কেট', ['new market', 'nilkhet', 'azimpur', 'নিউ মার্কেট', 'নীলক্ষেত', 'আজিমপুর'], true),
      t('Hazaribagh', 'হাজারীবাগ', ['hazaribagh', 'হাজারীবাগ'], true),
      t('Lalbagh', 'লালবাগ', ['lalbagh', 'লালবাগ'], true),
      t('Chawkbazar', 'চকবাজার', ['chawkbazar', 'chawk bazar', 'চকবাজার'], true),
      t('Kotwali', 'কোতোয়ালী', ['kotwali', 'sadarghat', 'কোতোয়ালী', 'সদরঘাট'], true),
      t('Bangshal', 'বংশাল', ['bangshal', 'bongshal', 'বংশাল'], true),
      t('Wari', 'ওয়ারী', ['wari', 'tikatuli', 'ওয়ারী', 'টিকাটুলি'], true),
      t('Sutrapur', 'সূত্রাপুর', ['sutrapur', 'সূত্রাপুর'], true),
      t('Gendaria', 'গেন্ডারিয়া', ['gendaria', 'গেন্ডারিয়া'], true),
      t('Shyampur', 'শ্যামপুর', ['shyampur', 'jurain', 'শ্যামপুর', 'জুরাইন'], true),
      t('Kadamtali', 'কদমতলী', ['kadamtali', 'কদমতলী'], true),
      t('Jatrabari', 'যাত্রাবাড়ী', ['jatrabari', 'shanir akhra', 'যাত্রাবাড়ী', 'শনির আখড়া'], true),
      t('Demra', 'ডেমরা', ['demra', 'ডেমরা'], true),
      t('Sabujbagh', 'সবুজবাগ', ['sabujbagh', 'basabo', 'সবুজবাগ', 'বাসাবো'], true),
      t('Mugda', 'মুগদা', ['mugda', 'মুগদা'], true),
      t('Khilgaon', 'খিলগাঁও', ['khilgaon', 'banasree', 'খিলগাঁও', 'বনশ্রী'], true),
      t('Rampura', 'রামপুরা', ['rampura', 'রামপুরা'], true),
      t('Hatirjheel', 'হাতিরঝিল', ['hatirjheel', 'moghbazar', 'mogbazar', 'হাতিরঝিল', 'মগবাজার'], true),
      t('Motijheel', 'মতিঝিল', ['motijheel', 'kamalapur', 'মতিঝিল', 'কমলাপুর'], true),
      t('Paltan', 'পল্টন', ['paltan', 'naya paltan', 'purana paltan', 'পল্টন', 'নয়াপল্টন'], true),
      t('Shahjahanpur', 'শাহজাহানপুর', ['shahjahanpur', 'malibagh', 'শাহজাহানপুর', 'মালিবাগ'], true),
      t('Shahbagh', 'শাহবাগ', ['shahbagh', 'shahbag', 'শাহবাগ'], true),
      t('Ramna', 'রমনা', ['ramna', 'kakrail', 'রমনা', 'কাকরাইল'], true),
      t('Kamrangirchar', 'কামরাঙ্গীরচর', ['kamrangirchar', 'কামরাঙ্গীরচর'], true),
      // Dhaka District Upazilas
      t('Savar', 'সাভার', ['savar', 'ashulia', 'hemayetpur', 'সাভার', 'আশুলিয়া', 'হেমায়েতপুর'], true),
      t('Keraniganj', 'কেরানীগঞ্জ', ['keraniganj', 'কেরানীগঞ্জ'], true),
      t('Dhamrai', 'ধামরাই', ['dhamrai', 'ধামরাই'], false),
      t('Dohar', 'দোহার', ['dohar', 'দোহার'], false),
      t('Nawabganj', 'নবাবগঞ্জ', ['nawabganj', 'নবাবগঞ্জ'], false),
    ],
  },
  {
    name: 'Gazipur',
    bn: 'গাজীপুর',
    division: 'Dhaka',
    aliases: ['gazipur', 'গাজীপুর'],
    thanas: [
      t('Gazipur Sadar', 'গাজীপুর সদর', ['gazipur sadar', 'joydebpur', 'tongi', 'গাজীপুর সদর', 'জয়দেবপুর', 'টঙ্গী']),
      t('Kaliakair', 'কালিয়াকৈর', ['kaliakair', 'kaliakoir', 'কালিয়াকৈর']),
      t('Kaliganj', 'কালীগঞ্জ', ['kaliganj', 'কালীগঞ্জ']),
      t('Kapasia', 'কাপাসিয়া', ['kapasia', 'কাপাসিয়া']),
      t('Sreepur', 'শ্রীপুর', ['sreepur', 'শ্রীপুর']),
      t('Tongi', 'টঙ্গী', ['tongi', 'tongi east', 'tongi west', 'টঙ্গী']),
      t('Konabari', 'কোনাবাড়ী', ['konabari', 'কোনাবাড়ী']),
      t('Kashimpur', 'কাশিমপুর', ['kashimpur', 'কাশিমপুর']),
      t('Pubail', 'পূবাইল', ['pubail', 'পূবাইল']),
    ],
  },
  {
    name: 'Narayanganj',
    bn: 'নারায়ণগঞ্জ',
    division: 'Dhaka',
    aliases: ['narayanganj', 'narayonganj', 'নারায়ণগঞ্জ'],
    thanas: [
      t('Narayanganj Sadar', 'নারায়ণগঞ্জ সদর', ['narayanganj sadar', 'chasara', 'fatullah', 'নারায়ণগঞ্জ সদর', 'চাষাঢ়া', 'ফতুল্লা']),
      t('Bandar', 'বন্দর', ['bandar', 'বন্দর']),
      t('Araihazar', 'আড়াইহাজার', ['araihazar', 'আড়াইহাজার']),
      t('Rupganj', 'রূপগঞ্জ', ['rupganj', 'রূপগঞ্জ']),
      t('Sonargaon', 'সোনারগাঁও', ['sonargaon', 'সোনারগাঁও']),
      t('Siddhirganj', 'সিদ্ধিরগঞ্জ', ['siddhirganj', 'সিদ্ধিরগঞ্জ']),
    ],
  },
  {
    name: 'Manikganj',
    bn: 'মানিকগঞ্জ',
    division: 'Dhaka',
    aliases: ['manikganj', 'manikgonj', 'মানিকগঞ্জ'],
    thanas: [
      t('Manikganj Sadar', 'মানিকগঞ্জ সদর', ['manikganj sadar', 'মানিকগঞ্জ সদর']),
      t('Singair', 'সিংগাইর', ['singair', 'সিংগাইর']),
      t('Saturia', 'সাটুরিয়া', ['saturia', 'সাটুরিয়া']),
      t('Ghior', 'ঘিওর', ['ghior', 'ঘিওর']),
      t('Shibalaya', 'শিবালয়', ['shibalaya', 'aricha', 'শিবালয়', 'আরিচা']),
      t('Daulatpur', 'দৌলতপুর', ['daulatpur', 'দৌলতপুর']),
      t('Harirampur', 'হরিরামপুর', ['harirampur', 'হরিরামপুর']),
    ],
  },
  {
    name: 'Munshiganj',
    bn: 'মুন্সীগঞ্জ',
    division: 'Dhaka',
    aliases: ['munshiganj', 'munshigonj', 'মুন্সীগঞ্জ', 'মুন্সিগঞ্জ'],
    thanas: [
      t('Munshiganj Sadar', 'মুন্সীগঞ্জ সদর', ['munshiganj sadar', 'মুন্সীগঞ্জ সদর']),
      t('Sreenagar', 'শ্রীনগর', ['sreenagar', 'srinagar', 'শ্রীনগর']),
      t('Sirajdikhan', 'সিরাজদিখান', ['sirajdikhan', 'সিরাজদিখান']),
      t('Lohajang', 'লৌহজং', ['lohajang', 'mawa', 'লৌহজং', 'মাওয়া']),
      t('Tongibari', 'টংগীবাড়ী', ['tongibari', 'টংগীবাড়ী']),
      t('Gazaria', 'গজারিয়া', ['gazaria', 'গজারিয়া']),
    ],
  },
  {
    name: 'Narsingdi',
    bn: 'নরসিংদী',
    division: 'Dhaka',
    aliases: ['narsingdi', 'narshingdi', 'নরসিংদী'],
    thanas: [
      t('Narsingdi Sadar', 'নরসিংদী সদর', ['narsingdi sadar', 'madhabdi', 'নরসিংদী সদর', 'মাধবদী']),
      t('Palash', 'পলাশ', ['palash', 'ghorashal', 'পলাশ', 'ঘোড়াশাল']),
      t('Shibpur', 'শিবপুর', ['shibpur', 'শিবপুর']),
      t('Monohardi', 'মনোহরদী', ['monohardi', 'মনোহরদী']),
      t('Belabo', 'বেলাব', ['belabo', 'বেলাব']),
      t('Raipura', 'রায়পুরা', ['raipura', 'রায়পুরা']),
    ],
  },
  {
    name: 'Tangail',
    bn: 'টাঙ্গাইল',
    division: 'Dhaka',
    aliases: ['tangail', 'টাঙ্গাইল', 'টাংগাইল'],
    thanas: [
      t('Tangail Sadar', 'টাঙ্গাইল সদর', ['tangail sadar', 'টাঙ্গাইল সদর']),
      t('Mirzapur', 'মির্জাপুর', ['mirzapur', 'মির্জাপুর']),
      t('Sakhipur', 'সখিপুর', ['sakhipur', 'সখিপুর']),
      t('Basail', 'বাসাইল', ['basail', 'বাসাইল']),
      t('Delduar', 'দেলদুয়ার', ['delduar', 'দেলদুয়ার']),
      t('Nagarpur', 'নাগরপুর', ['nagarpur', 'নাগরপুর']),
      t('Kalihati', 'কালিহাতী', ['kalihati', 'কালিহাতী']),
      t('Ghatail', 'ঘাটাইল', ['ghatail', 'ঘাটাইল']),
      t('Bhuapur', 'ভূঞাপুর', ['bhuapur', 'ভূঞাপুর']),
      t('Gopalpur', 'গোপালপুর', ['gopalpur', 'গোপালপুর']),
      t('Madhupur', 'মধুপুর', ['madhupur', 'মধুপুর']),
      t('Dhanbari', 'ধনবাড়ী', ['dhanbari', 'ধনবাড়ী']),
    ],
  },
  {
    name: 'Kishoreganj',
    bn: 'কিশোরগঞ্জ',
    division: 'Dhaka',
    aliases: ['kishoreganj', 'kishoregonj', 'কিশোরগঞ্জ'],
    thanas: [
      t('Kishoreganj Sadar', 'কিশোরগঞ্জ সদর', ['kishoreganj sadar', 'কিশোরগঞ্জ সদর']),
      t('Bhairab', 'ভৈরব', ['bhairab', 'ভৈরব']),
      t('Bajitpur', 'বাজিতপুর', ['bajitpur', 'বাজিতপুর']),
      t('Kuliarchar', 'কুলিয়ারচর', ['kuliarchar', 'কুলিয়ারচর']),
      t('Hossainpur', 'হোসেনপুর', ['hossainpur', 'হোসেনপুর']),
      t('Pakundia', 'পাকুন্দিয়া', ['pakundia', 'পাকুন্দিয়া']),
      t('Katiadi', 'কটিয়াদী', ['katiadi', 'কটিয়াদী']),
      t('Karimganj', 'করিমগঞ্জ', ['karimganj', 'করিমগঞ্জ']),
      t('Tarail', 'তাড়াইল', ['tarail', 'তাড়াইল']),
      t('Itna', 'ইটনা', ['itna', 'ইটনা']),
      t('Mithamain', 'মিঠামইন', ['mithamain', 'মিঠামইন']),
      t('Austagram', 'অষ্টগ্রাম', ['austagram', 'অষ্টগ্রাম']),
      t('Nikli', 'নিকলী', ['nikli', 'নিকলী']),
    ],
  },
  {
    name: 'Faridpur',
    bn: 'ফরিদপুর',
    division: 'Dhaka',
    aliases: ['faridpur', 'ফরিদপুর'],
    thanas: [
      t('Faridpur Sadar', 'ফরিদপুর সদর', ['faridpur sadar', 'ফরিদপুর সদর']),
      t('Boalmari', 'বোয়ালমারী', ['boalmari', 'বোয়ালমারী']),
      t('Alfadanga', 'আলফাডাঙ্গা', ['alfadanga', 'আলফাডাঙ্গা']),
      t('Madhukhali', 'মধুখালী', ['madhukhali', 'মধুখালী']),
      t('Bhanga', 'ভাঙ্গা', ['bhanga', 'ভাঙ্গা']),
      t('Nagarkanda', 'নগরকান্দা', ['nagarkanda', 'নগরকান্দা']),
      t('Charbhadrasan', 'চরভদ্রাসন', ['charbhadrasan', 'চরভদ্রাসন']),
      t('Sadarpur', 'সদরপুর', ['sadarpur', 'সদরপুর']),
      t('Saltha', 'সালথা', ['saltha', 'সালথা']),
    ],
  },
  {
    name: 'Gopalganj',
    bn: 'গোপালগঞ্জ',
    division: 'Dhaka',
    aliases: ['gopalganj', 'gopalgonj', 'গোপালগঞ্জ'],
    thanas: [
      t('Gopalganj Sadar', 'গোপালগঞ্জ সদর', ['gopalganj sadar', 'গোপালগঞ্জ সদর']),
      t('Kashiani', 'কাশিয়ানী', ['kashiani', 'কাশিয়ানী']),
      t('Muksudpur', 'মুকসুদপুর', ['muksudpur', 'মুকসুদপুর']),
      t('Kotalipara', 'কোটালীপাড়া', ['kotalipara', 'কোটালীপাড়া']),
      t('Tungipara', 'টুঙ্গিপাড়া', ['tungipara', 'টুঙ্গিপাড়া']),
    ],
  },
  {
    name: 'Madaripur',
    bn: 'মাদারীপুর',
    division: 'Dhaka',
    aliases: ['madaripur', 'মাদারীপুর'],
    thanas: [
      t('Madaripur Sadar', 'মাদারীপুর সদর', ['madaripur sadar', 'মাদারীপুর সদর']),
      t('Kalkini', 'কালকিনি', ['kalkini', 'কালকিনি']),
      t('Rajoir', 'রাজৈর', ['rajoir', 'রাজৈর']),
      t('Shibchar', 'শিবচর', ['shibchar', 'শিবচর']),
      t('Dasar', 'ডাসার', ['dasar', 'ডাসার']),
    ],
  },
  {
    name: 'Rajbari',
    bn: 'রাজবাড়ী',
    division: 'Dhaka',
    aliases: ['rajbari', 'রাজবাড়ী', 'রাজবাড়ি'],
    thanas: [
      t('Rajbari Sadar', 'রাজবাড়ী সদর', ['rajbari sadar', 'রাজবাড়ী সদর']),
      t('Pangsha', 'পাংশা', ['pangsha', 'পাংশা']),
      t('Baliakandi', 'বালিয়াকান্দি', ['baliakandi', 'বালিয়াকান্দি']),
      t('Goalanda', 'গোয়ালন্দ', ['goalanda', 'daulatdia', 'গোয়ালন্দ']),
      t('Kalukhali', 'কালুখালী', ['kalukhali', 'কালুখালী']),
    ],
  },
  {
    name: 'Shariatpur',
    bn: 'শরীয়তপুর',
    division: 'Dhaka',
    aliases: ['shariatpur', 'শরীয়তপুর', 'শরিয়তপুর'],
    thanas: [
      t('Shariatpur Sadar', 'শরীয়তপুর সদর', ['shariatpur sadar', 'শরীয়তপুর সদর']),
      t('Damudya', 'ডামুড্যা', ['damudya', 'ডামুড্যা']),
      t('Naria', 'নড়িয়া', ['naria', 'নড়িয়া']),
      t('Zajira', 'জাজিরা', ['zajira', 'jajira', 'জাজিরা']),
      t('Bhedarganj', 'ভেদরগঞ্জ', ['bhedarganj', 'ভেদরগঞ্জ']),
      t('Gosairhat', 'গোসাইরহাট', ['gosairhat', 'গোসাইরহাট']),
    ],
  },

  // ===================== CHATTOGRAM DIVISION =====================
  {
    name: 'Chattogram',
    bn: 'চট্টগ্রাম',
    division: 'Chattogram',
    aliases: ['chattogram', 'chittagong', 'ctg', 'চট্টগ্রাম', 'চট্রগ্রাম', 'চিটাগং'],
    thanas: [
      t('Kotwali', 'কোতোয়ালী', ['kotwali', 'anderkilla', 'কোতোয়ালী']),
      t('Panchlaish', 'পাঁচলাইশ', ['panchlaish', 'nasirabad', 'gec', 'muradpur', 'পাঁচলাইশ', 'নাসিরাবাদ', 'মুরাদপুর']),
      t('Khulshi', 'খুলশী', ['khulshi', 'খুলশী']),
      t('Pahartali', 'পাহাড়তলী', ['pahartali', 'পাহাড়তলী']),
      t('Halishahar', 'হালিশহর', ['halishahar', 'হালিশহর']),
      t('Double Mooring', 'ডবলমুরিং', ['double mooring', 'agrabad', 'ডবলমুরিং', 'আগ্রাবাদ']),
      t('Bandar', 'বন্দর', ['bandar', 'বন্দর']),
      t('Patenga', 'পতেঙ্গা', ['patenga', 'পতেঙ্গা']),
      t('Bayazid', 'বায়েজিদ', ['bayazid', 'baizid', 'oxygen', 'বায়েজিদ', 'অক্সিজেন']),
      t('Chandgaon', 'চান্দগাঁও', ['chandgaon', 'bahaddarhat', 'চান্দগাঁও', 'বহদ্দারহাট']),
      t('Bakalia', 'বাকলিয়া', ['bakalia', 'বাকলিয়া']),
      t('Akbarshah', 'আকবরশাহ', ['akbarshah', 'আকবরশাহ']),
      t('Chawkbazar', 'চকবাজার', ['chawkbazar', 'চকবাজার']),
      t('Sadarghat', 'সদরঘাট', ['sadarghat', 'সদরঘাট']),
      t('EPZ', 'ইপিজেড', ['epz', 'ইপিজেড']),
      t('Anwara', 'আনোয়ারা', ['anwara', 'আনোয়ারা']),
      t('Banshkhali', 'বাঁশখালী', ['banshkhali', 'বাঁশখালী']),
      t('Boalkhali', 'বোয়ালখালী', ['boalkhali', 'বোয়ালখালী']),
      t('Chandanaish', 'চন্দনাইশ', ['chandanaish', 'চন্দনাইশ']),
      t('Fatikchhari', 'ফটিকছড়ি', ['fatikchhari', 'fatikchari', 'ফটিকছড়ি']),
      t('Hathazari', 'হাটহাজারী', ['hathazari', 'হাটহাজারী']),
      t('Karnaphuli', 'কর্ণফুলী', ['karnaphuli', 'কর্ণফুলী']),
      t('Lohagara', 'লোহাগাড়া', ['lohagara', 'লোহাগাড়া']),
      t('Mirsharai', 'মীরসরাই', ['mirsharai', 'mirsarai', 'মীরসরাই']),
      t('Patiya', 'পটিয়া', ['patiya', 'পটিয়া']),
      t('Rangunia', 'রাঙ্গুনিয়া', ['rangunia', 'রাঙ্গুনিয়া']),
      t('Raozan', 'রাউজান', ['raozan', 'রাউজান']),
      t('Sandwip', 'সন্দ্বীপ', ['sandwip', 'সন্দ্বীপ']),
      t('Satkania', 'সাতকানিয়া', ['satkania', 'সাতকানিয়া']),
      t('Sitakunda', 'সীতাকুণ্ড', ['sitakunda', 'sitakundu', 'সীতাকুণ্ড', 'সীতাকুন্ড']),
    ],
  },
  {
    name: 'Cumilla',
    bn: 'কুমিল্লা',
    division: 'Chattogram',
    aliases: ['cumilla', 'comilla', 'কুমিল্লা'],
    thanas: [
      t('Cumilla Sadar', 'কুমিল্লা সদর', ['cumilla sadar', 'comilla sadar', 'kotwali', 'kandirpar', 'কুমিল্লা সদর', 'কান্দিরপাড়']),
      t('Cumilla Sadar Dakshin', 'কুমিল্লা সদর দক্ষিণ', ['sadar dakshin', 'সদর দক্ষিণ']),
      t('Nangalkot', 'নাঙ্গলকোট', ['nangalkot', 'nangolkot', 'langalkot', 'নাঙ্গলকোট', 'নঙ্গলকোট']),
      t('Laksam', 'লাকসাম', ['laksam', 'laksham', 'লাকসাম']),
      t('Chauddagram', 'চৌদ্দগ্রাম', ['chauddagram', 'chouddagram', 'চৌদ্দগ্রাম']),
      t('Daudkandi', 'দাউদকান্দি', ['daudkandi', 'দাউদকান্দি']),
      t('Chandina', 'চান্দিনা', ['chandina', 'চান্দিনা']),
      t('Burichang', 'বুড়িচং', ['burichang', 'বুড়িচং']),
      t('Brahmanpara', 'ব্রাহ্মণপাড়া', ['brahmanpara', 'ব্রাহ্মণপাড়া']),
      t('Debidwar', 'দেবিদ্বার', ['debidwar', 'দেবিদ্বার']),
      t('Muradnagar', 'মুরাদনগর', ['muradnagar', 'মুরাদনগর']),
      t('Homna', 'হোমনা', ['homna', 'হোমনা']),
      t('Meghna', 'মেঘনা', ['meghna', 'মেঘনা']),
      t('Titas', 'তিতাস', ['titas', 'তিতাস']),
      t('Barura', 'বরুড়া', ['barura', 'বরুড়া']),
      t('Monoharganj', 'মনোহরগঞ্জ', ['monoharganj', 'মনোহরগঞ্জ']),
      t('Lalmai', 'লালমাই', ['lalmai', 'লালমাই']),
    ],
  },
  {
    name: 'Chandpur',
    bn: 'চাঁদপুর',
    division: 'Chattogram',
    aliases: ['chandpur', 'চাঁদপুর'],
    thanas: [
      t('Chandpur Sadar', 'চাঁদপুর সদর', ['chandpur sadar', 'চাঁদপুর সদর']),
      t('Hajiganj', 'হাজীগঞ্জ', ['hajiganj', 'হাজীগঞ্জ']),
      t('Shahrasti', 'শাহরাস্তি', ['shahrasti', 'শাহরাস্তি']),
      t('Kachua', 'কচুয়া', ['kachua', 'কচুয়া']),
      t('Faridganj', 'ফরিদগঞ্জ', ['faridganj', 'ফরিদগঞ্জ']),
      t('Haimchar', 'হাইমচর', ['haimchar', 'হাইমচর']),
      t('Matlab Uttar', 'মতলব উত্তর', ['matlab uttar', 'matlab', 'মতলব উত্তর', 'মতলব']),
      t('Matlab Dakshin', 'মতলব দক্ষিণ', ['matlab dakshin', 'মতলব দক্ষিণ']),
    ],
  },
  {
    name: 'Brahmanbaria',
    bn: 'ব্রাহ্মণবাড়িয়া',
    division: 'Chattogram',
    aliases: ['brahmanbaria', 'b baria', 'b-baria', 'ব্রাহ্মণবাড়িয়া'],
    thanas: [
      t('Brahmanbaria Sadar', 'ব্রাহ্মণবাড়িয়া সদর', ['brahmanbaria sadar', 'ব্রাহ্মণবাড়িয়া সদর']),
      t('Ashuganj', 'আশুগঞ্জ', ['ashuganj', 'আশুগঞ্জ']),
      t('Sarail', 'সরাইল', ['sarail', 'সরাইল']),
      t('Nasirnagar', 'নাসিরনগর', ['nasirnagar', 'নাসিরনগর']),
      t('Nabinagar', 'নবীনগর', ['nabinagar', 'নবীনগর']),
      t('Kasba', 'কসবা', ['kasba', 'কসবা']),
      t('Akhaura', 'আখাউড়া', ['akhaura', 'আখাউড়া']),
      t('Bancharampur', 'বাঞ্ছারামপুর', ['bancharampur', 'বাঞ্ছারামপুর']),
      t('Bijoynagar', 'বিজয়নগর', ['bijoynagar', 'বিজয়নগর']),
    ],
  },
  {
    name: 'Feni',
    bn: 'ফেনী',
    division: 'Chattogram',
    aliases: ['feni', 'ফেনী'],
    thanas: [
      t('Feni Sadar', 'ফেনী সদর', ['feni sadar', 'ফেনী সদর']),
      t('Daganbhuiyan', 'দাগনভূঞা', ['daganbhuiyan', 'dagonbhuiyan', 'দাগনভূঞা', 'দাগনভূঁইয়া']),
      t('Chhagalnaiya', 'ছাগলনাইয়া', ['chhagalnaiya', 'chagalnaiya', 'ছাগলনাইয়া']),
      t('Sonagazi', 'সোনাগাজী', ['sonagazi', 'সোনাগাজী']),
      t('Parshuram', 'পরশুরাম', ['parshuram', 'পরশুরাম']),
      t('Fulgazi', 'ফুলগাজী', ['fulgazi', 'ফুলগাজী']),
    ],
  },
  {
    name: 'Noakhali',
    bn: 'নোয়াখালী',
    division: 'Chattogram',
    aliases: ['noakhali', 'নোয়াখালী', 'নোয়াখালী'],
    thanas: [
      t('Noakhali Sadar', 'নোয়াখালী সদর', ['noakhali sadar', 'maijdee', 'নোয়াখালী সদর', 'মাইজদী']),
      t('Begumganj', 'বেগমগঞ্জ', ['begumganj', 'chowmuhani', 'বেগমগঞ্জ', 'চৌমুহনী']),
      t('Chatkhil', 'চাটখিল', ['chatkhil', 'চাটখিল']),
      t('Senbagh', 'সেনবাগ', ['senbagh', 'senbag', 'সেনবাগ']),
      t('Sonaimuri', 'সোনাইমুড়ী', ['sonaimuri', 'সোনাইমুড়ী']),
      t('Companiganj', 'কোম্পানীগঞ্জ', ['companiganj', 'basurhat', 'কোম্পানীগঞ্জ', 'বসুরহাট']),
      t('Kabirhat', 'কবিরহাট', ['kabirhat', 'কবিরহাট']),
      t('Subarnachar', 'সুবর্ণচর', ['subarnachar', 'সুবর্ণচর']),
      t('Hatiya', 'হাতিয়া', ['hatiya', 'হাতিয়া']),
    ],
  },
  {
    name: 'Lakshmipur',
    bn: 'লক্ষ্মীপুর',
    division: 'Chattogram',
    aliases: ['lakshmipur', 'laxmipur', 'লক্ষ্মীপুর', 'লক্ষীপুর'],
    thanas: [
      t('Lakshmipur Sadar', 'লক্ষ্মীপুর সদর', ['lakshmipur sadar', 'লক্ষ্মীপুর সদর']),
      t('Raipur', 'রায়পুর', ['raipur', 'রায়পুর']),
      t('Ramganj', 'রামগঞ্জ', ['ramganj', 'রামগঞ্জ']),
      t('Ramgati', 'রামগতি', ['ramgati', 'রামগতি']),
      t('Kamalnagar', 'কমলনগর', ['kamalnagar', 'কমলনগর']),
    ],
  },
  {
    name: "Cox's Bazar",
    bn: 'কক্সবাজার',
    division: 'Chattogram',
    aliases: ["cox's bazar", 'coxs bazar', 'coxsbazar', 'কক্সবাজার'],
    thanas: [
      t("Cox's Bazar Sadar", 'কক্সবাজার সদর', ['coxs bazar sadar', 'কক্সবাজার সদর']),
      t('Chakaria', 'চকরিয়া', ['chakaria', 'চকরিয়া']),
      t('Pekua', 'পেকুয়া', ['pekua', 'পেকুয়া']),
      t('Maheshkhali', 'মহেশখালী', ['maheshkhali', 'moheshkhali', 'মহেশখালী']),
      t('Kutubdia', 'কুতুবদিয়া', ['kutubdia', 'কুতুবদিয়া']),
      t('Ramu', 'রামু', ['ramu', 'রামু']),
      t('Ukhiya', 'উখিয়া', ['ukhiya', 'ukhia', 'উখিয়া']),
      t('Teknaf', 'টেকনাফ', ['teknaf', 'টেকনাফ']),
      t('Eidgaon', 'ঈদগাঁও', ['eidgaon', 'ঈদগাঁও']),
    ],
  },
  {
    name: 'Bandarban',
    bn: 'বান্দরবান',
    division: 'Chattogram',
    aliases: ['bandarban', 'বান্দরবান'],
    thanas: [
      t('Bandarban Sadar', 'বান্দরবান সদর', ['bandarban sadar', 'বান্দরবান সদর']),
      t('Thanchi', 'থানচি', ['thanchi', 'থানচি']),
      t('Lama', 'লামা', ['lama', 'লামা']),
      t('Naikhongchhari', 'নাইক্ষ্যংছড়ি', ['naikhongchhari', 'নাইক্ষ্যংছড়ি']),
      t('Alikadam', 'আলীকদম', ['alikadam', 'আলীকদম']),
      t('Rowangchhari', 'রোয়াংছড়ি', ['rowangchhari', 'রোয়াংছড়ি']),
      t('Ruma', 'রুমা', ['ruma', 'রুমা']),
    ],
  },
  {
    name: 'Khagrachhari',
    bn: 'খাগড়াছড়ি',
    division: 'Chattogram',
    aliases: ['khagrachhari', 'khagrachari', 'খাগড়াছড়ি'],
    thanas: [
      t('Khagrachhari Sadar', 'খাগড়াছড়ি সদর', ['khagrachhari sadar', 'খাগড়াছড়ি সদর']),
      t('Dighinala', 'দীঘিনালা', ['dighinala', 'দীঘিনালা']),
      t('Panchhari', 'পানছড়ি', ['panchhari', 'পানছড়ি']),
      t('Laxmichhari', 'লক্ষ্মীছড়ি', ['laxmichhari', 'লক্ষ্মীছড়ি']),
      t('Mahalchhari', 'মহালছড়ি', ['mahalchhari', 'মহালছড়ি']),
      t('Manikchhari', 'মানিকছড়ি', ['manikchhari', 'মানিকছড়ি']),
      t('Matiranga', 'মাটিরাঙ্গা', ['matiranga', 'মাটিরাঙ্গা']),
      t('Ramgarh', 'রামগড়', ['ramgarh', 'রামগড়']),
      t('Guimara', 'গুইমারা', ['guimara', 'গুইমারা']),
    ],
  },
  {
    name: 'Rangamati',
    bn: 'রাঙ্গামাটি',
    division: 'Chattogram',
    aliases: ['rangamati', 'রাঙ্গামাটি', 'রাঙামাটি'],
    thanas: [
      t('Rangamati Sadar', 'রাঙ্গামাটি সদর', ['rangamati sadar', 'রাঙ্গামাটি সদর']),
      t('Kaptai', 'কাপ্তাই', ['kaptai', 'কাপ্তাই']),
      t('Kawkhali', 'কাউখালী', ['kawkhali', 'কাউখালী']),
      t('Baghaichhari', 'বাঘাইছড়ি', ['baghaichhari', 'sajek', 'বাঘাইছড়ি', 'সাজেক']),
      t('Barkal', 'বরকল', ['barkal', 'বরকল']),
      t('Langadu', 'লংগদু', ['langadu', 'লংগদু']),
      t('Naniarchar', 'নানিয়ারচর', ['naniarchar', 'নানিয়ারচর']),
      t('Rajasthali', 'রাজস্থলী', ['rajasthali', 'রাজস্থলী']),
      t('Belaichhari', 'বিলাইছড়ি', ['belaichhari', 'বিলাইছড়ি']),
      t('Juraichhari', 'জুরাছড়ি', ['juraichhari', 'জুরাছড়ি']),
    ],
  },

  // ===================== RAJSHAHI DIVISION =====================
  {
    name: 'Rajshahi',
    bn: 'রাজশাহী',
    division: 'Rajshahi',
    aliases: ['rajshahi', 'রাজশাহী'],
    thanas: [
      t('Boalia', 'বোয়ালিয়া', ['boalia', 'shaheb bazar', 'বোয়ালিয়া']),
      t('Motihar', 'মতিহার', ['motihar', 'মতিহার']),
      t('Rajpara', 'রাজপাড়া', ['rajpara', 'রাজপাড়া']),
      t('Shah Makhdum', 'শাহ মখদুম', ['shah makhdum', 'শাহ মখদুম']),
      t('Chandrima', 'চন্দ্রিমা', ['chandrima', 'চন্দ্রিমা']),
      t('Kashiadanga', 'কাশিয়াডাঙ্গা', ['kashiadanga', 'কাশিয়াডাঙ্গা']),
      t('Katakhali', 'কাটাখালী', ['katakhali', 'কাটাখালী']),
      t('Paba', 'পবা', ['paba', 'পবা']),
      t('Bagha', 'বাঘা', ['bagha', 'বাঘা']),
      t('Bagmara', 'বাগমারা', ['bagmara', 'বাগমারা']),
      t('Charghat', 'চারঘাট', ['charghat', 'চারঘাট']),
      t('Durgapur', 'দুর্গাপুর', ['durgapur', 'দুর্গাপুর']),
      t('Godagari', 'গোদাগাড়ী', ['godagari', 'গোদাগাড়ী']),
      t('Mohanpur', 'মোহনপুর', ['mohanpur', 'মোহনপুর']),
      t('Puthia', 'পুঠিয়া', ['puthia', 'পুঠিয়া']),
      t('Tanore', 'তানোর', ['tanore', 'তানোর']),
    ],
  },
  {
    name: 'Bogura',
    bn: 'বগুড়া',
    division: 'Rajshahi',
    aliases: ['bogura', 'bogra', 'বগুড়া'],
    thanas: [
      t('Bogura Sadar', 'বগুড়া সদর', ['bogura sadar', 'bogra sadar', 'satmatha', 'বগুড়া সদর', 'সাতমাথা']),
      t('Shibganj', 'শিবগঞ্জ', ['shibganj', 'শিবগঞ্জ']),
      t('Sonatala', 'সোনাতলা', ['sonatala', 'সোনাতলা']),
      t('Sariakandi', 'সারিয়াকান্দি', ['sariakandi', 'সারিয়াকান্দি']),
      t('Gabtali', 'গাবতলী', ['gabtali', 'গাবতলী']),
      t('Dhunat', 'ধুনট', ['dhunat', 'ধুনট']),
      t('Sherpur', 'শেরপুর', ['sherpur', 'শেরপুর']),
      t('Shajahanpur', 'শাজাহানপুর', ['shajahanpur', 'শাজাহানপুর']),
      t('Kahaloo', 'কাহালু', ['kahaloo', 'কাহালু']),
      t('Nandigram', 'নন্দীগ্রাম', ['nandigram', 'নন্দীগ্রাম']),
      t('Adamdighi', 'আদমদীঘি', ['adamdighi', 'santahar', 'আদমদীঘি', 'সান্তাহার']),
      t('Dupchanchia', 'দুপচাঁচিয়া', ['dupchanchia', 'দুপচাঁচিয়া']),
    ],
  },
  {
    name: 'Chapainawabganj',
    bn: 'চাঁপাইনবাবগঞ্জ',
    division: 'Rajshahi',
    aliases: ['chapainawabganj', 'chapai nawabganj', 'nawabganj', 'চাঁপাইনবাবগঞ্জ'],
    thanas: [
      t('Chapainawabganj Sadar', 'চাঁপাইনবাবগঞ্জ সদর', ['chapainawabganj sadar', 'নবাবগঞ্জ সদর', 'চাঁপাইনবাবগঞ্জ সদর']),
      t('Shibganj', 'শিবগঞ্জ', ['shibganj', 'শিবগঞ্জ']),
      t('Gomastapur', 'গোমস্তাপুর', ['gomastapur', 'rohanpur', 'গোমস্তাপুর']),
      t('Nachole', 'নাচোল', ['nachole', 'নাচোল']),
      t('Bholahat', 'ভোলাহাট', ['bholahat', 'ভোলাহাট']),
    ],
  },
  {
    name: 'Joypurhat',
    bn: 'জয়পুরহাট',
    division: 'Rajshahi',
    aliases: ['joypurhat', 'jaipurhat', 'জয়পুরহাট'],
    thanas: [
      t('Joypurhat Sadar', 'জয়পুরহাট সদর', ['joypurhat sadar', 'জয়পুরহাট সদর']),
      t('Akkelpur', 'আক্কেলপুর', ['akkelpur', 'আক্কেলপুর']),
      t('Kalai', 'কালাই', ['kalai', 'কালাই']),
      t('Khetlal', 'ক্ষেতলাল', ['khetlal', 'ক্ষেতলাল']),
      t('Panchbibi', 'পাঁচবিবি', ['panchbibi', 'পাঁচবিবি']),
    ],
  },
  {
    name: 'Naogaon',
    bn: 'নওগাঁ',
    division: 'Rajshahi',
    aliases: ['naogaon', 'নওগাঁ'],
    thanas: [
      t('Naogaon Sadar', 'নওগাঁ সদর', ['naogaon sadar', 'নওগাঁ সদর']),
      t('Atrai', 'আত্রাই', ['atrai', 'আত্রাই']),
      t('Badalgachhi', 'বদলগাছী', ['badalgachhi', 'বদলগাছী']),
      t('Dhamoirhat', 'ধামইরহাট', ['dhamoirhat', 'ধামইরহাট']),
      t('Manda', 'মান্দা', ['manda', 'মান্দা']),
      t('Mahadebpur', 'মহাদেবপুর', ['mahadebpur', 'মহাদেবপুর']),
      t('Niamatpur', 'নিয়ামতপুর', ['niamatpur', 'নিয়ামতপুর']),
      t('Patnitala', 'পত্নীতলা', ['patnitala', 'পত্নীতলা']),
      t('Porsha', 'পোরশা', ['porsha', 'পোরশা']),
      t('Raninagar', 'রাণীনগর', ['raninagar', 'রাণীনগর']),
      t('Sapahar', 'সাপাহার', ['sapahar', 'সাপাহার']),
    ],
  },
  {
    name: 'Natore',
    bn: 'নাটোর',
    division: 'Rajshahi',
    aliases: ['natore', 'নাটোর'],
    thanas: [
      t('Natore Sadar', 'নাটোর সদর', ['natore sadar', 'নাটোর সদর']),
      t('Bagatipara', 'বাগাতিপাড়া', ['bagatipara', 'বাগাতিপাড়া']),
      t('Baraigram', 'বড়াইগ্রাম', ['baraigram', 'বড়াইগ্রাম']),
      t('Gurudaspur', 'গুরুদাসপুর', ['gurudaspur', 'গুরুদাসপুর']),
      t('Lalpur', 'লালপুর', ['lalpur', 'লালপুর']),
      t('Singra', 'সিংড়া', ['singra', 'সিংড়া']),
      t('Naldanga', 'নলডাঙ্গা', ['naldanga', 'নলডাঙ্গা']),
    ],
  },
  {
    name: 'Pabna',
    bn: 'পাবনা',
    division: 'Rajshahi',
    aliases: ['pabna', 'পাবনা'],
    thanas: [
      t('Pabna Sadar', 'পাবনা সদর', ['pabna sadar', 'পাবনা সদর']),
      t('Ishwardi', 'ঈশ্বরদী', ['ishwardi', 'ঈশ্বরদী']),
      t('Atgharia', 'আটঘরিয়া', ['atgharia', 'আটঘরিয়া']),
      t('Chatmohar', 'চাটমোহর', ['chatmohar', 'চাটমোহর']),
      t('Bhangura', 'ভাঙ্গুড়া', ['bhangura', 'ভাঙ্গুড়া']),
      t('Faridpur', 'ফরিদপুর', ['faridpur', 'ফরিদপুর']),
      t('Santhia', 'সাঁথিয়া', ['santhia', 'সাঁথিয়া']),
      t('Sujanagar', 'সুজানগর', ['sujanagar', 'সুজানগর']),
      t('Bera', 'বেড়া', ['bera', 'বেড়া']),
    ],
  },
  {
    name: 'Sirajganj',
    bn: 'সিরাজগঞ্জ',
    division: 'Rajshahi',
    aliases: ['sirajganj', 'sirajgonj', 'সিরাজগঞ্জ'],
    thanas: [
      t('Sirajganj Sadar', 'সিরাজগঞ্জ সদর', ['sirajganj sadar', 'সিরাজগঞ্জ সদর']),
      t('Belkuchi', 'বেলকুচি', ['belkuchi', 'বেলকুচি']),
      t('Chauhali', 'চৌহালি', ['chauhali', 'চৌহালি']),
      t('Kamarkhanda', 'কামারখন্দ', ['kamarkhanda', 'কামারখন্দ']),
      t('Kazipur', 'কাজীপুর', ['kazipur', 'কাজীপুর']),
      t('Raiganj', 'রায়গঞ্জ', ['raiganj', 'রায়গঞ্জ']),
      t('Shahjadpur', 'শাহজাদপুর', ['shahjadpur', 'শাহজাদপুর']),
      t('Tarash', 'তাড়াশ', ['tarash', 'তাড়াশ']),
      t('Ullapara', 'উল্লাপাড়া', ['ullapara', 'ullahpara', 'উল্লাপাড়া']),
    ],
  },

  // ===================== KHULNA DIVISION =====================
  {
    name: 'Khulna',
    bn: 'খুলনা',
    division: 'Khulna',
    aliases: ['khulna', 'খুলনা'],
    thanas: [
      t('Khulna Sadar', 'খুলনা সদর', ['khulna sadar', 'kotwali', 'shibbari', 'খুলনা সদর', 'শিববাড়ী']),
      t('Sonadanga', 'সোনাডাঙ্গা', ['sonadanga', 'সোনাডাঙ্গা']),
      t('Khalishpur', 'খালিশপুর', ['khalishpur', 'খালিশপুর']),
      t('Daulatpur', 'দৌলতপুর', ['daulatpur', 'দৌলতপুর']),
      t('Khan Jahan Ali', 'খানজাহান আলী', ['khan jahan ali', 'খানজাহান আলী']),
      t('Batiaghata', 'বটিয়াঘাটা', ['batiaghata', 'বটিয়াঘাটা']),
      t('Dacope', 'দাকোপ', ['dacope', 'দাকোপ']),
      t('Dighalia', 'দিঘলিয়া', ['dighalia', 'দিঘলিয়া']),
      t('Dumuria', 'ডুমুরিয়া', ['dumuria', 'ডুমুরিয়া']),
      t('Koyra', 'কয়রা', ['koyra', 'কয়রা']),
      t('Paikgachha', 'পাইকগাছা', ['paikgachha', 'পাইকগাছা']),
      t('Phultala', 'ফুলতলা', ['phultala', 'ফুলতলা']),
      t('Rupsha', 'রূপসা', ['rupsha', 'রূপসা']),
      t('Terokhada', 'তেরখাদা', ['terokhada', 'তেরখাদা']),
    ],
  },
  {
    name: 'Bagerhat',
    bn: 'বাগেরহাট',
    division: 'Khulna',
    aliases: ['bagerhat', 'বাগেরহাট'],
    thanas: [
      t('Bagerhat Sadar', 'বাগেরহাট সদর', ['bagerhat sadar', 'বাগেরহাট সদর']),
      t('Chitalmari', 'চিতলমারী', ['chitalmari', 'চিতলমারী']),
      t('Fakirhat', 'ফকিরহাট', ['fakirhat', 'ফকিরহাট']),
      t('Kachua', 'কচুয়া', ['kachua', 'কচুয়া']),
      t('Mollahat', 'মোল্লাহাট', ['mollahat', 'মোল্লাহাট']),
      t('Mongla', 'মোংলা', ['mongla', 'মোংলা']),
      t('Morrelganj', 'মোড়েলগঞ্জ', ['morrelganj', 'মোড়েলগঞ্জ']),
      t('Rampal', 'রামপাল', ['rampal', 'রামপাল']),
      t('Sarankhola', 'শরণখোলা', ['sarankhola', 'শরণখোলা']),
    ],
  },
  {
    name: 'Chuadanga',
    bn: 'চুয়াডাঙ্গা',
    division: 'Khulna',
    aliases: ['chuadanga', 'চুয়াডাঙ্গা'],
    thanas: [
      t('Chuadanga Sadar', 'চুয়াডাঙ্গা সদর', ['chuadanga sadar', 'চুয়াডাঙ্গা সদর']),
      t('Alamdanga', 'আলমডাঙ্গা', ['alamdanga', 'আলমডাঙ্গা']),
      t('Damurhuda', 'দামুড়হুদা', ['damurhuda', 'darshana', 'দামুড়হুদা', 'দর্শনা']),
      t('Jibannagar', 'জীবননগর', ['jibannagar', 'জীবননগর']),
    ],
  },
  {
    name: 'Jashore',
    bn: 'যশোর',
    division: 'Khulna',
    aliases: ['jashore', 'jessore', 'যশোর'],
    thanas: [
      t('Jashore Sadar', 'যশোর সদর', ['jashore sadar', 'jessore sadar', 'kotwali', 'যশোর সদর']),
      t('Abhaynagar', 'অভয়নগর', ['abhaynagar', 'noapara', 'অভয়নগর', 'নওয়াপাড়া']),
      t('Bagherpara', 'বাঘারপাড়া', ['bagherpara', 'বাঘারপাড়া']),
      t('Chaugachha', 'চৌগাছা', ['chaugachha', 'চৌগাছা']),
      t('Jhikargachha', 'ঝিকরগাছা', ['jhikargachha', 'ঝিকরগাছা']),
      t('Keshabpur', 'কেশবপুর', ['keshabpur', 'কেশবপুর']),
      t('Manirampur', 'মণিরামপুর', ['manirampur', 'মণিরামপুর']),
      t('Sharsha', 'শার্শা', ['sharsha', 'benapole', 'শার্শা', 'বেনাপোল']),
    ],
  },
  {
    name: 'Jhenaidah',
    bn: 'ঝিনাইদহ',
    division: 'Khulna',
    aliases: ['jhenaidah', 'jhenidah', 'ঝিনাইদহ'],
    thanas: [
      t('Jhenaidah Sadar', 'ঝিনাইদহ সদর', ['jhenaidah sadar', 'ঝিনাইদহ সদর']),
      t('Harinakunda', 'হরিণাকুণ্ডু', ['harinakunda', 'হরিণাকুণ্ডু']),
      t('Kaliganj', 'কালীগঞ্জ', ['kaliganj', 'কালীগঞ্জ']),
      t('Kotchandpur', 'কোটচাঁদপুর', ['kotchandpur', 'কোটচাঁদপুর']),
      t('Maheshpur', 'মহেশপুর', ['maheshpur', 'মহেশপুর']),
      t('Shailkupa', 'শৈলকুপা', ['shailkupa', 'শৈলকুপা']),
    ],
  },
  {
    name: 'Kushtia',
    bn: 'কুষ্টিয়া',
    division: 'Khulna',
    aliases: ['kushtia', 'kustia', 'কুষ্টিয়া'],
    thanas: [
      t('Kushtia Sadar', 'কুষ্টিয়া সদর', ['kushtia sadar', 'কুষ্টিয়া সদর']),
      t('Bheramara', 'ভেড়ামারা', ['bheramara', 'ভেড়ামারা']),
      t('Daulatpur', 'দৌলতপুর', ['daulatpur', 'দৌলতপুর']),
      t('Khoksa', 'খোকসা', ['khoksa', 'খোকসা']),
      t('Kumarkhali', 'কুমারখালী', ['kumarkhali', 'কুমারখালী']),
      t('Mirpur', 'মিরপুর', ['mirpur', 'মিরপুর']),
    ],
  },
  {
    name: 'Magura',
    bn: 'মাগুরা',
    division: 'Khulna',
    aliases: ['magura', 'মাগুরা'],
    thanas: [
      t('Magura Sadar', 'মাগুরা সদর', ['magura sadar', 'মাগুরা সদর']),
      t('Mohammadpur', 'মহম্মদপুর', ['mohammadpur', 'মহম্মদপুর']),
      t('Shalikha', 'শালিখা', ['shalikha', 'শালিখা']),
      t('Sreepur', 'শ্রীপুর', ['sreepur', 'শ্রীপুর']),
    ],
  },
  {
    name: 'Meherpur',
    bn: 'মেহেরপুর',
    division: 'Khulna',
    aliases: ['meherpur', 'মেহেরপুর'],
    thanas: [
      t('Meherpur Sadar', 'মেহেরপুর সদর', ['meherpur sadar', 'মেহেরপুর সদর']),
      t('Gangni', 'গাংনী', ['gangni', 'গাংনী']),
      t('Mujibnagar', 'মুজিবনগর', ['mujibnagar', 'মুজিবনগর']),
    ],
  },
  {
    name: 'Narail',
    bn: 'নড়াইল',
    division: 'Khulna',
    aliases: ['narail', 'নড়াইল'],
    thanas: [
      t('Narail Sadar', 'নড়াইল সদর', ['narail sadar', 'নড়াইল সদর']),
      t('Kalia', 'কালিয়া', ['kalia', 'কালিয়া']),
      t('Lohagara', 'লোহাগড়া', ['lohagara', 'লোহাগড়া']),
    ],
  },
  {
    name: 'Satkhira',
    bn: 'সাতক্ষীরা',
    division: 'Khulna',
    aliases: ['satkhira', 'সাতক্ষীরা'],
    thanas: [
      t('Satkhira Sadar', 'সাতক্ষীরা সদর', ['satkhira sadar', 'সাতক্ষীরা সদর']),
      t('Assasuni', 'আশাশুনি', ['assasuni', 'আশাশুনি']),
      t('Debhata', 'দেবহাটা', ['debhata', 'দেবহাটা']),
      t('Kalaroa', 'কলারোয়া', ['kalaroa', 'কলারোয়া']),
      t('Kaliganj', 'কালীগঞ্জ', ['kaliganj', 'কালীগঞ্জ']),
      t('Shyamnagar', 'শ্যামনগর', ['shyamnagar', 'শ্যামনগর']),
      t('Tala', 'তালা', ['tala', 'তালা']),
    ],
  },

  // ===================== BARISHAL DIVISION =====================
  {
    name: 'Barishal',
    bn: 'বরিশাল',
    division: 'Barishal',
    aliases: ['barishal', 'barisal', 'বরিশাল'],
    thanas: [
      t('Barishal Sadar', 'বরিশাল সদর', ['barishal sadar', 'barisal sadar', 'kotwali', 'বরিশাল সদর']),
      t('Agailjhara', 'আগৈলঝাড়া', ['agailjhara', 'আগৈলঝাড়া']),
      t('Babuganj', 'বাবুগঞ্জ', ['babuganj', 'বাবুগঞ্জ']),
      t('Bakerganj', 'বাকেরগঞ্জ', ['bakerganj', 'বাকেরগঞ্জ']),
      t('Banaripara', 'বানারীপাড়া', ['banaripara', 'বানারীপাড়া']),
      t('Gaurnadi', 'গৌরনদী', ['gaurnadi', 'gournadi', 'গৌরনদী']),
      t('Hizla', 'হিজলা', ['hizla', 'হিজলা']),
      t('Mehendiganj', 'মেহেন্দিগঞ্জ', ['mehendiganj', 'মেহেন্দিগঞ্জ']),
      t('Muladi', 'মুলাদী', ['muladi', 'মুলাদী']),
      t('Wazirpur', 'উজিরপুর', ['wazirpur', 'uzirpur', 'উজিরপুর']),
    ],
  },
  {
    name: 'Barguna',
    bn: 'বরগুনা',
    division: 'Barishal',
    aliases: ['barguna', 'বরগুনা'],
    thanas: [
      t('Barguna Sadar', 'বরগুনা সদর', ['barguna sadar', 'বরগুনা সদর']),
      t('Amtali', 'আমতলী', ['amtali', 'আমতলী']),
      t('Bamna', 'বামনা', ['bamna', 'বামনা']),
      t('Betagi', 'বেতাগী', ['betagi', 'বেতাগী']),
      t('Patharghata', 'পাথরঘাটা', ['patharghata', 'পাথরঘাটা']),
      t('Taltali', 'তালতলী', ['taltali', 'তালতলী']),
    ],
  },
  {
    name: 'Bhola',
    bn: 'ভোলা',
    division: 'Barishal',
    aliases: ['bhola', 'ভোলা'],
    thanas: [
      t('Bhola Sadar', 'ভোলা সদর', ['bhola sadar', 'ভোলা সদর']),
      t('Borhanuddin', 'বোরহানউদ্দিন', ['borhanuddin', 'বোরহানউদ্দিন']),
      t('Char Fasson', 'চরফ্যাশন', ['char fasson', 'charfassion', 'চরফ্যাশন']),
      t('Daulatkhan', 'দৌলতখান', ['daulatkhan', 'দৌলতখান']),
      t('Lalmohan', 'লালমোহন', ['lalmohan', 'লালমোহন']),
      t('Manpura', 'মনপুরা', ['manpura', 'মনপুরা']),
      t('Tazumuddin', 'তজুমদ্দিন', ['tazumuddin', 'তজুমদ্দিন']),
    ],
  },
  {
    name: 'Jhalokathi',
    bn: 'ঝালকাঠি',
    division: 'Barishal',
    aliases: ['jhalokathi', 'jhalakathi', 'ঝালকাঠি'],
    thanas: [
      t('Jhalokathi Sadar', 'ঝালকাঠি সদর', ['jhalokathi sadar', 'ঝালকাঠি সদর']),
      t('Kathalia', 'কাঁঠালিয়া', ['kathalia', 'কাঁঠালিয়া']),
      t('Nalchity', 'নলছিটি', ['nalchity', 'নলছিটি']),
      t('Rajapur', 'রাজাপুর', ['rajapur', 'রাজাপুর']),
    ],
  },
  {
    name: 'Patuakhali',
    bn: 'পটুয়াখালী',
    division: 'Barishal',
    aliases: ['patuakhali', 'পটুয়াখালী'],
    thanas: [
      t('Patuakhali Sadar', 'পটুয়াখালী সদর', ['patuakhali sadar', 'পটুয়াখালী সদর']),
      t('Bauphal', 'বাউফল', ['bauphal', 'বাউফল']),
      t('Dashmina', 'দশমিনা', ['dashmina', 'দশমিনা']),
      t('Dumki', 'দুমকি', ['dumki', 'দুমকি']),
      t('Galachipa', 'গলাচিপা', ['galachipa', 'গলাচিপা']),
      t('Kalapara', 'কলাপাড়া', ['kalapara', 'kuakata', 'কলাপাড়া', 'কুয়াকাটা']),
      t('Mirzaganj', 'মির্জাগঞ্জ', ['mirzaganj', 'মির্জাগঞ্জ']),
      t('Rangabali', 'রাঙ্গাবালী', ['rangabali', 'রাঙ্গাবালী']),
    ],
  },
  {
    name: 'Pirojpur',
    bn: 'পিরোজপুর',
    division: 'Barishal',
    aliases: ['pirojpur', 'পিরোজপুর'],
    thanas: [
      t('Pirojpur Sadar', 'পিরোজপুর সদর', ['pirojpur sadar', 'পিরোজপুর সদর']),
      t('Bhandaria', 'ভান্ডারিয়া', ['bhandaria', 'ভান্ডারিয়া']),
      t('Kawkhali', 'কাউখালী', ['kawkhali', 'কাউখালী']),
      t('Mathbaria', 'মঠবাড়িয়া', ['mathbaria', 'মঠবাড়িয়া']),
      t('Nazirpur', 'নাজিরপুর', ['nazirpur', 'নাজিরপুর']),
      t('Nesarabad', 'নেছারাবাদ', ['nesarabad', 'swarupkathi', 'নেছারাবাদ', 'স্বরূপকাঠি']),
      t('Indurkani', 'ইন্দুরকানী', ['indurkani', 'zianagar', 'ইন্দুরকানী']),
    ],
  },

  // ===================== SYLHET DIVISION =====================
  {
    name: 'Sylhet',
    bn: 'সিলেট',
    division: 'Sylhet',
    aliases: ['sylhet', 'সিলেট'],
    thanas: [
      t('Sylhet Sadar', 'সিলেট সদর', ['sylhet sadar', 'kotwali', 'amberkhana', 'zindabazar', 'সিলেট সদর', 'জিন্দাবাজার']),
      t('Jalalabad', 'জালালাবাদ', ['jalalabad', 'জালালাবাদ']),
      t('Shahporan', 'শাহপরান', ['shahporan', 'শাহপরান']),
      t('South Surma', 'দক্ষিণ সুরমা', ['south surma', 'dakshin surma', 'দক্ষিণ সুরমা']),
      t('Moglabazar', 'মোগলাবাজার', ['moglabazar', 'মোগলাবাজার']),
      t('Balaganj', 'বালাগঞ্জ', ['balaganj', 'বালাগঞ্জ']),
      t('Beanibazar', 'বিয়ানীবাজার', ['beanibazar', 'বিয়ানীবাজার']),
      t('Bishwanath', 'বিশ্বনাথ', ['bishwanath', 'বিশ্বনাথ']),
      t('Companiganj', 'কোম্পানীগঞ্জ', ['companiganj', 'কোম্পানীগঞ্জ']),
      t('Fenchuganj', 'ফেঞ্চুগঞ্জ', ['fenchuganj', 'ফেঞ্চুগঞ্জ']),
      t('Golapganj', 'গোলাপগঞ্জ', ['golapganj', 'গোলাপগঞ্জ']),
      t('Gowainghat', 'গোয়াইনঘাট', ['gowainghat', 'jaflong', 'গোয়াইনঘাট', 'জাফলং']),
      t('Jaintiapur', 'জৈন্তাপুর', ['jaintiapur', 'জৈন্তাপুর']),
      t('Kanaighat', 'কানাইঘাট', ['kanaighat', 'কানাইঘাট']),
      t('Osmani Nagar', 'ওসমানীনগর', ['osmani nagar', 'osmaninagar', 'ওসমানীনগর']),
      t('Zakiganj', 'জকিগঞ্জ', ['zakiganj', 'জকিগঞ্জ']),
    ],
  },
  {
    name: 'Habiganj',
    bn: 'হবিগঞ্জ',
    division: 'Sylhet',
    aliases: ['habiganj', 'hobiganj', 'হবিগঞ্জ'],
    thanas: [
      t('Habiganj Sadar', 'হবিগঞ্জ সদর', ['habiganj sadar', 'হবিগঞ্জ সদর']),
      t('Ajmiriganj', 'আজমিরীগঞ্জ', ['ajmiriganj', 'আজমিরীগঞ্জ']),
      t('Bahubal', 'বাহুবল', ['bahubal', 'বাহুবল']),
      t('Baniachong', 'বানিয়াচং', ['baniachong', 'বানিয়াচং']),
      t('Chunarughat', 'চুনারুঘাট', ['chunarughat', 'চুনারুঘাট']),
      t('Lakhai', 'লাখাই', ['lakhai', 'লাখাই']),
      t('Madhabpur', 'মাধবপুর', ['madhabpur', 'মাধবপুর']),
      t('Nabiganj', 'নবীগঞ্জ', ['nabiganj', 'নবীগঞ্জ']),
      t('Shaistaganj', 'শায়েস্তাগঞ্জ', ['shaistaganj', 'শায়েস্তাগঞ্জ']),
    ],
  },
  {
    name: 'Moulvibazar',
    bn: 'মৌলভীবাজার',
    division: 'Sylhet',
    aliases: ['moulvibazar', 'maulvibazar', 'মৌলভীবাজার'],
    thanas: [
      t('Moulvibazar Sadar', 'মৌলভীবাজার সদর', ['moulvibazar sadar', 'মৌলভীবাজার সদর']),
      t('Barlekha', 'বড়লেখা', ['barlekha', 'বড়লেখা']),
      t('Juri', 'জুড়ী', ['juri', 'জুড়ী']),
      t('Kamalganj', 'কমলগঞ্জ', ['kamalganj', 'কমলগঞ্জ']),
      t('Kulaura', 'কুলাউড়া', ['kulaura', 'কুলাউড়া']),
      t('Rajnagar', 'রাজনগর', ['rajnagar', 'রাজনগর']),
      t('Sreemangal', 'শ্রীমঙ্গল', ['sreemangal', 'srimangal', 'শ্রীমঙ্গল']),
    ],
  },
  {
    name: 'Sunamganj',
    bn: 'সুনামগঞ্জ',
    division: 'Sylhet',
    aliases: ['sunamganj', 'sunamgonj', 'সুনামগঞ্জ'],
    thanas: [
      t('Sunamganj Sadar', 'সুনামগঞ্জ সদর', ['sunamganj sadar', 'সুনামগঞ্জ সদর']),
      t('Bishwamvarpur', 'বিশ্বম্ভরপুর', ['bishwamvarpur', 'বিশ্বম্ভরপুর']),
      t('Chhatak', 'ছাতক', ['chhatak', 'chatak', 'ছাতক']),
      t('Derai', 'দিরাই', ['derai', 'দিরাই']),
      t('Dharmapasha', 'ধর্মপাশা', ['dharmapasha', 'ধর্মপাশা']),
      t('Dowarabazar', 'দোয়ারাবাজার', ['dowarabazar', 'দোয়ারাবাজার']),
      t('Jagannathpur', 'জগন্নাথপুর', ['jagannathpur', 'জগন্নাথপুর']),
      t('Jamalganj', 'জামালগঞ্জ', ['jamalganj', 'জামালগঞ্জ']),
      t('Shalla', 'শাল্লা', ['shalla', 'শাল্লা']),
      t('South Sunamganj', 'শান্তিগঞ্জ', ['shantiganj', 'south sunamganj', 'শান্তিগঞ্জ']),
      t('Tahirpur', 'তাহিরপুর', ['tahirpur', 'তাহিরপুর']),
      t('Madhyanagar', 'মধ্যনগর', ['madhyanagar', 'মধ্যনগর']),
    ],
  },

  // ===================== RANGPUR DIVISION =====================
  {
    name: 'Rangpur',
    bn: 'রংপুর',
    division: 'Rangpur',
    aliases: ['rangpur', 'রংপুর'],
    thanas: [
      t('Rangpur Sadar', 'রংপুর সদর', ['rangpur sadar', 'kotwali', 'রংপুর সদর']),
      t('Badarganj', 'বদরগঞ্জ', ['badarganj', 'বদরগঞ্জ']),
      t('Gangachara', 'গংগাচড়া', ['gangachara', 'গংগাচড়া']),
      t('Kaunia', 'কাউনিয়া', ['kaunia', 'কাউনিয়া']),
      t('Mithapukur', 'মিঠাপুকুর', ['mithapukur', 'মিঠাপুকুর']),
      t('Pirgachha', 'পীরগাছা', ['pirgachha', 'পীরগাছা']),
      t('Pirganj', 'পীরগঞ্জ', ['pirganj', 'পীরগঞ্জ']),
      t('Taraganj', 'তারাগঞ্জ', ['taraganj', 'তারাগঞ্জ']),
    ],
  },
  {
    name: 'Dinajpur',
    bn: 'দিনাজপুর',
    division: 'Rangpur',
    aliases: ['dinajpur', 'দিনাজপুর'],
    thanas: [
      t('Dinajpur Sadar', 'দিনাজপুর সদর', ['dinajpur sadar', 'kotwali', 'দিনাজপুর সদর']),
      t('Birampur', 'বিরামপুর', ['birampur', 'বিরামপুর']),
      t('Birganj', 'বীরগঞ্জ', ['birganj', 'বীরগঞ্জ']),
      t('Biral', 'বিরল', ['biral', 'বিরল']),
      t('Bochaganj', 'বোচাগঞ্জ', ['bochaganj', 'setabganj', 'বোচাগঞ্জ']),
      t('Chirirbandar', 'চিরিরবন্দর', ['chirirbandar', 'চিরিরবন্দর']),
      t('Phulbari', 'ফুলবাড়ী', ['phulbari', 'fulbari', 'ফুলবাড়ী']),
      t('Ghoraghat', 'ঘোড়াঘাট', ['ghoraghat', 'ঘোড়াঘাট']),
      t('Hakimpur', 'হাকিমপুর', ['hakimpur', 'hili', 'হাকিমপুর', 'হিলি']),
      t('Kaharole', 'কাহারোল', ['kaharole', 'কাহারোল']),
      t('Khansama', 'খানসামা', ['khansama', 'খানসামা']),
      t('Nawabganj', 'নবাবগঞ্জ', ['nawabganj', 'নবাবগঞ্জ']),
      t('Parbatipur', 'পার্বতীপুর', ['parbatipur', 'পার্বতীপুর']),
    ],
  },
  {
    name: 'Gaibandha',
    bn: 'গাইবান্ধা',
    division: 'Rangpur',
    aliases: ['gaibandha', 'গাইবান্ধা'],
    thanas: [
      t('Gaibandha Sadar', 'গাইবান্ধা সদর', ['gaibandha sadar', 'গাইবান্ধা সদর']),
      t('Fulchhari', 'ফুলছড়ি', ['fulchhari', 'ফুলছড়ি']),
      t('Gobindaganj', 'গোবিন্দগঞ্জ', ['gobindaganj', 'গোবিন্দগঞ্জ']),
      t('Palashbari', 'পলাশবাড়ী', ['palashbari', 'পলাশবাড়ী']),
      t('Sadullapur', 'সাদুল্লাপুর', ['sadullapur', 'সাদুল্লাপুর']),
      t('Saghata', 'সাঘাটা', ['saghata', 'সাঘাটা']),
      t('Sundarganj', 'সুন্দরগঞ্জ', ['sundarganj', 'সুন্দরগঞ্জ']),
    ],
  },
  {
    name: 'Kurigram',
    bn: 'কুড়িগ্রাম',
    division: 'Rangpur',
    aliases: ['kurigram', 'কুড়িগ্রাম'],
    thanas: [
      t('Kurigram Sadar', 'কুড়িগ্রাম সদর', ['kurigram sadar', 'কুড়িগ্রাম সদর']),
      t('Bhurungamari', 'ভুরুঙ্গামারী', ['bhurungamari', 'ভুরুঙ্গামারী']),
      t('Char Rajibpur', 'চর রাজিবপুর', ['char rajibpur', 'রাজিবপুর']),
      t('Chilmari', 'চিলমারী', ['chilmari', 'চিলমারী']),
      t('Phulbari', 'ফুলবাড়ী', ['phulbari', 'ফুলবাড়ী']),
      t('Nageshwari', 'নাগেশ্বরী', ['nageshwari', 'নাগেশ্বরী']),
      t('Rajarhat', 'রাজারহাট', ['rajarhat', 'রাজারহাট']),
      t('Raomari', 'রৌমারী', ['raomari', 'রৌমারী']),
      t('Ulipur', 'উলিপুর', ['ulipur', 'উলিপুর']),
    ],
  },
  {
    name: 'Lalmonirhat',
    bn: 'লালমনিরহাট',
    division: 'Rangpur',
    aliases: ['lalmonirhat', 'লালমনিরহাট'],
    thanas: [
      t('Lalmonirhat Sadar', 'লালমনিরহাট সদর', ['lalmonirhat sadar', 'লালমনিরহাট সদর']),
      t('Aditmari', 'আদিতমারী', ['aditmari', 'আদিতমারী']),
      t('Hatibandha', 'হাতীবান্ধা', ['hatibandha', 'হাতীবান্ধা']),
      t('Kaliganj', 'কালীগঞ্জ', ['kaliganj', 'কালীগঞ্জ']),
      t('Patgram', 'পাটগ্রাম', ['patgram', 'পাটগ্রাম']),
    ],
  },
  {
    name: 'Nilphamari',
    bn: 'নীলফামারী',
    division: 'Rangpur',
    aliases: ['nilphamari', 'নীলফামারী'],
    thanas: [
      t('Nilphamari Sadar', 'নীলফামারী সদর', ['nilphamari sadar', 'নীলফামারী সদর']),
      t('Dimla', 'ডিমলা', ['dimla', 'ডিমলা']),
      t('Domar', 'ডোমার', ['domar', 'ডোমার']),
      t('Jaldhaka', 'জলঢাকা', ['jaldhaka', 'জলঢাকা']),
      t('Kishoreganj', 'কিশোরগঞ্জ', ['kishoreganj', 'কিশোরগঞ্জ']),
      t('Saidpur', 'সৈয়দপুর', ['saidpur', 'syedpur', 'সৈয়দপুর']),
    ],
  },
  {
    name: 'Panchagarh',
    bn: 'পঞ্চগড়',
    division: 'Rangpur',
    aliases: ['panchagarh', 'পঞ্চগড়'],
    thanas: [
      t('Panchagarh Sadar', 'পঞ্চগড় সদর', ['panchagarh sadar', 'পঞ্চগড় সদর']),
      t('Atwari', 'আটোয়ারী', ['atwari', 'আটোয়ারী']),
      t('Boda', 'বোদা', ['boda', 'বোদা']),
      t('Debiganj', 'দেবীগঞ্জ', ['debiganj', 'দেবীগঞ্জ']),
      t('Tetulia', 'তেঁতুলিয়া', ['tetulia', 'তেঁতুলিয়া']),
    ],
  },
  {
    name: 'Thakurgaon',
    bn: 'ঠাকুরগাঁও',
    division: 'Rangpur',
    aliases: ['thakurgaon', 'ঠাকুরগাঁও'],
    thanas: [
      t('Thakurgaon Sadar', 'ঠাকুরগাঁও সদর', ['thakurgaon sadar', 'ঠাকুরগাঁও সদর']),
      t('Baliadangi', 'বালিয়াডাঙ্গী', ['baliadangi', 'বালিয়াডাঙ্গী']),
      t('Haripur', 'হরিপুর', ['haripur', 'হরিপুর']),
      t('Pirganj', 'পীরগঞ্জ', ['pirganj', 'পীরগঞ্জ']),
      t('Ranisankail', 'রাণীশংকৈল', ['ranisankail', 'রাণীশংকৈল']),
    ],
  },

  // ===================== MYMENSINGH DIVISION =====================
  {
    name: 'Mymensingh',
    bn: 'ময়মনসিংহ',
    division: 'Mymensingh',
    aliases: ['mymensingh', 'ময়মনসিংহ', 'ময়মনসিংহ'],
    thanas: [
      t('Mymensingh Sadar', 'ময়মনসিংহ সদর', ['mymensingh sadar', 'kotwali', 'ময়মনসিংহ সদর']),
      t('Bhaluka', 'ভালুকা', ['bhaluka', 'ভালুকা']),
      t('Dhobaura', 'ধোবাউড়া', ['dhobaura', 'ধোবাউড়া']),
      t('Fulbaria', 'ফুলবাড়িয়া', ['fulbaria', 'ফুলবাড়িয়া']),
      t('Gaffargaon', 'গফরগাঁও', ['gaffargaon', 'গফরগাঁও']),
      t('Gauripur', 'গৌরীপুর', ['gauripur', 'গৌরীপুর']),
      t('Haluaghat', 'হালুয়াঘাট', ['haluaghat', 'হালুয়াঘাট']),
      t('Ishwarganj', 'ঈশ্বরগঞ্জ', ['ishwarganj', 'ঈশ্বরগঞ্জ']),
      t('Muktagachha', 'মুক্তাগাছা', ['muktagachha', 'মুক্তাগাছা']),
      t('Nandail', 'নান্দাইল', ['nandail', 'নান্দাইল']),
      t('Phulpur', 'ফুলপুর', ['phulpur', 'ফুলপুর']),
      t('Trishal', 'ত্রিশাল', ['trishal', 'ত্রিশাল']),
      t('Tara Khanda', 'তারাকান্দা', ['tara khanda', 'tarakanda', 'তারাকান্দা']),
    ],
  },
  {
    name: 'Jamalpur',
    bn: 'জামালপুর',
    division: 'Mymensingh',
    aliases: ['jamalpur', 'জামালপুর'],
    thanas: [
      t('Jamalpur Sadar', 'জামালপুর সদর', ['jamalpur sadar', 'জামালপুর সদর']),
      t('Baksiganj', 'বকশীগঞ্জ', ['baksiganj', 'বকশীগঞ্জ']),
      t('Dewanganj', 'দেওয়ানগঞ্জ', ['dewanganj', 'দেওয়ানগঞ্জ']),
      t('Islampur', 'ইসলামপুর', ['islampur', 'ইসলামপুর']),
      t('Madarganj', 'মাদারগঞ্জ', ['madarganj', 'মাদারগঞ্জ']),
      t('Melandaha', 'মেলান্দহ', ['melandaha', 'মেলান্দহ']),
      t('Sarishabari', 'সরিষাবাড়ী', ['sarishabari', 'সরিষাবাড়ী']),
    ],
  },
  {
    name: 'Netrokona',
    bn: 'নেত্রকোণা',
    division: 'Mymensingh',
    aliases: ['netrokona', 'netrakona', 'নেত্রকোণা', 'নেত্রকোনা'],
    thanas: [
      t('Netrokona Sadar', 'নেত্রকোণা সদর', ['netrokona sadar', 'নেত্রকোণা সদর']),
      t('Atpara', 'আটপাড়া', ['atpara', 'আটপাড়া']),
      t('Barhatta', 'বারহাট্টা', ['barhatta', 'বারহাট্টা']),
      t('Durgapur', 'দুর্গাপুর', ['durgapur', 'দুর্গাপুর']),
      t('Kalmakanda', 'কলমাকান্দা', ['kalmakanda', 'কলমাকান্দা']),
      t('Kendua', 'কেন্দুয়া', ['kendua', 'কেন্দুয়া']),
      t('Khaliajuri', 'খালিয়াজুরী', ['khaliajuri', 'খালিয়াজুরী']),
      t('Madan', 'মদন', ['madan', 'মদন']),
      t('Mohanganj', 'মোহনগঞ্জ', ['mohanganj', 'মোহনগঞ্জ']),
      t('Purbadhala', 'পূর্বধলা', ['purbadhala', 'পূর্বধলা']),
    ],
  },
  {
    name: 'Sherpur',
    bn: 'শেরপুর',
    division: 'Mymensingh',
    aliases: ['sherpur', 'শেরপুর'],
    thanas: [
      t('Sherpur Sadar', 'শেরপুর সদর', ['sherpur sadar', 'শেরপুর সদর']),
      t('Jhenaigati', 'ঝিনাইগাতী', ['jhenaigati', 'ঝিনাইগাতী']),
      t('Nakla', 'নকলা', ['nakla', 'নকলা']),
      t('Nalitabari', 'নালিতাবাড়ী', ['nalitabari', 'নালিতাবাড়ী']),
      t('Sreebardi', 'শ্রীবরদী', ['sreebardi', 'শ্রীবরদী']),
    ],
  },
];

function normalizeGeoToken(str: string): string {
  return String(str || '')
    .toLowerCase()
    .replace(/[০-৯]/g, (d) => '0123456789'['০১২৩৪৫৬৭৮৯'.indexOf(d)] || d)
    .replace(/['’`.,;:()\-_/\\|]+/g, ' ')
    .replace(/\b(?:zila|zilla|jila|district|thana|upazila|upozila|ps|po|post\s*office|road|rd|house|holding|block|sector|flat|floor|bangladesh|bd)\b/gi, ' ')
    .replace(/(?:জেলা|থানা|উপজেলা|পৌরসভা|ইউনিয়ন|গ্রাম|বাড়ি|রোড|সেক্টর|ব্লক|ফ্ল্যাট|বাংলাদেশ)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

function isTokenMatch(haystackNorm: string, words: string[], candidateRaw: string): boolean {
  const cand = normalizeGeoToken(candidateRaw);
  if (!cand || cand.length < 2) return false;
  if (haystackNorm.includes(cand)) {
    // For short English terms (<=4 chars like 'lama', 'boda', 'ruma', 'tala'), require word boundary
    if (/^[a-z0-9 ]+$/.test(cand) && cand.length <= 4) {
      const regex = new RegExp(`(?:^|\\s)${cand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|\\s)`, 'i');
      if (regex.test(haystackNorm)) return true;
    } else {
      return true;
    }
  }

  // Fuzzy match for single-word tokens >= 5 chars (handles STT voice spelling quirks like nangolkot / নঙ্গলকোট)
  if (!cand.includes(' ') && cand.length >= 5) {
    const maxDist = cand.length >= 8 ? 2 : 1;
    for (const w of words) {
      if (w.length < 4 || Math.abs(w.length - cand.length) > maxDist) continue;
      if (levenshteinDistance(w, cand) <= maxDist) return true;
    }
  }
  return false;
}

function findMatchingDistricts(text: string): BdDistrictEntry[] {
  const norm = normalizeGeoToken(text);
  if (!norm) return [];
  const words = norm.split(' ').filter(Boolean);
  const matched: BdDistrictEntry[] = [];

  for (const dist of BANGLADESH_GEO_DATA) {
    const terms = [dist.name, dist.bn, ...(dist.aliases || [])];
    if (terms.some((term) => isTokenMatch(norm, words, term))) {
      matched.push(dist);
    }
  }
  return matched;
}

function findMatchingThanasInDistrict(text: string, dist: BdDistrictEntry): BdThanaEntry[] {
  const norm = normalizeGeoToken(text);
  if (!norm) return [];
  const words = norm.split(' ').filter(Boolean);
  const matched: BdThanaEntry[] = [];

  for (const thana of dist.thanas) {
    const terms = [thana.name, thana.bn, ...(thana.aliases || [])];
    if (terms.some((term) => isTokenMatch(norm, words, term))) {
      matched.push(thana);
    }
  }

  // Also allow generic "Sadar / সদর / Town / শহর" when the district itself was verified
  if (matched.length === 0 && /\b(?:sadar|town|city)\b|সদর|শহর|টাউন/i.test(text)) {
    const sadarThana = dist.thanas.find(
      (th) => th.name.toLowerCase().includes('sadar') || th.bn.includes('সদর')
    );
    if (sadarThana) matched.push(sadarThana);
  }

  return matched;
}

function findAllDistrictThanaPairs(text: string): Array<{ district: BdDistrictEntry; thana: BdThanaEntry }> {
  const norm = normalizeGeoToken(text);
  if (!norm) return [];
  const words = norm.split(' ').filter(Boolean);
  const results: Array<{ district: BdDistrictEntry; thana: BdThanaEntry }> = [];

  for (const dist of BANGLADESH_GEO_DATA) {
    for (const thana of dist.thanas) {
      const terms = [thana.name, thana.bn, ...(thana.aliases || [])];
      if (terms.some((term) => isTokenMatch(norm, words, term))) {
        results.push({ district: dist, thana });
      }
    }
  }
  return results;
}

function isFakeOrGarbageAddress(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (trimmed.length < 3) return true;
  if (/^(?:test|testing|fake|dummy|sample|asdf|qwer|zxcv|abcd|xyz|none|null|n\/a|na|unknown|mars|moon|london|new york|america|usa|india|delhi|kolkata|pakistan|dubai|টেস্ট|ভুয়া|মিথ্যা|জানি না)$/i.test(trimmed)) {
    return true;
  }
  if (/^\d+$/.test(trimmed.replace(/\s+/g, ''))) return true;
  if (/^(.)\1{3,}$/i.test(trimmed.replace(/\s+/g, ''))) return true;
  if (/\b(?:test\s*address|fake\s*address|asdf+|qwer+|mars|planet|jupiter)\b/i.test(trimmed)) {
    return true;
  }
  return false;
}

/**
 * Verifies whether a customer's address resolves to a valid Bangladesh District (Zila) and Thana/Upazila.
 * Detailed house/road/village names are NOT required to match any geo database.
 */
export function verifyBdDistrictAndThana(
  address: string,
  statedDistrict?: string,
  statedThana?: string
): BdGeoVerificationResult {
  const rawAddress = String(address || '').trim();
  const combinedText = [statedThana, statedDistrict, rawAddress].filter(Boolean).join(' , ');

  if (!combinedText || combinedText.length < 3) {
    return {
      isValid: false,
      isFakeOrInvalid: true,
      reasonCode: 'missing_location',
      detectedDistrict: null,
      detectedDistrictBn: null,
      detectedThana: null,
      detectedThanaBn: null,
      isInsideDhakaMetro: false,
      normalizedLocationLabel: null,
      messageBangla:
        'ডেলিভারি ঠিকানা অসম্পূর্ণ। অনুগ্রহ করে কাস্টমারের জেলা এবং থানার (বা উপজেলার) নাম জিজ্ঞেস করে কনফার্ম করুন।',
    };
  }

  if (isFakeOrGarbageAddress(rawAddress) || (statedDistrict && isFakeOrGarbageAddress(statedDistrict))) {
    return {
      isValid: false,
      isFakeOrInvalid: true,
      reasonCode: 'fake_or_garbage',
      detectedDistrict: null,
      detectedDistrictBn: null,
      detectedThana: null,
      detectedThanaBn: null,
      isInsideDhakaMetro: false,
      normalizedLocationLabel: null,
      messageBangla:
        'এই ঠিকানাটি সঠিক বাংলাদেশের ঠিকানা মনে হচ্ছে না (ভুয়া বা অস্পষ্ট)। দয়া করে কাস্টমারের কাছ থেকে সঠিক জেলা ও থানার নাম স্পষ্টভাবে জেনে নিন।',
    };
  }

  // 1. Identify stated / detected district(s)
  const explicitDistMatches = statedDistrict ? findMatchingDistricts(statedDistrict) : [];
  const addressDistMatches = findMatchingDistricts(rawAddress);
  const allMatchedDistricts =
    explicitDistMatches.length > 0 ? explicitDistMatches : addressDistMatches;

  // Notice: some thana names are identical to another district name (e.g., Sherpur in Bogura vs Sherpur district, Faridpur in Pabna, Kishoreganj in Nilphamari, Nawabganj in Dhaka)
  const thanaSearchText = [statedThana, rawAddress].filter(Boolean).join(' ');

  if (allMatchedDistricts.length > 0) {
    // Check each candidate district to see if any thana in that district matches
    for (const dist of allMatchedDistricts) {
      const thanasInDist = findMatchingThanasInDistrict(thanaSearchText, dist);
      if (thanasInDist.length > 0) {
        const chosenThana = thanasInDist[0];
        // Also check if an explicitly stated thana belongs ONLY to a different district (mismatch check)
        if (statedThana && statedThana.trim()) {
          const explicitThanaInDist = findMatchingThanasInDistrict(statedThana, dist);
          if (explicitThanaInDist.length === 0) {
            const elsewhere = findAllDistrictThanaPairs(statedThana);
            if (elsewhere.length > 0) {
              return {
                isValid: false,
                isFakeOrInvalid: false,
                reasonCode: 'district_thana_mismatch',
                detectedDistrict: dist.name,
                detectedDistrictBn: dist.bn,
                detectedThana: elsewhere[0].thana.name,
                detectedThanaBn: elsewhere[0].thana.bn,
                isInsideDhakaMetro: false,
                normalizedLocationLabel: null,
                messageBangla: `জেলা ও থানার অমিল পাওয়া গেছে: "${elsewhere[0].thana.bn}" থানা ${dist.bn} জেলায় নয় (এটি ${elsewhere[0].district.bn} জেলায়)। কাস্টমারের সাথে সঠিক জেলা ও থানা পুনরায় যাচাই করুন।`,
              };
            }
          }
        }

        const isInsideDhakaMetro = dist.name === 'Dhaka' && Boolean(chosenThana.isDhakaMetro);
        return {
          isValid: true,
          isFakeOrInvalid: false,
          reasonCode: 'verified',
          detectedDistrict: dist.name,
          detectedDistrictBn: dist.bn,
          detectedThana: chosenThana.name,
          detectedThanaBn: chosenThana.bn,
          isInsideDhakaMetro,
          normalizedLocationLabel: `${chosenThana.bn}, ${dist.bn} (${chosenThana.name}, ${dist.name})`,
          messageBangla: `ঠিকানা যাচাই সম্পন্ন: থানা ${chosenThana.bn}, জেলা ${dist.bn} (বাংলাদেশের বৈধ লোকেশন)।`,
        };
      }
    }

    // District matched, but no thana matched inside it. Did the user name a thana from ANOTHER district?
    const primaryDist = allMatchedDistricts[0];
    const elsewhereThanas = findAllDistrictThanaPairs(thanaSearchText).filter(
      (pair) => pair.district.name !== primaryDist.name && pair.thana.name.toLowerCase() !== primaryDist.name.toLowerCase()
    );
    if (elsewhereThanas.length > 0) {
      const other = elsewhereThanas[0];
      return {
        isValid: false,
        isFakeOrInvalid: false,
        reasonCode: 'district_thana_mismatch',
        detectedDistrict: primaryDist.name,
        detectedDistrictBn: primaryDist.bn,
        detectedThana: other.thana.name,
        detectedThanaBn: other.thana.bn,
        isInsideDhakaMetro: false,
        normalizedLocationLabel: null,
        messageBangla: `জেলা ও থানার মধ্যে অমিল রয়েছে: "${other.thana.bn}" থানাটি ${primaryDist.bn} জেলায় নয়, এটি ${other.district.bn} জেলায় অবস্থিত। কাস্টমার কোন জেলা ও থানায় নিতে চাচ্ছেন তা আবার নিশ্চিত হয়ে নিন।`,
      };
    }

    return {
      isValid: false,
      isFakeOrInvalid: false,
      reasonCode: 'thana_not_found_in_district',
      detectedDistrict: primaryDist.name,
      detectedDistrictBn: primaryDist.bn,
      detectedThana: null,
      detectedThanaBn: null,
      isInsideDhakaMetro: false,
      normalizedLocationLabel: null,
      messageBangla: `জেলা "${primaryDist.bn}" পাওয়া গেছে, কিন্তু এই জেলার সঠিক থানা বা উপজেলার নাম বোঝা যায়নি। অনুগ্রহ করে কাস্টমারকে জিজ্ঞেস করে ${primaryDist.bn} জেলার কোন থানা বা উপজেলা তা নিশ্চিত করে নিন।`,
    };
  }

  // 2. No district explicitly matched — check if a unique Thana/Upazila clearly identifies its District!
  const allPairs = findAllDistrictThanaPairs(thanaSearchText);
  if (allPairs.length > 0) {
    const uniqueDistrictNames = Array.from(new Set(allPairs.map((p) => p.district.name)));
    if (uniqueDistrictNames.length === 1) {
      const matched = allPairs[0];
      const isInsideDhakaMetro =
        matched.district.name === 'Dhaka' && Boolean(matched.thana.isDhakaMetro);
      return {
        isValid: true,
        isFakeOrInvalid: false,
        reasonCode: 'verified',
        detectedDistrict: matched.district.name,
        detectedDistrictBn: matched.district.bn,
        detectedThana: matched.thana.name,
        detectedThanaBn: matched.thana.bn,
        isInsideDhakaMetro,
        normalizedLocationLabel: `${matched.thana.bn}, ${matched.district.bn} (${matched.thana.name}, ${matched.district.name})`,
        messageBangla: `ঠিকানা যাচাই সম্পন্ন: থানা ${matched.thana.bn}, জেলা ${matched.district.bn} (বাংলাদেশের বৈধ লোকেশন)।`,
      };
    }

    // Ambiguous thana (e.g., Mirpur -> Dhaka vs Kushtia; Kaliganj -> Gazipur vs Jhenaidah vs Lalmonirhat vs Satkhira)
    // Prefer Dhaka Metro if Dhaka-style address cues exist (sector, block, section, road no, 10/11/12/14, shewrapara, etc.)
    const dhakaPair = allPairs.find((p) => p.district.name === 'Dhaka' && p.thana.isDhakaMetro);
    if (
      dhakaPair &&
      /(?:sector|block|road|avenue|section|সেক্টর|ব্লক|রোড|সেকশন|মিরপুর\s*(?:১|২|৬|১০|১১|১২|১৪|1|2|6|10|11|12|14)|দোয়েল|শেওড়াপাড়া|কাজিপাড়া|পল্লবী)/i.test(
        rawAddress
      )
    ) {
      return {
        isValid: true,
        isFakeOrInvalid: false,
        reasonCode: 'verified',
        detectedDistrict: 'Dhaka',
        detectedDistrictBn: 'ঢাকা',
        detectedThana: dhakaPair.thana.name,
        detectedThanaBn: dhakaPair.thana.bn,
        isInsideDhakaMetro: true,
        normalizedLocationLabel: `${dhakaPair.thana.bn}, ঢাকা (${dhakaPair.thana.name}, Dhaka)`,
        messageBangla: `ঠিকানা যাচাই সম্পন্ন: থানা ${dhakaPair.thana.bn}, জেলা ঢাকা।`,
      };
    }

    const distOptionsBn = Array.from(new Set(allPairs.map((p) => p.district.bn))).join(' নাকি ');
    return {
      isValid: false,
      isFakeOrInvalid: false,
      reasonCode: 'ambiguous_thana_needs_district',
      detectedDistrict: null,
      detectedDistrictBn: null,
      detectedThana: allPairs[0].thana.name,
      detectedThanaBn: allPairs[0].thana.bn,
      isInsideDhakaMetro: false,
      normalizedLocationLabel: null,
      messageBangla: `"${allPairs[0].thana.bn}" নামের থানা একাধিক জেলায় রয়েছে (${distOptionsBn})। দয়া করে কাস্টমারকে জিজ্ঞেস করে সঠিক জেলা নিশ্চিত করুন।`,
    };
  }

  return {
    isValid: false,
    isFakeOrInvalid: true,
    reasonCode: 'district_not_found',
    detectedDistrict: null,
    detectedDistrictBn: null,
    detectedThana: null,
    detectedThanaBn: null,
    isInsideDhakaMetro: false,
    normalizedLocationLabel: null,
    messageBangla:
      'কাস্টমারের কথায় বাংলাদেশের কোনো বৈধ জেলা ও থানার নাম স্পষ্টভাবে পাওয়া যায়নি। দয়া করে কাস্টমারকে বিনয়ের সাথে জেলা এবং থানার নামটি আবার পরিষ্কার করে বলতে বলুন।',
  };
}

function normalizePhoneDigitsLocal(raw: string): string | null {
  const digits = String(raw || '')
    .replace(/[০-৯]/g, (d) => '0123456789'['০১২৩৪৫৬৭৮৯'.indexOf(d)] || d)
    .replace(/\D/g, '');
  if (digits.length === 11 && /^01[3-9]\d{8}$/.test(digits)) return digits;
  if (digits.length === 13 && digits.startsWith('8801')) {
    const local = '0' + digits.slice(3);
    if (/^01[3-9]\d{8}$/.test(local)) return local;
  }
  return null;
}

export function isSuspiciousBdPhone(rawPhone: string): { suspicious: boolean; reason?: string; normalized: string | null } {
  const phone = normalizePhoneDigitsLocal(rawPhone);
  if (!phone) {
    return { suspicious: true, reason: 'অবৈধ বাংলাদেশি মোবাইল নম্বর (১১ ডিজিটের সঠিক 01X নম্বর নয়)', normalized: null };
  }
  const tail8 = phone.slice(3);
  if (/^(\d)\1{7}$/.test(tail8)) {
    return { suspicious: true, reason: `সন্দেহজনক ভুয়া নম্বর (${phone} — একই ডিজিট বারবার)`, normalized: phone };
  }
  if (/^(?:01234567|12345678|23456789|87654321|98765432)$/.test(tail8)) {
    return { suspicious: true, reason: `সন্দেহজনক সিরিয়াল নম্বর (${phone})`, normalized: phone };
  }
  if (/^(\d\d)\1{3}$/.test(tail8) && tail8[0] === tail8[1]) {
    return { suspicious: true, reason: `সন্দেহজনক প্যাটার্ন নম্বর (${phone})`, normalized: phone };
  }
  return { suspicious: false, normalized: phone };
}

export function isSuspiciousCustomerName(rawName: string): { suspicious: boolean; reason?: string } {
  const clean = String(rawName || '').trim();
  if (clean.length < 2) {
    return { suspicious: true, reason: 'গ্রাহকের নাম অসম্পূর্ণ বা খুব ছোট' };
  }
  if (/^\d+$/.test(clean.replace(/\s+/g, ''))) {
    return { suspicious: true, reason: 'গ্রাহকের নামে শুধু সংখ্যা দেওয়া হয়েছে' };
  }
  if (/^(?:test|testing|fake|dummy|asdf|qwer|zxcv|xyz|demo|aaa+|bbb+|xxx+|unknown|null|none|n\/a|na|customer|website visitor|সম্মানিত ক্রেতা)$/i.test(clean)) {
    return { suspicious: true, reason: `সন্দেহজনক বা অস্পষ্ট গ্রাহকের নাম ("${clean}")` };
  }
  if (/^(.)\1{3,}$/i.test(clean.replace(/\s+/g, ''))) {
    return { suspicious: true, reason: `সন্দেহজনক পুনরাবৃত্ত নাম ("${clean}")` };
  }
  return { suspicious: false };
}

/**
 * Admin Panel AI Verification: Inspects incoming order address (Bangladesh Zila & Thana),
 * customer name, phone number, COD amount, and duplicates.
 * NEVER triggers Steadfast booking! Only recommends 'confirmed' or 'pending'.
 */
export function verifyOrderIntegrity(
  order: any,
  existingOrders?: Record<string, any>
): OrderIntegrityResult {
  const flags: string[] = [];

  // 1. Address (Bangladesh District & Thana) verification
  const geo = verifyBdDistrictAndThana(
    String(order?.customerAddress || ''),
    order?.district,
    order?.thana
  );
  if (!geo.isValid) {
    flags.push(`ঠিকানা যাচাই হয়নি: ${geo.messageBangla}`);
  }

  // 2. Phone number check
  const phoneCheck = isSuspiciousBdPhone(String(order?.customerPhone || ''));
  if (phoneCheck.suspicious && phoneCheck.reason) {
    flags.push(phoneCheck.reason);
  }

  // 3. Name check
  const nameCheck = isSuspiciousCustomerName(String(order?.customerName || ''));
  if (nameCheck.suspicious && nameCheck.reason) {
    flags.push(nameCheck.reason);
  }

  // 4. Product & amount sanity check
  const prod = String(order?.productName || '').trim();
  const total = Number(order?.totalAmount || order?.codAmount || 0);
  if (!prod || prod.length < 2) {
    flags.push('পণ্যের নাম অস্পষ্ট বা অনুপস্থিত');
  }
  if (!Number.isFinite(total) || total <= 0) {
    flags.push('অর্ডারের মোট মূল্য (COD) সঠিক নয়');
  }

  // 5. Duplicate check against other active orders within 15 mins
  if (existingOrders && phoneCheck.normalized) {
    const orderCreatedMs = order?.createdAt ? new Date(order.createdAt).getTime() : Date.now();
    const dup = Object.values(existingOrders).find((other: any) => {
      if (!other || other.id === order?.id) return false;
      if (other.status === 'cancelled') return false;
      const otherPhone = normalizePhoneDigitsLocal(String(other.customerPhone || ''));
      if (otherPhone !== phoneCheck.normalized) return false;
      const otherProd = String(other.productName || '').toLowerCase();
      const thisProd = prod.toLowerCase();
      const sameProd =
        otherProd && thisProd && (otherProd.includes(thisProd) || thisProd.includes(otherProd));
      if (!sameProd) return false;
      const diffMs = Math.abs(orderCreatedMs - new Date(other.createdAt || 0).getTime());
      return diffMs < 15 * 60 * 1000;
    }) as any;

    if (dup) {
      flags.push(`সম্ভাব্য ডুপ্লিকেট অর্ডার (আগের অর্ডার #${dup.orderNumber})`);
    }
  }

  const verified = flags.length === 0;
  const riskLevel: 'clean' | 'suspicious' | 'invalid' = verified
    ? 'clean'
    : geo.isFakeOrInvalid || !phoneCheck.normalized
    ? 'invalid'
    : 'suspicious';

  const summaryBangla = verified
    ? `✅ অ্যাডমিন এআই ভেরিফিকেশন সম্পন্ন: ঠিকানা (${geo.normalizedLocationLabel}), নাম ও মোবাইল নম্বর সঠিক — স্ট্যাটাস Confirmed।`
    : `⚠️ যাচাই প্রয়োজন (Pending রাখা হয়েছে): ${flags.join(' | ')}`;

  return {
    verified,
    recommendedStatus: verified ? 'confirmed' : 'pending',
    riskLevel,
    flags,
    geo,
    summaryBangla,
  };
}
