/**
 * Dữ liệu demo cho môi trường dev: vài host và ~16 listing đã xuất bản ở Đà Lạt, Hội An, Hà Nội,
 * TP.HCM, Nha Trang, Sa Pa, để thử tìm kiếm, bản đồ, trang chi tiết và wishlist.
 * Ảnh là hình phong cảnh đơn giản tự vẽ (PNG), không lấy ảnh trên mạng.
 * Mỗi listing có 3–6 chuyến đã hoàn tất trong 12 tháng qua của khách demo, với đánh giá hai chiều đã công bố
 * (vài bài có lời trả lời của host) và payout đã chi, để trang chỗ ở, hồ sơ và thu nhập có dữ liệu.
 *
 *   pnpm --filter @beeana/api db:seed           # cần chạy trước: tiện nghi, cấu hình
 *   pnpm --filter @beeana/api db:seed:demo      # tạo (hoặc tạo lại) dữ liệu demo
 *   pnpm --filter @beeana/api db:seed:demo --remove   # gỡ hết dữ liệu demo
 *
 * Không chạy trên production. Host và khách demo không có mật khẩu nên không đăng nhập được.
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { crc32, deflateSync } from 'node:zlib';
import type { ConfigService } from '@nestjs/config';
import { addDays, todayInVietnam, toDate, type CancellationPolicies } from '@beeana/shared';
import { PrismaPg } from '@prisma/adapter-pg';
import { envSchema, type Env } from '../src/config/env.js';
import {
  PrismaClient,
  type BedType,
  type CancellationPolicy,
  type PropertyType,
  type RoomType,
} from '../src/generated/prisma/client.js';
import { approximateLocation } from '../src/listings/approximate-location.js';
import { SETTING_DEFAULTS } from '../src/settings/setting-defaults.js';
import { PUBLIC_DISK, createStorageOptions } from '../src/storage/storage.config.js';

const { values } = parseArgs({ options: { remove: { type: 'boolean', default: false } } });

const env = envSchema.parse(process.env);
if (env.NODE_ENV === 'production') {
  throw new Error('Không chạy dữ liệu demo trên production');
}
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });
const config = { get: (key: keyof Env) => env[key] } as unknown as ConfigService<Env, true>;
const publicDisk = createStorageOptions(config).disks?.[PUBLIC_DISK];
if (!publicDisk) {
  throw new Error('Thiếu cấu hình kho file công khai');
}
const disk = publicDisk;

const DEMO_EMAIL_DOMAIN = 'demo.beeana.local';

const HOSTS = [
  { key: 'minh', firstName: 'Minh', lastName: 'Lê', superhost: true, bio: 'Sống ở Đà Lạt hơn 10 năm, thích trồng hoa và pha cà phê.' },
  { key: 'ha', firstName: 'Hà', lastName: 'Phạm', superhost: false, bio: 'Kiến trúc sư, mê nhà cũ và phố cổ.' },
  { key: 'tuan', firstName: 'Tuấn', lastName: 'Võ', superhost: false, bio: null },
] as const;
type HostKey = (typeof HOSTS)[number]['key'];

/** Tài khoản nhận tiền của từng host demo (chỉ 4 số cuối, như phương thức thật) */
const PAYOUT_ACCOUNTS: Record<HostKey, { bankName: string; last4: string }> = {
  minh: { bankName: 'Vietcombank', last4: '2468' },
  ha: { bankName: 'Techcombank', last4: '1357' },
  tuan: { bankName: 'ACB', last4: '9090' },
};

const GUESTS = [
  { key: 'khoa', firstName: 'Khoa', lastName: 'Nguyễn' },
  { key: 'mai', firstName: 'Mai', lastName: 'Trần' },
  { key: 'linh', firstName: 'Linh', lastName: 'Đỗ' },
  { key: 'nam', firstName: 'Nam', lastName: 'Hoàng' },
  { key: 'thao', firstName: 'Thảo', lastName: 'Bùi' },
  { key: 'quan', firstName: 'Quân', lastName: 'Phan' },
] as const;

const GUEST_COMMENTS = [
  'Chỗ ở sạch sẽ, đúng như ảnh. Chủ nhà nhiệt tình, chỉ cho nhiều quán ăn ngon gần đó.',
  'Vị trí thuận tiện, yên tĩnh buổi tối. Giường êm, phòng tắm rộng. Sẽ quay lại.',
  'Nhận phòng dễ, hướng dẫn rõ ràng. Bếp đủ đồ để tự nấu bữa sáng.',
  'View đẹp hơn mong đợi, sáng sớm ngồi uống cà phê rất thích. Wifi hơi chập chờn lúc tối.',
  'Không gian ấm cúng, trang trí có gu. Đường vào hơi khó tìm nhưng chủ nhà ra đón tận nơi.',
  'Giá hợp lý so với chất lượng. Phòng thoáng, có chỗ để xe máy.',
];

