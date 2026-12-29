export interface HeroSlide {
  id: string;
  title: string;
  subtitle: string;
  location: string;
  imageUrl: string;
}

export interface ProgramItem {
  code: string;
  title: string;
  summary: string;
  highlight: string;
  imageUrl: string;
}

export interface AboutPillar {
  title: string;
  description: string;
}

export interface SiteContent {
  siteTitle: string;
  motto: string;
  heroBreadcrumb: string;
  heroSlides: HeroSlide[];
  about: {
    kicker: string;
    title: string;
    description: string;
    vision: string;
    established: string;
    imageUrl: string;
    pillars: AboutPillar[];
  };
  whatWeDo: {
    kicker: string;
    title: string;
    subtitle: string;
    programs: ProgramItem[];
  };
  whereWeWork: {
    kicker: string;
    title: string;
    description: string;
    imageUrl: string;
    regions: string[];
  };
  contact: {
    kicker: string;
    title: string;
    description: string;
    address: string;
    phone: string;
    whatsapp: string;
    email: string;
    hours: string;
    bkashMerchant: string;
    bkashType?: string;
    bkashPaymentLink?: string;
    nagadMerchant: string;
    nagadType?: string;
    nagadPaymentLink?: string;
    rocketMerchant?: string;
    rocketType?: string;
    bankDetails?: string;
    bankName?: string;
    bankBranch?: string;
    bankAccountName?: string;
    bankAccountNumber?: string;
    bankRoutingNumber?: string;
    bankPaymentLink?: string;
    banglaQrMerchant?: string;
    banglaQrImageUrl?: string;
    banglaQrNote?: string;
    directPaymentLink?: string;
    paymentInstruction?: string;
  };
}

