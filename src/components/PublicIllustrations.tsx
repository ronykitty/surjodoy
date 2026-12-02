import { toBanglaDigits } from '../lib/bijoy';

export type IllustrationVariant =
  | 'river-commerce'
  | 'shop-capital'
  | 'women-enterprise'
  | 'agri-farm'
  | 'digital-passbook'
  | 'about-unity'
  | 'bandar-map';

const LEGACY_AI_IMAGE_MAP: Record<string, IllustrationVariant> = {
  '/src/assets/images/narayanganj_river_trade_bd_1796114950286.jpg': 'river-commerce',
  '/src/assets/images/shopkeeper_microfinance_bd_1796114949699.jpg': 'shop-capital',
  '/src/assets/images/hero_rural_entrepreneurs_1795848879747.jpg': 'women-enterprise',
  '/src/assets/images/hero_village_market_farmer_1795848880157.jpg': 'agri-farm',
  '/src/assets/images/hero_river_sunrise_1795848878983.jpg': 'digital-passbook',
  '/src/assets/images/hero_paddy_field_1795848879257.jpg': 'bandar-map',
};

export function resolveIllustrationVariant(
  imageUrl?: string,
  fallback: IllustrationVariant = 'river-commerce'
): IllustrationVariant | null {
  const raw = (imageUrl || '').trim();
  if (!raw) return fallback;
  if (raw.startsWith('illustration://')) {
    const key = raw.slice('illustration://'.length) as IllustrationVariant;
    return key || fallback;
  }
  if (LEGACY_AI_IMAGE_MAP[raw]) {
    return LEGACY_AI_IMAGE_MAP[raw];
  }
  return null;
}

interface EditorialGraphicProps {
  variant: IllustrationVariant;
  mode?: 'hero' | 'card';
  className?: string;
}

export function EditorialGraphic({ variant, mode = 'card', className = '' }: EditorialGraphicProps) {
  const isHero = mode === 'hero';

  return (
    <div
      className={`relative w-full h-full overflow-hidden select-none ${
        isHero
          ? 'bg-gradient-to-br from-[#073B23] via-[#0B5D38] to-[#0E6D43]'
          : 'bg-gradient-to-br from-emerald-50 via-white to-amber-50/70'
      } ${className}`}
      aria-hidden="true"
    >
      {/* Subtle architectural grid backdrop */}
      <svg className="absolute inset-0 w-full h-full opacity-[0.07]" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id={`grid-${variant}-${mode}`} width="32" height="32" patternUnits="userSpaceOnUse">
            <path
              d="M 32 0 L 0 0 0 32"
              fill="none"
              stroke={isHero ? '#FFFFFF' : '#0B5D38'}
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#grid-${variant}-${mode})`} />
      </svg>

      {variant === 'river-commerce' && <RiverCommerceArtwork isHero={isHero} />}
      {variant === 'shop-capital' && <ShopCapitalArtwork isHero={isHero} />}
      {variant === 'women-enterprise' && <WomenEnterpriseArtwork isHero={isHero} />}
      {variant === 'agri-farm' && <AgriFarmArtwork isHero={isHero} />}
      {variant === 'digital-passbook' && <DigitalPassbookArtwork isHero={isHero} />}
      {variant === 'about-unity' && <AboutUnityArtwork />}
      {variant === 'bandar-map' && <BandarMapArtwork />}
    </div>
  );
}