const HOST_COMMENTS = [
  'Khách giữ nhà gọn gàng, trả phòng đúng giờ. Rất hoan nghênh quay lại.',
  'Khách lịch sự, liên lạc nhanh và tôn trọng nội quy.',
  'Một vị khách tuyệt vời, để lại nhà sạch như lúc nhận.',
];

const HOST_RESPONSES = [
  'Cảm ơn bạn đã chọn ở lại! Hẹn gặp lại bạn lần sau.',
  'Cảm ơn góp ý về wifi, mình đã lắp thêm bộ phát sóng rồi nhé.',
];

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

interface DemoListing {
  host: HostKey;
  title: string;
  description: string;
  propertyType: PropertyType;
  roomType: RoomType;
  ward: string;
  province: string;
  /** Vị trí thật (khu vực chung, không phải một địa chỉ có thật) */
  at: [lat: number, lng: number];
  guests: number;
  bedrooms: number;
  beds: number;
  bathrooms: number;
  price: number;
  amenities: string[];
  weekly?: number;
  monthly?: number;
  promo?: boolean;
  instantBook?: boolean;
  policy: CancellationPolicy;
  minNights?: number;
  /** Cuối tuần (thứ Sáu, thứ Bảy) đắt hơn bao nhiêu phần trăm, trong 90 ngày tới */
  weekendUpPercent?: number;
  /** Các ngày bị chặn, tính từ hôm nay */
  blocked?: number[];
  /** Màu bầu trời và mặt đất của ảnh */
  palette: [sky: Rgb, ground: Rgb];
}

type Rgb = [number, number, number];

const PINE: Rgb = [46, 94, 62];
const SAND: Rgb = [214, 190, 140];
const RICE: Rgb = [128, 170, 70];
const CITY: Rgb = [120, 120, 130];
const DAWN: Rgb = [250, 190, 140];
const NOON: Rgb = [120, 180, 235];
const DUSK: Rgb = [200, 120, 150];
const MIST: Rgb = [190, 205, 215];

