/**
 * Dữ liệu khởi tạo: cấu hình hệ thống (A6) và danh mục tiện nghi (A4).
 * Chạy lại nhiều lần vẫn an toàn (upsert theo key). Cấu hình đã có trong DB thì giữ nguyên,
 * để không ghi đè thay đổi của admin.
 *
 * Chạy: pnpm --filter @beeana/api db:seed
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '../src/generated/prisma/client.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

// ---------------------------------------------------------------------------
// Cấu hình hệ thống: giá trị mặc định theo docs/FEATURES.md, mục 5
// ---------------------------------------------------------------------------

const SYSTEM_SETTINGS: Record<string, Prisma.InputJsonValue> = {
  /** Phí host, basis points (1500 = 15%) */
  'booking.hostFeeBps': 1500,
  /** Hạn host trả lời Request to Book */
  'booking.requestResponseHours': 24,
  /** Thời gian giữ lịch khi khách đang ở bước thanh toán (Instant Book) */
  'booking.paymentWindowMinutes': 15,
  /** Hạn viết đánh giá sau check-out */
  'review.windowDays': 14,
  /** Payout giả lập được chi sau check-in bao lâu */
  'payout.delayHoursAfterCheckIn': 24,
  'discount.weeklyMinNights': 7,
  'discount.monthlyMinNights': 28,
  'discount.newListingPromo': { percent: 20, bookings: 3 },
  /**
   * Chính sách hủy (khách hủy trước check-in).
   * tiers xét từ trên xuống; khớp tier đầu tiên có số giờ trước check-in >= minHoursBeforeCheckIn.
   * gracePeriod: hủy trong N giờ sau khi đặt VÀ còn >= M ngày tới check-in thì hoàn 100%.
   */
  'cancellation.policies': {
    FLEXIBLE: {
      tiers: [
        { minHoursBeforeCheckIn: 24, refundPercent: 100 },
        { minHoursBeforeCheckIn: 0, refundPercent: 100, excludeFirstNight: true },
      ],
    },
    MODERATE: {
      tiers: [
        { minHoursBeforeCheckIn: 5 * 24, refundPercent: 100 },
        { minHoursBeforeCheckIn: 0, refundPercent: 50 },
      ],
    },
    FIRM: {
      tiers: [
        { minHoursBeforeCheckIn: 30 * 24, refundPercent: 100 },
        { minHoursBeforeCheckIn: 7 * 24, refundPercent: 50 },
        { minHoursBeforeCheckIn: 0, refundPercent: 0 },
      ],
    },
    STRICT: {
      gracePeriod: { hoursAfterBooking: 48, minDaysBeforeCheckIn: 14 },
      tiers: [
        { minHoursBeforeCheckIn: 7 * 24, refundPercent: 50 },
        { minHoursBeforeCheckIn: 0, refundPercent: 0 },
      ],
    },
  },
  /** Tiêu chí Superhost (H8), xét trên dữ liệu 12 tháng gần nhất */
  'superhost.criteria': {
    minRatingAvg: 4.8,
    minCompletedStays: 10,
    /** Hoặc ít nhất 3 chuyến với tổng >= 100 đêm */
    altMinStays: 3,
    altMinNights: 100,
    maxCancellationRate: 0.01,
    minResponseRate: 0.9,
  },
};

// ---------------------------------------------------------------------------
// Tiện nghi: icon là tên icon của lucide (kebab-case)
// ---------------------------------------------------------------------------

type AmenitySeed = { key: string; vi: string; en: string; icon: string };
type GroupSeed = { key: string; vi: string; en: string; amenities: AmenitySeed[] };