function RiverCommerceArtwork({ isHero }: { isHero: boolean }) {
  return (
    <svg
      viewBox="0 0 800 450"
      className={`w-full h-full object-cover ${isHero ? 'opacity-95' : ''}`}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="sunGlowRiver" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F58220" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#FBBF24" stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id="riverGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isHero ? '#0B5D38' : '#D1FAE5'} />
          <stop offset="100%" stopColor={isHero ? '#06321E' : '#A7F3D0'} />
        </linearGradient>
      </defs>

      {/* Sunburst Horizon */}
      <circle cx="590" cy="145" r="78" fill="url(#sunGlowRiver)" />
      <circle cx="590" cy="145" r="112" fill="none" stroke="#F58220" strokeOpacity="0.25" strokeWidth="1.5" />
      <circle cx="590" cy="145" r="145" fill="none" stroke="#F58220" strokeOpacity="0.12" strokeDasharray="6 6" />

      {/* Bandar Architectural Skyline Silhouette */}
      <g fill={isHero ? '#062E1B' : '#0B5D38'} fillOpacity={isHero ? '0.65' : '0.12'}>
        <rect x="370" y="190" width="46" height="90" rx="3" />
        <rect x="424" y="165" width="58" height="115" rx="3" />
        <polygon points="488,280 488,200 520,180 552,200 552,280" />
        <rect x="562" y="175" width="70" height="105" rx="3" />
        <rect x="642" y="205" width="52" height="75" rx="3" />
        <rect x="702" y="185" width="60" height="95" rx="3" />
      </g>

      {/* Shitalakshya River Band */}
      <path d="M0 280 Q220 258 420 280 T800 272 L800 450 L0 450 Z" fill="url(#riverGrad)" />
      <path d="M120 322 Q290 308 460 322 T780 315" fill="none" stroke="#F58220" strokeOpacity="0.35" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M60 364 Q260 348 510 364 T790 356" fill="none" stroke={isHero ? '#FFFFFF' : '#0B5D38'} strokeOpacity="0.18" strokeWidth="2" strokeLinecap="round" />

      {/* Traditional River Cargo Boat (Vector Geometric) */}
      <g transform="translate(470, 275)">
        <path d="M0 28 Q75 48 165 26 L148 44 Q75 58 18 44 Z" fill="#F58220" />
        <rect x="38" y="8" width="76" height="22" rx="4" fill={isHero ? '#FFFFFF' : '#0B5D38'} fillOpacity="0.92" />
        <line x1="58" y1="8" x2="58" y2="30" stroke="#F58220" strokeWidth="1.5" strokeOpacity="0.5" />
        <line x1="94" y1="8" x2="94" y2="30" stroke="#F58220" strokeWidth="1.5" strokeOpacity="0.5" />
      </g>

      {/* Growth Ledger Overlay Card (Right Anchor) */}
      <g transform={isHero ? 'translate(455, 62)' : 'translate(430, 52)'}>
        <rect x="0" y="0" width="290" height="146" rx="12" fill="#FFFFFF" fillOpacity={isHero ? '0.96' : '0.98'} stroke="#CBD5E1" strokeWidth="1" />
        <text x="18" y="28" fill="#0B5D38" fontSize="12" fontWeight="700">বন্দর ও শীতলক্ষ্যা পুঁজি প্রবাহ</text>
        <text x="18" y="48" fill="#64748B" fontSize="10.5">সহজ শর্ত · ২৪–৪৮ ঘণ্টায় অনুমোদন</text>
        <rect x="18" y="68" width="28" height="58" rx="4" fill="#D1FAE5" />
        <rect x="56" y="56" width="28" height="70" rx="4" fill="#A7F3D0" />
        <rect x="94" y="44" width="28" height="82" rx="4" fill="#0B5D38" />
        <rect x="132" y="34" width="28" height="92" rx="4" fill="#F58220" />
        <path d="M180 105 L212 82 L236 90 L268 58" fill="none" stroke="#0B5D38" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="268" cy="58" r="4.5" fill="#F58220" />
        <text x="180" y="124" fill="#0F172A" fontSize="11" fontWeight="700">৳১০,০০০ – ৳১,০০,০০০+</text>
      </g>
    </svg>
  );
}

