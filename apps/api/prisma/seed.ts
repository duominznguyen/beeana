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
import { SETTING_DEFAULTS } from '../src/settings/setting-defaults.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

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
  for (const [key, value] of Object.entries(SETTING_DEFAULTS)) {
    // update rỗng: giữ nguyên giá trị admin đã chỉnh
    await prisma.systemSetting.upsert({
      where: { key },
      create: { key, value: value as Prisma.InputJsonValue },
      update: {},
    });
  }
  console.log(`✔ ${Object.keys(SETTING_DEFAULTS).length} system settings`);
}

/**
 * Chỉ tạo nhóm và tiện nghi còn thiếu: tên, icon, thứ tự do admin sửa (A4) không bị ghi đè khi chạy lại.
 * Tiện nghi admin đã xóa sẽ được tạo lại nếu vẫn còn trong danh sách dưới đây.
 */
async function seedAmenities() {
  let amenityCount = 0;
  for (const [groupIndex, group] of AMENITY_GROUPS.entries()) {
    const groupName = { vi: group.vi, en: group.en };
    const savedGroup = await prisma.amenityGroup.upsert({
      where: { key: group.key },
      create: { key: group.key, name: groupName, position: groupIndex },
      update: {},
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
        update: {},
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
