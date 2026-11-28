import bcrypt from 'bcryptjs';
import { prisma } from '../src/lib/db';

const SHARED_HASH = '$2y$10$vI8aWBnW3fID.ZQ4/zo1G.q1lRps.9cGLcZEiGDMVr5yUP1KUOYTa';

async function main() {
  await prisma.organizations.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      slug: 'asyv',
      name: 'Agahozo-Shalom Youth Village Media Platform',
      tagline: 'Village Cinema, Vertical Shorts & Monetization Studio',
      currency: 'USD',
    },
  });

  const users = [
    {
      id: 1,
      name: 'Master Administrator',
      username: 'admin123',
      email: 'admin@asyvmedia.local',
      role: 'admin',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200',
      banner_url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=1600',
      bio: 'Master Administrator of ASYV Media. Super-control over productions, creator monetization, live streams, and advertising.',
      specialty: 'Executive Producer',
      gear: 'Master Cinema Suite, Sony Venice 2, RED V-Raptor',
      subscribers_count: 1840,
      followers_count: 920,
      watch_hours_total: 5200,
      shorts_views_total: BigInt(4_800_000),
    },
    {
      id: 2,
      name: 'Elena Vance',
      username: 'elenavance',
      email: 'elena@lens.com',
      role: 'member',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200',
      banner_url: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=1600',
      bio: 'Lead Cinematographer focused on dramatic landscapes, optical light flares, and mobile vertical storytelling.',
      specialty: 'Cinema Drone Director',
      gear: 'Sony FX3 Cinema Line, DJI Inspire 3, 24-70mm GM II',
      subscribers_count: 4210,
      followers_count: 1540,
      watch_hours_total: 6800,
      shorts_views_total: BigInt(5_200_000),
    },
    {
      id: 3,
      name: 'Marcus Brody',
      username: 'marcus_films',
      email: 'marcus@filmcraft.org',
      role: 'member',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200',
      banner_url: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1600',
      bio: 'Architectural and wildlife photographer exploring high-contrast geometric sunlight in eastern Rwanda.',
      specialty: 'Architectural Cinema',
      gear: 'Hasselblad X2D 100C, Leica SL2-S',
      subscribers_count: 2890,
      followers_count: 840,
      watch_hours_total: 3100,
      shorts_views_total: BigInt(3_400_000),
    },
    {
      id: 4,
      name: 'Sarah Chen',
      username: 'sarahc_visuals',
      email: 'sarah@chenmedia.io',
      role: 'member',
      avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=200',
      banner_url: 'https://images.unsplash.com/photo-1507525428033-b723cf961d3e?w=1600',
      bio: 'Documentary filmmaker capturing coastal horizons and community narratives with raw emotional rhythm.',
      specialty: 'Documentary Director',
      gear: 'Canon C300 Mark III, Cooke Anamorphic Primes',
      subscribers_count: 3420,
      followers_count: 1120,
      watch_hours_total: 4100,
      shorts_views_total: BigInt(3_900_000),
    },
  ];
  const hash = (await bcrypt.compare('123456', SHARED_HASH)) ? SHARED_HASH : await bcrypt.hash('123456', 10);
  for (const user of users) {
    await prisma.users.upsert({ where: { id: user.id }, update: {}, create: { ...user, organization_id: 1, password_hash: hash } });
  }

  const posts = [
    {
      id: 1, user_id: 2, title: 'Golden Hour Drone Over ASYV Village Horizons',
      description: 'Filmed on the DJI Inspire 3 in ProRes 422HQ. Capturing the breathtaking sunset over the Agahozo-Shalom hills.',
      category: 'Landscape', media_type: 'short_video',
      media_url: 'https://assets.mixkit.co/videos/preview/mixkit-sunset-over-a-calm-sea-41584-large.mp4',
      thumbnail_url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800',
      duration_seconds: 24, duration_formatted: '0:24', views: BigInt(3420), watch_time_seconds: BigInt(82080),
    },
    {
      id: 2, user_id: 2, title: 'Rwandan Hills: Full Cinematic 4K Film',
      description: 'A 4-minute visual exploration of community life, morning mist, and the green ridges of the eastern province.',
      category: 'Nature', media_type: 'long_video',
      media_url: 'https://assets.mixkit.co/videos/preview/mixkit-forest-stream-in-the-sunlight-529-large.mp4',
      thumbnail_url: 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=800',
      duration_seconds: 245, duration_formatted: '4:05', views: BigInt(8900), watch_time_seconds: BigInt(2180500),
    },
    {
      id: 3, user_id: 3, title: 'Youth in Motion: Rapid Vertical Reel',
      description: 'Athletics, dance, and music captured with 120fps slow-motion on the Sony FX3.',
      category: 'Cinematic Reel', media_type: 'short_video',
      media_url: 'https://assets.mixkit.co/videos/preview/mixkit-running-in-the-woods-32865-large.mp4',
      thumbnail_url: 'https://images.unsplash.com/photo-1517649763962-0c623266ddc0?w=800',
      duration_seconds: 18, duration_formatted: '0:18', views: BigInt(5210), watch_time_seconds: BigInt(93780),
    },
    {
      id: 4, user_id: 3, title: 'Solitude in Architecture — High Contrast Monolith',
      description: 'Monochrome architectural exhibition captured using natural geometric daylight shadows.',
      category: 'Architectural', media_type: 'image',
      media_url: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=1200',
      thumbnail_url: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=800',
      duration_seconds: 0, duration_formatted: 'Exhibition', views: BigInt(2150), watch_time_seconds: BigInt(0),
    },
    {
      id: 5, user_id: 2, title: 'Neon Nights & Night Markets',
      description: 'Street cinema colors in 4K widescreen with color grading inspired by 35mm film stock.',
      category: 'Street', media_type: 'long_video',
      media_url: 'https://assets.mixkit.co/videos/preview/mixkit-hands-holding-a-sparkler-at-night-42284-large.mp4',
      thumbnail_url: 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?w=800',
      duration_seconds: 180, duration_formatted: '3:00', views: BigInt(4500), watch_time_seconds: BigInt(810000),
    },
  ];
  for (const post of posts) {
    await prisma.posts.upsert({ where: { id: post.id }, update: {}, create: { ...post, organization_id: 1, visibility: 'published' } });
  }

  const countries = [
    [1, 'RW', 'RW', 'RWA', 'Rwanda', 'RWF', 'Rwandan Franc', '+250'],
    [2, 'US', 'US', 'USA', 'United States', 'USD', 'US Dollar', '+1'],
    [3, 'KE', 'KE', 'KEN', 'Kenya', 'KES', 'Kenyan Shilling', '+254'],
    [4, 'UG', 'UG', 'UGA', 'Uganda', 'UGX', 'Ugandan Shilling', '+256'],
    [5, 'TZ', 'TZ', 'TZA', 'Tanzania', 'TZS', 'Tanzanian Shilling', '+255'],
    [6, 'GB', 'GB', 'GBR', 'United Kingdom', 'GBP', 'British Pound', '+44'],
    [7, 'CA', 'CA', 'CAN', 'Canada', 'CAD', 'Canadian Dollar', '+1'],
    [8, 'FR', 'FR', 'FRA', 'France', 'EUR', 'Euro', '+33'],
    [9, 'DE', 'DE', 'DEU', 'Germany', 'EUR', 'Euro', '+49'],
    [10, 'ZA', 'ZA', 'ZAF', 'South Africa', 'ZAR', 'South African Rand', '+27'],
  ] as const;
  for (const [id, country_code, iso_alpha2, iso_alpha3, country_name, currency_code, currency_name, calling_code] of countries) {
    await prisma.countries.upsert({
      where: { id }, update: {},
      create: { id, country_code, iso_alpha2, iso_alpha3, country_name, currency_code, currency_name, calling_code },
    });
  }

  const providers = [
    [1, 'card', 'Credit / Debit Card', 'card'],
    [2, 'momo_rw', 'MTN Mobile Money Rwanda', 'mobile_money'],
    [3, 'airtel_rw', 'Airtel Money Rwanda', 'mobile_money'],
    [4, 'bank_wire', 'SWIFT Bank Wire', 'bank_transfer'],
    [5, 'mpesa_ke', 'M-PESA Kenya', 'mobile_money'],
  ] as const;
  for (const [id, provider_code, provider_name, provider_type] of providers) {
    await prisma.payment_providers.upsert({
      where: { id }, update: {}, create: { id, provider_code, provider_name, provider_type },
    });
  }

  const methods = [
    [1, 1, 2, 'momo_rw', 'MTN Mobile Money Rwanda', '📱', 'Pay instantly via dial code *182# or push prompt'],
    [2, 1, 3, 'airtel_rw', 'Airtel Money Rwanda', '📶', 'Direct payment via Airtel Money merchant code'],
    [3, 1, 1, 'card_rw', 'Credit / Debit Card (Visa/Mastercard)', '💳', 'Instant local & international card processing'],
    [4, 2, 1, 'card_us', 'Credit / Debit Card (Visa, MC, Amex)', '💳', 'Fast US dollar clearing with instant activation'],
    [5, 2, 4, 'bank_us', 'ACH / Wire Transfer', '🏦', 'Business invoicing and bank transfer'],
    [6, 3, 5, 'mpesa_ke', 'M-PESA Kenya', '📲', 'Pay via Lipa na M-PESA Till / Paybill'],
  ] as const;
  for (const [id, country_id, provider_id, method_code, method_label, icon_emoji, instructions] of methods) {
    await prisma.country_payment_methods.upsert({
      where: { id }, update: {}, create: { id, country_id, provider_id, method_code, method_label, icon_emoji, instructions },
    });
  }

  await prisma.advertisers.upsert({
    where: { id: 1 }, update: {},
    create: {
      id: 1, user_id: 1, organization_id: 1, advertiser_type: 'business', business_name: 'Kigali Cinema Optics Ltd',
      contact_name: 'Jean-Luc Habimana', email: 'ads@kigalioptics.rw', phone: '+250 788 123 456', country_id: 1,
      tax_or_registration_number: 'RW-REG-98214', billing_address: 'KG 549 St, Kigali, Rwanda',
    },
  });
  await prisma.advertisement_campaigns.upsert({
    where: { id: 1 }, update: {},
    create: {
      id: 1, campaign_uuid: 'camp-seed-001', advertiser_id: 1, organization_id: 1,
      product_name: '4K Cinema Drone Filter Kit',
      campaign_title: 'Master High-Resolution Aerial Cinematography in East Africa',
      campaign_description: 'Professional multi-coated ND & polarizing filters engineered for Sony FX3, DJI Inspire 3 and aerial cinema lenses. Special 20% discount code: ASYV20.',
      destination_url: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=1200',
      creative_type: 'image', image_url: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=1200',
      target_country_id: 1, target_category: 'Landscape', duration_weeks: 2,
      weekly_rate: 300, total_amount: 600, payment_method_code: 'momo_rw',
      start_date: new Date(), end_date: new Date(Date.now() + 14 * 86400000),
      payment_status: 'paid', approval_status: 'approved', campaign_status: 'active',
      impressions_count: BigInt(2840), clicks_count: BigInt(194),
    },
  });
  await prisma.live_streams.upsert({
    where: { id: 1 }, update: {},
    create: {
      id: 1, creator_id: 2, organization_id: 1,
      title: 'Sunset Masterclass — Cinematography Over Rwandan Ridges',
      description: 'Live camera stream from the Sony FX3 cinema setup. Testing low-light anamorphic lenses and color grading over the village valley.',
      category: 'Live Streams', stream_key: 'live_sk_8921a971c082',
      playback_url: 'https://assets.mixkit.co/videos/preview/mixkit-sunset-over-a-calm-sea-41584-large.mp4',
      thumbnail_url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200',
      camera_device_name: 'Sony FX3 Cinema Line (HDMI Capture)', stream_source_type: 'external_camera',
      stream_status: 'live', viewer_count: 312, peak_viewers: 485, started_at: new Date(),
    },
  });
  await prisma.messages.upsert({
    where: { id: 1 }, update: {},
    create: { id: 1, sender_id: 2, receiver_id: 1, message_type: 'text', message_text: 'Hi Admin! The 4K drone masterclass has been scheduled and the RTMP feed is calibrated.', is_read: true, created_at: new Date(Date.now() - 3600000) },
  });
  await prisma.messages.upsert({
    where: { id: 2 }, update: {},
    create: { id: 2, sender_id: 1, receiver_id: 2, message_type: 'text', message_text: 'Fantastic Elena! Hardware ingestion is verified on the admin console. Have a great stream!', is_read: true, created_at: new Date(Date.now() - 3000000) },
  });
  await prisma.messages.upsert({
    where: { id: 3 }, update: {},
    create: { id: 3, sender_id: 3, receiver_id: 2, message_type: 'text', message_text: 'Hey Elena, what focal length lens are you using for the ridge sequence?', is_read: false, created_at: new Date(Date.now() - 600000) },
  });
  console.log('Seed complete: users, posts, live stream, messages, payments reference data.');
}

void main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