function ShopCapitalArtwork({ isHero }: { isHero: boolean }) {
  return (
    <svg
      viewBox="0 0 800 450"
      className="w-full h-full object-cover"
      preserveAspectRatio="xMidYMid slice"
    >
      {/* Background Circles */}
      <circle cx="620" cy="180" r="170" fill={isHero ? '#FFFFFF' : '#0B5D38'} fillOpacity="0.06" />
      <circle cx="220" cy="360" r="140" fill="#F58220" fillOpacity="0.08" />

      {/* Storefront Architectural Vector */}
      <g transform="translate(430, 88)">
        <rect x="20" y="56" width="260" height="210" rx="10" fill="#FFFFFF" stroke={isHero ? '#A7F3D0' : '#CBD5E1'} strokeWidth="2" />
        {/* Shop Awning */}
        <path d="M8 56 L292 56 L304 92 L-4 92 Z" fill="#F58220" />
        <rect x="24" y="56" width="38" height="36" fill="#FFFFFF" fillOpacity="0.25" />
        <rect x="98" y="56" width="38" height="36" fill="#FFFFFF" fillOpacity="0.25" />
        <rect x="172" y="56" width="38" height="36" fill="#FFFFFF" fillOpacity="0.25" />
        <rect x="246" y="56" width="38" height="36" fill="#FFFFFF" fillOpacity="0.25" />

        {/* Shelves & Inventory Boxes */}
        <rect x="42" y="114" width="216" height="8" rx="4" fill="#E2E8F0" />
        <rect x="50" y="96" width="34" height="18" rx="3" fill="#0B5D38" />
        <rect x="92" y="96" width="28" height="18" rx="3" fill="#10B981" />
        <rect x="128" y="96" width="40" height="18" rx="3" fill="#F58220" />
        <rect x="176" y="96" width="32" height="18" rx="3" fill="#0B5D38" fillOpacity="0.7" />
        <rect x="216" y="96" width="32" height="18" rx="3" fill="#64748B" />

        {/* Counter & Digital POS Ledger */}
        <rect x="42" y="150" width="124" height="90" rx="8" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.5" />
        <text x="54" y="174" fill="#0B5D38" fontSize="11" fontWeight="700">চলতি মূলধন</text>
        <text x="54" y="198" fill="#0F172A" fontSize="16" fontWeight="800">৳৫০,০০০</text>
        <rect x="54" y="210" width="96" height="8" rx="4" fill="#E2E8F0" />
        <rect x="54" y="210" width="74" height="8" rx="4" fill="#0B5D38" />

        {/* Verified Growth Badge Card */}
        <rect x="180" y="150" width="84" height="90" rx="8" fill="#ECFDF5" stroke="#A7F3D0" strokeWidth="1.5" />
        <circle cx="222" cy="182" r="18" fill="#0B5D38" />
        <path d="M214 182 L220 188 L231 176" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <text x="222" y="220" textAnchor="middle" fill="#065F46" fontSize="10.5" fontWeight="700">৬–১২ কিস্তি</text>
      </g>

      {/* Secondary Context Card on Left when in Card mode */}
      {!isHero && (
        <g transform="translate(54, 118)">
          <rect x="0" y="0" width="290" height="190" rx="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <rect x="22" y="24" width="54" height="22" rx="6" fill="#0B5D38" />
          <text x="49" y="39" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700">দোকান পুঁজি</text>
          <text x="22" y="74" fill="#0F172A" fontSize="19" fontWeight="800">মুদি ও ক্ষুদ্র ব্যবসা</text>
          <text x="22" y="98" fill="#475569" fontSize="12">পণ্য মজুত ও দৈনন্দিন বেচাকেনায়</text>
          <text x="22" y="116" fill="#475569" fontSize="12">বিনা গোপন ফিতে সরাসরি সহায়তা</text>
          <line x1="22" y1="136" x2="268" y2="136" stroke="#E2E8F0" strokeWidth="1" />
          <text x="22" y="162" fill="#0B5D38" fontSize="13" fontWeight="700">সাপ্তাহিক বা মাসিক সহজ কিস্তি</text>
        </g>
      )}
    </svg>
  );
}