const LISTINGS: DemoListing[] = [
  {
    host: 'minh', title: 'Villa đồi thông có hồ bơi', propertyType: 'VILLA', roomType: 'ENTIRE_PLACE',
    description: 'Villa bốn phòng ngủ trên đồi thông, hồ bơi nước ấm, sân nướng BBQ và phòng khách lớn nhìn ra thung lũng. Cách chợ Đà Lạt 10 phút lái xe.',
    ward: 'Phường Lâm Viên - Đà Lạt', province: 'Lâm Đồng', at: [11.9521, 108.4412],
    guests: 8, bedrooms: 4, beds: 5, bathrooms: 3, price: 3_500_000,
    amenities: ['pool', 'mountain_view', 'wifi', 'kitchen', 'free_parking', 'bbq_grill', 'heating', 'hot_water'],
    weekly: 10, monthly: 20, instantBook: true, policy: 'MODERATE', weekendUpPercent: 30, blocked: [12, 13],
    palette: [NOON, PINE],
  },
  {
    host: 'minh', title: 'Homestay gỗ view thung lũng', propertyType: 'HOMESTAY', roomType: 'PRIVATE_ROOM',
    description: 'Phòng riêng trong ngôi nhà gỗ, ban công nhìn ra thung lũng sương mù. Có cà phê phin mỗi sáng.',
    ward: 'Phường Xuân Hương - Đà Lạt', province: 'Lâm Đồng', at: [11.9286, 108.4475],
    guests: 2, bedrooms: 1, beds: 1, bathrooms: 1, price: 650_000,
    amenities: ['wifi', 'mountain_view', 'hot_water', 'coffee_maker', 'heating'],
    instantBook: true, policy: 'FLEXIBLE', palette: [MIST, PINE],
  },
  {
    host: 'ha', title: 'Biệt thự Pháp cổ gần hồ Xuân Hương', propertyType: 'VILLA', roomType: 'ENTIRE_PLACE',
    description: 'Biệt thự xây từ thập niên 1930, đã sửa lại nhưng giữ nguyên cửa gỗ và lò sưởi. Vườn hồng, hồ bơi nhỏ, đi bộ ra hồ Xuân Hương.',
    ward: 'Phường Xuân Hương - Đà Lạt', province: 'Lâm Đồng', at: [11.9402, 108.4441],
    guests: 10, bedrooms: 5, beds: 6, bathrooms: 4, price: 4_800_000,
    amenities: ['pool', 'garden', 'wifi', 'kitchen', 'free_parking', 'heating', 'washer'],
    weekly: 12, policy: 'FIRM', minNights: 2, blocked: [5, 6, 7], palette: [DAWN, PINE],
  },
  {
    host: 'tuan', title: 'Căn hộ studio trung tâm Đà Lạt', propertyType: 'APARTMENT', roomType: 'ENTIRE_PLACE',
    description: 'Studio gọn gàng ngay trung tâm, có bếp nhỏ và bàn làm việc. Đi bộ 5 phút tới chợ đêm.',
    ward: 'Phường Xuân Hương - Đà Lạt', province: 'Lâm Đồng', at: [11.9436, 108.4373],
    guests: 2, bedrooms: 1, beds: 1, bathrooms: 1, price: 550_000,
    amenities: ['wifi', 'kitchen', 'workspace', 'elevator', 'self_check_in'],
    promo: true, instantBook: true, policy: 'FLEXIBLE', palette: [NOON, CITY],
  },
  {
    host: 'tuan', title: 'Nhà gỗ nhỏ giữa rừng thông', propertyType: 'CABIN', roomType: 'ENTIRE_PLACE',
    description: 'Nhà gỗ hai phòng ngủ giữa rừng thông, lò sưởi, bếp nướng ngoài trời. Hợp cho nhóm bạn muốn yên tĩnh.',
    ward: 'Phường Lang Biang - Đà Lạt', province: 'Lâm Đồng', at: [11.9871, 108.4502],
    guests: 4, bedrooms: 2, beds: 2, bathrooms: 1, price: 1_200_000,
    amenities: ['heating', 'bbq_grill', 'garden', 'mountain_view', 'free_parking'],
    policy: 'MODERATE', weekendUpPercent: 20, palette: [DUSK, PINE],
  },
  {
    host: 'minh', title: 'Bungalow có hồ bơi nước ấm', propertyType: 'BUNGALOW', roomType: 'ENTIRE_PLACE',
    description: 'Bungalow riêng cho cặp đôi, hồ bơi nước ấm và bồn tắm nóng ngoài hiên.',
    ward: 'Phường Cam Ly - Đà Lạt', province: 'Lâm Đồng', at: [11.9318, 108.4218],
    guests: 3, bedrooms: 1, beds: 1, bathrooms: 1, price: 1_600_000,
    amenities: ['pool', 'hot_tub', 'wifi', 'patio', 'mountain_view'],
    weekly: 15, policy: 'STRICT', palette: [DAWN, PINE],
  },
  {
    host: 'ha', title: 'Nhà phố cổ bên sông Hoài', propertyType: 'TOWNHOUSE', roomType: 'ENTIRE_PLACE',
    description: 'Nhà phố hai tầng trong khu phố cổ, ban công nhìn ra sông Hoài và đèn lồng buổi tối.',
    ward: 'Phường Hội An', province: 'Đà Nẵng', at: [15.8771, 108.3271],
    guests: 4, bedrooms: 2, beds: 2, bathrooms: 2, price: 1_400_000,
    amenities: ['wifi', 'air_conditioning', 'kitchen', 'patio', 'washer'],
    instantBook: true, policy: 'MODERATE', palette: [DUSK, SAND],
  },
  {
    host: 'ha', title: 'Villa ruộng lúa có hồ bơi', propertyType: 'VILLA', roomType: 'ENTIRE_PLACE',
    description: 'Villa ba phòng ngủ giữa cánh đồng lúa, hồ bơi riêng, xe đạp miễn phí ra phố cổ.',
    ward: 'Phường Hội An Tây', province: 'Đà Nẵng', at: [15.8925, 108.3172],
    guests: 6, bedrooms: 3, beds: 3, bathrooms: 3, price: 2_600_000,
    amenities: ['pool', 'garden', 'bbq_grill', 'free_parking', 'wifi', 'air_conditioning'],
    weekly: 10, policy: 'MODERATE', palette: [NOON, RICE],
  },
  {
    host: 'tuan', title: 'Phòng riêng gần biển An Bàng', propertyType: 'HOMESTAY', roomType: 'PRIVATE_ROOM',
    description: 'Phòng riêng sạch sẽ, đi bộ 3 phút ra biển An Bàng.',
    ward: 'Phường Hội An Đông', province: 'Đà Nẵng', at: [15.9142, 108.3401],
    guests: 2, bedrooms: 1, beds: 1, bathrooms: 1, price: 450_000,
    amenities: ['wifi', 'air_conditioning', 'beachfront'],
    policy: 'FLEXIBLE', palette: [NOON, SAND],
  },
  {
    host: 'ha', title: 'Căn hộ view hồ Hoàn Kiếm', propertyType: 'APARTMENT', roomType: 'ENTIRE_PLACE',
    description: 'Căn hộ tầng cao nhìn ra hồ Hoàn Kiếm, đủ tiện nghi cho kỳ ở dài.',
    ward: 'Phường Hoàn Kiếm', province: 'Hà Nội', at: [21.0301, 105.8519],
    guests: 3, bedrooms: 1, beds: 2, bathrooms: 1, price: 1_100_000,
    amenities: ['wifi', 'air_conditioning', 'elevator', 'washer', 'kitchen', 'long_term_stays'],
    monthly: 25, instantBook: true, policy: 'MODERATE', palette: [MIST, CITY],
  },
  {
    host: 'tuan', title: 'Phòng nhỏ phố cổ Hà Nội', propertyType: 'GUESTHOUSE', roomType: 'PRIVATE_ROOM',
    description: 'Phòng nhỏ yên tĩnh trong ngõ phố cổ, tự nhận phòng bằng khóa số.',
    ward: 'Phường Hoàn Kiếm', province: 'Hà Nội', at: [21.0352, 105.8496],
    guests: 2, bedrooms: 1, beds: 1, bathrooms: 1, price: 380_000,
    amenities: ['wifi', 'air_conditioning', 'self_check_in'],
    policy: 'FLEXIBLE', palette: [DUSK, CITY],
  },
  {
    host: 'minh', title: 'Penthouse quận 1 có hồ bơi', propertyType: 'APARTMENT', roomType: 'ENTIRE_PLACE',
    description: 'Penthouse hai phòng ngủ, hồ bơi và phòng gym trên sân thượng, nhìn ra sông Sài Gòn.',
    ward: 'Phường Sài Gòn', province: 'Thành phố Hồ Chí Minh', at: [10.7752, 106.7041],
    guests: 4, bedrooms: 2, beds: 2, bathrooms: 2, price: 2_900_000,
    amenities: ['pool', 'gym', 'elevator', 'air_conditioning', 'wifi', 'washer'],
    instantBook: true, policy: 'FIRM', palette: [DUSK, CITY],
  },
  {
    host: 'tuan', title: 'Giường tầng kiểu hostel', propertyType: 'GUESTHOUSE', roomType: 'SHARED_ROOM',
    description: 'Giường trong phòng chung 6 người, có tủ khóa riêng, gần phố đi bộ Bùi Viện.',
    ward: 'Phường Bến Thành', province: 'Thành phố Hồ Chí Minh', at: [10.7675, 106.6932],
    guests: 1, bedrooms: 1, beds: 1, bathrooms: 1, price: 200_000,
    amenities: ['wifi', 'air_conditioning', 'luggage_dropoff'],
    policy: 'FLEXIBLE', palette: [NOON, CITY],
  },
  {
    host: 'ha', title: 'Căn hộ sát biển Trần Phú', propertyType: 'APARTMENT', roomType: 'ENTIRE_PLACE',
    description: 'Căn hộ nhìn thẳng ra biển Nha Trang, hồ bơi chung của tòa nhà.',
    ward: 'Phường Nha Trang', province: 'Khánh Hòa', at: [12.2412, 109.1961],
    guests: 4, bedrooms: 2, beds: 2, bathrooms: 1, price: 1_300_000,
    amenities: ['sea_view', 'beachfront', 'pool', 'wifi', 'air_conditioning', 'elevator'],
    weekly: 8, policy: 'MODERATE', palette: [NOON, SAND],
  },
  {
    host: 'minh', title: 'Villa nhìn ra vịnh Nha Trang', propertyType: 'VILLA', roomType: 'ENTIRE_PLACE',
    description: 'Villa trên sườn đồi nhìn ra vịnh, hồ bơi vô cực, phù hợp đại gia đình.',
    ward: 'Phường Nam Nha Trang', province: 'Khánh Hòa', at: [12.2051, 109.2142],
    guests: 8, bedrooms: 4, beds: 5, bathrooms: 4, price: 5_200_000,
    amenities: ['pool', 'sea_view', 'bbq_grill', 'free_parking', 'wifi', 'air_conditioning'],
    weekly: 10, monthly: 18, policy: 'STRICT', palette: [DAWN, SAND],
  },
  {
    host: 'tuan', title: 'Nhà gỗ view ruộng bậc thang', propertyType: 'CABIN', roomType: 'ENTIRE_PLACE',
    description: 'Nhà gỗ ấm cúng nhìn ra ruộng bậc thang, có lò sưởi cho những đêm lạnh.',
    ward: 'Phường Sa Pa', province: 'Lào Cai', at: [22.3291, 103.8402],
    guests: 4, bedrooms: 2, beds: 3, bathrooms: 1, price: 950_000,
    amenities: ['mountain_view', 'heating', 'wifi', 'hot_water'],
    policy: 'MODERATE', palette: [MIST, RICE],
  },
];