const AMENITY_GROUPS: GroupSeed[] = [
  {
    key: 'essentials',
    vi: 'Tiện nghi cơ bản',
    en: 'Essentials',
    amenities: [
      { key: 'wifi', vi: 'Wi-Fi', en: 'Wi-Fi', icon: 'wifi' },
      { key: 'air_conditioning', vi: 'Điều hòa', en: 'Air conditioning', icon: 'air-vent' },
      { key: 'heating', vi: 'Máy sưởi', en: 'Heating', icon: 'heater' },
      { key: 'tv', vi: 'TV', en: 'TV', icon: 'tv' },
      { key: 'workspace', vi: 'Không gian làm việc riêng', en: 'Dedicated workspace', icon: 'laptop' },
      { key: 'washer', vi: 'Máy giặt', en: 'Washer', icon: 'washing-machine' },
      { key: 'dryer', vi: 'Máy sấy quần áo', en: 'Dryer', icon: 'wind' },
      { key: 'basics', vi: 'Khăn tắm, ga gối, xà phòng', en: 'Towels, bed sheets, soap', icon: 'package' },
    ],
  },
  {
    key: 'kitchen',
    vi: 'Bếp và ăn uống',
    en: 'Kitchen and dining',
    amenities: [
      { key: 'kitchen', vi: 'Bếp', en: 'Kitchen', icon: 'cooking-pot' },
      { key: 'refrigerator', vi: 'Tủ lạnh', en: 'Refrigerator', icon: 'refrigerator' },
      { key: 'microwave', vi: 'Lò vi sóng', en: 'Microwave', icon: 'microwave' },
      { key: 'cooking_basics', vi: 'Dụng cụ nấu ăn cơ bản', en: 'Cooking basics', icon: 'utensils-crossed' },
      { key: 'coffee_maker', vi: 'Máy pha cà phê', en: 'Coffee maker', icon: 'coffee' },
    ],
  },
  {
    key: 'bathroom',
    vi: 'Phòng tắm',
    en: 'Bathroom',
    amenities: [
      { key: 'hot_water', vi: 'Nước nóng', en: 'Hot water', icon: 'shower-head' },
      { key: 'bathtub', vi: 'Bồn tắm', en: 'Bathtub', icon: 'bath' },
      { key: 'hair_dryer', vi: 'Máy sấy tóc', en: 'Hair dryer', icon: 'wind' },
      { key: 'shampoo', vi: 'Dầu gội', en: 'Shampoo', icon: 'droplets' },
    ],
  },
  {
    key: 'outdoor',
    vi: 'Ngoài trời và quang cảnh',
    en: 'Outdoor and views',
    amenities: [
      { key: 'pool', vi: 'Hồ bơi', en: 'Pool', icon: 'waves-ladder' },
      { key: 'hot_tub', vi: 'Bồn tắm nước nóng ngoài trời', en: 'Hot tub', icon: 'bath' },
      { key: 'bbq_grill', vi: 'Lò nướng BBQ', en: 'BBQ grill', icon: 'flame' },
      { key: 'patio', vi: 'Sân hiên hoặc ban công', en: 'Patio or balcony', icon: 'fence' },
      { key: 'garden', vi: 'Sân vườn', en: 'Garden', icon: 'trees' },
      { key: 'beachfront', vi: 'Giáp biển', en: 'Beachfront', icon: 'umbrella' },
      { key: 'sea_view', vi: 'View biển', en: 'Sea view', icon: 'waves' },
      { key: 'mountain_view', vi: 'View núi', en: 'Mountain view', icon: 'mountain' },
    ],
  },
  {
    key: 'facilities',
    vi: 'Tiện ích',
    en: 'Facilities',
    amenities: [
      { key: 'free_parking', vi: 'Chỗ đỗ xe miễn phí', en: 'Free parking', icon: 'square-parking' },
      { key: 'ev_charger', vi: 'Sạc xe điện', en: 'EV charger', icon: 'plug-zap' },
      { key: 'gym', vi: 'Phòng gym', en: 'Gym', icon: 'dumbbell' },
      { key: 'elevator', vi: 'Thang máy', en: 'Elevator', icon: 'arrow-up-down' },
      { key: 'self_check_in', vi: 'Tự nhận phòng', en: 'Self check-in', icon: 'key-round' },
      { key: 'luggage_dropoff', vi: 'Gửi hành lý', en: 'Luggage drop-off', icon: 'luggage' },
      { key: 'long_term_stays', vi: 'Cho phép ở dài hạn', en: 'Long-term stays allowed', icon: 'calendar-range' },
    ],
  },
  {
    key: 'family',
    vi: 'Gia đình',
    en: 'Family',
    amenities: [
      { key: 'crib', vi: 'Cũi trẻ em', en: 'Crib', icon: 'baby' },
      { key: 'sofa_bed', vi: 'Sofa giường', en: 'Sofa bed', icon: 'sofa' },
    ],
  },
  {
    key: 'safety',
    vi: 'An toàn',
    en: 'Safety',
    amenities: [
      { key: 'smoke_alarm', vi: 'Thiết bị báo khói', en: 'Smoke alarm', icon: 'alarm-smoke' },
      { key: 'fire_extinguisher', vi: 'Bình chữa cháy', en: 'Fire extinguisher', icon: 'fire-extinguisher' },
      { key: 'first_aid_kit', vi: 'Bộ sơ cứu', en: 'First aid kit', icon: 'briefcase-medical' },
      { key: 'exterior_cameras', vi: 'Camera an ninh bên ngoài nhà', en: 'Exterior security cameras', icon: 'cctv' },
    ],
  },
];

async function seedSystemSettings() {
  for (const [key, value] of Object.entries(SYSTEM_SETTINGS)) {
    // update rỗng: giữ nguyên giá trị admin đã chỉnh
    await prisma.systemSetting.upsert({
      where: { key },
      create: { key, value },
      update: {},
    });
  }
  console.log(`✔ ${Object.keys(SYSTEM_SETTINGS).length} system settings`);
}

async function seedAmenities() {
  let amenityCount = 0;
  for (const [groupIndex, group] of AMENITY_GROUPS.entries()) {
    const groupName = { vi: group.vi, en: group.en };
    const savedGroup = await prisma.amenityGroup.upsert({
      where: { key: group.key },
      create: { key: group.key, name: groupName, position: groupIndex },
      update: { name: groupName, position: groupIndex },
    });

    for (const [index, amenity] of group.amenities.entries()) {
      const data = {
        name: { vi: amenity.vi, en: amenity.en },
        icon: amenity.icon,
        position: index,
        groupId: savedGroup.id,
      };
      await prisma.amenity.upsert({
        where: { key: amenity.key },
        create: { key: amenity.key, ...data },
        update: data,
      });
      amenityCount++;
    }
  }
  console.log(`✔ ${AMENITY_GROUPS.length} amenity groups, ${amenityCount} amenities`);
}

async function main() {
  await seedSystemSettings();
  await seedAmenities();
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