function WomenEnterpriseArtwork({ isHero }: { isHero: boolean }) {
  return (
    <svg viewBox="0 0 800 450" className="w-full h-full object-cover" preserveAspectRatio="xMidYMid slice">
      {/* Geometric Nakshi Pattern Diamonds */}
      <g stroke="#F58220" strokeOpacity={isHero ? '0.28' : '0.22'} fill="none" strokeWidth="1.5">
        <polygon points="620,60 675,115 620,170 565,115" />
        <polygon points="620,76 659,115 620,154 581,115" />
        <polygon points="710,150 755,195 710,240 665,195" />
        <polygon points="530,150 575,195 530,240 485,195" />
      </g>

      {/* Main Fintech Illustration Card */}
      <g transform={isHero ? 'translate(430, 84)' : 'translate(100, 76)'}>
        <rect x="0" y="0" width={isHero ? 320 : 600} height="296" rx="16" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
        {/* Embroidery & Craft Graphic Emblem */}
        <g transform="translate(36, 36)">
          <rect x="0" y="0" width="96" height="96" rx="14" fill="#FFF7ED" stroke="#FED7AA" strokeWidth="1.5" />
          <circle cx="48" cy="48" r="26" fill="none" stroke="#F58220" strokeWidth="2.5" strokeDasharray="5 4" />
          <polygon points="48,26 68,48 48,70 28,48" fill="#0B5D38" fillOpacity="0.16" stroke="#0B5D38" strokeWidth="2" />
          <circle cx="48" cy="48" r="7" fill="#F58220" />
        </g>

        <text x="152" y="64" fill="#0B5D38" fontSize="13" fontWeight="700">বিনা জামানতে অগ্রাধিকার</text>
        <text x="152" y="92" fill="#0F172A" fontSize="18" fontWeight="800">নারী উদ্যোক্তা ও কুটির শিল্প</text>
        <text x="152" y="116" fill="#64748B" fontSize="12">সেলাই, বুটিক, হস্তশিল্প ও গৃহভিত্তিক উদ্যোগ</text>

        {/* Bottom Progress & Self-Reliance Stats */}
        <rect x="36" y="164" width={isHero ? 248 : 528} height="96" rx="10" fill="#F8FAFC" stroke="#E2E8F0" />
        <text x="56" y="194" fill="#334155" fontSize="12" fontWeight="600">স্বনির্ভর নারী তহবিল · সহজ কিস্তি সুবিধা</text>
        <rect x="56" y="208" width={isHero ? 208 : 488} height="10" rx="5" fill="#E2E8F0" />
        <rect x="56" y="208" width={isHero ? 168 : 390} height="10" rx="5" fill="#0B5D38" />
        <text x="56" y="242" fill="#0B5D38" fontSize="12" fontWeight="700">নিয়মিত সঞ্চয় ও পারিবারিক আয় বৃদ্ধি</text>
      </g>
    </svg>
  );
}

