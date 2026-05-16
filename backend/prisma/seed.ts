import { PrismaClient, Role, Currency, VacancyAdStatus, PropertyCategory, Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  const adminPassword = await bcrypt.hash('admin123456', 12);
  const superAdmin = await prisma.user.upsert({
    where: { email: 'admin@tenancy360.com' },
    update: {},
    create: {
      email: 'admin@tenancy360.com',
      passwordHash: adminPassword,
      fullName: 'Super Admin',
      isVerified: true,
      isSuperAdmin: true,
    },
  });
  console.log('Created super admin:', superAdmin.email);

  const demoOrg = await prisma.organization.upsert({
    where: { slug: 'demo-org' },
    update: {},
    create: {
      name: 'Demo Property Management',
      slug: 'demo-org',
      currency: Currency.GHS,
      timezone: 'Africa/Accra',
    },
  });
  console.log('Created organization:', demoOrg.name);

  const flowTestPassword = await bcrypt.hash('12345678', 12);

  const flowSuperAdmin = await prisma.user.upsert({
    where: { email: 'sadmin@t360.com' },
    update: {
      passwordHash: flowTestPassword,
      fullName: 'Flow Super Admin',
      isVerified: true,
      isSuperAdmin: true,
    },
    create: {
      email: 'sadmin@t360.com',
      passwordHash: flowTestPassword,
      fullName: 'Flow Super Admin',
      isVerified: true,
      isSuperAdmin: true,
    },
  });
  console.log('Flow super admin:', flowSuperAdmin.email);

  const flowOwner = await prisma.user.upsert({
    where: { email: 'po@t360.com' },
    update: {
      passwordHash: flowTestPassword,
      fullName: 'Flow Property Owner',
      isVerified: true,
      isSuperAdmin: false,
    },
    create: {
      email: 'po@t360.com',
      passwordHash: flowTestPassword,
      fullName: 'Flow Property Owner',
      isVerified: true,
    },
  });

  await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: flowOwner.id,
      },
    },
    update: { role: Role.PROPERTY_OWNER },
    create: {
      organizationId: demoOrg.id,
      userId: flowOwner.id,
      role: Role.PROPERTY_OWNER,
    },
  });
  console.log('Flow property owner:', flowOwner.email, '(Demo Property Management)');

  const ownerPassword = await bcrypt.hash('owner123456', 12);
  const propertyOwner = await prisma.user.upsert({
    where: { email: 'owner@demo.com' },
    update: {},
    create: {
      email: 'owner@demo.com',
      passwordHash: ownerPassword,
      fullName: 'John Owner',
      isVerified: true,
    },
  });

  await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: propertyOwner.id,
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      userId: propertyOwner.id,
      role: Role.PROPERTY_OWNER,
    },
  });
  console.log('Created property owner:', propertyOwner.email);

  const localTestPassword = await bcrypt.hash('12345678', 12);
  const localTestUser = await prisma.user.upsert({
    where: { email: 'test@grr.la' },
    update: {
      passwordHash: localTestPassword,
      fullName: 'Local Tester',
      isVerified: true,
    },
    create: {
      email: 'test@grr.la',
      passwordHash: localTestPassword,
      fullName: 'Local Tester',
      isVerified: true,
    },
  });
  await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: localTestUser.id,
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      userId: localTestUser.id,
      role: Role.PROPERTY_OWNER,
    },
  });
  console.log('Local test user:', localTestUser.email);

  const demoProperty = await prisma.property.upsert({
    where: {
      id: '00000000-0000-0000-0000-000000000001',
    },
    update: {
      district: 'Weija',
      description: 'Modern apartment complex with excellent amenities — Kivah marketplace demo listings.',
    },
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      organizationId: demoOrg.id,
      name: 'Sunrise Apartments',
      address: '123 Main Street',
      district: 'Weija',
      city: 'Accra',
      country: 'Ghana',
      description: 'Modern apartment complex with excellent amenities — Kivah marketplace demo listings.',
      amenities: ['WiFi', 'Parking', 'Security', 'Water Tank'],
    },
  });
  console.log('Created property:', demoProperty.name);

  const listingExpiresAt = new Date();
  listingExpiresAt.setFullYear(listingExpiresAt.getFullYear() + 1);

  const imgLiving =
    'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80';
  const imgBed =
    'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1200&q=80';
  const imgKitchen =
    'https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=1200&q=80';
  const imgHostOnly =
    'https://images.unsplash.com/photo-1560185007-cde436f6a4d0?auto=format&fit=crop&w=1200&q=80';

  const roomSeeds: Array<{
    roomNumber: string;
    monthlyRent: number;
    bedrooms: number;
    bathrooms: number;
    toilets: number;
    category: PropertyCategory;
    isFurnished: boolean;
    attributes: Prisma.InputJsonValue;
    publicImages: string[];
    protectedImages: string[];
    publicDescription?: string;
    protectedDescription?: string;
    listedForRent: boolean;
    listingExpiresAt: Date | null;
    readyToRent?: boolean;
  }> = [
    {
      roomNumber: 'A101',
      monthlyRent: 1200,
      bedrooms: 1,
      bathrooms: 1,
      toilets: 1,
      category: PropertyCategory.APARTMENT,
      isFurnished: false,
      attributes: {
        internetReady: true,
        parking: true,
        security: true,
        backupPower: false,
        airConditioning: false,
        petAllowed: false,
      },
      publicImages: [imgLiving, imgBed],
      protectedImages: [imgHostOnly],
      publicDescription: 'Bright 1-bedroom with shared garden access.',
      protectedDescription: 'Caretaker weekdays 8–6; gate remote at reception.',
      listedForRent: false,
      listingExpiresAt: null,
    },
    {
      roomNumber: 'A102',
      monthlyRent: 1200,
      bedrooms: 1,
      bathrooms: 1,
      toilets: 1,
      category: PropertyCategory.STUDIO,
      isFurnished: true,
      attributes: {
        internetReady: true,
        parking: true,
        security: true,
        backupPower: true,
        airConditioning: true,
        petAllowed: false,
      },
      publicImages: [imgBed, imgLiving],
      protectedImages: [imgKitchen, imgHostOnly],
      publicDescription: 'Furnished studio — ideal for young professionals.',
      protectedDescription: 'Exact unit keybox code sent after unlock; utilities prepaid meter.',
      listedForRent: true,
      listingExpiresAt,
      readyToRent: true,
    },
    {
      roomNumber: 'A103',
      monthlyRent: 1500,
      bedrooms: 2,
      bathrooms: 2,
      toilets: 2,
      category: PropertyCategory.APARTMENT,
      isFurnished: true,
      attributes: {
        internetReady: true,
        parking: true,
        security: true,
        backupPower: true,
        airConditioning: true,
        petAllowed: true,
      },
      publicImages: [imgLiving, imgKitchen],
      protectedImages: [imgBed, imgHostOnly],
      publicDescription: 'Two-bed corner unit with balcony.',
      protectedDescription: 'Balcony faces courtyard; pets allowed with deposit.',
      listedForRent: true,
      listingExpiresAt,
      readyToRent: true,
    },
    {
      roomNumber: 'B201',
      monthlyRent: 1500,
      bedrooms: 2,
      bathrooms: 1,
      toilets: 2,
      category: PropertyCategory.OFFICE,
      isFurnished: false,
      attributes: {
        internetReady: true,
        parking: true,
        security: true,
        backupPower: false,
        airConditioning: true,
        petAllowed: false,
      },
      publicImages: [imgLiving],
      protectedImages: [imgHostOnly],
      publicDescription: 'Live/work shell — great light for studio or small office.',
      protectedDescription: 'Zoning: mixed-use; landlord approval for signage.',
      listedForRent: true,
      listingExpiresAt,
      readyToRent: true,
    },
    {
      roomNumber: 'B202',
      monthlyRent: 1800,
      bedrooms: 3,
      bathrooms: 2,
      toilets: 2,
      category: PropertyCategory.HOUSE,
      isFurnished: false,
      attributes: {
        internetReady: true,
        parking: true,
        security: true,
        backupPower: true,
        airConditioning: false,
        petAllowed: true,
      },
      publicImages: [imgLiving, imgBed, imgKitchen],
      protectedImages: [imgHostOnly],
      publicDescription: 'Three-bedroom family layout with separate dining.',
      protectedDescription: 'Two parking bays assigned; prepaid water.',
      listedForRent: true,
      listingExpiresAt,
      readyToRent: true,
    },
  ];

  for (const r of roomSeeds) {
    await prisma.room.upsert({
      where: {
        propertyId_roomNumber: {
          propertyId: demoProperty.id,
          roomNumber: r.roomNumber,
        },
      },
      update: {
        monthlyRent: r.monthlyRent,
        bedrooms: r.bedrooms,
        bathrooms: r.bathrooms,
        toilets: r.toilets,
        category: r.category,
        isFurnished: r.isFurnished,
        attributes: r.attributes,
        publicImages: r.publicImages,
        protectedImages: r.protectedImages,
        publicDescription: r.publicDescription,
        protectedDescription: r.protectedDescription,
        listedForRent: r.listedForRent,
        listingExpiresAt: r.listingExpiresAt,
        listingContactId: r.listedForRent ? propertyOwner.id : null,
        readyToRent: r.readyToRent ?? false,
      },
      create: {
        propertyId: demoProperty.id,
        roomNumber: r.roomNumber,
        monthlyRent: r.monthlyRent,
        bedrooms: r.bedrooms,
        bathrooms: r.bathrooms,
        toilets: r.toilets,
        category: r.category,
        isFurnished: r.isFurnished,
        attributes: r.attributes,
        publicImages: r.publicImages,
        protectedImages: r.protectedImages,
        publicDescription: r.publicDescription,
        protectedDescription: r.protectedDescription,
        listedForRent: r.listedForRent,
        listingExpiresAt: r.listingExpiresAt,
        listingContactId: r.listedForRent ? propertyOwner.id : null,
        readyToRent: r.readyToRent ?? false,
      },
    });
  }
  console.log('Created', roomSeeds.length, 'rooms (marketplace fields + categories)');

  const tenantPassword = await bcrypt.hash('tenant123456', 12);
  const tenant = await prisma.user.upsert({
    where: { email: 'tenant@demo.com' },
    update: {},
    create: {
      email: 'tenant@demo.com',
      passwordHash: tenantPassword,
      fullName: 'Mike Tenant',
      phone: '+233201234567',
      isVerified: true,
    },
  });

  await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: tenant.id,
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      userId: tenant.id,
      role: Role.TENANT,
    },
  });

  const room = await prisma.room.findFirst({
    where: { roomNumber: 'A101', propertyId: demoProperty.id },
  });

  if (room) {
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - 6);
    const endDate = new Date();
    endDate.setMonth(endDate.getMonth() + 6);

    await prisma.tenancy.upsert({
      where: { id: '00000000-0000-0000-0000-000000000010' },
      update: {},
      create: {
        id: '00000000-0000-0000-0000-000000000010',
        roomId: room.id,
        tenantId: tenant.id,
        startDate,
        endDate,
        monthlyRent: room.monthlyRent,
        totalDue: 7200,
        totalPaid: 7200,
        deposit: 2400,
        telNumber: '+233201234567',
        tenantEmail: 'tenant@demo.com',
      },
    });
    console.log('Created tenancy for tenant:', tenant.email);
  }

  const agentPassword = await bcrypt.hash('agent123456', 12);
  const agent = await prisma.user.upsert({
    where: { email: 'agent@demo.com' },
    update: {},
    create: {
      email: 'agent@demo.com',
      passwordHash: agentPassword,
      fullName: 'Emma Agent',
      phone: '+233209876543',
      isVerified: true,
    },
  });

  await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: agent.id,
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      userId: agent.id,
      role: Role.REAL_ESTATE_AGENT,
    },
  });
  console.log('Created agent:', agent.email);

  const advertisedUntil = new Date();
  advertisedUntil.setDate(advertisedUntil.getDate() + 60);
  const demoListingRooms = ['A102', 'A103', 'B201', 'B202'] as const;
  for (const roomNumber of demoListingRooms) {
    const vacantRoom = await prisma.room.findFirst({
      where: { propertyId: demoProperty.id, roomNumber },
    });
    if (!vacantRoom) continue;

    await prisma.vacancyAd.upsert({
      where: { roomId: vacantRoom.id },
      update: {
        status: VacancyAdStatus.ACTIVE,
        advertisedUntil,
        askingRent: vacantRoom.monthlyRent,
      },
      create: {
        roomId: vacantRoom.id,
        createdById: propertyOwner.id,
        askingRent: vacantRoom.monthlyRent,
        agentCommission: 10,
        isCommissionPercentage: true,
        description: `Sunny ${roomNumber} at Sunrise Apartments — ready to show prospective tenants.`,
        requirements: [],
        advertisedUntil,
        allowBidding: true,
        status: VacancyAdStatus.ACTIVE,
      },
    });

    await prisma.room.update({
      where: { id: vacantRoom.id },
      data: { readyToRent: true, advertisedUntil },
    });
  }
  console.log('Seeded demo vacancy ads (marketplace):', demoListingRooms.join(', '));

  const tokenPackSeeds = [
    {
      id: '00000000-0000-0000-0000-00000000a101',
      name: 'Starter',
      tokenCount: 5,
      priceAmount: 25,
      description: 'Enough to try a few listing unlocks.',
      sortOrder: 10,
    },
    {
      id: '00000000-0000-0000-0000-00000000a102',
      name: 'Plus',
      tokenCount: 15,
      priceAmount: 65,
      description: 'Better per-token value for active seekers.',
      sortOrder: 20,
    },
    {
      id: '00000000-0000-0000-0000-00000000a103',
      name: 'Pro',
      tokenCount: 50,
      priceAmount: 199,
      description: 'Bulk pack for agencies and power users.',
      sortOrder: 30,
    },
  ] as const;

  for (const pack of tokenPackSeeds) {
    await prisma.tokenPack.upsert({
      where: { id: pack.id },
      update: {
        name: pack.name,
        tokenCount: pack.tokenCount,
        priceAmount: pack.priceAmount,
        priceCurrency: Currency.GHS,
        isActive: true,
        description: pack.description,
        sortOrder: pack.sortOrder,
      },
      create: {
        id: pack.id,
        name: pack.name,
        tokenCount: pack.tokenCount,
        priceAmount: pack.priceAmount,
        priceCurrency: Currency.GHS,
        isActive: true,
        description: pack.description,
        sortOrder: pack.sortOrder,
      },
    });
  }
  console.log('Seeded token packs:', tokenPackSeeds.map((p) => p.name).join(', '));

  const defaultFlags: Array<{ key: string; description: string; enabled: boolean }> = [
    { key: 'public_vacancy_browse', description: 'Public vacancy listing pages (read-only browse)', enabled: true },
    { key: 'agent_bidding', description: 'Allow agents to submit bids on vacancies', enabled: true },
    {
      key: 'maintenance_read_only',
      description: 'Global read-only mode for non–super-admin writes (enforce in services as needed)',
      enabled: false,
    },
  ];
  for (const f of defaultFlags) {
    await prisma.featureFlag.upsert({
      where: { key: f.key },
      update: {},
      create: { key: f.key, enabled: f.enabled, description: f.description },
    });
  }
  console.log('Seeded feature flags:', defaultFlags.map((x) => x.key).join(', '));

  console.log('\n✅ Seed completed!');
  console.log('\nDemo accounts:');
  console.log('  Super Admin: admin@tenancy360.com / admin123456');
  console.log('  Flow SA:     sadmin@t360.com / 12345678');
  console.log('  Flow owner:  po@t360.com / 12345678');
  console.log('  Owner:       owner@demo.com / owner123456');
  console.log('  Tenant:      tenant@demo.com / tenant123456');
  console.log('  Agent:       agent@demo.com / agent123456');
  console.log('  Local UI:    test@grr.la / 12345678');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