// ---------------------------------------------------------------------------
// Ảnh PNG: trời, mặt trời, đồi và một ngôi nhà, mỗi ảnh lệch màu và bố cục một chút
// ---------------------------------------------------------------------------

const PHOTO_WIDTH = 960;
const PHOTO_HEIGHT = 640;

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as Rgb;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body) >>> 0);
  return Buffer.concat([length, body, crc]);
}

function landscape(sky: Rgb, ground: Rgb, variant: number): Buffer {
  const w = PHOTO_WIDTH;
  const h = PHOTO_HEIGHT;
  const horizon = h * (0.55 + 0.05 * Math.sin(variant * 1.7));
  const sun = { x: w * (0.2 + 0.15 * variant), y: h * (0.22 + 0.03 * variant), r: 48 + variant * 6 };
  const house = { x: w * (0.55 - 0.06 * variant), w: 180 + variant * 14, h: 120 };
  const skyTop = mix(sky, [255, 255, 255], 0.1 * variant);
  const hillAt = (x: number) => horizon - 40 * Math.sin((x / w) * Math.PI * (1.2 + variant * 0.3) + variant);
  // Chân nhà nằm ngang, đặt theo độ cao đồi ở giữa nhà
  const baseY = hillAt(house.x + house.w / 2) + 30;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  let offset = 0;
  for (let y = 0; y < h; y++) {
    raw[offset++] = 0; // filter: none
    for (let x = 0; x < w; x++) {
      const hill = hillAt(x);
      let color: Rgb;
      if (y < hill) {
        color = mix(skyTop, mix(sky, [255, 255, 255], 0.5), y / hill);
        if ((x - sun.x) ** 2 + (y - sun.y) ** 2 < sun.r ** 2) {
          color = [255, 236, 170];
        }
      } else {
        color = mix(ground, mix(ground, [20, 20, 20], 0.5), (y - hill) / (h - hill));
      }
      // Nhà: thân hình chữ nhật, mái tam giác
      const inWalls = x > house.x && x < house.x + house.w && y > baseY - house.h && y < baseY;
      const roofHeight = house.h * 0.6;
      const roofTop = baseY - house.h - roofHeight;
      const inRoof =
        y >= roofTop &&
        y <= baseY - house.h &&
        Math.abs(x - (house.x + house.w / 2)) <= ((y - roofTop) / roofHeight) * (house.w / 2 + 20);
      if (inWalls) {
        const window = (x - house.x) % 60 > 20 && (x - house.x) % 60 < 44 && y > baseY - house.h + 25 && y < baseY - house.h + 65;
        color = window ? [255, 220, 120] : [236, 226, 208];
      } else if (inRoof) {
        color = [150, 62, 48];
      }
      raw[offset++] = color[0];
      raw[offset++] = color[1];
      raw[offset++] = color[2];
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(w, 0);
  header.writeUInt32BE(h, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------

async function removeDemo(): Promise<number> {
  const hosts = await prisma.user.findMany({
    where: { email: { endsWith: `@${DEMO_EMAIL_DOMAIN}` } },
    select: { id: true },
  });
  const hostIds = hosts.map((host) => host.id);
  const photos = await prisma.listingPhoto.findMany({
    where: { listing: { hostId: { in: hostIds } } },
    select: { objectKey: true },
  });
  if (photos.length > 0) {
    await disk.delete(photos.map((photo) => photo.objectKey));
  }
  const listingIds = (
    await prisma.listing.findMany({ where: { hostId: { in: hostIds } }, select: { id: true } })
  ).map((listing) => listing.id);
  // Dữ liệu khách tạo trên listing demo (đặt phòng, tin nhắn) chặn xóa listing: gỡ trước
  const bookingWhere = { listingId: { in: listingIds } };
  await prisma.conversation.deleteMany({
    where: { OR: [{ listingId: { in: listingIds } }, { hostId: { in: hostIds } }] },
  });
  await prisma.review.deleteMany({ where: { booking: bookingWhere } });
  await prisma.payout.deleteMany({ where: { booking: bookingWhere } });
  await prisma.refund.deleteMany({ where: { payment: { booking: bookingWhere } } });
  await prisma.payment.deleteMany({ where: { booking: bookingWhere } });
  await prisma.booking.deleteMany({ where: bookingWhere });
  const { count } = await prisma.listing.deleteMany({ where: { id: { in: listingIds } } });
  await prisma.user.deleteMany({ where: { id: { in: hostIds } } });
  return count;
}

function rooms(listing: DemoListing): { type: 'BEDROOM' | 'LIVING_ROOM'; beds: { type: BedType; quantity: number }[] }[] {
  const result: { type: 'BEDROOM' | 'LIVING_ROOM'; beds: { type: BedType; quantity: number }[] }[] = [];
  let bedsLeft = listing.beds;
  for (let i = 0; i < listing.bedrooms; i++) {
    const type: BedType = listing.roomType === 'SHARED_ROOM' ? 'BUNK_BED' : i === 0 ? 'QUEEN' : 'DOUBLE';
    result.push({ type: 'BEDROOM', beds: [{ type, quantity: 1 }] });
    bedsLeft--;
  }
  if (bedsLeft > 0) {
    result.push({ type: 'LIVING_ROOM', beds: [{ type: 'SOFA_BED', quantity: bedsLeft }] });
  }
  return result;
}

async function seedDemo() {
  const amenities = await prisma.amenity.findMany({ select: { id: true, key: true } });
  if (amenities.length === 0) {
    throw new Error('Chưa có tiện nghi: chạy "pnpm --filter @beeana/api db:seed" trước');
  }
  const amenityId = new Map(amenities.map((amenity) => [amenity.key, amenity.id]));

  const hostIds = new Map<HostKey, string>();
  for (const host of HOSTS) {
    const user = await prisma.user.create({
      data: {
        email: `${host.key}@${DEMO_EMAIL_DOMAIN}`,
        emailVerifiedAt: new Date(),
        identityVerifiedAt: new Date(),
        firstName: host.firstName,
        lastName: host.lastName,
        bio: host.bio,
        isSuperhost: host.superhost,
        superhostSince: host.superhost ? new Date() : null,
      },
    });
    hostIds.set(host.key, user.id);
  }
  const payoutMethods = new Map<HostKey, string>();
  for (const host of HOSTS) {
    const account = PAYOUT_ACCOUNTS[host.key];
    const method = await prisma.payoutMethod.create({
      data: {
        userId: hostIds.get(host.key)!,
        bankName: account.bankName,
        accountHolderName: `${host.lastName} ${host.firstName}`.toUpperCase(),
        accountNumberLast4: account.last4,
        isDefault: true,
      },
    });
    payoutMethods.set(host.key, method.id);
  }
  const guestIds: string[] = [];
  for (const guest of GUESTS) {
    const user = await prisma.user.create({
      data: {
        email: `${guest.key}@${DEMO_EMAIL_DOMAIN}`,
        emailVerifiedAt: new Date(),
        identityVerifiedAt: new Date(),
        firstName: guest.firstName,
        lastName: guest.lastName,
      },
    });
    guestIds.push(user.id);
  }

  const today = todayInVietnam();
  for (const [index, listing] of LISTINGS.entries()) {
    const id = randomUUID();
    const photos = [];
    for (let variant = 0; variant < 5; variant++) {
      const key = `listings/${id}/${randomUUID()}.png`;
      await disk.put(key, landscape(...listing.palette, variant), { contentType: 'image/png' });
      photos.push({ objectKey: key, position: variant, width: PHOTO_WIDTH, height: PHOTO_HEIGHT });
    }
    const [latitude, longitude] = listing.at;
    const address = `${listing.ward}, ${listing.province}`;
    await prisma.listing.create({
      data: {
        id,
        hostId: hostIds.get(listing.host)!,
        status: 'PUBLISHED',
        lastCompletedStep: 10,
        propertyType: listing.propertyType,
        roomType: listing.roomType,
        formattedAddress: address,
        addressLine: 'Địa chỉ demo',
        ward: listing.ward,
        province: listing.province,
        countryCode: 'VN',
        latitude,
        longitude,
        ...approximateLocation(latitude, longitude),
        maxGuests: listing.guests,
        bedrooms: listing.bedrooms,
        beds: listing.beds,
        bathrooms: listing.bathrooms,
        title: listing.title,
        description: listing.description,
        basePrice: BigInt(listing.price),
        weeklyDiscountPercent: listing.weekly ?? null,
        monthlyDiscountPercent: listing.monthly ?? null,
        newListingPromoEnabled: listing.promo ?? false,
        instantBook: listing.instantBook ?? false,
        minNights: listing.minNights ?? 1,
        maxNights: 90,
        cancellationPolicy: listing.policy,
        checkInStartTime: '14:00',
        checkInEndTime: '22:00',
        checkOutTime: '11:00',
        petsAllowed: index % 3 === 0,
        smokingAllowed: false,
        eventsAllowed: listing.propertyType === 'VILLA',
        additionalRules: 'Giữ yên lặng sau 22:00.',
        submittedAt: new Date(),
        approvedAt: new Date(),
        // Listing đầu danh sách là mới nhất
        publishedAt: new Date(Date.now() - index * 3_600_000),
        photos: { create: photos },
        rooms: {
          create: rooms(listing).map((room, position) => ({
            type: room.type,
            position,
            beds: { create: room.beds },
          })),
        },
        amenities: {
          create: listing.amenities.flatMap((key) => {
            const amenity = amenityId.get(key);
            return amenity ? [{ amenityId: amenity }] : [];
          }),
        },
      },
    });

    const calendar = new Map<string, { isBlocked: boolean; priceOverride: bigint | null }>();
    if (listing.weekendUpPercent) {
      for (let offset = 0; offset < 90; offset++) {
        const date = addDays(today, offset);
        const weekday = toDate(date).getUTCDay();
        if (weekday === 5 || weekday === 6) {
          const price = Math.round((listing.price * (100 + listing.weekendUpPercent)) / 100 / 1000) * 1000;
          calendar.set(date, { isBlocked: false, priceOverride: BigInt(price) });
        }
      }
    }
    for (const offset of listing.blocked ?? []) {
      const date = addDays(today, offset);
      calendar.set(date, { isBlocked: true, priceOverride: calendar.get(date)?.priceOverride ?? null });
    }
    if (calendar.size > 0) {
      await prisma.listingCalendarDay.createMany({
        data: [...calendar].map(([date, day]) => ({ listingId: id, date: toDate(date), ...day })),
      });
    }
    const stays = await seedStays(id, index, listing, {
      hostId: hostIds.get(listing.host)!,
      payoutMethodId: payoutMethods.get(listing.host)!,
      account: PAYOUT_ACCOUNTS[listing.host],
      guestIds,
    });
    console.log(`  ${listing.province.padEnd(22)} ${listing.title} · ${stays} chuyến đã ở`);
  }
}

/** Quy tắc hủy hiện hành (admin có thể đã sửa), chốt vào booking demo như lúc đặt thật */
async function cancellationPolicies(): Promise<CancellationPolicies> {
  const row = await prisma.systemSetting.findUnique({ where: { key: 'cancellation.policies' } });
  return row ? (row.value as unknown as CancellationPolicies) : SETTING_DEFAULTS['cancellation.policies'];
}

/**
 * Các chuyến đã hoàn tất của một listing, cách nhau khoảng 50 ngày, gần nhất kết thúc khoảng 8–12 ngày trước:
 * đánh giá hai chiều đã công bố, payout đã chi; chuyến gần nhất có tin hỏi được trả lời trong vòng một giờ
 * (để thẻ host có tỷ lệ và thời gian phản hồi). Xong thì tính lại điểm của listing.
 */
async function seedStays(
  listingId: string,
  index: number,
  listing: DemoListing,
  host: { hostId: string; payoutMethodId: string; account: { bankName: string; last4: string }; guestIds: string[] },
): Promise<number> {
  const today = todayInVietnam();
  const count = 3 + (index % 4);
  const ratings: number[] = [];
  const policies = await cancellationPolicies();
  for (let k = 0; k < count; k++) {
    const nights = 2 + ((index + k) % 4);
    const checkOut = addDays(today, -(8 + k * 50 + (index % 5)));
    const checkIn = addDays(checkOut, -nights);
    const guestId = host.guestIds[(index + k) % host.guestIds.length];
    const total = listing.price * nights;
    const fee = Math.round((total * 1500) / 10_000);
    const checkInAt = new Date(toDate(checkIn).getTime() + 7 * HOUR_MS); // 14:00 giờ Việt Nam
    const checkOutAt = new Date(toDate(checkOut).getTime() + 4 * HOUR_MS); // 11:00 giờ Việt Nam
    const booking = await prisma.booking.create({
      data: {
        code: `DM${randomUUID().slice(0, 8).toUpperCase()}`,
        listingId,
        guestId,
        hostId: host.hostId,
        status: 'COMPLETED',
        instantBook: listing.instantBook ?? false,
        checkIn: toDate(checkIn),
        checkOut: toDate(checkOut),
        nights,
        guestCount: Math.min(2, listing.guests),
        currency: 'VND',
        nightlyRates: Array.from({ length: nights }, (_, night) => ({
          date: addDays(checkIn, night),
          price: listing.price,
        })),
        subtotal: BigInt(total),
        totalPrice: BigInt(total),
        hostFeeBps: 1500,
        hostFeeAmount: BigInt(fee),
        hostPayout: BigInt(total - fee),
        cancellationPolicy: listing.policy,
        cancellationRule: policies[listing.policy],
        submittedAt: new Date(checkInAt.getTime() - 30 * DAY_MS),
        confirmedAt: new Date(checkInAt.getTime() - 30 * DAY_MS),
        completedAt: new Date(checkOutAt.getTime() + HOUR_MS),
        reviewDeadlineAt: new Date(checkOutAt.getTime() + 14 * DAY_MS),
      },
    });
    const paidAt = new Date(checkInAt.getTime() + DAY_MS);
    await prisma.payout.create({
      data: {
        hostId: host.hostId,
        bookingId: booking.id,
        payoutMethodId: host.payoutMethodId,
        amount: BigInt(total - fee),
        currency: 'VND',
        status: 'PAID',
        scheduledAt: paidAt,
        paidAt,
        bankName: host.account.bankName,
        accountLast4: host.account.last4,
      },
    });

    const overall = (index + k) % 5 === 0 ? 4 : 5;
    ratings.push(overall);
    const publishedAt = new Date(checkOutAt.getTime() + 2 * DAY_MS);
    const responded = k === 0 && index % 2 === 0;
    await prisma.review.createMany({
      data: [
        {
          bookingId: booking.id,
          type: 'GUEST_TO_HOST',
          authorId: guestId,
          subjectId: host.hostId,
          listingId,
          overallRating: overall,
          cleanlinessRating: overall,
          accuracyRating: overall,
          communicationRating: 5,
          locationRating: index % 3 === 0 ? 4 : 5,
          checkInRating: 5,
          valueRating: overall === 5 && k % 2 === 1 ? 5 : 4,
          comment: GUEST_COMMENTS[(index + k) % GUEST_COMMENTS.length],
          response: responded ? HOST_RESPONSES[index % HOST_RESPONSES.length] : null,
          respondedAt: responded ? new Date(publishedAt.getTime() + DAY_MS) : null,
          publishedAt,
        },
        {
          bookingId: booking.id,
          type: 'HOST_TO_GUEST',
          authorId: host.hostId,
          subjectId: guestId,
          listingId,
          overallRating: 5,
          comment: HOST_COMMENTS[(index + k) % HOST_COMMENTS.length],
          publishedAt,
        },
      ],
    });

    if (k === 0) {
      // Khách hỏi trước chuyến đi, host trả lời sau 20–80 phút
      const askedAt = new Date(checkInAt.getTime() - 5 * DAY_MS);
      const answeredAt = new Date(askedAt.getTime() + (20 + ((index * 17) % 60)) * 60_000);
      await prisma.conversation.create({
        data: {
          listingId,
          guestId,
          hostId: host.hostId,
          lastMessageAt: answeredAt,
          lastGuestMessageAt: askedAt,
          lastHostMessageAt: answeredAt,
          guestLastReadAt: answeredAt,
          hostLastReadAt: answeredAt,
          messages: {
            create: [
              { senderId: guestId, body: 'Chào bạn, nhà có chỗ đậu xe máy không ạ?', createdAt: askedAt },
              { senderId: host.hostId, body: 'Chào bạn, có nhé, sân trước để được 3–4 xe.', createdAt: answeredAt },
            ],
          },
          hostResponses: {
            create: [{ hostId: host.hostId, kind: 'INQUIRY', requestedAt: askedAt, respondedAt: answeredAt }],
          },
        },
      });
    }
  }
  const average = ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
  await prisma.listing.update({
    where: { id: listingId },
    data: { ratingAvg: Math.round(average * 100) / 100, reviewCount: ratings.length },
  });
  return count;
}

async function main() {
  const removed = await removeDemo();
  if (removed > 0) {
    console.log(`✔ Đã gỡ ${removed} listing demo cũ`);
  }
  if (values.remove) {
    return;
  }
  await seedDemo();
  console.log(`✔ ${LISTINGS.length} listing demo của ${HOSTS.length} host, ${GUESTS.length} khách demo`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