function AgriFarmArtwork({ isHero }: { isHero: boolean }) {
  return (
    <svg viewBox="0 0 800 450" className="w-full h-full object-cover" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="agriHill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isHero ? '#10B981' : '#34D399'} stopOpacity="0.28" />
          <stop offset="100%" stopColor="#0B5D38" stopOpacity="0.45" />
        </linearGradient>
      </defs>

      {/* Rolling Terraced Green Fields */}
      <path d="M0 295 Q200 225 430 285 T800 260 L800 450 L0 450 Z" fill="url(#agriHill)" />
      <path d="M0 345 Q260 285 520 340 T800 320 L800 450 L0 450 Z" fill="#0B5D38" fillOpacity={isHero ? '0.5' : '0.18'} />

      {/* Golden Sun */}
      <circle cx="145" cy="115" r="46" fill="#F58220" fillOpacity="0.88" />
      <circle cx="145" cy="115" r="68" fill="none" stroke="#F58220" strokeOpacity="0.28" strokeWidth="1.5" />

      {/* Stylized Rice/Wheat Stalks */}
      <g stroke="#F58220" strokeWidth="2.5" strokeLinecap="round" fill="none">
        <path d="M120 340 Q125 250 148 190" />
        <path d="M148 190 L132 204 M148 198 L162 212 M143 218 L127 230 M141 232 L156 244" />
        <path d="M168 350 Q176 265 196 210" />
        <path d="M196 210 L182 224 M196 218 L210 232 M191 238 L177 250" />
      </g>

      {/* Seasonal Farm Capital Card */}
      <g transform={isHero ? 'translate(415, 76)' : 'translate(280, 68)'}>
        <rect x="0" y="0" width="335" height="225" rx="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
        <text x="24" y="34" fill="#0B5D38" fontSize="12" fontWeight="700">কৃষি ও প্রান্তিক খামার কর্মসূচি</text>
        <text x="24" y="60" fill="#0F172A" fontSize="18" fontWeight="800">মৌসুমি ফসল ও খামার মূলধন</text>

        <g transform="translate(24, 82)">
          <rect x="0" y="0" width="136" height="54" rx="8" fill="#ECFDF5" stroke="#A7F3D0" />
          <text x="12" y="22" fill="#065F46" fontSize="11">বীজ, সার ও সেচ</text>
          <text x="12" y="42" fill="#0B5D38" fontSize="13" fontWeight="700">সহজ ফসল কিস্তি</text>

          <rect x="150" y="0" width="136" height="54" rx="8" fill="#FFF7ED" stroke="#FED7AA" />
          <text x="162" y="22" fill="#9A3412" fontSize="11">পোল্ট্রি ও মৎস্য</text>
          <text x="162" y="42" fill="#C2410C" fontSize="13" fontWeight="700">খামার সম্প্রসারণ</text>
        </g>

        <text x="24" y="172" fill="#475569" fontSize="11.5">ফসল তোলার সময় অনুযায়ী নমনীয় কিস্তি সমন্বয়</text>
        <rect x="24" y="186" width="286" height="8" rx="4" fill="#E2E8F0" />
        <rect x="24" y="186" width="215" height="8" rx="4" fill="#0B5D38" />
      </g>
    </svg>
  );
}