export const DEFAULT_SITE_CONTENT: SiteContent = {
  siteTitle: 'সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প',
  motto: 'নতুন দিনের স্বপ্ন, আপনার পাশে আমরা',
  heroBreadcrumb: 'সূর্যোদয় বাংলাদেশ  >  সামাজিক উন্নয়ন  >  বন্দর, নারায়ণগঞ্জ-১৪০০',
  heroSlides: [
    {
      id: 'slide-1',
      title: 'শীতলক্ষ্যা তীর ও বন্দর বাজারের ক্ষুদ্র ব্যবসায়ীদের নির্ভরযোগ্য পুঁজি',
      subtitle:
        'বন্দর, মদনগঞ্জ, নবীগঞ্জ ও সোনাকান্দার স্থানীয় ব্যবসায়ী, হকার ও শ্রমজীবী পরিবারগুলোর ব্যবসায়িক পুঁজি বাড়াতে সহজ শর্তে ও মানবিক তত্ত্বাবধানে ক্ষুদ্রঋণ সেবা।',
      location: 'বন্দর ও শীতলক্ষ্যা বাণিজ্য অঞ্চল',
      imageUrl: '/assets/aistudio/image_84d522ea.png',
    },
    {
      id: 'slide-2',
      title: 'মুদি দোকান ও স্থানীয় ক্ষুদ্র ব্যবসার চলতি মূলধন সহায়তা',
      subtitle:
        'পণ্য মজুত বৃদ্ধি ও দৈনন্দিন বেচাকেনা সচল রাখতে ৳১০,০০০ থেকে ৳১,০০,০০০+ পর্যন্ত স্বল্প সময়ের প্রক্রিয়াকরণে মাসিক ও সাপ্তাহিক কিস্তির ঋণ সুবিধা।',
      location: 'ক্ষুদ্র ব্যবসা ও দোকান মূলধন কর্মসূচি',
      imageUrl: 'illustration://shop-capital',
    },
    {
      id: 'slide-3',
      title: 'গ্রামীণ নারী উদ্যোক্তা ও কুটির শিল্পের বিকাশে সম্মানজনক পুঁজি',
      subtitle:
        'সেলাই, বুটিক, হস্তশিল্প ও গৃহভিত্তিক খাদ্য প্রক্রিয়াকরণে যুক্ত নারীদের স্বাবলম্বী করতে বিনা জামানতে বিশেষ অগ্রাধিকারমূলক ঋণ ও পরামর্শ।',
      location: 'নারী উদ্যোক্তা উন্নয়ন কর্মসূচি',
      imageUrl: 'illustration://women-enterprise',
    },
    {
      id: 'slide-4',
      title: 'সবুজ ধানক্ষেত, সবজি চাষ ও খামারিদের মৌসুমি কৃষি ঋণ',
      subtitle:
        'বীজ, সার, সেচ ও পোল্ট্রি-মৎস্য খামার পরিচালনায় ফসলের মৌসুমের সাথে সামঞ্জস্যপূর্ণ কিস্তি সুবিধা এবং মাঠ পর্যায়ে সরাসরি সেবা।',
      location: 'কৃষি ও প্রান্তিক খামার সহায়তা',
      imageUrl: 'illustration://agri-farm',
    },
    {
      id: 'slide-5',
      title: 'ডিজিটাল পাসবুক, অনলাইন কিস্তি ও তাৎক্ষণিক রসিদ ব্যবস্থা',
      subtitle:
        'নিজস্ব SMP আইডি বা নাম দিয়ে যেকোনো সময় কিস্তির হিসাব যাচাই করুন এবং বিকাশ, নগদ, রকেট বা বাংলা QR-এ ঘরে বসে কিস্তি পরিশোধ করুন।',
      location: 'শতভাগ স্বচ্ছ ডিজিটাল ক্ষুদ্রঋণ',
      imageUrl: 'illustration://digital-passbook',
    },
  ],
  about: {
    kicker: 'আমরা কারা',
    title: 'ঐক্যের পথে বন্ধুর সাথে — প্রান্তিক উদ্যোক্তা ও শ্রমজীবী পরিবারের অর্থনৈতিক মুক্তির বিশ্বস্ত সঙ্গী',
    description:
      'জানুয়ারি ২০২৫ সালে বন্দর, নারায়ণগঞ্জের পাঁচজন নিবেদিতপ্রাণ উদ্যোক্তার সম্মিলিত উদ্যোগ ও নিজস্ব পুঁজি নিয়ে সূর্যোদয় ক্ষুদ্রঋণ প্রকল্পের যাত্রা শুরু হয়। প্রচলিত ব্যাংকিংয়ের দীর্ঘসূত্রতা, জটিল কাগজপত্র ও মধ্যস্বত্বভোগীদের দৌরাত্ম্য এড়িয়ে প্রকৃত ক্ষুদ্র ব্যবসায়ী, দোকানদার, নারী উদ্যোক্তা ও কৃষকদের হাতে স্বচ্ছ ও সহজ শর্তে ব্যবসায়িক মূলধন পৌঁছে দেওয়াই আমাদের মূল লক্ষ্য।',
    vision:
      'একটি আত্মনির্ভরশীল ও দারিদ্র্যমুক্ত স্থানীয় সমাজ গড়ে তোলা—যেখানে প্রতিটি পরিশ্রমী মানুষ ন্যায্য মূলধন, স্বচ্ছ ডিজিটাল হিসাব এবং মানবিক তত্ত্বাবধানের মাধ্যমে নিজের পরিবার ও ব্যবসার টেকসই উন্নতি ঘটাতে পারবেন।',
    established: 'জানুয়ারি ২০২৫',
    imageUrl: 'illustration://about-unity',
    pillars: [
      {
        title: 'শতভাগ স্বচ্ছ ডিজিটাল পাসবুক',
        description:
          'প্রতিটি ঋণ, কিস্তি জমা, অবশিষ্ট বকেয়া এবং পরবর্তী কিস্তির তারিখ অনলাইনে সংরক্ষিত থাকে। সদস্য যেকোনো সময় নিজের SMP আইডি বা নাম দিয়ে হিসাব যাচাই ও রসিদ প্রিন্ট করতে পারেন।',
      },
      {
        title: '২৪–৪৮ ঘণ্টায় দ্রুত যাচাই ও অনুমোদন',
        description:
          'কঠিন জামানত বা অপ্রয়োজনীয় বিলম্ব ছাড়াই কেবল জাতীয় পরিচয়পত্র (NID), সচল মোবাইল নম্বর এবং স্থানীয় পরিচিত নমিনির ভিত্তিতে সরেজমিন যাচাই শেষে দ্রুত মূলধন হস্তান্তর করা হয়।',
      },
      {
        title: 'মানবিক কিস্তি ও মাঠ পর্যায়ে পরামর্শ',
        description:
          'আমরা কেবল ঋণ দিয়েই দায়িত্ব শেষ করি না; ব্যবসার প্রবৃদ্ধি, মৌসুমি চ্যালেঞ্জ ও নিয়মিত সঞ্চয় গড়ে তুলতে আমাদের মাঠ কর্মকর্তারা নিয়মিত যোগাযোগ ও দিকনির্দেশনা প্রদান করেন।',
      },
    ],
  },
  whatWeDo: {
    kicker: 'আমরা যা করি',
    title: 'ক্ষুদ্র ব্যবসা, নারী উদ্যোক্তা ও কৃষি খাতের সমন্বিত ঋণ কর্মসূচি',
    subtitle:
      'শ্রমজীবী মানুষের বাস্তব প্রয়োজন অনুযায়ী সাজানো আমাদের চারটি প্রধান আর্থিক সেবা—স্বচ্ছ শর্ত, নমনীয় কিস্তি ও ডিজিটাল হিসাবের নিশ্চয়তাসহ',
    programs: [
      {
        code: '01',
        title: 'ক্ষুদ্র ব্যবসা ও মুদি দোকান মূলধন ঋণ',
        summary:
          'মুদি ও মনিহারি দোকান, কাঁচাবাজার, চায়ের দোকান, তৈরি পোশাক, ইলেকট্রনিক্স মেরামত ও ক্ষুদ্র পরিবহন (ভ্যান/ইজিবাইক) ব্যবসায়ীদের মালামাল মজুত ও চলতি পুঁজি বাড়াতে ৬ থেকে ১২ মাসের সহজ মাসিক কিস্তির ঋণ।',
        highlight: '৳১০,০০০ থেকে ৳১,০০,০০০+ · দ্রুত অনুমোদন',
        imageUrl: 'illustration://shop-capital',
      },
      {
        code: '02',
        title: 'নারী উদ্যোক্তা ও কুটির শিল্প উন্নয়ন ঋণ',
        summary:
          'দর্জি ও সেলাই কাজ, বুটিক ও এমব্রয়ডারি, নকশিকাঁথা, গৃহভিত্তিক খাবার তৈরি এবং ক্ষুদ্র পারিবারিক ব্যবসার মাধ্যমে নারীদের স্বনির্ভর করতে বিশেষ অগ্রাধিকারমূলক ও সহজ শর্তের ঋণ সহায়তা।',
        highlight: 'বিনা জামানতে স্বনির্ভর নারী তহবিল',
        imageUrl: 'illustration://women-enterprise',
      },
      {
        code: '03',
        title: 'কৃষি, মৌসুমি সবজি চাষ ও খামার ঋণ',
        summary:
          'ধান ও মৌসুমি সবজি চাষি, পোল্ট্রি ও হাঁস-মুরগি খামারি, ডেইরি ও মৎস্য চাষিদের উন্নত বীজ, সার, সেচ ও গো-খাদ্য ক্রয়ের জন্য ফসল-উপযোগী নমনীয় কিস্তি সুবিধা।',
        highlight: 'মৌসুমি ফসল ও খামার মূলধন',
        imageUrl: 'illustration://agri-farm',
      },
      {
        code: '04',
        title: 'ডিজিটাল কিস্তি, অনলাইন পেমেন্ট ও A4 রসিদ',
        summary:
          'অফিসে আসার ঝামেলা ছাড়াই বিকাশ, নগদ, রকেট, ব্যাংক বা বাংলা QR-এর মাধ্যমে কিস্তি পরিশোধ করুন; অ্যাডমিন যাচাইয়ের সাথে সাথে ডিজিটাল পাসবুক আপডেট ও A4 প্রিন্টযোগ্য রসিদ পান।',
        highlight: '২৪/৭ অনলাইন যাচাই · SMP ডিজিটাল পাসবুক',
        imageUrl: 'illustration://digital-passbook',
      },
    ],
  },
  whereWeWork: {
    kicker: 'আমরা যেখানে কাজ করি',
    title: 'বন্দর, শীতলক্ষ্যা তীর ও নারায়ণগঞ্জের প্রান্তিক জনপদে আমাদের বিস্তৃত কার্যক্রম',
    description:
      'নারায়ণগঞ্জ জেলার বন্দর উপজেলার প্রধান বাজার, নদীর ঘাট, শিল্পাঞ্চল এবং আশপাশের গ্রামীণ জনপদে সূর্যোদয় ক্ষুদ্রঋণ প্রকল্পের মাঠ কর্মকর্তারা প্রতিদিন সরাসরি সেবা পৌঁছে দিচ্ছেন। প্রতিটি এলাকায় নির্ধারিত কিস্তি অপারেটরের মাধ্যমে সদস্যদের দ্রুততম যোগাযোগ ও সহায়তা নিশ্চিত করা হয়।',
    imageUrl: 'illustration://bandar-map',
    regions: [
      'বন্দর বাজার, র্যালি বাগান, মদনগঞ্জ ও নবীগঞ্জ অঞ্চল',
      'সোনাকান্দা, কলাগাছিয়া, চিতাশাল ও ফরাজীকান্দা এলাকা',
      'ধামগড়, মুছাপুর, মালিভিটা ও বন্দর শিল্পাঞ্চল',
      'শীতলক্ষ্যা নদীতীরবর্তী ঘাট, সবজি খামার ও গ্রামীণ হাট-বাজার',
    ],
  },
  contact: {
    kicker: 'যোগাযোগ ও শাখা অফিস',
    title: 'নতুন ঋণ আবেদন, কিস্তি তথ্য বা যেকোনো পরামর্শের জন্য যোগাযোগ করুন',
    description:
      'নতুন সদস্য নিবন্ধন, ঋণের শর্তাবলি জানা কিংবা চলমান কিস্তি সংক্রান্ত যেকোনো সহায়তার জন্য সরাসরি অফিস সময়ে আমাদের শাখায় আসুন অথবা নিচের ফর্মের মাধ্যমে বার্তা পাঠান।',
    address: 'বন্দর, নারায়ণগঞ্জ-১৪০০, বাংলাদেশ',
    phone: '01700-000000',
    whatsapp: '01700-000000',
    email: 'info@surjodoy.org',
    hours: 'শনিবার – বৃহস্পতিবার · সকাল ৯:০০ – বিকাল ৫:০০',
    bkashMerchant: '01700-000000',
    bkashType: 'মার্চেন্ট / সেন্ড মানি',
    bkashPaymentLink: '',
    nagadMerchant: '01700-000000',
    nagadType: 'মার্চেন্ট / সেন্ড মানি',
    nagadPaymentLink: '',
    rocketMerchant: '01700-000000-5',
    rocketType: 'পার্সোনাল / মার্চেন্ট',
    bankDetails: 'সোনালী ব্যাংক · বন্দর শাখা · হিসাব: 4401201029384',
    bankName: 'সোনালী ব্যাংক',
    bankBranch: 'বন্দর শাখা',
    bankAccountName: 'সূর্যোদয় ক্ষুদ্রঋণ প্রকল্প',
    bankAccountNumber: '4401201029384',
    bankRoutingNumber: '',
    bankPaymentLink: '',
    banglaQrMerchant: 'SURJODOY-BD-1400',
    banglaQrImageUrl: '',
    banglaQrNote: '',
    directPaymentLink: '',
    paymentInstruction: '',
  },
};