function DigitalPassbookArtwork({ isHero }: { isHero: boolean }) {
  return (
    <svg viewBox="0 0 800 450" className="w-full h-full object-cover" preserveAspectRatio="xMidYMid slice">
      <circle cx="580" cy="210" r="190" fill={isHero ? '#FFFFFF' : '#0B5D38'} fillOpacity="0.06" />

      {/* Passbook Mockup Graphic */}
      <g transform={isHero ? 'translate(415, 58)' : 'translate(130, 52)'}>
        <rect x="0" y="0" width={isHero ? 330 : 540} height="330" rx="16" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
        {/* Header Bar */}
        <rect x="0" y="0" width={isHero ? 330 : 540} height="56" rx="16" fill="#0B5D38" />
        <rect x="0" y="38" width={isHero ? 330 : 540} height="18" fill="#0B5D38" />
        <text x="24" y="34" fill="#FFFFFF" fontSize="14" fontWeight="700">ডিজিটাল পাসবুক · SMP-01</text>

        {/* Payment Methods Row */}
        <g transform="translate(24, 76)">
          <rect x="0" y="0" width="76" height="32" rx="6" fill="#FDF2F8" stroke="#FBCFE8" />
          <text x="38" y="20" textAnchor="middle" fill="#BE185D" fontSize="11.5" fontWeight="700">bKash</text>
          <rect x="86" y="0" width="76" height="32" rx="6" fill="#FFF7ED" stroke="#FED7AA" />
          <text x="124" y="20" textAnchor="middle" fill="#C2410C" fontSize="11.5" fontWeight="700">Nagad</text>
          <rect x="172" y="0" width="96" height="32" rx="6" fill="#ECFDF5" stroke="#A7F3D0" />
          <text x="220" y="20" textAnchor="middle" fill="#065F46" fontSize="11.5" fontWeight="700">Bangla QR</text>
        </g>

        {/* Ledger Rows */}
        <g transform="translate(24, 132)" fontSize="12">
          <rect x="0" y="0" width={isHero ? 282 : 492} height="38" rx="6" fill="#F8FAFC" stroke="#E2E8F0" />
          <text x="14" y="24" fill="#334155" fontWeight="600">কিস্তি ০৮/১২ · পরিশোধিত</text>
          <text x={isHero ? 268 : 478} y="24" textAnchor="end" fill="#0B5D38" fontWeight="800">৳৩,০০০</text>

          <rect x="0" y="48" width={isHero ? 282 : 492} height="38" rx="6" fill="#F8FAFC" stroke="#E2E8F0" />
          <text x="14" y="72" fill="#334155" fontWeight="600">কিস্তি ০৯/১২ · পরিশোধিত</text>
          <text x={isHero ? 268 : 478} y="72" textAnchor="end" fill="#0B5D38" fontWeight="800">৳৩,০০০</text>

          <rect x="0" y="96" width={isHero ? 282 : 492} height="38" rx="6" fill="#FFFBEB" stroke="#FDE68A" />
          <text x="14" y="120" fill="#92400E" fontWeight="600">A4 রসিদ ও হোয়াটসঅ্যাপ</text>
          <text x={isHero ? 268 : 478} y="120" textAnchor="end" fill="#B45309" fontWeight="700">প্রস্তুত ✓</text>
        </g>

        {/* Progress Bar */}
        <rect x="24" y="294" width={isHero ? 282 : 492} height="10" rx="5" fill="#E2E8F0" />
        <rect x="24" y="294" width={isHero ? 210 : 370} height="10" rx="5" fill="#0B5D38" />
      </g>
    </svg>
  );
}

function AboutUnityArtwork() {
  const founders = [
    { label: 'উদ্যোক্তা ১', angle: -90 },
    { label: 'উদ্যোক্তা ২', angle: -18 },
    { label: 'উদ্যোক্তা ৩', angle: 54 },
    { label: 'উদ্যোক্তা ৪', angle: 126 },
    { label: 'উদ্যোক্তা ৫', angle: 198 },
  ];
  return (
    <svg viewBox="0 0 640 420" className="w-full h-full object-cover" preserveAspectRatio="xMidYMid meet">
      {/* Subtle Concentric Equity Rings */}
      <circle cx="320" cy="210" r="158" fill="none" stroke="#0B5D38" strokeOpacity="0.14" strokeWidth="1.5" strokeDasharray="6 6" />
      <circle cx="320" cy="210" r="108" fill="#ECFDF5" stroke="#A7F3D0" strokeWidth="1.5" />

      {/* Connecting Spokes */}
      {founders.map((f, i) => {
        const rad = (f.angle * Math.PI) / 180;
        const cx = 320 + Math.cos(rad) * 145;
        const cy = 210 + Math.sin(rad) * 130;
        return (
          <g key={i}>
            <line x1="320" y1="210" x2={cx} y2={cy} stroke="#0B5D38" strokeOpacity="0.25" strokeWidth="2" />
            <circle cx={cx} cy={cy} r="28" fill="#FFFFFF" stroke="#0B5D38" strokeWidth="2" />
            <circle cx={cx} cy={cy - 4} r="8" fill="#F58220" />
            <path d={`M ${cx - 12} ${cy + 14} Q ${cx} ${cy + 5} ${cx + 12} ${cy + 14}`} fill="none" stroke="#0B5D38" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        );
      })}

      {/* Center Sun Crest */}
      <circle cx="320" cy="210" r="56" fill="#0B5D38" />
      <circle cx="320" cy="196" r="16" fill="#F58220" />
      <text x="320" y="228" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="800">সূর্যোদয়</text>
      <text x="320" y="244" textAnchor="middle" fill="#A7F3D0" fontSize="10">স্থাপিত ২০২৫</text>

      {/* Bottom Quantitative Caption Strip inside Graphic */}
      <rect x="70" y="362" width="500" height="38" rx="8" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
      <text x="320" y="385" textAnchor="middle" fill="#0F172A" fontSize="12" fontWeight="700">
        ৫ উদ্যোক্তার সম্মিলিত উদ্যোগ · বন্দর, নারায়ণগঞ্জ · শতভাগ স্বচ্ছ হিসাব
      </text>
    </svg>
  );
}

function BandarMapArtwork() {
  const hubs = [
    { name: 'বন্দর বাজার', x: 255, y: 155, primary: true },
    { name: 'মদনগঞ্জ', x: 295, y: 245, primary: false },
    { name: 'নবীগঞ্জ', x: 245, y: 92, primary: false },
    { name: 'সোনাকান্দা', x: 380, y: 185, primary: false },
    { name: 'মালিভিটা', x: 465, y: 130, primary: false },
    { name: 'ধামগড়', x: 495, y: 260, primary: false },
    { name: 'মুছাপুর', x: 375, y: 295, primary: false },
  ];
  return (
    <svg viewBox="0 0 640 420" className="w-full h-full object-cover" preserveAspectRatio="xMidYMid meet">
      {/* River Shitalakshya Flowing Path */}
      <path
        d="M 135 0 C 165 95, 115 160, 145 245 C 170 315, 130 365, 110 420 L 170 420 C 195 365, 225 310, 200 240 C 175 165, 215 95, 185 0 Z"
        fill="#BAE6FD"
        fillOpacity="0.65"
      />
      <text
        x="154"
        y="220"
        transform="rotate(-82 154 220)"
        fill="#0369A1"
        fontSize="12"
        fontWeight="700"
        letterSpacing="1"
      >
        শীতলক্ষ্যা নদী
      </text>

      {/* Road Network Lines */}
      <g stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" fill="none">
        <path d="M 190 155 L 255 155 L 380 185 L 495 260" />
        <path d="M 255 155 L 245 92" />
        <path d="M 255 155 L 295 245 L 375 295" />
        <path d="M 380 185 L 465 130" />
      </g>

      {/* Hub Nodes */}
      {hubs.map((hub) => (
        <g key={hub.name}>
          {hub.primary && <circle cx={hub.x} cy={hub.y} r="18" fill="#F58220" fillOpacity="0.22" />}
          <circle
            cx={hub.x}
            cy={hub.y}
            r={hub.primary ? 8 : 6}
            fill={hub.primary ? '#F58220' : '#0B5D38'}
            stroke="#FFFFFF"
            strokeWidth="2"
          />
          <rect
            x={hub.x + 12}
            y={hub.y - 12}
            width={hub.name.length * 7.5 + 18}
            height="22"
            rx="5"
            fill="#FFFFFF"
            stroke={hub.primary ? '#F58220' : '#CBD5E1'}
            strokeWidth="1"
          />
          <text
            x={hub.x + 21}
            y={hub.y + 3}
            fill={hub.primary ? '#C2410C' : '#0F172A'}
            fontSize="11"
            fontWeight="700"
          >
            {hub.name}
          </text>
        </g>
      ))}

      {/* Legend Box */}
      <g transform="translate(220, 356)">
        <rect x="0" y="0" width="388" height="42" rx="8" fill="#FFFFFF" stroke="#CBD5E1" />
        <circle cx="22" cy="21" r="6" fill="#F58220" />
        <text x="35" y="25" fill="#0F172A" fontSize="11" fontWeight="700">প্রধান শাখা (বন্দর-১৪০০)</text>
        <circle cx="205" cy="21" r="5" fill="#0B5D38" />
        <text x="218" y="25" fill="#475569" fontSize="11" fontWeight="600">
          {toBanglaDigits(7)}টি মাঠ কার্যক্রম এলাকা
        </text>
      </g>
    </svg>
  );
}
